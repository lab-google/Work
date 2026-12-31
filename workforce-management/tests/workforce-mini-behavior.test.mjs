import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf('let wfMiniInitPromise=null;');
const bindingStart=source.indexOf('async function connectWorkforceLine(){',start);
const bindingEnd=source.indexOf('\nif(wfMiniMode&&!wfEmployeeMode){',bindingStart);
assert.ok(start>0&&bindingStart>start&&bindingEnd>bindingStart,'WF MINI functions must be found');

const initFragment=source.slice(start,bindingStart);
const bindingFragment=source.slice(bindingStart,bindingEnd);
const environments={
 developing:{liffId:'2012649404-nz3TBQdG',configured:true},
 review:{liffId:'2012649405-ADWLM7h9',configured:true},
 published:{liffId:'2012649406-KzlLEZT6',configured:true},
};
const labels={developing:'開發測試',review:'送審測試',published:'正式發布'};

function makeInit(environment,overrides=null,inClient=true){
 const initCalls=[];
 const lineEndpoint=async()=>({miniEnvironments:overrides||environments});
 const loadLineSdk=async()=>({init:async options=>{initCalls.push(options);},isLoggedIn:()=>true,isInClient:()=>inClient});
 const make=new Function('wfMiniMode','wfMiniEnvironment','wfMiniEnvironmentNames',
  'lineEndpoint','loadLineSdk','$','wfMiniOpenRequestedTab',
  'let wfMiniClientReady=false;const wfEmployeeMode=false;function render(){}function initializeOrgInvite(){}'+initFragment+';return initializeWFMini;');
 return {initialize:make(true,environment,labels,lineEndpoint,loadLineSdk,()=>null,()=>{}),initCalls};
}
test('Mocked LINE SDK receives correct distinct LIFF ID for each environment',async()=>{
 for(const environment of Object.keys(environments)){
  const {initialize,initCalls}=makeInit(environment);
  const sdk=await initialize();
  assert.ok(sdk);
  assert.deepEqual(initCalls,[{liffId:environments[environment].liffId,withLoginOnExternalBrowser:false}]);
  await initialize();
  assert.equal(initCalls.length,1,'LIFF must only initialize once per load');
 }
});

test('External browsers do not initialize LIFF or leave the published deep link',async()=>{
 for(const environment of Object.keys(environments)){
  const {initialize,initCalls}=makeInit(environment,null,false);
  assert.ok(await initialize());
  assert.deepEqual(initCalls,[]);
 }
});

test('Unknown LINE environment must fail closed',async()=>{
 const {initialize}=makeInit('evil');
 await assert.rejects(initialize(),/未知的 MINI App 環境/);
});

test('Missing channel configuration must not fall back to another LINE channel',async()=>{
 const {initialize}=makeInit('review',{developing:environments.developing});
 await assert.rejects(initialize(),/尚未設定工作怪獸/);
});

function makeConnect({mode='real',token='supabase-jwt',lineLoggedIn=true,employeeMode=false}={}){
 const app={mode,token,tenantId:'123e4567-e89b-12d3-a456-426614174000'};
 const calls=[],login=[],banners=[];
 const liff={isLoggedIn:()=>lineLoggedIn,getIDToken:()=>lineLoggedIn?'token-from-line':null,
  login:options=>{login.push(options);},init:async()=>{}};
 const lineEndpoint=async data=>{
  calls.push(data||{action:'get_config'});
  if(!data)return {miniEnvironments:environments,liffId:'2012649404-nz3TBQdG'};
  if(data.action==='bind')return {linked:true};
  throw new Error('unexpected endpoint call');
 };
 const make=new Function('app','wfMiniMode','wfMiniEnvironment','lineEndpoint',
  'initializeWFMini','loadLineSdk','location','banner','refreshLineStatus','wfEmployeeMode',
  'let wfMiniMenuContext="";async function wfSyncMiniMenu(){}'+bindingFragment+';return connectWorkforceLine;');
 const connect=make(app,true,'review',lineEndpoint,async()=>liff,async()=>liff,
  {href:'https://lab-google.github.io/LINE/workforce-mini/?line_env=review'},
  message=>banners.push(message),async()=>{calls.push({action:'refresh_status'});},employeeMode);
 return {connect,calls,login,banners};
}

test('Binding sends verified LINE ID token to real server with review channel environment',async()=>{
 const {connect,calls,banners}=makeConnect();
 await connect();
 const bind=calls.find(x=>x.action==='bind');
 assert.deepEqual(bind,{
  action:'bind',tenant_id:'123e4567-e89b-12d3-a456-426614174000',
  id_token:'token-from-line',channel_type:'mini',channel_env:'review',
 });
 assert.ok(banners.some(x=>x.includes('綁定完成')));
});

test('No Supabase login means LINE binding is never attempted',async()=>{
 const {connect,calls}=makeConnect({token:null});
 await assert.rejects(connect(),/請先登入企業帳號/);
 assert.equal(calls.length,0);
});

test('Missing MINI session fails closed; ordinary employee portal may redirect to LINE login',async()=>{
 const mini=makeConnect({lineLoggedIn:false});await assert.rejects(mini.connect(),/請從 LINE 開啟/);assert.equal(mini.login.length,0);assert.equal(mini.calls.filter(x=>x.action==='bind').length,0);
 const {connect,calls,login}=makeConnect({lineLoggedIn:false,employeeMode:true});
 await connect();
 assert.equal(calls.filter(x=>x.action==='bind').length,0);
 assert.equal(login.length,1);
 assert.equal(login[0].redirectUri,'https://lab-google.github.io/LINE/workforce-mini/?line_env=review');
});

const startupFragment=source.slice(source.indexOf('let wfMiniInitPromise=null;'),source.indexOf('async function connectWorkforceLine(){'));
const build=new Function('lineEndpoint','loadLineSdk','$','setTimeout','clearTimeout','readyCalls',`
 const wfMiniMode=true,wfEmployeeMode=false,wfMiniEnvironment='developing',wfMiniEnvironmentNames={developing:'開發'};
 const wfPublishedMiniUrl='https://example.test/mini/';
 let wfMiniClientReady=false;
 function render(){readyCalls.push(wfMiniClientReady);}
 function initializeOrgInvite(){readyCalls.push('invite');}
 function wfMiniOpenRequestedTab(){readyCalls.push('deep-link');}
 ${startupFragment}
 return showWFMiniStartup;
`);
const cfg=async()=>({miniEnvironments:{developing:{liffId:'123456-example',configured:true}}});
const pending=()=>new Promise(()=>{});
const mkSdk=(init=async()=>{},inside=false,loggedIn=false)=>({ init,isInClient:()=>inside,isLoggedIn:()=>loggedIn });
const drain=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function fixture({config=cfg,sdkLoader=async()=>mkSdk()}={}){
 const elements={wfMiniBanner:{hidden:true,dataset:{}},wfMiniText:{},wfMiniOpen:{}};
 const calls=[];
 let fire,wait,clears=0;
 const start=build(config,sdkLoader,id=>elements[id],
  (fn,ms)=>{fire=fn;wait=ms;return 5;},id=>{assert.equal(id,5);clears++;},calls);
 const state=()=>[elements.wfMiniBanner.dataset.startupState,elements.wfMiniBanner.dataset.startupStage];
 return {start,elements,calls,state,timeout:()=>{assert.equal(wait,15000);fire();},clears:()=>clears};
}

test('external SDK completion shows a distinct visible LINE-opening hint, not readiness',async()=>{
 const a=fixture();await a.start();
 assert.deepEqual(a.state(),['external','complete']);
 assert.equal(a.elements.wfMiniBanner.hidden,false);
 assert.equal(a.elements.wfMiniText.textContent,'請在 LINE 內開啟工作怪獸。');
 assert.deepEqual(a.calls,[false]);
 assert.equal(a.clears(),1);
});
test('SDK rejection reports init stage without exposing details or granting access',async()=>{
 const a=fixture({sdkLoader:async()=>mkSdk(async()=>{throw Error('private-detail');},true)});await a.start();
 assert.deepEqual(a.state(),['error','init']);
 assert.match(a.elements.wfMiniText.textContent,/目前無法開啟/);
 assert.doesNotMatch(a.elements.wfMiniText.textContent,/private-detail/);
 assert.deepEqual(a.calls,[false]);
 assert.equal(a.clears(),1);
});
for(const [stage,params] of [
 ['config',{config:pending}],
 ['sdk',{sdkLoader:pending}],
 ['init',{sdkLoader:async()=>mkSdk(pending,true)}],
]){
 test('unresolved '+stage+' exits permanent loading and does not unlock',async()=>{
  const a=fixture(params);void a.start();await drain();
  assert.deepEqual(a.state(),['loading',stage]);
  a.timeout();
  assert.deepEqual(a.state(),['timeout',stage]);
  assert.equal(a.elements.wfMiniBanner.hidden,false);
  assert.match(a.elements.wfMiniText.textContent,/目前無法開啟/);
  assert.deepEqual(a.calls,[false]);
 });
}
test('late outside-browser completion stays restricted',async()=>{
 let complete;const a=fixture({sdkLoader:()=>new Promise(r=>{complete=()=>r(mkSdk());})});
 const done=a.start();await drain();a.timeout();complete();await done;
 assert.deepEqual(a.state(),['external','complete']);
 assert.deepEqual(a.calls,[false,false]);
});
test('late valid in-LINE completion preserves existing flow',async()=>{
 let complete;const a=fixture({sdkLoader:async()=>mkSdk(()=>new Promise(r=>{complete=r;}),true,true)});
 const done=a.start();await drain();a.timeout();complete();await done;
 assert.deepEqual(a.state(),['ready','complete']);
 assert.equal(a.elements.wfMiniBanner.hidden,true);
 assert.deepEqual(a.calls,[false,'deep-link','invite',true]);
 assert.equal(a.clears(),1);
});

test('Mini schedule falls back after same-workspace role downgrade',()=>{
 const start=source.indexOf('function wfSelectEmployeeSchedule('),end=source.indexOf('function wfEmployeeScheduleTabs(',start);
 assert.ok(start>=0&&end>start);
 const {select,current,rights,trial}=new Function(`let canManage=true,isTrial=false;
 let wfEmployeeScheduleChoice=null,wfSharedScheduleResult=null;
 function wfWorkspaceScope(){return 'A';} function manager(){return canManage;} function wfIsEmployeeTrial(){return isTrial;}
 ${source.slice(start,end)}
 return {select:wfSelectEmployeeSchedule,current:wfEmployeeScheduleView,rights:value=>canManage=value,trial:value=>isTrial=value};`)();
 select('manage');assert.equal(current(),'manage');
 rights(false);assert.equal(current(),'mine');
 rights(true);assert.equal(current(),'mine');
 select('manage');trial(true);assert.equal(current(),'mine');
 trial(false);assert.equal(current(),'mine');
 select('org');rights(false);assert.equal(current(),'org');
});

test('GPS map clicks and drags store canonical longitude across world copies',async()=>{
 const start=source.indexOf('function wfLocationRadius('),end=source.indexOf('function wfLocationCoordinateRequirement(',start);
 assert.ok(start>=0&&end>start);
 const handlers={},values={latitude:{value:'25.03'},longitude:{value:'121.56'},radius_m:{value:'200'}};
 const fields={wfLocationMap:{},wfLocationMapNote:{},wfLocationReset:{}};
 const form={isConnected:true,querySelector:key=>fields[key.slice(1)],elements:{namedItem:key=>values[key]}};
 let options,point;
 const map={on:(k,f)=>handlers[k]=f,setView(){return this;},invalidateSize(){},wrapLatLng:({lat,lng})=>({lat,lng:((lng+180)%360+360)%360-180})};
 const tile={on(){},addTo(){return this;}};
 const marker={addTo(){return this;},on:(k,f)=>handlers[k]=f,getLatLng:()=>point,setLatLng(){}};
 const circle={addTo(){return this;},setLatLng(){},setRadius(){}};
 const leaflet={map:(_box,o)=>(options=o,map),tileLayer:()=>tile,divIcon:()=>({}),marker:()=>marker,circle:()=>circle};
 const sync=new Function('wfLoadLocationLeaflet',`let wfLocationMap=null;
 function wfDisposeLocationMap(){wfLocationMap=null;}
 function wfLocationPoint(form){return ['latitude','longitude'].map(k=>Number(form.elements.namedItem(k).value));}
 ${source.slice(start,end)};return wfSyncLocationMap;`)(async()=>leaflet);
 await sync(form);
 handlers.click({latlng:{lat:25.03,lng:481.56}});assert.equal(values.longitude.value,'121.5600000');
 await Promise.resolve();
 point={lat:24.1,lng:-238.43};handlers.drag();assert.equal(values.longitude.value,'121.5700000');
 point={lat:24.1,lng:121.52};handlers.drag();assert.equal(values.longitude.value,'121.5200000');assert.equal(values.latitude.value,'24.1000000');
 assert.equal(options.worldCopyJump,true);
});

test('raw attendance export rejects nonexistent civil dates before querying',()=>{
 const lines=source.split('\n');
 const range=source.slice(source.indexOf('function wfHistoryRange('),source.indexOf('async function wfHistoryPages('));
 const check=new Function(lines.find(x=>x.startsWith('function dayAdd('))+'\n'+lines.find(x=>x.startsWith('function wfValidWeeklyDate('))+'\n'+range+'\nreturn wfHistoryRange;')();
 assert.throws(()=>check('2026-02-30','2026-03-01'),/起訖日期不正確/);
 assert.throws(()=>check('2026-02-26','2026-02-30'),/起訖日期不正確/);
 assert.deepEqual(check('2024-02-29','2024-02-29'),{begin:'2024-02-28T16:00:00.000Z',end:'2024-02-29T16:00:00.000Z'});
 assert.throws(()=>check('2026-03-02','2026-03-01'),/起訖日期不正確/);
 assert.throws(()=>check('2020-01-01','2025-01-02'),/最多匯出連續五年/);
});

test('loading historical explanations preserves user focus and hands off a hidden retry',async()=>{
 const start=source.indexOf('async function wfOpenHistoryReason('),end=source.indexOf('// The existing recent-panel',start);
 assert.ok(start>=0&&end>start);
 const fn=source.slice(start,end);
 const doc={activeElement:null};let load,pending=[];
 const close={focus(){doc.activeElement=this;}};
 const body={isConnected:true,focus(){doc.activeElement=this;}};
 const retry={hidden:true,setAttribute(){},removeAttribute(){},focus(){doc.activeElement=this;},addEventListener(_name,cb){load=cb;}};
 const row={id:'A',tenant_id:'T',member_id:'M',kind:'leave',created_at:'time',reason:'測試說明'};
 const page={rows:[row]};
 const open=new Function('$','openModal','wfRequestHistoryPage','wfRequestHistoryParams','query','document',fn+'\nreturn wfOpenHistoryReason;')(
  id=>id==='wfHistoryReason'?body:retry,()=>close.focus(),()=>page,()=>new URLSearchParams(),
  ()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),doc);
 const initial=open('A');pending.shift().reject(new Error('test'));
 await initial;assert.equal(doc.activeElement,close);assert.equal(retry.hidden,false);
 retry.focus();
 const firstRetry=load();close.focus();pending.shift().resolve([row]);await firstRetry;
 assert.equal(doc.activeElement,close);assert.equal(retry.hidden,true);
 const reopen=open('A');pending.shift().reject(new Error('test'));await reopen;
 retry.focus();const secondRetry=load();pending.shift().resolve([row]);await secondRetry;
 assert.equal(doc.activeElement,body);assert.equal(retry.hidden,true);
});

test('MINI today includes own previously started shifts but not midnight endpoints, invalid or foreign rows',()=>{
 const a=source.indexOf('function wfMiniTodayShifts('),b=source.indexOf('function dateCard(',a);
 assert.ok(a>0&&b>a);
 const taiDay=v=>new Date(Date.parse(v)+8*3600000).toISOString().slice(0,10);
 const dayAdd=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
 const fn=new Function('wfValidWeeklyDate','dayAdd','wfScheduleCardTime','taiDay','esc',source.slice(a,b)+
  ';return {wfMiniTodayShifts,wfMiniTodayShiftTime}')(
  d=>d==='2026-12-17',dayAdd,()=>'<span>22:00–06:00</span>',taiDay,String);
 const owner={id:'self',tenant_id:'company',status:'active'};
 const row=(id,starts_at,ends_at,extras={})=>({id,tenant_id:'company',member_id:'self',status:'published',starts_at,ends_at,...extras});
 const prior=row('prior','2026-12-16T14:00:00Z','2026-12-16T22:00:00Z');
 const today=row('today','2026-12-17T09:00:00+08:00','2026-12-17T18:00:00+08:00');
 const rows=[today,prior,
  row('endsAtDayStart','2026-12-16T22:30:00+08:00','2026-12-17T00:00:00+08:00'),
  row('startsAtDayEnd','2026-12-18T00:00:00+08:00','2026-12-18T01:00:00+08:00'),
  {...prior,id:'foreignTenant',tenant_id:'elsewhere'},{...prior,id:'otherMember',member_id:'other'},
  {...prior,id:'notPublished',status:'draft'},{...prior,id:'invalid',ends_at:'invalid'}];
 assert.deepEqual(fn.wfMiniTodayShifts(rows,owner,'company','2026-12-17').map(r=>r.id),['prior','today']);
 assert.deepEqual(fn.wfMiniTodayShifts(rows,{...owner,status:'inactive'},'company','2026-12-17'),[]);
 assert.deepEqual(fn.wfMiniTodayShifts(rows,null,'company','2026-12-17'),[]);
 assert.match(fn.wfMiniTodayShiftTime(prior,'2026-12-17'),/開始日：2026-12-16/);
 assert.doesNotMatch(fn.wfMiniTodayShiftTime(today,'2026-12-17'),/開始日/);
 assert.match(source,/shifts=daily\?wfMiniTodayShifts\(daily,own,app.tenantId,todayKey\)/);
});

test('manager home and employee trial count only published overlapping Taipei shifts in the same workspace',()=>{
 const a=source.indexOf('function wfMiniTodayShifts('),b=source.indexOf('function dateCard(',a);
 const logic=new Function('wfValidWeeklyDate','dayAdd',source.slice(a,b)+';return {wfPublishedDayShifts,wfMiniTodayShifts}')(
   d=>d==='2027-01-01',(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10));
 const row=(id,member_id,starts_at,ends_at,extra={})=>({id,member_id,tenant_id:'T',status:'published',starts_at,ends_at,...extra});
 const rows=[
   row('late-shift','a','2027-01-01T02:00:00Z','2027-01-02T04:00:00+08:00'),
   row('morning','b','2027-01-01T09:00:00+08:00','2027-01-01T11:00:00+08:00'),
   row('ongoing','b','2026-12-31T22:00:00+08:00','2027-01-01T06:00:00+08:00'),
   row('already-ended','a','2026-12-31T22:00:00+08:00','2027-01-01T00:00:00+08:00'),
   row('next-day','a','2027-01-02T00:00:00+08:00','2027-01-02T02:00:00+08:00'),
   row('broken','b','2027-01-01T09:00:00+08:00','2027-01-01T07:00:00+08:00')
 ];
 for(const extra of [{tenant_id:'U'},{status:'draft'},{status:'cancelled'},{starts_at:null,ends_at:null}]){
   rows.push({...rows[0],id:'ignored',...extra});
 }
 const ids=rows=>rows.map(x=>x.id);
 assert.deepEqual(ids(logic.wfPublishedDayShifts(rows,'T','2027-01-01')),['ongoing','morning','late-shift']);
 assert.deepEqual(ids(logic.wfMiniTodayShifts(rows,{id:'a',tenant_id:'T',status:'active'},'T','2027-01-01')),['late-shift']);
 assert.deepEqual(logic.wfPublishedDayShifts(rows,'','2027-01-01'),[]);
 assert.match(source,/todayShifts=wfTodayOverviewRows\(day\)/);
 assert.match(source,/const todays=wfMiniTodayShifts\(ownShifts,me,app.tenantId,today\(\)\)/);
});

test('employee personal and organization trial weeks use the same published interval boundary',()=>{
 const a=source.indexOf('function wfPublishedDayShifts('),b=source.indexOf('// The generic calendar cache',a);
 const week=new Function('wfValidWeeklyDate','dayAdd',source.slice(a,b)+';return wfPublishedWeekShifts')(
  d=>d==='2026-12-28'||d==='2027-01-04',(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10));
 const row=(id,from,to,extra={})=>({id,tenant_id:'T',status:'published',member_id:'M',starts_at:from,ends_at:to,...extra});
 const starts='2026-12-27T22:10:00+08:00',ends='2026-12-28T06:20:00+08:00';
 const items=[
  row('carry',starts,ends),
  row('monday','2026-12-28T09:00:00+08:00','2026-12-28T12:00:00+08:00'),
  row('both-weeks','2027-01-03T23:00:00+08:00','2027-01-04T05:00:00+08:00'),
  row('already-ended',starts,'2026-12-28T00:00:00+08:00'),
  row('future-boundary','2027-01-04T00:00:00+08:00','2027-01-04T06:20:00+08:00'),
  row('draft',starts,ends,{status:'draft'}),row('canceled',starts,ends,{status:'cancelled'}),
  row('different-company',starts,ends,{tenant_id:'U'}),
  row('different-employee',starts,ends,{member_id:'X'}),
  row('invalid-interval',ends,starts),row('missing-end',starts,null)
 ];
 const names=xs=>xs.map(x=>x.id);
 assert.deepEqual(names(week(items,'T','2026-12-28','M')),['carry','monday','both-weeks']);
 assert.deepEqual(names(week(items,'T','2026-12-28')),['carry','different-employee','monday','both-weeks']);
 assert.deepEqual(names(week(items,'T','2027-01-04','M')),['both-weeks','future-boundary']);
 assert.deepEqual(names(week(items,'T','2026-12-32','M')),[]);
 assert.match(source,/const weekRows=wfTrialOwnWeekShifts\(app.data,me,mon\)/);
 assert.match(source,/data-wf-week-carry>上週延續/);
});

test('today overview reads the complete overlap independently of calendar cache and respects personal scope',async()=>{
 const a=source.indexOf('function wfMiniTodayShifts('),b=source.indexOf('function wfMiniTodayShiftTime(',a);
 const app={mode:'real',tenantId:'tenant-a',data:{shifts:[]}};
 const {wfLoadTodayShiftOverview,wfTodayOverviewRows}=new Function('app','wfValidWeeklyDate','dayAdd',
  source.slice(a,b)+';return {wfLoadTodayShiftOverview,wfTodayOverviewRows}')(
  app,d=>d==='2026-12-18',(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10));
 const actor={id:'member-a',tenant_id:app.tenantId,status:'active',role:'employee'};
 const shift={id:'overnight',tenant_id:app.tenantId,member_id:actor.id,status:'published',
  starts_at:'2026-12-17T22:00:00+08:00',ends_at:'2026-12-18T06:00:00+08:00'};
 const day='2026-12-18',check=()=>{};
 let calls=0;
 const read=async(table,filters,tenant,guard)=>{
  calls++;
  assert.equal(table,'wm_shifts'); assert.equal(tenant,'tenant-a');assert.equal(guard,check);
  assert.equal(filters.status,'eq.published');assert.equal(filters.member_id,'eq.member-a');
  assert.equal(filters.starts_at,'lt.2026-12-18T16:00:00.000Z');
  assert.equal(filters.ends_at,'gt.2026-12-17T16:00:00.000Z');
  return [shift];
 };
 assert.equal(wfTodayOverviewRows(day),null); // do not trust empty/unrelated cached rows
 const rows=await wfLoadTodayShiftOverview(app.tenantId,actor,day,check,read);
 assert.equal(calls,1);assert.deepEqual(rows,[shift]);
 app.data.todayRoster={day,rows};
 assert.deepEqual(wfTodayOverviewRows(day),[shift]);
 assert.equal(wfTodayOverviewRows('2026-12-19'),null);
 await assert.rejects(wfLoadTodayShiftOverview(app.tenantId,{...actor,status:'inactive'},day,check,read),/範圍/);
 await assert.rejects(wfLoadTodayShiftOverview(app.tenantId,actor,day,check,async()=>[{...shift,member_id:'other'}]),/不完整/);
 await assert.rejects(wfLoadTodayShiftOverview(app.tenantId,actor,day,()=>{throw Error('stale');},async()=>[shift]),/stale/);
 const noRows=await wfLoadTodayShiftOverview(app.tenantId,{...actor,role:'manager'},day,check,async(_t,f)=>{
  assert.equal(f.member_id,undefined);return [];
 });
 assert.deepEqual(noRows,[]);
 assert.equal(calls,1);
});

test('today overview paginates within scope and discards earlier pages if workspace changes',async()=>{
 const ks=source.slice(source.indexOf('async function wfReadTenantKeyset('),source.indexOf('async function wfRunStaffingCoverage('));
 const logic=source.slice(source.indexOf('function wfMiniTodayShifts('),source.indexOf('function wfMiniTodayShiftTime('));
 const tenant='tenant-a',day='2026-12-18',actor={id:'member-a',tenant_id:tenant,status:'active',role:'employee'};
 const app={mode:'real',tenantId:tenant,data:{shifts:[]}};
 let generation=0;
 const stamp=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
 const batch=Array.from({length:251},(_,i)=>({
  id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),tenant_id:tenant,member_id:actor.id,status:'published',
  starts_at:'2026-12-17T22:00:00+08:00',ends_at:'2026-12-18T06:00:00+08:00'
 }));
 let calls=[],stale=false,fail=false;
 const {wfLoadTodayShiftOverview,wfTodayOverviewRows}=new Function('app','query','wfValidWeeklyDate','dayAdd',
  ks+logic+';return {wfLoadTodayShiftOverview,wfTodayOverviewRows}')(app,async(table,query)=>{
  const q=new URLSearchParams(query); calls.push(q);
  assert.equal(table,'wm_shifts');assert.equal(q.get('tenant_id'),'eq.tenant-a');assert.equal(q.get('member_id'),'eq.member-a');
  assert.equal(q.get('status'),'eq.published');assert.equal(q.get('order'),'id.asc');
  assert.equal(q.get('starts_at'),'lt.2026-12-18T16:00:00.000Z');assert.equal(q.get('ends_at'),'gt.2026-12-17T16:00:00.000Z');
  if(calls.length===2&&fail)throw Error('503');
  if(calls.length===2&&stale)generation+=2; // A->B->A: same tenant, different generation
  const from=q.get('id')?.slice(3)||'';
  return batch.filter(x=>x.id>from).slice(0,Number(q.get('limit')));
 },d=>d===day,stamp);
 const check=()=>{if(generation!==0)throw Error('stale workspace');};
 assert.equal((await wfLoadTodayShiftOverview(tenant,actor,day,check)).length,251);
 assert.deepEqual(calls.map(q=>q.get('id')),[null,'gt.'+batch[249].id,'gt.'+batch[250].id]);
 calls=[];fail=true;
 await assert.rejects(wfLoadTodayShiftOverview(tenant,actor,day,check),/503/);
 assert.equal(wfTodayOverviewRows(day),null);
 calls=[];fail=false;stale=true;
 await assert.rejects(wfLoadTodayShiftOverview(tenant,actor,day,check),/stale workspace/);
 assert.equal(calls.length,2);assert.equal(wfTodayOverviewRows(day),null);
});

test('trial request history and review share type and full Taipei period without reading other data',()=>{
 const a=source.indexOf('function wfRequestTypeLabel('),b=source.indexOf('function requests(',a);
 const {wfRequestTypeLabel,wfRequestPeriodCell}=new Function('kind','wfLeaveRecordLabel','esc','taiStamp',
  source.slice(a,b)+';return {wfRequestTypeLabel,wfRequestPeriodCell}')(
  v=>({leave:'請假',overtime:'加班',correction:'補卡',swap:'換班'})[v],
  ()=> '事假',v=>String(v).replace(/"/g,'&quot;'),
  stamp=>new Date(Date.parse(stamp)+28800000).toISOString().replace('T',' ').slice(0,16));
 const row={kind:'leave',starts_at:'2026-12-23T14:00:00Z',ends_at:'2026-12-23T22:00:00Z'};
 assert.equal(wfRequestTypeLabel(row),'請假 · 事假');
 assert.equal(wfRequestTypeLabel({kind:'overtime',overtime_timing:'retroactive'}),'加班 · 事後補提');
 assert.equal(wfRequestTypeLabel({kind:'overtime',overtime_timing:'constructor'}),'加班 · 未分類');
 assert.equal(wfRequestTypeLabel({kind:'correction',reason:'【漏上班卡】原因'}),'補卡 · 漏上班卡');
 assert.equal(wfRequestTypeLabel({kind:'swap'}),'換班');
 const cell=wfRequestPeriodCell(row);
 assert.match(cell,/開始：<time[^>]+>2026-12-23 22:00/);
 assert.match(cell,/結束：<time[^>]+>2026-12-24 06:00/);
 assert.match(wfRequestPeriodCell({...row,ends_at:'not dated'}),/結束：—/);
 assert.match(source,/const requestRows=xs=>xs.map\(x=>\{[\s\S]*?return \[esc\(wfRequestTypeLabel\(x\)\),wfRequestPeriodCell\(x\)/);
 assert.match(source,/return \[personLabel\(r.member_id\),esc\(wfRequestTypeLabel\(r\)\),wfRequestPeriodCell\(r\)/);
});

test('both trial roles keep labeled fields, one set of actions and table accessibility on narrow screens',()=>{
 const a=source.indexOf('const wfTrialApplicantFields='),b=source.indexOf('function wfTrialReviewQueue(',a);
 const {wfResponsiveRecordTable,wfTrialApplicantFields,wfTrialReviewFields}=new Function('esc',source.slice(a,b)+
  ';return {wfResponsiveRecordTable,wfTrialApplicantFields,wfTrialReviewFields}')(String);
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 const own=wfResponsiveRecordTable('自身申請',wfTrialApplicantFields,[['事假','兩個日期','原因','主管','待審','<button data-action="withdrawReq">撤回</button>']]);
 const manager=wfResponsiveRecordTable('審核清單',wfTrialReviewFields,[['員工','事假','兩個日期','原因','待審','<button data-action="approve">核准</button><button data-action="reject">駁回</button>']]);
 for(const html of [own,manager]){
  assert.match(html,/<table[^>]+role="table"/);
  assert.equal((html.match(/scope="col"/g)||[]).length,6);
  assert.equal((html.match(/role="cell"/g)||[]).length,6);
  assert.match(html,/data-field="status"><span class="wf-trial-field-label" aria-hidden="true">狀態/);
  for(const value of ['兩個日期','原因','待審'])assert.match(html,new RegExp(value));
 }
 assert.equal((own.match(/data-action="withdrawReq"/g)||[]).length,1);
 assert.equal((manager.match(/data-action="approve"/g)||[]).length,1);
 assert.equal((manager.match(/data-action="reject"/g)||[]).length,1);
 assert.match(wfResponsiveRecordTable('無資料',wfTrialApplicantFields,[]),/colspan="6" class="empty">目前沒有資料/);
 assert.match(css,/@media screen and \(max-width:700px\)\s*\{[\s\S]*?wf-trial-request-row\{display:grid/);
 assert.match(css,/data-field="status"\]\{grid-row:1;grid-column:2/);
});

test('trial applicant sees only final recorded decision feedback next to their original request',()=>{
 const a=source.indexOf('function wfTrialApplicantReason('),b=source.indexOf('function wfResponsiveRecordTable(',a);
 const render=new Function('esc',source.slice(a,b)+';return wfTrialApplicantReason')(v=>String(v).replace(/</g,'&lt;'));
 const row={reason:'本人的原始說明',decision_note:'  本人原申請須附交接人員 <保留>  '};
 const rejected=render({...row,status:'rejected'});
 assert.match(rejected,/本人的原始說明/);
 assert.match(rejected,/駁回原因/);
 assert.match(rejected,/本人原申請須附交接人員 &lt;保留>/);
 assert.doesNotMatch(rejected,/<保留>/);
 assert.match(render({...row,status:'rejected',decision_note:'  '}),/未留下說明/);
 assert.match(render({...row,status:'approved'}),/審核說明/);
 assert.doesNotMatch(render({...row,status:'approved',decision_note:null}),/審核說明/);
 for(const status of ['pending','withdrawn'])assert.equal(render({...row,status}),row.reason);
 const ownStart=source.indexOf('function wfTrialOwnRequests('),ownEnd=source.indexOf('function wfTrialRequestHistory(',ownStart);
 assert.ok(ownStart>=0&&ownEnd>ownStart);
 const scope=new Function(source.slice(ownStart,ownEnd)+';return wfTrialOwnRequests;')();
 const current={...row,tenant_id:'current',member_id:'worker',status:'rejected',created_at:'2026-12-01T00:00:00Z'};
 const visible=scope([current,{...current,decision_note:'同企業他人原因',member_id:'colleague'},{...current,decision_note:'另一企業原因',tenant_id:'other'}],'current','worker');
 assert.deepEqual(visible,[current]);
 assert.match(render(visible[0]),/駁回原因/);
 assert.match(source,/ownRequests=wfTrialOwnRequests\(app.data.requests,app.tenantId,id\)/);
 assert.match(source,/wfRequestPeriodCell\(x\),wfTrialApplicantReason\(x\)/);
});

test('trial invitation only offers eligible department and active leave reviewer',()=>{
 const a=source.indexOf('function wfTrialInviteDepartments('),b=source.indexOf('function wfBindTrialInviteRouting(',a);
 const c=source.indexOf('function wfTrialReviewScope('),d=source.indexOf('const wfTrialApplicantFields=',c);
 const dept=(id,branch_id,extra={})=>({id,branch_id,tenant_id:'T',...extra});
 const manager=(id,org_managed_unit_ids,extra={})=>({id,org_managed_unit_ids,tenant_id:'T',status:'active',role:'manager',...extra});
 const workspace={tenant:{id:'T'},departments:[dept('north','n'),dept('team','n',{parent_department_id:'north'}),dept('south','s'),dept('foreign','n',{tenant_id:'U'})],
  members:[manager('right',['north']),manager('wrong',['south']),manager('inactive',['team'],{status:'inactive'}),manager('other',['team'],{tenant_id:'U'}),manager('notLeave',['team'],{org_review_kinds:['swap']})]};
 const chain=(id,units)=>{const out=[];for(let row=units.find(x=>x.id===id);row;row=units.find(x=>x.id===row.parent_department_id))out.push(row);return out;};
 const {wfTrialInviteDepartments,wfTrialInviteReviewers}=new Function('wfOrgChain',source.slice(a,b)+source.slice(c,d)+
  ';return {wfTrialInviteDepartments,wfTrialInviteReviewers}')(chain);
 assert.deepEqual(wfTrialInviteDepartments(workspace,'n').map(x=>x.id),['north','team']);
 assert.deepEqual(wfTrialInviteReviewers(workspace,'n','team').map(x=>x.id),['right']);
 assert.deepEqual(wfTrialInviteReviewers(workspace,'n','').map(x=>x.id),[]);
 assert.deepEqual(wfTrialInviteReviewers(workspace,'n','', ['team']).map(x=>x.id),['right']);
 for(const args of [['n','south'],['n','foreign'],['s','team'],['n','team',['south']]])assert.deepEqual(wfTrialInviteReviewers(workspace,...args),[]);
 assert.match(source,/if\(f.p_reports_to&&!wfTrialInviteReviewers\(d,f.p_branch,f.p_department,grants.p_secondary\).some/);
});

test('trial invite matches existing normalized email without rewriting old data, other addresses or real tenants',()=>{
 const a=source.indexOf('function wfTrialInviteEmail('),b=source.indexOf('function wfShowTrialInviteConflict(',a);
 const {canonical,matches}=new Function(source.slice(a,b)+';return {canonical:wfTrialInviteEmail,matches:wfTrialInviteMatches}')();
 const legacy={email:'New.Employee@example.invalid',name:'Original'},same={email:'NEW.EMPLOYEE@example.invalid',tenant_id:'trial'};
 const other={email:'new.employee+other@example.invalid',tenant_id:'trial'},foreign={email:legacy.email,tenant_id:'outside'};
 const workspace={tenant:{id:'trial',is_demo:true},trialInvites:[legacy,same,other,foreign,null]};
 const original=structuredClone(workspace);
 assert.equal(canonical(' NEW.Employee@example.invalid  '),'new.employee@example.invalid');
 assert.deepEqual(matches(workspace,' new.employee@Example.Invalid ','trial'),[legacy,same]);
 assert.deepEqual(matches(workspace,other.email,'trial'),[other]);
 assert.deepEqual(matches(workspace,'newemployee@example.invalid','trial'),[]);
 assert.deepEqual(matches(workspace,'','trial'),[]);
 assert.deepEqual(matches(workspace,legacy.email,'outside'),[]);
 assert.deepEqual(matches({...workspace,tenant:{id:'trial',is_demo:false}},legacy.email,'trial'),[]);
 assert.deepEqual(workspace,original);
});

test('trial rapid punch guard matches only the same worker and action within the same tenant',()=>{
 const a=source.indexOf('function wfTrialRecentPunch('),b=source.indexOf('async function demo(',a);
 const recent=new Function(source.slice(a,b)+';return wfTrialRecentPunch')();
 const now=Date.parse('2026-12-18T23:59:59+08:00');
 const punch=(ms,extra={})=>({member_id:'A',tenant_id:'T',kind:'IN',punched_at:new Date(now+ms).toISOString(),...extra});
 const tenant={tenant:{id:'T'},punches:[punch(-29999)]};
 assert.equal(recent(tenant,'A','IN',now),true);
 for(const history of [
  [punch(-30000)], [punch(1)], [punch(-200,{member_id:'B'})], [punch(-200,{kind:'OUT'})],
  [punch(-200,{tenant_id:'U'})], [{...punch(-200),punched_at:'malformed'}]
 ])assert.equal(recent({...tenant,punches:history},'A','IN',now),false);
 assert.equal(recent(tenant,'A','OUT',now),false);
 const action=source.slice(source.indexOf(" case 'clock':{"),source.indexOf(" case 'attendance_explain':"));
 assert.match(action,/if\(trial&&wfTrialRecentPunch\(d,data.member_id,data.kind,Date.parse\(now\)\)\)/);
 assert.ok(action.indexOf('wfTrialRecentPunch(')<action.indexOf("add('punches'"));
});


test('trial leave uses the same scoped period ledger to display, hold and approve hours',()=>{
 const a=source.indexOf('function wfTrialLeavePolicies('),b=source.indexOf('function wfTrialMonth(',a);
 const {guard,balances,period}=new Function('today','taiDay',source.slice(a,b)+
  ';return {guard:wfTrialCheckLeaveQuota,balances:wfTrialBalances,period:wfTrialLeavePeriod}')(
  ()=> '2026-12-31', s=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,10));
 const member={id:'A',tenant_id:'T',hired_on:'2020-07-15'};
 const policy={tenant_id:'T',leave_kind:'annual',label:'特別休假',is_active:true,effective_from:'2026-01-01',yearly_basis:'calendar',balance_required:true};
 const row=(year,hours,extra={})=>({tenant_id:'T',member_id:'A',leave_kind:'annual',year,hours,...extra});
 const request=(from,to,extra={})=>({id:'ledger-'+from,tenant_id:'T',member_id:'A',kind:'leave',leave_kind:'annual',status:'pending',starts_at:from+'+08:00',ends_at:to+'+08:00',...extra});
 const data={tenant:{id:'T'},members:[member],leavePolicies:[policy],entitlements:[row(2026,4),row(2027,2),row(2026,99,{tenant_id:'U'})],requests:[]};
 const six=request('2026-12-31T10:00','2026-12-31T16:00');
 assert.throws(()=>guard(data,member,six),/需要 6 小時，可用 4 小時/);
 const cross=request('2026-12-31T22:00','2027-01-01T03:00');
 assert.throws(()=>guard(data,member,cross),/2027 年度本段請假需要 3 小時，可用 2 小時/);
 const valid={...cross,ends_at:'2027-01-01T02:00+08:00'};
 assert.doesNotThrow(()=>guard(data,member,valid));data.requests.push(valid);
 data.requests.push({...valid,tenant_id:'U'},{...valid,member_id:'B'},{...valid,status:'rejected'});
 balances(data);assert.equal(data.leaveBalances.A[0].pending_hours,2);assert.equal(data.leaveBalances.A[0].remaining_hours,2);
 assert.throws(()=>guard(data,member,request('2026-12-31T10:00','2026-12-31T13:00')),/可用 2 小時/);
 assert.doesNotThrow(()=>guard(data,member,valid,true));
 data.entitlements[1].hours=1;
 assert.throws(()=>guard(data,member,valid,true),/仍為待審/);assert.equal(valid.status,'pending');
 const noBalance={...policy,leave_kind:'other',balance_required:false};data.leavePolicies.push(noBalance);
 assert.doesNotThrow(()=>guard(data,member,{...six,leave_kind:'other'}));
 assert.deepEqual(period(member,{yearly_basis:'anniversary'},'2026-05-26'),{year:2025,starts_on:'2025-07-15',ends_before:'2026-07-15'});
 assert.deepEqual(period({...member,hired_on:'2020-02-29'},{yearly_basis:'anniversary'},'2027-03-01'),{year:2027,starts_on:'2027-02-28',ends_before:'2028-02-29'});
 const write=source.slice(source.indexOf(" case 'request':{"),source.indexOf(" case 'swap_create':{"));
 assert.ok(write.indexOf('wfTrialCheckLeaveQuota')>0&&write.indexOf('wfTrialCheckLeaveQuota')<write.indexOf("add('requests'"));
});

test('employee trial permits only paired breaks from the latest event for its own member',()=>{
 const a=source.indexOf('function wfTrialLatestPunch('),b=source.indexOf('async function demo(',a);
 const {latest,issue}=new Function(source.slice(a,b)+';return {latest:wfTrialLatestPunch,issue:wfTrialBreakError}')();
 const event=(kind,punched_at,extra={})=>({kind,punched_at,tenant_id:'trial',member_id:'me',...extra});
 const history={tenant:{id:'trial'},punches:[
  event('OUT','2026-12-18T20:00:00+08:00'),
  event('BREAK_START','2026-12-19T00:05:00+08:00'),
  event('BREAK_END','2026-12-19T01:00:00+08:00',{tenant_id:'other'}),
  event('BREAK_END','2026-12-19T01:10:00+08:00',{member_id:'coworker'}),
  event('UNKNOWN','invalid')
 ]};
 assert.equal(latest(history,'me').kind,'BREAK_START');
 assert.equal(latest(history,'absent'),null);
 assert.ok(issue('BREAK_START',latest(history,'me')));
 assert.equal(issue('BREAK_END',latest(history,'me')),'');
 assert.ok(issue('BREAK_END',null));assert.ok(issue('BREAK_START',history.punches[0]));
 assert.equal(issue('BREAK_START',{kind:'IN'}),'');
 history.punches.push(event('BREAK_END','2026-12-19T00:05:00+08:00'));
 assert.equal(latest(history,'me').kind,'BREAK_END');assert.ok(issue('BREAK_END',latest(history,'me')));
 assert.equal(issue('BREAK_START',latest(history,'me')),'');
 for(const kind of ['IN','OUT'])assert.equal(issue(kind,null),'');
 const clock=source.slice(source.indexOf(" case 'clock':{"),source.indexOf(" case 'attendance_explain':"));
 assert.match(clock,/wfTrialBreakError\(data.kind,wfTrialLatestPunch\(d,data.member_id\)\)/);
 assert.ok(clock.indexOf('if(issue)throw Error(issue)')<clock.indexOf("add('punches'"));
});

test('raw attendance preview reuses responsive rows without changing exports or unrelated report modes',()=>{
 const cut=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 const fragment=cut('const wfDetailPunchHeaders=','function wfReportDetailCriteria(')+
  cut('function wfDetailValues(','// Workbook-only OOXML packaging.')+
  cut('function wfResponsiveRecordTable(','function wfTrialReviewQueue(');
 const {preview,head,values}=new Function('esc','tr','table',fragment+
  'return {preview:wfDetailPreviewTable,head:wfDetailHeaders,values:wfDetailValues}')(
   s=>String(s).replaceAll('<','&lt;'),x=>x,(headers,rows)=>({headers,rows}));
 const input={code:'W003',name:'示範<員工>',jobTitle:'工程',displayAt:'2026/12/19 03:15:00',
  rawAt:'2026-12-18T19:15:00.777Z',event:'上班',source:'示範'};
 assert.deepEqual(head('events'),['員工編號','員工姓名','職稱','打卡時間（台灣）','原始紀錄時間（含時區）','事件','來源']);
 assert.deepEqual(values(input,'events'),Object.values(input));
 const html=preview('events',[input]);
 assert.match(html,/role="table" aria-label="逐筆原始打卡"/);
 assert.equal((html.match(/scope="col"/g)||[]).length,7);
 assert.equal((html.match(/role="cell"/g)||[]).length,7);
 for(const text of ['示範&lt;員工>','2026/12/19 03:15:00','2026-12-18T19:15:00.777Z','上班'])assert.ok(html.includes(text));
 for(const key of ['taipei','original','status','source'])assert.ok(html.includes('data-field="'+key+'"'));
 assert.match(preview('events',[]),/colspan="7" class="empty"/);
 assert.deepEqual(preview('punch',[{...input,day:'2026-12-19',inAt:'',workMinutes:null,incomplete:true}]),{
  headers:head('punch'),rows:[['W003','示範&lt;員工>','工程','2026-12-19','','','—','未完成']]});
});

test('inbox uses one responsive record per scoped notice and does not add a second read action',()=>{
 const start=source.indexOf('function wfResponsiveRecordTable(');
 const table=new Function('esc',source.slice(start,source.indexOf('function wfTrialReviewQueue(',start))+';return wfResponsiveRecordTable')(String);
 const body=source.slice(source.indexOf('function showInbox(){'),source.indexOf('app.monthSelected=dayAdd'));
 const fields={appContent:{}};const notices=[{id:'r',title:'已讀通知',body:'已讀內容',created_at:'t1',read_at:'y'},{id:'u',title:'未讀通知',body:'未讀內容',created_at:'t2',read_at:null}];
 const render=new Function('heading','getSelected','wfUnreadPage','wfInboxRows','app','wfIsEmployeeTrial','esc','taiStamp','wfInboxMark','wfInboxScope','wfResponsiveRecordTable','$','panel',body+';return showInbox')(
  ()=>{},()=>1,()=>null,()=>notices,{mode:'real'},()=>false,String,String,null,()=>1,table,key=>fields[key],(name,html)=>html
 );
 render();const html=fields.appContent.innerHTML;assert.match(html,/role="table" aria-label="站內通知"/);
 for(const name of ['通知','內容','產生時間','狀態','操作'])assert.ok(html.includes('scope="col">'+name+'<'));
 assert.equal((html.match(/data-action="readNotice"/g)||[]).length,1);assert.match(html,/data-id="u"/);assert.doesNotMatch(html,/data-id="r"/);
 assert.match(html,/data-field="status"/);assert.match(html,/data-field="actions"/);
 for(const text of ['已讀通知','未讀通知','已讀內容','未讀內容','t1','t2'])assert.ok(html.includes(text));
});

test('employee trial shows the existing personal ledger including carry, approved and inclusive period on responsive rows',()=>{
 const a=source.indexOf('function wfTrialOwnLeaveBalanceTable('),b=source.indexOf('function wfEmployeeTrialRender(',a);
 const render=new Function('esc','dayAdd','wfResponsiveRecordTable',source.slice(a,b)+';return wfTrialOwnLeaveBalanceTable')(
  String,(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+86400000*n).toISOString().slice(0,10),
  (label,keys,rows)=>JSON.stringify({label,keys:keys.map(([key])=>key),rows}));
 const r={label:'特別休假',yearly_basis:'anniversary',starts_on:'2025-03-01',ends_before:'2026-03-01',
  granted_hours:4,carryover_hours:2.5,approved_hours:0,pending_hours:3,remaining_hours:3.5};
 const table=rs=>JSON.parse(render(rs).split('</p>')[1]);
 assert.deepEqual(table([r]).keys,['label','period','granted','carry','approved','pending','remaining']);
 assert.deepEqual(table([r]).rows[0],['特別休假','到職週年制<br>2025-03-01 ～ 2026-02-28','4 小時','2.5 小時','0 小時','3 小時','3.5 小時']);
 assert.deepEqual(table([{...r,approved_hours:3,pending_hours:0}]).rows[0].slice(4),['3 小時','0 小時','3.5 小時']);
 assert.deepEqual(table([]).rows,[]);
 assert.match(source,/const balances=app\.data\.leaveBalances\?\.\[id\]\|\|\[\];[\s\S]{1,440}wfTrialOwnLeaveBalanceTable\(balances\)/);
});

test('trial decision notices resolve the same employee and tenant request only when id, state and period agree',()=>{
 const a=source.indexOf('function wfTrialNoticeRequest('),b=source.indexOf('function wfOpenTrialDecisionNotice(',a);
 const match=new Function(source.slice(a,b)+';return wfTrialNoticeRequest')();
 const r={id:'R1',tenant_id:'T',member_id:'A',kind:'overtime',status:'approved',
  starts_at:'2026-12-21T23:00:00+08:00',ends_at:'2026-12-22T01:00:00+08:00'};
 const db={tenant:{id:'T'},requests:[{...r,id:'R2'},r]};
 const a1={id:'A',tenant_id:'T',status:'active'},n={tenant_id:'T',recipient_member_id:'A',request_id:'R1',request_decision:'approved'};
 assert.equal(match(db,a1,n),r);
 assert.equal(match(db,a1,{...n,request_id:'R2'}),db.requests[0]);
 for(const altered of [{request_id:undefined},{request_decision:'rejected'},{recipient_member_id:'B'},{tenant_id:'U'}])
  assert.equal(match(db,a1,{...n,...altered}),null);
 for(const altered of [{id:'B'},{status:'inactive'},{tenant_id:'U'}])
  assert.equal(match(db,{...a1,...altered},n),null);
 for(const changed of [{member_id:'B'},{tenant_id:'U'},{status:'pending'},{ends_at:r.starts_at},{kind:'swap'}])
  assert.equal(match({...db,requests:[{...r,...changed}]},a1,n),null);
 assert.equal(match({...db,requests:[r,{...r}]},a1,n),null);
});

test('trial supervisor lists pending work separately from terminal history, ignoring unrelated or foreign records',()=>{
 const a=source.indexOf('function wfTrialReviewLists('),b=source.indexOf('const wfTrialReviewViewNames',a);
 const reviewer={id:'MANAGER'},mayReview=(data,r,actor)=>actor===reviewer&&r.reviewer_member_id===actor.id;
 const hs=source.indexOf('function wfTrialHandoffReferences('),he=source.indexOf('function wfTrialApplyCover(',hs);
 const list=new Function('wfTrialCanReview',source.slice(hs,he)+source.slice(a,b)+';return wfTrialReviewLists')(mayReview);
 const row=(id,status,extra={})=>({id,status,tenant_id:'T',reviewer_member_id:'MANAGER',...extra});
 const records=[row('approved','approved'),row('pending','pending'),row('rejected','rejected'),row('withdrawn','withdrawn'),
  row('other-company','pending',{tenant_id:'U'}),row('other-approver','pending',{reviewer_member_id:'other'}),row('bad','unknown')];
 const data={tenant:{id:'T'},requests:records};
 assert.deepEqual(list(data,reviewer),{pending:records.slice(1,2),processed:[records[0],...records.slice(2,4)]});
 assert.deepEqual(list(data,{id:'OTHER'}),{pending:[],processed:[]});
 records[1].status='approved';
 assert.deepEqual(list(data,reviewer),{pending:[],processed:records.slice(0,4)});
});

test('trial missing-punch correction binds an exact case and permits only one pending or approved request',()=>{
 const a=source.indexOf('const wfMissingPunchTypes='),b=source.indexOf('function wfAttendanceCaseDates(',a);
 const taiDay=s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));
 const {state,guard}=new Function('taiDay',source.slice(a,b)+';return {state:wfTrialMissingCorrectionState,guard:wfValidateTrialMissingCorrection}')(taiDay);
 const member={id:'A',tenant_id:'T',status:'active'};
 const row={id:'C1',tenant_id:'T',member_id:'A',status:'open',kind:'missing_in',expected_at:'2026-12-18T09:00:00+08:00'};
 const r={kind:'correction',trial_anomaly_id:'C1',tenant_id:'T',member_id:'A',status:'pending'};
 const data={tenant:{id:'T'},attendanceCases:[row],requests:[r]};
 const payload={kind:'correction',trial_anomaly_id:'C1',trial_correction_type:'漏上班卡',
  starts_at:'2026-12-17T23:59:00Z',ends_at:'2026-12-18T10:00:00Z'};
 assert.equal(state(data,member,row),'pending');
 assert.throws(()=>guard(data,member,payload,true),/待審補卡/);
 assert.equal(state({...data,requests:[r,{...r,status:'approved'}]},member,row),'approved');
 assert.throws(()=>guard({...data,requests:[{...r,status:'approved'}]},member,payload,true),/已核准/);
 for(const changed of [{status:'rejected'},{status:'withdrawn'},{member_id:'B'},{tenant_id:'U'},{trial_anomaly_id:'C2'},{trial_anomaly_id:undefined}])
  assert.doesNotThrow(()=>guard({...data,requests:[{...r,...changed}]},member,payload,true));
 for(const changed of [{status:'resolved'},{kind:'late'},{member_id:'B'},{tenant_id:'U'}])
  assert.throws(()=>guard({...data,attendanceCases:[{...row,...changed}]},member,payload,true),/缺卡案件/);
 assert.throws(()=>guard(data,member,{...payload,trial_correction_type:'漏下班卡'},true),/缺卡案件/);
 assert.throws(()=>guard(data,member,payload,false),/缺卡案件/);
 const clean={...data,requests:[]};
 assert.doesNotThrow(()=>guard(clean,member,payload,true)); // UTC preceding day is a Taiwanese same-day start
 assert.throws(()=>guard(clean,member,{...payload,starts_at:'2026-12-17T15:59:59Z'},true),/出勤開始日期/);
 assert.throws(()=>guard(clean,member,{...payload,starts_at:'not a date'},true),/補卡未送出/);
 const out={...row,kind:'missing_out',expected_at:'2026-12-18T02:00:00+08:00'};
 const overnight={...payload,trial_correction_type:'漏下班卡',starts_at:'2026-12-17T23:00:00+08:00',ends_at:'2026-12-18T01:30:00+08:00'};
 assert.doesNotThrow(()=>guard({...clean,attendanceCases:[out]},member,overnight,true));
 assert.throws(()=>guard({...clean,attendanceCases:[out]},member,{...overnight,ends_at:'2026-12-19T01:30:00+08:00'},true),/出勤結束日期/);
 assert.throws(()=>guard({...clean,attendanceCases:[{...out,expected_at:null}]},member,overnight,true),/補卡未送出/);
});

test('trial draft saves exact selected shift template with its period and original label',()=>{
 const a=source.indexOf('function wfShiftTemplateWallRange('),b=source.indexOf('const baseShiftForm=showShift;',a);
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const taiDay=s=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,10);
 const tzIso=s=>new Date(s+':00+08:00').toISOString();
 const {range,snapshot,matching,clear,label}=new Function('dayAdd','taiDay','tzIso','esc',source.slice(a,b)+
  ';return {range:wfShiftTemplateWallRange,snapshot:wfTrialShiftTemplateSnapshot,matching:wfTrialMatchingShiftTemplate,clear:wfTrialClearMismatchedShiftTemplate,label:wfTrialShiftTemplateLabel}')(dayAdd,taiDay,tzIso,String);
 const t={id:'A',name:'深夜設備巡查',tenant_id:'T',starts_local:'22:20:00',ends_local:'06:10'};
 const d={tenant:{id:'T'},templates:[t,{...t,id:'B',name:'其他同時段班型'}]};
 const night={starts_at:tzIso('2026-12-31T22:20'),ends_at:tzIso('2027-01-01T06:10')};
 assert.equal(range(t,'2026-12-31').endsAt,'2027-01-01T06:10');
 const captured=snapshot(d,'A',night);
 assert.deepEqual(captured,{id:'A',name:'深夜設備巡查',starts_local:'22:20:00',ends_local:'06:10'});
 assert.equal(snapshot(d,'B',night).name,'其他同時段班型');
 assert.throws(()=>snapshot(d,'missing',night),/班型與目前時間不符/);
 assert.throws(()=>snapshot({...d,templates:[{...t,tenant_id:'U'}]},'A',night),/班型與目前時間不符/);
 assert.throws(()=>snapshot({...d,templates:[t,t]},'A',night),/班型與目前時間不符/);
 assert.throws(()=>snapshot(d,'A',{...night,ends_at:tzIso('2027-01-01T06:15')}),/班型與目前時間不符/);
 assert.equal(range({...t,starts_local:'99:00'},'2026-12-31'),null);
 const still={...night,trial_template:captured};assert.match(label(still),/深夜設備巡查/);
 const moved={starts_at:tzIso('2027-01-07T22:20'),ends_at:tzIso('2027-01-08T06:10'),member_id:'new-member',trial_template:captured};
 assert.equal(matching(moved),captured);clear(moved);assert.equal(moved.trial_template,captured);
 const changed={...still,ends_at:tzIso('2027-01-01T06:15')};assert.equal(label(changed),'');clear(changed);assert.ok(!('trial_template' in changed));
 assert.equal(label({...still,ends_at:tzIso('2027-01-02T06:10')}),'');
 assert.equal(label({...still,starts_at:'invalid'}),'');
 assert.equal(label({...still,trial_template:{id:'A',name:'no stored window'}}),'');
 const demoStart=source.indexOf(" case 'shift_move':"),demoEnd=source.indexOf(" case 'availability':",demoStart);
 const run=new Function('wfTrialMatchingShiftTemplate','wfTrialClearMismatchedShiftTemplate',
  'return (action,d,data)=>{const now="test";let result;const add=(k,row)=>d[k].push(row),find=(k,id)=>d[k].find(row=>row.id===id);'+
  'const wfValidateTrialShift=()=>{};switch(action){'+source.slice(demoStart,demoEnd)+'}return result;}')(matching,clear);
 const original={...still,id:'shift',member_id:'M',branch_id:'B',status:'published'};
 const copies={members:[{id:'M',status:'active'}],shifts:[{...original}]};
 assert.equal(run('copy_week',copies,{week_start:tzIso('2026-12-28T00:00')}).created,1);
 assert.deepEqual(copies.shifts[1].trial_template,captured);
 assert.equal(copies.shifts[1].status,'draft');
 const changedMonth={...copies,shifts:[{...original}]};
 run('shift_move',changedMonth,{id:'shift',starts_at:moved.starts_at,expected_end:moved.ends_at});
 assert.deepEqual(changedMonth.shifts[0].trial_template,captured);
 run('shift_move',changedMonth,{id:'shift',starts_at:moved.starts_at,expected_end:tzIso('2027-01-08T06:15')});
 assert.ok(!('trial_template' in changedMonth.shifts[0]));
});

test('employee trial weekly CSV uses the same exact published rows and safe spreadsheet cells',()=>{
 const csvSource=source.slice(source.indexOf('function wfTrialOwnWeekShifts('),source.indexOf('function wfDownloadTrialOwnWeek('));
 const ranges=source.slice(source.indexOf('function wfPublishedWeekShifts('),source.indexOf('function wfPublishedWindowShifts('));
 const windowAt=source.indexOf('function wfPublishedWindowShifts('),afterWindow=source.indexOf('\nfunction ',windowAt+1);
 const cellSource=source.slice(source.indexOf('function reportCell('),source.indexOf('const wfDetailPunchHeaders'));
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const tai=(s)=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,19).replace('T',' ').replaceAll('-','/');
 const {rows,csv}=new Function('wfValidWeeklyDate','dayAdd','taiStamp','wfTrialMatchingShiftTemplate',ranges+
  source.slice(windowAt,afterWindow)+cellSource+csvSource+';return {rows:wfTrialOwnWeekShifts,csv:wfTrialOwnWeekCsv}')(
  d=>d==='2026-12-21',dayAdd,tai,s=>s.trial_template);
 const base={tenant_id:'T',member_id:'A',status:'published',branch_id:'a',starts_at:'2026-12-20T22:15:00+08:00',ends_at:'2026-12-21T05:30:00+08:00',notes:'private'};
 const shifts=[{...base,trial_template:{name:'=unsafe-template'}},{...base,member_id:'B'},
  {...base,tenant_id:'U'},{...base,status:'draft'},{...base,status:'cancelled'},{...base,ends_at:'2026-12-21T00:00:00+08:00'},
  {...base,starts_at:'2026-12-28T00:00:00+08:00',ends_at:'2026-12-28T01:00:00+08:00'}];
 const d={tenant:{id:'T'},shifts,branches:[{tenant_id:'T',id:'a',name:'=測試,門市'}]},me={id:'A',tenant_id:'T',status:'active'};
 assert.deepEqual(rows(d,me,'2026-12-21'),shifts.slice(0,1));
 assert.equal(rows(d,{...me,tenant_id:'U'},'2026-12-21').length,0);
 const text=csv(d,me,'2026-12-21');assert.equal(text.charCodeAt(0),0xfeff);
 assert.equal(text.split(String.fromCharCode(13,10))[1],["2026/12/20 22:15:00","2026/12/21 05:30:00","'=測試,門市","'=unsafe-template"].map(x=>JSON.stringify(x)).join(","));
 assert.ok(!text.includes('private'));
 for(const member of [null,{...me,status:'inactive'},{...me,tenant_id:'U'}])assert.equal(csv(d,member,'2026-12-21'),null);
 assert.equal(csv(d,me,'2026-12-28'),null);
});

test('employee trial cancellation history only shows their own previously published shifts in the selected Taiwan week',()=>{
 const a=source.indexOf('function wfTrialCancelledOwnWeek('),b=source.indexOf('function wfTrialCancelledOwnWeekPanel(',a);
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const history=new Function('dayAdd','wfValidWeeklyDate',source.slice(a,b)+';return wfTrialCancelledOwnWeek')(
  dayAdd,d=>d==='2026-12-21');
 const event={id:'A',tenant_id:'T',member_id:'M',status:'cancelled',starts_at:'2026-12-20T22:35:00+08:00',
  ends_at:'2026-12-21T01:40:00+08:00',trial_cancelled_published_at:'2026-12-19T04:00:00Z'};
 const d={tenant:{id:'T'},shifts:[event,{...event,id:'draft',trial_cancelled_published_at:undefined},
   {...event,id:'other',member_id:'B'},{...event,id:'foreign',tenant_id:'U'},{...event,id:'still-published',status:'published'},
   {...event,id:'midnight',ends_at:'2026-12-21T00:00:00+08:00'},
   {...event,id:'next-week',starts_at:'2026-12-28T00:00:00+08:00',ends_at:'2026-12-28T01:00:00+08:00'}]};
 const member={id:'M',tenant_id:'T',status:'active'};
 assert.deepEqual(history(d,member,'2026-12-21'),[event]);
 for(const actor of [null,{...member,status:'inactive'},{...member,tenant_id:'U'}])assert.deepEqual(history(d,actor,'2026-12-21'),[]);
 assert.deepEqual(history(d,member,'2026-12-28'),[]);
 const start=source.indexOf(" case 'shift_status':"),end=source.indexOf(" case 'shift_move':",start);
 const hs=source.indexOf('function wfTrialHandoffReferences('),he=source.indexOf('function wfTrialApplyCover(',hs);
 const ns=source.indexOf('function wfTrialRecordRosterNotices('),ne=source.indexOf('// Mirror the recent same-kind punch guard',ns);
 assert.ok(ns>0&&ne>ns);
 const transition=new Function('source','data','now','wfAdminMode',source.slice(hs,he)+source.slice(ns,ne)+
  'const d={},find=()=>source,wfTrialAdminShiftTransition=()=>{},wfValidateTrialShift=()=>{};switch("shift_status"){'+source.slice(start,end)+'}');
 for(const [previous,mode,has] of [['draft',true,false],['published',false,false],['published',true,true]]){
  const item={status:previous};transition(item,{status:'cancelled'},event.trial_cancelled_published_at,mode);
  assert.equal(item.status,'cancelled');assert.equal(Boolean(item.trial_cancelled_published_at),has);
 }
});

test('trial HR filters assigned availability by staff and full Taipei day overlap before the cap',()=>{
 const a=source.indexOf('function wfRecentAvailabilityRows('),b=source.indexOf('let wfTrialStaffAvailabilityFilter',a);
 const c=source.indexOf('function wfTrialStaffAvailabilityMembers('),d=source.indexOf('function wfTrialStaffAvailabilityControls(',c);
 const dayAdd=(x,n)=>new Date(Date.parse(x+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const {recent,filter}=new Function('dayAdd','wfValidWeeklyDate',source.slice(a,b)+source.slice(c,d)+
  ';return {recent:wfRecentAvailabilityRows,filter:wfTrialStaffAvailabilityRows}')(
  dayAdd,x=>x==='2026-12-21');
 const member=(id,extra={})=>({id,tenant_id:'T',role:'employee',status:'active',...extra});
 const row=(id,extra={})=>({id,tenant_id:'T',member_id:'A',available:false,
  starts_at:'2026-12-20T22:10:00+08:00',ends_at:'2026-12-21T02:10:00+08:00',...extra});
 const data={tenant:{id:'T'},members:[member('A'),member('B'),member('X',{status:'inactive'}),member('F',{tenant_id:'U'})],
  availability:[row('overnight'),row('midnight',{ends_at:'2026-12-21T00:00:00+08:00'}),
   row('end-boundary',{starts_at:'2026-12-22T00:00:00+08:00',ends_at:'2026-12-22T01:00:00+08:00'}),
   row('other',{member_id:'B'}),row('inactive',{member_id:'X'}),row('foreign',{member_id:'F',tenant_id:'U'}),
   ...Array.from({length:51},(_,i)=>row('later-'+i,{starts_at:'2026-12-22T05:00:00+08:00',ends_at:'2026-12-22T06:00:00+08:00'}))]};
 assert.ok(!recent(data.availability,{demo:true}).some(x=>x.id==='overnight'));
 assert.deepEqual(filter(data,{day:'2026-12-21',member:'A'}).map(x=>x.id),['overnight']);
 assert.deepEqual(new Set(filter(data,{day:'2026-12-21',member:''}).map(x=>x.id)),new Set(['overnight','other']));
 assert.deepEqual(filter(data,{day:'2026-12-21',member:'X'}),[]);
 assert.deepEqual(filter(data,{day:'2026-02-30',member:'A'}),[]);
});

test('trial availability: scoped manager decision, owner withdrawal, exact stale denial and original roster',()=>{
 const i=source.indexOf('function wfTrialAvailabilityReviewer('),j=source.indexOf('function wfTrialAvailabilityPanel(',i);
 const view=source.slice(i,j);
 const {reviewer,snapshot,apply,label,forActor}=new Function('wfTrialReviewScope','status',view+
  ';return {reviewer:wfTrialAvailabilityReviewer,snapshot:wfTrialAvailabilityDecisionSnapshot,apply:wfTrialApplyAvailabilityDecision,label:wfTrialAvailabilityStatus,forActor:wfTrialAvailabilityRowsForActor};')(
 (d,m,kind,a)=>a.role==='manager'&&a.org_review_enabled!==false&&a.org_review_kinds.includes(kind)&&a.id!==m.id,String);
 const worker={id:'A',role:'employee',status:'active',tenant_id:'demo',reports_to:'B'};
 const boss={id:'B',role:'manager',status:'active',tenant_id:'demo',org_review_kinds:['availability']};
 const other={...boss,id:'C'},foreign={...boss,tenant_id:'other'};
 const base={id:'r1',tenant_id:'demo',member_id:'A',status:'pending',trial_availability_review:true,
  starts_at:'2026-12-27T22:10:00+08:00',ends_at:'2026-12-28T02:10:00+08:00',available:false,note:'test'};
 const legacy={...base,id:'r-old',status:'approved',trial_availability_review:undefined};
 const scope={tenant:{id:'demo',is_demo:true},members:[worker,boss,other],shifts:[{id:'existing',status:'published'}],
  availability:[{...base},legacy]};
 const row=scope.availability[0],now='2026-12-19T10:00:00Z';
 assert.equal(reviewer(scope,worker),boss);
 assert.deepEqual(forActor(scope,worker,false,'pending'),[row]);
 assert.deepEqual(forActor(scope,boss,true,'pending'),[row]);
 assert.deepEqual(forActor(scope,worker,false,'all'),[row,legacy]);
 assert.deepEqual(forActor(scope,worker,true,'pending'),[]);
 assert.deepEqual(forActor(scope,other,true,'pending'),[]);
 assert.deepEqual(forActor(scope,foreign,true,'pending'),[]);
 assert.deepEqual(forActor(scope,{...boss,status:'inactive'},true,'pending'),[]);
 assert.deepEqual(forActor(scope,boss,true,'processed'),[]);
 assert.equal(snapshot(scope,worker,row,'approved'),null);
 assert.equal(snapshot(scope,other,row,'approved'),null);
 assert.equal(snapshot(scope,foreign,row,'approved'),null);
 assert.equal(snapshot(scope,boss,{...row,tenant_id:'other'},'approved'),null);
 assert.equal(snapshot(scope,{...boss,org_review_enabled:false},row,'withdrawn'),null);
 assert.equal(snapshot(scope,boss,legacy,'approved'),null);
 assert.match(label(legacy),/舊試用偏好/);
 const pendingApproval=snapshot(scope,boss,row,'approved');
 assert.ok(pendingApproval);
 assert.throws(()=>apply(scope,boss,{id:row.id,decision:'rejected',snapshot:pendingApproval,note:'  '},now),/駁回原因/);
 worker.reports_to='C';
 assert.throws(()=>apply(scope,boss,{id:row.id,decision:'approved',snapshot:pendingApproval},now),/未變更資料/);
 assert.equal(row.status,'pending');
 worker.reports_to='B';
 const own=snapshot(scope,worker,row,'withdrawn');
 apply(scope,worker,{id:row.id,decision:'withdrawn',snapshot:own},now);
 assert.throws(()=>apply(scope,boss,{id:row.id,decision:'approved',snapshot:pendingApproval},now),/未變更資料/);
 assert.equal(row.status,'withdrawn');
 assert.deepEqual(forActor(scope,worker,false,'pending'),[]);
 assert.deepEqual(forActor(scope,boss,true,'pending'),[]);
 assert.deepEqual(forActor(scope,boss,true,'processed'),[row]);
 assert.deepEqual(scope.shifts,[{id:'existing',status:'published'}]);
 assert.equal(label(row),'withdrawn');
 const reject={...base,id:'r2'};scope.availability.push(reject);
 apply(scope,boss,{id:reject.id,decision:'rejected',snapshot:snapshot(scope,boss,reject,'rejected'),note:' test reason '},now);
 assert.deepEqual([reject.status,reject.reviewed_by,reject.review_note],['rejected','B','test reason']);
});

test('trial OUT validity uses latest own confirmed raw session rather than a debounce timer',()=>{
 const a=source.indexOf('function wfTrialLatestPunch('),b=source.indexOf('function wfTrialBreakError(',a);
 const {latest,guard}=new Function(source.slice(a,b)+';return {latest:wfTrialLatestPunch,guard:wfTrialClockOutError};')();
 const at=Date.parse('2026-12-21T00:11:00+08:00'),tenant_id='T',member_id='M';
 const row=(kind,offset)=>({tenant_id,member_id,kind,punched_at:new Date(at+offset).toISOString()});
 const data={tenant:{id:tenant_id},punches:[row('IN',-21*60_000),{...row('OUT',-3000),member_id:'else'},
  {...row('OUT',-500),tenant_id:'another'}]};
 assert.equal(guard(latest(data,'M'),at),'','crossing midnight does not close a session');
 data.punches.push(row('OUT',-60_000));
 assert.match(guard(latest(data,'M'),at),/已打下班卡/,'one minute after valid OUT is still closed');
 assert.match(guard(null,at),/請使用補卡/);
 assert.match(guard(row('IN',500),at),/無可確認/);
 assert.match(guard(row('UNKNOWN',-500),at),/無法確認/);
 assert.equal(guard(row('BREAK_START',-500),at),'');
 assert.equal(guard(row('BREAK_END',-500),at),'');
 data.punches.push(row('IN',-500));
 assert.equal(guard(latest(data,'M'),at),'','normal next session still opens');
 const write=source.slice(source.indexOf(" case 'clock':{"),source.indexOf(" case 'attendance_explain':"));
 assert.ok(write.indexOf('wfTrialClockOutError')>0&&write.indexOf('wfTrialClockOutError')<write.indexOf("add('punches'"));
});

function demoOvertimeEvidence(){
 const section=(start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,`Could not find ${start}`);
  return source.slice(a,b);
 };
 return new Function(
  section('function taiDay(','function tzIso(')+
  section('function dayAdd(','\n')+
  section('function wfValidWeeklyDate(','\n')+
  section('function attendanceRows(','function wfAdminPairedPunchRows(')+
  section('function wfTrialCanReview(','// Preview and commit')+
  section('function wfTrialOvertimeEvidenceAccess(','function wfTrialOvertimeEvidenceButton(')+
  ';return {lookup:wfTrialOvertimeEvidenceAccess,compare:wfTrialOvertimeEvidence};'
 )();
}
function demoOvertimeInput(){
 const tenant_id='trial',member_id='staff';
 const member=(id,role='employee',extra={})=>({id,tenant_id,status:'active',role,employee_code:id,...extra});
 const request={id:'request-a',tenant_id,member_id,reviewer_member_id:'lead',kind:'overtime',status:'pending',
  starts_at:'2026-12-20T23:40:00+08:00',ends_at:'2026-12-21T00:20:00+08:00'};
 const span=(kind,date,id,extra={})=>({kind,punched_at:date+'+08:00',id,tenant_id,member_id,...extra});
 const punches=[span('IN','2026-12-20T23:50:00','in'),span('BREAK_START','2026-12-20T23:58:00','break'),
  span('BREAK_END','2026-12-21T00:03:00','return'),span('OUT','2026-12-21T00:10:00','out'),
  span('OUT','2026-12-20T23:56:00','outside',{tenant_id:'other'}),
  span('IN','2026-12-20T23:52:00','coworker',{member_id:'other-staff'})];
 const data={tenant:{id:tenant_id,is_demo:true},members:[member('staff','employee',{reports_to:'lead'}),
  member('lead','manager'),member('wrong-lead','manager'),member('other-staff'),member('owner','owner')],requests:[request],punches};
 return {data,request,span,time:Date.parse('2026-12-21T01:30:00+08:00')};
}
test('Trial overtime comparison permits only current trial applicant or assigned authorized manager',()=>{
 const {lookup}=demoOvertimeEvidence(),{data,request}=demoOvertimeInput();
 for(const [id,view] of [['staff','own'],['lead','review']])assert.equal(lookup(data,request.id,id,view)?.request,request);
 for(const [id,view] of [['staff','review'],['lead','own'],['wrong-lead','review'],['other-staff','own'],['owner','review']])
  assert.equal(lookup(data,request.id,id,view),null);
 data.members[1].org_review_kinds=['correction'];
 assert.equal(lookup(data,request.id,'lead','review'),null);
 assert.equal(lookup(data,'other-request','staff','own'),null);
 data.tenant.is_demo=false;
 assert.equal(lookup(data,request.id,'staff','own'),null);
});
test('Trial overtime compares only half-open complete original punch minutes, retaining the request status separately',()=>{
 const {lookup,compare}=demoOvertimeEvidence(),{data,request,span,time}=demoOvertimeInput();
 // This earlier session crosses the 36-hour read boundary but is complete and does not overlap.
 data.punches.push(span('IN','2026-12-19T10:00:00','prior-in'),span('OUT','2026-12-19T13:00:00','prior-out'));
 const comparison=compare(data,lookup(data,request.id,'staff','own'),time);
 assert.deepEqual([comparison.kind,comparison.minutes,comparison.overlap,comparison.spans.length],['compared',40,15,2]);
 assert.deepEqual(comparison.spans.map(([a,b])=>[new Date(a).toISOString(),new Date(b).toISOString()]),[
  ['2026-12-20T15:50:00.000Z','2026-12-20T15:58:00.000Z'],
  ['2026-12-20T16:03:00.000Z','2026-12-20T16:10:00.000Z'],
 ]);
 request.starts_at='2026-12-21T00:10:00+08:00';
 request.status='approved';
 assert.deepEqual(compare(data,lookup(data,request.id,'lead','review'),time),
  {kind:'compared',minutes:10,spans:[],overlap:0});
 assert.equal(data.punches.length,8);
});
test('Trial overtime will not convert a future or missing punch into zero worked minutes',()=>{
 const {lookup,compare}=demoOvertimeEvidence(),{data,request,time}=demoOvertimeInput();
 const look=()=>lookup(data,request.id,'staff','own');
 assert.deepEqual(compare(data,look(),Date.parse('2026-12-21T00:15:00+08:00')),{kind:'not-ended',minutes:40});
 data.punches=data.punches.filter(r=>r.id!=='out');
 assert.deepEqual(compare(data,look(),time),{kind:'incomplete',minutes:40});
 request.starts_at='2026-02-30T23:40:00+08:00';
 assert.deepEqual(compare(data,look(),time),{kind:'invalid'});
});

function trialRosterNoticeTestHelpers(){
 const section=(start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a);
  return source.slice(a,b);
 };
 let next=0;
 return new Function('crypto',
  "const WF_BATCH_DRAFT_LIMIT=20,DEMO_ID='trial';"+
  "const wfTrialAdminShiftTransition=(d,s,c)=>{if(s.status!=='draft'||s.updated_at!==c.expected_updated_at)throw Error('stale');};"+
  "const wfValidateTrialShift=()=>{};"+
  section('function wfTrialRecordRosterNotices(','// Mirror the recent same-kind punch guard')+
  section('function wfTrialRosterNoticeView(','function wfOpenTrialRosterNotice(')+
  section('function wfApplyTrialBatchDrafts(','async function wfPublishSelectedDrafts(')+
  ';return {notice:wfTrialRecordRosterNotices,view:wfTrialRosterNoticeView,apply:wfApplyTrialBatchDrafts};'
 )({randomUUID:()=>`note-${++next}`});
}
function trialRosterNoticeTestData(){
 const tenant_id='trial',then='2027-01-19T03:00:00Z',now='2027-01-19T03:05:00Z';
 const member=(id,status='active',role='employee')=>({id,tenant_id,status,role});
 const a=member('staff-a'),b=member('staff-b'),owner=member('owner','active','owner'),inactive=member('inactive','inactive');
 const make=(id,employee,at='08')=>({id,tenant_id,member_id:employee.id,branch_id:'branch-a',
  status:'draft',updated_at:then,starts_at:`2027-01-20T${at}:00:00+08:00`,
  ends_at:`2027-01-20T${at}:30:00+08:00`,notes:'internal-memo',trial_employee_instruction:{text:'private instruction'}});
 const data={tenant:{id:tenant_id,is_demo:true},branches:[{id:'branch-a',tenant_id,name:'台北總店'}],
  members:[a,b,owner,inactive],notifications:[],shifts:[make('draft-a1',a),make('draft-a2',a,'10'),make('draft-b',b,'14'),
   make('cancel-draft',a,'13'),make('inactive-draft',inactive),make('owner-draft',owner)]};
 return {data,a,b,owner,inactive,now,then};
}
test('Trial notices are grouped by exact publish batch, never sent for a rejected batch or cancelling a draft',()=>{
 const {notice,apply}=trialRosterNoticeTestHelpers(),{data,now,then}=trialRosterNoticeTestData();
 const [a1,a2,b,unpublished,inactive,owner]=data.shifts;
 const stale=[{...a1},{...a2,updated_at:now}];
 assert.throws(()=>apply(data,stale,now),/stale/);
 assert.equal(data.notifications.length,0);
 assert.deepEqual(data.shifts.map(s=>s.status),Array(6).fill('draft'));
 assert.equal(apply(data,[{...a1},{...a2},{...b}],now).published.size,3);
 assert.deepEqual(data.notifications.map(n=>[n.recipient_member_id,n.trial_roster_slots.map(s=>s.id),n.read_at]),
  [['staff-a',['draft-a1','draft-a2'],null],['staff-b',['draft-b'],null]]);
 for(const s of [inactive,owner])Object.assign(s,{status:'published',updated_at:now});
 notice(data,[a1,a2,b,inactive,owner],'draft',now); // same commits cannot duplicate the notification
 Object.assign(unpublished,{status:'cancelled',updated_at:now});
 notice(data,[unpublished],'draft',now);
 assert.equal(data.notifications.length,2);
 assert.equal(data.shifts[3].updated_at,now);
 assert.equal(then,'2027-01-19T03:00:00Z');
 assert.doesNotMatch(JSON.stringify(data.notifications),/internal-memo|private instruction|cancel-draft/);
});
test('Trial publication detail only addresses original authorized recipient and never reveals a reassignment',()=>{
 const {notice,view,apply}=trialRosterNoticeTestHelpers(),{data,a,b,owner,inactive,now}=trialRosterNoticeTestData();
 const [one,two]=data.shifts;apply(data,[{...one},{...two}],now);
 const [issued]=data.notifications;
 for(const actor of [b,owner,inactive,{...a,tenant_id:'another'}])assert.equal(view(data,actor,issued),null);
 assert.equal(view({...data,tenant:{...data.tenant,is_demo:false}},a,issued),null);
 assert.equal(view(data,a,{...issued,trial_roster_slots:[issued.trial_roster_slots[0],issued.trial_roster_slots[0]]}),null);
 assert.deepEqual(view(data,a,issued).map(r=>r.status),['published','published']);
 one.status='cancelled';two.member_id=b.id;
 const later='2027-01-19T03:07:00Z';one.updated_at=later;
 notice(data,[one],'published',later);
 assert.deepEqual(view(data,a,issued).map(r=>r.status),['cancelled',null]);
 assert.deepEqual(view(data,a,data.notifications[1]).map(r=>r.status),['cancelled']);
 assert.equal(view(data,b,data.notifications[1]),null);
});

function trialEmploymentTestFunctions(){
 const section=(a,b)=>{
  const l=source.indexOf(a),r=source.indexOf(b,l+a.length);assert.ok(l>=0&&r>l);
  return source.slice(l,r);
 };
 let times=0;
 return new Function('crypto',
  section('function taiDay(','function tzIso(')+
  section('function wfTrialLatestPunch(','// Do not turn an already closed trial session')+
  section('function wfTrialEmploymentSnapshot(','function wfOpenTrialEmploymentHistory(')+
  ';return {snapshot:wfTrialEmploymentSnapshot,apply:wfApplyTrialEmployment};'
 )({randomUUID:()=>String(++times)});
}
function trialEmploymentTestData(){
 const tenant_id='trial';
 const make=(id,role='employee',extra={})=>({id,tenant_id,display_name:id,role,status:'active',user_id:null,...extra});
 const [owner,member,staff]=[make('owner','owner'),make('trial-person'),make('ordinary')];
 const at='2026-12-20T02:00:00.000Z',earlier='2026-12-20T00:00:00.000Z';
 return {at,earlier,owner,member,staff,tenant_id,data:{tenant:{id:tenant_id,is_demo:true},members:[owner,member,staff],
  shifts:[],punches:[],requests:[],leaveCancellations:[],leaveAmendments:[],availability:[]}};
}
test('Trial employee lifecycle requires a local authorized identity and lists the current commitments before changing status',()=>{
 const {snapshot,apply}=trialEmploymentTestFunctions(),{data,member,owner,staff,tenant_id,at,earlier}=trialEmploymentTestData();
 const id=member.id,look=()=>snapshot(data,id,'inactive',at);
 assert.equal(snapshot(data,owner.id,'inactive',at),null);
 assert.equal(snapshot({...data,tenant:{...data.tenant,is_demo:false}},id,'inactive',at),null);
 assert.equal(snapshot(data,id,'active',at),null);
 assert.equal(snapshot(data,id,'unknown',at),null);
 member.user_id='live-identity';assert.equal(look(),null);member.user_id=null;
 const first=look();assert.deepEqual(first.blocks,[]);
 staff.reports_to=id;
 data.shifts.push({id:'approved-shift',tenant_id,member_id:id,status:'published',ends_at:'2027-01-20T01:00:00Z'});
 data.availability.push({id:'unhandled',tenant_id,reviewer_member_id:id,status:'pending'});
 data.punches.push({id:'recent',tenant_id,member_id:id,kind:'IN',punched_at:earlier});
 assert.equal(look().blocks.length,4);
 assert.throws(()=>apply(data,{member_id:id,status:'inactive',reason:'example reason',trialReview:first},at),/直屬員工.*已發布班次.*尚未處理.*打卡/);
 assert.equal(member.status,'active');
 assert.equal(data.trialEmploymentHistory,undefined);
 staff.reports_to=owner.id;
 data.shifts[0].status='cancelled';data.availability[0].status='rejected';
 data.punches.push({id:'out',tenant_id,member_id:id,kind:'OUT',punched_at:at});
 const sources=JSON.stringify([data.shifts,data.availability,data.punches]);
 const confirm=look();assert.deepEqual(confirm.blocks,[]);
 assert.throws(()=>apply(data,{member_id:id,status:'inactive',reason:'short'.slice(0,4),trialReview:confirm},at),/異動原因/);
 const paused=apply(data,{member_id:id,status:'inactive',reason:'example archive',trialReview:confirm},at);
 assert.equal(paused.history_preserved,true);assert.equal(member.left_on,'2026-12-20');
 const restore=snapshot(data,id,'active',at);
 apply(data,{member_id:id,status:'active',reason:'example restore',trialReview:restore},at);
 assert.equal(member.left_on,null);
 assert.deepEqual(data.trialEmploymentHistory.map(r=>[r.member_id,r.to,r.actor_id]),[[id,'inactive',owner.id],[id,'active',owner.id]]);
 assert.throws(()=>apply(data,{member_id:id,status:'inactive',reason:'stale third action',trialReview:first},at),/已變更/);
 assert.equal(JSON.stringify([data.shifts,data.availability,data.punches]),sources);
});

test('Trial explicit role choice has no fallback actor, and discards scopes that no longer have an active demo member',()=>{
 const section=(from,through)=>{
  const a=source.indexOf(from),b=source.indexOf(through,a+from.length);assert.ok(a>=0&&b>a);return source.slice(a,b);
 };
 const app={trialEmployeeCode:''};
 const {actor,choices}=new Function('app',section('function wfTrialActor(','function wfTrialEmployee(')+
  section('function wfTrialRoleChoices(','function wfTrialRoleOptionMarkup(')+
  ';return {actor:wfTrialActor,choices:wfTrialRoleChoices};')(app);
 const member=(id,employee_code,updates={})=>({id,employee_code,tenant_id:'trial',status:'active',role:'employee',...updates});
 const manager=member('manager','W002',{role:'manager'}),employee=member('employee','W011');
 const data={tenant:{id:'trial',is_demo:true},members:[manager,employee,member('pause','W901',{status:'inactive'}),
  member('owner','W001',{role:'owner'}),member('foreign','W501',{tenant_id:'foreign'}),member('wrong-role','W801',{role:'unknown'}),
  member('duplicate-a','W701'),member('duplicate-b','W701')]};
 assert.equal(actor(data),null);
 assert.deepEqual(choices(data),[manager,employee]);
 assert.deepEqual(choices({...data,tenant:{...data.tenant,is_demo:false}}),[]);
 app.trialEmployeeCode=employee.employee_code;
 assert.equal(actor(data),employee);
 employee.status='inactive';
 assert.equal(actor(data),undefined);
 assert.deepEqual(choices(data),[manager]);
});
test('Trial disabled-member return uses a dedicated in-app chooser while formal and main demo routes are unchanged',()=>{
 assert.match(source,/const wfTrialRoleChoiceEntry=wfEmployeeTrial&&wfWebQuery.get\('choose-role'\)==='1'/);
 assert.match(source,/trialEmployeeCode:wfTrialRoleChoiceEntry\?'':'W002'/);
 assert.match(source,/href="\.\/\?view=trial&amp;choose-role=1">返回試用員工入口/);
 assert.match(source,/if\(wfIsEmployeeTrial\(\)\)return new Set\(app.trialEmployeeCode===''\?\[\]/);
 assert.match(source,/member\.id!==chosen\.id\|\|current\.tenant\?\.id!==app\.tenantId/);
});

test('Trial approval receipt confirms the exact decided application, current manager and tenant before enabling its history link',()=>{
 const section=(start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);assert.ok(a>=0&&b>a);
  return source.slice(a,b);
 };
 const checked=new Function(section('function wfTrialRoutedRequestKind(','// Preview and commit')+
  section('function wfTrialReviewReceiptRow(','function wfTrialReviewReceiptMarkup(')+
  ';return wfTrialReviewReceiptRow;')();
 const tenant_id='trial';
 const member=(id,role='employee',more={})=>({id,tenant_id,role,status:'active',...more});
 const actor=member('middle','manager'),upper=member('upper','manager'),other=member('other','manager');
 const applicant=member('worker','employee',{reports_to:actor.id});
 const row={id:'exact-a',tenant_id,member_id:applicant.id,reviewer_member_id:actor.id,kind:'leave',status:'approved',
  decided_by:actor.id,decided_at:'2026-12-20T05:00:00Z',starts_at:'2026-12-21T01:00:00Z',ends_at:'2026-12-21T02:00:00Z'};
 const data={tenant:{id:tenant_id,is_demo:true},members:[actor,upper,other,applicant],requests:[row]};
 const proof={...row};
 assert.equal(checked(data,actor,proof),row);
 for(const input of [upper,other,applicant,{...actor,status:'inactive'},{...actor,tenant_id:'foreign'},
  {...actor,org_review_enabled:false},{...actor,org_review_kinds:['overtime']}])assert.equal(checked(data,input,proof),null);
 for(const mismatch of [{id:'alternate'},{status:'pending'},{status:'rejected'},{member_id:other.id},
  {decided_at:'2026-12-20T05:01:00Z'},{starts_at:'2026-12-21T01:01:00Z'},{tenant_id:'foreign'}])
  assert.equal(checked(data,actor,{...proof,...mismatch}),null);
 assert.equal(checked({...data,requests:[row,row]},actor,proof),null);
 assert.equal(checked({...data,tenant:{id:tenant_id,is_demo:false}},actor,proof),null);
 const denied={...row,status:'rejected'};data.requests=[denied];
 assert.equal(checked(data,actor,denied),denied);
});

test('Trial prior-period adjustment evidence uses the original immutable roster, refuses incomplete evidence and never exports the reason',()=>{
 const section=(start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);assert.ok(a>=0&&b>a);
  return source.slice(a,b);
 };
 const {resolve,member}=new Function(section('function wfValidPeriodMonth(','function wfSelectPeriodMonth(')+
  section('function wfMonthSummaryMatches(','function wfPeriodState(')+
  section('function wfTrialLockedPeriodEvidence(','function wfExportTrialPeriodAdjustments(')+
  ';return {resolve:wfTrialLockedPeriodEvidence,member:wfTrialPeriodCurrentMember};')();
 const tenant_id='trial',employee_code='W003',member_id='original-staff',at='2027-01-20T01:00:00Z';
 const row={member_id,employee_code,name:'Original staff'};
 const closure={id:'locked-december',tenant_id,year:2026,month:12,closed_at:at,snapshot:{tenant_id,year:2026,month:12,rows:[row]}};
 const late={id:'next-month',employee_code:'W901',tenant_id};
 const adjustment={id:'valid-adjustment',tenant_id,closure_id:closure.id,employee_code,member_id,minutes_delta:-15,
  reason:'private simulated adjustment note',created_at:'2027-01-21T01:00:00Z'};
 const data={tenant:{id:tenant_id,is_demo:true},closures:[closure],adjustments:[adjustment],
  members:[{id:member_id,employee_code,tenant_id,status:'inactive'},late]};
 const before=JSON.stringify(data);
 const search=(scope=data)=>resolve(scope,'2026-12',closure.id);
 const evidence=search();
 assert.deepEqual(evidence.people,[row]);assert.equal(member(data,row),true);
 assert.deepEqual(evidence.rows.map(e=>[e.staff.employee_code,e.minutes_delta,e.reason]),[['W003',-15,undefined]]);
 assert.equal(JSON.stringify(data),before);
 assert.equal(resolve(data,'2026-11',closure.id),null);
 assert.equal(resolve(data,'2026-12','another-closure'),null);
 assert.equal(search({...data,closures:[closure,closure]}),null);
 assert.equal(search({...data,tenant:{id:tenant_id,is_demo:false}}),null);
 for(const invalid of [{member_id:late.id,employee_code:late.employee_code},{tenant_id:'foreign'},{employee_code:'mismatched'},
  {minutes_delta:0},{minutes_delta:0.5},{created_at:'unknown'}])
  assert.equal(search({...data,adjustments:[adjustment,{...adjustment,id:'stale',...invalid}]}).rows,null);
 assert.equal(search({...data,adjustments:[adjustment,adjustment]}).rows,null);
 const {member_id:_,...legacy}=row;
 assert.equal(search({...data,closures:[{...closure,snapshot:{...closure.snapshot,rows:[legacy]}}]}).people,null);
 assert.equal(member({...data,members:[{id:member_id,employee_code:'changed',tenant_id}]},row),false);
});

test('trial organization preserves currently actionable explicit approvals without moving old requests',()=>{
 const a=source.indexOf('function wfOrgTrialLostReviewCounts('),b=source.indexOf('function wfShowTrialOrgReviewBlock(',a);
 const c=source.indexOf('function wfTrialRoutedRequestKind('),d=source.indexOf('// Both trial leave decisions',c);
 const {counts,assertSafe}=new Function('kind','wfOrgChain',source.slice(a,b)+source.slice(c,d)+
  ';return {counts:wfOrgTrialLostReviewCounts,assertSafe:wfOrgAssertTrialReviewContinuity};')(
  String,(id,departments)=>{const chain=[];for(let u=departments.find(r=>r.id===id);u;u=departments.find(r=>r.id===u.parent_department_id))chain.push(u);return chain;});
 const tenant={id:'trial',is_demo:true};
 const worker={id:'W',tenant_id:'trial',status:'active',role:'employee',department_id:'child',reports_to:'old'};
 const reviewer={id:'old',tenant_id:'trial',status:'active',role:'manager',org_managed_unit_ids:['child']};
 const newLead={id:'new',tenant_id:'trial',status:'active',role:'manager',org_managed_unit_ids:['parent']};
 const open={tenant_id:'trial',id:'r1',kind:'overtime',member_id:'W',reviewer_member_id:'old',status:'pending',reason:'not part of alert'};
 const data={tenant,members:[worker,reviewer,newLead],departments:[{id:'parent'},{id:'child',parent_department_id:'parent'}],
  requests:[open,{...open,id:'r2',status:'approved'},{...open,id:'r3',tenant_id:'outside'},{...open,id:'r4',reviewer_member_id:null}]};
 const proposed={...data,members:[{...worker,department_id:'parent',reports_to:'new'},reviewer,newLead]};
 const before=structuredClone(data);
 assert.deepEqual([...counts(data,proposed)],[['overtime',1]]);
 assert.throws(()=>assertSafe(data,proposed),error=>error.code==='trial_org_open_reviews'&&!error.message.includes('not part of alert'));
 assert.deepEqual(data,before);
 assert.equal(counts(data,{...data,members:[{...worker,reports_to:'new'},reviewer,newLead]}).size,0);
 assert.deepEqual([...counts(data,{...data,members:[worker,{...reviewer,org_review_kinds:['leave']},newLead]})],[['overtime',1]]);
 assert.equal(counts({...data,requests:[]},proposed).size,0);
 assert.equal(counts({...data,tenant:{...tenant,is_demo:false}},proposed).size,0);
 assert.equal(counts(data,{...proposed,tenant:{id:'other',is_demo:true}}).size,0);
 assert.match(source,/wfOrgAssertTrialReviewContinuity\(d,next\);/);
 assert.match(source,/wfOrgTrialMerge\(d,p.payload\).data/);
});

test('trial rest plans use configured half-open Taiwan start, actually selected shifts, and changed advice signatures',()=>{
 const a=source.indexOf('function wfTrialWindowLoadMs('),b=source.indexOf('function wfTrialAdminShiftTransition(',a);
 const plan=new Function('wfValidWeeklyDate','taiDay',source.slice(a,b)+';return wfTrialPublishPlan;')(
  day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day),s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(new Date(s)));
 const slot=(id,start,end,status='published',overrides={})=>({id,member_id:'staff',tenant_id:'demo',branch_id:'home',
  starts_at:start+'+08:00',ends_at:end+'+08:00',status,...overrides});
 const night=slot('night','2026-12-27T22:00:00','2026-12-28T05:00:00');
 const soon=slot('soon','2026-12-28T10:00:00','2026-12-28T13:00:00','draft',{branch_id:'support'});
 const edge=slot('edge','2026-12-28T16:00:00','2026-12-28T18:00:00','draft');
 const later=slot('later','2026-12-29T00:00:00','2026-12-29T02:00:00','draft');
 const unrelated={...night,id:'private',tenant_id:'other'};
 const base={tenant:{id:'demo',is_demo:true},shifts:[night,soon,unrelated,later],scheduleRules:{effective_from:'2026-12-28',min_rest_minutes:660}};
 assert.equal(plan(base,[soon]).cautions[0].gap/60000,300);
 assert.equal(plan(base,[edge]).cautions.length,0);
 assert.equal(plan(base,[later]).cautions.length,0);
 assert.deepEqual(plan(base,[edge,later]).cautions.map(x=>x.gap/60000),[360]);
 assert.equal(plan({...base,scheduleRules:{...base.scheduleRules,min_rest_minutes:0}},[soon]).cautions.length,0);
 assert.equal(plan({...base,scheduleRules:{...base.scheduleRules,effective_from:'2026-12-29'}},[soon]).cautions.length,0);
 const changed={...night,ends_at:'2026-12-28T05:15:00+08:00'};
 assert.notEqual(plan({...base,shifts:[changed]},[soon]).stamp,plan(base,[soon]).stamp);
 assert.equal(plan({...base,tenant:{id:'demo',is_demo:false}},[soon]).cautions.length,0);
 const week=(limit,effective='2026-12-28')=>({...base,scheduleRules:{effective_from:effective,min_rest_minutes:0,max_week_minutes:limit}});
 // 300 Monday minutes from the previous Sunday; the rest is in the prior week.
 const w=week(479),only=f=>f.cautions.filter(x=>x.kind==='week');
 assert.deepEqual(only(plan(w,[soon])).map(x=>[x.week,x.load/60000,x.maximum]),[['2026-12-28',480,479]]);
 assert.equal(only(plan(week(480),[soon])).length,0);
 assert.equal(only(plan(week(0),[soon])).length,0);
 assert.equal(only(plan(week(400,'2026-12-29'),[soon])).length,0);
 assert.deepEqual(only(plan(w,[soon,edge])).map(x=>x.load/60000),[600]);
 assert.equal(only(plan({...w,shifts:[...w.shifts,{...night,id:'skip',status:'cancelled'},{...night,id:'other-worker',member_id:'other'}]},[soon]))[0].load/60000,480);
 assert.notEqual(plan(w,[soon]).stamp,plan(week(480),[soon]).stamp);
 const sunday=slot('sunday','2027-01-03T23:00:00','2027-01-04T02:00:00','draft');
 const switched=plan({...week(119,'2027-01-04'),shifts:[]},[sunday]);assert.deepEqual(only(switched).map(x=>[x.week,x.load/60000]),[['2027-01-04',120]]);
 const boundary=plan({...week(59),shifts:[]},[sunday]);assert.deepEqual(only(boundary).map(x=>[x.week,x.load/60000]),[['2026-12-28',60],['2027-01-04',120]]);

});
