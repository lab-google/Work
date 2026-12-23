import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const swap=readFileSync(new URL('../swap-sync.js',import.meta.url),'utf8');

test('Employee import CSV quotes branch names, line breaks, and formulas',()=>{
 const start=app.indexOf('function downloadCsv(){');
 const end=app.indexOf('function openCsvImport(){',start);
 const csvStart=app.indexOf('function reportCell(v){');
 const csvEnd=app.indexOf('function reportDownload(){',csvStart);
 assert.ok(start>=0&&end>start&&csvStart>0&&csvEnd>csvStart);
 let data='';
 class MockBlob{constructor(parts){data=parts.join('');}}
 const document={createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}};
 const factory=new Function('app','Blob','URL','document','setTimeout',
  app.slice(csvStart,csvEnd)+app.slice(start,end)+';return downloadCsv;');
 const branchName='甲,乙'+String.fromCharCode(10)+'"測試"=1+1';
 const download=factory({data:{branches:[{name:branchName}]}},MockBlob,
  {createObjectURL:()=>'/blob',revokeObjectURL(){}},document,()=>{});
 download();
 assert.equal(data.charCodeAt(0),0xFEFF);
 const expected='"甲,乙'+String.fromCharCode(10)+'""測試""=1+1"';
 assert.ok(data.includes('"CSV001","測試小華",'+expected+',"員工","正職"'));
 assert.ok(data.includes('"CSV002","測試小林",'+expected+',"員工","兼職"'));
 assert.equal((data.match(/"甲,乙/g)||[]).length,2);
});

test('Employee import CSV neutralizes spreadsheet formula prefixes',()=>{
 const start=app.indexOf('function reportCell(v){');
 const end=app.indexOf('function reportDownload(){',start);
 const quote=new Function(app.slice(start,end)+';return reportCell;')();
 assert.equal(quote('=HYPERLINK("http://example.com")'),'"\'=HYPERLINK(""http://example.com"")"');
 assert.equal(quote('  @SUM(1,2)'),'"\'  @SUM(1,2)"');
});

test('day and month cards show overflow from the scoped visible shift set',()=>{
 const f=activeCalendarFixture();
 const many=Array.from({length:51},(_,i)=>({...f.rows[0],id:String(i)}));
 const one=f.env.dateCard('2027-01-20','day',many,0);
 const month=f.env.dateCard('2027-01-20','month',many,0);
 assert.equal((one.match(/data-shift-id=/g)||[]).length,50);
 assert.match(one,/<a[^>]+href="#wfScheduleDetails"[^>]*>查看其餘 1 筆班次<\/a>/);
 assert.equal((month.match(/data-shift-id=/g)||[]).length,3);
 assert.match(month,/<small>另 48 筆<\/small>/);
 assert.doesNotMatch(month,/href="#wfScheduleDetails"/);
});

test('Failed shift-refresh keeps the old swap form disabled',async()=>{
 const start=swap.indexOf('async function syncSwapForm(){');
 const end=swap.indexOf('// The original app handles',start);
 assert.ok(start>=0&&end>start);
 const source={value:'old-source',disabled:false};
 const target={value:'old-target',disabled:false,closest:()=>({appendChild(){}})};
 const submit={disabled:false};
 const form={isConnected:true,querySelector:s=>
   s.includes('source_shift_id')?source:
   s.includes('target_shift_id')?target:
   s.includes('type="submit"')?submit:null};
 let notice;
 const doc={querySelector:()=>form,
  createElement:()=>{notice={dataset:{},setAttribute(){},textContent:'',className:''};return notice;}};
 const cache=new WeakMap();cache.set(form,{shifts:[{id:'old-source'}]});
 const build=new Function('document','SWAP_UI_SELECTOR','swapFormCache',
  'freshPublishedShifts','fillSwapSelect','rebuildSwapTargets',
  swap.slice(start,end)+';return syncSwapForm;');
 const sync=build(doc,'#overlay form[data-form="swap_create"]',cache,
  async()=>{throw Error('network not reachable');},()=>{},()=>{});
 await sync();
 assert.equal(source.disabled,true);
 assert.equal(target.disabled,true);
 assert.equal(submit.disabled,true);
 assert.equal(cache.has(form),false);
 assert.match(notice.textContent,/network not reachable/);
});

test('Swap submit guard accepts only fresh and authorized distinct published shifts',()=>{
 const start=swap.indexOf('function workforceSwapCanSubmit(');
 const end=swap.indexOf("document.addEventListener('submit'",start);
 assert.ok(start>0&&end>start);
 const pair=swap.slice(swap.indexOf('function swapPairAvailable('),swap.indexOf('function rebuildSwapTargets('));
 const canSubmit=new Function(pair+swap.slice(start,end)+';return workforceSwapCanSubmit;')();
 const from={value:'one'},to={value:'two'};
 const form={querySelector:s=>s.includes('source_shift_id')?from:to};
 const cache={checkedAt:10000,isDemo:false,userId:'user-1',
  members:[{id:'employee-one',user_id:'user-1'}],
  shifts:[
   {id:'one',member_id:'employee-one',status:'published'},
   {id:'two',member_id:'employee-two',status:'published'},
   {id:'draft',member_id:'employee-two',status:'draft'}
  ]};
 assert.equal(canSubmit(form,cache,20000),true);
 assert.equal(canSubmit(form,cache,200001),false,'stale form must fail');
 to.value='draft';
 assert.equal(canSubmit(form,cache,20000),false,'draft target must fail');
 to.value='one';
 assert.equal(canSubmit(form,cache,20000),false,'identical shifts must fail');
 to.value='two';
 cache.isDemo=true;cache.sourceMemberId='employee-one';cache.canExchange=()=>false;
 assert.equal(canSubmit(form,cache,20000),false,'trial cannot submit a conflict by editing the form');
 cache.canExchange=()=>true;assert.equal(canSubmit(form,cache,20000),true);
 cache.isDemo=false;delete cache.canExchange;
 cache.members[0].user_id='another-user';
 assert.equal(canSubmit(form,cache,20000),false,'employee cannot swap for someone else');
});

test('Swaps must be blocked on Enter submission when synchronization failed',()=>{
 assert.match(swap,/document\.addEventListener\('submit',event=>/);
 assert.match(swap,/event\.stopImmediatePropagation\(\)/);
 assert.match(swap,/workforceSwapCanSubmit\(form,cache\)/);assert.match(swap,/cache\?\.scope===window\.wfSwapContext\?\.scope\(\)/);assert.doesNotMatch(swap,/wm_demo_api/);
});

const publishTenant='fixture-company';
const draftAt='2026-12-04T09:10:11.123456+00:00';
const draftId=n=>'82000000-0000-4000-8000-'+String(n).padStart(12,'0');
function batchFixture({send=async()=>[],isManager=true}={}){
 const from=app.indexOf('const WF_BATCH_DRAFT_LIMIT='),until=app.indexOf('let wfStaffingCoverage=',from);
 assert.ok(from>=0&&until>from,'manager batch publication must exist');
 const state={mode:'real',token:'auth',tenantId:publishTenant,tab:'schedule',scheduleView:'week',date:'2026-12-04'};
 const drafts=[1,2,3].map(n=>({id:draftId(n),updated_at:draftAt,status:'draft',tenant_id:publishTenant}));
 const requests=[];
 const view=new Function('app','manager','wfWorkspaceScope','calendarRows','call',
  'function wfCanEditSchedule(){return manager();}'+app.slice(from,until)+';return {wfBatchViewKey,wfBatchDrafts,wfPublishSelectedDrafts};')(
  state,()=>isManager,()=>state.mode+'|'+state.tenantId+'|'+state.token,()=>drafts,
  async(path,method,data,token,retry)=>{requests.push({path,method,data,token,retry});return send();});
 return {state,drafts,requests,view,run:(rows,key=view.wfBatchViewKey())=>view.wfPublishSelectedDrafts(rows,key)};
}

test('manager batch publishes exactly selected draft versions and reports only returned statuses',async()=>{
 const f=batchFixture({send:async()=>[{id:draftId(1),tenant_id:publishTenant,status:'published'}]});
 const result=await f.run(f.drafts.slice(0,2));
 assert.deepEqual([...result.published],[draftId(1)]);
 assert.deepEqual(result.unconfirmed.map(x=>x.id),[draftId(2)]);
 const [{path,method,data,token,retry}]=f.requests;
 assert.equal(method,'PATCH');assert.equal(data.status,'published');assert.equal(token,'auth');assert.equal(retry,false);
 const url=new URL(path,'https://fixture.invalid');
 assert.equal(url.pathname,'/rest/v1/wm_shifts');
 assert.equal(url.searchParams.get('tenant_id'),'eq.'+publishTenant);
 assert.equal(url.searchParams.get('status'),'eq.draft');
 const ors=url.searchParams.get('or');
 assert.equal(ors,'(and(id.eq.'+draftId(1)+',updated_at.eq.'+draftAt+'),and(id.eq.'+draftId(2)+',updated_at.eq.'+draftAt+'))');
 assert.ok(!ors.includes(draftId(3)));
});

test('stale current-view draft and employee cannot initiate a batch patch',async()=>{
 const f=batchFixture();
 const stale={...f.drafts[0],updated_at:'2026-12-04T09:10:12Z'};
 await assert.rejects(f.run([stale]),/草稿已更新/);
 f.drafts[0].tenant_id='unrelated-company';
 await assert.rejects(f.run([f.drafts[0]]),/草稿已更新/);
 const noRole=batchFixture({isManager:false});
 await assert.rejects(noRole.run([noRole.drafts[0]]),/範圍已變更/);
 assert.equal(f.requests.length+noRole.requests.length,0);
});

test('unexpected tenant, unselected IDs and unconfirmed statuses never count as published',async()=>{
 for(const row of [
  {id:draftId(1),tenant_id:'wrong',status:'published'},
  {id:draftId(3),tenant_id:publishTenant,status:'published'},
  {id:draftId(1),tenant_id:publishTenant,status:'draft'}
 ]){
  const f=batchFixture({send:async()=>[row]});
  await assert.rejects(f.run(f.drafts.slice(0,2)),/無法確認發布結果/);
 }
});

test('batch double submit never sends a second patch and a late result cannot escape its view',async()=>{
 let release;
 const pending=new Promise(r=>{release=r;});
 const f=batchFixture({send:()=>pending});
 const result=f.run([f.drafts[0]]);
 await assert.rejects(f.run([f.drafts[0]]),/已有排班操作/);
 assert.equal(f.requests.length,1);
 f.state.date='2026-12-05';
 release([{id:draftId(1),tenant_id:publishTenant,status:'published'}]);
 assert.equal(await result,null);
});

function staffingFixture({actor='owner',answer}={}){
 const tenant=draftId(90),branch=draftId(91),user=draftId(92);
 const state={mode:'real',token:'token',tenantId:tenant,tab:'schedule',scheduleView:'day',date:'2026-03-29',
  user:{id:user},data:{branches:[{id:branch,tenant_id:tenant,name:'QA store'}]}};
 const calls=[];
 const a=app.indexOf('let wfStaffingCoverage='),b=app.indexOf("document.addEventListener('change',event=>",a);
 assert.ok(a>=0&&b>a,'read-only authoritative published coverage must exist');
 const helpers=new Function('app','role','wfWorkspaceScope','dayAdd','query','render','options','panel','tr','esc','taiStamp','table','wfAdminMode',
  app.slice(a,b)+';return {wfStaffingDays,wfStaffingWindows,wfPublishedCoverageSlices,wfReadTenantKeyset,wfRunStaffingCoverage,wfStaffingPanel,value:()=>wfStaffingCoverage};')(
  state,()=>actor,()=>state.tenantId+'|'+state.user.id,
  (day,n)=>{const x=new Date(day+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);},
  async(name,params)=>{const q=new URLSearchParams(params);calls.push([name,q]);return answer?.(name,q)??[];},
  ()=>{},()=>'',(_title,html)=>html,row=>row.join('|'),String,t=>new Date(t).toISOString(),(_headers,rows)=>rows.join(''),false);
 return {helpers,state,calls,tenant,branch,user};
}
const staffingRule={weekday:0,starts_local:'22:00',ends_local:'06:00:00',needed:2};
function staffingSpan(member_id,starts_at,ends_at){return {member_id,starts_at,ends_at};}

test('Taiwan coverage keeps overnight window and unions handoffs without counting same employee twice',()=>{
 const f=staffingFixture(),h=f.helpers;
 const [window]=h.wfStaffingWindows([staffingRule],['2026-03-29','2026-03-30']);
 assert.equal(new Date(window.start).toISOString(),'2026-03-29T14:00:00.000Z');
 assert.equal(new Date(window.end).toISOString(),'2026-03-29T22:00:00.000Z');
 const shifts=[
  staffingSpan('A','2026-03-29T22:00:00+08:00','2026-03-30T00:00:00+08:00'),
  staffingSpan('A','2026-03-29T22:30:00+08:00','2026-03-29T23:30:00+08:00'),
  staffingSpan('B','2026-03-30T00:00:00+08:00','2026-03-30T06:00:00+08:00'),
  staffingSpan('C','2026-03-29T21:00:00+08:00','2026-03-30T06:00:00+08:00')
 ];
 const all=h.wfPublishedCoverageSlices([window],shifts,[])[0].slices;
 assert.deepEqual(all,[{start:window.start,end:window.end,covered:2,missing:0}]);
 const absences=[
  staffingSpan('C','2026-03-30T01:00:00+08:00','2026-03-30T02:00:00+08:00'),
  staffingSpan('C','2026-03-30T01:30:00+08:00','2026-03-30T02:30:00+08:00')
 ];
 const result=h.wfPublishedCoverageSlices([window],shifts,absences)[0].slices;
 assert.deepEqual(result.map(x=>[new Date(x.start).toISOString(),new Date(x.end).toISOString(),x.covered,x.missing]),[
  ['2026-03-29T14:00:00.000Z','2026-03-29T17:00:00.000Z',2,0],
  ['2026-03-29T17:00:00.000Z','2026-03-29T18:30:00.000Z',1,1],
  ['2026-03-29T18:30:00.000Z','2026-03-29T22:00:00.000Z',2,0]
 ]);
 assert.equal(h.wfPublishedCoverageSlices([window],[],[])[0].slices[0].missing,2);
});

test('published coverage needs verified role and complete selected branch data; manager cannot start a tenant-wide read',async()=>{
 const manager=staffingFixture({actor:'manager'});
 assert.equal(manager.helpers.wfStaffingPanel(),'');await assert.rejects(manager.helpers.wfRunStaffingCoverage(),/負責人或人資/);
 assert.equal(manager.calls.length,0);
 let f;let roleReads=0;
 f=staffingFixture({actor:'hr',answer:(table,q)=>{
  assert.equal(q.get('tenant_id'),'eq.'+f.tenant);
  if(q.getAll('id').some(x=>x.startsWith('gt.')))return [];
  if(table==='wm_members'&&q.has('user_id')){
   roleReads++;assert.equal(q.get('user_id'),'eq.'+f.user);
   return [{id:draftId(1),tenant_id:f.tenant,user_id:f.user,status:'active',role:'hr'}];
  }
  if(table==='wm_staffing_requirements'){
   assert.equal(q.get('branch_id'),'eq.'+f.branch);
   return [{...staffingRule,id:draftId(2),tenant_id:f.tenant,branch_id:f.branch}];
  }
  if(table==='wm_shifts'){
   assert.equal(q.get('status'),'eq.published');
   assert.equal(q.get('ends_at'),'gt.2026-03-29T14:00:00.000Z');
   assert.equal(q.get('starts_at'),'lt.2026-03-29T16:00:00.000Z');
   return [{...staffingSpan(draftId(3),'2026-03-29T21:30:00+08:00','2026-03-30T06:00:00+08:00'),
    id:draftId(4),tenant_id:f.tenant,branch_id:f.branch,status:'published'}];
  }
  if(table==='wm_members'&&q.has('id'))return [{id:draftId(3),tenant_id:f.tenant}];
  assert.equal(table,'wm_requests');assert.equal(q.get('member_id'),'in.('+draftId(3)+')');assert.equal(q.get('status'),'eq.approved');
  return [];
 }});
 await f.helpers.wfRunStaffingCoverage();
 assert.equal(roleReads,2);
 assert.match(f.helpers.wfStaffingPanel(),/缺 1 人/);
 assert.match(f.helpers.wfStaffingPanel(),/不是實際到班/);
 assert.ok(f.calls.some(([_,q])=>q.getAll('id').some(x=>x.startsWith('gt.'))),'even a short page is followed by a completion check');
});

test('missing roster or rolled-back scope cannot create misleading staffing counts',async()=>{
 let f;
 f=staffingFixture({answer:(table,q)=>{
  if(q.getAll('id').some(x=>x.startsWith('gt.')))return [];
  if(table==='wm_members'&&q.has('user_id'))return [{id:draftId(1),tenant_id:f.tenant,user_id:f.user,status:'active',role:'owner'}];
  if(table==='wm_staffing_requirements')return [{...staffingRule,id:draftId(2),tenant_id:f.tenant,branch_id:f.branch}];
  if(table==='wm_shifts')return [{...staffingSpan(draftId(9),'2026-03-29T21:30:00+08:00','2026-03-30T06:00:00+08:00'),
   id:draftId(4),tenant_id:f.tenant,branch_id:f.branch,status:'published'}];
  return [];
 }});
 await assert.rejects(f.helpers.wfRunStaffingCoverage(),/人員資料不完整/);
 assert.equal(f.helpers.value(),null);
 let release;
 const old=staffingFixture({answer:()=>new Promise(r=>{release=r;})});
 const pending=old.helpers.wfRunStaffingCoverage();
 old.state.date='2026-03-30';
 release([]);
 await assert.rejects(pending,/範圍已變更/);
 assert.equal(old.helpers.value(),null);
});

test('more rows always need advancing canonical tenant keysets, never a partial result',async()=>{
 let f;
 f=staffingFixture({answer:()=>[{id:draftId(4),tenant_id:f.tenant}]});
 await assert.rejects(f.helpers.wfReadTenantKeyset('wm_shifts',{},f.tenant,()=>{}),/分頁異常/);
 assert.equal(f.calls.length,2);
 const other=staffingFixture({answer:()=>[{id:draftId(4),tenant_id:'wrong'}]});
 await assert.rejects(other.helpers.wfReadTenantKeyset('wm_shifts',{},other.tenant,()=>{}),/分頁異常/);
});


test('published coverage includes preceding overnight and clips both view edges while retaining rule labels',()=>{
 const {helpers:h}=staffingFixture();
 const rule={weekday:1,starts_local:'22:00',ends_local:'02:00',needed:3};
 const utc=x=>new Date(x).toISOString();
 const [startDay]=h.wfStaffingWindows([rule],['2026-12-07']);
 assert.equal(utc(startDay.start),'2026-12-07T14:00:00.000Z');
 assert.equal(utc(startDay.end),'2026-12-07T16:00:00.000Z');
 assert.equal(utc(startDay.ruleEnd),'2026-12-07T18:00:00.000Z');
 const [nextDay]=h.wfStaffingWindows([rule],['2026-12-08']);
 assert.equal(utc(nextDay.ruleStart),'2026-12-07T14:00:00.000Z');
 assert.equal(utc(nextDay.start),'2026-12-07T16:00:00.000Z');
 assert.equal(utc(nextDay.end),'2026-12-07T18:00:00.000Z');
 const monthDays=h.wfStaffingDays('2026-12-08','month');
 const first=h.wfStaffingWindows([rule],monthDays)[0];
 assert.equal(utc(first.start),'2026-11-30T16:00:00.000Z');
 assert.equal(utc(first.ruleStart),'2026-11-30T14:00:00.000Z');
 const sunday={...rule,weekday:0};
 const week=h.wfStaffingWindows([sunday],h.wfStaffingDays('2026-12-09','week'));
 assert.equal(utc(week[0].start),'2026-12-06T16:00:00.000Z');
 assert.equal(utc(week.at(-1).end),'2026-12-13T16:00:00.000Z');
 assert.equal(utc(week.at(-1).ruleEnd),'2026-12-13T18:00:00.000Z');
});

function shiftAuditFixture({role='owner',read}={}){
 const tenant=draftId(80),shift=draftId(81),user=draftId(82),old=draftId(83),next=draftId(84);
 const state={mode:'real',token:'authenticated',tenantId:tenant,tab:'schedule',date:'2026-12-03',scheduleView:'day',
  user:{id:user},data:{shifts:[{id:shift,tenant_id:tenant,status:'published',updated_at:'2026-12-03T03:00Z'}],
  members:[{id:old,tenant_id:tenant,display_name:'舊班人員'},{id:next,tenant_id:tenant,display_name:'新班人員'}]}};
 const calls=[],activeRole={value:role};
 const envelope={id:shift,tenant,own:user,old,next};
 const start=app.indexOf('function wfCanSeeShiftAudit('),end=app.indexOf('function calendarRows(',start);
 const pages=app.indexOf('async function wfReadTenantKeyset('),pagesEnd=app.indexOf('async function wfRunStaffingCoverage(',pages);
 assert.ok(start>=0&&end>start&&pages>=0&&pagesEnd>pages,'scoped shift audit UI and keyset must exist');
 const api=new Function('app','calendarRows','role','wfWorkspaceScope','query','taiStamp',
  app.slice(start,end)+app.slice(pages,pagesEnd)+';return {wfCurrentAuditShift,wfReadShiftAudit};')(
  state,()=>state.data.shifts,()=>activeRole.value,()=>state.tenantId+'|'+state.user.id,async(name,raw)=>{
   const q=new URLSearchParams(raw);calls.push([name,q]);
   if(q.get('id')?.startsWith('gt.'))return [];
   if(read){
    const replacement=await read(name,q,envelope);
    if(replacement!==undefined)return replacement;
   }
   if(name==='wm_members')return [{tenant_id:tenant,user_id:user,role:activeRole.value,status:'active'}];
   if(name==='wm_audit')return [{id:draftId(91),tenant_id:tenant,target_type:'shift',target_id:shift,action:'shift_time_moved',
    at:'2026-12-03T04:00Z',old_start:'2026-12-03T05:00Z',old_end:'2026-12-03T06:00Z',
    new_start:'2026-12-03T06:00Z',new_end:'2026-12-03T07:00Z',hidden_actor_id:'excluded'}];
   return [{id:draftId(92),tenant_id:tenant,shift_id:shift,old_member_id:old,new_member_id:next,changed_at:'2026-12-03T05:00Z'}];
  },String);
 return {api,state,calls,role:activeRole,id:shift,tenant,user};
}

test('selected actual move/swap timeline reads only exact shift fields, orders real prior/new witnesses, and returns no IDs',async()=>{
 const f=shiftAuditFixture({role:'hr'});
 const rows=await f.api.wfReadShiftAudit(f.id);
 assert.deepEqual(rows.map(x=>[x.event,x.old,x.next]),[
  ['換班分配變更','舊班人員','新班人員'],
  ['改期','2026-12-03T05:00Z ～ 2026-12-03T06:00Z','2026-12-03T06:00Z ～ 2026-12-03T07:00Z']
 ]);
 assert.ok(rows.every(x=>!Object.hasOwn(x,'id')&&!Object.hasOwn(x,'actor_id')));
 for(const [table,q] of f.calls){
  assert.equal(q.get('tenant_id'),'eq.'+f.tenant);
  assert.ok(!q.get('select').includes('actor_id'));
  if(table==='wm_members')assert.equal(q.get('user_id'),'eq.'+f.user);
  if(table==='wm_audit'){
   assert.equal(q.get('target_id'),'eq.'+f.id);assert.equal(q.get('action'),'eq.shift_time_moved');assert.equal(q.get('target_type'),'eq.shift');
   assert.ok(q.get('select').includes('old_start:details->>old_start'));
   assert.ok(!q.get('select').includes(',details,'));
  }
  if(table==='wm_shift_revisions')assert.equal(q.get('shift_id'),'eq.'+f.id);
 }
});

test('ordinary manager, unselected history, and lost server role never initiate or complete history',async()=>{
 const m=shiftAuditFixture({role:'manager'});
 await assert.rejects(m.api.wfReadShiftAudit(m.id),/負責人／人資/);
 assert.equal(m.calls.length,0);
 const notSelected=shiftAuditFixture();
 await assert.rejects(notSelected.api.wfReadShiftAudit(draftId(99)),/已發布/);
 assert.equal(notSelected.calls.length,0);
 let roles=0;const f=shiftAuditFixture({read:(name,_q,e)=>{
  if(name==='wm_members'&&++roles===2)return [{tenant_id:e.tenant,user_id:e.own,role:'manager',status:'active'}];
 }});
 await assert.rejects(f.api.wfReadShiftAudit(f.id),/查閱權限/);
});

test('old selected shift, tenant, or modal cannot republish history after asynchronous replacement',async()=>{
 for(const change of [
  f=>{f.state.data.shifts[0].updated_at='different';},
  f=>{f.state.tenantId='other';},
  f=>{f.state.date='2026-12-04';}
 ]){
  let release,begin;
  const pending=new Promise(r=>{release=r;}),started=new Promise(r=>{begin=r;});
  const f=shiftAuditFixture({read:name=>{if(name==='wm_audit'){begin();return pending;}}});
  const response=f.api.wfReadShiftAudit(f.id);
  await started;change(f);release([]);
  await assert.rejects(response,/範圍已變更/);
  assert.ok(!f.calls.some(([table])=>table==='wm_shift_revisions'));
 }
 const closed=shiftAuditFixture();
 await assert.rejects(closed.api.wfReadShiftAudit(closed.id,()=>false),/範圍已變更/);
 assert.equal(closed.calls.length,0);
});

test('shift history forgery or malformed dates fail rather than show partial or identity data',async()=>{
 const invalid=shiftAuditFixture({read:(table,_q,e)=>table==='wm_audit'?
  [{id:draftId(98),tenant_id:e.tenant,target_type:'shift',target_id:e.id,action:'shift_time_moved',at:'not-a-timestamp'}]:undefined});
 await assert.rejects(invalid.api.wfReadShiftAudit(invalid.id),/改期紀錄不完整/);
 const invalidShift=shiftAuditFixture({read:(table,_q,e)=>table==='wm_shift_revisions'?
  [{id:draftId(98),tenant_id:e.tenant,shift_id:draftId(99),old_member_id:e.old,new_member_id:e.next,changed_at:'2026-12-03T00:00Z'}]:undefined});
 await assert.rejects(invalidShift.api.wfReadShiftAudit(invalidShift.id),/換班紀錄不完整/);
 const missingName=shiftAuditFixture();missingName.state.data.members=[];
 const rows=await missingName.api.wfReadShiftAudit(missingName.id);
 assert.equal(rows[0].old,'目前名冊未列此員工');
});

function calendarExportFixture({role='manager',send,mode='real',date='2027-01-20',view='day'}={}){
 const tenant=draftId(70),own=draftId(71),user=draftId(72),other=draftId(73),branch=draftId(74);
 const calls=[],downloads=[],printed=[],mounted=new Map(),listeners=new Map(),roles={value:role};
 const doc={body:{appendChild(el){if(el.id)mounted.set(el.id,el);}},
  getElementById:id=>mounted.get(id),createElement:()=>({click(){downloads.at(-1).name=this.download;},remove(){mounted.delete(this.id);}})};
 const win={addEventListener:(type,f)=>listeners.set(type,f),removeEventListener:(type,f)=>{if(listeners.get(type)===f)listeners.delete(type);},
  print(){printed.push(doc.getElementById('wfSchedulePrintSheet').innerHTML);listeners.get('afterprint')();}};
 const state={tab:'schedule',date,scheduleView:view,tenantId:tenant,user:{id:user},mode,token:'fixture',data:{shifts:[]}};
 const a=app.indexOf('function exportCalendar()'),b=app.indexOf('function dateCard(',a);
 const c=app.indexOf('function wfStaffingDays('),d=app.indexOf('function wfStaffingWindows(',c);
 const p=app.indexOf('async function wfReadTenantKeyset('),q=app.indexOf('async function wfRunStaffingCoverage(',p);
 assert.ok(a>0&&b>a&&c>0&&d>c&&p>0&&q>p&&app.slice(a,b).includes('wfExportScopedSchedule'));
 const code=app.slice(a,b)+app.slice(c,d)+app.slice(p,q)+';return {exportCalendar,wfExportScopedSchedule,wfCancelledPanel,wfReadCancelledHistory};';
 const personRows=[{id:own,tenant_id:tenant,employee_code:'0001',display_name:'虛構員工'},{id:other,tenant_id:tenant,employee_code:'QA-2',display_name:'另一位'}];
 const env=new Function('app','wfWorkspaceScope','role','query','dayAdd','taiStamp','reportCell','wfDetailXlsxBlob','Blob','URL','document','setTimeout','calendarRows','render','person','branch','panel','table','tr','esc','status','window',code)(
  state,()=>state.tenantId+'|'+state.user.id,()=>roles.value,
  async(name,params)=>{
   const qp=new URLSearchParams(params);calls.push([name,qp]);
   if(qp.getAll('id').some(x=>x.startsWith('gt.')))return [];
   const override=send?.(name,qp,{tenant,own,user,other,branch});
   if(override!==undefined)return override;
   if(name==='wm_members'&&qp.has('user_id'))return [{id:own,tenant_id:tenant,user_id:user,role:roles.value,status:'active'}];
   if(name==='wm_members')return personRows.filter(x=>qp.get('id').includes(x.id));
   if(name==='wm_branches')return [{id:branch,tenant_id:tenant,name:'虛構分店'}];
   if(name==='wm_shifts')return [
    {id:draftId(81),tenant_id:tenant,member_id:own,branch_id:branch,status:'published',starts_at:'2027-01-20T23:30:00+08:00',ends_at:'2027-01-21T02:00:00+08:00'},
    ...(['owner','hr','manager'].includes(roles.value)?[{id:draftId(82),tenant_id:tenant,member_id:other,branch_id:branch,status:'draft',
     starts_at:'2027-01-20T14:00:00+08:00',ends_at:'2027-01-20T16:00:00+08:00'}]:[])
   ];
   throw Error('Unexpected test query');
  },
  (d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),String,
  v=>'"'+String(v??'').replaceAll('"','""')+'"',
  (rows,sheet)=>({rows,sheet}),
  class{constructor(parts){this.text=parts[0];}},
  {createObjectURL:b=>{downloads.push({payload:b});return 'fixture-url';},revokeObjectURL:()=>{}},
  doc,
  ()=>{},()=>[],()=>{},id=>personRows.find(m=>m.id===id),()=>({name:'虛構分店'}),
  (title,body,actions)=>title+'|'+actions+body,(title,rows)=>rows.join('~'),r=>r.join('|'),String,String,win);
 return {env,state,calls,downloads,roles,printed,mounted,listeners};
}
test('same scoped manager day yields equal CSV/XLSX rows with explicit draft and full overnight span',async()=>{
 const f=calendarExportFixture();
 await f.env.exportCalendar();await f.env.wfExportScopedSchedule('xlsx');
 assert.deepEqual(f.downloads.map(x=>x.name),['workforce-schedule-2027-01-20.csv','workforce-schedule-2027-01-20.xlsx']);
 const rows=f.downloads[1].payload.rows;
 assert.equal(f.downloads[1].payload.sheet,'schedule');
 assert.deepEqual(rows.slice(1).map(r=>r.at(-1)),['draft','published']);
 assert.equal(rows[2][4],'2027-01-21T02:00:00+08:00');
 assert.match(f.downloads[0].payload.text,/"2027-01-21T02:00:00\+08:00","published"/);
 const shifts=f.calls.filter(([name,p])=>name==='wm_shifts'&&!p.get('id'));
 assert.equal(shifts.length,2);
 for(const [_,p] of shifts){
  assert.deepEqual(p.getAll('starts_at'),['gte.2027-01-19T16:00:00.000Z','lt.2027-01-20T16:00:00.000Z']);
  assert.equal(p.get('status'),'in.(draft,published)');
 }
});

test('employee scope sends only own published shifts; week and month use exact Taiwan start bounds',async()=>{
 for(const [view,bounds] of [
  ['week',['gte.2026-12-27T16:00:00.000Z','lt.2027-01-03T16:00:00.000Z']],
  ['month',['gte.2026-11-30T16:00:00.000Z','lt.2026-12-31T16:00:00.000Z']]
 ]){
  const f=calendarExportFixture({role:'employee',view,date:'2026-12-31',send:(table,p,fixture)=>{
   if(table==='wm_shifts'){
    assert.equal(p.get('status'),'eq.published');
    assert.equal(p.get('member_id'),'eq.'+fixture.own);
    assert.deepEqual(p.getAll('starts_at'),bounds);
    return [];
   }
  }});
  await f.env.wfExportScopedSchedule('xlsx');
  assert.equal(f.downloads[0].payload.rows.length,1,'genuine empty result exports header only');
 }
 const injected=calendarExportFixture({role:'employee',send:(table,_p,f)=>table==='wm_shifts'?[{
  id:draftId(81),tenant_id:f.tenant,member_id:f.other,branch_id:f.branch,status:'draft',
  starts_at:'2027-01-20T14:00:00+08:00',ends_at:'2027-01-20T16:00:00+08:00'}]:undefined});
 await assert.rejects(injected.env.exportCalendar(),/班表回應超出/);
 assert.equal(injected.downloads.length,0);
});

test('incomplete names, a capped demo snapshot, or stale scope/date cannot download a partial roster',async()=>{
 const f=calendarExportFixture({send:(table,q)=>table==='wm_members'&&!q.has('user_id')?[]:undefined});
 await assert.rejects(f.env.exportCalendar(),/不完整/);assert.equal(f.downloads.length,0);
 const demo=calendarExportFixture({mode:'demo'});demo.state.data.shifts=Array(600).fill({});
 await assert.rejects(demo.env.wfExportScopedSchedule('xlsx'),/快照不完整/);
 assert.equal(demo.downloads.length,0);
 for(const mutate of [f=>{f.state.date='2027-01-21';},f=>{f.state.tenantId=draftId(99);},f=>{f.roles.value='employee';}]){
  let release,begin;
  const waiting=new Promise(r=>{release=r;}),started=new Promise(r=>{begin=r;});
  const f=calendarExportFixture({send:name=>{if(name==='wm_shifts'){begin();return waiting;}}});
  const pending=f.env.wfExportScopedSchedule('xlsx');await started;mutate(f);release([]);
  await assert.rejects(pending,/未下載/);assert.equal(f.downloads.length,0);
 }
});


test('schedule print gets the missing selected-period rows, does not print UI and disposes its document',async()=>{
 const f=calendarExportFixture();
 assert.deepEqual(f.state.data.shifts,[],'the calendar snapshot has no shifts');
 await f.env.wfExportScopedSchedule('print');
 assert.equal(f.printed.length,1);
 assert.match(f.printed[0],/2027-01-20.*2 筆班次/);
 assert.match(f.printed[0],/另一位.*草稿/);
 assert.match(f.printed[0],/虛構員工.*2027-01-21T02:00:00.*已發布/);
 assert.doesNotMatch(f.printed[0],/data-action|取消班次|新增班次/);
 assert.equal(f.mounted.size,0);assert.equal(f.listeners.size,0);
 const employee=calendarExportFixture({role:'employee'});
 await employee.env.wfExportScopedSchedule('print');
 assert.match(employee.printed[0],/1 筆班次/);assert.doesNotMatch(employee.printed[0],/另一位|草稿/);
});
test('a print read failure or role change must not open the native print dialog',async()=>{
 const broken=calendarExportFixture({send:t=>{if(t==='wm_shifts')throw Error('unavailable');}});
 await assert.rejects(broken.env.wfExportScopedSchedule('print'),/unavailable/);
 assert.equal(broken.printed.length,0);assert.equal(broken.mounted.size,0);
 let started,release;
 const began=new Promise(r=>{started=r;}),waiting=new Promise(r=>{release=r;});
 const f=calendarExportFixture({send:t=>{if(t==='wm_shifts'){started();return waiting;}}});
 const request=f.env.wfExportScopedSchedule('print');await began;
 f.roles.value='employee';release([]);
 await assert.rejects(request,/範圍已變更/);
 assert.equal(f.printed.length,0);assert.equal(f.mounted.size,0);
});

const cancelled=(scope,overrides={})=>({id:draftId(91),tenant_id:scope.tenant,member_id:scope.other,branch_id:scope.branch,
 status:'cancelled',starts_at:'2027-01-20T23:30:00+08:00',ends_at:'2027-01-21T02:00:00+08:00',...overrides});
test('SCH-04 cancelled history reads exact local day with existing role and stays out of ordinary export',async()=>{
 const f=calendarExportFixture({send:(table,q,scope)=>{
  if(table==='wm_shifts'&&q.get('status')==='eq.cancelled'){
   assert.equal(q.get('tenant_id'),'eq.'+scope.tenant);
   assert.deepEqual(q.getAll('starts_at'),['gte.2027-01-19T16:00:00.000Z','lt.2027-01-20T16:00:00.000Z']);
   assert.doesNotMatch(q.get('select'),/created_by|updated_at|notes/);
   return [cancelled(scope)];
  }
 }});
 assert.match(f.env.wfCancelledPanel(),/尚未查詢/);
 await f.env.wfReadCancelledHistory();
 const screen=f.env.wfCancelledPanel();assert.match(screen,/另一位.*23:30:00.*02:00:00.*cancelled/);
 assert.match(screen,/class="wf-cancelled-history"/);
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 assert.match(css,/@media print\s*\{\s*\.wf-cancelled-history\s*\{\s*display:\s*none\s*!important/);
 assert.doesNotMatch(screen,/批次發布|data-shift-id|moveShift|shiftAudit|cancelShift/);
 await f.env.wfExportScopedSchedule('xlsx');
 assert.deepEqual(f.downloads[0].payload.rows.slice(1).map(r=>r.at(-1)),['draft','published']);
 await f.env.exportCalendar();
 assert.doesNotMatch(f.downloads[1].payload.text,/cancelled/);
 assert.match(f.downloads[1].payload.text,/"draft".*"published"/s);
 f.state.data={shifts:[]};
 assert.match(f.env.wfCancelledPanel(),/尚未查詢/);
 await f.env.wfReadCancelledHistory();
 assert.match(f.env.wfCancelledPanel(),/另一位/);
});
test('employee or Demo cannot read or display cancellation history, and cross-tenant rows fail closed',async()=>{
 for(const args of [{role:'employee'},{mode:'demo'}]){
  const f=calendarExportFixture(args);assert.equal(f.env.wfCancelledPanel(),'');
  await assert.rejects(f.env.wfReadCancelledHistory(),/無權/);assert.equal(f.calls.length,0);
 }
 const f=calendarExportFixture({send:(table,q,scope)=>table==='wm_shifts'?[cancelled(scope,{tenant_id:draftId(99)})]:undefined});
 await f.env.wfReadCancelledHistory();
 assert.match(f.env.wfCancelledPanel(),/查詢失敗/);assert.doesNotMatch(f.env.wfCancelledPanel(),/另一位/);
});
test('late cancelled rows after A to B to A calendar navigation are discarded',async()=>{
 let release,start;const started=new Promise(r=>{start=r;}),pause=new Promise(r=>{release=r;});
 const f=calendarExportFixture({send:(table,q,scope)=>table==='wm_shifts'?(start(),pause.then(()=>[cancelled(scope)])):undefined});
 const active=f.env.wfReadCancelledHistory();await started;
 f.state.date='2027-01-21';assert.match(f.env.wfCancelledPanel(),/尚未查詢/);
 f.state.date='2027-01-20';release();await active;
 assert.match(f.env.wfCancelledPanel(),/尚未查詢/);assert.doesNotMatch(f.env.wfCancelledPanel(),/另一位/);
});


function activeCalendarFixture({canManage=true,confirmChange,patchResult}={}){
 const tenant='51200000-0000-4000-8000-000000000001';
 const a='51200000-0000-4000-8000-000000000002',b='51200000-0000-4000-8000-000000000003';
 const mk=(id,state,day)=>({id,tenant_id:tenant,member_id:'only fixture',branch_id:'branch',status:state,
  starts_at:day+'T14:00:00Z',ends_at:day+'T20:00:00Z',updated_at:'2027-01-01T00:00:00.0100+00:00'});
 const rows=[mk(a,'draft','2027-01-20'),mk(b,'published','2027-01-20'),mk('nearby','published','2027-01-21'),
  mk('late-month','published','2027-01-31'),mk('outside-month','published','2027-02-01'),mk('removed','cancelled','2027-01-20')];
 const ui={},calls=[],writes=[],confirmations=[],focused=[];
 const state={mode:'real',token:'synthetic',tenantId:tenant,tab:'schedule',date:'2027-01-20',scheduleView:'day',data:{shifts:rows}};
 let scope='fixture';
 const part=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>0&&b>a);return app.slice(a,b);};
 const env=new Function('app','URLSearchParams','manager','today','taiDay','taiTime','taiStamp','dayAdd','personLabel','branch','status','rowButtons',
  'heading','panel','table','tr','esc','$','wfWorkspaceScope','confirm','call','action','document',
  'function wfCanEditSchedule(){return manager();}'+part('function schedule(){','// The status is inferred')+part('function calendarRows(){','// Explicit review before publishing')+
  part('function wfScheduleCardTime(', "$('appContent').addEventListener('change'")+
  ';function render(){schedule();} return {schedule,calendarRows,dateCard,wfStepScheduleDate,wfChangeVisibleShiftStatus,wfPatchSingleShiftStatus,wfSelectScheduleMonthDay,wfScheduleMonthFocus};')(
   state,URLSearchParams,()=>canManage,()=> '2027-01-20',
   x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x)),
   String,String,(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),id=>id,()=>({name:'Fixture branch'}),
   v=>'<i>'+v+'</i>',id=>canManage?'act:'+id:'',
   ()=>{},(title,body)=>'<section>'+title+body+'</section>',(head,records)=>records.join(''),r=>r.join('|'),String,()=>ui,()=>scope,
   msg=>{confirmations.push(msg);return confirmChange?.(state,rows,()=>{scope='new-auth';})??true;},
   async(path,method,body,token,retry)=>{
    calls.push([path,method,body,token,retry]);return patchResult??[{id:a,tenant_id:tenant,status:'published'}];
   },async(name,params)=>{writes.push([name,params]);},{querySelector:sel=>({focus:()=>focused.push(sel)})});
 return {env,state,rows,ui,calls,writes,confirmations,focused};
}
test('day/week/month active details use the same start-date projection as cards, with labels and no cancelled action',()=>{
 const f=activeCalendarFixture();
 for(const [view,title,wanted] of [
  ['day','當日班表明細',['draft','published']],
  ['week','本週班表明細',['draft','published','nearby']],
  ['month','本月班表明細',['draft','published','nearby','late-month']]
 ]){
  f.state.scheduleView=view;f.env.schedule();const html=f.ui.innerHTML;
  const ids=[...html.matchAll(/data-shift-id="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(ids.length,wanted.length);
  assert.match(html,new RegExp(title));assert.match(html,/草稿/);assert.match(html,/已發布/);
  assert.doesNotMatch(html,/act:removed|data-shift-id="removed"|act:outside-month|data-shift-id="outside-month"/);
  assert.equal(html.includes('act:nearby'),view!=='day');
  assert.equal(html.includes('act:late-month'),view==='month');
 }
 const staff=activeCalendarFixture({canManage:false});staff.env.schedule();
 assert.match(staff.ui.innerHTML,/草稿/);assert.doesNotMatch(staff.ui.innerHTML,/act:|draggable=/);
});
test('single shift confirmation accepts only the current active row and fences date, identity and version changes',async()=>{
 const f=activeCalendarFixture();
 await assert.rejects(f.env.wfChangeVisibleShiftStatus('removed','cancelled'),/找不到/);
 await assert.rejects(f.env.wfChangeVisibleShiftStatus('nearby','cancelled'),/找不到/);
 await assert.rejects(f.env.wfChangeVisibleShiftStatus(f.rows[0].id,'cancelled'),/找不到/);
 const denied=activeCalendarFixture({canManage:false});
 await assert.rejects(denied.env.wfChangeVisibleShiftStatus(denied.rows[0].id,'published'),/找不到/);
 for(const confirmChange of [
  state=>{state.date='2027-01-21';return true;},
  (state,rows)=>{rows[0].updated_at='2027-02-02T00:00:00Z';return true;},
  (state,rows,advanceScope)=>{advanceScope();return true;}
 ]){
  const stale=activeCalendarFixture({confirmChange});
  await assert.rejects(stale.env.wfChangeVisibleShiftStatus(stale.rows[0].id,'published'),/已變更/);
  assert.equal(stale.writes.length,0);
 }
 await f.env.wfChangeVisibleShiftStatus(f.rows[0].id,'published');
 assert.equal(f.writes.length,1);assert.equal(f.writes[0][1].expected_status,'draft');
 assert.equal(f.writes[0][1].expected_updated_at,f.rows[0].updated_at);
});
test('single-shift status update keeps exact tenant, prior status and version and fails without one matching returned row',async()=>{
 const data=f=>({id:f.rows[0].id,status:'published',expected_status:'draft',expected_updated_at:f.rows[0].updated_at});
 const f=activeCalendarFixture();await f.env.wfPatchSingleShiftStatus(data(f),f.state.tenantId);
 const [url,method,body,,retry]=f.calls[0],q=new URLSearchParams(url.split('?')[1]);
 assert.equal(method,'PATCH');assert.equal(body.status,'published');assert.equal(retry,false);
 assert.equal(q.get('tenant_id'),'eq.'+f.state.tenantId);assert.equal(q.get('id'),'eq.'+f.rows[0].id);
 assert.equal(q.get('status'),'eq.draft');assert.equal(q.get('updated_at'),'eq.'+f.rows[0].updated_at);
 for(const result of [[],[{id:f.rows[0].id,tenant_id:'foreign',status:'published'}]]){
  const rejected=activeCalendarFixture({patchResult:result});
  await assert.rejects(rejected.env.wfPatchSingleShiftStatus(data(rejected),rejected.state.tenantId),/未更新/);
 }
 await assert.rejects(f.env.wfPatchSingleShiftStatus({...data(f),expected_status:'cancelled'},f.state.tenantId),/版本/);
 assert.equal(f.calls.length,1);
});


test('calendar navigation labels and date steps match current day, week and clamped month',()=>{
 const f=activeCalendarFixture();
 for(const [mode,labels] of [['day',['上一天','下一天']],['week',['上一週','下一週']],['month',['上個月','下個月']]]){
  f.state.scheduleView=mode;f.env.schedule();
  for(const label of labels)assert.ok(f.ui.innerHTML.includes(label));
 }
 for(const [from,view,step,to] of [
  ['2027-01-20','day',-1,'2027-01-19'],['2027-01-31','day',1,'2027-02-01'],
  ['2026-12-30','week',1,'2027-01-06'],['2027-01-06','week',-1,'2026-12-30'],
  ['2026-12-31','month',1,'2027-01-31'],['2027-01-31','month',-1,'2026-12-31'],
  ['2027-01-31','month',1,'2027-02-28'],['2028-01-31','month',1,'2028-02-29'],
  ['2028-03-31','month',-1,'2028-02-29']
 ])assert.equal(f.env.wfStepScheduleDate(from,view,step),to);
});

function employeeCalendarFixture({onGet,adjustCount,roleValue='employee',mode='real',activeId,wire,teamLookup}={}){
 const ids=(n)=>'71900000-0000-4000-8000-'+String(n).padStart(12,'0');
 const tenant=ids(1),user=ids(2),own=ids(3),branchId=ids(4),peer=ids(5);
 const mk=(n,starts,extra={})=>({id:ids(n),tenant_id:tenant,member_id:own,branch_id:branchId,status:'published',updated_at:'2027-01-01T10:10:00Z',
  starts_at:starts,ends_at:new Date(Date.parse(starts)+7*3600000).toISOString(),...extra});
 const rows=wire||[
  mk(10,'2027-01-31T13:00:00Z'),mk(11,'2027-01-31T15:00:00Z'),
  mk(12,'2027-01-31T16:00:00Z'),mk(13,'2027-01-31T14:00:00Z',{member_id:peer}),
  mk(14,'2027-01-31T14:30:00Z',{status:'draft'}),mk(15,'2027-01-31T15:30:00Z',{status:'cancelled'})];
 const snapshot=Array.from({length:600},(_,i)=>mk(100+i,'2027-02-16T12:00:00Z'));
 const state={mode,token:'synthetic',tenantId:tenant,tab:'schedule',date:'2027-01-31',scheduleView:'day',
  user:{id:user},data:{shifts:snapshot}};
 const ui={},traffic=[];
 const part=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>0&&b>a,start);return app.slice(a,b);};
 const ownRows=(criteria)=>rows.filter(r=>
  criteria.get('tenant_id')==='eq.'+r.tenant_id&&(!criteria.has('member_id')||criteria.get('member_id')==='eq.'+r.member_id||criteria.get('member_id').slice(4,-1).split(',').includes(r.member_id))&&
  (criteria.get('status')==='eq.'+r.status||(criteria.get('status')==='in.(draft,published)'&&['draft','published'].includes(r.status)))&&criteria.getAll('starts_at').every(v=>
    v.startsWith('gte.')?Date.parse(r.starts_at)>=Date.parse(v.slice(4)):Date.parse(r.starts_at)<Date.parse(v.slice(3))));
 const dayAdd=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
 const taiDay=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
 let draws=0,generation=0;
 const calendar=part('function calendarRows(){','function wfStepScheduleDate(');
 const scheduleSrc=part('function schedule(){','// The status is inferred');
 const dates=part('function wfStaffingDays(','function wfStaffingWindows(');
 const roleCode=part('async function wfVerifyScopedScheduleRole(','async function wfScheduleExportRows(');
 const nodeSrc=calendar+dates+roleCode+scheduleSrc+part('function wfScheduleCardTime(', "$('appContent').addEventListener('change'");
 const f=new Function('app','URLSearchParams','manager','role','today','taiDay','taiTime','taiStamp','dayAdd','personLabel','branch','status','rowButtons',
  'heading','panel','table','tr','esc','$','wfWorkspaceScope','query','call','wfReadTenantKeyset','onDraw',
  'function wfCanEditSchedule(){return manager();}'+nodeSrc+' function render(){onDraw();schedule();} return {render,schedule,calendarRows,wfLoadPeriodCalendar,wfPeriodCalendarContext,wfPeriodCalendarCurrent,wfReadPeriodCalendarRows,drop:()=>{wfPeriodCalendarState=null;}};')(
   state,URLSearchParams,()=>roleValue!=='employee'||mode==='demo',()=>roleValue,()=> '2027-01-31',taiDay,String,String,dayAdd,
   id=>id===own?'本人虛構':'同事虛構',()=>({name:'虛構分店'}),
   s=>'<i>'+s+'</i>',()=>'',()=>{},(title,body)=>'<section>'+title+body+'</section>',(head,records)=>records.join(''),r=>r.join('|'),String,()=>ui,
   ()=>tenant+'|'+(generation),async(table,query)=>{
    const q=new URLSearchParams(query);traffic.push(['GET',table,q]);
    assert.equal(table,'wm_members');assert.equal(q.get('tenant_id'),'eq.'+tenant);
    if(q.get('select')==='id,org_managed_unit_ids'){assert.equal(q.get('id'),'eq.'+own);return [{id:own,org_managed_unit_ids:null}];}
    assert.equal(q.get('user_id'),'eq.'+user);assert.equal(q.get('status'),'eq.active');
    return [{id:activeId?.()??own,tenant_id:tenant,user_id:user,role:roleValue,status:'active'}];
   },
   async(path,m,body,token)=>{
    const [route,query]=path.split('?'),q=new URLSearchParams(query);traffic.push([m,route,q]);
    assert.equal(m,'HEAD');assert.equal(token,'synthetic');assert.equal(body,null);assert.equal(q.get('select'),'id');
    const total=ownRows(q).length;return adjustCount?.(total,traffic)??total;
   },async(table,q,tenantArg,check)=>{
    traffic.push(['GET',table,q]);assert.equal(tenantArg,tenant);
    if(table==='wm_members'){
     assert.equal(roleValue,'manager');assert.equal(q.get('status'),'eq.active');
     const matches=q.get('reports_to')==='in.('+own+')'?[{id:peer,tenant_id:tenant,reports_to:own,status:'active'}]:[];
     return teamLookup?teamLookup(matches,q,traffic):matches;
    }
    assert.equal(table,'wm_shifts');assert.equal(q.get('tenant_id'),'eq.'+tenant);
    if(roleValue==='employee'){assert.equal(q.get('member_id'),'eq.'+own);assert.equal(q.get('status'),'eq.published');}
    else {assert.equal(q.get('status'),'in.(draft,published)');assert.match(q.get('select'),/updated_at/);
     assert.equal(q.get('member_id'),roleValue==='manager'?'in.('+own+','+peer+')':null);}
    check();return onGet?onGet(ownRows(q),check,traffic):ownRows(q);
   },()=>draws++);
 return {f,state,rows,ui,traffic,own,peer,tenant,draws:()=>draws,advance:()=>{generation++;}};
}
test('employee date calendar loads authenticated own published rows outside the 600 recent snapshot; cross-night stays on Taiwan start day',async()=>{
 const n=employeeCalendarFixture();
 n.f.schedule();
 assert.match(n.ui.innerHTML,/正在核對你所選期間/);
 assert.doesNotMatch(n.ui.innerHTML,/無班次|班表明細|data-shift-id/);
 for(let i=0;i<10&&n.f.wfPeriodCalendarCurrent()?.status!=='ready';i++)await new Promise(r=>setImmediate(r));
 const shown=n.f.calendarRows();
 assert.equal(shown.length,2);assert.deepEqual(shown.map(r=>r.id),n.rows.slice(0,2).map(r=>r.id));
 assert.equal(shown[1].ends_at,'2027-01-31T22:00:00.000Z');
 assert.match(n.ui.innerHTML,/當日班表明細|已發布|本人虛構/);
 assert.doesNotMatch(n.ui.innerHTML,/同事虛構|草稿|draggable=/);
 const [[, ,q]]=n.traffic.filter(x=>x[0]==='HEAD');
 assert.deepEqual(q.getAll('starts_at'),['gte.2027-01-30T16:00:00.000Z','lt.2027-01-31T16:00:00.000Z']);
 assert.equal(n.traffic.filter(x=>x[0]==='HEAD').length,2);
 assert.equal(n.traffic.filter(x=>x[1]==='wm_members').length,2);
 n.state.date='2027-02-01';await n.f.wfLoadPeriodCalendar();
 assert.deepEqual(n.f.calendarRows().map(r=>r.id),[n.rows[2].id]);
});
test('employee calendar rejects rows outside the role/date and count mismatches before rendering, and can retry',async()=>{
 let bad=true;
 const n=employeeCalendarFixture({onGet(rows){return bad?[rows[0],{...rows[1],member_id:'foreign'}]:rows;}});
 await n.f.wfLoadPeriodCalendar();
 assert.match(n.ui.innerHTML,/無法核對.*重新查詢我的班表/);
 assert.doesNotMatch(n.ui.innerHTML,/無班次|班表明細|data-shift-id/);
 bad=false;await n.f.wfLoadPeriodCalendar(true);
 assert.equal(n.f.calendarRows().length,2);
 const excessive=employeeCalendarFixture({adjustCount:()=>5001});
 await excessive.f.wfLoadPeriodCalendar();
 assert.equal(excessive.f.wfPeriodCalendarCurrent().status,'error');
 assert.equal(excessive.traffic.filter(x=>x[1]==='wm_shifts').length,0);
 const drift=employeeCalendarFixture({adjustCount:(n,t)=>t.filter(x=>x[0]==='HEAD').length===1?n:n+1});
 await drift.f.wfLoadPeriodCalendar();
 assert.equal(drift.f.wfPeriodCalendarCurrent().status,'error');
});
test('old employee calendar response cannot overwrite A→B→A, logout, or a newer calendar repeat',async()=>{
 let release;
 const n=employeeCalendarFixture({onGet(rows,check,trace){
  return trace.filter(t=>t[1]==='wm_shifts').length===1?new Promise(r=>{release=()=>r(rows.slice(0,1));}):rows;
 }});
 const old=n.f.wfLoadPeriodCalendar();
 for(let i=0;i<10&&!release;i++)await new Promise(r=>setImmediate(r));
 assert.equal(typeof release,'function');
 n.state.date='2027-02-01';await n.f.wfLoadPeriodCalendar();
 n.state.date='2027-01-31';await n.f.wfLoadPeriodCalendar();
 release();await old;assert.equal(n.f.calendarRows().length,2);
 n.advance();n.state.tab='requests';assert.equal(n.f.wfPeriodCalendarCurrent(),null);
});
test('confirmed empty employee period is allowed to say no shifts; Demo remains a local snapshot',async()=>{
 const n=employeeCalendarFixture({wire:[]});await n.f.wfLoadPeriodCalendar();
 assert.match(n.ui.innerHTML,/無班次/);
 assert.equal(n.traffic.filter(x=>x[0]==='HEAD').length,2);
 assert.equal(n.traffic.some(x=>x[1]==='wm_shifts'),false);
 for(const info of [{mode:'demo'}]){
  const p=employeeCalendarFixture(info);p.f.schedule();
  assert.equal(p.traffic.length,0);assert.equal(p.f.wfPeriodCalendarCurrent(),null);
  assert.match(p.ui.innerHTML,/當日班表明細/);
 }
});

test('management calendar recovers selected-period team draft/published shifts outside latest 600 with exact version',async()=>{
 for(const roleValue of ['manager','hr','owner']){
  const n=employeeCalendarFixture({roleValue});await n.f.wfLoadPeriodCalendar();
  assert.equal(n.f.wfPeriodCalendarCurrent().status,'ready');const rows=n.f.calendarRows();
  assert.equal(rows.length,4);assert.ok(rows.every(r=>r.updated_at==='2027-01-01T10:10:00Z'));
  assert.deepEqual(new Set(rows.map(r=>r.status)),new Set(['draft','published']));
  assert.match(n.ui.innerHTML,/本人虛構/);assert.match(n.ui.innerHTML,/同事虛構/);
 }
});
test('manager refuses out-of-team or unversioned rows instead of exposing partial results',async()=>{
 for(const override of [{member_id:'71900000-0000-4000-8000-000000000099'},{updated_at:null}]){
  const n=employeeCalendarFixture({roleValue:'manager',onGet:rows=>rows.map((r,i)=>i?r:{...r,...override})});
  await n.f.wfLoadPeriodCalendar();assert.equal(n.f.wfPeriodCalendarCurrent().status,'error');
  assert.deepEqual(n.f.calendarRows(),[]);assert.match(n.ui.innerHTML,/重新查詢管理班表/);
  assert.doesNotMatch(n.ui.innerHTML,/本人虛構|同事虛構|無班次/);
 }
});

test('manager discards completed shift query when a reporting link is revoked during loading',async()=>{
 let seen=0;
 const n=employeeCalendarFixture({roleValue:'manager',teamLookup(rows){if(!rows.length)return rows;return ++seen===1?rows:[];}});
 await n.f.wfLoadPeriodCalendar();
 assert.equal(n.f.wfPeriodCalendarCurrent().status,'error');
 assert.deepEqual(n.f.calendarRows(),[]);assert.doesNotMatch(n.ui.innerHTML,/同事虛構|無班次|data-shift-id/);
});

function movePreviewFixture({freshRow,roleChange,recheck,mode='real'}={}){
 const id=draftId(39),tenant=draftId(40),user=draftId(41);
 const row={id,tenant_id:tenant,member_id:draftId(42),branch_id:draftId(43),status:'published',
  starts_at:'2026-09-01T14:00:00.000Z',ends_at:'2026-09-01T22:00:00.000Z',updated_at:'2026-08-29T08:00:00.000Z'};
 const state={tab:'schedule',mode,data:{shifts:[row]},date:'2026-09-01',scheduleView:'month',tenantId:tenant,user:{id:user}};
 const writes=[],reads=[];
 const a=app.indexOf('let wfShiftMove=null'),b=app.indexOf("async function commitShiftMove(",a);
 const make=new Function('app','manager','calendarRows','role','wfWorkspaceScope','wfVerifyScopedScheduleRole','query','action',
  'function wfCanEditSchedule(){return manager();}'+app.slice(a,b)+';return {wfShiftMoveSource,wfShiftMoveCurrent,wfShiftLocal,wfShiftMovePreview,wfSaveShiftMove};');
 const scope=()=>state.tenantId+'|'+state.user.id;
 const flow=make(state,()=>true,()=>state.data.shifts,()=> 'manager',scope,async(t,u,acting,check)=>{
  check();assert.deepEqual([t,u,acting],[tenant,user,'manager']);reads.push('role');
  if(roleChange)throw Error('權限已變更');
 },async(table,q)=>{
  assert.equal(table,'wm_shifts');q=new URLSearchParams(q);assert.equal(q.get('id'),'eq.'+id);
  assert.equal(q.get('tenant_id'),'eq.'+tenant);reads.push('shift');recheck?.(state);
  return freshRow?.(row)??[row];
 },async(type,payload)=>{writes.push([type,payload]);});
 const source=flow.wfShiftMoveSource(id),check=()=>{if(!flow.wfShiftMoveCurrent(source))throw Error('班表或企業已變更');};
 const preview=flow.wfShiftMovePreview(source,'2026-09-02T22:00');
 return {state,row,writes,reads,flow,source,check,preview,id};
}
test('SCH-14 move preview preserves seconds/date and exact overnight duration in Taiwan, including valid month rollover',async()=>{
 const f=movePreviewFixture();
 assert.equal(f.flow.wfShiftLocal(f.source.start),'2026-09-01T22:00');
 assert.equal(f.flow.wfShiftLocal(f.source.start+12345),'2026-09-01T22:00:12.345');
 assert.equal(f.flow.wfShiftMovePreview(f.source,'2026-09-01T22:00').changed,false);
 assert.equal(f.flow.wfShiftMovePreview(f.source,'2026-02-30T22:00'),null);
 assert.equal(f.flow.wfShiftMovePreview(f.source,'2026-09-30T22:00').end,Date.parse('2026-10-01T06:00:00+08:00'));
 await f.flow.wfSaveShiftMove(f.source,f.preview,f.check);
 assert.deepEqual(f.reads,['role','shift']);assert.deepEqual(f.writes,[['shift_move',{id:f.id,
  starts_at:'2026-09-02T14:00:00.000Z',expected_end:'2026-09-02T22:00:00.000Z'}]]);
});
test('SCH-14 wrong tenant/window, changed remote version, missing row, or revoked role cannot send a move',async()=>{
 for(const scenario of [
  {freshRow:r=>[{...r,updated_at:'2026-09-01T14:00:01Z'}]}, {freshRow:()=>[]},
  {recheck:s=>{s.tenantId=draftId(789);}}, {recheck:s=>{s.date='2026-09-10';}}, {roleChange:true}
 ]){
  const f=movePreviewFixture(scenario);await assert.rejects(f.flow.wfSaveShiftMove(f.source,f.preview,f.check),/變更/);
  assert.equal(f.writes.length,0);
 }
 const f=movePreviewFixture();f.row.status='draft';
 await assert.rejects(f.flow.wfSaveShiftMove(f.source,f.preview,f.check),/變更/);assert.equal(f.writes.length,0);
});

test('SCH-15 focuses a Taiwan start day without filtering export data, and show-all restores complete month',()=>{
 const x=activeCalendarFixture();x.state.scheduleView='month';x.env.schedule();
 assert.match(x.ui.innerHTML,/本月 4 筆班次/);
 x.env.wfSelectScheduleMonthDay('2027-01-20');
 assert.match(x.ui.innerHTML,/2027-01-20 班表明細/);assert.match(x.ui.innerHTML,/該日 2 筆班次/);
 assert.match(x.ui.innerHTML,/data-day="2027-01-20"[^>]*aria-pressed="true"/);
 assert.equal(x.env.calendarRows().length,4);assert.equal(x.state.date,'2027-01-20');
 assert.equal(x.calls.length+x.writes.length,0);assert.match(x.focused.at(-1),/2027-01-20/);
 x.env.wfSelectScheduleMonthDay('');assert.match(x.ui.innerHTML,/本月 4 筆班次/);
});
test('SCH-15 ignores out-of-month or invalid dates, distinguishes empty days, and clears focus after month navigation',()=>{
 const x=activeCalendarFixture();x.state.scheduleView='month';x.env.schedule();
 for(const invalid of ['2027-02-01','2027-01-32','x" >'])x.env.wfSelectScheduleMonthDay(invalid);
 assert.equal(x.env.wfScheduleMonthFocus(),'');
 x.env.wfSelectScheduleMonthDay('2027-01-25');
 assert.equal(x.env.wfScheduleMonthFocus(),'2027-01-25');assert.match(x.ui.innerHTML,/該日 0 筆班次/);
 x.state.date='2027-02-20';x.env.schedule();x.state.date='2027-01-20';x.env.schedule();
 assert.equal(x.env.wfScheduleMonthFocus(),'');assert.match(x.ui.innerHTML,/本月 4 筆班次/);
});

test('cancelling a draft without publication retains the draft version fence',async()=>{
 const f=activeCalendarFixture();
 const original={id:f.rows[0].id,tenant_id:f.state.tenantId,status:'cancelled'};
 const signed=activeCalendarFixture({patchResult:[original]});
 await signed.env.wfChangeVisibleShiftStatus(original.id,'cancelled','draft');
 assert.match(signed.confirmations[0],/未發布.*保留/);
 assert.deepEqual(signed.writes[0],['shift_status',{id:original.id,status:'cancelled',expected_status:'draft',expected_updated_at:signed.rows[0].updated_at}]);
 await signed.env.wfPatchSingleShiftStatus(signed.writes[0][1],signed.state.tenantId);
 assert.equal(new URLSearchParams(signed.calls[0][0].split('?')[1]).get('status'),'eq.draft');
 const stale=activeCalendarFixture({confirmChange:(_app,rows)=>{rows[0].status='published';return true;}});
 await assert.rejects(stale.env.wfChangeVisibleShiftStatus(original.id,'cancelled','draft'),/已變更/);
 assert.equal(stale.writes.length,0);
 const denied=activeCalendarFixture({canManage:false});
 await assert.rejects(denied.env.wfChangeVisibleShiftStatus(original.id,'cancelled','draft'),/找不到/);
 assert.equal(denied.writes.length,0);
});

test('Schedule exports reject impossible days and unknown views before reading or downloading',async()=>{
 for(const input of [{date:'2027-02-29',view:'day'},{date:'2027-04-31',view:'week'},{date:'2027-01-20',view:'unknown'}]){
  for(const mode of ['real','demo']){
   const f=calendarExportFixture({...input,mode});
   await assert.rejects(f.env.exportCalendar(),/排班日期或檢視無效/);
   assert.equal(f.calls.length,0);assert.equal(f.downloads.length,0);
  }
 }
 const valid=calendarExportFixture({date:'2028-02-29',view:'day',send:table=>table==='wm_shifts'?[]:undefined});
 await valid.env.exportCalendar();
 assert.equal(valid.downloads.length,1);
});

test('leave balance receipt cannot display a remaining amount that contradicts its ledger',()=>{
 const start=app.indexOf('function wfValidateLeaveBalances('),end=app.indexOf('function wfLeaveBalanceContent(',start);
 const validate=new Function('wfValidWeeklyDate',app.slice(start,end)+';return wfValidateLeaveBalances;')(day=>/^\d{4}-\d\d-\d\d$/.test(day));
 const on='2026-12-16',row={policy_id:'00000000-0000-4000-8000-000000000001',kind:'annual',label:'特休',
  yearly_basis:'calendar',starts_on:'2026-01-01',ends_before:'2027-01-01',year:2026,
  granted_hours:0.3,carryover_hours:0,approved_hours:0.1,pending_hours:0.1,remaining_hours:0.1};
 assert.deepEqual(validate([row],on),[row]);
 assert.throws(()=>validate([{...row,remaining_hours:1}],on),/假額/);
 assert.throws(()=>validate([{...row,granted_hours:1e308,carryover_hours:1e308}],on),/假額/);
 assert.equal(validate([{...row,approved_hours:1,remaining_hours:0}],on)[0].remaining_hours,0);
});

test('staffing rejects shift or approved leave receipts wholly outside the requested interval',async()=>{
 for(const kind of ['shift','leave']){
  let f;
  const inside=staffingSpan(draftId(3),'2026-03-29T21:30:00+08:00','2026-03-30T06:00:00+08:00');
  const outside=staffingSpan(draftId(3),'2026-03-30T01:00:00+08:00','2026-03-30T02:00:00+08:00');
  f=staffingFixture({answer:(table,q)=>{
   if(q.getAll('id').some(x=>x.startsWith('gt.')))return [];
   if(table==='wm_members'&&q.has('user_id'))return [{id:draftId(1),tenant_id:f.tenant,user_id:f.user,status:'active',role:'owner'}];
   if(table==='wm_staffing_requirements')return [{...staffingRule,id:draftId(2),tenant_id:f.tenant,branch_id:f.branch}];
   if(table==='wm_shifts')return [{...(kind==='shift'?outside:inside),id:draftId(4),tenant_id:f.tenant,branch_id:f.branch,status:'published'}];
   if(table==='wm_members')return [{id:draftId(3),tenant_id:f.tenant}];
   if(table==='wm_requests')return [{...outside,id:draftId(5),tenant_id:f.tenant,kind:'leave',status:'approved'}];
   throw Error('unexpected query '+table);
  }});
  await assert.rejects(f.helpers.wfRunStaffingCoverage(),/不符合查詢範圍/);
  assert.equal(f.helpers.value(),null);
 }
});

test('single-shift status separates confirmed PATCH, failed refresh and obsolete schedule views',async()=>{
 const start=app.indexOf('async function wfRunSingleShiftStatus('),end=app.indexOf('// Explicit review before publishing',start);
 assert.ok(start>=0&&end>start);
 assert.match(app,/name==='shift_status'\)return await wfRunSingleShiftStatus\(data,tenant_id\)/);
 for(const mode of ['ok','render-error','read-error','transport','stale','stale-refresh','stale-queue']){
  const state={busy:true,reloadQueued:mode==='stale-queue'},notes=[];let reads=0,view='same';
  const receipt=[{id:'fixture',status:'published'}];
  const run=new Function('app','wfBatchViewKey','wfPatchSingleShiftStatus','reload','$','banner',app.slice(start,end)+';return wfRunSingleShiftStatus')(
   state,()=>view,async()=>{
    if(mode==='stale'||mode==='stale-queue')view='different';
    if(mode==='transport')throw TypeError('fetch failed');
    return receipt;
   },async()=>{
    reads++;
    if(mode==='read-error'||mode==='stale-queue')throw Error('read failed');
    if(mode==='stale-refresh')view='different';
   },()=>({querySelector:()=>mode==='render-error'?{}:null}),(...note)=>notes.push(note));
  await run({status:'published'},'tenant');
  assert.equal(state.busy,false);
  if(mode.startsWith('stale'))assert.deepEqual(notes,[]);
  else if(mode==='transport')assert.deepEqual(notes,[['無法確認班次是否更新，請重新載入班表核對，不要直接重送。',true]]);
  else if(mode==='ok')assert.deepEqual(notes,[['班次已發布',false]]);
  else assert.deepEqual(notes,[['班次已發布；畫面未能更新，請重新載入，不要直接重送。',true]]);
  assert.equal(reads,mode==='transport'||mode==='stale'?0:1);
 }
});

test('recent availability filters to active own scope before limit, preserves staff view, and sorts newest first',()=>{
 const i=app.indexOf('function wfRecentAvailabilityRows('),j=app.indexOf('const originalSchedule=schedule;',i);
 assert.ok(i>=0&&j>i);
 const own={id:'mine'},row=(id,changes={})=>({id,tenant_id:'org',member_id:'mine',available:true,
  starts_at:'2026-12-18T09:00:00+08:00',ends_at:'2026-12-18T18:00:00+08:00',...changes});
 const state={mode:'real',tenantId:'org'};
 const {pick,panel}=new Function('app','role','wfAvailabilitySelf','tr','personLabel','taiStamp','esc','status','table','panel',
  app.slice(i,j)+';return {pick:wfRecentAvailabilityRows,panel:wfRecentAvailabilityPanel};')(
  state,()=> 'employee',()=>own,vals=>vals.join('|'),String,String,String,String,(cols,rows)=>rows.join('\n'),(...args)=>args.join('\n'));
 const raw=[...Array.from({length:50},(_,i)=>row('other'+i,{member_id:'other'})),
  row('a',{status:'rejected'}),row('b',{status:''}),
  row('newer',{starts_at:'2026-12-19T09:00:00+08:00',ends_at:'2026-12-19T18:00:00+08:00',status:'withdrawn'}),
  row('foreign',{tenant_id:'foreign',note:'DO NOT DISPLAY'}),row('broken',{ends_at:'bad',note:'DO NOT DISPLAY'})];
 assert.deepEqual(pick(raw,{tenant:'org',employee:true,self:own}).map(r=>r.id),['newer','b','a']);
 assert.equal(pick(raw,{tenant:'org',employee:false,self:own}).length,50);
 assert.deepEqual(pick(raw,{tenant:'org',employee:true,self:null}),[]);
 const html=panel({availability:raw});
 assert.match(html,/withdrawn.*\n.*unknown.*\n.*rejected/);
 assert.doesNotMatch(html,/DO NOT DISPLAY|待審時段處理/);
 assert.match(app,/order=starts_at.desc,id.desc&limit=200/);
});

test('company rest punch toggle requires exactly the requested boolean acknowledgment',async()=>{
 const start=app.indexOf('async function wfSaveBreakPunchRule('),end=app.indexOf('async function action(',start);
 const save=new Function(app.slice(start,end)+';return wfSaveBreakPunchRule;')();
 for(const wanted of [false,true]){
  const accepted=await save(wanted,'org',body=>{
   assert.deepEqual(body,{p_tenant:'org',p_enabled:wanted});return {enabled:wanted};
  });
  assert.deepEqual(accepted,{enabled:wanted});
  for(const receipt of [null,{},[],{enabled:!wanted},{enabled:String(wanted)}]){
   let sends=0;
   await assert.rejects(save(wanted,'org',()=>{sends++;return receipt;}),{code:'break_punch_rule_unconfirmed'});
   assert.equal(sends,1);
  }
 }
 await assert.rejects(save('false','org',()=>assert.fail('invalid setting was sent')),/請選擇/);
 await assert.rejects(save(true,'org',()=>{throw new TypeError('offline');}),{code:'break_punch_rule_unconfirmed'});
 await assert.rejects(save(true,'org',()=>{throw Object.assign(Error('forbidden'),{httpStatus:403});}),/forbidden/);
 assert.match(app,/wm_set_break_punch_enabled','POST',body,token,false/);
});

test('attendance explanation requires original case and open status from the server',async()=>{
 const start=app.indexOf('const wfAnomalyExplanationForms'),end=app.indexOf('async function wfSubmitAnomalyExplanation',start);
 const save=new Function(app.slice(start,end)+';return wfSaveAnomalyExplanation;')();
 const valid={id:'a',status:'open'};
 assert.equal(await save('a','說明內容',data=>{assert.deepEqual(data,{p_id:'a',p_note:'說明內容'});return valid;}),valid);
 for(const receipt of [null,{id:'a'},{id:'a',status:'resolved'},{id:'b',status:'open'}]){
  let sends=0;
  await assert.rejects(save('a','說明內容',()=>{sends++;return receipt;}),{code:'anomaly_explanation_unconfirmed'});
  assert.equal(sends,1);
 }
 await assert.rejects(save('a','說明內容',()=>{throw new TypeError('offline');}),{code:'anomaly_explanation_unconfirmed'});
 await assert.rejects(save('a','說明內容',()=>{throw Object.assign(Error('denied'),{httpStatus:403});}),/denied/);
});

test('staffing requirement receipt matches tenant, branch, weekday, overnight window and headcount',async()=>{
 const from=app.indexOf('async function wfReadStaffingRequirementWrite('),to=app.indexOf('async function wfSubmitStaffingRequirement(',from);
 assert.ok(from>=0&&to>from);
 const save=new Function('wfStaffingRequirementUnconfirmed',app.slice(from,to)+';return wfReadStaffingRequirementWrite')('unknown');
 const body={tenant_id:'t',branch_id:'b',weekday:0,starts_local:'22:00',ends_local:'06:00',needed:3};
 const row={id:'s',...body,starts_local:'22:00:00',ends_local:'06:00:00.000'};
 assert.equal(await save(body,async sent=>{assert.deepEqual(sent,body);return [row]}),row);
 for(const response of [null,[],[row,row],[{...row,id:''}],[{...row,branch_id:'elsewhere'}],[{...row,tenant_id:'other'}],[{...row,weekday:1}],[{...row,starts_local:'22:00:01'}],[{...row,ends_local:'06:00:00.01'}],[{...row,needed:4}]])
  await assert.rejects(save(body,async()=>response),{code:'staffing_requirement_unconfirmed'});
 await assert.rejects(save(body,async()=>{throw Error('transport')}),{code:'staffing_requirement_unconfirmed'});
 const denied=Object.assign(Error('denied'),{httpStatus:403});
 await assert.rejects(save(body,async()=>{throw denied}),e=>e===denied);
});

test('employee lifecycle changes confirm only the exact target status and explicit history retention',async()=>{
 const from=app.indexOf('async function wfVerifyEmploymentWrite('),to=app.indexOf('async function wfSubmitEmploymentStatus(',from);
 assert.ok(from>=0&&to>from);
 const save=new Function('wfEmploymentUnknown',app.slice(from,to)+';return wfVerifyEmploymentWrite')('unknown');
 const body={p_member:'member',p_status:'inactive',p_reason:'isolated reassignment'};
 const receipt={member_id:'member',status:'inactive',history_preserved:true};
 assert.equal(await save(body,async sent=>{assert.deepEqual(sent,body);return receipt}),receipt);
 for(const result of [null,{},[receipt],{...receipt,member_id:'other'},{...receipt,status:'active'},
  {...receipt,history_preserved:false},{...receipt,history_preserved:'true'}])
  await assert.rejects(save(body,async()=>result),{code:'employment_status_unconfirmed'});
 for(const error of [Error('network'),Object.assign(Error('timeout'),{httpStatus:408}),Object.assign(Error('gateway'),{httpStatus:503})])
  await assert.rejects(save(body,async()=>{throw error}),{code:'employment_status_unconfirmed'});
 const denied=Object.assign(Error('permission'),{httpStatus:403});
 await assert.rejects(save(body,async()=>{throw denied}),e=>e===denied);
});

test('created swap requires a pending receipt and the original two shift IDs',async()=>{
 const start=app.indexOf('async function wfConfirmCreatedSwap(');
 const end=app.indexOf('async function wfConfirmSwapDecision(',start);
 assert.ok(start>0&&end>start);
 const confirm=new Function(app.slice(start,end)+';return wfConfirmCreatedSwap;')();
 const id='00000000-0000-4000-8000-000000000001',tenant='company-1';
 const input={source_shift_id:'shift-a',target_shift_id:'shift-b',reason:'時間不配合'};
 const row={id,tenant_id:tenant,kind:'swap',source_shift_id:'shift-a',target_shift_id:'shift-b'};
 let writes=0,reads=0,changed=false;
 const rpc=async(name,data)=>{
  writes++;
  assert.equal(name,'wm_create_swap');
  assert.deepEqual(data,{p_source:'shift-a',p_target:'shift-b',p_reason:'時間不配合'});
  return {request_id:id,status:'pending'};
 };
 const read=rows=>async(table,params)=>{
  reads++;assert.equal(table,'wm_requests');
  assert.equal(new URLSearchParams(params).get('id'),'eq.'+id);
  assert.equal(new URLSearchParams(params).get('tenant_id'),'eq.'+tenant);
  return rows;
 };
 assert.deepEqual(await confirm(rpc,read([row]),tenant,input,()=>changed),{request_id:id,status:'pending'});
 await assert.rejects(confirm(rpc,read([{...row,target_shift_id:'shift-c'}]),tenant,input,()=>changed),{code:'request_unconfirmed'});
 await assert.rejects(confirm(async()=>({request_id:id,status:'approved'}),read([row]),tenant,input,()=>changed),{code:'request_unconfirmed'});
 changed=true;
 await assert.rejects(confirm(rpc,read([row]),tenant,input,()=>changed),{code:'request_unconfirmed'});
 assert.equal(writes,3);assert.equal(reads,2,'bad receipt and changed workspace must not read');
});

test('demo shift exchange rejects only real overlap for either owner and rechecks before final review',()=>{
 const a=app.indexOf('function wfTrialSwapConflicts('),b=app.indexOf('function wfAttendanceRulePayload(',a);
 const conflicts=new Function(app.slice(a,b)+';return wfTrialSwapConflicts;')();
 const shift=(id,member_id,d,start,end,status='published')=>({...{id,member_id,status},starts_at:d+'T'+start+':00+08:00',ends_at:d+'T'+end+':00+08:00'});
 const source=shift('x','A','2026-12-21','09:00','18:00'),target=shift('y','B','2026-12-22','09:00','18:00');
 const startsWhenEnds=shift('touch','A','2026-12-22','18:00','22:00');
 const overlapA=shift('a','A','2026-12-22','17:59','22:00'),overlapB=shift('b','B','2026-12-21','06:00','09:01');
 assert.equal(conflicts([source,target,startsWhenEnds],source,target),false);
 assert.equal(conflicts([source,target,overlapA],source,target),true);
 assert.equal(conflicts([source,target,overlapB],source,target),true);
 assert.equal(conflicts([source,target,{...overlapB,status:'cancelled'}],source,target),false);
 assert.equal(conflicts([source,target,{...overlapB,member_id:'C'}],source,target),false);
 const sameTime={...source,id:'other',member_id:'B'};
 assert.equal(conflicts([source,sameTime],source,sameTime),false);
 assert.match(app,/if\(wfTrialSwapConflicts\(d.shifts,source,target\)\)throw/);
 assert.match(app,/if\(wfTrialSwapConflicts\(d.shifts,a,b\)\)throw/);
 assert.match(app,/canExchange:\(source,target\)=>!wfTrialSwapConflicts/);
});

function trialBatchFixture({admin=true}={}){
 const index=anchor=>app.indexOf(anchor);
 const guards=app.slice(index('function wfShiftInterval('),index('// Mirror the recent same-kind punch guard'));
 const templates=app.slice(index('function wfShiftTemplateWallRange('),index('function wfTrialShiftTemplateLabel('));
 const code=app.slice(index('const WF_BATCH_DRAFT_LIMIT='),index('function wfOpenBatchPublishDrafts('));
 const state={mode:'demo',tenantId:publishTenant,tab:'schedule',scheduleView:'week',date:'2026-12-04'};
 const shifts=[1,2,3].map(n=>({id:draftId(n),tenant_id:publishTenant,status:'draft',updated_at:draftAt,
  member_id:'demo-member-'+n,branch_id:'home',starts_at:'2026-12-04T09:00:00+08:00',ends_at:'2026-12-04T10:00:00+08:00'}));
 const snapshot={tenant:{id:publishTenant},shifts,members:shifts.map(s=>({id:s.member_id,tenant_id:publishTenant,
  status:'active',branch_id:'home'})),branches:[{id:'home',tenant_id:publishTenant}],notifications:[{id:'already-there'}]};
 let persisted=0,network=0;
 const view=new Function('app','wfAdminMode','DEMO_ID','wfCanEditSchedule','wfWorkspaceScope','calendarRows',
  'wfTrialRead','wfTrialPersist','call',guards+templates+code+';return {wfBatchViewKey,wfPublishSelectedDrafts,wfBatchDrafts};')(
  state,admin,publishTenant,()=>true,()=>state.tenantId,()=>shifts,
  ()=>structuredClone(snapshot),data=>{persisted++;Object.assign(snapshot,data);},
  async()=>{network++;throw Error('no network in trial');}
 );
 return {state,snapshot,shifts,view,counts:()=>[persisted,network],
  run:(reviewed,key=view.wfBatchViewKey())=>view.wfPublishSelectedDrafts(reviewed,key)};
}
test('trial batch: publish only explicitly reviewed drafts, no notification or network',async()=>{
 const f=trialBatchFixture();
 assert.equal(f.view.wfBatchDrafts().length,3);
 const result=await f.run(f.shifts.slice(0,2));
 assert.deepEqual([...result.published],[draftId(1),draftId(2)]);
 assert.deepEqual(f.snapshot.shifts.map(s=>s.status),['published','published','draft']);
 assert.deepEqual(f.snapshot.notifications,[{id:'already-there'}]);
 assert.deepEqual(f.counts(),[1,0]);
});
test('trial batch: one invalid member or changed branch aborts every selection',async()=>{
 for(const mutate of [
  f=>{f.snapshot.members[1].status='inactive';},
  f=>{f.snapshot.shifts=[f.shifts[0],{...f.shifts[1],branch_id:'other'},f.shifts[2]];},
  f=>{f.snapshot.shifts=[f.shifts[0],{...f.shifts[1],status:'cancelled'},f.shifts[2]];},
  f=>{f.snapshot.shifts=[f.shifts[0],{...f.shifts[1],starts_at:'2026-12-04T09:01:00+08:00'},f.shifts[2]];}
 ]){
  const f=trialBatchFixture();
  mutate(f);
  await assert.rejects(f.run(f.shifts.slice(0,2)),/在職|草稿已更新|班次已變更/);
  assert.equal(f.snapshot.shifts[0].status,'draft');
  assert.deepEqual(f.counts(),[0,0]);
 }
});
test('trial batch: non-admin, stale week, duplicate and empty selection cannot publish',async()=>{
 const employee=trialBatchFixture({admin:false});
 assert.equal(employee.view.wfBatchDrafts().length,0);
 await assert.rejects(employee.run(employee.shifts.slice(0,2)),/範圍已變更/);
 assert.deepEqual(employee.counts(),[0,0]);
 const f=trialBatchFixture(),old=f.view.wfBatchViewKey();
 f.state.date='2026-12-11';
 await assert.rejects(f.run(f.shifts.slice(0,2),old),/範圍已變更/);
 for(const rows of [[],[f.shifts[0],f.shifts[0]]])await assert.rejects(f.run(rows),/1 至 20/);
 assert.deepEqual(f.counts(),[0,0]);
});

test('browser-local replan verifies scope, current input and reviewed drafts without rewriting published shifts',()=>{
 const anchor=value=>app.indexOf(value),part=(a,b)=>app.slice(anchor(a),anchor(b));
 const body=part('function wfShiftInterval(','// Mirror the recent same-kind punch guard')+
  part('function wfAutoWeekWindows(','async function wfReadAutoInputs(')+part('function wfPublishedCoverageSlices(','async function wfReadTenantKeyset(')+
  ';return {wfTrialAutoInputs,wfTrialVerifiedAutoDrafts,proposeWorkforceWeek};';
 const tenant='demo-tenant',day='2026-12-22';
 const dayAdd=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const taiDay=value=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,10);
 const model=new Function('app','DEMO_ID','dayAdd','taiDay','wfValidWeeklyDate',body)(
  {mode:'demo'},tenant,dayAdd,taiDay,value=>value===day);
 const start=day+'T14:00:00+08:00',end=day+'T15:00:00+08:00';
 const data={tenant:{id:tenant,is_demo:true},branches:[{id:'X',tenant_id:tenant},{id:'Y',tenant_id:tenant}],
  members:['w1','w2'].map(id=>({id,tenant_id:tenant,employee_code:id,branch_id:'X',status:'active'})),
  shifts:[{id:'pinned',tenant_id:tenant,member_id:'w1',branch_id:'X',status:'published',starts_at:start,ends_at:end}],
  requests:[{id:'leave',tenant_id:tenant,member_id:'w1',kind:'leave',status:'approved',starts_at:start,ends_at:end}],
  requirements:[{id:'needed-X',tenant_id:tenant,branch_id:'X',weekday:2,starts_local:'14:00',ends_local:'15:00',needed:1},
   {id:'needed-Y',tenant_id:tenant,branch_id:'Y',weekday:2,starts_local:'14:00',ends_local:'15:00',needed:5}]};
 assert.throws(()=>model.wfTrialAutoInputs(data,'different','X',day),/目前試用企業/);
 const baseline=structuredClone(data),source=model.wfTrialAutoInputs(data,tenant,'X',day);
 assert.deepEqual(source.input.requirements.map(r=>r.id),['needed-X']);
 // The same planner powers the preview and confirmation. Both must see scope,
 // while other tenant fields and other tenants' records stay out of the plan.
 assert.deepEqual(source.input.tenant,{id:tenant,is_demo:true});
 assert.deepEqual(model.wfTrialAutoInputs({...data,tenant:{id:tenant,is_demo:false}},tenant,'X',day).input.tenant,{id:tenant,is_demo:false});
 const off={id:'off',tenant_id:tenant,member_id:'w2',available:false,starts_at:start,ends_at:end,trial_availability_review:true};
 for(const [change,want] of [
  [{status:'pending'},false],[{status:'approved'},false],[{status:'rejected'},true],
  [{status:'approved',tenant_id:'different'},true],
  [{status:'approved',starts_at:end,ends_at:day+'T16:00:00+08:00'},true],
 ]){
  const d={...data,availability:[{...off,...change}]},frame=model.wfTrialAutoInputs(d,tenant,'X',day);
  assert.equal(model.proposeWorkforceWeek(frame.input,day).suggestions.some(s=>s.member_id==='w2'),want,JSON.stringify(change));
 }

 const assignments=model.proposeWorkforceWeek(source.input,day).suggestions;
 assert.deepEqual(assignments.map(s=>[s.member_id,s.branch_id]),[['w2','X']]);
 const trialReplan={tenant,branch:'X',date:day,fingerprint:source.fingerprint};
 assert.deepEqual(model.wfTrialVerifiedAutoDrafts(data,{assignments,trialReplan}),assignments);
 const rule=(cap,when=day)=>({...data,scheduleRules:{effective_from:when,max_shift_minutes:cap,min_rest_minutes:660,max_week_minutes:2400}});
 for(const [cap,effective,expected] of [[59,day,0],[60,day,1],[0,day,1],[59,'2026-12-23',1]]){
  const d=rule(cap,effective),preview=model.wfTrialAutoInputs(d,tenant,'X',day);
  const result=model.proposeWorkforceWeek(preview.input,day);
  assert.equal(result.suggestions.length,expected);
  if(!expected){assert.equal(result.gaps[0].minutes,60);assert.equal(result.gaps[0].cap,59);assert.equal(result.gaps[0].missing,1);}
 }
 const settings={effective_from:'2026-01-01',max_shift_minutes:1440,min_rest_minutes:0,max_week_minutes:0};
 const scenario=(wd,from,to,prior,setting)=>{
  const d={...data,scheduleRules:{...settings,...setting},members:[data.members[1]],requests:[],requirements:[{...data.requirements[0],weekday:wd,starts_local:from,ends_local:to}],
   shifts:prior.map(([a,b,status='published',scope=tenant])=>({id:a,tenant_id:scope,member_id:'w2',branch_id:'Y',status,starts_at:a+'+08:00',ends_at:b+'+08:00'}))};
  const frame=model.wfTrialAutoInputs(d,tenant,'X',day);return model.proposeWorkforceWeek(frame.input,day);
 };
 const prior=[['2026-12-21T18:00:00','2026-12-21T23:00:00']];
 assert.equal(scenario(2,'14:00','15:00',prior,{min_rest_minutes:900}).suggestions.length,1);
 assert.equal(scenario(2,'14:00','15:00',prior,{min_rest_minutes:901}).gaps[0].rest,901);
 assert.equal(scenario(2,'14:00','15:00',prior,{max_week_minutes:360}).suggestions.length,1);
 assert.equal(scenario(2,'14:00','15:00',prior,{max_week_minutes:359}).gaps[0].weekly,359);
 assert.equal(scenario(2,'14:00','15:00',prior,{max_week_minutes:1,effective_from:'2026-12-23'}).suggestions.length,1);
 // Next shift's start determines rest rules, including a later existing shift in another store.
 assert.equal(scenario(2,'14:00','15:00',[['2026-12-23T06:00:00','2026-12-23T09:00:00']],{min_rest_minutes:901,effective_from:'2026-12-23'}).gaps[0].rest,901);
 // Sunday night into Monday: clip both the existing shifts and the new proposal to each Taiwan week.
 const cross=[['2026-12-20T23:40:00','2026-12-21T00:10:00']];
 assert.equal(scenario(1,'09:00','10:00',cross,{max_week_minutes:70}).suggestions.length,1);
 assert.equal(scenario(1,'09:00','10:00',cross,{max_week_minutes:69}).gaps[0].weekly,69);
 const next=[['2026-12-28T09:00:00','2026-12-28T09:30:00']];
 assert.equal(scenario(0,'23:30','00:30',next,{max_week_minutes:60}).suggestions.length,1);
 assert.equal(scenario(0,'23:30','00:30',next,{max_week_minutes:59}).gaps[0].weekly,59);
 assert.equal(scenario(0,'23:30','00:30',next,{max_week_minutes:59,effective_from:'2026-12-28'}).gaps[0].weekly,59);
 for(const prior of [[['2026-12-21T14:00:00','2026-12-21T20:00:00','cancelled']],[['2026-12-21T14:00:00','2026-12-21T20:00:00','published','elsewhere']]]){
  assert.equal(scenario(2,'14:00','15:00',prior,{min_rest_minutes:1440,max_week_minutes:60}).suggestions.length,1);
 }
 // A full review batch is not proof of a shortage. Stop after the first
 // verified overflow and never store or submit unchecked names.
 const staffed=n=>({...data,requests:[],shifts:[],members:Array.from({length:n},(_,i)=>({id:'id'+i,tenant_id:tenant,employee_code:'W'+i,branch_id:'X',status:'active'}))});
 const batch=(n,needed,shifts=[])=>{const d={...staffed(n),shifts,requirements:[{...data.requirements[0],needed}]};
  const frame=model.wfTrialAutoInputs(d,tenant,'X',day),res=model.proposeWorkforceWeek(frame.input,day);
  return {d,res,review:{tenant,branch:'X',date:day,fingerprint:frame.fingerprint}};};
 for(const [n,need,expected,next,gap] of [[29,30,29,false,1],[30,30,30,false,0],[30,31,30,false,1],[31,30,30,false,0],[31,31,30,true,0]]){
  const {res}=batch(n,need);assert.equal(res.suggestions.length,expected);assert.equal(Boolean(res.continuation),next);
  assert.equal(res.gaps.reduce((a,g)=>a+g.missing,0),gap);
 }
 const page1=batch(31,32);assert.equal(page1.res.continuation.start,new Date(start).toISOString());
 assert.equal(model.wfTrialVerifiedAutoDrafts(page1.d,{assignments:page1.res.suggestions,trialReplan:page1.review}).length,30);
 const wrote=page1.res.suggestions.map((r,i)=>({...r,tenant_id:tenant,id:'draft'+i,status:'draft'}));
 const page2=batch(31,32,wrote);assert.equal(page2.res.suggestions.length,1);assert.equal(page2.res.continuation,undefined);
 assert.equal(page2.res.gaps[0].missing,1);assert.ok(!wrote.some(s=>s.member_id===page2.res.suggestions[0].member_id));
 assert.throws(()=>model.wfTrialVerifiedAutoDrafts(page2.d,{assignments:page1.res.suggestions,trialReplan:page1.review}),/重新預覽/);
 const support={tenant_id:tenant,branch_id:'X',member_id:'helper',active_from:day,active_until:day};
 const travelData={...data,branches:data.branches,members:[...data.members,{id:'helper',tenant_id:tenant,employee_code:'00-first',branch_id:'Y',status:'active'}],
  memberBranches:[support],requirements:[{...data.requirements[0],needed:2}]};
 const travelPlan=d=>{const frame=model.wfTrialAutoInputs(d,tenant,'X',day);return {frame,rows:model.proposeWorkforceWeek(frame.input,day).suggestions};};
 const travel=travelPlan(travelData),travelReview={tenant,branch:'X',date:day,fingerprint:travel.frame.fingerprint};
 assert.deepEqual(travel.rows.map(x=>x.member_id),['w2','helper']); // use home staff first even with a lower-numbered visitor
 assert.match(travel.rows[1].reason,/跨店支援/);
 assert.deepEqual(model.wfTrialVerifiedAutoDrafts(travelData,{assignments:travel.rows,trialReplan:travelReview}),travel.rows);
 for(const g of [{...support,tenant_id:'elsewhere'},{...support,member_id:'different'},{...support,branch_id:'Y'},
  {...support,active_from:'2026-12-23'},{...support,active_until:'2026-12-21'},{...support,active_from:''},
  {...support,active_from:'2026-02-30'},{...support,active_until:'2026-99-99'}]){
  assert.deepEqual(travelPlan({...travelData,memberBranches:[g]}).rows.map(x=>x.member_id),['w2']);
 }
 assert.deepEqual(travelPlan({...travelData,memberBranches:[{...support,active_until:null}]}).rows.map(x=>x.member_id),['w2','helper']);
 assert.deepEqual(travelPlan({...travelData,memberBranches:[support,{...support}]}).rows.map(x=>x.member_id),['w2','helper']);
 assert.throws(()=>model.wfTrialVerifiedAutoDrafts({...travelData,memberBranches:[]},{assignments:travel.rows,trialReplan:travelReview}),/重新預覽/);
 for(const blocked of [{availability:[{...off,member_id:'helper',status:'approved'}]},
  {requests:[...data.requests,{...data.requests[0],member_id:'helper'}]},
  {shifts:[...data.shifts,{...data.shifts[0],member_id:'helper',branch_id:'Y'}]}]){
  assert.deepEqual(travelPlan({...travelData,...blocked}).rows.map(x=>x.member_id),['w2']);
 }
 const away={...travelData,memberBranches:[support,{...support,branch_id:'Y'}]};
 assert.equal(travelPlan(away).frame.fingerprint,travel.frame.fingerprint);
 const source60=model.wfTrialAutoInputs(rule(60),tenant,'X',day),review60={...trialReplan,fingerprint:source60.fingerprint};
 assert.deepEqual(model.wfTrialVerifiedAutoDrafts(rule(60),{assignments,trialReplan:review60}),assignments);
 assert.throws(()=>model.wfTrialVerifiedAutoDrafts(rule(59),{assignments,trialReplan:review60}),/重新預覽/);
 assert.throws(()=>model.wfTrialAutoInputs(rule('60'),tenant,'X',day),/無法核對/);

 assert.throws(()=>model.wfTrialVerifiedAutoDrafts(data,{assignments}),/尚未審閱/);
 assert.throws(()=>model.wfTrialVerifiedAutoDrafts(data,{trialReplan,assignments:assignments.map(x=>({...x,member_id:'w1'}))}),/重新預覽/);
 assert.throws(()=>model.wfTrialVerifiedAutoDrafts(data,{trialReplan:{...trialReplan,branch:'Y'},assignments}),/重新預覽/);
 assert.deepEqual(data,baseline);
 data.shifts.push({...data.shifts[0],id:'inserted-in-another-view',member_id:'w2'});
 assert.throws(()=>model.wfTrialVerifiedAutoDrafts(data,{assignments,trialReplan}),/重新預覽/);
 assert.equal(data.shifts[0].id,'pinned');
 assert.equal(data.shifts[0].status,'published');
});
