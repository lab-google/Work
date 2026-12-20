import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
function fixture({type='correction',reply='approved',receiptId='request',reloadStatus=reply,failure,foreign=false,demoMode=false}={}){
 const app={mode:demoMode?'demo':'real',token:'fixture',user:{id:'fixture-actor'},
  tenantId:'A',busy:false,data:{requests:[{id:'request',status:'pending',kind:type,member_id:'employee'}]}};
 const requests=[],notes=[],dialogs=[],refreshes=[];
 let closed=0;
 const ctx=vm.createContext({
  app,wfWorkspaceGeneration:0,wfAuthGeneration:0,manager:()=>true,wfCanReview:(id)=>id==='employee',
  confirm:()=>true,esc:String,personLabel:String,kind:String,modalForm:(name,fields,submit)=>({name,fields,submit}),
  openModal:(title,contents)=>dialogs.push({title,contents}),
  closeModal:()=>{closed++;},
  call:async(url,method,body)=>{
   requests.push({url,method,body});
   if(foreign){app.tenantId='B';app.reloadQueued=true;ctx.wfWorkspaceGeneration++;}
   if(failure)throw failure;
   return {id:receiptId,status:reply};
  },
  demo:async(kind,body)=>{requests.push({url:'demo:'+kind,body});return {status:reply};},
  reload:async()=>{refreshes.push(app.tenantId);app.data.requests[0].status=reloadStatus;},
  banner:message=>notes.push(message)
 });
 const a=source.indexOf('function wfWorkspaceScope(){');
 const b=source.indexOf('function wfPendingRequestReview(');
 const c=source.indexOf("document.querySelector('#nav')",b);
 assert.ok(a>=0&&b>0&&c>b);
 vm.runInContext(source.slice(a,source.indexOf('\n}',a)+2)+source.slice(b,c),ctx);
 return {ctx,app,requests,notes,dialogs,refreshes,closed:()=>closed};
}

test('correction rejection prompts for and sends its actual reason',async()=>{
 const f=fixture({reply:'rejected'});
 await f.ctx.approve('request',false);
 assert.equal(f.dialogs[0].contents.name,'request_rejection');
 assert.ok(f.dialogs[0].contents.fields.some(x=>x.name==='note'&&x.html.includes('<textarea')));
 assert.deepEqual(f.requests,[]);
 await assert.rejects(f.ctx.wfReviewRequest('request',false,'   '),/請輸入駁回原因/);
 await assert.rejects(f.ctx.wfReviewRequest('request',false,'x'.repeat(501)),/最多 500 字/);
 await f.ctx.wfReviewRequest('request',false,'  確認時段與原證據不符  ',{isConnected:true});
 assert.equal(f.requests[0].url,'/rest/v1/rpc/wm_decide_request');
 assert.equal(f.requests[0].body.p_note,'確認時段與原證據不符');
 assert.deepEqual(f.refreshes,['A']);
 assert.equal(f.closed(),1);
 assert.deepEqual(f.notes,['這筆申請已駁回']);
});

test('another session winning causes one refresh, no write retry and no false receipt',async()=>{
 const f=fixture({failure:Object.assign(Error('已處理，不能重複審核'),{httpStatus:400})});
 await assert.rejects(f.ctx.wfReviewRequest('request',false,'測試理由',{isConnected:true}),/已處理/);
 assert.deepEqual(f.refreshes,['A']);
 assert.equal(f.requests.length,1);
 assert.deepEqual(f.notes,[]);
 assert.equal(f.closed(),1);
 await assert.rejects(f.ctx.approve('request',true),/已處理/);
 assert.equal(f.requests.length,1);
});

test('partial leave stays pending, and a competing 403 reloads without claiming approval',async()=>{
 const f=fixture({type:'leave',reply:'pending'});
 await f.ctx.approve('request',true);
 assert.equal(f.requests[0].url,'/rest/v1/rpc/wm_review_request_step');
 assert.equal(f.app.data.requests[0].status,'pending');
 assert.match(f.notes[0],/待下一位主管/);
 const denied=fixture({type:'leave',failure:Object.assign(Error('沒有審核權限或申請已處理'),{httpStatus:403})});
 await assert.rejects(denied.ctx.approve('request',true),/沒有審核權限/);
 assert.deepEqual(denied.refreshes,['A']);
 assert.equal(denied.requests.length,1);
 assert.deepEqual(denied.notes,[]);
});

test('a receipt for another request or a wrong decision refreshes once without success or another write',async()=>{
 for(const options of [{receiptId:'another'},{reply:'rejected'},{type:'correction',reply:'pending'}]){
  const f=fixture({...options,reloadStatus:'pending'});
  await assert.rejects(f.ctx.approve('request',true),/無法確認這筆申請的簽核結果/);
  await assert.rejects(f.ctx.approve('request',true),/不要直接重送/);
  assert.equal(f.requests.length,1);
  assert.deepEqual(f.refreshes,['A']);
  assert.deepEqual(f.notes,[]);
 }
});

test('offline failure does not retry or close the editable rejection draft',async()=>{
 const f=fixture({failure:new TypeError('Failed to fetch'),reloadStatus:'pending'});
 await assert.rejects(f.ctx.wfReviewRequest('request',false,'測試理由',{isConnected:true}),/無法確認/);
 await assert.rejects(f.ctx.wfReviewRequest('request',false,'測試理由',{isConnected:true}),/不要直接重送/);
 assert.equal(f.requests.length,1);
 assert.deepEqual(f.refreshes,['A']);
 assert.equal(f.closed(),0);
 assert.equal(f.app.busy,false);
});

test('an old response does not close the next workspace dialog or show success there',async()=>{
 const f=fixture({foreign:true});
 await f.ctx.wfReviewRequest('request',false,'測試理由',{isConnected:true});
 assert.equal(f.requests.length,1);
 assert.deepEqual(f.refreshes,['B']);
 assert.equal(f.closed(),0);
 assert.deepEqual(f.notes,[]);
});

test('public DEMO uses its original RPC action and the explicit rejection reason',async()=>{
 const f=fixture({demoMode:true,reply:'rejected'});
 await f.ctx.wfReviewRequest('request',false,'純測試理由',{isConnected:true});
 assert.equal(f.requests[0].url,'demo:decide');
 assert.equal(f.requests[0].body.note,'純測試理由');
});

const timelineId=n=>'67400000-0000-4000-8000-'+String(n).padStart(12,'0');
const timelineTenant=timelineId(90),timelineRequest=timelineId(91),timelineMember=timelineId(92);
const initialAction={tenant_id:timelineTenant,request_id:timelineRequest};
function timelineFixture({review=false,own=true,read,count,seed=true,confirmWithdrawal,runAction}={}){
 const user=timelineId(93);
 const request={id:timelineRequest,tenant_id:timelineTenant,member_id:timelineMember,kind:'leave',status:'approved',created_at:'2026-12-01T01:00:00+00:00',starts_at:'2026-12-04T00:00:00+00:00',ends_at:'2026-12-04T04:00:00+00:00'};
 const app={mode:'real',token:'fixture',tenantId:timelineTenant,user:{id:user},tab:review?'approvals':'requests',
  data:{members:own?[{id:timelineMember,tenant_id:timelineTenant,user_id:user,status:'active'}]:[],requests:[request]}};
 const close={};
 const document={activeElement:close};
 const body={isConnected:true,textContent:'',innerHTML:'',focus(){this.focused=true;document.activeElement=this;}};
 const retry={hidden:true,attrs:{},focus(){document.activeElement=this;},
  setAttribute(key,value){this.attrs[key]=value;},removeAttribute(key){delete this.attrs[key];},
  addEventListener(type,fn){assert.equal(type,'click');this.click=fn;}};
 const calls=[],countCalls=[],sent=[],confirmations=[];let generation=0;
 const ctx=vm.createContext({
  app,URLSearchParams,wfWorkspaceScope:()=>app.tenantId+'|'+app.user.id+'|'+generation,wfCanReview:id=>review&&id===timelineMember,
  confirm:message=>{confirmations.push(message);return confirmWithdrawal?.()??true;},
  action:async(name,payload)=>{sent.push([name,payload.id]);return runAction?.(name,payload);},
  role:()=>review?'manager':'employee',render:()=>{},today:()=> '2026-12-07',
  dayAdd:(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),
  call:async(url,method)=>{assert.equal(method,'HEAD');const q=new URLSearchParams(url.split('?')[1]);countCalls.push(q);
   return count?.(q)??1;},
  status:String,esc:String,taiStamp:String,table:(_headers,rows)=>rows.join(''),tr:cells=>cells.join('|'),
  document,openModal:()=>{document.activeElement=close;},$:id=>id==='wfHistoryReasonRetry'?retry:body,
  query:async(name,url)=>{
   const q=new URLSearchParams(url);calls.push([name,q]);
   if(q.get('id')?.startsWith('gt.'))return [];
   const x=read?.(name,q,request);
   if(x!==undefined)return x;
   if(name==='wm_members')return [{id:timelineMember,tenant_id:timelineTenant,user_id:user,status:'active',role:review?'manager':'employee'}];
   return name==='wm_requests'?[request]:[];
  }
 });
 const a=source.indexOf('function wfVisibleTimelineRequest('),b=source.indexOf('function requests()',a);
 const end=source.indexOf('async function wfRunStaffingCoverage('),helper=source.indexOf('async function wfReadTenantKeyset(');
 assert.ok(a>=0&&b>a&&helper>=0&&end>helper);
 const verify=source.indexOf('async function wfVerifyScopedScheduleRole('),next=source.indexOf('function wfSchedulePeriod(',verify);
 vm.runInContext(source.slice(a,b)+source.slice(helper,end)+source.slice(verify,next),ctx);
 ctx.wfChangeHistoryCriteria({from:'2026-12-01',to:'2026-12-07',type:'leave'});
 if(seed&&!review){
  ctx.fixtureRequest=request;ctx.fixtureMember=timelineMember;
  vm.runInContext("wfHistoryState={key:wfRequestHistoryKey(),criteria:wfHistoryCriteria(),data:app.data,status:'ready',rows:[fixtureRequest],member:fixtureMember,counts:{leave:1},cursors:[],more:false};",ctx);
 }
 return {ctx,app,calls,body,retry,document,close,request,countCalls,sent,confirmations,scopeChanged:()=>{generation++;}};
}

test('authorized reviewer receives exact records, same-time stage before final, and no wire actor or notes',async()=>{
 const same='2026-12-03T03:00:00.0002+00:00';
 const f=timelineFixture({review:true,own:false,read:name=>name==='wm_request_actions'?[
  {...initialAction,id:timelineId(1),at:same,action:'approved',actor_id:'never shown',note:'never shown'},
  {...initialAction,id:timelineId(2),at:same,action:'approval_stage_2'},
  {...initialAction,id:timelineId(3),at:'2026-12-03T03:00:00.0001+00:00',action:'approval_stage_1'},
  {...initialAction,id:timelineId(4),at:'2026-12-02T02:00:00+00:00',action:'submitted'}
 ]:undefined});
 const result=await f.ctx.wfReadRequestTimeline(timelineRequest);
 assert.equal(result.status,'approved');
 assert.deepEqual(Array.from(result.rows,r=>r.event),['送出申請','第 1 關通過','第 2 關通過','申請最終核准']);
 for(const row of result.rows)assert.deepEqual(Object.keys(row),['when','event']);
 assert.equal(f.calls.length,4);
 for(const [table,q] of f.calls){
  assert.equal(q.get('tenant_id'),'eq.'+timelineTenant);
  assert.ok(!q.get('select').match(/actor|note|attachment/));
  if(table==='wm_request_actions')assert.equal(q.get('request_id'),'eq.'+timelineRequest);
  if(table==='wm_requests')assert.equal(q.get('id'),'eq.'+timelineRequest);
 }
});

test('timeline only prompts waiting while the application is pending',()=>{
 const {ctx}=timelineFixture();
 assert.match(ctx.wfRequestTimelineHint('pending'),/仍須等待/);
 assert.match(ctx.wfRequestTimelineHint('approved'),/已完成/);
 assert.match(ctx.wfRequestTimelineHint('rejected'),/已遭駁回/);
 assert.match(ctx.wfRequestTimelineHint('withdrawn'),/已撤回/);
 assert.match(ctx.wfRequestTimelineHint('cancelled'),/已取消/);
});

test('unrelated or RLS-hidden request never triggers an action-log read; empty visible history is labeled unverifiable',async()=>{
 const other=timelineFixture({own:false});
 await assert.rejects(other.ctx.wfReadRequestTimeline(timelineRequest),/查閱權限/);
 assert.equal(other.calls.length,0);
 const hidden=timelineFixture({read:name=>name==='wm_requests'?[]:undefined});
 await assert.rejects(hidden.ctx.wfReadRequestTimeline(timelineRequest),/無法由伺服器確認/);
 assert.deepEqual(hidden.calls.map(x=>x[0]),['wm_requests']);
 const empty=timelineFixture();
 await empty.ctx.wfOpenRequestTimeline(timelineRequest);
 assert.match(empty.body.innerHTML,/查不到可核對的簽核紀錄，不代表沒有進行過審核/);
 assert.doesNotMatch(empty.body.innerHTML,/第 [1-9] 關通過/);
});

test('modal close, tab/company/request switch, or changed server final status fences stale timeline',async()=>{
 for(const change of [
  f=>{f.app.tenantId='different';},f=>{f.app.tab='overview';},f=>{f.app.data={...f.app.data};},f=>{f.body.isConnected=false;}
 ]){
  let release,announce;
  const waiting=new Promise(r=>{release=r;}),started=new Promise(r=>{announce=r;});
  const f=timelineFixture({read:name=>{if(name==='wm_request_actions'){announce();return waiting;}}});
  const work=f.ctx.wfReadRequestTimeline(timelineRequest,()=>f.body.isConnected);
  await started;change(f);release([]);
  await assert.rejects(work,/範圍已變更/);
  assert.equal(f.calls.length,2);
 }
 let seen=0;
 const moved=timelineFixture({read:(name,_q,r)=>name==='wm_requests'?[{...r,status:++seen===1?'pending':'approved'}]:undefined});
 await assert.rejects(moved.ctx.wfReadRequestTimeline(timelineRequest),/狀態剛完成更新/);
});

test('malformed unrelated history fails closed and unknown raw action codes are not rendered',async()=>{
 const f=timelineFixture({read:name=>name==='wm_request_actions'?
  [{...initialAction,id:timelineId(9),request_id:timelineId(19),at:'2026-12-03T03:00Z',action:'submitted'}]:undefined});
 await assert.rejects(f.ctx.wfReadRequestTimeline(timelineRequest),/事件不完整/);
 assert.equal(f.ctx.wfRequestActionLabel('__proto__'),'其他已記錄的處理');
 assert.equal(f.ctx.wfRequestActionLabel('private_flag'),'其他已記錄的處理');
});


test('LVE-06 retains a 301st older overtime application without retrieving private list fields',async()=>{
 let target;
 const f=timelineFixture({seed:false,count:q=>{
  assert.equal(q.get('select'),'id');assert.equal(q.get('member_id'),'eq.'+timelineMember);
  return ({'eq.leave':300,'eq.overtime':1,'eq.correction':0,'eq.swap':0})[q.get('kind')]??301;
 },read:(table,q,r)=>{
  if(table!=='wm_requests')return undefined;
  target={...r,kind:'overtime'};
  assert.equal(q.get('tenant_id'),'eq.'+timelineTenant);assert.equal(q.get('member_id'),'eq.'+timelineMember);
  assert.equal(q.get('kind'),'eq.overtime');
  assert.deepEqual(q.getAll('created_at'),['gte.2026-11-30T16:00:00.000Z','lt.2026-12-07T16:00:00.000Z']);
  assert.doesNotMatch(q.get('select'),/reason|note|attachment/);
  return [target];
 }});
 f.app.data.requests=Array.from({length:300},(_,i)=>({...f.request,id:timelineId(i+100),kind:'leave'}));
 f.ctx.wfChangeHistoryCriteria({type:'overtime'});await f.ctx.wfLoadRequestHistory();
 const state=f.ctx.wfRequestHistoryPage();assert.equal(state.rows[0].id,target.id);
 assert.equal(state.counts.overtime,1);assert.equal(state.counts.all,301);assert.equal(f.countCalls.length,5);
 assert.match(f.ctx.wfHistoryFooter(state),/本頁 1 筆，共 1 筆/);
 f.ctx.wfChangeHistoryCriteria({type:'correction'});assert.equal(f.ctx.wfRequestHistoryPage(),null);
 await assert.rejects(f.ctx.wfReadRequestTimeline(target.id),/無法確認/);
});

test('explicit request explanation queries exactly the selected authorized item, never a list of private reasons',async()=>{
 const f=timelineFixture({read:(table,q,r)=>{
  if(table!=='wm_requests'||!q.get('select').includes('reason'))return undefined;
  assert.equal(q.get('id'),'eq.'+timelineRequest);assert.equal(q.get('member_id'),'eq.'+timelineMember);
  assert.equal(q.get('kind'),'eq.leave');
  return [{...r,reason:'synthetic reason only'}];
 }});
 await f.ctx.wfOpenHistoryReason(timelineRequest);
 assert.equal(f.body.textContent,'synthetic reason only');
 await assert.rejects(f.ctx.wfOpenHistoryReason(timelineId(99)),/已查詢/);
 assert.equal(f.calls.length,1);
});

test('scope and counts fail closed rather than display a partially authorized list',async()=>{
 for(const defect of ['type','tenant','count']){
  const f=timelineFixture({seed:false,
   count:q=>q.get('kind')==='eq.leave'||!q.get('kind')?defect==='count'?2:1:0,
   read:(table,q,r)=>table==='wm_requests'?[{...r,...(defect==='type'?{kind:'overtime'}:defect==='tenant'?{tenant_id:timelineId(80)}:{})}]:undefined});
  await f.ctx.wfLoadRequestHistory();assert.equal(f.ctx.wfRequestHistoryPage(),null);
  assert.match(f.ctx.wfHistoryFooter(f.ctx.wfCurrentRequestHistory()),/無法確認/);
 }
 let resolve,announce;const wait=new Promise(r=>{resolve=r;}),start=new Promise(r=>{announce=r;});
 const pending=timelineFixture({seed:false,count:q=>q.get('kind')==='eq.leave'||!q.get('kind')?1:0,
  read:(table,q,r)=>table==='wm_requests'?(announce(),wait.then(()=>[r])):undefined});
 const active=pending.ctx.wfLoadRequestHistory();await start;
 pending.ctx.wfChangeHistoryCriteria({type:'overtime'});
 pending.ctx.wfChangeHistoryCriteria({type:'leave'});resolve();await active;
 assert.equal(pending.ctx.wfRequestHistoryPage(),null);
});

test('request-history chronological pages retain tied timestamps and fence page cursor exactly',async()=>{
 const f=timelineFixture({seed:false,count:q=>q.get('kind')==='eq.leave'||!q.get('kind')?26:0,
  read:(table,q,r)=>{
   if(table!=='wm_requests')return undefined;
   assert.equal(q.get('order'),'created_at.desc,id.desc');assert.equal(q.get('limit'),'26');
   const oldest={...r,id:timelineId(1)},rows=Array.from({length:26},(_,i)=>({...r,id:timelineId(26-i)}));
   if(q.has('or')){
    assert.ok(q.get('or').includes('id.lt.'+timelineId(2)));return [oldest];
   }
   return rows;
  }});
 await f.ctx.wfLoadRequestHistory();
 assert.equal(f.ctx.wfRequestHistoryPage().rows.length,25);
 await f.ctx.wfLoadRequestHistory('next');
 assert.equal(f.ctx.wfRequestHistoryPage().rows[0].id,timelineId(1));
 assert.match(f.ctx.wfHistoryFooter(f.ctx.wfRequestHistoryPage()),/第 2 頁.*共 26 筆/);
 await f.ctx.wfLoadRequestHistory('prior');
 assert.equal(f.ctx.wfRequestHistoryPage().rows[0].id,timelineId(26));
});

test('older selected request is revalidated by exact authorized date, kind and ID before its timeline',async()=>{
 const olderId=timelineId(98);
 const f=timelineFixture({seed:false,count:q=>q.get('kind')==='eq.leave'||!q.get('kind')?1:0,
  read:(table,q,r)=>{
   if(table==='wm_request_actions'){
    assert.equal(q.get('request_id'),'eq.'+olderId);
    return [{tenant_id:timelineTenant,request_id:olderId,id:timelineId(4),action:'submitted',at:r.created_at}];
   }
   if(table!=='wm_requests')return undefined;
   assert.equal(q.get('kind'),'eq.leave');assert.equal(q.get('member_id'),'eq.'+timelineMember);
   assert.ok(q.getAll('created_at').length===2);
   if(q.has('id'))assert.equal(q.get('id'),'eq.'+olderId);
   assert.doesNotMatch(q.get('select'),/reason|note|attachment/);
   return [{...r,id:olderId}];
  }});
 assert.ok(!f.app.data.requests.some(r=>r.id===olderId));
 await f.ctx.wfLoadRequestHistory();
 const result=await f.ctx.wfReadRequestTimeline(olderId);
 assert.deepEqual(Array.from(result.rows,r=>r.event),['送出申請']);
 assert.equal(f.calls.filter(([table,q])=>table==='wm_requests'&&q.get('id')==='eq.'+olderId).length,2);
});

test('requests auto-load the recent authorized window only in-tab and restore it after an acknowledged reload',async()=>{
 const f=timelineFixture({seed:false,count:q=>q.get('kind')==='eq.leave'||!q.get('kind')?1:0});
 f.app.tab='overview';f.ctx.wfResetRequestHistory(true);
 await f.ctx.wfQueueRequestHistory();assert.equal(f.calls.length,0);
 f.app.tab='requests';await Promise.all([f.ctx.wfQueueRequestHistory(),f.ctx.wfQueueRequestHistory()]);
 assert.equal(f.countCalls.length,5);
 const page=f.ctx.wfRequestHistoryPage();assert.equal(page.criteria.from,'2026-11-07');assert.equal(page.criteria.to,'2026-12-07');
 assert.equal(page.rows.length,1);
 f.ctx.wfChangeHistoryCriteria({from:'2026-12-02',to:'2026-12-05',type:'overtime'});
 await f.ctx.wfQueueRequestHistory();assert.equal(f.countCalls.length,5);
 f.ctx.wfResetRequestHistory(true);f.app.data={...f.app.data};
 await f.ctx.wfQueueRequestHistory();
 assert.equal(f.countCalls.length,10);assert.equal(f.ctx.wfRequestHistoryPage().criteria.type,'all');
 assert.equal(f.ctx.wfRequestHistoryPage().criteria.from,'2026-11-07');
});


function olderPending(f,{kind='leave',status='pending',memberId=timelineMember,recent=false}={}){
 Object.assign(f.request,{kind,status,member_id:memberId});
 f.app.data.requests=Array.from({length:300},(_,i)=>({...f.request,id:timelineId(i+100),status:'approved'}));
 if(recent)f.app.data.requests[0]=f.request;
 f.ctx.wfChangeHistoryCriteria({type:kind});
 vm.runInContext("wfHistoryState={key:wfRequestHistoryKey(),criteria:wfHistoryCriteria(),data:app.data,status:'ready',rows:[fixtureRequest],member:fixtureMember,counts:{[fixtureRequest.kind]:1},cursors:[],more:false};",f.ctx);
}
test('301st own pending leave or overtime is actionable and uses existing withdraw with exact scoped verification',async()=>{
 for(const kind of ['leave','overtime']){
  const f=timelineFixture();olderPending(f,{kind});
  assert.match(f.ctx.wfHistoricWithdrawalButton(f.request),/withdrawHistoricRequest/);
  await f.ctx.wfWithdrawHistoricRequest(timelineRequest);
  assert.deepEqual(f.sent,[['withdraw',timelineRequest]]);
  assert.deepEqual(f.confirmations,['撤回後不得恢復，確定嗎？']);
  const confirms=f.calls.filter(([table])=>table==='wm_requests');
  assert.equal(confirms.length,2);
  for(const [,q] of confirms){
   assert.equal(q.get('id'),'eq.'+timelineRequest);assert.equal(q.get('tenant_id'),'eq.'+timelineTenant);
   assert.equal(q.get('member_id'),'eq.'+timelineMember);assert.equal(q.get('status'),'eq.pending');assert.equal(q.get('kind'),'eq.'+kind);
   assert.equal(q.getAll('created_at').length,2);assert.doesNotMatch(q.get('select'),/reason|note|attachment/);
  }
 }
});
test('no duplicate recent withdrawal, and no historic action on terminal status, swap or another employee',async()=>{
 for(const params of [{recent:true},{status:'approved'},{status:'withdrawn'},{kind:'swap'},{memberId:timelineId(99)}]){
  const f=timelineFixture();olderPending(f,params);
  assert.equal(f.ctx.wfHistoricWithdrawalButton(f.request),'');
  await assert.rejects(f.ctx.wfWithdrawHistoricRequest(timelineRequest),/本人待審/);
  assert.equal(f.calls.length,0);assert.deepEqual(f.sent,[]);
 }
 const account=timelineFixture();olderPending(account);
 account.app.user={id:timelineId(88)};
 await assert.rejects(account.ctx.wfWithdrawHistoricRequest(timelineRequest),/本人待審/);
 assert.equal(account.calls.length,0);
});
test('confirmation cancel or an out-of-date server row makes no call to the existing RPC',async()=>{
 const rejected=timelineFixture({confirmWithdrawal:()=>false});olderPending(rejected);
 await rejected.ctx.wfWithdrawHistoricRequest(timelineRequest);
 assert.deepEqual(rejected.sent,[]);assert.equal(rejected.confirmations.length,1);
 let reads=0;
 const changed=timelineFixture({read:(table,q,r)=>table==='wm_requests'?[{...r,status:++reads===1?'pending':'approved'}]:undefined});
 olderPending(changed);
 await assert.rejects(changed.ctx.wfWithdrawHistoricRequest(timelineRequest),/不再待審/);
 assert.deepEqual(changed.sent,[]);assert.equal(changed.confirmations.length,1);
});
test('repeated clicks, a stale case while awaiting reads, and changed scope during confirmation never dispatch duplicates',async()=>{
 let release,entered;
 const wait=new Promise(r=>{release=r;}),first=new Promise(r=>{entered=r;});
 let reads=0;
 const f=timelineFixture({read:(table,q,r)=>table==='wm_requests'&&++reads===1?(entered(),wait.then(()=>[r])):undefined});
 olderPending(f);
 const pending=f.ctx.wfWithdrawHistoricRequest(timelineRequest);await first;
 await f.ctx.wfWithdrawHistoricRequest(timelineRequest);release();await pending;
 assert.deepEqual(f.sent,[['withdraw',timelineRequest]]);
 let next,started;
 const gate=new Promise(r=>{next=r;}),signal=new Promise(r=>{started=r;});
 const stale=timelineFixture({read:(table,q,r)=>table==='wm_requests'?(started(),gate.then(()=>[r])):undefined});
 olderPending(stale);
 const out=stale.ctx.wfWithdrawHistoricRequest(timelineRequest);await signal;
 const a=stale.app.tenantId;stale.app.tenantId=timelineId(18);stale.scopeChanged();
 stale.app.tenantId=a;stale.scopeChanged();next();
 await assert.rejects(out,/已變更/);assert.deepEqual(stale.sent,[]);assert.deepEqual(stale.confirmations,[]);
 const during=timelineFixture({confirmWithdrawal:()=>{during.ctx.wfChangeHistoryCriteria({type:'overtime'});return true;}});
 olderPending(during);
 await assert.rejects(during.ctx.wfWithdrawHistoricRequest(timelineRequest),/已變更/);
 assert.deepEqual(during.sent,[]);
});

test('swap filter retrieves only the permitted worker swaps and reports its separate count',async()=>{
 const f=timelineFixture({seed:false,
  count:q=>({'eq.swap':1,'eq.correction':1})[q.get('kind')]??(q.has('kind')?0:2),
  read:(table,q,r)=>{
   if(table!=='wm_requests')return undefined;
   assert.equal(q.get('kind'),'eq.swap');
   assert.equal(q.get('tenant_id'),'eq.'+timelineTenant);
   assert.equal(q.get('member_id'),'eq.'+timelineMember);
   assert.equal(q.getAll('created_at').length,2);
   return [{...r,kind:'swap'}];
  }});
 f.ctx.wfChangeHistoryCriteria({type:'swap'});
 await f.ctx.wfLoadRequestHistory();
 const page=f.ctx.wfRequestHistoryPage();
 assert.equal(page.rows.length,1);assert.equal(page.rows[0].kind,'swap');
 assert.equal(page.counts.swap,1);assert.equal(page.counts.correction,1);assert.equal(page.counts.all,2);
 assert.match(f.ctx.wfHistoryFiltersMarkup(page),/data-kind="swap" aria-pressed="true"[^>]*>換班 <span>1<\/span>/);
 assert.equal(f.countCalls.length,5);
});

test('trial history counts and filters only the current employee and tenant, retaining approved notes',()=>{
 const {ctx}=timelineFixture();
 const sample=(kind,extra={})=>({kind,tenant_id:'T',member_id:'M',created_at:'2026-12-10T03:00:00Z',...extra});
 const mine=ctx.wfTrialOwnRequests([
  sample('leave'),sample('overtime',{created_at:'2026-12-12T03:00:00Z'}),
  sample('correction',{status:'approved',decision_note:'保留審核說明'}),
  sample('correction',{member_id:'OTHER'}),sample('swap',{tenant_id:'OTHER'}),
  sample('cover',{status:'pending'}),sample('cover',{member_id:'OTHER'}),sample('cover',{tenant_id:'OTHER'})
 ],'T','M');
 assert.equal(ctx.wfTrialOwnRequests(mine,'T','').length,0);
 const {rows,selected,counts}=ctx.wfTrialRequestHistory(mine,'correction');
 assert.equal(selected,'correction');
 assert.deepEqual({...counts},{all:4,leave:1,overtime:1,correction:1,swap:0,cover:1});
 assert.equal(rows.length,1);assert.equal(rows[0].decision_note,'保留審核說明');
 assert.equal(ctx.wfTrialRequestHistory(mine,'swap').rows.length,0);
 assert.equal(ctx.wfTrialRequestHistory(mine,'invalid').rows[0].kind,'overtime');
 assert.equal(ctx.wfTrialRequestHistory(mine,'cover').rows.length,1);
 const bar=ctx.wfHistoryKindButtons(selected,counts,true);
 assert.match(bar,/data-kind="cover" aria-pressed="false"[^>]*>代班 <span>1<\/span>/);
 assert.match(bar,/data-kind="correction" aria-pressed="true"[^>]*>補卡 <span>1<\/span>/);
 assert.match(bar,/data-kind="swap" aria-pressed="false"[^>]*>換班 <span>0<\/span>/);
});

test('history explanation retries the exact selected application, suppresses double reads, and ignores late results',async()=>{
 let reads=0,release;
 const f=timelineFixture({read:(_table,_q,row)=>{
  if(++reads===1)return Promise.reject(Error('temporary outage'));
  if(reads===2)return new Promise(r=>{release=()=>r([{...row,reason:'隔離說明'}]);});
  throw Error('unexpected duplicate request');
 }});
 await f.ctx.wfOpenHistoryReason(timelineRequest);
 assert.equal(f.retry.hidden,false);
 assert.equal(f.document.activeElement,f.close);
 f.retry.focus();
 const pending=f.retry.click();
 assert.equal(f.retry.attrs["aria-disabled"],"true");
 await f.retry.click();
 assert.equal(reads,2);
 release();await pending;
 assert.equal(f.body.textContent,'隔離說明');
 assert.equal(f.body.focused,true);
 assert.equal(f.retry.hidden,true);
 assert.ok(f.calls.every(([,q])=>q.get('id')==='eq.'+timelineRequest));

 let resume,attempts=0;
 const stale=timelineFixture({read:(_table,_q,row)=>++attempts===1?Promise.reject(Error('temporary outage')):
  new Promise(r=>{resume=()=>r([{...row,reason:'舊頁面私人說明'}]);})});
 await stale.ctx.wfOpenHistoryReason(timelineRequest);
 const late=stale.retry.click();
 stale.ctx.wfChangeHistoryCriteria({type:'overtime'});
 resume();await late;
 assert.doesNotMatch(stale.body.textContent,/私人/);
 await stale.retry.click();
 assert.equal(attempts,2);
});

test('employee history retries the failed third page with its exact cursor or revalidates the original page',async()=>{
 const seen=[];let failThird=true;
 const f=timelineFixture({seed:false,count:q=>q.get('kind')==='eq.leave'||!q.get('kind')?56:0,
  read:(table,q,r)=>{
   if(table!=='wm_requests')return undefined;
   const cursor=q.get('or');
   const max=cursor?.includes('id.lt.'+timelineId(7))?6:cursor?.includes('id.lt.'+timelineId(32))?31:56;
   assert.equal(q.get('member_id'),'eq.'+timelineMember);
   seen.push(cursor);
   if(max===6&&failThird)throw Error('transport');
   return Array.from({length:Math.min(max,26)},(_,i)=>({...r,id:timelineId(max-i)}));
  }});
 await f.ctx.wfLoadRequestHistory();
 await f.ctx.wfLoadRequestHistory('next');
 await f.ctx.wfLoadRequestHistory('next');
 assert.equal(f.ctx.wfRequestHistoryPage(),null);
 assert.match(f.ctx.wfHistoryFooter(f.ctx.wfCurrentRequestHistory()),/第 3 頁.*重試本頁.*重查原頁/);
 await f.ctx.wfLoadRequestHistory('return');
 assert.equal(seen[3],seen[1]);
 assert.equal(f.ctx.wfRequestHistoryPage().rows[0].id,timelineId(31));
 await f.ctx.wfLoadRequestHistory('next');
 failThird=false;
 await f.ctx.wfLoadRequestHistory('retry');
 assert.equal(seen[5],seen[4]);assert.equal(seen[5],seen[2]);
 assert.equal(f.ctx.wfRequestHistoryPage().rows.length,6);
 assert.match(f.ctx.wfHistoryFooter(f.ctx.wfRequestHistoryPage()),/第 3 頁.*共 56 筆/);
 f.ctx.wfChangeHistoryCriteria({type:'overtime'});
 const before=seen.length;
 await f.ctx.wfLoadRequestHistory('retry');
 assert.equal(seen.length,before);
});

test('unknown HTTP outcome after decision dispatch locks retry even if refreshed request remains pending',async()=>{
 for(const httpStatus of [408,503]){
  const f=fixture({type:'leave',failure:Object.assign(Error('upstream failure'),{httpStatus}),reloadStatus:'pending'});
  for(let i=0;i<2;i++)await assert.rejects(f.ctx.approve('request',true),/不要直接重送/);
  assert.equal(f.requests.length,1);
  assert.deepEqual(f.refreshes,['A']);
  assert.deepEqual(f.notes,[]);
 }
});

function trialLeaveReviewFixture(){
 const a=source.indexOf('function wfTrialLeaveStamp('),b=source.indexOf('function wfOpenTrialLeaveApprovalReview(',a);
 const ctx=vm.createContext({
  wfValidWeeklyDate:day=>['2026-12-29','2026-12-30','2026-12-31'].includes(day),
  wfTrialCanReview:(data,request,actor)=>actor.id===request.reviewer_member_id&&actor.id!==request.member_id
 });
 vm.runInContext(source.slice(a,b),ctx);
 const id='reviewer',tenant='trial';
 const day='2026-12-29',next='2026-12-30';
 const iso=(d,t)=>d+'T'+t+':00+08:00';
 const stash=(x,from,to,o={})=>({id:x,tenant_id:tenant,member_id:'subject',branch_id:'branch',status:'published',
  starts_at:from,ends_at:to,updated_at:'version-1',...o});
 const affected=stash('night',iso(day,'22:10'),iso(next,'02:10'));
 const before=stash('before',iso(day,'17:10'),iso(day,'22:10'));
 const adjacent=stash('adjacent',iso(next,'02:10'),iso(next,'03:10'));
 const request={id:'r',tenant_id:tenant,member_id:'subject',reviewer_member_id:id,
  kind:'leave',status:'pending',starts_at:iso(next,'00:30'),ends_at:iso(next,'02:10'),leave_kind:'personal'};
 const actor={id,tenant_id:tenant};
 const data={tenant:{id:tenant},branches:[{id:'branch',tenant_id:tenant,name:'同一門市'}],shifts:[affected,before,adjacent,
  {...affected,id:'cancelled',status:'cancelled'},{...affected,id:'draft',status:'draft'},
  {...affected,id:'other',member_id:'another'},{...affected,id:'else',tenant_id:'foreign'}]};
 const snapshot=ctx.wfTrialLeaveApprovalSnapshot(data,request,actor);
 return {ctx,data,actor,request,snapshot,affected,iso,day,next};
}
test('trial approval preview only reports same employee published half-open overlap with Taipei cross-midnight time',()=>{
 const f=trialLeaveReviewFixture(),{snapshot,iso,day,next}=f;
 assert.equal(snapshot.shifts.length,1);
 assert.equal(snapshot.shifts[0].id,'night');
 assert.equal(snapshot.shifts[0].from,Date.parse(iso(day,'22:10')));
 assert.equal(snapshot.shifts[0].left,Date.parse(iso(next,'00:30')));
 assert.equal(snapshot.shifts[0].right,Date.parse(iso(next,'02:10')));
 assert.equal(f.ctx.wfTrialLeaveApprovalSnapshot(f.data,f.request,{...f.actor,id:'not-the-reviewer'}),null);
 assert.equal(f.ctx.wfTrialLeaveApprovalSnapshot(f.data,f.request,{...f.actor,tenant_id:'foreign'}),null);
 assert.equal(f.ctx.wfTrialLeaveApprovalSnapshot(f.data,{...f.request,status:'approved'},f.actor),null);
});
test('trial approval requires acknowledgement and refuses an outdated, incompatible or malformed scope without altering the roster',()=>{
 const f=trialLeaveReviewFixture(),before=structuredClone(f.data);
 assert.throws(()=>f.ctx.wfTrialRequireLeaveApprovalReview(f.data,f.request,f.actor,{snapshot:f.snapshot,acknowledged:false}),/請先確認/);
 assert.doesNotThrow(()=>f.ctx.wfTrialRequireLeaveApprovalReview(f.data,f.request,f.actor,{snapshot:f.snapshot,acknowledged:true}));
 assert.deepEqual(f.data,before);
 f.affected.status='cancelled';
 assert.throws(()=>f.ctx.wfTrialRequireLeaveApprovalReview(f.data,f.request,f.actor,{snapshot:f.snapshot,acknowledged:true}),/尚未核准/);
 const refreshed=f.ctx.wfTrialLeaveApprovalSnapshot(f.data,f.request,f.actor);
 assert.equal(refreshed.shifts.length,0);
 assert.doesNotThrow(()=>f.ctx.wfTrialRequireLeaveApprovalReview(f.data,f.request,f.actor,{snapshot:refreshed,acknowledged:false}));
 f.affected.status='published';
 f.affected.starts_at='2026-12-29';
 assert.equal(f.ctx.wfTrialLeaveApprovalSnapshot(f.data,f.request,f.actor),null);
 assert.throws(()=>f.ctx.wfTrialRequireLeaveApprovalReview(f.data,f.request,f.actor,{snapshot:refreshed,acknowledged:false}),/尚未核准/);
});

test('trial leave amendment uses one half-open roster calculation for restoration, new deduction, and the current approval snapshot',()=>{
 const f=trialLeaveReviewFixture(),{ctx,data,affected,iso,day,next}=f;
 const a=source.indexOf('function wfTrialLeaveAmendmentRosterImpact('),b=source.indexOf('function wfTrialApplyLeaveAmendment(',a);
 const c=source.indexOf('function wfPublishedCoverageSlices('),d=source.indexOf('async function wfReadTenantKeyset(',c);
 vm.runInContext(source.slice(c,d)+source.slice(a,b),ctx);
 const row={...f.request,status:'approved',starts_at:iso(day,'22:30'),ends_at:iso(next,'01:00')};
 const item={id:'change',tenant_id:row.tenant_id,member_id:row.member_id,request_id:row.id,status:'pending',
  proposed_starts_at:iso(next,'00:00'),proposed_ends_at:iso(next,'02:10')};
 const right={row,item,proof:{tenant:row.tenant_id,member:row.member_id,reviewer:f.actor.id}};
 const impact=ctx.wfTrialLeaveAmendmentRosterImpact(data,right);
 assert.deepEqual(JSON.parse(JSON.stringify(impact.shifts.map(s=>s.id))),['night']);
 assert.deepEqual(JSON.parse(JSON.stringify(impact.shifts[0].restore)),[[Date.parse(iso(day,'22:30')),Date.parse(iso(next,'00:00'))]]);
 assert.deepEqual(JSON.parse(JSON.stringify(impact.shifts[0].remove)),[[Date.parse(iso(next,'01:00')),Date.parse(iso(next,'02:10'))]]);
 assert.throws(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,right,{impact,acknowledged:false}),/先確認/);
 const approved={impact,acknowledged:true};
 assert.doesNotThrow(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,right,approved));
 assert.equal(ctx.wfTrialLeaveAmendmentRosterImpact(data,{...right,item:{...item,tenant_id:'foreign'}}),null);
 affected.updated_at='version-2';
 assert.throws(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,right,approved),/已發布班次已變更/);
 affected.updated_at='version-1';
 data.shifts.push({...affected,id:'new-after-preview',starts_at:iso(next,'01:45'),ends_at:iso(next,'02:10'),status:'draft'});
 assert.doesNotThrow(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,right,approved));
 data.shifts.at(-1).status='published';
 assert.throws(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,right,approved),/已發布班次已變更/);
 data.shifts.pop();
 const noChange={...right,item:{...item,proposed_starts_at:row.starts_at,proposed_ends_at:row.ends_at}};
 const noImpact=ctx.wfTrialLeaveAmendmentRosterImpact(data,noChange);
 assert.deepEqual(JSON.parse(JSON.stringify(noImpact.shifts)),[]);
 assert.doesNotThrow(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,noChange,{impact:noImpact,acknowledged:false}));
 // An existing approved absence on that member still keeps part of the old interval out of coverage.
 data.requests=[{...row,id:'other-approved',starts_at:iso(day,'23:45'),ends_at:iso(next,'00:00')}];
 const masked=ctx.wfTrialLeaveAmendmentRosterImpact(data,right);
 assert.deepEqual(JSON.parse(JSON.stringify(masked.shifts[0].restore)),[[Date.parse(iso(day,'22:30')),Date.parse(iso(day,'23:45'))]]);
 data.requests[0].starts_at='incomplete-date';
 assert.equal(ctx.wfTrialLeaveAmendmentRosterImpact(data,right),null);
 assert.throws(()=>ctx.wfTrialRequireLeaveAmendmentRosterReview(data,right,{impact:masked,acknowledged:true}),/無法確認/);
});
