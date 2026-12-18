import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const s=readFileSync(new URL('../app.js',import.meta.url),'utf8');
function part(start,end){
 const a=s.indexOf(start),b=s.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a);
 return s.slice(a,b);
}
const selection={year:2026,month:11};
const demoId=s.match(/const DEMO_ID='([^']+)'/)[1];
function report(tenant_id,name='Person '+tenant_id){
 return {tenant_id,...selection,member_count:1,rows:[{name,employee_code:tenant_id,scheduled_minutes:0,observed_minutes:0,
  leave_minutes:0,incomplete_count:0,hourly_rate:50,estimated_cost:1200}]};
}
function fixture({blocked=false,demoMode=false,assignedRole='owner',deny=false,closureRead=null,reportRead=report,adjustments=[],adjustRead=null}={}){
 const app={mode:'real',tenantId:'A',user:{id:'fixture-user'},token:'token',busy:false,tab:'periods',data:{closures:[]}};
 if(demoMode)Object.assign(app,{mode:'demo',tenantId:demoId,user:null,token:null});
 let release,announce;
 const gate=new Promise(r=>{release=r;}),started=new Promise(r=>{announce=r;});
 const page={innerHTML:''},downloads=[],filenames=[],banners=[],reloads=[],reads=[];
 const env=vm.createContext({
  app,URLSearchParams,wfAuthGeneration:0,wfWorkspaceGeneration:0,action:()=>{},dayAdd:()=> '2026-11-30',today:()=> '2026-12-04',
  demo:async(name,{year,month})=>{
   assert.equal(name,'month_report');
   assert.equal(year,selection.year);assert.equal(month,selection.month);
   return report(demoId,'Synthetic Demo Employee');
  },
  call:async(path,method,{p_tenant})=>{
   assert.match(path,/wm_month_report$/);
   if(blocked){announce();await gate;}
   return reportRead(p_tenant);
  },
  $:()=>page,heading:()=>{},esc:String,taiStamp:String,personLabel:String,
  table:(title,rows)=>rows.join(''),tr:row=>row.join('|'),panel:(title,body,actions='')=>title+'|'+actions+body,
  query:async(table,params)=>{
   const q=new URLSearchParams(params);reads.push([table,q]);
   if(table==='wm_members')return [{id:'fake-employee',user_id:app.user.id,tenant_id:app.tenantId,role:assignedRole,status:'active'}];
   assert.equal(table,'wm_period_closures');
   if(deny)throw Error('network or RLS unavailable');
   if(closureRead)return closureRead();
   assert.equal(q.get('tenant_id'),'eq.'+app.tenantId);
   return app.data.closures.filter(c=>q.get('year')==='eq.'+c.year&&q.get('month')==='eq.'+c.month)
    .map(c=>({...c,id:'11111111-1111-4111-8111-111111111111',tenant_id:app.tenantId,status:'closed'}));
  },
  wfReadTenantKeyset:async(table,params,tenant,check)=>{
   assert.equal(table,'wm_period_adjustments');
   assert.equal(params.closure_id,'eq.11111111-1111-4111-8111-111111111111');assert.equal(tenant,app.tenantId);
   if(adjustRead)await adjustRead();
   check();return adjustments.map(a=>({...a,closure_id:'11111111-1111-4111-8111-111111111111'}));
  },
  reportCell:v=> '"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"',
  role:()=> assignedRole,manager:()=>true,closeModal:()=>{},reload:async()=>{reloads.push(app.tenantId);},
  render:()=>{env.showPeriods();},banner:(...args)=>banners.push(args),
  Blob:class {constructor(parts){downloads.push(parts.join(''));}},
  URL:{createObjectURL:()=> 'mock',revokeObjectURL:()=>{}},
  document:{createElement:()=>({click(){filenames.push(this.download);},remove(){}}),body:{appendChild(){}}},setTimeout:()=>{}
 });
 const start=s.indexOf('function wfWorkspaceScope(){');
 assert.ok(start>=0);
 vm.runInContext(s.slice(start,s.indexOf('\n}',start)+2)+
  part('app.monthSelected=','function showExtraForm(')+part('function monthCsvExport(','async function showInvite('),env);
 return {env,app,page,downloads,filenames,banners,reloads,started,release,reads,
  async settled(){env.showPeriods();await env.wfPeriodState().done;env.showPeriods();},
  async run(){await this.settled();return env.action('month_report',selection);},
  switchTo:id=>{app.tenantId=id;app.data={closures:[]};env.wfWorkspaceGeneration++;}};
}

test('monthly CSV and its button distinguish an unlocked preview from the saved snapshot',async()=>{
 const f=fixture();await f.run();
 f.env.monthCsvExport();
 assert.match(f.page.innerHTML,/匯出月度試算 CSV/);
 assert.match(f.downloads[0],/","月份","資料來源","鎖定時間（台灣）"/);
 assert.match(f.downloads[0],/","2026-11","月度試算",""$/);
 const locked='2026-12-04T01:43:00Z';
 f.app.data={closures:[{...selection,closed_at:locked,snapshot:report('A')}]};
 await f.settled();
 f.env.monthCsvExport();
 assert.match(f.page.innerHTML,/匯出月結快照 CSV/);
 assert.match(f.downloads[1],/","2026-11","月結快照","2026-12-04T01:43:00Z"$/);
 assert.deepEqual(f.filenames,['LINE-Workforce-2026-11-preview.csv','LINE-Workforce-2026-11-locked.csv']);
});

test('a completed A monthly preview cannot show or download in B',async()=>{
 const f=fixture();
 await f.run();
 assert.match(f.page.innerHTML,/Person A/);
 f.env.monthCsvExport();
 assert.match(f.downloads[0],/Person A/);
 f.switchTo('B');
 await f.settled();
 assert.doesNotMatch(f.page.innerHTML,/Person A/);
 f.env.monthCsvExport();
 assert.equal(f.downloads.length,1);
 assert.match(f.banners.at(-1)[0],/先試算/);
});

test('a B monthly lock remains the view and CSV source instead of an A preview',async()=>{
 const f=fixture();
 await f.run();
 f.switchTo('B');
 f.app.data.closures=[{...selection,closed_at:'2026-12-04',snapshot:report('B','Verified Person B')}];
 await f.settled();
 f.env.monthCsvExport();
 assert.match(f.page.innerHTML,/Verified Person B/);
 assert.match(f.downloads[0],/Verified Person B/);
 assert.doesNotMatch(f.downloads[0],/Person A/);
});

test('a response pending during switch is discarded and the queued workspace reload is serviced',async()=>{
 const f=fixture({blocked:true}),pending=f.run();
 await f.started;
 f.switchTo('B');f.app.reloadQueued=true;f.release();
 await pending;
 assert.deepEqual(f.reloads,['B']);
 assert.equal(f.app.busy,false);
 assert.equal(f.app.reloadQueued,false);
 assert.doesNotMatch(f.page.innerHTML,/Person A/);
 f.env.monthCsvExport();
 assert.deepEqual(f.downloads,[]);
});

test('restarting an open month trial revokes the previous preview and cannot export after a failure',async()=>{
 const f=fixture();await f.run();
 assert.match(f.page.innerHTML,/Person A|monthClose/);
 f.env.monthCsvExport();assert.equal(f.downloads.length,1);
 let reject;
 f.env.call=()=>new Promise((_,bad)=>{reject=bad;});
 const pending=f.env.action('month_report',selection);
 assert.doesNotMatch(f.page.innerHTML,/Person A|monthClose/);
 assert.match(f.page.innerHTML,/正在試算/);
 f.env.monthCsvExport();assert.equal(f.downloads.length,1);
 reject(Error('temporary report failure'));
 await assert.rejects(pending,/temporary report failure/);
 assert.match(f.page.innerHTML,/試算失敗/);
 f.env.monthCsvExport();assert.equal(f.downloads.length,1);
});

test('an in-flight trial cannot reappear after switching a selected month A to B to A',async()=>{
 const f=fixture({blocked:true}),pending=f.run();await f.started;
 f.env.wfSelectPeriodMonth('2026-10');await f.settled();
 f.env.wfSelectPeriodMonth('2026-11');await f.settled();
 f.release();await pending;
 assert.equal(f.app.monthPreview,null);
 assert.doesNotMatch(f.page.innerHTML,/Person A|monthClose/);
 f.env.monthCsvExport();assert.deepEqual(f.downloads,[]);
});

test('a previous month arriving late is never exported under the new month',async()=>{
 const f=fixture({blocked:true}),pending=f.run();
 await f.started;
 f.app.monthSelected='2026-10';
 f.release();await pending;
 await f.settled();
 assert.doesNotMatch(f.page.innerHTML,/Person A/);
 f.env.monthCsvExport();
 assert.deepEqual(f.downloads,[]);
});

test('a same-company preview does not replace an existing locked monthly snapshot',async()=>{
 const f=fixture();
 f.app.data.closures=[{...selection,closed_at:'2026-12-04',snapshot:report('A','Locked Person A')}];
 await f.run();
 f.env.monthCsvExport();
 assert.match(f.page.innerHTML,/Locked Person A/);
 assert.match(f.downloads[0],/Locked Person A/);
});

test('public DEMO monthly preview accepts the shared numeric SQL result contract',async()=>{
 const f=fixture({demoMode:true});
 await f.run();
 assert.match(f.page.innerHTML,/Synthetic Demo Employee/);
 f.env.monthCsvExport();
 assert.match(f.downloads[0],/Synthetic Demo Employee/);
});

test('redacted managerial wages render as unavailable without inserting cost into CSV',async()=>{
 const f=fixture();
 const existing=report('A','Cost hidden');
 const row=existing.rows[0];
 delete row.hourly_rate;
 delete row.estimated_cost;
 f.app.data.closures=[{...selection,closed_at:'2026-12-04',snapshot:existing}];
 await f.settled();
 assert.match(f.page.innerHTML,/Cost hidden\|A\|0\.00\|0\.00\|0\.00\|0\|—/);
 assert.doesNotMatch(f.page.innerHTML,/NT\$|NaN|非數值/);
 f.env.monthCsvExport();
 assert.match(f.downloads[0],/Cost hidden","A","0","0","0","0","","2026-11","月結快照","2026-12-04"$/);
});

test('monthly report distinguishes an actual zero estimated cost from missing or invalid cost',async()=>{
 const f=fixture();
 const existing=report('A','Cost zero');
 const source=existing.rows[0];
 existing.rows=[
  {...source,hourly_rate:0,estimated_cost:0},
  {...source,name:'Hourly rate unset',employee_code:'B',hourly_rate:null,estimated_cost:0},
  {...source,name:'Cost not available',employee_code:'C',estimated_cost:null},
  {...source,name:'Cost not finite',employee_code:'D',estimated_cost:'bad'}
 ];
 existing.member_count=existing.rows.length;
 f.app.data.closures=[{...selection,closed_at:'2026-12-04',snapshot:existing}];
 await f.settled();
 assert.match(f.page.innerHTML,/Cost zero\|A\|0\.00\|0\.00\|0\.00\|0\|NT\$ 0/);
 assert.match(f.page.innerHTML,/Hourly rate unset\|B\|0\.00\|0\.00\|0\.00\|0\|—/);
 assert.match(f.page.innerHTML,/Cost not available\|C\|0\.00\|0\.00\|0\.00\|0\|—/);
 assert.match(f.page.innerHTML,/Cost not finite\|D\|0\.00\|0\.00\|0\.00\|0\|—/);
 f.env.monthCsvExport();
 assert.match(f.downloads[0],/"Cost zero","A","0","0","0","0","0"/);
 for(const [name,code] of [['Hourly rate unset','B'],['Cost not available','C'],['Cost not finite','D']])
  assert.ok(f.downloads[0].includes('"'+name+'","'+code+'","0","0","0","0",""'),name);
});

test('a managerial preview never renders or downloads a cost from an older numeric response',async()=>{
 const f=fixture({assignedRole:'manager'});
 await f.run();
 assert.match(f.page.innerHTML,/Person A\|A\|0\.00\|0\.00\|0\.00\|0\|—/);
 assert.doesNotMatch(f.page.innerHTML,/NT\$|1200/);
 f.env.monthCsvExport();
 assert.match(f.downloads[0],/Person A","A","0","0","0","0","","2026-11","月度試算",""$/);
});

test('only Owner/HR may say open after exact year/month and membership recheck',async()=>{
 const manager=fixture({assignedRole:'manager'});await manager.settled();
 assert.match(manager.page.innerHTML,/無權查看月結狀態/);assert.equal(manager.reads.length,0);
 assert.doesNotMatch(manager.page.innerHTML,/monthClose|目前未月結/);
 const owner=fixture();owner.env.showPeriods();
 assert.match(owner.page.innerHTML,/正在確認/);assert.doesNotMatch(owner.page.innerHTML,/monthClose/);
 await owner.settled();assert.match(owner.page.innerHTML,/目前未月結/);
 assert.deepEqual(owner.reads.map(r=>r[0]),['wm_members','wm_period_closures','wm_members']);
 const query=owner.reads[1][1];assert.equal(query.get('year'),'eq.2026');assert.equal(query.get('month'),'eq.11');
 assert.doesNotMatch(owner.page.innerHTML,/monthClose/);
 const broken=fixture({deny:true});await broken.settled();
 assert.match(broken.page.innerHTML,/無法確認月結狀態/);assert.doesNotMatch(broken.page.innerHTML,/monthClose|目前未月結/);
});
const adjustment={id:'a1',staff:{employee_code:'=QA-CODE'},minutes_delta:-30,reason:'internal reason',created_at:'2026-12-04T08:00:00Z'};
function locked(f){f.app.data.closures=[{...selection,closed_at:'2026-12-04',snapshot:report('A','Owner Snapshot')}];return f;}
test('closed adjustment CSV reads fresh complete data, retains signed numeric minutes, and excludes reason and actor',async()=>{
 const f=locked(fixture({adjustments:[adjustment]}));await f.settled();
 assert.match(f.page.innerHTML,/已鎖定/);assert.match(f.page.innerHTML,/匯出月結更正 CSV/);
 assert.match(f.page.innerHTML,/internal reason/);
 await f.env.wfExportPeriodAdjustments();
 assert.match(f.downloads[0],/2026-11.*'=QA-CODE.*,-30,/);
 assert.doesNotMatch(f.downloads[0],/internal reason|a1|Owner Snapshot/);
 assert.equal(f.reads.filter(r=>r[0]==='wm_period_closures').length,2);
});
test('adjustment export announces the refresh and coalesces repeat activation',async()=>{
 let finish,start,count=0;
 const started=new Promise(r=>{start=r;}),wait=new Promise(r=>{finish=r;});
 const f=locked(fixture({adjustments:[adjustment],adjustRead:async()=>{if(++count>1){start();await wait;}}}));
 await f.settled();
 const flight=f.env.wfExportPeriodAdjustments();
 await started;
 assert.match(f.page.innerHTML,/正在準備月結更正 CSV/);
 await f.env.wfExportPeriodAdjustments();
 assert.equal(f.downloads.length,0);
 finish();await flight;
 assert.equal(f.downloads.length,1);
 assert.doesNotMatch(f.page.innerHTML,/正在準備月結更正 CSV/);
});
test('failed or stale adjustment lookup cannot offer a partial download',async()=>{
 const missing=locked(fixture({adjustRead:async()=>{throw Error('pagination cap');}}));await missing.settled();
 assert.match(missing.page.innerHTML,/無法取得完整更正資料/);assert.doesNotMatch(missing.page.innerHTML,/monthAdjustmentExport|newAdjustment/);
 await assert.rejects(missing.env.wfExportPeriodAdjustments(),/未下載/);
 let finish,start,count=0;
 const started=new Promise(r=>{start=r;}),wait=new Promise(r=>{finish=r;});
 const f=locked(fixture({adjustments:[adjustment],adjustRead:async()=>{if(++count>1){start();await wait;}}}));
 await f.settled();const download=f.env.wfExportPeriodAdjustments();await started;
 f.app.monthSelected='2026-10';await f.settled();finish();
 await assert.rejects(download,/未下載/);assert.equal(f.downloads.length,0);
});

test('only a genuine empty month closure receipt can display an open month',async()=>{
 for(const payload of [[null],[false],[''],[[]]]){
  const f=fixture({closureRead:()=>payload});await f.settled();
  assert.match(f.page.innerHTML,/無法確認月結狀態/);
  assert.doesNotMatch(f.page.innerHTML,/目前未月結|monthClose/);
 }
 const valid=fixture({closureRead:()=>[]});await valid.settled();
 assert.match(valid.page.innerHTML,/目前未月結/);
});

test('month preview and CSV distinguish missing minutes from an actual zero',async()=>{
 const f=fixture();
 const snapshot=report('A');
 Object.assign(snapshot.rows[0],{scheduled_minutes:null,observed_minutes:0,leave_minutes:''});
 snapshot.rows.push({...snapshot.rows[0],name:'Invalid',employee_code:'B',scheduled_minutes:-1,observed_minutes:90,leave_minutes:'30'});
 snapshot.member_count=snapshot.rows.length;
 f.env.call=async()=>snapshot;
 await f.run();
 assert.match(f.page.innerHTML,/Person A\|A\|—\|0\.00\|—\|0/);
 assert.match(f.page.innerHTML,/Invalid\|B\|—\|1\.50\|—\|0/);
 f.env.monthCsvExport();
 assert.match(f.downloads[0],/"Person A","A","","0","","0"/);
 assert.match(f.downloads[0],/"Invalid","B","","90","","0"/);
});

test('monthly preview and locked snapshot reject cross-scope or incomplete employee rows before CSV',async()=>{
 const good=report('A');
 const odd=[
  {...good,tenant_id:'B'},
  {...good,month:10},
  {...good,member_count:2},
  {...good,rows:[null]},
  {...good,member_count:2,rows:[good.rows[0],{...good.rows[0],name:'Duplicate'}]},
  {...good,member_count:2,rows:[{...good.rows[0],member_id:'one'},{...good.rows[0],member_id:'one',employee_code:'A2'}]}
 ];
 for(const bad of odd){
  const f=fixture({reportRead:()=>bad});
  await assert.rejects(f.run(),/未顯示結果/);
  assert.match(f.page.innerHTML,/試算失敗/);
  f.env.monthCsvExport();assert.equal(f.downloads.length,0);
  const g=fixture();
  g.app.data.closures=[{...selection,closed_at:'2026-12-04',snapshot:bad}];await g.settled();
  assert.match(g.page.innerHTML,/無法確認月結狀態/);
  g.env.monthCsvExport();assert.deepEqual(g.downloads,[]);
 }
 const empty=fixture({reportRead:()=>({...good,member_count:0,rows:[]})});
 await empty.run();empty.env.monthCsvExport();
 assert.equal(empty.downloads.length,1);
});
