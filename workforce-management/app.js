
/* LINE Workforce static client. Public trial uses local fictional data; authenticated companies use the server. */
const API='https://unapiwajmgqqtdkixaab.supabase.co';
const KEY='sb_publishable_L09XC4Tekm6cZaPTTczm3g_Aap-SOSy'; // Publishable, never service_role.
const DEMO_ID='98d3505c-cbe6-46ed-a95a-13672e6d98f4';
// Explicit opt-in for private devices; shared devices retain session-only authentication.
const WF_AUTH_KEY='wm_auth',WF_REMEMBER_KEY='wm_auth_remember_v1';
function wfRememberedAuth(){
 try{
  const r=JSON.parse(localStorage.getItem(WF_REMEMBER_KEY)||'null');
  if(!r)return null;
  if(!Number.isFinite(r.until)||r.until<=Date.now()||!r.session?.refresh_token){
   localStorage.removeItem(WF_REMEMBER_KEY);return null;
  }
  return r.session;
 }catch{return null;}
}
function wfReadAuth(){
 try{
  const s=JSON.parse(sessionStorage.getItem(WF_AUTH_KEY)||'null');
  if(s?.token&&s?.user)return s;
  const r=wfRememberedAuth();
  if(r?.token&&r?.user){sessionStorage.setItem(WF_AUTH_KEY,JSON.stringify(r));return r;}
 }catch{}
 return null;
}
function wfSaveAuth(session,remember){
 try{sessionStorage.setItem(WF_AUTH_KEY,JSON.stringify(session));}catch{}
 try{
  if(remember){
   const prior=JSON.parse(localStorage.getItem(WF_REMEMBER_KEY)||'null');
   const until=prior?.until>Date.now()?prior.until:Date.now()+7*86400000;
   localStorage.setItem(WF_REMEMBER_KEY,JSON.stringify({session,until}));
  }else localStorage.removeItem(WF_REMEMBER_KEY);
 }catch{}
}
function wfClearAuth(){
 try{sessionStorage.removeItem(WF_AUTH_KEY);}catch{}
 try{localStorage.removeItem(WF_REMEMBER_KEY);}catch{}
}

// The LINE MINI App has its own independently deployed page; the original /workforce/ is always a normal website.
const wfMiniMode=/(?:^|\/)(?:mini|employee)(?:\/|\/index\.html)?$/.test(location.pathname);
const wfEmployeeMode=/(?:^|\/)employee(?:\/|\/index\.html)?$/.test(location.pathname);
const wfAdminMode=/(?:^|\/)admin(?:\/|\/index\.html)?$/.test(location.pathname);
const wfWebQuery=new URLSearchParams(location.search);
const wfWebView=wfMiniMode?'':(wfWebQuery.get('view')||(wfAdminMode?'workspace':''));
const wfWebDeepLink=!wfMiniMode&&(wfWebQuery.has('invite')||wfWebQuery.has('code')||/^(?:#)?(?:.*&)?(?:invite|access_token|type)=/.test(location.hash||''));
const wfWebExplicit=!wfMiniMode&&(['trial','login','register','workspace'].includes(wfWebView)||wfWebDeepLink);
const wfEmployeeTrial=wfEmployeeMode&&wfWebQuery.get('view')==='trial'&&!['invite','legacy_invite','code'].some(k=>wfWebQuery.has(k))&&!location.hash;
const wfTrialRoleChoiceEntry=wfEmployeeTrial&&wfWebQuery.get('choose-role')==='1';
const wfWebTrial=(wfWebView==='trial'&&!wfWebDeepLink)||wfEmployeeTrial;
const wfIsEmployeeTrial=()=>wfEmployeeTrial&&app.mode==='demo';
function wfWebRoute(view){
 if(!wfWebExplicit)return;
 const u=new URL(location.href);u.searchParams.set('view',view);u.searchParams.delete('tab');
 history.replaceState(null,'',u.pathname+u.search+u.hash);
}
// Cloudflare serves MINI at /mini/, while the separate GitHub Pages test entry is /workforce-mini/.
// The official Work domain defaults to Published; test and review deployments require an explicit environment.
const wfMiniEnvironment=new URLSearchParams(location.search).get('line_env')||
 (location.hostname==='work.monsterport.com'?'published':'developing');
const wfMiniEnvironmentNames={developing:'開發測試',review:'送審測試',published:'正式發布'};
// OA rich-menu deep links are deliberately read only after liff.init() resolves.
// LINE temporarily stores link parameters in liff.state during initialization.
const wfMiniMenuTabs=new Set(['punch','schedule','requests','approvals','inbox','overview','line','anomalies','reports']);
// Normal HTTPS employee portal never requires LINE or LIFF to start.
let wfMiniClientReady=wfEmployeeMode;
const wfPublishedMiniUrl='https://miniapp.line.me/2012649406-KzlLEZT6/';
const wfOfficialAccountUrl='https://line.me/R/ti/p/%40415aaykm';
function wfEmployeeEntry(params={}){const u=new URL('../employee/',location.href);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return u.href;}
function wfMiniOpenRequestedTab(){
 if(!wfMiniMode)return;
 const target=new URLSearchParams(location.search).get('tab');
 if(target==='qr'||new URLSearchParams(location.search).has('wqr')){app.miniRequestedTab='punch';}
 else if(target&&wfMiniMenuTabs.has(target)){
  app.miniRequestedTab=target;
  if(target==='schedule'&&new URLSearchParams(location.search).get('section')==='swap')app.miniRequestedSection='swap';
 }
}
const TABS={
 overview:['工作總覽','掌握團隊今天的排班、打卡及待審事項。'],
 schedule:['排班管理','查看、建立與發布班表，避免排班時間重疊。'],
 punch:['出勤打卡','上下班打卡並查看自己的出勤紀錄。'],
 requests:['差勤申請','分別提出請假、加班及補卡申請，查看審核進度。'],
 approvals:['審核中心','主管審核請假、補卡與加班申請，紀錄不可重複核准。'],
 employees:['員工管理','新增員工及設定所屬組織、職位、主管與權限。'],
 reports:['工時報表','查詢員工出勤與假期額度，匯出 CSV。'],
 settings:['打卡設定','設定企業的休息打卡及門市定位要求。']
};
const app={mode:'demo',token:null,user:null,tenantId:DEMO_ID,tenants:[],data:null,tab:'overview',date:today(),weeklyReportDate:dayAdd(today(),-6),focusMember:'',busy:false,
 trialEmployeeCode:wfTrialRoleChoiceEntry?'':'W002'};
const $=id=>document.getElementById(id);
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function dayAdd(s,n){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function taiDay(s){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));}
function taiTime(s){return new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s));}
function taiStamp(s){return new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(s));}
function tzIso(input){if(!input)return '';return new Date(input+':00+08:00').toISOString();}
function wfPunchSourceLabel(v){return ({web:'網頁打卡',liff:'LINE 打卡',qr:'掃描門市 QR 碼',admin_demo:'試用版打卡'})[v]||'來源不明';}
function wfUserError(value){
 const message=String(value?.message??value??'').trim();
 if(/invalid login credentials|invalid_credentials/i.test(message))return '電子郵件或密碼不正確，請重新輸入。';
 if(/email not confirmed/i.test(message))return '請先完成電子郵件驗證，再重新登入。';
 if(/user already registered|already been registered/i.test(message))return '此電子郵件已註冊，請直接登入。';
 if(/failed to fetch|networkerror|network request failed|load failed|timeout/i.test(message))return '連線不穩定，請確認網路後重新操作。若剛才已送出資料，請先確認是否成功。';
 if(/jwt expired|invalid jwt|refresh token|session_not_found/i.test(message))return '登入已失效，請重新登入。';
 if(/row.level security|permission denied|not authorized|forbidden/i.test(message))return '目前帳號沒有操作權限，請聯絡企業管理者。';
 if(/duplicate key|unique constraint/i.test(message))return '已有相同紀錄，請確認是否已完成操作。';
 if(/weak password|password should be at least|password is too short/i.test(message)){const length=message.match(/(?:at least|minimum(?: length)?)\s*(\d+)/i);return length?'登入服務要求密碼至少 '+length[1]+' 碼。':'目前登入服務不接受此密碼，請更換密碼。';}
 if(/email rate limit|over_email_send_rate_limit|over_request_rate_limit|security purposes.*seconds/i.test(message))return '寄信次數過多，請稍後再試。';
 if(/error sending|email address.*not authorized|smtp|email_address_not_authorized/i.test(message))return '驗證郵件服務暫時無法寄信，請聯絡管理者。';
 if(/[\u4e00-\u9fff]/.test(message)&&!/(?:\b(?:PGRST\d*|PostgREST|Supabase|JWT|RLS|SQLSTATE|stack trace|constraint|exception)\b|wm_[a-z_]+|https?:\/\/|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i.test(message))return message;
 return '暫時無法完成操作，請稍後再試。若問題持續，請聯絡管理者。';
}
function status(v){const names={published:'已發布',draft:'草稿',cancelled:'已取消',withdrawn:'已撤回',pending:'待審核',approved:'已核准',rejected:'已駁回',active:'在職',inactive:'停用'};return '<span class="chip '+esc(v)+'">'+esc(names[v]||'狀態不明')+'</span>';}
function kind(v){return ({IN:'上班',OUT:'下班',BREAK_START:'休息開始',BREAK_END:'休息結束',leave:'請假',correction:'補卡',overtime:'加班',swap:'換班',cover:'代班',annual:'特休',sick:'病假',personal:'事假',other:'其他假'})[v]||(v?'類型不明':'—');}
function person(id){return (app.data?.members||[]).find(x=>x.id===id);}
function branch(id){return (app.data?.branches||[]).find(x=>x.id===id);}
function personLabel(id){return esc(person(id)?.display_name||app.data?.orgReviewAccess?.find(x=>x.member_id===id)?.name||'未知員工');}
function options(items,labelFn,selected=''){return items.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===selected?'selected':'')+'>'+esc(labelFn(x))+'</option>').join('');}
function role(){if(wfIsEmployeeTrial())return wfTrialEmployee()?.role||'employee';if(app.mode==='demo')return 'owner';return (app.data?.members||[]).find(x=>x.tenant_id===app.tenantId&&x.user_id===app.user?.id)?.role||'employee';}
function manager(){return ['owner','hr','manager'].includes(role());}
function banner(m,err=false){
 const box=$('toast');
 box.insertAdjacentHTML('beforeend','<div class="toast '+(err?'error':'')+'">'+esc(err?wfUserError(m):m)+'</div>');
 const notice=box.lastElementChild;setTimeout(()=>notice?.remove(),4800);return notice;
}
let wfAuthGeneration=0;
let wfWorkspaceGeneration=0;
function wfWorkspaceScope(){
 return [app.mode,app.tenantId,app.user?.id??null,wfAuthGeneration,wfWorkspaceGeneration,typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial()?(app.trialEmployeeCode??'W002'):''].join('|');
}
async function call(url,method='GET',data=null,token=KEY,retry=true){const requestGeneration=wfAuthGeneration;const headers={apikey:KEY};if(token!==KEY)headers.Authorization='Bearer '+token;if(data!==null)headers['Content-Type']='application/json';if(method==='HEAD')headers.Prefer='count=exact';if(method==='POST'||method==='PATCH')headers.Prefer=(method==='POST'&&['/rest/v1/wm_tenants','/rest/v1/wm_members'].includes(url)?'return=minimal':'return=representation');const res=await fetch(API+url,{method,headers,body:data===null?undefined:JSON.stringify(data),cache:'no-store'});const text=await res.text();let j;try{j=text?JSON.parse(text):null;}catch{j={message:text.slice(0,200)};}if(!res.ok&&res.status===401&&retry&&token!==KEY){if(requestGeneration!==wfAuthGeneration)throw Error('登入身分已變更，請重新操作');const renewed=(app.token&&token!==app.token)?app.token:await renewSession();return call(url,method,data,renewed,false);}if(!res.ok)throw Object.assign(Error(j?.message||j?.msg||j?.error_description||j?.error||'連線失敗 ('+res.status+')'),{httpStatus:res.status});
 if(method==='HEAD'){
  const count=/\/(\d+)$/.exec(res.headers.get('content-range')||'');
  if(!count||!Number.isSafeInteger(Number(count[1])))throw Error('無法確認查詢筆數');
  return Number(count[1]);
 }
 return j;}
let wfRenewInFlight=null;
// Parallel API reads can all expire together. Supabase rotates refresh tokens,
// so deduplicate refreshes to prevent valid users being signed out.
async function renewSession(){
 if(wfRenewInFlight)return wfRenewInFlight;
 const generation=wfAuthGeneration,expectedUser=app.user?.id;
 wfRenewInFlight=(async()=>{
  const saved=wfReadAuth()||{};
  if(!saved.refresh_token)throw Error('登入已過期，請重新登入企業帳號');
  const response=await fetch(API+'/auth/v1/token?grant_type=refresh_token',{
   method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},
   body:JSON.stringify({refresh_token:saved.refresh_token}),cache:'no-store'
  });
  const value=await response.json();
  if(!response.ok||!value.access_token)throw Error('登入有效期已結束，請重新登入');
  if(generation!==wfAuthGeneration||!app.token||app.user?.id!==expectedUser||app.mode!=='real')throw Error('登入身分已變更，舊憑證更新已取消');
  app.token=value.access_token;app.user=value.user||saved.user;
  wfSaveAuth({token:app.token,user:app.user,
   refresh_token:value.refresh_token||saved.refresh_token,expires_at:value.expires_at||0},!!wfRememberedAuth());
  return app.token;
 })();
 try{return await wfRenewInFlight;}
 finally{wfRenewInFlight=null;}
}
// Trial configuration is isolated in this browser, never sent to a server.
const wfTrialKey='wm_work_trial_v4'; // Prior trial data stays in the old local key.
let wfTrialMemory=null;
function wfTrialPersist(data){
 let saved=null;try{saved=JSON.parse(localStorage.getItem(wfTrialKey)||'null');}catch{}
 if(saved?.tenant?.id===DEMO_ID&&(saved.trialRevision||null)!==(data.trialRevision||null)){wfTrialSetup.gps.clear();wfTrialSetup.attendance=null;wfTrialSetup.cutoff=null;wfTrialSetup.orgMembers.clear();wfTrialSetup.orgDepartments=[];throw Error('其他分頁已更新試用資料，請重新整理再操作');}
 wfOrgTrialCapture(data);data.trialRevision=crypto.randomUUID();wfTrialMemory=structuredClone(data);
 try{localStorage.setItem(wfTrialKey,JSON.stringify(wfTrialMemory));}catch{banner('瀏覽器無法保存本機資料，本次操作仍有效，關閉後可能遺失。',true);}
 wfTrialSetup.gps.clear();wfTrialSetup.attendance=null;wfTrialSetup.cutoff=null;wfTrialSetup.orgMembers.clear();wfTrialSetup.orgDepartments=[];
}
// Public landmark addresses for fictional trial workplaces; no affiliation implied.
const wfTrialAddressExamples=[
 {name:'台北總店',oldLat:25.033,oldLng:121.5654,address:'臺北市信義區信義路五段7號',latitude:25.033976,longitude:121.56453},
 {name:'信義分店',oldLat:25.037,oldLng:121.565,address:'臺北市信義區市府路1號',latitude:25.037525,longitude:121.563782}
];
function wfTrialUpgradeAddresses(data){
 if(data.trialAddressVersion===2)return false;
 for(const example of wfTrialAddressExamples){
  const candidates=(data.branches||[]).filter(b=>!b.address&&(b.name===example.name||b.name===example.address));
  if(candidates.length!==1)continue;
  const b=candidates[0];b.name=example.name;b.address=example.address;
  if(b.latitude===example.oldLat&&b.longitude===example.oldLng){b.latitude=example.latitude;b.longitude=example.longitude;}
 }
 data.trialAddressVersion=2;return true;
}
function wfLocationLabel(b){return b?b.name+(b.address?' ('+b.address+')':''):'無';}

function wfTrialSeed(){
 const tenant_id=DEMO_ID,stamp=(day,time)=>new Date(day+'T'+time+':00+08:00').toISOString(),row=x=>({id:crypto.randomUUID(),tenant_id,...x});
 const branches=wfTrialAddressExamples.map((x,i)=>row({name:x.name,address:x.address,gps_required:i===0,latitude:x.latitude,longitude:x.longitude,radius_m:200}));
 const departments=[];
 const buildUnits=(n,names)=>{let parent=null;return names.map(name=>{const unit=row({branch_id:branches[n].id,name,parent_department_id:parent});departments.push(unit);parent=unit.id;return unit;});};
 const head=buildUnits(0,['總店營運處','總店營運部','總店服務組']),store=buildUnits(1,['門市營運處','門市營運部','信義服務組']);
 const specs=[
  ['王小明','W001','owner',0,head[0],'企業負責人',null],
  ['林小華','W002','manager',0,head[1],'營運部經理','W006'],
  ['陳小美','W003','employee',0,head[1],'營運專員','W002'],
  ['張小安','W004','employee',0,head[2],'服務專員','W007'],
  ['李小宇','W005','employee',1,store[2],'門市專員','W010'],
  ['許雅婷','W006','manager',0,head[0],'營運處處長','W001'],
  ['黃志豪','W007','manager',0,head[2],'服務組組長','W002'],
  ['周怡君','W008','manager',1,store[0],'門市處處長','W001'],
  ['吳柏翰','W009','manager',1,store[1],'門市部經理','W008'],
  ['鄭佳蓉','W010','manager',1,store[2],'信義組組長','W009'],
  ['蔡宜蓁','W011','employee',0,head[1],'行政專員','W002'],
  ['郭俊傑','W012','employee',1,store[1],'門市行政','W009']
 ];
 const members=specs.map(([display_name,employee_code,role,n,unit,job_title])=>row({display_name,employee_code,role,branch_id:branches[n].id,department_id:unit.id,job_title,status:'active',employment_type:'full_time',hourly_rate:200,hired_on:today().slice(0,4)+'-01-01',user_id:null,skills:[],...(role==='manager'?{org_managed_unit_ids:[unit.id],org_review_enabled:true,org_schedule_write_enabled:true}: {})}));
 const byCode=code=>members.find(m=>m.employee_code===code);
 specs.forEach((spec,i)=>{if(spec[6])members[i].reports_to=byCode(spec[6]).id;});
 const effective_from=today().slice(0,4)+'-01-01';
 const leavePolicies=[['annual','特別休假',true],['personal','事假',true],['sick','病假',true],['other','其他假',false]].map(([leave_kind,label,balance_required])=>row({leave_kind,label,balance_required,effective_from,yearly_basis:'calendar',carryover_hours:0,approval_levels:1,requires_document:false,is_active:true}));
 const entitlements=members.flatMap(m=>leavePolicies.filter(p=>p.balance_required).map(p=>row({member_id:m.id,leave_kind:p.leave_kind,year:Number(today().slice(0,4)),hours:p.leave_kind==='annual'?80:p.leave_kind==='personal'?112:240})));
 const shifts=[],punches=[],requirements=[],requests=[];
 for(const b of branches)for(let weekday=1;weekday<=5;weekday++)requirements.push(row({branch_id:b.id,weekday,starts_local:'09:00',ends_local:'18:00',needed:b===branches[0]?2:1}));
 return {tenant:{id:tenant_id,name:'工作怪獸示範企業',is_demo:true},branches,departments,members,leavePolicies,entitlements,shifts,punches,requirements,requests,
  templates:[['早班','09:00','18:00'],['中班','12:00','21:00'],['晚班','15:00','23:00']].map(([name,starts_local,ends_local])=>row({name,starts_local,ends_local,break_minutes:60})),
  scheduleRules:{effective_from,min_rest_minutes:660,max_shift_minutes:540,max_week_minutes:2400},attendanceRules:{grace_minutes:5,anomaly_sla_hours:48,quiet_from:'22:00',quiet_until:'08:00',org_level_names:['處','部','組'],org_schedule_level:0,org_schedule_scope:0},availabilityPolicy:{cutoff_hours:24},memberBranches:[row({member_id:members[2].id,branch_id:branches[1].id,active_from:effective_from,active_until:null})],availability:[],closures:[],adjustments:[],attendanceCases:[],notifications:[],corrections:[],requestDocs:[],leaveBalances:{},requestStages:[],leaveCancellations:[],leaveAmendments:[],server_at:new Date().toISOString()};
}
function wfTrialPrepareEmployee(data){
 const seeded=new Set(data.employeeTrialSeededMembers||(data.employeeTrialSeeded?['W002']:[]));let changed=false;
 for(const me of data.members.filter(m=>m.status==='active'&&m.role!=='owner')){
 if(seeded.has(me.employee_code))continue;
 data.notifications=[...(data.notifications||[]),{id:crypto.randomUUID(),tenant_id:DEMO_ID,recipient_member_id:me.id,title:'本週班表已發布',body:'請查看自己的班表及工作時間。',created_at:new Date().toISOString(),read_at:null},{id:crypto.randomUUID(),tenant_id:DEMO_ID,recipient_member_id:me.id,title:'歡迎使用工作怪獸',body:'你可以在這裡打卡、請假及查詢工時。',created_at:new Date().toISOString(),read_at:null}];
 seeded.add(me.employee_code);changed=true;}
 if(changed){data.employeeTrialSeededMembers=[...seeded];wfTrialPersist(data);}return data;
}
function wfTrialSeedAnomalies(data){
 const seeded=new Set(data.anomalyTrialSeededMembers||(data.anomalyTrialSeeded?['W002']:[]));let changed=false;
 for(const me of data.members.filter(m=>m.status==='active'&&m.role!=='owner')){
 if(seeded.has(me.employee_code))continue;
 const shifts=(data.shifts||[]).filter(s=>s.member_id===me.id&&s.status==='published'&&Date.parse(s.ends_at)<Date.now()).sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at));
 const cases=data.attendanceCases||(data.attendanceCases=[]);
 for(const [i,kind] of ['missing_in','missing_out','late','early'].entries()){
  const s=shifts[i];if(!s||cases.some(c=>c.shift_id===s.id&&c.kind===kind))continue;
  const start=kind==='missing_in'||kind==='late',expected_at=start?s.starts_at:s.ends_at;
  const observed_at=kind==='late'||kind==='early'?new Date(Date.parse(expected_at)+(kind==='late'?15:-20)*60000).toISOString():null;
  const event=(data.punches||[]).find(x=>x.member_id===me.id&&x.source==='admin_demo'&&x.kind===(start?'IN':'OUT')&&Date.parse(x.punched_at)===Date.parse(expected_at));
  if(event){if(observed_at)event.punched_at=observed_at;else data.punches=data.punches.filter(x=>x.id!==event.id);}
  cases.push({id:crypto.randomUUID(),tenant_id:DEMO_ID,member_id:me.id,shift_id:s.id,kind,expected_at,observed_at,deviation_minutes:observed_at?(kind==='late'?15:20):0,status:'open',created_at:new Date().toISOString(),due_at:new Date(Date.now()+48*3600000).toISOString(),employee_note:'',resolution_note:''});
 }
 seeded.add(me.employee_code);changed=true;}
 if(changed){data.anomalyTrialSeededMembers=[...seeded];wfTrialPersist(data);}return data;
}
// Keep seeded calendar allowances available through the upcoming trial schedule.
// Never replace a manually adjusted grant, including an explicit zero.
function wfTrialEnsureYears(data,on=today()){
 const grants=data.entitlements||[],defaults={annual:80,personal:112,sick:240};
 const years=new Set([Number(on.slice(0,4)),Number(dayAdd(on,7).slice(0,4))]);
 let changed=false;
 for(const member of data.members){
  if(!/^W0(0[1-9]|1[0-2])$/.test(member.employee_code))continue;
  for(const year of years)for(const [leave_kind,hours] of Object.entries(defaults)){
   if(grants.some(g=>g.member_id===member.id&&g.year===year&&g.leave_kind===leave_kind))continue;
   grants.push({id:crypto.randomUUID(),tenant_id:DEMO_ID,member_id:member.id,year,leave_kind,hours});
   changed=true;
  }
 }
 data.entitlements=grants;
 return changed;
}
// Extend a local fictional workspace without changing dates or restoring deleted examples.
function wfTrialRefreshExamples(data,on=today(),now=Date.now()){
 const through=dayAdd(on,6);
 if(data.trialExamplesThrough>=through)return false;
 const from=dayAdd(on,-35);
 const sampleMembers=data.members.filter(m=>m.status==='active'&&/^W0(0[2-9]|1[0-2])$/.test(m.employee_code));
 const row=fields=>({id:crypto.randomUUID(),tenant_id:DEMO_ID,...fields});
 const stamp=(day,time)=>new Date(day+'T'+time+':00+08:00').toISOString();
 const dateOf=value=>dayAdd(value.slice(0,10),Number(value.slice(11,13))>=16?1:0);
 // Old workspaces previously seeded six days ahead. Treat those dates as already handled.
 const previous=data.trialExamplesThrough||(data.shifts.length?dayAdd(dateOf(data.server_at||data.shifts[0].updated_at||data.shifts[0].starts_at),6):'');
 const occupied=new Set(data.shifts.map(s=>s.member_id+'|'+dateOf(s.starts_at)));
 for(let day=previous>=from?dayAdd(previous,1):from;day<=through;day=dayAdd(day,1)){
  if([0,6].includes(new Date(day+'T12:00:00Z').getUTCDay()))continue;
  for(const member of sampleMembers){
   if(!data.branches.some(b=>b.id===member.branch_id)||occupied.has(member.id+'|'+day))continue;
   data.shifts.push(row({member_id:member.id,branch_id:member.branch_id,starts_at:stamp(day,'09:00'),ends_at:stamp(day,'18:00'),status:'published',notes:'',updated_at:stamp(day,'08:00'),trial_example:true}));
  }
 }
 const recorded=new Set(data.punches.map(p=>p.member_id+'|'+new Date(p.punched_at).toISOString()));
 const manual=new Set(data.punches.filter(p=>p.source!=='admin_demo').map(p=>p.member_id+'|'+dateOf(p.punched_at)));
 const anomalyShifts=new Set((data.attendanceCases||[]).map(c=>c.shift_id));
 for(const shift of data.shifts){
  const day=dateOf(shift.starts_at);
  if(!shift.trial_example||shift.status!=='published'||day<from||day>=on||manual.has(shift.member_id+'|'+day)||anomalyShifts.has(shift.id))continue;
  if(shift.starts_at!==stamp(day,'09:00')||shift.ends_at!==stamp(day,'18:00'))continue;
  for(const [kind,time] of [['IN','09:00'],['BREAK_START','12:00'],['BREAK_END','13:00'],['OUT','18:00']]){
   const at=stamp(day,time),key=shift.member_id+'|'+at;
   if(recorded.has(key)||Date.parse(at)>now)continue;
   data.punches.push(row({member_id:shift.member_id,kind,punched_at:at,source:'admin_demo'}));
   recorded.add(key);
  }
 }
 const examples=[['W003','leave','personal','09:00','12:00','家庭事務'],['W011','overtime',null,'18:00','20:00','月度資料整理'],['W002','leave','annual','13:00','18:00','個人行程'],['W005','leave','personal','09:00','12:00','私人事務']];
 const sampleDay=dayAdd(on,2);
 for(const [code,kind,leave_kind,start,end,reason] of examples){
  const member=sampleMembers.find(m=>m.employee_code===code);
  if(!member?.reports_to||data.requests.some(r=>r.member_id===member.id&&r.kind===kind&&r.starts_at>=stamp(dayAdd(on,-6),'00:00')))continue;
  data.requests.push(row({member_id:member.id,reviewer_member_id:member.reports_to,kind,leave_kind,starts_at:stamp(sampleDay,start),ends_at:stamp(sampleDay,end),reason,status:'pending',created_at:new Date(now).toISOString()}));
 }
 if(!(data.availability||[]).some(a=>a.ends_at>=stamp(on,'00:00'))){
  const member=sampleMembers.find(m=>m.employee_code==='W011');
  if(member)(data.availability||=[]).push(row({member_id:member.id,starts_at:stamp(sampleDay,'19:00'),ends_at:stamp(sampleDay,'21:00'),available:true,status:'approved',note:'可支援晚班',created_at:new Date(now).toISOString()}));
 }
 data.trialExamplesThrough=through;
 return true;
}
function wfTrialRead(){
 // Same-browser enterprise and employee trials read the same saved workspace.
 try{const saved=JSON.parse(localStorage.getItem(wfTrialKey)||'null');if(saved?.tenant?.id===DEMO_ID&&saved.members?.length&&saved.branches?.length){wfTrialMemory=saved;const extended=wfTrialRefreshExamples(saved),added=wfTrialEnsureYears(saved);if(wfTrialUpgradeAddresses(saved)||added||extended)wfTrialPersist(saved);wfOrgTrialCapture(saved);wfOrgTrialApplyDue(saved);return structuredClone(wfTrialSeedAnomalies(saved));}}catch{}
 if(wfTrialMemory){const extended=wfTrialRefreshExamples(wfTrialMemory),added=wfTrialEnsureYears(wfTrialMemory);if(wfTrialUpgradeAddresses(wfTrialMemory)||added||extended)wfTrialPersist(wfTrialMemory);wfOrgTrialApplyDue(wfTrialMemory);return structuredClone(wfTrialMemory);}
 const seed=wfTrialSeed();wfTrialUpgradeAddresses(seed);wfTrialRefreshExamples(seed);wfTrialEnsureYears(seed);wfTrialPersist(wfTrialSeedAnomalies(seed));return structuredClone(wfTrialMemory);
}
function wfTrialLeavePolicies(data,on){
 const latest=new Map();
 for(const p of data.leavePolicies||[]){
  if(p.tenant_id!==data.tenant?.id||p.effective_from>on)continue;
  if(!latest.has(p.leave_kind)||latest.get(p.leave_kind).effective_from<p.effective_from)latest.set(p.leave_kind,p);
 }
 return [...latest.values()].filter(p=>p.is_active);
}
function wfTrialLeavePeriod(member,policy,on){
 let year=Number(on.slice(0,4));
 const hire=policy.yearly_basis==='anniversary'&&/^\d{4}-\d{2}-\d{2}$/.test(member.hired_on||'')?member.hired_on:'';
 const date=y=>{
  if(!hire)return y+'-01-01';
  const month=hire.slice(5,7),day=Math.min(Number(hire.slice(8,10)),new Date(Date.UTC(y,Number(month),0)).getUTCDate());
  return y+'-'+month+'-'+String(day).padStart(2,'0');
 };
 if(hire&&on<hire)return null;
 if(date(year)>on)year--;
 return {year,starts_on:date(year),ends_before:date(year+1)};
}
function wfTrialLeaveBalance(data,member,policy,on){
 const period=wfTrialLeavePeriod(member,policy,on);
 if(!period)return null;
 const from=Date.parse(period.starts_on+'T00:00:00+08:00'),until=Date.parse(period.ends_before+'T00:00:00+08:00');
 let approved_hours=0,pending_hours=0;
 for(const r of data.requests||[]){
  if(r.tenant_id!==data.tenant.id||r.member_id!==member.id||r.kind!=='leave'||r.leave_kind!==policy.leave_kind||
   !['approved','pending'].includes(r.status))continue;
  const hours=(Math.min(until,Date.parse(r.ends_at))-Math.max(from,Date.parse(r.starts_at)))/3600000;
  if(!Number.isFinite(hours)||hours<=0)continue;
  if(r.status==='approved')approved_hours+=hours;else pending_hours+=hours;
 }
 const granted_hours=Number((data.entitlements||[]).find(e=>e.tenant_id===data.tenant.id&&e.member_id===member.id&&
  e.leave_kind===policy.leave_kind&&e.year===period.year)?.hours||0),carryover_hours=Number(policy.carryover_hours||0);
 const available=granted_hours+carryover_hours-approved_hours-pending_hours;
 return {...period,label:policy.label,yearly_basis:policy.yearly_basis,granted_hours,carryover_hours,approved_hours,pending_hours,
  available,remaining_hours:Math.max(0,available)};
}
function wfTrialBalances(data){
 const on=today(),policies=wfTrialLeavePolicies(data,on);data.leaveBalances={};
 for(const m of data.members||[])data.leaveBalances[m.id]=policies.map(p=>wfTrialLeaveBalance(data,m,p,on)).filter(Boolean);
}
// Compare real half-open intervals across all leave kinds, not just the balance ledger's current policy.
function wfTrialOverlappingLeave(data,member,request,excludeId=null){
 const tenant=data.tenant?.id,start=Date.parse(request.starts_at),end=Date.parse(request.ends_at);
 if(!tenant||member?.tenant_id!==tenant||!member.id||!Number.isFinite(start)||!(end>start))return null;
 return (data.requests||[]).find(row=>{
  if(row.tenant_id!==tenant||row.member_id!==member.id||row.kind!=='leave'||
    row.id===excludeId||!['pending','approved'].includes(row.status))return false;
  const from=Date.parse(row.starts_at),to=Date.parse(row.ends_at);
  return Number.isFinite(from)&&to>from&&from<end&&to>start;
 })||null;
}
function wfTrialCheckLeaveQuota(data,member,request,approving=false){
 const error=message=>Object.assign(Error(message),{code:'trial_leave_quota'});
 const start=Date.parse(request.starts_at),end=Date.parse(request.ends_at);
 if(!(end>start)||end-start>31*86400000)throw error('請確認有效的請假時段。');
 const conflict=wfTrialOverlappingLeave(data,member,request,approving?request.id:null);
 if(conflict){
  const tai=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const period=tai.format(new Date(conflict.starts_at))+' ～ '+tai.format(new Date(conflict.ends_at))+'（台灣）';
  const existing=conflict.status==='approved'?'已核准':'待審';
  throw Object.assign(Error(approving?'核准前發現同一員工已有重疊的'+existing+'請假：'+period+'。本單仍為待審；請先處理重疊申請。':
   '與你'+existing+'的請假時段重疊：'+period+'。本單未送出，請調整時段。'),{code:'trial_leave_overlap'});
 }
 let on=taiDay(request.starts_at),at=start;
 const policyFor=day=>wfTrialLeavePolicies(data,day).find(p=>p.leave_kind===request.leave_kind);
 const initial=policyFor(on);
 if(!initial)throw error('這個日期找不到有效的假別，未變更申請。');
 if(!initial.balance_required)return;
 const hours=value=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(value)+' 小時';
 while(at<end){
  const policy=policyFor(on),balance=policy&&wfTrialLeaveBalance(data,member,policy,on);
  const until=balance?Date.parse(balance.ends_before+'T00:00:00+08:00'):0;
  if(!balance||!Number.isFinite(balance.available)||until<=at)throw error('這個期間沒有可確認的假期額度，未變更申請。');
  const needed=(Math.min(end,until)-at)/3600000;
  if(approving?balance.available< -0.0001:balance.available+0.0001<needed)
   throw error(approving?'核准前重新核對：目前核定額度不足，申請仍為待審。':
    balance.year+' 年度本段請假需要 '+hours(needed)+'，可用 '+hours(balance.remaining_hours)+'（已扣除待審占用），請調整時段。');
  at=until;on=balance.ends_before;
 }
}
function wfTrialMonth(data,year,month){
 const from=year+'-'+String(month).padStart(2,'0')+'-01',to=dayAdd(new Date(Date.UTC(year,month,1)).toISOString().slice(0,10),-1);
 const daily=attendanceRows(data.punches||[],from,to,id=>data.members.find(m=>m.id===id));
 return {tenant_id:DEMO_ID,year,month,rows:data.members.map(m=>{const work=daily.filter(x=>x.member_id===m.id),scheduled_minutes=data.shifts.filter(x=>x.member_id===m.id&&x.status==='published'&&taiDay(x.starts_at)>=from&&taiDay(x.starts_at)<=to).reduce((n,x)=>n+(Date.parse(x.ends_at)-Date.parse(x.starts_at))/60000,0),observed_minutes=work.reduce((n,x)=>n+(x.incomplete?0:x.workMinutes),0),leave_minutes=data.requests.filter(x=>x.member_id===m.id&&x.kind==='leave'&&x.status==='approved'&&taiDay(x.starts_at)>=from&&taiDay(x.starts_at)<=to).reduce((n,x)=>n+(Date.parse(x.ends_at)-Date.parse(x.starts_at))/60000,0);return {member_id:m.id,name:m.display_name,employee_code:m.employee_code,scheduled_minutes,observed_minutes,leave_minutes,incomplete_count:work.filter(x=>x.incomplete).length,hourly_rate:m.hourly_rate,estimated_cost:Math.round(observed_minutes/60*(m.hourly_rate||0))};})};
}
const wfTrialSetup={gps:new Map(),attendance:null,cutoff:null,orgMembers:new Map(),orgDepartments:[],line:{linked:8,pending:6,sent:24,skipped:2,rows:[]}};
function wfTrialApply(data){
 if(!data)return;
 data.branches=(data.branches||[]).map(b=>({...b,...wfTrialSetup.gps.get(b.id)}));
 if(wfTrialSetup.attendance)data.attendanceRules={...data.attendanceRules,...wfTrialSetup.attendance};
 if(wfTrialSetup.cutoff!==null)data.availabilityPolicy={...data.availabilityPolicy,cutoff_hours:wfTrialSetup.cutoff};
 data.members=(data.members||[]).map(m=>({...m,...wfTrialSetup.orgMembers.get(m.id)}));
 data.departments=[...(data.departments||[]).filter(d=>!wfTrialSetup.orgDepartments.some(x=>x.id===d.id)),...wfTrialSetup.orgDepartments];
 wfTrialBalances(data);
}
// The trial stores the exact offer so consent cannot silently apply to an edited shift.
function wfTrialSwapSlot(shift){
 return {starts_at:shift.starts_at,ends_at:shift.ends_at,branch_id:shift.branch_id};
}
function wfTrialSwapPair(data,request,now=Date.now()){
 const valid=(id,member,offered)=>{
  const shift=(data.shifts||[]).find(s=>s.id===id);
  return !!offered&&shift?.member_id===member&&shift.status==='published'&&Date.parse(shift.starts_at)>now&&Date.parse(shift.ends_at)>Date.parse(shift.starts_at)
   &&['starts_at','ends_at','branch_id'].every(k=>offered[k]===shift[k])
   &&(data.branches||[]).some(b=>b.id===shift.branch_id)?shift:null;
 };
 const from=valid(request.source_shift_id,request.member_id,request.swap_source_offer);
 const to=valid(request.target_shift_id,request.target_member_id,request.swap_target_offer);
 return from&&to&&from.id!==to.id&&from.member_id!==to.member_id?[from,to]:null;
}
// Compare the two proposed new owners against their other non-cancelled duties.
function wfTrialSwapConflicts(shifts,source,target){
 const conflict=(shift,member,exchanged)=>shifts.some(x=>
  x.id!==exchanged&&x.member_id===member&&x.status!=='cancelled'&&
  Date.parse(x.starts_at)<Date.parse(shift.ends_at)&&Date.parse(x.ends_at)>Date.parse(shift.starts_at));
 return conflict(source,target.member_id,target.id)||conflict(target,source.member_id,source.id);
}
// One-way coverage in the employee trial: no reciprocal shift, external calls, or new permissions.
function wfTrialCoverState(data,request,now=Date.now()){
 const tenant=data.tenant?.id;
 if(tenant!==DEMO_ID||request.tenant_id!==tenant||request.kind!=='cover')return null;
 const member=id=>(data.members||[]).find(m=>m.id===id&&m.tenant_id===tenant&&m.status==='active'&&m.role!=='owner');
 const from=member(request.member_id),to=member(request.target_member_id),reviewer=member(request.reviewer_member_id);
 if(!from||!to||from.id===to.id||!reviewer||from.reports_to!==reviewer.id||to.reports_to!==reviewer.id||
   !wfTrialReviewScope(data,from,'swap',reviewer)||!wfTrialReviewScope(data,to,'swap',reviewer))return null;
 const shift=(data.shifts||[]).find(x=>x.id===request.source_shift_id&&x.tenant_id===tenant&&x.member_id===from.id&&x.status==='published');
 if(!shift||!request.cover_offer||!Number.isFinite(Date.parse(shift.updated_at))||
   !['branch_id','starts_at','ends_at','updated_at'].every(k=>shift[k]===request.cover_offer[k]))return null;
 const starts=Date.parse(shift.starts_at),ends=Date.parse(shift.ends_at);
 if(!Number.isFinite(starts)||!Number.isFinite(ends)||starts<=now||ends<=starts)return null;
 const overlaps=x=>x.tenant_id===tenant&&x.member_id===to.id&&Date.parse(x.starts_at)<ends&&Date.parse(x.ends_at)>starts;
 if((data.shifts||[]).some(x=>x.status!=='cancelled'&&overlaps(x))||
    (data.requests||[]).some(x=>x.kind==='leave'&&x.status==='approved'&&overlaps(x)))return null;
 try{wfTrialAdminShiftEligible(data,{...shift,member_id:to.id});}catch{return null;}
 return {from,to,reviewer,shift};
}
function wfTrialCoverOffer(data,source,from,to){
 if(!source||!from||!to)return null;
 const offer={tenant_id:data.tenant?.id,kind:'cover',member_id:from.id,target_member_id:to.id,
  reviewer_member_id:from.reports_to,source_shift_id:source.id,starts_at:source.starts_at,ends_at:source.ends_at,
  cover_offer:{...wfTrialSwapSlot(source),updated_at:source.updated_at}};
 return wfTrialCoverState(data,offer)?offer:null;
}
function wfTrialCoverSlots(data,from,now=Date.now()){
 const tenant=data.tenant?.id,members=(data.members||[]).filter(x=>x.tenant_id===tenant&&x.id!==from?.id&&
  x.role!=='owner'&&x.status==='active'&&x.reports_to===from?.reports_to);
 const slots=(data.shifts||[]).filter(x=>x.member_id===from?.id&&x.tenant_id===tenant&&x.status==='published'&&Date.parse(x.starts_at)>now);
 return slots.filter(x=>!wfTrialShiftIsReserved(data,x.id)).map(shift=>({shift,
  members:members.filter(to=>wfTrialCoverOffer(data,shift,from,to))})).filter(x=>x.members.length);
}
function wfTrialHandoffReferences(r){
 if(r.kind==='cover')return [[r.source_shift_id,r.member_id]];
 if(r.kind==='swap')return [[r.source_shift_id,r.member_id],[r.target_shift_id,r.target_member_id]];
 return [];
}
// Old local trials may already contain an orphaned pending invitation. Use the same proven
// published cancellation for their display/availability without mutating data on a read.
function wfTrialHandoffView(data,request){
 const tenant=data.tenant?.id,created=Date.parse(request.created_at);
 if(!tenant||request.tenant_id!==tenant||request.status!=='pending'||!Number.isFinite(created))return request;
 const refs=wfTrialHandoffReferences(request);
 let proof=null;
 for(const [id,member] of refs){
  const shifts=(data.shifts||[]).filter(s=>s.tenant_id===tenant&&id&&member&&s.id===id&&s.member_id===member);
  if(shifts.length!==1)continue;
  const shift=shifts[0],cancelled=Date.parse(shift.trial_cancelled_published_at);
  if(shift.status!=='cancelled'||!(cancelled>=created))continue;
  if(!proof||cancelled<proof.time)proof={id,time:cancelled,side:id===request.source_shift_id?'申請人的':'換班對象的'};
 }
 if(!proof)return request;
 return {...request,status:'expired',trial_handoff_expired_at:new Date(proof.time).toISOString(),
  trial_handoff_cancelled_shift_id:proof.id,decision_note:proof.side+'原班次已取消，這筆申請已失效；未異動其他班次。'};
}
function wfTrialResolveCancelledHandoffs(data,shift){
 if(!data.tenant?.id||shift.tenant_id!==data.tenant.id||shift.status!=='cancelled')return;
 for(const request of data.requests||[]){
  if(request.tenant_id===data.tenant.id&&wfTrialHandoffReferences(request).some(([id,member])=>id===shift.id&&member===shift.member_id)){
   const terminal=wfTrialHandoffView(data,request);
   if(terminal!==request)Object.assign(request,terminal);
  }
 }
}
function wfTrialShiftIsReserved(data,id){
 return (data.requests||[]).some(r=>r.tenant_id===data.tenant?.id&&r.status==='pending'&&
  wfTrialHandoffReferences(r).some(([shift])=>shift===id)&&wfTrialHandoffView(data,r).status==='pending');
}
function wfTrialApplyCover(data,action,input,actor,now,find,add){
 if(!actor||actor.tenant_id!==data.tenant?.id||actor.status!=='active')throw Error('代班僅在公開員工試用版提供。');
 const notify=(member,title,body,request,view)=>add('notifications',{recipient_member_id:member,title,body,created_at:now,
  read_at:null,trial_cover_request_id:request.id,trial_cover_view:view});
 if(action==='trial_cover_create'){
  const source=find('shifts',input.source_shift_id),target=find('members',input.target_member_id);
  const reason=String(input.reason||'').trim();
  if(Array.from(reason).length>500)throw Error('原因不得超過 500 字。');
  const offer=wfTrialCoverOffer(data,source,actor,target);
  if(!offer||source.updated_at!==input.offered_version||wfTrialShiftIsReserved(data,source.id))
   throw Error('班次已變更、已有待處理申請，或對方在該時段無法代班。請重新選擇。');
  const request=add('requests',{...offer,status:'pending',reason:reason||'協助代班',created_at:now});
  notify(target.id,'待確認代班申請',actor.display_name+' 邀請你代班；請查看該筆班次。',request,'offer');
  return;
 }
 const r=find('requests',input.id);
 const responding=action==='trial_cover_respond';
 if(r.tenant_id!==data.tenant.id||r.kind!=='cover'||wfTrialHandoffView(data,r).status!=='pending'||typeof input.accepted!=='boolean'||
    (responding?r.target_member_id!==actor.id||r.target_accepted_at:
      !wfTrialCanReview(data,{...r,kind:'swap'},actor)||r.reviewer_member_id!==actor.id))
  throw Error('本人或指定主管才可操作這筆待處理代班。');
 const current=input.accepted?wfTrialCoverState(data,r):null;
 if(input.accepted&&(!current||!responding&&!r.target_accepted_at))
  throw Error('代班尚未同意，或班次、權限／時段已變更；班表未更新。');
 if(responding&&input.accepted){
  r.target_accepted_at=now;
  notify(r.reviewer_member_id,'待審核代班申請','代班人已同意，主管核准前班表不變。',r,'review');
  notify(r.member_id,'代班人已同意','仍待主管核准，班表尚未變更。',r,'own');
  return;
 }
 if(input.accepted){
  const {shift}=current;
  shift.member_id=r.target_member_id;shift.updated_at=now;
 }
 r.status=input.accepted?'approved':'rejected';r.decided_at=now;r.decided_by=actor.id;
 r.decision_note=input.accepted?'主管已核准，這一班已轉給代班人。':responding?'代班人已拒絕，班表未變更。':'主管未核准，班表未變更。';
 notify(r.member_id,'代班申請結果',r.decision_note,r,'own');
 notify(r.target_member_id,'代班申請結果',r.decision_note,r,'offer');
}
function wfAttendanceRulePayload(data){
  const grace=Number(data.grace_minutes),sla=Number(data.anomaly_sla_hours);
  const normalize=v=>{const x=String(v??'');return /^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(x)?x.slice(0,5):null;};
  const quiet_from=normalize(data.quiet_from),quiet_until=normalize(data.quiet_until);
  if(String(data.grace_minutes??'').trim()===''||!Number.isInteger(grace)||grace<0||grace>120)throw Error('容許時間須為 0 至 120 分鐘');
  if(!Number.isInteger(sla)||sla<1||sla>720)throw Error('案件處理期限須為 1 至 720 小時');
  if(!quiet_from||!quiet_until)throw Error('請輸入有效的靜音開始及結束時間');
  return {grace_minutes:grace,anomaly_sla_hours:sla,quiet_from,quiet_until};
}
function wfTrialSave(name,data,gpsConfig){
 if(name==='branch_gps'){
  if(!branch(data.branch_id))throw Error('請選擇示範門市');
  wfTrialSetup.gps.set(data.branch_id,gpsConfig.values);
 }else{
  wfTrialSetup.attendance=wfAttendanceRulePayload(data);
 }
 wfTrialApply(app.data);wfTrialPersist(app.data);closeModal();render();banner('試用設定已儲存於此裝置');
}
function wfShiftInterval(candidate){
 const start=Date.parse(candidate.starts_at),end=Date.parse(candidate.ends_at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>86400000)throw Error('班次結束時間必須晚於開始時間，且不得超過 24 小時');
 return {start,end};
}
function wfValidateTrialShift(shifts, candidate){
 if(candidate.status==='cancelled')return;
 const {start,end}=wfShiftInterval(candidate);
 if(shifts.some(s=>s.id!==candidate.id&&s.member_id===candidate.member_id&&s.status!=='cancelled'&&Date.parse(s.starts_at)<end&&Date.parse(s.ends_at)>start))throw Error('員工已有重疊班別，不可重複排班');
}
function wfTrialNewShiftInstruction(text,memberId){
 const note=String(text??'').trim();
 if(!note)return null;
 if(!memberId||Array.from(note).length>160)throw Error('給員工的班次說明限 160 字，請確認員工與內容。');
 return {member_id:memberId,text:note};
}
function wfTrialOwnShiftInstruction(data,member,shift){
 const tenant=data?.tenant?.id,detail=shift?.trial_employee_instruction;
 if(!data?.tenant?.is_demo||!tenant||member?.tenant_id!==tenant||member.status!=='active'||
    shift?.tenant_id!==tenant||shift.status!=='published'||shift.member_id!==member.id||
    detail?.member_id!==member.id||typeof detail.text!=='string'||!detail.text.trim()||
    Array.from(detail.text).length>160)return '';
 return detail.text;
}
function wfTrialAdminShiftInstruction(shift){
 const info=shift.trial_employee_instruction;
 if(!info?.text||typeof info.text!=='string')return '';
 const caption=shift.member_id!==info.member_id?'原員工說明，未交給新代班人':
  shift.status==='cancelled'?'原說明（班次已取消）':shift.status==='draft'?'發布後才給指定員工':'已顯示給指定員工';
 return '<div class="muted wf-trial-shift-instruction" data-wf-trial-employee-instruction><strong>'+esc(caption)+'：</strong> '+esc(info.text)+'</div>';
}
function wfTrialAdminShiftEligible(data,shift){
 const tenant=data.tenant?.id,member=(data.members||[]).find(m=>m.id===shift.member_id&&m.tenant_id===tenant&&m.status==='active');
 if(!tenant||!member||(data.branches||[]).every(b=>b.id!==shift.branch_id||b.tenant_id!==tenant))
  throw Error('請選擇目前示範企業的在職人員與門市。');
 if(member.branch_id===shift.branch_id)return;
 const day=taiDay(shift.starts_at);
 if(!wfTrialHasBranchGrant(data.memberBranches,tenant,member.id,shift.branch_id,day))
  throw Error('該員工在此日期沒有這間門市的跨店支援授權。');
}
// The waiting shift and manual assignment share the same dated, tenant-scoped qualification.
function wfTrialHasBranchGrant(grants,tenant,member,branch,day){
 const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 return Boolean(tenant&&member&&branch&&date(day))&&(grants||[]).some(x=>
  x.tenant_id===tenant&&x.member_id===member&&x.branch_id===branch&&date(x.active_from)&&x.active_from<=day&&
  (x.active_until==null||x.active_until===''||date(x.active_until)&&day<=x.active_until));
}
// The admin trial can copy a week, but the receiving dates must be eligible today.
function wfTrialCopyWeekDates(day){
 if(!wfValidWeeklyDate(day))throw Error('請先選擇有效的班表日期。');
 const monday=dayAdd(day,-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7));
 const next=dayAdd(monday,7);
 return {monday,last:dayAdd(monday,6),next,nextLast:dayAdd(next,6),start:monday+'T00:00:00+08:00'};
}
function wfTrialCopyWeekPlan(data,day){
 const dates=wfTrialCopyWeekDates(day),start=Date.parse(dates.start),oneWeek=604800000,tenant=data.tenant?.id;
 if(data.tenant?.is_demo!==true||!tenant)throw Error('無法確認試用企業，未複製班表。');
 const original=(data.shifts||[]).filter(x=>x.tenant_id===tenant);
 const active=original.filter(x=>['draft','published'].includes(x.status));
 const records=active.filter(x=>Date.parse(x.starts_at)>=start&&Date.parse(x.starts_at)<start+oneWeek)
  .sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id));
 const staged=[],rows=[],reserved=active.slice();
 for(const x of records){
  const m=(data.members||[]).find(y=>y.tenant_id===tenant&&y.id===x.member_id);
  const site=(data.branches||[]).find(y=>y.tenant_id===tenant&&y.id===x.branch_id);
  const row={id:x.id,updated_at:x.updated_at,code:m?.employee_code||'原員工',site:site?.name||'原門市',draft:null};
  try{
   const bounds=wfShiftInterval(x);
   row.starts_at=new Date(bounds.start+oneWeek).toISOString();
   row.ends_at=new Date(bounds.end+oneWeek).toISOString();
   const draft={member_id:x.member_id,branch_id:x.branch_id,starts_at:row.starts_at,ends_at:row.ends_at,
    status:'draft',notes:''};
   wfTrialAdminShiftEligible(data,draft);
   wfValidateTrialShift(reserved,draft);
   const template=x.trial_template&&wfTrialMatchingShiftTemplate(x);
   if(template&&wfTrialMatchingShiftTemplate(draft,template))draft.trial_template={...template};
   row.draft=draft;staged.push(draft);reserved.push({...draft,id:x.id});
  }catch(error){row.reason=error.message;}
  rows.push(row);
 }
 return {dates,rows,drafts:staged,signature:JSON.stringify([dates,rows])};
}
function wfCanTrialCopyWeek(){
 return wfAdminMode&&!wfWebDeepLink&&new URLSearchParams(location.search).get('view')==='trial'&&
  app.mode==='demo'&&!app.user&&!app.token&&app.tab==='schedule'&&app.tenantId===DEMO_ID&&wfCanEditSchedule();
}
function wfShowTrialCopyWeek(opener){
 if(app.busy||!wfCanTrialCopyWeek())return;
 const day=wfScheduleMonthFocus()||app.date,scope=wfWorkspaceScope(),mode=app.scheduleView;
 const plan=wfTrialCopyWeekPlan(wfTrialRead(),day),count=plan.drafts.length,{dates}=plan;
 const limit=40;
 const rows=plan.rows.slice().sort((a,b)=>Number(!!a.draft)-Number(!!b.draft)).slice(0,limit).map(r=>[
  esc(r.code),esc(r.site),
  r.starts_at?esc(taiStamp(r.starts_at)+' → '+taiStamp(r.ends_at)):'—',
  r.draft?'可建立草稿':esc(r.reason)
 ]);
 const detail=rows.length?wfResponsiveRecordTable('下週草稿核對',[
   ['member','員工'],['site','門市'],['when','下週時段（台灣）'],['decision','結果']],rows):
   '<p>這一週沒有可複製的班次。</p>';
 openModal('複製本週至下週｜試用排班',
  '<p class="notice">原週 <strong>'+esc(dates.monday+'～'+dates.last)+'</strong><br>下週 <strong>'+
  esc(dates.next+'～'+dates.nextLast)+'</strong></p>'+
  '<p>涵蓋示範企業各門市未取消的原班。只建立草稿，不搬移原班、不覆蓋已有班次、不發布，也不帶入舊備註或員工說明。</p>'+
  '<p role="status">可建立 <strong>'+count+'</strong> 筆，略過 <strong>'+(plan.rows.length-count)+'</strong> 筆。</p>'+
  (plan.rows.length>limit?'<p class="muted">先列出略過的班次，最多顯示 '+limit+' 筆；上方統計涵蓋全部。</p>':'')+
  detail+'<p role="alert" hidden></p><div class="modal-actions"><button type="button" class="btn" data-action="closeModal">取消</button>'+
  '<button type="button" class="btn primary" data-wf-trial-copy-confirm '+(!count?'disabled':'')+
  '>確認建立 '+count+' 筆下週草稿</button></div>');
 const dialog=$('overlay').firstElementChild,button=dialog.querySelector('[data-wf-trial-copy-confirm]');
 wfModalOpener.set(dialog,opener);dialog.querySelector('.modal-head button').focus();
 button.addEventListener('click',async()=>{
  if(!dialog.isConnected||button.disabled||app.busy)return;
  const notice=dialog.querySelector('[role="alert"]');button.disabled=true;
  try{
   if(!wfCanTrialCopyWeek()||scope!==wfWorkspaceScope()||mode!==app.scheduleView||day!==(wfScheduleMonthFocus()||app.date))
    throw Error('排班日期或角色已變更，請重新開啟複製預覽。');
   await action('trial_copy_week',{week_start:dates.start,trialCopySignature:plan.signature});
  }catch(error){
   notice.textContent=error.message;notice.hidden=false;notice.tabIndex=-1;notice.focus();
  }
 });
}
// The preview uses the same trial check as save/publish; it never grants eligibility.
function wfTrialShiftBranchPreview(data,selection){
 const local=selection.starts_at||'',day=local.slice(0,10);
 if(!selection.member_id||!selection.branch_id||!wfValidWeeklyDate(day)||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(local))
  return {eligible:false,reason:'請先選擇員工、上班分店與班次開始時間。'};
 try{wfTrialAdminShiftEligible(data,{...selection,starts_at:tzIso(local)});}
 catch(error){return {eligible:false,reason:day+'：'+error.message};}
 const member=(data.members||[]).find(m=>m.id===selection.member_id&&m.tenant_id===data.tenant?.id&&m.status==='active');
 return {eligible:true,reason:day+(member?.branch_id===selection.branch_id?'：這是該員工的所屬門市。':'：這一天具備所選門市的跨店支援資格。')};
}
// The planner and the publisher use exactly the same half-open duration calculation.
function wfTrialWindowLoadMs(spans,start,end){
 return spans.reduce((total,[a,b])=>total+Math.max(0,Math.min(end,b)-Math.max(start,a)),0);
}
// Company rules are advisory at manual publication. Evaluate only currently
// published work and the specifically reviewed drafts; do not include other drafts.

function wfTrialWeekPolicyActive(weekStart,shiftStart,effective){
 return taiDay(new Date(Math.max(weekStart,shiftStart)).toISOString())>=effective;
}
function wfTrialPublishPlan(data,selected){
 const rules=data?.scheduleRules,tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 const minimum=rules?.min_rest_minutes,effective=rules?.effective_from;
 const planned=new Set(selected.map(s=>s.id)),groups=new Map(),cautions=[];
 const weekly=rules?.max_week_minutes,restActive=Number.isSafeInteger(minimum)&&minimum>0&&minimum<=1440;
 const weekActive=Number.isSafeInteger(weekly)&&weekly>0&&weekly<=10080;
 if(tenant&&(restActive||weekActive)&&wfValidWeeklyDate(effective)){
  const workers=new Set(selected.filter(s=>s.tenant_id===tenant&&s.status==='draft').map(s=>s.member_id));
  const relevant=[...(data.shifts||[]).filter(s=>s.status==='published'&&!planned.has(s.id)),...selected];
  for(const slot of relevant){
   const start=Date.parse(slot.starts_at),end=Date.parse(slot.ends_at);
   if(slot.tenant_id!==tenant||!workers.has(slot.member_id)||!slot.id||!(start<end))continue;
   if(!groups.has(slot.member_id))groups.set(slot.member_id,[]);
   groups.get(slot.member_id).push({slot,start,end});
  }
  for(const shifts of groups.values()){
   shifts.sort((a,b)=>a.start-b.start||a.slot.id.localeCompare(b.slot.id));
   for(let i=1;restActive&&i<shifts.length;i++){
    const a=shifts[i-1],b=shifts[i],gap=b.start-a.end;
    if((!planned.has(a.slot.id)&&!planned.has(b.slot.id))||gap<0||gap>=minimum*60000||
       taiDay(b.slot.starts_at)<effective)continue; // Equality meets the workplace rule; overlaps have their own guard.
    cautions.push({left:a.slot.id,right:b.slot.id,end:a.slot.ends_at,start:b.slot.starts_at,gap,minimum});
   }
   if(weekActive){
    const week=7*86400000,anchor=Date.parse('1970-01-05T00:00:00+08:00'),weeks=new Set();
    for(const {slot,start,end} of shifts){
     if(!planned.has(slot.id))continue;
     const first=anchor+Math.floor((start-anchor)/week)*week;
     for(let w=first;w<end;w+=week)if(wfTrialWeekPolicyActive(w,start,effective))weeks.add(w);
    }
    const spans=shifts.map(x=>[x.start,x.end]);
    for(const w of weeks){
     const load=wfTrialWindowLoadMs(spans,w,w+week);if(load<=weekly*60000)continue;
     const member=shifts[0].slot.member_id;
     cautions.push({kind:'week',member,week:taiDay(new Date(w).toISOString()),start:new Date(w).toISOString(),load,maximum:weekly});
    }
   }
  }
 }
 cautions.sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||String(a.member||a.left).localeCompare(String(b.member||b.left))||String(a.right||'').localeCompare(String(b.right||'')));
 return {cautions,stamp:JSON.stringify(cautions)};
}
function wfTrialPublishText(warning){
 if(warning.kind==='week'){
  const name=person(warning.member)?.display_name||'選取員工';
  return name+'｜'+warning.week+' 這週：已發布班次加本次選取共 '+Number((warning.load/60000).toFixed(2))+
   ' 分鐘，超過企業每週上限 '+warning.maximum+' 分鐘。';
 }
 return '前班結束 '+taiStamp(warning.end)+'，下一班開始 '+taiStamp(warning.start)+'；班間休息 '+
  Math.floor(warning.gap/60000)+' 分鐘，低於試用企業設定的 '+warning.minimum+' 分鐘。';
}
function wfTrialPublishMarkup(cautions){
 return cautions.map(w=>'<p '+(w.kind==='week'?'data-wf-trial-week-limit':'data-wf-trial-rest-gap')+'>'+esc(wfTrialPublishText(w))+'</p>').join('');
}
function wfTrialAdminShiftTransition(data,source,change){
 const from=source.status,to=change.status;
 if(!data.tenant?.id||source.tenant_id!==data.tenant.id||from!==change.expected_status||
    !Number.isFinite(Date.parse(source.updated_at))||source.updated_at!==change.expected_updated_at||
    !(from==='draft'&&to==='published'||['draft','published'].includes(from)&&to==='cancelled'))
  throw Error('試用班次已變更，請重新開啟班表核對。');
 if(to==='published')wfTrialAdminShiftEligible(data,source);
}
// HR-SCH-08: the exact committed trial transitions are the source of inbox notices.
function wfTrialRecordRosterNotices(data,shifts,previous,at){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 if(!tenant||!Number.isFinite(Date.parse(at)))return;
 const event=previous==='draft'?'published':previous==='published'?'cancelled':null;
 if(!event)return; // Cancelling a never-published draft cannot create a notice.
 const members=new Set((data.members||[]).filter(m=>m.tenant_id===tenant&&m.status==='active'&&m.role!=='owner').map(m=>m.id));
 const sites=new Map((data.branches||[]).filter(b=>b.tenant_id===tenant).map(b=>[b.id,b.name]));
 const notices=data.notifications||(data.notifications=[]),seen=new Map(),recipients=new Map();
 for(const n of notices){
  if(n.tenant_id!==tenant||n.trial_roster_event!==event||!Array.isArray(n.trial_roster_slots))continue;
  if(!seen.has(n.recipient_member_id))seen.set(n.recipient_member_id,new Set());
  for(const slot of n.trial_roster_slots)seen.get(n.recipient_member_id).add(slot.id);
 }
 for(const s of shifts){
  const id=s.member_id,site=sites.get(s.branch_id);
  if(!s.id||s.tenant_id!==tenant||s.status!==event||s.updated_at!==at||!members.has(id)||!site||
     !(Date.parse(s.starts_at)<Date.parse(s.ends_at))||seen.get(id)?.has(s.id))continue;
  if(!seen.has(id))seen.set(id,new Set());
  seen.get(id).add(s.id);
  if(!recipients.has(id))recipients.set(id,[]);
  recipients.get(id).push({id:s.id,branch:s.branch_id,site,starts_at:s.starts_at,ends_at:s.ends_at});
 }
 for(const [recipient_member_id,slots] of recipients){
  slots.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||String(a.id).localeCompare(String(b.id)));
  const verb=event==='published'?'發布':'取消';
  notices.push({id:crypto.randomUUID(),tenant_id:tenant,recipient_member_id,
   title:'試用班次已'+verb,body:'本次'+verb+' '+slots.length+' 筆班次。',created_at:at,read_at:null,
   trial_roster_event:event,trial_roster_slots:slots});
 }
}
// Mirror the recent same-kind punch guard only for the local employee trial.
function wfTrialRecentPunch(workspace,memberId,kindValue,now){
 const tenant=workspace.tenant?.id;
 return !!tenant&&(workspace.punches||[]).some(row=>{
  if(row.tenant_id!==tenant||row.member_id!==memberId||row.kind!==kindValue)return false;
  const at=Date.parse(row.punched_at);
  return at>now-30_000&&at<=now;
 });
}
// The employee trial can explain and enforce break order from the same local event.
function wfTrialLatestPunch(workspace,memberId){
 const tenant=workspace.tenant?.id;
 if(!tenant||!memberId)return null;
 let latest=null,latestAt=-Infinity;
 for(const event of workspace.punches||[]){
  if(event.tenant_id!==tenant||event.member_id!==memberId)continue;
  const at=Date.parse(event.punched_at);
  if(Number.isFinite(at)&&at>=latestAt){latest=event;latestAt=at;}
 }
 return latest;
}
// Do not turn an already closed trial session into a second raw OUT after debounce expires.
function wfTrialClockOutError(latest,now=Date.now()){
 const t=Date.parse(latest?.punched_at);
 if(!Number.isFinite(t)||t>now)
  return '尚無可確認的上班打卡。若漏打上班卡，請使用補卡。';
 if(latest.kind==='OUT')
  return '已打下班卡，無需再打。若漏打另一班的上班卡，請使用補卡。';
 return ['IN','BREAK_START','BREAK_END'].includes(latest.kind)?'':
  '目前無法確認上班狀態，請核對紀錄或使用補卡。';
}
function wfTrialBreakError(kindValue,latest){
 const previous=latest?.kind;
 if(kindValue==='BREAK_START'&&previous!=='IN'&&previous!=='BREAK_END')
  return previous==='BREAK_START'?'休息尚未結束，請先打休息結束卡。':'請先打上班卡，再開始休息。';
 if(kindValue==='BREAK_END'&&previous!=='BREAK_START')return '請先打休息開始卡，再結束休息。';
 return '';
}
async function demo(action='snapshot',data={}){
 const d=wfTrialRead(),row=x=>({id:crypto.randomUUID(),tenant_id:DEMO_ID,...x}),now=new Date().toISOString();
 if(action==='snapshot'){if(typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial())wfTrialPrepareEmployee(d);wfTrialBalances(d);return d;}
 const find=(key,id)=>{const x=d[key].find(r=>r.id===id);if(!x)throw Error('找不到所選示範資料');return x;};
 const add=(key,x)=>{const r=row(x);d[key].push(r);return r;};
 const upsert=(key,match,x)=>{const r=d[key].find(match);if(r){Object.assign(r,x);return r;}return add(key,x);};
 let result={ok:true};
 switch(action){
 case 'employee':case 'employee_import':{
  const list=action==='employee'?[data]:data.rows;let created=0,skipped_existing=0;
  for(const x of list){if(d.members.some(m=>m.employee_code===x.code)){if(action==='employee')throw Error('員工編號已存在');skipped_existing++;continue;}find('branches',x.branch_id);add('members',{display_name:x.name,employee_code:x.code,branch_id:x.branch_id,role:x.role||'employee',employment_type:x.employment_type||'full_time',status:'active',user_id:null,skills:[],hired_on:today()});created++;}
  result={created,skipped_existing};break;
 }
 case 'branch':add('branches',{name:data.name,gps_required:false,latitude:null,longitude:null,radius_m:200});break;
 case 'department':find('branches',data.branch_id);add('departments',{name:data.name,branch_id:data.branch_id});break;
 case 'template':add('templates',wfShiftTemplateConfig(data).values);break;
 case 'requirement':{const requirement=wfStaffingRequirementConfig(data);find('branches',requirement.branch_id);
  upsert('requirements',x=>x.branch_id===requirement.branch_id&&x.weekday===requirement.weekday&&x.starts_local===requirement.starts_local&&x.ends_local===requirement.ends_local,requirement);break;}
 case 'schedule_rules':d.scheduleRules={effective_from:data.effective_from,min_rest_minutes:Number(data.min_rest_minutes),max_shift_minutes:Number(data.max_shift_minutes),max_week_minutes:Number(data.max_week_minutes)};break;
 case 'leave_policy':upsert('leavePolicies',x=>x.leave_kind===data.leave_kind&&x.effective_from===data.effective_from,{leave_kind:data.leave_kind,label:data.label,effective_from:data.effective_from,yearly_basis:data.yearly_basis,balance_required:data.balance_required==='true',carryover_hours:Number(data.carryover_hours),approval_levels:Number(data.approval_levels),requires_document:data.requires_document==='true',is_active:data.is_active==='true'});break;
 case 'leave_grant':find('members',data.member_id);upsert('entitlements',x=>x.member_id===data.member_id&&x.leave_kind===data.leave_kind&&x.year===Number(data.year),{member_id:data.member_id,leave_kind:data.leave_kind,year:Number(data.year),hours:Number(data.hours)});break;
 case 'assign_branch':upsert('memberBranches',x=>x.member_id===data.member_id&&x.branch_id===data.branch_id&&x.active_from===data.active_from,{member_id:data.member_id,branch_id:data.branch_id,active_from:data.active_from,active_until:data.active_until||null});break;
 case 'assign_department':find('members',data.member_id).department_id=data.department_id||null;break;
 case 'employee_status':{
  if(!wfTrialEmploymentAllowed(d))throw Error('只有企業試用管理者可以調整試用員工。');
  result=wfApplyTrialEmployment(d,data,now);break;
 }
 case 'month_report':return wfTrialMonth(d,data.year,data.month);
 case 'month_close':{if(d.closures.some(x=>x.year===data.year&&x.month===data.month))throw Error('此月份已鎖定');if(data.year+'-'+String(data.month).padStart(2,'0')>=today().slice(0,7))throw Error('該月份尚未結束');add('closures',{year:data.year,month:data.month,closed_at:now,snapshot:wfTrialMonth(d,data.year,data.month)});break;}
 case 'period_adjustment':{
  if(!wfAdminMode||app.tab!=='periods'||d.tenant.id!==app.tenantId)throw Error('只有企業試用的月結畫面可新增更正。');
  const selected=wfTrialLockedPeriodEvidence(d,app.monthSelected,data.closure_id);
  const member=selected?.people?.find(m=>m.member_id===data.member_id);
  if(!member||!wfTrialPeriodCurrentMember(d,member))throw Error('員工不在所選原月結快照，未登錄更正。');
  const checked=wfPeriodAdjustmentPayload(data);
  add('adjustments',{closure_id:selected.closure.id,member_id:member.member_id,employee_code:member.employee_code,
   minutes_delta:checked.minutes_delta,reason:checked.reason,created_at:now});break;
 }
 case 'shift':{
  const {trial_template_id,trial_employee_instruction,...fields}=data;
  const next={...fields,status:data.status||'published',updated_at:now};
  if(wfAdminMode){
   if(next.status!=='draft')throw Error('試用排班請先儲存草稿，再由人資確認發布。');
   wfShiftInterval(next);wfTrialAdminShiftEligible(d,next);
   if(trial_template_id)next.trial_template=wfTrialShiftTemplateSnapshot(d,trial_template_id,next);
   const instruction=wfTrialNewShiftInstruction(trial_employee_instruction,next.member_id);
   if(instruction)next.trial_employee_instruction=instruction;
  }
  wfValidateTrialShift(d.shifts,next);add('shifts',next);break;
 }
 case 'shift_status':{
  const source=find('shifts',data.id),previous=source.status,next={...source,status:data.status,updated_at:now};
  if(wfAdminMode){
   wfTrialAdminShiftTransition(d,source,data);
   if(next.status==='published'&&(data.trialReviewStamp??'[]')!==wfTrialPublishPlan(d,[source]).stamp)
    throw Error('排班規則提醒已變更。未發布，請重新整理班表再確認。');
   // Record the already visible shift, not the cancellation of an unpublished draft.
   if(source.status==='published'&&next.status==='cancelled')next.trial_cancelled_published_at=now;
  }
  wfValidateTrialShift(d.shifts,next);Object.assign(source,next);
  if(wfAdminMode&&source.status==='cancelled')wfTrialResolveCancelledHandoffs(d,source);
  if(source.trial_template)wfTrialClearMismatchedShiftTemplate(source);
  if(wfAdminMode)wfTrialRecordRosterNotices(d,[source],previous,now);
  break;
 }
 case 'shift_move':{
  const source=find('shifts',data.id),next={...source,starts_at:data.starts_at,ends_at:data.expected_end,updated_at:now};
  if(typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial())throw Error('員工試用不提供班次改期。');
  if(typeof wfAdminMode==='boolean'&&wfAdminMode){
   if(app.tab!=='schedule'||!wfCanEditSchedule())throw Error('目前沒有試用草稿改期權限。');
   wfTrialVerifyDraftShiftMove(d,source,next,data.trialDraftVersion);
  }
  wfValidateTrialShift(d.shifts,next);Object.assign(source,next);
  if(source.trial_template)wfTrialClearMismatchedShiftTemplate(source);
  break;
 }
 case 'auto_draft':{
  const enterpriseTrial=typeof wfAdminMode==='boolean'&&wfAdminMode;
  if(wfIsEmployeeTrial()||enterpriseTrial&&
     (!wfCanEditSchedule()||app.tab!=='schedule'||data.trialReplan?.branch!==wfTrialAutoBranchId()||data.trialReplan?.date!==app.date))
   throw Error('試用補排的門市、日期或角色已變更，未建立草稿。');
  const assignments=enterpriseTrial?wfTrialVerifiedAutoDrafts(d,data):data.assignments;
  for(const x of assignments)add('shifts',{...x,status:'draft',updated_at:now});
  result={draft_count:assignments.length,published:false};break;
 }
 case 'trial_copy_week':{
  if(!wfCanTrialCopyWeek()||d.tenant?.id!==app.tenantId)throw Error('只能在企業公開試用使用週複製。');
  const plan=wfTrialCopyWeekPlan(d,wfScheduleMonthFocus()||app.date);
  if(data.week_start!==plan.dates.start||data.trialCopySignature!==plan.signature||!plan.drafts.length)
   throw Error('排班或資格已更新，預覽已變更。未建立草稿；請重新開啟預覽。');
  for(const draft of plan.drafts)add('shifts',{...draft,updated_at:now});
  result={created:plan.drafts.length,as_draft:true};break;
 }
 case 'copy_week':{
  let created=0;
  const start=Date.parse(data.week_start);
  for(const x of [...d.shifts].filter(x=>Date.parse(x.starts_at)>=start&&Date.parse(x.starts_at)<start+7*86400000&&
      x.status!=='cancelled'&&d.members.some(m=>m.id===x.member_id&&m.status==='active'))){
   const starts_at=new Date(Date.parse(x.starts_at)+7*86400000).toISOString(),ends_at=new Date(Date.parse(x.ends_at)+7*86400000).toISOString();
   if(d.shifts.some(y=>y.member_id===x.member_id&&y.status!=='cancelled'&&Date.parse(y.starts_at)<Date.parse(ends_at)&&
       Date.parse(y.ends_at)>Date.parse(starts_at)))continue;
   const draft={member_id:x.member_id,branch_id:x.branch_id,starts_at,ends_at,status:'draft',notes:x.notes||'',updated_at:now};
   const original=x.trial_template&&wfTrialMatchingShiftTemplate(x);
   if(original&&wfTrialMatchingShiftTemplate(draft,original))draft.trial_template={...original};
   add('shifts',draft);created++;
  }
  result={created,as_draft:true};break;
 }
 case 'availability':{
  if(wfIsEmployeeTrial()){
   if(data.member_id!==wfTrialActor(d)?.id)throw Error('只能提交本人的可排班時段');
   const actor=wfTrialActor(d),reviewer=wfTrialAvailabilityReviewer(d,actor);
   const {error}=wfTrialAvailabilityCutoff(d.availabilityPolicy,data.starts_at);
   if(error)throw Error(error);
   const period=wfAvailabilityWindow(data.starts_at,data.ends_at);
   if(period.error)throw Error(period.error);
   if(!reviewer)throw Error('目前沒有可審核你的可排班時段的主管，請聯絡人資。');
   add('availability',{member_id:actor.id,starts_at:data.starts_at,ends_at:data.ends_at,
    available:data.available===true||data.available==='true',note:String(data.note||'').trim().slice(0,200),
    status:'pending',created_at:now,trial_availability_review:true});break;
  }
  add('availability',{...data,available:data.available===true||data.available==='true',status:'approved'});break;
 }
 case 'trial_leave_amendment':{
  if(!wfCanTrialLeaveAmendment(data.decision))throw Error('此功能僅在公開員工試用版提供。');
  wfTrialApplyLeaveAmendment(d,wfTrialActor(d),data,now,add);break;
 }
 case 'trial_leave_cancel':{
  if(!wfIsEmployeeTrial()||(data.decision==='submit'?app.tab!=='requests':app.tab!=='approvals'))
   throw Error('目前沒有操作試用請假取消的權限。');
  wfTrialLeaveCancelApply(d,wfTrialActor(d),data,now,add);break;
 }
 case 'trial_availability_decide':{
  if(!wfIsEmployeeTrial()||!(data.decision==='withdrawn'?app.tab==='schedule':app.tab==='approvals'))
   throw Error('這筆時段已處理或不在目前授權範圍，未變更資料。');
  wfTrialApplyAvailabilityDecision(d,wfTrialActor(d),data,now);
  break;
 }
 case 'org_save_unit':{
  if(wfIsEmployeeTrial())throw Error('沒有組織設定權限');
  const unit=data.unit?find('departments',data.unit):null;
  if(!data.name.trim()||!d.branches.some(b=>b.id===data.branch))throw Error('組織單位資料無效');
  const values={id:unit?.id||crypto.randomUUID(),tenant_id:DEMO_ID,name:data.name.trim(),branch_id:data.branch,parent_department_id:data.parent||null,cross_location:data.cross===true};
  if(values.parent_department_id&&(!d.departments.some(x=>x.id===values.parent_department_id)||wfOrgChain(values.parent_department_id,d.departments).some(x=>x.id===values.id)))throw Error('不可形成循環組織');
  if(!values.cross_location&&d.members.some(m=>m.department_id===values.id&&m.branch_id!==values.branch_id))throw Error('仍有其他據點成員');
  const next=[...d.departments.filter(x=>x.id!==values.id),values];
  if(Array.isArray(d.attendanceRules?.org_level_names)&&wfOrgMaxDepth(next)>d.attendanceRules.org_level_names.length)throw Error('請先新增所需組織層級');
  d.departments=next;wfTrialSetup.orgDepartments=wfTrialSetup.orgDepartments.filter(x=>x.id!==values.id);break;
 }
 case 'org_delete_unit':{
  if(wfIsEmployeeTrial())throw Error('沒有組織設定權限');
  if(d.departments.some(x=>x.parent_department_id===data.unit)||d.members.some(x=>x.department_id===data.unit||x.org_managed_unit_ids?.includes(data.unit)||x.org_secondary_unit_ids?.includes(data.unit)))throw Error('仍有下級單位、員工或主管授權，請先移除或調整');
  d.departments=d.departments.filter(x=>x.id!==data.unit);wfTrialSetup.orgDepartments=wfTrialSetup.orgDepartments.filter(x=>x.id!==data.unit);break;
 }
 case 'org_levels':{
  if(wfIsEmployeeTrial())throw Error('只有企業管理者可以設定組織層級');
  const levels=wfValidateOrgLevels(data.levels,data.target,d.departments||[]);
  d.attendanceRules={...d.attendanceRules,org_level_names:levels,org_schedule_level:data.target,org_schedule_scope:Math.min(0,data.target)};break;
 }
 case 'org_schedule_scope':if(wfIsEmployeeTrial())throw Error('只有企業管理者可以設定班表範圍');d.attendanceRules={...d.attendanceRules,org_schedule_scope:data.scope};break;
 case 'org_department_parent':{
  if(wfIsEmployeeTrial())throw Error('只有企業管理者可以設定組織');
  const unit=find('departments',data.department);let parent=data.parent;const seen=new Set([unit.id]);
  while(parent){if(seen.has(parent))throw Error('不可形成循環組織');seen.add(parent);parent=find('departments',parent).parent_department_id;}
  unit.parent_department_id=data.parent||null;if(Array.isArray(d.attendanceRules?.org_level_names)&&wfOrgMaxDepth(d.departments)>d.attendanceRules.org_level_names.length)throw Error('請先在組織層級設定增加所需層級');const local=wfTrialSetup.orgDepartments.find(x=>x.id===unit.id);if(local)local.parent_department_id=unit.parent_department_id;break;
 }
 case 'break_punch_rule':if(wfIsEmployeeTrial())throw Error('只有企業管理者可以設定休息打卡');d.attendanceRules={...d.attendanceRules,break_punch_enabled:data.enabled===true};break;
 case 'clock':{
  const trial=wfIsEmployeeTrial();
  if(trial&&data.member_id!==wfTrialActor(d)?.id)throw Error('只能為本人打卡');
  if(['BREAK_START','BREAK_END'].includes(data.kind)&&d.attendanceRules?.break_punch_enabled!==true)throw Error('企業尚未啟用休息打卡');
  if(trial&&wfTrialRecentPunch(d,data.member_id,data.kind,Date.parse(now)))
   throw Error('這個打卡動作剛剛已完成，請勿重複點擊；未新增試用打卡紀錄。');
  if(trial&&data.kind==='OUT'){
   const issue=wfTrialClockOutError(wfTrialLatestPunch(d,data.member_id),Date.parse(now));
   if(issue)throw Error(issue);
  }
  if(trial&&(data.kind==='BREAK_START'||data.kind==='BREAK_END')){
   const issue=wfTrialBreakError(data.kind,wfTrialLatestPunch(d,data.member_id));
   if(issue)throw Error(issue);
  }
  add('punches',{member_id:data.member_id,kind:data.kind,punched_at:now,source:'admin_demo'});break;
 }
 case 'trial_attendance_scan':{
  if(!wfCanTrialPunctualityScan()||data.from!==app.anomalyFrom||data.through!==app.anomalyThrough||d.tenant?.id!==app.tenantId)
   throw Error('只能在目前企業試用的異常清單掃描所選日期。');
  const plan=wfTrialPunctualityPlan(d,data.from,data.through,now);
  result={reviewed:plan.reviewed,skipped:plan.skipped,created:plan.rows.length};
  if(!plan.rows.length)return result;
  d.attendanceCases||=[];
  for(const row of plan.rows)add('attendanceCases',row);
  break;
 }
 case 'attendance_explain':{const x=find('attendanceCases',data.id),me=wfTrialActor(d);if(!wfIsEmployeeTrial()||x.member_id!==me?.id||x.status!=='open')throw Error('只能說明本人的待處理案件');const note=String(data.note||'').trim();if(note.length<3||note.length>500)throw Error('請填寫 3～500 字說明');x.employee_note=note;x.employee_noted_at=now;break;}
 case 'attendance_resolve':{
  if(wfIsEmployeeTrial()||!manager())throw Error('只有管理者可以結案');
  const x=find('attendanceCases',data.id),note=String(data.note||'').trim();
  if(wfTrialAttendanceResolutionVersion(d.tenant?.id,x,data.reviewed)==='changed')return {reviewChanged:x};
  if(note.length<3||note.length>500)throw Error('請填寫 3～500 字結案理由');
  x.status='resolved';x.resolution_note=note;x.resolved_at=now;break;
 }
 case 'request':{
  const applicant=find('members',data.member_id),trialEmployee=wfIsEmployeeTrial();
  if(trialEmployee&&applicant.id!==wfTrialActor(d)?.id)throw Error('只能送出本人申請');
  const reviewer=trialEmployee?wfTrialRequestReviewer(d,applicant,data.kind):
   d.members.find(m=>m.id===applicant.reports_to&&m.status==='active'&&['manager','owner','hr'].includes(m.role));
  if(trialEmployee&&!reviewer)throw Object.assign(
   Error('這筆'+kind(data.kind)+'尚未送出。直屬主管目前沒有此類申請的審核權限，請人資確認後再送。'),
   {code:'trial_request_reviewer_unavailable'});
  const origin=data.trial_anomaly_id?wfValidateTrialMissingCorrection(d,applicant,data,trialEmployee):null;
  if(trialEmployee&&data.kind==='leave')wfTrialCheckLeaveQuota(d,applicant,data);
  const {trial_correction_type:checkedType,trial_anomaly_origin:ignoredOrigin,...record}=data;
  if(trialEmployee&&record.kind==='correction'&&!wfTrialCorrectionTypes.has(checkedType))
   throw Error('無法確認補卡類型，未送出。');
  add('requests',{...record,...(origin?{trial_anomaly_origin:origin}:{}),
   ...(trialEmployee&&record.kind==='correction'?{trial_correction_type:checkedType}:{}),
   reviewer_member_id:reviewer?.id||null,status:'pending',created_at:now});
  if(reviewer)add('notifications',{recipient_member_id:reviewer.id,title:'新的待審申請',body:applicant.display_name+' 提出'+kind(data.kind)+'申請。',created_at:now,read_at:null});
  break;
 }
 case 'swap_create':{
   const source=find('shifts',data.source_shift_id),target=find('shifts',data.target_shift_id),applicant=find('members',source.member_id),recipient=find('members',target.member_id);
   if(source.member_id===target.member_id||source.status!=='published'||target.status!=='published'||Date.parse(source.starts_at)<=Date.now()||Date.parse(target.starts_at)<=Date.now()||applicant.status!=='active'||recipient.status!=='active'||(wfIsEmployeeTrial()&&source.member_id!==wfTrialActor(d)?.id))throw Error('請選擇本人及另一位員工未開始的已發布班次');
   if(wfTrialShiftIsReserved(d,source.id)||wfTrialShiftIsReserved(d,target.id))throw Error('該班次已有待處理的換班或代班申請');
   if(wfTrialSwapConflicts(d.shifts,source,target))throw Error('換班會與其他班表時間衝突，請重新選擇');
   add('requests',{kind:'swap',member_id:source.member_id,target_member_id:target.member_id,reviewer_member_id:applicant.reports_to||null,source_shift_id:source.id,target_shift_id:target.id,swap_source_offer:wfTrialSwapSlot(source),swap_target_offer:wfTrialSwapSlot(target),starts_at:source.starts_at,ends_at:source.ends_at,status:'pending',reason:data.reason||'換班申請',created_at:now});
   add('notifications',{recipient_member_id:recipient.id,title:'待確認換班申請',body:applicant.display_name+' 邀請你交換班次。',created_at:now,read_at:null});break;
  }
  case 'swap_accept':{
   const r=find('requests',data.id);if(r.kind!=='swap'||wfTrialHandoffView(d,r).status!=='pending'||r.target_accepted_at||(wfIsEmployeeTrial()&&r.target_member_id!==wfTrialActor(d)?.id))throw Error('只有被交換員工可確認待處理換班');
   if(data.accepted===true){if(!wfTrialSwapPair(d,r))throw Error('班次已變更或已開始，請原申請人重新提出');r.target_accepted_at=now;if(r.reviewer_member_id)add('notifications',{recipient_member_id:r.reviewer_member_id,title:'待審核換班申請',body:'被交換員工已同意。',created_at:now,read_at:null});}
   else{r.status='rejected';r.decision_note='被交換員工已拒絕';r.decided_at=now;}
   add('notifications',{recipient_member_id:r.member_id,title:'換班確認結果',body:data.accepted===true?'對方已同意，等待主管審核。':'對方已拒絕。',created_at:now,read_at:null});break;
  }
  case 'swap_review':{
   const r=find('requests',data.id),actor=wfTrialActor(d),recipient=find('members',r.target_member_id);
   if(r.kind!=='swap'||wfTrialHandoffView(d,r).status!=='pending'||(wfIsEmployeeTrial()&&!wfTrialCanReview(d,r,actor)))throw Error('沒有此換班申請的審核權限');
   if(data.approved===true){
    if(!r.target_accepted_at)throw Error('被交換員工尚未同意');
    if(wfIsEmployeeTrial()&&!wfTrialReviewScope(d,recipient,'swap',actor))throw Error('核准換班必須同時具有雙方員工的審核權限');
    const pair=wfTrialSwapPair(d,r);if(!pair)throw Error('班表已變更或已開始，請重新申請');
    const [a,b]=pair;
    if(wfTrialSwapConflicts(d.shifts,a,b))throw Error('換班後與其他班表時間衝突');
    [a.member_id,b.member_id]=[b.member_id,a.member_id];a.updated_at=b.updated_at=now;
    for(const shift of [a,b])if(shift.trial_template)wfTrialClearMismatchedShiftTemplate(shift);
   }
   r.status=data.approved===true?'approved':'rejected';r.decided_at=now;r.decided_by=wfIsEmployeeTrial()?actor.id:null;r.decision_note=data.approved===true?'雙方同意，班表已交換':'主管未核准換班';
   for(const id of [r.member_id,r.target_member_id])add('notifications',{recipient_member_id:id,title:'換班審核結果',body:r.decision_note,created_at:now,read_at:null});break;
  }
  case 'trial_cover_create':case 'trial_cover_respond':case 'trial_cover_review':
  wfTrialApplyCover(d,action,data,wfIsEmployeeTrial()?wfTrialActor(d):null,now,find,add);break;
 case 'decide':{
  const request=find('requests',data.id),actor=wfTrialActor(d);
  if(['swap','cover'].includes(request.kind)||request.status!=='pending'||!['approved','rejected'].includes(data.status)||wfIsEmployeeTrial()&&!wfTrialCanReview(d,request,actor))
   throw Error('沒有審核權限或申請已處理');
  if(wfIsEmployeeTrial()&&data.status==='approved'&&request.kind==='leave'){
   wfTrialRequireLeaveApprovalReview(d,request,actor,data.trialLeaveReview);
   wfTrialCheckLeaveQuota(d,find('members',request.member_id),request,true);
  }
  // Append the independently scoped review version, never backfill a raw punch or recompute payroll.
  if(wfIsEmployeeTrial()&&request.kind==='correction'&&data.status==='approved'){
   const version=wfTrialApprovedCorrectionVersion(d,request,actor,now);
   d.corrections||=[];add('corrections',version);
  }
  Object.assign(request,{status:data.status,decision_note:data.note,decided_at:now,decided_by:wfIsEmployeeTrial()?actor.id:null});
  add('notifications',{recipient_member_id:request.member_id,request_id:request.id,request_decision:request.status,title:'申請審核結果',
   body:kind(request.kind)+'申請'+(data.status==='approved'?'已核准':'已駁回')+(data.note?'：'+data.note:''),created_at:now,read_at:null});
  result={id:request.id,tenant_id:request.tenant_id,member_id:request.member_id,status:request.status,
   decided_by:request.decided_by,decided_at:request.decided_at};break;
 }
 case 'withdraw':{const request=find('requests',data.id);if(wfTrialHandoffView(d,request).status!=='pending'||(wfIsEmployeeTrial()||request.kind==='cover')&&(!wfIsEmployeeTrial()||request.member_id!==wfTrialActor(d)?.id))throw Error('只能撤回本人待審申請');request.status='withdrawn';break;}
 case 'notify_read':{const note=find('notifications',data.id);if(wfIsEmployeeTrial()&&note.recipient_member_id!==wfTrialActor(d)?.id)throw Error('只能讀取本人通知');note.read_at=now;break;}
 default:throw Error('此操作僅在正式員工入口提供，試用企業設定不會送出真實請求。');
 }
 wfTrialBalances(d);wfTrialPersist(d);return result;
}
async function query(table,params=''){return call('/rest/v1/'+table+'?'+params,'GET',null,app.token);}
// Recent history has a display limit. Pending requests must stay actionable at any age.
async function wfLoadWorkspaceRequests(tenantFilter,check,read=query){
 const [recent,first]=await Promise.all([
  read('wm_requests','select=*&'+tenantFilter+'&order=created_at.desc,id.desc&limit=300'),
  read('wm_requests','select=*&'+tenantFilter+'&status=eq.pending&order=id.asc&limit=250')
 ]);
 check();
 const pending=new Map();
 let page=first;
 while(page.length){
  for(const row of page)pending.set(row.id,row);
  if(page.length<250)break;
  const last=page.at(-1).id;
  page=await read('wm_requests','select=*&'+tenantFilter+'&status=eq.pending&order=id.asc&limit=250&id=gt.'+encodeURIComponent(last));
  check();
 }
 for(const row of recent)if(!pending.has(row.id))pending.set(row.id,row);
 return [...pending.values()].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id.localeCompare(a.id));
}
async function reload(silent=false){
 if(app.busy){app.reloadQueued=true;$('connectionLabel').textContent='資料更新中';return;}
 if(app.tab==='reports')wfPrepareAttendanceDetailReload();
 const scope=wfWorkspaceScope(),mode=app.mode,userId=app.user?.id;
 let data=null,tenants=app.tenants,tenant=app.tenantId;
 // Keep in-flight rows local, even when a later request requires the same tenant again.
 const obsolete=()=>app.reloadQueued||scope!==wfWorkspaceScope();
 const restart=()=>{app.busy=false;app.reloadQueued=false;return reload(true);};
 app.busy=true;$('connectionLabel').textContent='資料更新中';if(!silent)$('appContent').innerHTML='<div class="loading">資料更新中，請稍後...</div>';
 try{
  if(mode==='demo'){
   data=await demo();
   wfTrialApply(data);
  }
  else if(app.token){
   tenants=await query('wm_tenants','select=id,name,is_demo&order=name');
   if(obsolete())return restart();
   if(!tenants.some(t=>t.id===tenant))tenant=tenants[0]?.id||'';
   if(tenant){
    const p='tenant_id=eq.'+encodeURIComponent(tenant),scheduleRuleDay=today();
    const [branches,members,shifts,punches,requests,entitlements,availability,departments,templates,requirements,notifications,corrections,leavePolicies,attendanceRuleRows,requestDocs,scheduleRuleRows,memberBranches,leaveCancellations,availabilityPolicy,leaveAmendments]=await Promise.all([
     query('wm_branches','select=*&'+p+'&order=name'),query('wm_members','select=id,tenant_id,branch_id,user_id,display_name,employee_code,role,employment_type,status,created_at,department_id,reports_to,job_title,hired_on,left_on,skills,org_managed_unit_ids,org_review_enabled,org_secondary_unit_ids,org_review_kinds,org_schedule_write_enabled&'+p+'&order=employee_code'),
     query('wm_shifts','select=*&'+p+'&order=starts_at.desc&limit=600'),query('wm_punches','select=*&'+p+'&order=punched_at.desc&limit=600'),
     wfLoadWorkspaceRequests(p,()=>{if(obsolete())throw Error('登入或企業已變更');}),query('wm_leave_entitlements','select=*&'+p),
     query('wm_availability','select=*&'+p+'&order=starts_at.desc,id.desc&limit=200'),
     query('wm_departments','select=*&'+p),query('wm_shift_templates','select=*&'+p),query('wm_staffing_requirements','select=*&'+p),
     query('wm_notifications','select=*&'+p+'&order=created_at.desc&limit=200'),
     query('wm_attendance_adjustments','select=*&'+p+'&limit=300'),query('wm_leave_policies','select=*&'+p+'&order=effective_from.desc'),
     query('wm_attendance_rules','select=*&'+p+'&limit=1'),query('wm_request_documents','select=*&'+p+'&order=created_at.desc&limit=300'),
     // Filter by Taiwan's date before applying the result limit, just as the scheduling rule is enforced.
     query('wm_schedule_rules','select=*&'+p+'&effective_from=lte.'+scheduleRuleDay+'&order=effective_from.desc&limit=1'),
     query('wm_member_branches','select=*&'+p+'&order=active_from.desc'),
     call('/rest/v1/rpc/wm_list_leave_cancellations','POST',{p_tenant:tenant},app.token),
     call('/rest/v1/rpc/wm_get_availability_policy','POST',{p_tenant:tenant},app.token),
     call('/rest/v1/rpc/wm_list_leave_amendments','POST',{p_tenant:tenant},app.token) ]);
    if(obsolete())return restart();
    if(members.some(m=>m.user_id===userId&&['owner','hr'].includes(m.role))){
      const wages=await call('/rest/v1/rpc/wm_staff_wages','POST',{p_tenant:tenant},app.token);
      if(obsolete())return restart();
      const lookup=new Map((wages||[]).map(w=>[w.member_id,w.hourly_rate]));
      members.forEach(m=>{m.hourly_rate=lookup.has(m.id)?lookup.get(m.id):null;});
    }
    data={tenant:tenants.find(t=>t.id===tenant),branches,members,shifts,punches,requests,
      entitlements,availability,departments,templates,requirements,notifications,
      corrections,leavePolicies,attendanceRules:attendanceRuleRows[0]||null,requestDocs,scheduleRules:scheduleRuleRows.find(x=>x.tenant_id===tenant&&x.effective_from<=scheduleRuleDay)||null,memberBranches,leaveCancellations,availabilityPolicy,leaveAmendments,
      leaveBalances:{},requestStages:[],server_at:new Date().toISOString()};
    const actor=members.find(m=>m.tenant_id===tenant&&m.user_id===userId);
    if(!wfAdminMode){
     const check=()=>{if(obsolete())throw Error('登入或企業已變更');};
     try{data.todayRoster={day:scheduleRuleDay,rows:await wfLoadTodayShiftOverview(tenant,actor,scheduleRuleDay,check)};}catch{}
     if(obsolete())return restart();
    }
    if(actor?.role==='manager')data.orgReviewAccess=await call('/rest/v1/rpc/wm_org_review_access','POST',{p_tenant:tenant},app.token);
    if(['owner','hr'].includes(actor?.role)){[data.orgDelegations,data.orgPlans]=await Promise.all([call('/rest/v1/rpc/wm_org_list_delegations','POST',{p_tenant:tenant},app.token),call('/rest/v1/rpc/wm_org_list_plans','POST',{p_tenant:tenant},app.token)]);}
    if(obsolete())return restart();
    const selected=wfSelectMember(members,app.focusMember,mode,tenant,userId);
    if(selected){
      const balanceOn=today();
      const [balances,steps]=await Promise.all([
       call('/rest/v1/rpc/wm_leave_balances','POST',{p_tenant:tenant,p_member:selected,p_on:balanceOn},app.token),
       call('/rest/v1/rpc/wm_request_step_status','POST',{p_tenant:tenant},app.token)]);
      data.leaveBalanceOn=balanceOn;data.leaveBalances[selected]=balances;
      data.requestStages=steps;
    }
   }
  }
  if(obsolete())return restart();
  app.tenantId=tenant;app.tenants=tenants;app.data=data;
  $('connectionLabel').textContent=app.data?'資料已同步':'尚未登入';
  if(!silent)banner(app.data?'已取得最新資料':'請先登入或建立企業');
 }catch(e){
  if(obsolete())return restart();
  $('connectionLabel').textContent='暫時無法載入資料';
  if(!silent)banner(e.message,true);
  $('appContent').innerHTML='<div class="error">'+esc(wfUserError(e))+'<p><button class="btn" id="retryLoad" data-action="retryLoad">重新載入</button></p></div>';
  app.busy=false;return;
 }
 app.busy=false;
 render();
}
function wfCopyWeekMessage(result){
 if(result?.as_draft!==true||!Number.isSafeInteger(result.created)||result.created<0)
  throw Error('無法確認複製結果。請先檢查下週草稿，再決定是否重試。');
 return result.created?'已複製 '+result.created+' 筆班次為下週草稿。':'未新增下週草稿：沒有可複製的班次，或班次已有衝突。';
}
const wfUnconfirmedRequestForms=new WeakSet();
function wfOwnRequestReceipt(receipt,data,tenant){
 const row=Array.isArray(receipt)&&receipt.length===1?receipt[0]:receipt;
 if(!row||!wfPunchUuid(row.id)||row.status!=='pending')return false;
 if(data.kind==='overtime'&&row.overtime_timing!==data.overtime_timing)return false;
 return row.tenant_id===tenant&&row.member_id===data.member_id&&row.kind===data.kind&&
  (data.kind!=='leave'||row.leave_kind===data.leave_kind)&&
  Number.isFinite(Date.parse(data.starts_at))&&Date.parse(row.starts_at)===Date.parse(data.starts_at)&&
  Number.isFinite(Date.parse(data.ends_at))&&Date.parse(row.ends_at)===Date.parse(data.ends_at);
}
async function wfSendOwnRequest(form,data,tenant,scope,send){
 if(wfUnconfirmedRequestForms.has(form))throw Object.assign(
  Error('尚未確認這份申請是否已送出。請先到申請紀錄查詢，不要直接重送。'),{code:'request_unconfirmed'});
 let receipt;
 try{receipt=await send();}
 catch(e){
  if(wfWorkspaceScope()!==scope)return null;
  if(e?.httpStatus>=400&&e.httpStatus<500&&e.httpStatus!==408)throw e;
 }
 if(wfWorkspaceScope()!==scope)return null;
 let confirmed=receipt;
 if(data.kind==='overtime'){
  confirmed=null;
  const row=Array.isArray(receipt)&&receipt.length===1?receipt[0]:receipt;
  if(row&&wfPunchUuid(row.id)&&row.status==='pending'&&row.overtime_timing===data.overtime_timing){
   const params=new URLSearchParams({select:'id,tenant_id,member_id,kind,status,overtime_timing,starts_at,ends_at',
    id:'eq.'+row.id,tenant_id:'eq.'+tenant,member_id:'eq.'+data.member_id,limit:'2'});
   try{
    const rows=await query('wm_requests',params.toString());
    if(Array.isArray(rows)&&rows.length===1&&rows[0]?.id===row.id)confirmed=rows[0];
   }catch{}
   if(wfWorkspaceScope()!==scope)return null;
  }
 }
 if(!wfOwnRequestReceipt(confirmed,data,tenant)){
  wfUnconfirmedRequestForms.add(form);
  const notice=form.querySelector('#wfRequestReceiptNotice');
  if(notice){
   notice.hidden=false;
   notice.textContent='無法確認是否已送出。內容仍保留，請先到申請紀錄查看，避免重複送件。';
  }
  throw Object.assign(Error('無法確認申請已送出，請先查詢申請紀錄。'),{code:'request_unconfirmed'});
 }
 return receipt;
}
async function wfSaveBreakPunchRule(enabled,tenant,send){
 if(typeof enabled!=='boolean')throw Error('請選擇是否啟用休息打卡');
 const uncertain=()=>Object.assign(Error('無法確認休息打卡設定是否已儲存，請重新載入核對，不要直接重送。'),
  {code:'break_punch_rule_unconfirmed'});
 let receipt;
 try{receipt=await send({p_tenant:tenant,p_enabled:enabled});}
 catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 if(receipt?.enabled!==enabled)throw uncertain();
 return receipt;
}
async function action(name,data,form){
 if(app.busy)throw Error('上一個操作仍在處理中，請勿重複送出');
 app.busy=true;
 try{
  let result;
  if(app.mode==='demo'){result=await demo(name,data);}
  else{
   if(!app.token||!app.tenantId)throw Error('請先登入企業');
   const tenant_id=app.tenantId;
   if(name==='employee')result=await call('/rest/v1/wm_members','POST',{tenant_id,branch_id:data.branch_id,display_name:data.name,employee_code:data.code,role:data.role||'employee',employment_type:data.employment_type||'full_time'},app.token);
   else if(name==='branch')result=await call('/rest/v1/wm_branches','POST',{tenant_id,name:data.name},app.token);
   else if(name==='org_save_unit')result=await call('/rest/v1/rpc/wm_org_save_unit','POST',{p_tenant:tenant_id,p_unit:data.unit,p_name:data.name,p_branch:data.branch,p_parent:data.parent,p_cross_location:data.cross},app.token);
   else if(name==='org_delete_unit')result=await call('/rest/v1/rpc/wm_org_delete_unit','POST',{p_tenant:tenant_id,p_unit:data.unit},app.token);
   else if(name==='org_levels')result=await call('/rest/v1/rpc/wm_save_org_levels','POST',{p_tenant:tenant_id,p_levels:data.levels,p_target:data.target},app.token);
   else if(name==='org_schedule_scope')result=await call('/rest/v1/rpc/wm_set_org_schedule_scope','POST',{p_tenant:tenant_id,p_scope:data.scope},app.token);
   else if(name==='org_department_parent')result=await call('/rest/v1/rpc/wm_set_department_parent','POST',{p_tenant:tenant_id,p_department:data.department,p_parent:data.parent||null},app.token);
   else if(name==='break_punch_rule'){
    const scope=wfWorkspaceScope(),tab=app.tab,snapshot=app.data,actor=role(),token=app.token;
    const current=()=>wfWorkspaceScope()===scope&&app.tab===tab&&role()===actor;
    if(tab!=='settings'||!['owner','hr'].includes(actor))throw Error('只有企業負責人或人資可以設定休息打卡');
    try{result=await wfSaveBreakPunchRule(data.enabled,tenant_id,body=>
     call('/rest/v1/rpc/wm_set_break_punch_enabled','POST',body,token,false));}
    catch(error){
     if(current())throw error;
     app.busy=false;
     if(app.reloadQueued){app.reloadQueued=false;await reload(true);}
     return;
    }
    app.busy=false;
    if(!current()){
     if(app.reloadQueued){app.reloadQueued=false;await reload(true);}
     return result;
    }
    app.reloadQueued=false;
    try{await reload(true);}finally{
     if(current())banner(app.data!==snapshot?'休息打卡設定已儲存':'休息打卡設定已儲存，但無法重新載入，請更新頁面核對。');
    }
    return result;
   }
   else if(name==='shift')result=await call('/rest/v1/wm_shifts','POST',{tenant_id,member_id:data.member_id,branch_id:data.branch_id,starts_at:data.starts_at,ends_at:data.ends_at,status:data.status||'published',notes:data.notes||'',created_by:app.user.id},app.token);
   else if(name==='shift_status')return await wfRunSingleShiftStatus(data,tenant_id);
   else if(name==='request'){
    const scope=wfWorkspaceScope();
    result=await wfSendOwnRequest(form,data,tenant_id,scope,()=>data.kind==='overtime'
     ?call('/rest/v1/rpc/wm_submit_overtime_request','POST',
       {p_member:data.member_id,p_start:data.starts_at,p_end:data.ends_at,p_reason:data.reason||'',p_timing:data.overtime_timing},app.token)
     :call('/rest/v1/rpc/wm_submit_request','POST',
       {p_member:data.member_id,p_kind:data.kind,p_start:data.starts_at,p_end:data.ends_at,p_reason:data.reason||'',p_leave_kind:data.leave_kind||null,p_target_member:null},app.token));
    if(!result||wfWorkspaceScope()!==scope){app.busy=false;return;}
    if($('overlay')?.querySelector('form[data-form="request"]')===form)closeModal();
    if(app.tab==='requests')wfResetRequestHistory(true);
    app.busy=false;
    try{await reload(true);}catch{}finally{
     if(wfWorkspaceScope()===scope)banner('申請已送出，等待審核');
    }
    return result;
   }
   else if(name==='availability')result=await call('/rest/v1/wm_availability','POST',{tenant_id,member_id:data.member_id,starts_at:data.starts_at,ends_at:data.ends_at,available:data.available,note:data.note||''},app.token);
   else throw Error('尚未支援此操作');
  }
  closeModal();app.busy=false;await reload(true);
  const notice=banner(name==='request'?'申請已送出，等待審核':name==='clock'?'打卡已完成':'操作已完成');
  if(name==='request'&&data.kind==='leave'&&wfIsEmployeeTrial())wfTrialLeaveReceipt=notice;
  return result;
 }catch(e){app.busy=false;if(!wfTrialInlineRequestNotice(form,e))banner(e.message,true);throw e;}
}
function setTab(tab){if(!TABS[tab])return;if(tab==='punch'&&app.tab!==tab)wfLatestPunchState=null;if(tab!==app.tab&&(tab==='anomalies'||app.tab==='anomalies')){wfMissingCorrectionPending=null;wfAttendanceCaseSearch=null;wfAttendanceCaseForm=null;}if(tab!==app.tab&&(tab==='requests'||app.tab==='requests')){wfResetRequestHistory(wfHistoryEdited);wfLeaveBalanceView=null;}if(app.tab==='schedule'&&tab!==app.tab){app.scheduleMonthDay=null;wfPeriodCalendarState=null;wfCancelledHistory=null;wfPendingAvailability=null;wfPendingForm=null;wfAutoWork=null;app.autoSuggestions=null;}if(app.tab==='inbox'&&tab!==app.tab){wfUnreadInbox=null;wfInboxMark=null;}if(app.tab==='reports'&&tab!==app.tab){wfWeeklyRequest=null;wfWeeklyReport=null;wfTrialWeeklyAttempt=null;if(wfAdminMode){wfPrepareAttendanceDetailReload();app.attendanceDetail=null;}else{app.attendanceDetailDraft=null;wfInvalidateAttendanceDetail();}}if(tab!==app.tab&&(tab==='periods'||app.tab==='periods')){wfPeriodRequest=null;wfResetMonthPreview();}app.tab=tab;document.querySelectorAll('[data-tab]').forEach(el=>el.classList.toggle('active',el.dataset.tab===tab));document.querySelector('.sidebar').classList.remove('open');render();}
function heading(actions=''){const d=TABS[app.tab];$('pageTitle').textContent=d[0];$('pageName').textContent=d[0];$('pageDescription').textContent=d[1];$('pageActions').innerHTML=actions;}
function stat(label,value,note=''){return '<div class="stat"><div class="label">'+esc(label)+'</div><div class="value">'+esc(value)+'</div><div class="note">'+esc(note)+'</div></div>';}
function table(head,rows){return '<div class="table-wrap"><table class="data-table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.join(''):'<tr><td colspan="'+head.length+'" class="empty">目前沒有資料</td></tr>')+'</tbody></table></div>';}
function tr(cells){return '<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';}
function panel(title,content,actions=''){
 // Keep useful subsection labels; suppress headings that simply repeat the active page.
 const repeated=({schedule:['我的班表'],inbox:['站內通知'],anomalies:['我的出勤異常','出勤異常清單','企業異常判定設定'],line:['我的 LINE 帳號','我的 LINE 帳號綁定','LINE 通知中心'],approvals:['簽核工作清單']})[app.tab]?.includes(title);
 return '<div class="panel"><div class="section-title'+(repeated?' wf-repeated-section':'')+(!actions&&repeated?' wf-empty-section':'')+'"><h2'+(repeated?' class="wf-sr-only"':'')+'>'+title+'</h2>'+actions+'</div>'+content+'</div>';
}
function rowButtons(id,mode){if(!wfCanEditSchedule())return '';if(mode==='shift')return '<button class="btn small danger" data-action="cancelShift" data-id="'+id+'">取消班次</button>';if(mode==='draft')return '<button class="btn small" data-action="publishShift" data-id="'+id+'">發布</button> <button class="btn small danger" data-action="cancelShift" data-prior="draft" data-id="'+id+'">取消草稿</button>';return '';}
function memberFilter(selected='',name='member_id'){let arr=app.data?.members||[];if(wfIsEmployeeTrial())arr=arr.filter(m=>m.id===getSelected());if(app.mode==='real'&&!manager())arr=arr.filter(m=>m.user_id===app.user?.id);return '<select name="'+name+'" required>'+options(arr,m=>m.display_name,selected)+'</select>';}
function branchFilter(selected='',name='branch_id'){return '<select name="'+name+'" required>'+options(app.data?.branches||[],b=>b.name,selected)+'</select>';}
function wfSelectMember(members,focus,mode,tenant,userId){
 const available=mode==='real'?members.filter(m=>m.tenant_id===tenant):members;
 const own=userId?available.find(m=>m.user_id===userId):null;
 const manages=mode==='demo'||['owner','hr','manager'].includes(own?.role);
 if(mode==='real'&&!manages)return own?.id||'';
 if(available.some(m=>m.id===focus))return focus;
 return (available.find(m=>m.role==='employee')||available[0])?.id||'';
}
function getSelected(){
 if(wfIsEmployeeTrial())return wfTrialEmployee()?.id||'';
 app.focusMember=wfSelectMember(app.data?.members||[],app.focusMember,app.mode,app.tenantId,app.user?.id);
 return app.focusMember;
}
function requestShortcutButtons(){
 return '<div class="request-shortcuts"><button type="button" class="btn primary" data-action="newLeaveRequest">＋ 請假</button><button type="button" class="btn" data-action="newOvertimeRequest">＋ 加班</button><button type="button" class="btn" data-action="newCorrectionRequest">＋ 補卡</button></div>';
}
function overview(){
 const d=app.data,m=d.members||[],req=d.requests||[],p=d.punches||[];
 const day=today(),todayShifts=wfTodayOverviewRows(day);
 const todayPunch=p.filter(x=>taiDay(x.punched_at)===today());
 const pending=req.filter(x=>x.status==='pending');
 heading(requestShortcutButtons());
 const cards='<div class="cards">'+stat('員工總數',m.filter(x=>x.status==='active').length,'目前在職人數')+stat('今日排班',todayShifts?.length??'—','已發布的班次')+stat('今日打卡',todayPunch.length,'今日打卡次數')+stat('待審申請',pending.length,'請假、加班、補卡')+'</div>';
 const shiftRows=todayShifts?.map(s=>tr([personLabel(s.member_id),esc(branch(s.branch_id)?.name||''),wfMiniTodayShiftTime(s,day),status(s.status)]));
 const act=p.slice(0,6).map(x=>'<li><span><b>'+personLabel(x.member_id)+'</b>　'+esc(kind(x.kind))+'</span><small>'+taiStamp(x.punched_at)+'</small></li>').join('')||'<li class="muted">尚無打卡紀錄</li>';
 const reqRows=pending.slice(0,6).map(x=>tr([personLabel(x.member_id),esc(kind(x.kind)),taiDay(x.starts_at),status(x.status)]));
 $('appContent').innerHTML=cards+'<div class="panels">'+panel('今日排班',todayShifts?table(['員工','分店','時間','狀態'],shiftRows):wfTodayOverviewUnavailable(),'<button class="btn small" data-action="gotoSchedule">完整班表</button>')+panel('最近打卡','<ul class="activity">'+act+'</ul>')+'</div>'+panel('待審核申請',table(['員工','項目','開始日期','狀態'],reqRows),'<button class="btn small" data-action="gotoApprovals">進入審核</button>');
}
function schedule(){
 const control=$('appContent').ownerDocument?.activeElement;
 const action=control?.dataset?.action;
 const navigationFocus=control?.closest?.('#appContent')?
  control.id==='weekPicker'?'#weekPicker':
  ['prevWeek','nextWeek','todayWeek'].includes(action)?'[data-action="'+action+'"]':null
  :null;
 const date=app.date,view=app.scheduleView||'week',signedScope=wfPeriodCalendarContext();
 const current=signedScope?wfPeriodCalendarCurrent():null,calendarReady=!signedScope||current?.status==='ready';
 const visible=calendarRows(),focus=wfScheduleMonthFocus();
 const d=new Date(date+'T12:00:00Z'),mon=dayAdd(date,-((d.getUTCDay()+6)%7));
 const byDay=new Map();
 for(const shift of visible){
  const day=taiDay(shift.starts_at);
  if(!byDay.has(day))byDay.set(day,[]);
  byDay.get(day).push(shift);
 }
 let days;
 if(view==='day')days=[date];
 else if(view==='month'){
  const first=date.slice(0,7)+'-01',dow=(new Date(first+'T12:00:00Z').getUTCDay()+6)%7;
  days=Array.from({length:42},(_,i)=>dayAdd(first,i-dow));
 }else days=Array.from({length:7},(_,i)=>dayAdd(mon,i));
 heading(wfCanEditSchedule()?'<button class="btn primary" data-action="newShift"'+
  (focus?' aria-label="'+esc(focus)+' 新增班次"':'')+'>＋ 新增班次</button>':'');
 const cards=days.map((day,index)=>dateCard(day,view,byDay.get(day)||[],index,focus)).join('');
 const grid=view==='week'?'<div class="schedule-week">'+cards+'</div>':view==='month'?
  '<p class="muted wf-month-guide">選一天可查看該日起班的完整明細。列印與匯出仍包含整月可見班次。</p>'+
  '<div class="schedule-week wf-month-grid">'+Array.from('一二三四五六日',label=>'<span class="wf-month-weekday">'+label+'</span>').join('')+cards+'</div>':
  '<div style="overflow-x:auto"><div class="schedule-week" style="min-width:250px;grid-template-columns:1fr">'+cards+'</div></div>';
 const shown=focus?byDay.get(focus)||[]:visible;
 const rows=shown.map(x=>[personLabel(x.member_id)+(x.trial_template&&wfAdminMode&&app.mode==='demo'?wfTrialShiftTemplateLabel(x):'')+
  (x.trial_employee_instruction&&wfAdminMode&&app.mode==='demo'?wfTrialAdminShiftInstruction(x):''),esc(branch(x.branch_id)?.name||''),taiStamp(x.starts_at),
  taiStamp(x.ends_at),status(x.status),rowButtons(x.id,x.status==='draft'?'draft':'shift')]);
 const details=focus?focus+' 班表明細':(view==='day'?'當日':view==='month'?'本月':'本週')+'班表明細';
 const header=focus?'<button type="button" class="btn small" data-extra="allMonthSchedule">顯示整月</button>':'';
 const stepLabel=view==='day'?'一天':view==='month'?'個月':'一週';
 $('appContent').innerHTML='<div class="panel"><div class="toolbar"><div class="field"><label for="weekPicker">'+
  (view==='week'?'查看週次':'查看日期')+'</label><input id="weekPicker" class="filter" type="date" value="'+esc(date)+'"></div>'+
  '<button class="btn" data-action="prevWeek">上'+stepLabel+'</button>'+
  '<button class="btn" data-action="nextWeek">下'+stepLabel+'</button><button class="btn" data-action="todayWeek">今天</button></div>'+
  (calendarReady?grid:wfPeriodCalendarNotice(current))+'</div>'+
  (calendarReady?'<div id="wfScheduleDetails" tabindex="-1">'+panel(details,
   (view==='month'?'<p class="muted" role="status">'+(focus?'該日 ':'本月 ')+shown.length+' 筆班次</p>':'')+
   (view==='month'?wfScheduleMonthTable(rows):table(['員工','分店','開始','結束','狀態','操作'],rows.map(tr))),header)+'</div>':'');
 if(navigationFocus)$('appContent').querySelector(navigationFocus)?.focus({preventScroll:true});
 if(signedScope&&!current)void wfLoadPeriodCalendar();
}
// A selected month day filters display only; export, batching and drag/drop still use the full verified period.
function wfScheduleMonthFocus(){
 const state=app.scheduleMonthDay;
 if(!state)return '';
 if(app.scheduleView!=='month'||app.date!==state.anchor||state.scope!==wfWorkspaceScope()){
  app.scheduleMonthDay=null;return '';
 }
 return state.day;
}
function wfSelectScheduleMonthDay(day){
 if(app.tab!=='schedule'||app.scheduleView!=='month')return;
 if(day&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day.slice(0,7)!==app.date.slice(0,7)||
  !Number.isFinite(Date.parse(day))||dayAdd(day,0)!==day))return;
 const previous=wfScheduleMonthFocus();
 app.scheduleMonthDay=day&&day!==previous?{day,anchor:app.date,scope:wfWorkspaceScope()}:null;
 render();
 const restore=day||previous;
 const button=restore?document.querySelector('[data-extra="monthScheduleDay"][data-day="'+restore+'"]'):null;
 if(button){
  button.focus({preventScroll:true});
  if(!day)button.scrollIntoView?.({block:'center',behavior:'instant'});
 }
}
function wfScheduleMonthTable(rows){
 const labels=['員工','分店','開始','結束','狀態','操作'];
 if(!rows.length)return '<p class="muted">無班次</p>';
 return table(labels,rows.map(r=>'<tr>'+r.map((cell,i)=>
  '<td data-label="'+labels[i]+'">'+cell+'</td>').join('')+'</tr>'));
}
// The status is inferred only from the latest confirmed *raw* server event, not the device clock.
let wfLatestPunchState=null;
function wfOwnPunchContext(){
 if(app.mode!=='real'||!app.token||!app.user?.id||!app.data)return null;
 const member=app.data.members?.find(m=>m.tenant_id===app.tenantId&&m.user_id===app.user.id&&m.status==='active');
 if(!member)return null;
 return {scope:wfWorkspaceScope(),snapshot:app.data,tenant:app.tenantId,member:member.id,branch:member.branch_id};
}
function wfSamePunchContext(a,b){
 return !!a&&!!b&&a.scope===b.scope&&a.snapshot===b.snapshot&&a.member===b.member&&a.branch===b.branch;
}
function wfReadPunchStateHtml(state){
 if(state?.phase==='loading')return '<p class="muted">正在查詢最近一次打卡…</p>';
 if(state?.phase!=='ready')return '<p class="muted">目前無法確認打卡狀態；請連線並重新查詢。</p>'+
  (state?.phase==='unknown'&&navigator.onLine!==false?'<button type="button" class="btn small" data-action="retryLatestPunch">重新查詢打卡狀態</button>':'');
 const latest=state.event;
 if(!latest)return '<p>目前沒有你的打卡紀錄。</p>';
 const labels={IN:'上班未結束',OUT:'已打下班卡',BREAK_START:'休息尚未結束',BREAK_END:'休息結束，上班未結束'};
 return '<p><strong>'+esc(labels[latest.kind])+'</strong>（依最近一次打卡）</p>'+
  '<p>最近一次打卡時間：<time datetime="'+esc(latest.punched_at)+'">'+esc(taiStamp(latest.punched_at))+'</time></p>'+
  (latest.kind==='OUT'?'':'<p class="muted">跨日仍顯示最後一筆，不代表人在場；若前一班漏打，請送補卡。</p>');
}
function wfLatestPunchPanel(){
 if(wfIsEmployeeTrial()){const event=wfTrialLatestPunch(app.data,getSelected());return '<div class="inset"><strong>我的打卡狀態</strong>'+wfReadPunchStateHtml({phase:'ready',event})+'</div>';}
 if(app.mode==='demo')return '<div class="inset"><p class="muted">試用版不顯示正式員工的打卡狀態。</p></div>';
 const context=wfOwnPunchContext();
 const state=navigator.onLine!==false&&wfSamePunchContext(context,wfLatestPunchState?.context)?wfLatestPunchState:null;
 return '<div class="inset" id="wfLatestPunchStatus"><strong>我的打卡狀態</strong>'+
  '<div id="wfLatestPunchContent" role="status" aria-live="polite">'+
  wfReadPunchStateHtml(context&&!state&&navigator.onLine!==false?{phase:'loading'}:state)+'</div></div>';
}
function wfRetryLatestPunch(){
 const context=wfOwnPunchContext(),node=$('wfLatestPunchContent');
 if(!node||app.tab!=='punch'||navigator.onLine===false||wfLatestPunchState?.phase!=='unknown'||
    !wfSamePunchContext(context,wfLatestPunchState.context))return;
 wfLatestPunchState=null;
 node.innerHTML=wfReadPunchStateHtml({phase:'loading'});
 void wfRefreshLatestPunch();
}
async function wfRefreshLatestPunch(){
 const context=wfOwnPunchContext(),visible=$('wfLatestPunchContent');
 if(!context||!visible||app.tab!=='punch'||navigator.onLine===false||
    wfSamePunchContext(wfLatestPunchState?.context,context))return;
 const state={context,phase:'loading',event:null};
 wfLatestPunchState=state;
 let expiry;
 try{
  const params=new URLSearchParams({select:'id,tenant_id,member_id,kind,punched_at',
   tenant_id:'eq.'+context.tenant,member_id:'eq.'+context.member,order:'punched_at.desc,id.desc',limit:'1'});
  const rows=await Promise.race([query('wm_punches',params.toString()),new Promise((_,reject)=>{
   expiry=setTimeout(()=>reject(Error('打卡狀態查詢逾時')),12000);
  })]);
  if(!Array.isArray(rows)||rows.length>1)throw Error('無法確認打卡狀態');
  const event=rows[0]||null;
  if(event&&(!event.id||event.member_id!==context.member||event.tenant_id!==context.tenant||
     !['IN','OUT','BREAK_START','BREAK_END'].includes(event.kind)||!Number.isFinite(Date.parse(event.punched_at))))
   throw Error('無法確認打卡狀態');
  if(navigator.onLine!==false){state.phase='ready';state.event=event;}
  else state.phase='unknown';
 }catch{state.phase='unknown';}
 finally{clearTimeout(expiry);}
 if(wfLatestPunchState===state&&app.tab==='punch'&&wfSamePunchContext(context,wfOwnPunchContext())){
  const node=$('wfLatestPunchContent');
  if(node)node.innerHTML=wfReadPunchStateHtml(state);
 }
}
function wfBreakPunchEnabled(){return app.data?.attendanceRules?.break_punch_enabled===true;}
function wfVisiblePunchKinds(){return wfBreakPunchEnabled()?['IN','OUT','BREAK_START','BREAK_END']:['IN','OUT'];}
function punch(){
 const own=wfOwnPunchContext(),sel=app.mode==='demo'?getSelected():own?.member;
 const punches=(app.data.punches||[]).filter(x=>x.member_id===sel).sort((a,b)=>Date.parse(b.punched_at)-Date.parse(a.punched_at)).slice(0,40);
 heading();
 const history=table(['時間（台灣）','類型','來源'],punches.map(x=>tr([taiStamp(x.punched_at),esc(kind(x.kind)),esc(wfPunchSourceLabel(x.source))])));
 const disabled=app.mode==='real'&&(!own||navigator.onLine===false);
 const trial=wfIsEmployeeTrial(),trialBreak=trial&&wfBreakPunchEnabled(),latest=trial?wfTrialLatestPunch(app.data,sel):null;
 const outHelp=trial?wfTrialClockOutError(latest):'';
 const breakHelp=trialBreak?(wfTrialBreakError('BREAK_START',latest)||'如需休息，請先打休息開始卡。'):'';
 const buttons=wfVisiblePunchKinds().map(k=>{
  const isBreak=k==='BREAK_START'||k==='BREAK_END';
  const blocked=disabled||(k==='OUT'&&!!outHelp)||(trialBreak&&isBreak&&!!wfTrialBreakError(k,latest));
  return '<button type="button" data-action="clock" data-kind="'+k+'" class="btn '+(k==='IN'?'primary':'')+'" '+(blocked?'disabled':'')+
   (trialBreak&&isBreak?' aria-describedby="wfTrialBreakHelp"':k==='OUT'&&outHelp?' aria-describedby="wfTrialClockOutHelp"':'')+
   '>'+esc(kind(k))+'打卡</button>';
 }).join('');
 const identity=app.mode==='demo'&&!wfIsEmployeeTrial()?'<div class="field"><label for="punchMember">員工</label><select id="punchMember">'+options(app.data.members,x=>x.display_name,sel)+'</select></div>':
  '<p>打卡員工：'+(wfIsEmployeeTrial()?personLabel(sel):own?personLabel(own.member):'未確認在職身分')+'；所屬分店：'+esc(wfIsEmployeeTrial()?branch(person(sel)?.branch_id)?.name||'未設定':own?branch(own.branch)?.name||'未設定':'—')+'</p>'+
  (navigator.onLine===false?'<p class="notice warning">目前沒有網路，請連線後確認最近一次打卡。</p>':'');
 $('appContent').innerHTML='<div class="split">'+panel('快速打卡',identity+
  '<p class="muted">點選打卡即可；若公司要求定位，請允許瀏覽器取得位置。</p><div class="flex">'+buttons+
  '</div>'+(outHelp?'<p class="muted" id="wfTrialClockOutHelp">'+esc(outHelp)+'</p>'+
   '<button type="button" class="btn small" data-action="newCorrectionRequest">前往補卡</button>':'')+
  (breakHelp?'<p class="muted" id="wfTrialBreakHelp">'+esc(breakHelp)+'</p>':'')+
  '<div id="wfPunchRecovery" role="status">'+wfPunchRecoveryHtml(own)+'</div>'+wfLatestPunchPanel())+panel('最近打卡紀錄',history)+'</div>';
 void wfRefreshLatestPunch();
}
function wfVisibleTimelineRequest(id){
 if(app.mode!=='real'||!app.token||!app.user?.id||!['requests','approvals'].includes(app.tab)||
  !/^[a-f0-9-]{36}$/i.test(id||''))return null;
 const candidates=app.tab==='requests'?wfRequestHistoryPage()?.rows:app.data?.requests;
 const req=candidates?.find(r=>r.id===id&&r.tenant_id===app.tenantId&&['leave','overtime','correction'].includes(r.kind));
 if(!req)return null;
 const mine=app.data?.members?.some(m=>m.tenant_id===app.tenantId&&m.status==='active'&&m.user_id===app.user.id&&m.id===req.member_id);
 return mine||wfCanReview(req.member_id,req.kind)?req:null;
}
function wfRequestTimelineButton(r){
 return wfVisibleTimelineRequest(r.id)?'<button type="button" class="btn small" data-extra="requestTimeline" data-id="'+esc(r.id)+'">簽核歷程</button>':'—';
}
function wfRequestActionLabel(action){
 const match=/^approval_stage_([1-9][0-9]?)$/.exec(action);
 if(match)return '第 '+match[1]+' 關通過';
 const amend=/^leave_amendment_stage_([1-9][0-9]?)$/.exec(action);
 if(amend)return '改期申請第 '+amend[1]+' 關通過';
 const labels={
  submitted:'送出申請',approved:'申請最終核准',rejected:'申請遭駁回',withdrawn:'撤回申請',
  correction_approved:'補卡最終核准',correction_rejected:'補卡遭駁回',
  leave_cancel_requested:'送出取消申請',leave_cancel_approved:'同意取消請假',
  leave_cancel_rejected:'取消申請遭駁回',leave_amendment_requested:'送出改期申請',
  leave_amendment_approved:'同意請假改期',leave_amendment_rejected:'改期申請遭駁回'
 };
 return Object.hasOwn(labels,action)?labels[action]:'其他已記錄的處理';
}
function wfRequestTimelineOrder(a,b){
 const lowerThanMillisecond=t=>Number((/\.(\d+)(?:Z|[+-]\d\d(?::?\d\d)?)$/i.exec(t)?.[1]||'').padEnd(6,'0').slice(3,6));
 const time=Date.parse(a.at)-Date.parse(b.at)||lowerThanMillisecond(a.at)-lowerThanMillisecond(b.at);
 if(time)return time;
 // Stage audit and final decision can share the stored timestamp in a single transaction.
 const rank=k=>{
  if(k==='submitted'||k.endsWith('_requested'))return 0;
  const stage=/^(?:approval_stage|leave_amendment_stage)_(\d+)$/.exec(k);
  return stage?Number(stage[1]):100;
 };
 return rank(a.action)-rank(b.action)||a.id.localeCompare(b.id);
}
async function wfReadRequestTimeline(id,stillOpen=()=>true){
 const request=wfVisibleTimelineRequest(id);
 if(!request)throw Error('無法確認此申請的簽核歷程查閱權限');
 const scope=wfWorkspaceScope(),tenant=app.tenantId,snapshot=app.data,tab=app.tab;
 const check=()=>{
  if(!stillOpen()||scope!==wfWorkspaceScope()||snapshot!==app.data||app.tab!==tab||
     wfVisibleTimelineRequest(id)!==request)throw Error('申請或登入範圍已變更，請重新查詢');
 };
 const confirmRequest=async()=>{
  check();
  const selected=tab==='requests'?wfRequestHistoryPage():null;
  const params=selected?wfRequestHistoryParams(selected.criteria,selected.member):new URLSearchParams({tenant_id:'eq.'+tenant});
  params.set('select',selected?'id,tenant_id,member_id,kind,status,created_at':'id,tenant_id,member_id,kind,status');
  params.set('id','eq.'+id);params.set('limit','2');
  const rows=await query('wm_requests',params.toString());check();
  const r=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  if(!r||r.id!==id||r.tenant_id!==tenant||r.member_id!==request.member_id||r.kind!==request.kind||(selected&&r.created_at!==request.created_at)||
     !['pending','approved','rejected','withdrawn','cancelled'].includes(r.status))
   throw Error('無法由伺服器確認這筆申請或查閱權限');
  return r;
 };
 const before=await confirmRequest();
 const events=await wfReadTenantKeyset('wm_request_actions',{
  select:'id,tenant_id,request_id,action,at',request_id:'eq.'+id
 },tenant,check,'簽核歷程');
 const after=await confirmRequest();
 if(before.status!==after.status)throw Error('申請狀態剛完成更新，請重新查詢');
 if(events.some(r=>r.request_id!==id||typeof r.action!=='string'||!r.action||typeof r.at!=='string'||!Number.isFinite(Date.parse(r.at))))
  throw Error('簽核事件不完整，未顯示部分歷程');
 const rows=events.sort(wfRequestTimelineOrder)
  .map(r=>({when:r.at,event:wfRequestActionLabel(r.action)}));
 return {status:after.status,rows};
}
function wfRequestTimelineHint(current){
 return ({
  pending:'部分主管同意不代表已核准，仍須等待必要簽核。',
  approved:'這筆申請已完成所有必要簽核。',
  rejected:'這筆申請已遭駁回，不再等待其他主管簽核。',
  withdrawn:'申請人已撤回這筆申請，不會繼續簽核。',
  cancelled:'這筆申請已取消。'
 })[current]||'';
}
async function wfOpenRequestTimeline(id){
 const selected=wfVisibleTimelineRequest(id);
 if(!selected)throw Error('無法確認此申請的簽核歷程查閱權限');
 openModal('申請簽核歷程','<div id="wfRequestTimelineBody" role="status"></div>');
 const scope=wfWorkspaceScope(),body=$('wfRequestTimelineBody');
 const live=()=>body?.isConnected&&$('wfRequestTimelineBody')===body&&
  scope===wfWorkspaceScope()&&wfVisibleTimelineRequest(id)===selected;
 const load=async()=>{
  if(!live())return;
  body.textContent='正在查詢審核紀錄…';
  try{
   const result=await wfReadRequestTimeline(id,live);
   if(!live())return;
   body.innerHTML='<p>目前申請狀態：'+status(result.status)+'</p>'+
    '<p class="muted">'+esc(wfRequestTimelineHint(result.status))+'</p>'+
    (result.rows.length?table(['時間（台灣）','簽核動作'],result.rows.map(r=>tr([esc(taiStamp(r.when)),esc(r.event)]))):
     '<p>查不到可核對的簽核紀錄，不代表沒有進行過審核。</p>');
  }catch(error){
   if(!live())return;
   body.innerHTML='<p>'+esc(wfUserError(error))+'</p><button type="button" class="btn small" data-wf-retry-timeline>重新查詢簽核歷程</button>';
   body.querySelector('[data-wf-retry-timeline]').addEventListener('click',()=>void load(),{once:true});
  }
 };
 await load();
}
const wfHistoryKinds=[['all','全部'],['leave','請假'],['overtime','加班'],['correction','補卡'],['swap','換班']];
const wfConcreteHistoryKinds=wfHistoryKinds.slice(1).map(([key])=>key);
const wfHistoryPageSize=25;
let wfHistoryFilters=null,wfHistoryState=null,wfHistoryAuto=null,wfHistoryEdited=false;
function wfResetRequestHistory(resetFilters=false){
 wfHistoryState=null;wfHistoryAuto=null;wfHistoryEdited=false;
 if(resetFilters)wfHistoryFilters=null;
}
function wfQueueRequestHistory(){
 if(app.tab!=='requests'||app.mode!=='real'||!app.token||!app.user?.id||!app.data||app.busy||
   wfHistoryEdited||wfCurrentRequestHistory())return;
 const key=wfRequestHistoryKey(),data=app.data;
 if(wfHistoryAuto?.key===key&&wfHistoryAuto.data===data)return;
 const pending={key,data};wfHistoryAuto=pending;
 return Promise.resolve().then(()=>{
  if(wfHistoryAuto!==pending)return;
  wfHistoryAuto=null;
  if(app.tab==='requests'&&!app.busy&&app.data===data&&key===wfRequestHistoryKey()&&!wfHistoryEdited&&!wfCurrentRequestHistory())
   return wfLoadRequestHistory();
 }).catch(err=>{if(app.tab==='requests'&&key===wfRequestHistoryKey())banner(err.message,true);});
}
function wfHistoryCriteria(){
 return wfHistoryFilters||{from:dayAdd(today(),-30),to:today(),type:'all'};
}
function wfRequestHistoryKey(){
 const {from,to,type}=wfHistoryCriteria();
 return [wfWorkspaceScope(),role(),from,to,type].join('|');
}
function wfCurrentRequestHistory(){
 if(app.tab!=='requests'||wfHistoryState?.key!==wfRequestHistoryKey()||wfHistoryState.data!==app.data)wfHistoryState=null;
 return wfHistoryState;
}
function wfRequestHistoryPage(){
 const page=wfCurrentRequestHistory();
 return page?.status==='ready'?page:null;
}
function wfRequestHistoryParams(criteria,member){
 const params=new URLSearchParams({tenant_id:'eq.'+app.tenantId});
 params.append('created_at','gte.'+new Date(criteria.from+'T00:00:00+08:00').toISOString());
 params.append('created_at','lt.'+new Date(dayAdd(criteria.to,1)+'T00:00:00+08:00').toISOString());
 if(criteria.type!=='all')params.set('kind','eq.'+criteria.type);
 if(member)params.set('member_id','eq.'+member);
 return params;
}
function wfRequestHistoryOrder(a,b){
 const tail=t=>Number((/\.(\d+)(?:Z|[+-]\d\d(?::?\d\d)?)$/i.exec(t)?.[1]||'').padEnd(6,'0').slice(3,6));
 return Date.parse(b.created_at)-Date.parse(a.created_at)||tail(b.created_at)-tail(a.created_at)||b.id.localeCompare(a.id);
}
async function wfLoadRequestHistory(direction='first'){
 if(app.tab!=='requests'||app.mode!=='real'||!app.token||!app.user?.id)throw Error('請先確認企業登入');
 const criteria={...wfHistoryCriteria()},valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&dayAdd(d,0)===d;
 if(!valid(criteria.from)||!valid(criteria.to)||criteria.to<criteria.from||criteria.to>dayAdd(criteria.from,30)||
   !wfHistoryKinds.some(x=>x[0]===criteria.type))throw Error('請選擇連續 31 日內的有效期間');
 const old=wfCurrentRequestHistory();
 if(old?.status==='loading')return;
 const recovering=direction==='retry'||direction==='return';
 if(recovering&&old?.status!=='error'||!recovering&&direction!=='first'&&old?.status!=='ready')return;
 if(direction==='return'&&!old.recoveryCursors)return;
 if(direction==='next'&&!old.more||direction==='prior'&&!old.cursors.length)return;
 const edge=direction==='next'?old.rows.at(-1):null;
 const cursors=direction==='retry'?[...old.cursors]:direction==='return'?[...old.recoveryCursors]:
  direction==='next'?[...old.cursors,{created_at:edge.created_at,id:edge.id}]:
  direction==='prior'?old.cursors.slice(0,-1):[];
 // Keep only cursor positions from the confirmed page, not stale rows or actions.
 const recoveryCursors=direction==='next'||direction==='prior'?[...old.cursors]:
  direction==='retry'?old.recoveryCursors:null;
 const tenant=app.tenantId,user=app.user.id,expectedRole=role(),data=app.data;
 const state={key:wfRequestHistoryKey(),criteria,cursors,recoveryCursors,data,status:'loading'};wfHistoryEdited=false;wfHistoryAuto=null;wfHistoryState=state;
 const current=()=>wfCurrentRequestHistory()===state;
 const check=()=>{if(!current())throw Error('日期、類型或企業已變更');};
 render();
 try{
  const verify=()=>wfVerifyScopedScheduleRole(tenant,user,expectedRole,check,'申請紀錄');
  const own=await verify();check();
  const member=expectedRole==='employee'?own.id:'';
  const list=wfRequestHistoryParams(criteria,member),cursor=cursors.at(-1);
  list.set('select','id,tenant_id,member_id,kind,status,leave_kind,overtime_timing,correction_type,starts_at,ends_at,created_at');
  list.set('order','created_at.desc,id.desc');list.set('limit',String(wfHistoryPageSize+1));
  if(cursor)list.set('or','(created_at.lt.'+cursor.created_at+',and(created_at.eq.'+cursor.created_at+',id.lt.'+cursor.id+'))');
  const count=async([type])=>{
   const q=wfRequestHistoryParams({...criteria,type},member);
   q.set('select','id');q.set('limit','1');
   const n=await call('/rest/v1/wm_requests?'+q.toString(),'HEAD',null,app.token);check();
   if(!Number.isSafeInteger(n)||n<0)throw Error('無法核對期間內的申請筆數');
   return [type,n];
  };
  const [rows,countEntries]=await Promise.all([query('wm_requests',list.toString()),Promise.all(wfHistoryKinds.map(count))]);
  check();
  const bound=list.getAll('created_at').map(v=>Date.parse(v.slice(v.indexOf('.')+1)));
  const requestIds=new Set(cursor?[cursor.id.toLowerCase()]:[]);
  if(!Array.isArray(rows)||rows.length>wfHistoryPageSize+1||rows.some((r,i)=>{
   if(!r||typeof r.id!=='string')return true;
   const id=r.id.toLowerCase();if(requestIds.has(id))return true;requestIds.add(id);
   const at=Date.parse(r.created_at),prior=i?rows[i-1]:cursor;
   const start=Date.parse(r.starts_at),end=Date.parse(r.ends_at);
   return r.tenant_id!==tenant||!/^[-a-f0-9]{36}$/i.test(r.id||'')||!/^[-a-f0-9]{36}$/i.test(r.member_id||'')||
    (member&&r.member_id!==member)||!wfConcreteHistoryKinds.includes(r.kind)||(criteria.type!=='all'&&r.kind!==criteria.type)||
    !['pending','approved','rejected','withdrawn','cancelled'].includes(r.status)||
    !Number.isFinite(at)||at<bound[0]||at>=bound[1]||!Number.isFinite(start)||
    !Number.isFinite(end)||end<start||(prior&&wfRequestHistoryOrder(prior,r)>=0);
  }))throw Error('申請回應超出範圍');
  const counts=Object.fromEntries(countEntries),more=rows.length>wfHistoryPageSize,shown=Math.min(rows.length,wfHistoryPageSize);
  const shownThrough=cursors.length*wfHistoryPageSize+shown;
  if((more?counts[criteria.type]<=shownThrough:counts[criteria.type]!==shownThrough)||
     wfConcreteHistoryKinds.reduce((sum,key)=>sum+counts[key],0)>counts.all)
   throw Error('申請可能剛有異動，請重查');
  if((await verify()).id!==own.id)throw Error('企業成員已變更');
  check();Object.assign(state,{status:'ready',rows:rows.slice(0,wfHistoryPageSize),counts,member,more});
 }catch{
  if(current())state.status='error';
 }finally{if(current())render();}
}
function wfChangeHistoryCriteria(patch){
 wfHistoryFilters={...wfHistoryCriteria(),...patch};wfHistoryEdited=true;wfHistoryAuto=null;wfHistoryState=null;
}
async function wfOpenHistoryReason(id){
 const currentPage=wfRequestHistoryPage(),r=currentPage?.rows.find(row=>row.id===id);
 if(!r)throw Error('請在已查詢的申請中選擇紀錄');
 openModal('申請說明','<p id="wfHistoryReason" role="status" tabindex="-1"></p>'+
  '<button type="button" class="btn" id="wfHistoryReasonRetry" hidden>重新載入說明</button>');
 const body=$('wfHistoryReason'),retry=$('wfHistoryReasonRetry');
 const live=()=>body?.isConnected&&$('wfHistoryReason')===body&&wfRequestHistoryPage()===currentPage;
 let busy=false;
 async function load(){
  if(!live()||busy)return;
  busy=true;retry.setAttribute('aria-disabled','true');
  body.textContent='正在載入申請說明…';
  try{
   const filters=wfRequestHistoryParams(currentPage.criteria,currentPage.member);
   filters.set('id','eq.'+id);filters.set('select','id,tenant_id,member_id,kind,created_at,reason');filters.set('limit','2');
   const data=await query('wm_requests',filters.toString());
   if(!live())return;
   const row=Array.isArray(data)&&data.length===1?data[0]:null;
   if(!row||row.id!==id||row.tenant_id!==r.tenant_id||row.member_id!==r.member_id||row.kind!==r.kind||row.created_at!==r.created_at)
    throw Error('查不到已授權的這筆申請');
   body.textContent=row.reason||'此筆申請沒有說明。';
   if(!retry.hidden&&document.activeElement===retry)body.focus();
   retry.hidden=true;
  }catch{
   if(live()){
    body.textContent='無法讀取申請說明。';
    retry.hidden=false;
   }
  }finally{busy=false;retry.removeAttribute('aria-disabled');}
 }
 retry.addEventListener('click',load);
 await load();
}
// The existing recent-panel action stays unchanged. Only fill the gap for older
// own pending requests that are present in a freshly scoped history page.
const wfHistoricWithdrawals=new Map();
const wfUnconfirmedWithdrawals=new Set();
async function wfWithdrawRequestReceipt(id,scope,send){
 const key=scope+'|'+id;
 const uncertain=()=>Error('無法確認撤回是否完成，請重新查詢該筆申請，不要直接重送。');
 if(wfUnconfirmedWithdrawals.has(key))throw uncertain();
 let result;
 try{result=await send();}
 catch(error){
  if(Number.isInteger(error?.httpStatus)&&error.httpStatus>=400&&error.httpStatus<500&&error.httpStatus!==408)throw error;
  wfUnconfirmedWithdrawals.add(key);throw uncertain();
 }
 if(result?.id!==id||result.status!=='withdrawn'){
  wfUnconfirmedWithdrawals.add(key);throw uncertain();
 }
 return result;
}

function wfHistoricWithdrawal(id){
 const page=wfRequestHistoryPage(),r=page?.rows.find(x=>x.id===id);
 if(app.mode!=='real'||!app.token||!app.user?.id||!r||r.tenant_id!==app.tenantId||
   !/^[a-f0-9-]{36}$/i.test(id)||!['leave','overtime'].includes(r.kind)||r.status!=='pending')return null;
 const owner=(app.data?.members||[]).find(m=>m.id===r.member_id&&m.tenant_id===app.tenantId&&
  m.user_id===app.user.id&&m.status==='active');
 if(!owner||(app.data?.requests||[]).some(x=>x.id===id&&x.member_id===owner.id&&x.status==='pending'))return null;
 return {page,row:r,owner};
}
function wfHistoricWithdrawalButton(row){
 if(!wfHistoricWithdrawal(row.id))return '';
 return ' <button type="button" class="btn small danger" data-extra="withdrawHistoricRequest" data-id="'+
  esc(row.id)+'" aria-label="撤回這筆待審申請">撤回</button>';
}
async function wfWithdrawHistoricRequest(id){
 const selected=wfHistoricWithdrawal(id);
 if(!selected)throw Error('只能撤回目前可查詢的本人待審請假或加班');
 const scope=wfWorkspaceScope(),tenant=app.tenantId,user=app.user.id,expectedRole=role();
 const key=scope+'|'+id;
 if(wfHistoricWithdrawals.has(key))return;
 const flight={};wfHistoricWithdrawals.set(key,flight);
 const check=()=>{
  const current=wfHistoricWithdrawal(id);
  if(scope!==wfWorkspaceScope()||current?.row!==selected.row||current?.page!==selected.page||
    current?.owner!==selected.owner||wfHistoricWithdrawals.get(key)!==flight)
   throw Error('查詢條件或登入範圍已變更，未送出撤回');
 };
 const verify=async()=>{
  check();
  const active=await wfVerifyScopedScheduleRole(tenant,user,expectedRole,check,'本人申請');
  if(active.id!==selected.owner.id)throw Error('員工身分已變更，未送出撤回');
  const q=wfRequestHistoryParams(selected.page.criteria,active.id);
  q.set('id','eq.'+id);q.set('kind','eq.'+selected.row.kind);q.set('status','eq.pending');q.set('limit','2');
  q.set('select','id,tenant_id,member_id,kind,status,created_at,starts_at,ends_at');
  const rows=await query('wm_requests',q.toString());check();
  const r=Array.isArray(rows)&&rows.length===1?rows[0]:null,v=selected.row;
  if(!r||r.tenant_id!==tenant||r.member_id!==active.id||r.id!==id||r.kind!==v.kind||r.status!=='pending'||
    r.created_at!==v.created_at||r.starts_at!==v.starts_at||r.ends_at!==v.ends_at)
   throw Error('這筆申請已變更或不再待審，未送出撤回');
 };
 try{
  await verify();check();
  if(!confirm('撤回後不得恢復，確定嗎？'))return;
  check();await verify();check();
  // Use the original locked, ownership-checked RPC, history and reload path.
  await action('withdraw',{id});
 }finally{if(wfHistoricWithdrawals.get(key)===flight)wfHistoricWithdrawals.delete(key);}
}
function wfHistoryKindButtons(type,counts,trial=false){
 return '<div class="request-filters" role="group" aria-label="篩選申請項目">'+(trial?wfTrialHistoryKinds():wfHistoryKinds).map(([k,label])=>
  '<button type="button" data-action="filterRequests" data-kind="'+k+'" aria-pressed="'+(type===k)+'" class="request-filter '+(type===k?'active':'')+'">'+
  label+(counts&&Object.hasOwn(counts,k)?' <span>'+counts[k]+'</span>':'')+'</button>').join('')+'</div>';
}
function wfTrialOwnRequests(rows,tenant,member){
 if(!tenant||!member)return [];
 return (rows||[]).filter(row=>row.tenant_id===tenant&&row.member_id===member).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
}
function wfTrialHistoryKinds(){return [...wfHistoryKinds,['cover','代班']];}
function wfTrialRequestHistory(own,type){
 const kinds=wfTrialHistoryKinds(),selected=kinds.some(([key])=>key===type)?type:'all';
 const counts=Object.fromEntries(kinds.map(([key])=>[key,0]));
 counts.all=own.length;
 for(const row of own)if(row.kind!=='all'&&Object.hasOwn(counts,row.kind))counts[row.kind]++;
 return {counts,selected,rows:selected==='all'?own:own.filter(row=>row.kind===selected)};
}
function wfHistoryFiltersMarkup(info){
 const {from,to,type}=wfHistoryCriteria(),busy=info?.status==='loading';
 return '<div class="toolbar"><div class="field"><label for="wfHistoryFrom">送出起日（台灣）</label><input type="date" id="wfHistoryFrom" value="'+esc(from)+'"></div>'+
  '<div class="field"><label for="wfHistoryTo">送出迄日（台灣）</label><input type="date" id="wfHistoryTo" value="'+esc(to)+'"></div>'+
  '<button type="button" class="btn" data-extra="queryRequestHistory" '+(busy?'disabled':'')+'>'+ (busy?'查詢中…':'查詢申請')+'</button></div>'+
  wfHistoryKindButtons(type,info?.status==='ready'?info.counts:null);
}
function wfHistoryFooter(info){
 if(info?.status==='error')return '<div class="toolbar"><p class="muted" role="status">無法確認第 '+(info.cursors.length+1)+
  ' 頁的完整或授權資料。</p><button type="button" class="btn" data-extra="retryRequestHistory">重試本頁</button>'+
  (info.recoveryCursors?'<button type="button" class="btn" data-extra="returnRequestHistory">重查原頁</button>':'')+'</div>';
 if(info?.status!=='ready')return '<p class="muted" role="status">'+
  (info?.status==='loading'?'正在讀取所選申請…':'選擇起迄日及種類，查詢最多連續 31 日。')+'</p>';
 const page=info.cursors.length+1;
 return '<div class="toolbar"><span>第 '+page+' 頁 · 本頁 '+info.rows.length+' 筆，共 '+info.counts[info.criteria.type]+' 筆</span>'+
  (page>1?'<button type="button" class="btn" data-extra="priorRequestHistory">上一頁</button>':'')+
  (info.more?'<button type="button" class="btn" data-extra="nextRequestHistory">下一頁</button>':'')+'</div>';
}
function wfRequestTypeLabel(row){
 const suffix=row.kind==='leave'?wfLeaveRecordLabel(row):
  row.kind==='overtime'?(row.overtime_timing==='advance'?'事前申請':row.overtime_timing==='retroactive'?'事後補提':'未分類'):
  row.kind==='correction'?row.correction_type||(String(row.reason||'').match(/^【([^】]+)】/)||[])[1]||'未分類':'';
 return kind(row.kind)+(suffix?' · '+suffix:'');
}
function wfRequestPeriodCell(row){
 return ['starts_at','ends_at'].map((key,index)=>{
  const stamp=row[key],label=index?'結束':'開始';
  return '<div>'+label+'：'+(Number.isFinite(Date.parse(stamp))?
   '<time datetime="'+esc(stamp)+'">'+esc(taiStamp(stamp))+'</time>':'—')+'</div>';
 }).join('');
}
function requests(){
 const demoMode=app.mode==='demo',info=demoMode?null:wfCurrentRequestHistory();
 const sel=getSelected(),allReq=demoMode?(app.data.requests||[]).slice(0,50):(info?.rows||[]);
 const filter=app.requestFilter||'all',req=demoMode&&filter!=='all'?allReq.filter(x=>x.kind===filter):allReq;
 const counts={all:allReq.length,leave:0,overtime:0,correction:0};
 for(const item of allReq){if(Object.prototype.hasOwnProperty.call(counts,item.kind))counts[item.kind]++;}
 const filterBar=demoMode?'<div class="request-filters" role="group" aria-label="篩選申請項目">'+
  [['all','全部'],['leave','請假'],['overtime','加班'],['correction','補卡']].map(([k,label])=>
  '<button type="button" class="request-filter '+(filter===k?'active':'')+'" aria-pressed="'+(filter===k)+'" data-action="filterRequests" data-kind="'+k+'">'+label+' <span>'+counts[k]+'</span></button>').join('')+'</div>':wfHistoryFiltersMarkup(info);
 heading(requestShortcutButtons());
 const rows=req.map(x=>tr([personLabel(x.member_id),esc(wfRequestTypeLabel(x)),
 taiStamp(x.starts_at),taiStamp(x.ends_at),status(x.status),demoMode?esc(x.reason||'—'):
 '<button type="button" class="btn small" data-extra="requestHistoryReason" data-id="'+esc(x.id)+'">查看說明</button>',wfRequestTimelineButton(x)+wfHistoricWithdrawalButton(x)]));
 const verifiedBalances=(app.data.leaveBalances||{})[sel]||[];
 const balances=verifiedBalances.length?verifiedBalances.map(b=>
   '<div class="bar-row"><span>'+esc(b.label)+' · '+esc(b.year)+'</span>'+
   '<strong>可用 '+Number(b.remaining_hours).toFixed(1)+' 小時</strong></div>'+
   '<p class="muted">'+esc(b.yearly_basis==='anniversary'?'週年制':'曆年制')+
   '；核定 '+Number(b.granted_hours).toFixed(1)+
   '、結轉 '+Number(b.carryover_hours).toFixed(1)+
   '、已核准 '+Number(b.approved_hours).toFixed(1)+
   '、待審占用 '+Number(b.pending_hours).toFixed(1)+' 小時</p>').join(''):
   '<p class="muted">尚未為這位員工設定生效中的假別政策。</p>';;
 const requestTable=demoMode||info?.status==='ready'?table(['員工','項目','開始','結束','結果','說明',demoMode?'歷程':'歷程／操作'],rows):'';
 $('appContent').innerHTML=panel('申請紀錄',filterBar+requestTable+(demoMode?'':wfHistoryFooter(info)))+'<div class="split">'+panel('假期額度',demoMode?'<div class="field"><label>查詢員工</label><select id="balanceMember">'+options(app.data.members,x=>x.display_name,sel)+'</select></div>'+balances:wfLeaveBalancePanel(sel))+panel('申請注意事項','<div class="notice">核准後會記錄審核時間與結果。原始出勤紀錄不會因申請或補卡被覆寫。</div><p class="muted">'+(demoMode?'目前的額度是示範資料，不代表法定特休、病假給付的自動法令計算。':'假期額度依企業假別政策與目前紀錄計算，不是法定給付或薪資工時認定。')+'</p>')+'</div>';
 if(!demoMode)void wfQueueRequestHistory();
}
function approvals(){
 heading();
 const req=(app.data.requests||[]);const pending=req.filter(x=>x.status==='pending');
 const rows=req.map(x=>tr([personLabel(x.member_id),esc(kind(x.kind)),esc(wfLeaveRecordLabel(x)),taiStamp(x.starts_at),taiStamp(x.ends_at),status(x.status),
 x.status==='pending'&&manager()?'<div class="flex"><button class="btn small primary" data-action="approve" data-id="'+x.id+'">核准</button><button class="btn small danger" data-action="reject" data-id="'+x.id+'">駁回</button></div>':'<span class="muted">'+esc(x.decision_note||'已處理')+'</span>',wfRequestTimelineButton(x)]));
 $('appContent').innerHTML='<div class="cards">'+stat('待審件數',pending.length,'待處理的全部申請')+stat('已核准',req.filter(x=>x.status==='approved').length,'累計件數')+stat('已駁回',req.filter(x=>x.status==='rejected').length,'累計件數')+stat('申請總量',req.length,'全部申請')+'</div>'+panel('簽核工作清單',table(['員工','申請','假別','開始','結束','狀態','操作','歷程'],rows))+
 (!manager()?'<div class="notice warning">只有主管或人資可以執行審核。</div>':'');
}
function employees(){
 heading(manager()?'<button class="btn primary" data-action="newEmployee">＋ 新增員工</button>':'');
 const rows=(app.data.members||[]).map(x=>tr(['<span class="person"><span class="avatar">'+esc(x.display_name[0]||'?')+'</span>'+esc(x.display_name)+'</span>',esc(x.employee_code),esc(branch(x.branch_id)?.name||'—'),esc(({owner:'擁有者',manager:'店長',hr:'人資',employee:'員工'})[x.role]||'角色不明'),esc(wfEmploymentLabel(x.employment_type)),status(x.status)]));
 $('appContent').innerHTML=panel('企業員工　'+app.data.members.length+' 人',table(['姓名','員工編號','分店','角色','聘僱型態','狀態'],rows))+
 panel('分店據點',table(['分店','定位打卡','範圍'],app.data.branches.map(x=>tr([esc(x.name),x.gps_required?'需要 GPS':'未強制 GPS',esc(x.radius_m)+' 公尺']))),manager()?'<button class="btn small" data-action="newBranch">＋ 新增分店</button>':'')+
 '';
}
let wfWeeklyReport=null,wfWeeklyRequest=null,wfWeeklyDownload=null;
let wfTrialWeeklyAttempt=null;
function wfValidWeeklyDate(day){return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&dayAdd(day,0)===day;}
function wfWeeklyKey(){
 return [wfWorkspaceScope(),app.weeklyReportDate,role()].join('|');
}
function wfCurrentWeeklyReport(){
 return app.tab==='reports'&&wfWeeklyReport?.data===app.data&&wfWeeklyReport.key===wfWeeklyKey()?wfWeeklyReport:null;
}
async function wfVerifyWeeklyMember({tenant,user,expectedRole,check}){
  check();
  if(!user||!tenant||!app.token)throw Error('無法驗證查詢身分');
  const m=await query('wm_members',new URLSearchParams({select:'id,tenant_id,user_id,role,status',tenant_id:'eq.'+tenant,
   user_id:'eq.'+user,status:'eq.active',limit:'2'}).toString());
  check();
  if(!Array.isArray(m)||m.length!==1||m[0].tenant_id!==tenant||m[0].user_id!==user||m[0].role!==expectedRole||
    m[0].status!=='active'||!m[0].id||!['owner','hr','manager','employee'].includes(expectedRole))
   throw Error('無法確認目前的工時報表權限');
  return m[0].id;
}
async function wfQueryWeeklyReport(){
 const key=wfWeeklyKey(),data=app.data,from=app.weeklyReportDate,tenant=app.tenantId,user=app.user?.id,expectedRole=role(),mode=app.mode;
 if(!wfValidWeeklyDate(from))
  throw Error('請選擇有效的起始日期');
 if(wfWeeklyRequest?.key===key&&wfWeeklyRequest.data===data)throw Error('正在查詢本週工時');
 const to=dayAdd(from,6),request={key,data};
 wfWeeklyRequest=request;wfWeeklyReport=null;
 const current=()=>wfWeeklyRequest===request&&app.tab==='reports'&&data===app.data&&key===wfWeeklyKey();
 const check=()=>{if(!current())throw Error('查詢日期、企業或登入身分已變更');};
 const verify=()=>wfVerifyWeeklyMember({tenant,user,expectedRole,check});
 render();
 try{
  const member=mode==='demo'?null:await verify();
  const {people,entries,rows:daily}=await wfRunAttendanceQuery({from,to,check});
  const codes=new Set(people.map(m=>m.employee_code));
  if(codes.size!==people.length||people.some(m=>!m.employee_code))throw Error('無法確認員工身份，未產生週報');
  const paired=new Map(people.map(m=>[m.employee_code,{minutes:0,valid:0,incomplete:false}]));
  for(const d of daily){
   const a=paired.get(d.code);
   if(d.observedMinutes!==null){a.minutes+=d.observedMinutes;a.valid++;}
   if(d.comparisonStatus==='原始打卡不完整')a.incomplete=true;
  }
  const events=new Map();
  for(const e of entries){const day=taiDay(e.punched_at);if(day>=from&&day<=to)events.set(e.member_id,(events.get(e.member_id)||0)+1);}
  if(mode!=='demo'&&await verify()!==member)throw Error('登入員工身分已變更');
  check();
  wfWeeklyReport={key,data,from,to,member,rows:people.map(m=>{
   const p=paired.get(m.employee_code);
   return {code:m.employee_code,name:m.display_name,branch:branch(m.branch_id)?.name||'',count:events.get(m.id)||0,
    minutes:p.incomplete&&!p.valid?null:p.minutes,incomplete:p.incomplete};
  })};
 }finally{
  if(current()){wfWeeklyRequest=null;render();}
 }
}
function reports(){
 const loaded=wfCurrentWeeklyReport(),rows=loaded?.rows||[];
 const start=loaded?.from||app.weeklyReportDate,end=loaded?.to||(start?dayAdd(start,6):'');
 const busy=wfWeeklyRequest?.key===wfWeeklyKey()&&wfWeeklyRequest.data===app.data;
 const exporting=!!loaded&&wfWeeklyDownload?.report===loaded;
 if(app.mode==='demo'&&!loaded&&!busy&&wfValidWeeklyDate(start)&&!(wfTrialWeeklyAttempt?.data===app.data&&wfTrialWeeklyAttempt.key===wfWeeklyKey())){
  const attempt={data:app.data,key:wfWeeklyKey()};wfTrialWeeklyAttempt=attempt;
  queueMicrotask(()=>{if(app.mode==='demo'&&app.tab==='reports'&&app.data===attempt.data&&wfWeeklyKey()===attempt.key&&!wfCurrentWeeklyReport()&&!wfWeeklyRequest)void wfQueryWeeklyReport().catch(e=>banner(e.message,true));});
 }
 heading('<button class="btn primary" data-action="exportCsv" '+((!loaded&&app.mode!=='demo')||busy||exporting?'disabled':'')+'>'+
  (exporting?'核對匯出權限…':'⬇ 匯出週報 CSV')+'</button>');
 $('appContent').innerHTML=(loaded?'<div class="cards">'+stat('期間',start.slice(5)+'～'+end.slice(5),'台灣起訖日')+
  stat('區間打卡筆數',rows.reduce((a,b)=>a+b.count,0),'上下班與休息事件')+
  stat('已配對工時',rows.some(x=>x.minutes!==null)?(rows.reduce((a,b)=>a+(b.minutes||0),0)/60).toFixed(1):'—','不含不完整時段')+
  stat('員工人數',rows.length,'僅有權查看的人員')+'</div>':'')+
 panel('期間打卡與工時','<div class="toolbar"><div class="field"><label for="reportDate">起始日期（7 日）</label><input type="date" class="filter" id="reportDate" value="'+esc(start)+'"></div>'+
  '<button class="btn" data-action="refreshReport" '+(busy?'disabled':'')+'>'+(busy?'查詢中…':'查詢')+'</button></div>'+
  (loaded?table(['員工','分店','打卡事件','已配對工時','未完成打卡'],rows.map(x=>tr([esc(x.name),esc(x.branch),
   String(x.count),x.minutes===null?'—':(x.minutes/60).toFixed(2)+' 小時',x.incomplete?'有':'—']))):
   '<p class="muted" role="status">'+(busy?'正在讀取所選期間的授權資料…':'尚未取得此期間資料，請查詢。')+'</p>')+
  '<div class="notice warning">'+(app.mode==='demo'?'試用週報依台灣開始日加總完整班段；同日有其他缺卡班段，仍會保留已配對的工時。':'')+
  '工時已扣除休息時間；缺少打卡的班次不計入，請先補卡，不可直接作為薪資依據。</div>');
}
function settings(){
 heading();
 $('appContent').innerHTML='';
}
function noTenant(){
 heading();
 $('appContent').innerHTML='<div class="panel"><h2>'+(wfMiniMode?'工作怪獸員工入口':'歡迎使用工作怪獸')+'</h2><p class="muted">'+(app.token?'你尚未加入企業，可以建立自己的企業，或請管理者邀請你加入。':wfMiniMode?'請先登入企業帳號，才能使用員工功能。':'請登入企業帳號，或使用公開試用版直接體驗。')+'</p><button class="btn primary" data-action="'+(app.token?'createTenant':'login')+'">'+(app.token?'建立企業':'企業登入')+'</button> '+(wfMiniMode?'':'<button class="btn" data-action="demoMode">免費試用</button>')+'</div>';
}
function render(){
 // A print sheet is valid only for the view that produced it.
 document.getElementById('wfSchedulePrintSheet')?.wfDispose?.();
 $('modePill').textContent=app.mode==='demo'?'試用版':'企業模式';
 $('modePill').className='pill '+(app.mode==='demo'?'demo-pill':'real-pill');

 $('authBtn').textContent=app.token?'登出':'企業登入／註冊';
 $('tenantPicker').hidden=app.mode==='demo'||app.tenants.length<2;
 $('tenantPicker').innerHTML=app.tenants.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===app.tenantId?'selected':'')+'>'+esc(t.name)+'</option>').join('');
 const pending=app.data?.requests?.filter(x=>x.status==='pending').length||0;
 $('pendingDot').hidden=!pending;$('pendingDot').textContent=pending;
 if(!app.data){
  if(app.busy&&app.token){
   heading();
   $('appContent').innerHTML='<div class="loading">正在讀取企業資料...</div>';
  }else noTenant();
  return;
 }
 const fn={overview,schedule,punch,requests,approvals,employees,reports,settings,org:wfOrgView}[app.tab]||overview;fn();
}
function openModal(title,body){
 wfDisposeLocationMap();
 $('overlay').hidden=false;$('overlay').innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="modal-head"><h2>'+esc(title)+'</h2><button type="button" class="icon-btn" data-action="closeModal" aria-label="關閉">×</button></div>'+body+'</div>';
 $('overlay').querySelector('input,select,textarea')?.focus();
}
const wfModalOpener=new WeakMap();
function closeModal(){
 const overlay=$('overlay'),opener=wfModalOpener.get(overlay.firstElementChild);
 wfDisposeLocationMap();overlay.hidden=true;overlay.innerHTML='';
 if(opener?.isConnected)opener.focus({preventScroll:true});
}
function formFields(items){return items.map(i=>'<div class="field '+(i.wide?'wide':'')+'"><label for="'+esc(i.name)+'">'+esc(i.label)+'</label>'+i.html+'</div>').join('');}
function modalForm(name,fields,submit='儲存'){return '<form data-form="'+name+'"><div class="form-grid">'+formFields(fields)+'</div><div class="modal-actions"><button type="button" class="btn" data-action="closeModal">取消</button><button type="submit" class="btn primary">'+esc(submit)+'</button></div></form>';}
function input(name,type='text',value='',extras=''){return '<input id="'+name+'" name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extras+(name==='notes'?'':' required')+'>';}
function selectField(name,html){return '<select id="'+name+'" name="'+name+'" required>'+html+'</select>';}
function showShift(){
 const day=wfScheduleMonthFocus()||app.date,trialDraft=wfAdminMode&&app.mode==='demo';
 const body=modalForm('shift',[
 {name:'member_id',label:'員工',html:memberFilter(getSelected())},
 {name:'branch_id',label:'上班分店',html:branchFilter()},
 {name:'starts_at',label:'上班時間',html:input('starts_at','datetime-local',day+'T09:00')},
 {name:'ends_at',label:'下班時間',html:input('ends_at','datetime-local',day+'T18:00')},
 {name:'status',label:'狀態',html:trialDraft?'<input type="hidden" name="status" value="draft"><span>未發布（員工看不到）</span>':selectField('status','<option value="published">立即發布</option><option value="draft">儲存草稿</option>')},
 {name:'notes',label:trialDraft?'管理備註（不顯示給員工）':'備註',html:input('notes','text','','maxlength="120"'),wide:true},
 ...(trialDraft?[{name:'trial_employee_instruction',label:'給員工的班次說明（選填）',wide:true,
  html:'<textarea id="trial_employee_instruction" name="trial_employee_instruction" rows="2" maxlength="160" aria-describedby="wfTrialInstructionHint"></textarea>'+
   '<p id="wfTrialInstructionHint" class="muted">例如集合地點或領取器材。發布後只在指定員工的班表顯示，不隨換班或代班轉交。</p>'}]:[])
 ],trialDraft?'儲存草稿':'建立班次');
 openModal('新增排班｜'+day,body);
 $('overlay').querySelector('form[data-form="shift"]').dataset.defaultStartDay=day;
}

const REQUEST_KINDS={
 leave:{title:'請假申請',action:'送出請假申請',start:'請假開始時間',end:'請假結束時間',reason:'請假原因'},
 overtime:{title:'加班申請',action:'送出加班申請',start:'加班開始時間',end:'加班結束時間',reason:'加班事由'},
 correction:{title:'補卡申請',action:'送出補卡申請',start:'出勤區間開始時間',end:'出勤區間結束時間',reason:'補卡原因'}
};
const wfBuiltinLeaveChoices=[['annual','特休'],['sick','病假'],['personal','事假'],['other','其他假']];
const wfRequestFormScopes=new WeakMap(),wfTrialMissingCorrectionForms=new WeakMap();
let wfTrialLeaveReceipt=null;
function wfTrialInlineRequestNotice(form,error){
 if(!['trial_request_reviewer_unavailable','trial_leave_quota','trial_leave_overlap','trial_missing_correction'].includes(error?.code))return null;
 return form?.querySelector('#wfTrialRequestRouteNotice')||null;
}
function wfLeaveStartDay(local){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local||''))return '';
 try{
  const day=taiDay(tzIso(local));
  return day===local.slice(0,10)?day:'';
 }catch{return '';}
}
function wfLeavePolicyOptions(day){
 const rows=app.data?.leavePolicies;
 if(!day||!Array.isArray(rows)||(app.mode==='real'&&
   (!app.token||!app.tenantId||rows.some(p=>p.tenant_id!==app.tenantId))))return [];
 const current=new Map();
 for(const p of rows){
  if(p.effective_from>day||!p.leave_kind)continue;
  const prior=current.get(p.leave_kind);
  if(!prior||p.effective_from>prior.effective_from)current.set(p.leave_kind,p);
 }
 const active=[...current.values()].filter(p=>p.is_active===true).map(p=>[p.leave_kind,p.label]);
 // Preserve the legacy defaults only in the original fallback condition; an
 // explicitly disabled version is never reintroduced as an unconfigured default.
 return active.length?active:wfBuiltinLeaveChoices.filter(([kind])=>!current.has(kind));
}
function wfLeavePolicyOptionsHtml(options){
 return options.map(([kind,label])=>'<option value="'+esc(kind)+'">'+esc(label)+'</option>').join('');
}
function wfRefreshLeavePolicyChoices(form){
 const date=form.elements.starts_at?.value,select=form.elements.leave_kind;
 if(!select)return;
 const day=wfLeaveStartDay(date),before=select.value,scope=wfRequestFormScopes.get(form);
 const live=scope===wfWorkspaceScope();
 const options=live?wfLeavePolicyOptions(day):[];
 const keep=options.some(([kind])=>kind===before);
 select.innerHTML=(keep?'':'<option value="">'+(options.length?'請選擇有效假別':'目前沒有可選假別')+'</option>')+wfLeavePolicyOptionsHtml(options);
 select.value=keep?before:'';
 const info=form.querySelector('#wfLeavePolicyInfo');
 if(info)info.textContent=!live?'企業或登入已變更，請重新開啟申請。':
  !day?'請先選擇有效的請假開始日期。':
  !options.length?'這個日期沒有可確認的假別，請更新資料或詢問人資。':
  '依台灣請假起日 '+day+' 列出假別；實際額度仍由送出時確認。';
}
function wfCheckRequestFormScope(form){
 if(wfRequestFormScopes.get(form)!==wfWorkspaceScope())throw Error('企業或登入已變更，請重新開啟申請');
}
function wfCheckLeavePolicyChoice(form,local,selected){
 wfCheckRequestFormScope(form);
 if(!wfLeavePolicyOptions(wfLeaveStartDay(local)).some(([kind])=>kind===selected)){
  wfRefreshLeavePolicyChoices(form);
  throw Error('請先依這個開始日期選擇有效假別');
 }
}
function showRequest(requestKind='leave',missing=null){
 if(!REQUEST_KINDS[requestKind])throw Error('不支援的申請項目');
 // Opening the next trial leave should not show the previous application's success.
 if(requestKind==='leave'&&wfIsEmployeeTrial()){wfTrialLeaveReceipt?.remove();wfTrialLeaveReceipt=null;}
 const context=requestKind==='correction'?missing:null;
 const config=REQUEST_KINDS[requestKind],day=wfIsEmployeeTrial()&&requestKind==='overtime'?dayAdd(today(),1):today();
 const leaveOptions=requestKind==='leave'?wfLeavePolicyOptions(day):[];
 const fields=[{name:'member_id',label:'申請員工',html:context?
  '<input id="member_id" name="member_id" type="hidden" value="'+esc(context.member)+'"><span>本人</span>':
  memberFilter(getSelected())}];
 if(requestKind==='leave')fields.push({name:'leave_kind',label:'請假假別',html:selectField('leave_kind',wfLeavePolicyOptionsHtml(leaveOptions)||'<option value="">目前沒有可選假別</option>')});
 if(requestKind==='overtime')fields.push({name:'overtime_timing',label:'加班申請時點',html:selectField('overtime_timing',
  '<option value="advance">事前申請（尚未開始的時段）</option><option value="retroactive">事後補提（已經結束的時段）</option>')});
 const trialAnomalyId=context?.trialAnomalyId||null;
 if(requestKind==='correction')fields.push({name:'correction_type',label:'補卡類型',html:trialAnomalyId?
  '<input type="hidden" name="correction_type" value="'+esc(context.type)+'"><span>'+esc(context.type)+'</span>':
  selectField('correction_type',
  ['漏上班卡','漏下班卡','上下班皆漏卡','出勤時間更正'].map(label=>'<option value="'+label+'" '+
   (context?.type===label?'selected':'')+'>'+label+'</option>').join(''))});
 fields.push(
  {name:'starts_at',label:config.start,html:input('starts_at','datetime-local',context?'':day+'T'+(requestKind==='overtime'?'18:00':'09:00'))},
  {name:'ends_at',label:config.end,html:input('ends_at','datetime-local',context?'':day+'T'+(requestKind==='overtime'?'20:00':'18:00'))},
  {name:'reason',label:config.reason,wide:true,html:'<textarea id="reason" name="reason" required maxlength="500" rows="3" placeholder="'+esc(requestKind==='overtime'?'請說明加班工作內容':requestKind==='correction'?'請說明漏卡或更正原因':'請填寫請假原因')+'"></textarea>'}
 );
 const tip=requestKind==='overtime'?'<p class="request-hint">事前申請須未開始；事後補提須已完成，已月結期間需走歷史更正。核准加班申請不等於完成出勤打卡、核認加班或薪資結算。</p><p id="requestDuration" class="request-duration" aria-live="polite"></p>':
  requestKind==='correction'?'<p class="request-hint">填寫要補正的班次時間與原因。單次最多 31 天，核准後仍保留原始打卡紀錄。</p>':
  '<p class="request-hint">請依實際請假時段填寫，單次最多 31 天；額度以公司規則和審核結果為準。</p>'+
  '<p id="wfLeavePolicyInfo" class="muted" aria-live="polite"></p>';
 const body='<form data-form="request" data-request-kind="'+esc(requestKind)+'"><input type="hidden" name="kind" value="'+esc(requestKind)+'">'+
  (context?'<p class="request-hint">異常日期（台灣）：<time datetime="'+esc(context.day)+'">'+esc(context.day)+
   '</time>。這不是實際打卡時間；請自行填寫真實出勤區間與原因。</p>'+
   (trialAnomalyId?wfTrialCorrectionOriginHtml(context.trialOrigin)+
    '<p class="request-hint">'+esc(wfTrialCorrectionDateHint(context.type==='漏上班卡'?'missing_in':'missing_out'))+'</p>':''):'')+
  '<div class="form-grid">'+formFields(fields)+'</div>'+tip+
  '<p id="wfRequestReceiptNotice" class="notice" role="status" hidden></p>'+
  (wfIsEmployeeTrial()?'<p id="wfTrialRequestRouteNotice" class="notice" role="alert" tabindex="-1" hidden></p>':'')+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">取消</button><button type="submit" class="btn primary">'+esc(config.action)+'</button></div></form>';
 openModal(config.title,body);
 const form=$('overlay')?.querySelector('form[data-form="request"]');
 if(form?.elements){
  wfRequestFormScopes.set(form,wfWorkspaceScope());
  if(trialAnomalyId)wfTrialMissingCorrectionForms.set(form,trialAnomalyId);
  if(requestKind==='leave')wfRefreshLeavePolicyChoices(form);
 }
 updateRequestDuration();
}
// Use the same +08:00 instants as the existing overtime payload, never device DST.
function wfOvertimeWindow(startLocal,endLocal){
 const invalid={startIso:'',endIso:'',minutes:NaN};
 try{
  const startIso=tzIso(startLocal),endIso=tzIso(endLocal);
  const start=Date.parse(startIso),end=Date.parse(endIso);
  // A Date can silently roll over a nonexistent calendar day. Round trip the
  // existing Taipei wall-clock minute, rather than accepting a different date.
  const taiwanMinute=stamp=>new Date(stamp+8*3600000).toISOString().slice(0,16);
  if(!Number.isFinite(start)||!Number.isFinite(end)||taiwanMinute(start)!==startLocal||taiwanMinute(end)!==endLocal)return invalid;
  return {startIso,endIso,minutes:(end-start)/60000};
 }catch{return invalid;}
}
// Standard requests go through wm_submit_request's 31-day ceiling.
function wfRequestDurationError(kind,minutes){
 if(!Number.isFinite(minutes)||minutes<=0)return '結束時間必須晚於開始時間';
 if(kind==='overtime')return minutes>1440?'單次加班申請不得超過 24 小時':'';
 return minutes>31*1440?'單次申請不得超過 31 天，請分開申請。':'';
}
function wfOvertimeTimingError(window,timing,currentTime=Date.now()){
 if(timing==='advance')return Date.parse(window.startIso)<=currentTime?'事前申請的開始時間須在送件時間之後':'';
 if(timing==='retroactive')return Date.parse(window.endIso)>currentTime?'事後補提只能申請已結束的加班時段':'';
 return '請選擇事前或事後加班';
}
function updateRequestDuration(){
 const form=$('overlay')?.querySelector('form[data-request-kind="overtime"]');if(!form?.elements)return;
 const box=form.querySelector('#requestDuration');if(!box)return;
 const a=form.elements.starts_at?.value,b=form.elements.ends_at?.value;
 if(!a||!b){box.textContent='請選擇加班開始及結束時間';box.classList.remove('invalid');return;}
 const window=wfOvertimeWindow(a,b),m=window.minutes;
 if(!Number.isFinite(m)||m<=0||m>1440){box.textContent='結束時間須晚於開始時間，單次申請不得超過 24 小時';box.classList.add('invalid');return;}
 const error=app.mode==='demo'?wfOvertimeTimingError(window,form.elements.overtime_timing?.value):'';
 if(error){box.textContent=error;box.classList.add('invalid');return;}
 box.classList.remove('invalid');
 const h=m/60;box.textContent='預計加班：'+(Number.isInteger(h)?h:h.toFixed(2).replace(/0+$/,'').replace(/\.$/,''))+' 小時（未扣除休息）';
}
$('overlay').addEventListener('input',e=>{
 if(e.target?.matches('form[data-request-kind="overtime"] [name="starts_at"],form[data-request-kind="overtime"] [name="ends_at"]'))updateRequestDuration();
 if(e.target?.matches('form[data-request-kind="leave"] [name="starts_at"]')&&e.target.form)
  wfRefreshLeavePolicyChoices(e.target.form);
});
$('overlay').addEventListener('change',e=>{
 if(e.target?.matches('form[data-request-kind="overtime"] [name="starts_at"],form[data-request-kind="overtime"] [name="ends_at"],form[data-request-kind="overtime"] [name="overtime_timing"]'))updateRequestDuration();
 if(e.target?.matches('form[data-request-kind="leave"] [name="starts_at"]')&&e.target.form)
  wfRefreshLeavePolicyChoices(e.target.form);
});
function showEmployee(){openModal('新增員工',modalForm('employee',[
{name:'name',label:'員工姓名',html:input('name','text','','maxlength="40"')},
{name:'code',label:'員工編號',html:input('code','text','','maxlength="20"')},
{name:'branch_id',label:'分店',html:branchFilter()},
{name:'role',label:'角色',html:selectField('role','<option value="employee">員工</option><option value="manager">店長／主管</option>')},
{name:'employment_type',label:'聘僱類型',html:selectField('employment_type','<option value="full_time">正職</option><option value="part_time">兼職</option>'),wide:true}
 ],'新增員工'));}
function showBranch(){openModal('新增分店',modalForm('branch',[{name:'name',label:'分店名稱',html:input('name','text','','maxlength="60"'),wide:true}],'建立分店'));}
function wfSignupMessage(result){
 const user=result?.user||result;
 if(Array.isArray(user?.identities)&&user.identities.length===0)return '此電子郵件已註冊，請直接登入；忘記密碼可使用重設密碼功能。';
 if(Array.isArray(user?.identities)&&user.identities.length>0)return '請查收註冊驗證信，未收到可重新寄送。';
 return '如為新帳號，請查收驗證信；若已註冊，請直接登入或重設密碼。未收到驗證信可重新寄送。';
}
function showAuth(){
 const body='<div class="tabs-secondary"><button type="button" class="active" id="loginTab">登入</button><button type="button" id="registerTab">註冊</button></div>'+
 '<form data-form="auth"><div class="form-grid"><div class="field wide"><label for="wfAuthEmail">電子郵件</label><input id="wfAuthEmail" type="email" name="email" required autocomplete="username"></div><div class="field wide"><label for="wfAuthPassword">密碼</label><input id="wfAuthPassword" type="password" name="password" required autocomplete="current-password"></div></div><div class="field wide"><label><input type="checkbox" name="remember" value="yes"> 這台個人裝置記住登入 7 天（共用裝置勿選）</label></div><div class="modal-actions"><button class="btn primary" type="submit" id="authSubmit">登入</button></div></form>'+
 '<div class="auth-note">註冊後請依電子郵件通知完成驗證。若要加入既有企業，請向企業管理者索取邀請。</div>';
 openModal('企業帳號登入',body);
 $('loginTab').onclick=()=>authTab(false);$('registerTab').onclick=()=>authTab(true);
 authTab(false); // Opening login always resets a previously selected registration mode.
}
let register=false;
function authTab(v){
 register=v;
 $('registerTab').classList.toggle('active',v);$('registerTab').setAttribute('aria-pressed',String(v));
 $('loginTab').classList.toggle('active',!v);$('loginTab').setAttribute('aria-pressed',String(!v));
 $('wfAuthPassword').autocomplete=v?'new-password':'current-password';
 $('authSubmit').textContent=v?'建立帳號':'登入';
}
function showTenant(){openModal('建立企業',modalForm('tenant',[{name:'name',label:'企業名稱',html:input('name','text','','maxlength="120"'),wide:true}],'建立企業')); }
function csvSave(){
 let report=wfCurrentWeeklyReport();
 if(!report&&app.mode==='demo')return wfQueryWeeklyReport().then(()=>{const ready=wfCurrentWeeklyReport();if(ready)wfDownloadWeeklyCsv(ready);else throw Error('查詢條件已變更，請重新匯出');});
 if(!report)throw Error('請先查詢目前企業及日期的七日工時');
 return app.mode==='real'?wfExportVerifiedWeekly(report):wfDownloadWeeklyCsv(report);
}
async function wfExportVerifiedWeekly(report){
 if(wfWeeklyDownload?.report===report)return;
 const task={report},tenant=app.tenantId,user=app.user?.id,expectedRole=role();
 wfWeeklyDownload=task;
 const current=()=>wfWeeklyDownload===task&&wfCurrentWeeklyReport()===report;
 const check=()=>{if(!current())throw Error('查詢日期、企業或登入身分已變更');};
 let revoked=false;
 try{
  render();
  try{
   if(await wfVerifyWeeklyMember({tenant,user,expectedRole,check})!==report.member)
    throw Error('登入員工身分已變更');
   check();
  }catch{
   if(!current())return;
   wfWeeklyReport=null;revoked=true;
   throw Error('無法再次確認週報查閱權限，未下載。請重新查詢。');
  }
  wfDownloadWeeklyCsv(report);
 }finally{
  if(wfWeeklyDownload===task){
   wfWeeklyDownload=null;
   if(revoked||wfCurrentWeeklyReport()===report)render();
  }
 }
}
function wfDownloadWeeklyCsv(report){
 const rows=[['員工編號','姓名','分店','打卡筆數','配對工時(小時)','未完成打卡'],...report.rows.map(x=>
  [x.code,x.name,x.branch,x.count,x.minutes===null?'':(x.minutes/60).toFixed(2),x.incomplete?'有':''])];
 const csv='\uFEFF'+rows.map(row=>row.map(reportCell).join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='LINE-Workforce-'+report.from+'.csv';document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);banner('CSV 已產生');
}
let wfPendingPunch=null;
const WF_PUNCH_RECOVERY_PREFIX='wm_punch_recovery_v1:';
const WF_PUNCH_RETRY_MS=2*60*1000;
const wfPunchRecoveryMemory=new Map();
const wfPunchKinds=new Set(['IN','OUT','BREAK_START','BREAK_END']);
const wfPunchUuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
function wfClearPunchRecovery(){
 wfPunchRecoveryMemory.clear();
 try{
  for(let i=sessionStorage.length-1;i>=0;i--){
   const key=sessionStorage.key(i);
   if(key?.startsWith(WF_PUNCH_RECOVERY_PREFIX))sessionStorage.removeItem(key);
  }
 }catch{}
}
function wfPunchRecoveryKey(own){return WF_PUNCH_RECOVERY_PREFIX+app.user?.id+':'+own.tenant;}
function wfSaveWebPunch(storageKey,pending){
 if(pending)wfPunchRecoveryMemory.set(storageKey,pending);
 else wfPunchRecoveryMemory.delete(storageKey);
 try{
  if(pending)sessionStorage.setItem(storageKey,JSON.stringify(pending));
  else sessionStorage.removeItem(storageKey);
 }catch{}
}
function wfPendingWebPunch(storageKey){
 let p=wfPunchRecoveryMemory.get(storageKey);
 if(!p){try{p=JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch{}}
 if(p&&(!wfPunchKinds.has(p.kind)||!wfPunchUuid(p.member)||!/^wm-[a-f0-9-]{36}$/i.test(p.key)||
    !Number.isFinite(p.created))){
  wfSaveWebPunch(storageKey,null);return null;
 }
 return p||null;
}
function wfPunchRecoveryHtml(own){
 if(!own)return '';
 const pending=wfPendingWebPunch(wfPunchRecoveryKey(own));
 if(!pending)return '';
 return '<p class="notice warning">上次打卡尚未確認成功，請先查看打卡紀錄。</p>'+
  '<button type="button" class="btn" data-action="checkPunch" '+(navigator.onLine===false?'disabled':'')+'>查詢上次打卡</button>'+
  (Date.now()-pending.created>WF_PUNCH_RETRY_MS?
   ' <button type="button" class="btn" data-action="closePunchRetry" '+(navigator.onLine===false?'disabled':'')+'>取消重試（不補打）</button>':'');
}
function wfRenderPunchRecovery(){
 const node=$('wfPunchRecovery');if(node)node.innerHTML=wfPunchRecoveryHtml(wfOwnPunchContext());
}
function wfWebPunchReceipt(row,context,pending){
 const stamp=row?.punched_at;
 const valid=typeof stamp==='string'&&/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(stamp);
 if(!valid||!Number.isFinite(Date.parse(stamp)))return false;
 const midnight=new Date(valid[1]+'T00:00:00Z');
 if(!Number.isFinite(midnight.getTime())||midnight.toISOString().slice(0,10)!==valid[1])return false;
 return !!row&&wfPunchUuid(row.id)&&row.tenant_id===context.tenant&&row.member_id===context.member&&
  row.actor_id===context.actor&&row.kind===pending.kind&&row.idempotency_key===pending.key&&row.source==='web';
}
async function wfPunchBounded(work){
 let timer;
 try{return await Promise.race([work(),new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('打卡連線逾時')),12000);
 })]);}finally{clearTimeout(timer);}
}
async function wfOwnPunchReceipt(context,pending){
 const p=new URLSearchParams({select:'id,tenant_id,member_id,actor_id,kind,punched_at,source,idempotency_key',
  tenant_id:'eq.'+context.tenant,member_id:'eq.'+context.member,actor_id:'eq.'+context.actor,
  idempotency_key:'eq.'+pending.key,limit:'2'});
 const rows=await wfPunchBounded(()=>query('wm_punches',p.toString()));
 if(!Array.isArray(rows)||rows.length>1||(rows.length&&!wfWebPunchReceipt(rows[0],context,pending)))
  throw Error('無法查詢上次打卡的伺服器紀錄');
 return rows[0]||null;
}
async function wfPunchCoordinates(member,assertScope,signed){
 const payload={};
 const gpsRequired=!!branch(person(member)?.branch_id)?.gps_required;
 if(gpsRequired&&!navigator.geolocation)throw Error('裝置無法取得定位，請改用補卡申請');
 if(navigator.geolocation&&(signed||gpsRequired)){
  try{
   const pos=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:8000,maximumAge:0}));
   payload.latitude=pos.coords.latitude;payload.longitude=pos.coords.longitude;payload.accuracy=pos.coords.accuracy;
  }catch(error){
   assertScope();
   if(gpsRequired)throw Error('無法取得定位，請允許位置存取，或改用補卡申請');
  }
 }
 assertScope();
 if(gpsRequired&&(!Number.isFinite(payload.accuracy)||payload.accuracy>100))
  throw Error('定位誤差過大（必須在 100 公尺內），請移到訊號較佳處重試');
 return payload;
}
async function clockPunch(kindValue,{verifyOnly=false,closeExpired=false}={}){
 const scope=wfWorkspaceScope(),signed=app.mode==='real';
 if(wfPendingPunch?.scope===scope)throw Error('上一次打卡仍在處理，請稍候');
 if(app.busy&&!verifyOnly)throw Error('上一個操作仍在處理中，請勿重複送出');
 if(!verifyOnly&&!wfPunchKinds.has(kindValue))throw Error('未選擇有效的打卡類型');
 if(!verifyOnly&&!wfVisiblePunchKinds().includes(kindValue))throw Error('企業尚未啟用休息打卡');
 let context=null;
 if(signed){
  const own=wfOwnPunchContext();
  if(!own||app.tab!=='punch'||!wfPunchUuid(app.user?.id)||!wfPunchUuid(own.tenant)||!wfPunchUuid(own.member))
   throw Error('無法確認目前企業的本人在職身分');
  if(navigator.onLine===false)throw Error('目前離線，未送出打卡。請連線後查詢。');
  context={...own,actor:app.user.id};
 }else if(verifyOnly)return;
 const pendingWork={scope,identity:context?wfPunchRecoveryKey(context):null};
 if(pendingWork.identity&&wfPendingPunch?.identity===pendingWork.identity)throw Error('上一次打卡仍在處理，請稍候');
 const assertScope=()=>{
  const own=signed?wfOwnPunchContext():null;
  if(scope!==wfWorkspaceScope()||(signed&&(app.tab!=='punch'||own?.member!==context.member||own?.branch!==context.branch||
      app.user?.id!==context.actor)))
   throw Error('企業、身分或打卡頁已變更，請重新確認');
 };
 wfPendingPunch=pendingWork;
 try{
  if(!signed){
   const member=$('punchMember')?.value||getSelected();
   if(!member)return banner('請先選擇員工',true);
   const coords=wfIsEmployeeTrial()?{}:await wfPunchCoordinates(member,assertScope,false);
   await action('clock',{member_id:member,kind:kindValue,key:'wm-'+crypto.randomUUID(),...coords});
   return;
  }
  const storageKey=pendingWork.identity;
  const previous=wfPendingWebPunch(storageKey);
  const complete=async(row)=>{
   assertScope();
   wfSaveWebPunch(storageKey,null);
   wfLatestPunchState=null;wfRenderPunchRecovery();
   await reload(true);
   if(scope===wfWorkspaceScope()&&app.tab==='punch')
    banner('已確認'+kind(row.kind)+'打卡：'+taiStamp(row.punched_at));
  };
  if(previous){
   if(previous.member!==context.member)throw Error('上次打卡身分與目前不同，請先核對出勤紀錄');
   let receipt;
   try{receipt=await wfOwnPunchReceipt(context,previous);}
   catch{assertScope();throw Error('仍無法確認上次打卡，沒有重送。請連線後再核對。');}
   assertScope();
   if(receipt){await complete(receipt);return;}
   if(Date.now()-previous.created>WF_PUNCH_RETRY_MS){
    wfRenderPunchRecovery();
    if(!closeExpired)
     throw Error('暫時查不到上次打卡且已超過重送期限，沒有重送。若要開始新打卡，先明確結束舊打卡核對。');
    if(!confirm('目前查不到上次打卡，但不保證舊請求沒有延後入庫。結束核對不會補打；較早時段請查出勤明細或用補卡申請。確定結束舊打卡核對？'))return;
    assertScope();
    wfSaveWebPunch(storageKey,null);wfRenderPunchRecovery();
    banner('已結束舊打卡核對，沒有新增打卡。');
    return;
   }
   if(verifyOnly||kindValue!==previous.kind)
    throw Error('還沒有查到上次打卡。若要重試，請按原本的「'+kind(previous.kind)+'打卡」，不會送出新的打卡類型。');
  }else if(verifyOnly)return;
  const coords=await wfPunchCoordinates(context.member,assertScope,true);
  assertScope();
  if(navigator.onLine===false)throw Error('目前離線，未送出打卡。請連線後核對。');
  if(previous&&Date.now()-previous.created>WF_PUNCH_RETRY_MS)
   throw Error('上次打卡已超過重送期限，沒有補打；請先核對或使用補卡。');
  const attempt=previous||{member:context.member,kind:kindValue,key:'wm-'+crypto.randomUUID(),created:Date.now()};
  wfSaveWebPunch(storageKey,attempt);wfRenderPunchRecovery();
  let row;
  try{
   row=await wfPunchBounded(()=>call('/rest/v1/rpc/wm_clock','POST',
    {p_member:attempt.member,p_kind:attempt.kind,p_key:attempt.key,p_lat:coords.latitude??null,
     p_lng:coords.longitude??null,p_accuracy:coords.accuracy??null},app.token));
  }catch(error){
   assertScope();
   // A definitive first rejection has no unresolved earlier request. Any
   // transport/unknown response, including an uncertain retry, keeps the key.
   if(!previous&&[400,401,403,409,422].includes(error.httpStatus)){
    wfSaveWebPunch(storageKey,null);wfRenderPunchRecovery();
    throw Error('伺服器未接受打卡：'+error.message);
   }
   throw Error('未取得打卡確認，不代表成功。請先查詢上次打卡。');
  }
  assertScope();
  if(!wfWebPunchReceipt(row,context,attempt))throw Error('打卡回傳無法核對，不代表成功。請先查詢上次打卡。');
  await complete(row);
 }finally{
  if(wfPendingPunch===pendingWork)wfPendingPunch=null;
 }
}
function wfPendingRequestReview(id){
 const request=app.data?.requests?.find(row=>row.id===id);
 if(!manager()||request?.status!=='pending'||(app.mode==='real'&&!wfCanReview(request.member_id,request.kind))||(typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial()&&!wfTrialCanReview(app.data,request)))throw Error('沒有審核權限或申請已處理');
 return request;
}
const wfUnconfirmedRequestDecisions=new Set();
function wfRequestDecisionUnconfirmed(){
 return Object.assign(Error('無法確認這筆申請的簽核結果，請重新查詢簽核紀錄，不要直接重送。'),{code:'request_decision_unconfirmed'});
}
function wfRequestDecisionReceipt(result,id,decision,staged){
 if(result?.id!==id)return false;
 if(result.status===decision)return true;
 return staged&&decision==='approved'&&result.status==='pending';
}
async function wfReviewRequest(id,approved,reason='',form=null,trialLeaveReview=null){
 const request=wfPendingRequestReview(id);
 if(app.busy)throw Error('上一個操作仍在處理中，請勿重複送出');
 const note=String(reason).trim();
 if(!approved&&(!note||note.length>500))throw Error('請輸入駁回原因（最多 500 字）');
 const scope=wfWorkspaceScope(),decision=approved?'approved':'rejected';
 const decisionKey=scope+'|'+id;
 if(wfUnconfirmedRequestDecisions.has(decisionKey))throw wfRequestDecisionUnconfirmed();
 const staged=app.mode==='real'&&request.kind==='leave';
 let result,error,refresh=false;
 app.busy=true;
 try{
  if(app.mode==='demo')result=await demo('decide',{id,status:decision,note,...(trialLeaveReview?{trialLeaveReview}:{})});
  else if(!app.token)throw Error('請先登入企業');
  else if(staged)result=await call('/rest/v1/rpc/wm_review_request_step','POST',
   {p_request:id,p_approved:approved,p_note:note},app.token);
  else result=await call('/rest/v1/rpc/wm_decide_request','POST',
   {p_request:id,p_decision:decision,p_note:note},app.token);
  if(app.mode==='real'&&!wfRequestDecisionReceipt(result,id,decision,staged)){
   wfUnconfirmedRequestDecisions.add(decisionKey);
   throw wfRequestDecisionUnconfirmed();
  }
  refresh=true;
 }catch(failure){
  const status=failure?.httpStatus;
  if(app.mode==='real'&&(!Number.isInteger(status)||status===408||status>=500)){
   wfUnconfirmedRequestDecisions.add(decisionKey);
   error=wfRequestDecisionUnconfirmed();
  }else error=failure;
  // Another session might have already decided. Reload the queue, never retry a decision.
  refresh=error?.code==='request_decision_unconfirmed'||[400,403,409].includes(failure?.httpStatus);
 }finally{
  app.busy=false;
  if(refresh||app.reloadQueued||scope!==wfWorkspaceScope()){
   app.reloadQueued=false;
   await reload(true);
  }
 }
 if(scope!==wfWorkspaceScope())return;
 if(error){
  const requests=app.data?.requests;
  if(form?.isConnected&&refresh&&Array.isArray(requests)&&!requests.some(row=>row.id===id&&row.status==='pending'))closeModal();
  throw error;
 }
 if(form?.isConnected)closeModal();
 if(app.mode==='demo'&&app.tab==='approvals'&&typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial()){
  const proof=result&&result.id===id&&result.status===decision&&result.member_id===request.member_id?
   {...result,starts_at:request.starts_at,ends_at:request.ends_at}:null;
  const confirmed=wfTrialReviewReceiptRow(app.data,wfTrialActor(app.data),proof);
  wfTrialReviewReceipt=confirmed?proof:null;
  render();
  if(confirmed){$('wfTrialReviewReceipt')?.querySelector('button')?.focus({preventScroll:true});return;}
  $('appContent').querySelector('[data-wf-trial-review-view][aria-pressed="true"]')?.focus({preventScroll:true});
  banner('本次操作後尚無法核對原申請，請到處理紀錄重新查閱。',true);return;
 }
 if(staged&&result?.status==='pending')banner('已完成本層簽核，待下一位主管核准');
 else banner(approved?'這筆申請已核准':'這筆申請已駁回');
}
async function approve(id,approved){
 const request=wfPendingRequestReview(id);
 if(!approved){
  openModal('駁回申請',modalForm('request_rejection',[
   {name:'request_id',label:'申請',wide:true,html:'<input type="hidden" name="request_id" value="'+esc(id)+'"><p>'+personLabel(request.member_id)+' · '+esc(kind(request.kind))+'</p>'},
   {name:'note',label:'駁回原因',wide:true,html:'<textarea id="note" name="note" required maxlength="500" rows="3"></textarea>'}
  ],'確認駁回'));
  return;
 }
 if(app.mode==='demo'&&request.kind==='leave'&&typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial()){
  wfOpenTrialLeaveApprovalReview(id);return;
 }
 const staged=app.mode==='real'&&request.kind==='leave';
 if(confirm(staged?'確認執行這一層請假簽核？':'確定要核准這筆申請？'))
  await wfReviewRequest(id,true,staged?'主管簽核同意':'');
}
document.querySelector('#nav').addEventListener('click',e=>{const btn=e.target.closest('[data-tab]');if(btn)setTab(btn.dataset.tab);});
for(const event of ['offline','online'])window.addEventListener(event,()=>{
 if(app.tab==='punch'&&app.data){wfLatestPunchState=null;render();}
});
$('menuToggle').onclick=()=>document.querySelector('.sidebar').classList.toggle('open');
$('refreshBtn').onclick=()=>reload();
$('authBtn').onclick=()=>wfIsEmployeeTrial()?location.assign('./'):app.token?logout():showAuth();

$('tenantPicker').onchange=async e=>{
 const tenant=e.target.value;
 if(tenant===app.tenantId)return;
 wfWorkspaceGeneration++;
 app.attendanceDetail=null;app.attendanceDetailDraft=null;app.monthPreview=null;app.monthPreviewRun=null;app.data=null;app.focusMember='';
 app.tenantId=tenant;closeModal();
 $('appContent').innerHTML='<div class="loading">切換企業，正在讀取資料...</div>';
 $('pageActions').innerHTML='';
 await reload(true);
};
$('appContent').addEventListener('change',e=>{
 if(e.target.id==='weekPicker'){
  const date=e.target.value;
  if(!wfValidWeeklyDate(date)){
   e.target.value=app.date;
   banner('請選擇有效的班表日期',true);
   return;
  }
  app.date=date;app.autoSuggestions=null;wfAutoWork=null;render();
 }
 if(e.target.id==='reportDate'){
  const date=e.target.value;
  if(wfValidWeeklyDate(date)){
   if(date!==app.weeklyReportDate){wfWeeklyRequest=null;wfWeeklyReport=null;wfTrialWeeklyAttempt=null;app.weeklyReportDate=date;}
  }else banner('請選擇有效的起始日期',true);
  render();
 }
 if(app.tab==='requests'&&(e.target.id==='wfHistoryFrom'||e.target.id==='wfHistoryTo')){
  wfChangeHistoryCriteria({[e.target.id==='wfHistoryFrom'?'from':'to']:e.target.value});render();
 }
 if(e.target.id==='punchMember'){app.focusMember=e.target.value;render();}
 if(e.target.id==='balanceMember'){app.focusMember=e.target.value;if(app.mode==='demo')render();}
});
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-action]');if(!b)return;
 const a=b.dataset.action,id=b.dataset.id;
 try{
 if(a==='gotoSchedule')setTab('schedule');else if(a==='gotoApprovals')setTab('approvals');
  else if(a==='filterRequests'){
   if(!(wfIsEmployeeTrial()?wfTrialHistoryKinds():wfHistoryKinds).some(x=>x[0]===b.dataset.kind))return;
   if(app.mode==='demo'){
    const hadFocus=b===document.activeElement;
    app.requestFilter=b.dataset.kind;render();
    if(hadFocus)$('appContent').querySelector('[data-action="filterRequests"][aria-pressed="true"]')?.focus({preventScroll:true});
   }
   else{wfChangeHistoryCriteria({type:b.dataset.kind});await wfLoadRequestHistory();}
  }
 else if(a==='newShift')showShift();else if(a==='newLeaveRequest')showRequest('leave');else if(a==='newOvertimeRequest')showRequest('overtime');else if(a==='newCorrectionRequest')showRequest('correction');else if(a==='newEmployee')showEmployee();else if(a==='newBranch')showBranch();
 else if(a==='prevWeek'||a==='nextWeek'){app.date=wfStepScheduleDate(app.date,app.scheduleView,a==='prevWeek'?-1:1);app.autoSuggestions=null;wfAutoWork=null;render();}
 else if(a==='todayWeek'){app.date=today();app.autoSuggestions=null;wfAutoWork=null;render();}
 else if(a==='refreshReport')await wfQueryWeeklyReport();else if(a==='exportCsv')await csvSave();
 else if(a==='retryLatestPunch')wfRetryLatestPunch();
 else if(a==='clock')await clockPunch(b.dataset.kind);
 else if(a==='readPeriodCalendar')await wfLoadPeriodCalendar(true,b);
 else if(a==='checkPunch')await clockPunch(null,{verifyOnly:true});
 else if(a==='closePunchRetry')await clockPunch(null,{verifyOnly:true,closeExpired:true});
 else if(a==='approve')await approve(id,true);else if(a==='reject')await approve(id,false);
 else if(a==='cancelShift'||a==='publishShift')await wfChangeVisibleShiftStatus(id,a==='cancelShift'?'cancelled':'published',b.dataset.prior);
 else if(a==='createTenant')showTenant();else if(a==='login')showAuth();
 else if(a==='demoMode'){wfWebRoute('trial');wfAuthGeneration++;wfClearPunchRecovery();wfClearAuth();app.mode='demo';app.token=null;app.user=null;app.data=null;app.tenantId=DEMO_ID;app.tenants=[];await reload(true);}
 else if(a==='retryLoad')await reload();
 }catch(e){banner(e.message||'操作失敗，請重試',true);}
});
$('overlay').addEventListener('click',e=>{const btn=e.target.closest('[data-action="closeModal"]');if(btn)closeModal();if(e.target===$('overlay'))closeModal();});
$('overlay').addEventListener('submit',async e=>{
 const form=e.target;if(!form.matches('[data-form]'))return;e.preventDefault();if(form.dataset.wfAvailabilityUnconfirmed==='true'||form.dataset.wfStaffingRequirementUnconfirmed==='true')return;
 const f=Object.fromEntries(new FormData(form).entries());const submit=form.querySelector('button[type=submit]');submit.disabled=true;
 try{
  if(form.dataset.form==='auth'){
   const ep=register?'/auth/v1/signup?redirect_to='+encodeURIComponent(wfAuthReturnUrl()):'/auth/v1/token?grant_type=password';
   const result=await call(ep,'POST',{email:f.email,password:f.password});
   if(register && !(result.access_token||result.session?.access_token)){
    banner(wfSignupMessage(result));authTab(false);submit.disabled=false;return;
   }
   const token=result.access_token||result.session?.access_token,user=result.user||result.session?.user;
   if(!token||!user)throw Error('登入未取得有效工作階段，請確認信箱驗證');
   wfAuthGeneration++;app.token=token;app.user=user;app.mode='real';app.tenantId='';wfWebRoute('workspace');
   wfSaveAuth({token,user,refresh_token:result.refresh_token||result.session?.refresh_token||null,expires_at:result.expires_at||result.session?.expires_at||0},f.remember==='yes');
   closeModal();
   const invited=new URLSearchParams(location.hash.slice(1)).get('invite');
   if(invited){
    const accepted=await call('/rest/v1/rpc/wm_accept_invite','POST',{p_token:invited},app.token);
    history.replaceState(null,'',location.pathname+location.search);
    app.tenantId=accepted.tenant_id;
   }
   const orgInvitation=sessionStorage.getItem('wm_org_pending_invite');
   if(orgInvitation){
    const link=await call('/rest/v1/rpc/wm_org_accept_invite','POST',{p_token:orgInvitation},app.token);
    sessionStorage.removeItem('wm_org_pending_invite');app.tenantId=link.tenant_id;
   }
   await reload(true);banner('企業帳號登入成功');
  }else if(form.dataset.form==='tenant'){
   const newTenantId=crypto.randomUUID();
   await call('/rest/v1/wm_tenants','POST',{id:newTenantId,name:f.name,created_by:app.user.id},app.token);
   app.tenantId=newTenantId;closeModal();await reload(true);
   if(!app.tenants.some(t=>t.id===newTenantId))throw Error('企業已送出，但無法讀取建立結果，請重新登入確認');
   banner('企業建立完成');
  }else if(form.dataset.form==='request_rejection'){
   await wfReviewRequest(f.request_id,false,f.note,form);
  }else{
   if(form.dataset.form==='request'){
    wfCheckRequestFormScope(form);
    const routeNotice=form.querySelector('#wfTrialRequestRouteNotice');if(routeNotice)routeNotice.hidden=true;
    if(form.dataset.requestKind==='leave')wfCheckLeavePolicyChoice(form,f.starts_at,f.leave_kind);
   }
   const overtime=form.dataset.form==='request'&&form.dataset.requestKind==='overtime'?wfOvertimeWindow(f.starts_at,f.ends_at):null;
   if(overtime){
    f.starts_at=overtime.startIso;f.ends_at=overtime.endIso;
   }else{
    if(f.starts_at)f.starts_at=tzIso(f.starts_at);
    if(f.ends_at)f.ends_at=tzIso(f.ends_at);
   }
   if(form.dataset.form==='shift')wfShiftInterval(f);
   if(form.dataset.form==='shift'&&app.mode==='demo'&&wfAdminMode){
    const selected=form.querySelector('#shiftTemplate')?.value;
    if(selected)f.trial_template_id=selected;
   }
   if(form.dataset.form==='request'){
     const kindValue=form.dataset.requestKind;
     if(!REQUEST_KINDS[kindValue]||f.kind!==kindValue)throw Error('申請類型不正確，請重新開啟表單');
     const minutes=overtime?overtime.minutes:(Date.parse(f.ends_at)-Date.parse(f.starts_at))/60000;
     const durationError=wfRequestDurationError(kindValue,minutes);
     if(durationError)throw Error(durationError);
     // Trial has no server clock. Real submissions are judged by the existing RPC.
     if(overtime&&app.mode==='demo'){
      const error=wfOvertimeTimingError(overtime,f.overtime_timing);
      if(error)throw Error(error);
     }
     f.reason=String(f.reason||'').trim();
     if(!f.reason)throw Error('請填寫'+REQUEST_KINDS[kindValue].reason);
     if(kindValue==='correction'){
      if(!['漏上班卡','漏下班卡','上下班皆漏卡','出勤時間更正'].includes(f.correction_type))throw Error('請選擇補卡類型');
      const anomaly=wfTrialMissingCorrectionForms.get(form);
      if(app.mode==='demo'&&wfIsEmployeeTrial()){
       if(anomaly)f.trial_anomaly_id=anomaly;
       f.trial_correction_type=f.correction_type;
      }
      f.reason='【'+f.correction_type+'】'+f.reason;
     }
     if(kindValue!=='leave')f.leave_kind=null;
     delete f.correction_type;
    }
   await action(form.dataset.form,f,form);
  }
 }catch(err){
  const routeNotice=wfTrialInlineRequestNotice(form,err);
  if(routeNotice){
   routeNotice.textContent=err.message;routeNotice.hidden=false;routeNotice.focus();submit.disabled=false;return;
  }
  banner(err.message,true);if(err.code==='availability_unconfirmed')form.dataset.wfAvailabilityUnconfirmed='true';else if(err.code==='staffing_requirement_unconfirmed'){
    form.dataset.wfStaffingRequirementUnconfirmed='true';
    submit.textContent='重新載入後核對';
    form.insertAdjacentHTML('beforeend','<p role="alert" class="notice">'+esc(wfStaffingRequirementUnconfirmed)+'</p>');
   }else if(err.code!=='request_unconfirmed')submit.disabled=false;}
});
function logout(){wfAuthGeneration++;app.attendanceDetailDraft=null;const previous=app.token;app.token=null;app.user=null;app.data=null;app.tenants=[];app.mode=wfMiniMode?'real':'demo';app.tenantId=wfMiniMode?'':DEMO_ID;wfClearPunchRecovery();wfClearAuth();if(previous)void fetch(API+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+previous}}).catch(()=>{});if(wfWebExplicit){location.assign(new URL(wfAdminMode?'../':'./',location.href).href);return;}reload(true);banner('已登出企業模式');}
try{const saved=wfWebTrial?null:wfReadAuth();if(saved?.token&&saved?.user){app.token=saved.token;app.user=saved.user;app.mode='real';app.tenantId='';}}catch{}
if(wfMiniMode&&!app.token&&!wfEmployeeTrial){app.mode='real';app.tenantId='';}
if(wfWebExplicit&&!wfWebTrial&&!app.token){app.mode='real';app.tenantId='';}
reload(true);



/* Workforce PRD extension: uses existing modules, original tables, and real Supabase RPCs.
   The publicly accessible controls below only operate the isolated fictional demo tenant. */
TABS.inbox=['通知收件匣','查看班表異動及申請結果。'];
TABS.periods=['月度工時與月結','查看實際打卡片段、月結紀錄與後續調整單。'];

const originalRender=render;
render=function(){
 if(app.data&&app.tab==='inbox'){showInbox();return;}
 if(app.data&&app.tab==='periods'){showPeriods();return;}
 originalRender();
};
function wfRecentAvailabilityRows(raw,{demo,tenant,employee,self}){
 if(!demo&&(!tenant||employee&&!self?.id))return [];
 return (Array.isArray(raw)?raw:[]).filter(row=>{
  if(!row||!row.id||typeof row.available!=='boolean'||!row.member_id||
     !demo&&(row.tenant_id!==tenant||employee&&row.member_id!==self.id))return false;
  return Date.parse(row.starts_at)<Date.parse(row.ends_at);
 }).sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at)||String(b.id).localeCompare(String(a.id))).slice(0,50);
}
let wfTrialStaffAvailabilityFilter=null;
function wfTrialStaffAvailabilityCriteria(){
 const scope=wfWorkspaceScope(),saved=wfTrialStaffAvailabilityFilter;
 return saved?.scope===scope?saved:{scope,day:'',member:''};
}
function wfTrialStaffAvailabilityMembers(d){
 const tenant=d?.tenant?.id;
 return (d?.members||[]).filter(m=>tenant&&m.tenant_id===tenant&&m.id&&m.status==='active'&&m.role!=='owner');
}
function wfTrialStaffAvailabilityRows(d,{day,member}){
 const tenant=d?.tenant?.id,ids=new Set(wfTrialStaffAvailabilityMembers(d).map(m=>m.id));
 if(!tenant||(member&&!ids.has(member))||(day&&!wfValidWeeklyDate(day)))return [];
 const from=day?Date.parse(day+'T00:00:00+08:00'):-Infinity,
  to=day?Date.parse(dayAdd(day,1)+'T00:00:00+08:00'):Infinity;
 const rows=(d.availability||[]).filter(a=>a?.tenant_id===tenant&&ids.has(a.member_id)&&
  (!member||a.member_id===member)&&Date.parse(a.starts_at)<to&&Date.parse(a.ends_at)>from);
 // Date/member selection must run before the existing 50-row presentation limit.
 return wfRecentAvailabilityRows(rows,{demo:true});
}
function wfTrialStaffAvailabilityControls(d,criteria){
 const members=wfTrialStaffAvailabilityMembers(d),gone=criteria.member&&!members.some(m=>m.id===criteria.member);
 return '<div class="toolbar" role="group" aria-label="查詢試用出勤偏好">'+
  '<div class="field"><label for="wfTrialAvailabilityDay">重疊日期（台灣）</label>'+
  '<input id="wfTrialAvailabilityDay" type="date" value="'+esc(criteria.day)+'"></div>'+
  '<div class="field"><label for="wfTrialAvailabilityMember">篩選員工</label>'+
  '<select id="wfTrialAvailabilityMember"><option value="">所有在職員工</option>'+
  (gone?'<option selected value="'+esc(criteria.member)+'">原所選員工已不在範圍</option>':'')+
  options(members,m=>m.display_name,criteria.member)+'</select></div>'+
  '<button class="btn small" type="button" data-wf-trial-availability-clear>清除篩選</button></div>';
}
function wfRecentAvailabilityPanel(d){
 const demo=app.mode==='demo',employee=!demo&&role()==='employee',self=demo?null:wfAvailabilitySelf(),readOnly=demo&&wfAdminMode;
 const criteria=readOnly?wfTrialStaffAvailabilityCriteria():null;
 const entries=readOnly?wfTrialStaffAvailabilityRows(d,criteria):
  wfRecentAvailabilityRows(d.availability,{demo,tenant:app.tenantId,employee,self});
 const rows=entries.map(a=>[
  personLabel(a.member_id),taiStamp(a.starts_at),taiStamp(a.ends_at),
  a.available?'可上班':'不可上班',esc(a.note||'—'),
  demo?wfTrialAvailabilityStatus(a):status(['pending','approved','rejected','withdrawn'].includes(a.status)?a.status:'unknown'),
  !demo&&a.status==='pending'&&a.member_id===self?.id?'在待審時段處理':'—'
 ]);
 const hint=employee&&!self?'<p class="muted" role="status">無法確認目前企業的在職本人身分，未顯示時段。</p>':
  (readOnly?wfTrialStaffAvailabilityControls(d,criteria):'')+
  '<p class="muted">'+(readOnly?'篩選後':'下方')+'最多顯示 50 筆，依開始時間由新到舊。'+
  (readOnly?'跨夜只要與所選日期重疊就列入。這是試用排班偏好，不是已核准的請假。':'如要核對特定日期的待審案件，請使用待審時段查詢。')+'</p>'+
  (readOnly?(rows.length?wfResponsiveRecordTable('試用員工可排班時段',[
   ['applicant','員工'],['from','開始'],['to','結束'],['preference','偏好'],['note','備註'],['status','審核']],rows.map(row=>row.slice(0,6))):
   '<p role="status">沒有符合條件的試用時段。</p>'):
   table(['員工','開始','結束','偏好','備註','審核','操作'],rows.map(row=>tr(row))));
 return panel('可上班／不可上班時段',hint,
  readOnly||!demo&&!self?'':'<button class="btn small" data-action="newAvailability">＋ 提供可上班時段</button>');
}
const originalSchedule=schedule;
schedule=function(){
 originalSchedule();
 const d=app.data||{};
 const templates=(d.templates||[]).map(t=>tr([
  esc(t.name),esc(String(t.starts_local).slice(0,5))+'—'+esc(String(t.ends_local).slice(0,5)),
  esc(t.break_minutes||0)+' 分鐘']));
 const requirements=(d.requirements||[]).map(x=>tr([
  esc(branch(x.branch_id)?.name||'—'),
  esc(['日','一','二','三','四','五','六'][x.weekday]),
  esc(String(x.starts_local).slice(0,5))+'—'+esc(String(x.ends_local).slice(0,5))+wfStaffingEndLabel(x.starts_local,x.ends_local),
  String(x.needed)+' 人']));
 $('appContent').insertAdjacentHTML('beforeend',
  wfRecentAvailabilityPanel(d)+
  panel('班型範本',table(['名稱','時間','休息'],templates),
   wfCanEditSchedule()?'<div class="flex"><button class="btn small" data-action="newTemplate">＋ 新增班型</button><button class="btn small" data-action="copyWeek">複製本週至下週（草稿）</button></div>':'')+
  panel('門市最低人力需求',table(['門市','星期','班段','最低需求'],requirements),
   wfCanEditSchedule()?'<button class="btn small" data-action="newRequirement">＋ 設定人力需求</button>':''));
};
const originalEmployees=employees;
employees=function(){
 originalEmployees();
 const d=app.data||{},departments=(d.departments||[]),owner=app.mode==='real'&&role()==='owner';
 let rows=(d.members||[]).map(m=>tr([
  personLabel(m.id),esc(m.employee_code),esc(departments.find(x=>x.id===m.department_id)?.name||'—'),
  m.user_id?'<span class="chip active">已連結</span>':'<span class="chip pending">未連結</span>',
  (manager()?'<button class="btn small" data-action="employeeEdit" data-id="'+esc(m.id)+'">設定</button>':'')+
  (owner&&!m.user_id?'<button class="btn small" data-action="inviteMember" data-id="'+esc(m.id)+'">產生邀請</button>':'')
 ]));
 let deptRows=departments.map(x=>tr([esc(x.name),esc(branch(x.branch_id)?.name||'—')]));
 $('appContent').insertAdjacentHTML('beforeend',
 panel('部門設定',table(['部門','分店'],deptRows),manager()?'<button class="btn small" data-action="newDepartment">＋ 新增部門</button>':'')+
 panel('員工隸屬與正式帳號邀請',table(['員工','編號','部門','登入綁定','操作'],rows))+
 '<div class="notice">正式企業擁有者可產生七日有效的一次性邀請連結；使用者必須登入自己的帳號才可加入，僅分享連結不授予管理權限。</div>');
};
const originalRequests=requests;
requests=function(){
 originalRequests();
 const pending=(app.data?.requests||[]).filter(x=>x.status==='pending'
  &&(app.mode==='demo'||person(x.member_id)?.user_id===app.user?.id));
 if(pending.length)$('appContent').insertAdjacentHTML('beforeend',
 panel('撤回待審申請',table(['員工','類型','時間','操作'],
 pending.map(x=>tr([personLabel(x.member_id),esc(kind(x.kind)),taiStamp(x.starts_at),
 '<button class="btn small danger" data-action="withdrawReq" data-id="'+esc(x.id)+'">撤回</button>'])))));
};
const originalSettings=settings;
settings=function(){
 originalSettings();
 const d=app.data||{};
 const canSet=app.mode==='demo'&&!wfIsEmployeeTrial()||['owner','hr'].includes(role());
 $('appContent').insertAdjacentHTML('beforeend',panel('企業打卡規則',
  '<div class="field"><label for="wfBreakPunchEnabled"><input type="checkbox" id="wfBreakPunchEnabled" '+(wfBreakPunchEnabled()?'checked ':'')+(canSet?'':'disabled ')+'> 啟用休息開始／結束打卡</label></div><p class="muted">啟用後，員工才會看到兩個休息打卡按鈕。</p>',
  canSet?'<button type="button" class="btn primary small" data-wf-save-break-punch>儲存設定</button>':''));
 const rows=(d.branches||[]).map(b=>tr([
  esc(b.name),b.gps_required?'必須定位':'不需定位',
  b.gps_required?esc(b.radius_m)+' 公尺':'—',esc(b.latitude!=null&&b.longitude!=null?Number(b.latitude).toFixed(5)+', '+Number(b.longitude).toFixed(5):'未設定'),manager()?'<button class="btn small" data-action="gpsEdit" data-id="'+esc(b.id)+'">設定</button>':''
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
 panel('門市定位打卡設定',table(['門市','定位要求','允許距離','門市座標','操作'],rows),'<p class="muted">需要定位的門市，員工打卡時必須位於允許範圍內。</p>'));
};
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-wf-save-break-punch]');if(!b||app.tab!=='settings')return;
 if(!(app.mode==='demo'&&!wfIsEmployeeTrial()||['owner','hr'].includes(role())))return;
 const input=$('wfBreakPunchEnabled');if(!input||b.disabled)return;
 const enabled=input.checked;b.disabled=true;input.disabled=true;
 try{await action('break_punch_rule',{enabled});}
 catch(error){
  if(b.isConnected&&error?.code==='break_punch_rule_unconfirmed'){
   b.dataset.unconfirmed='true';
   b.textContent='請重新載入後核對';
  }
 }finally{if(b.isConnected&&b.dataset.unconfirmed!=='true'){b.disabled=false;input.disabled=false;}}
});
window.addEventListener('storage',e=>{
 if(e.key!==wfTrialKey||app.mode!=='demo')return;
 if($('wfTrialOvertimeEvidence')){closeModal();banner('試用資料已更新，請重新開啟打卡對照。');}
 else if($('wfTrialShiftNotice')){closeModal();banner('試用班表已更新，請重新開啟班次異動。');}
 void reload(true);
});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&app.mode==='real'&&app.tab==='punch'&&app.token&&!app.busy)void reload(true);});
const wfInboxPageSize=30;
let wfUnreadInbox=null,wfInboxMark=null;
function wfInboxScope(){
 return [wfWorkspaceScope(),app.tab,role()].join('|');
}
function wfUnreadPage(){
 return wfUnreadInbox?.key===wfInboxScope()&&wfUnreadInbox.data===app.data?wfUnreadInbox:null;
}
function wfInboxRows(){
 const all=app.data?.notifications||[];
 const unread=wfUnreadPage();
 if(app.mode==='demo')return unread?(unread.rows||[]):all.filter(n=>n.recipient_member_id===getSelected()).sort(wfRequestHistoryOrder).slice(0,200);
 return unread?(unread.rows||[]):all.filter(n=>n.tenant_id===app.tenantId&&person(n.recipient_member_id)?.user_id===app.user?.id);
}
function wfInboxUnreadParams(tenant,member){
 return new URLSearchParams({tenant_id:'eq.'+tenant,recipient_member_id:'eq.'+member,read_at:'is.null'});
}
async function wfLoadUnreadInbox(direction='first'){
 if(wfIsEmployeeTrial()&&app.tab==='inbox'){
  const old=wfUnreadPage();if(direction==='next'&&!(old?.rows&&old.more)||direction==='prior'&&!(old?.rows&&old.cursors.length))return;
  const cursors=direction==='next'?[...old.cursors,old.rows.at(-1)]:direction==='prior'?old.cursors.slice(0,-1):direction==='refresh'?(old?.cursors??[]):[],cursor=cursors.at(-1);
  const rows=(app.data.notifications||[]).filter(n=>n.recipient_member_id===getSelected()&&!n.read_at&&(!cursor||wfRequestHistoryOrder(cursor,n)<0)).sort(wfRequestHistoryOrder);
  wfUnreadInbox={key:wfInboxScope(),data:app.data,cursors,rows:rows.slice(0,wfInboxPageSize),more:rows.length>wfInboxPageSize,error:null};
  if(direction==='refresh'&&cursors.length&&!rows.length)return wfLoadUnreadInbox('prior');
  render();return;
 }
 if(app.mode!=='real'||app.tab!=='inbox'||!app.token||!app.user?.id||!app.tenantId)throw Error('請先確認企業登入');
 const old=wfUnreadPage();
 if(direction==='next'&&!(old?.rows&&old.more)||direction==='prior'&&!(old?.rows&&old.cursors.length))return;
 const cursors=direction==='next'?[...old.cursors,old.rows.at(-1)]:direction==='prior'?old.cursors.slice(0,-1):direction==='refresh'?(old?.cursors??[]):[];
 const state={key:wfInboxScope(),data:app.data,cursors,rows:null,error:null};
 wfUnreadInbox=state;
 const tenant=app.tenantId,user=app.user.id,acting=role(),cursor=cursors.at(-1);
 const current=()=>wfUnreadPage()===state;
 const check=()=>{if(!current())throw Error('收件匣或登入身分已變更');};
 render();
 try{
  const verify=()=>wfVerifyScopedScheduleRole(tenant,user,acting,check,'未讀通知');
  const own=await verify();
  const q=wfInboxUnreadParams(tenant,own.id);
  q.set('select','id,tenant_id,recipient_member_id,title,body,created_at,read_at');
  q.set('order','created_at.desc,id.desc');q.set('limit',String(wfInboxPageSize+1));
  if(cursor)q.set('or','(created_at.lt.'+cursor.created_at+',and(created_at.eq.'+cursor.created_at+',id.lt.'+cursor.id+'))');
  const rows=await query('wm_notifications',q.toString());check();
  const ids=new Set(cursor?[cursor.id.toLowerCase()]:[]);
  if(!Array.isArray(rows)||rows.length>wfInboxPageSize+1||rows.some((r,i)=>{
   if(!r||typeof r.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.id)||
      typeof r.title!=='string'||(r.body!==null&&typeof r.body!=='string'))return true;
   const id=r.id.toLowerCase(),previous=i?rows[i-1]:cursor;
   if(ids.has(id))return true;
   ids.add(id);
   return r.tenant_id!==tenant||r.recipient_member_id!==own.id||r.read_at!==null||
    !/^[-+0-9TtZz:.]+$/.test(r.created_at||'')||
    !Number.isFinite(Date.parse(r.created_at))||(previous&&wfRequestHistoryOrder(previous,r)>=0);
  }))throw Error('通知資料或範圍有變動，請重新查詢');
  if((await verify()).id!==own.id)throw Error('收件人已變更，請重新查詢');
  state.rows=rows.slice(0,wfInboxPageSize);state.more=rows.length>wfInboxPageSize;
 }catch(error){if(current())state.error=error.message;}
 if(current()&&direction==='refresh'&&state.rows?.length===0&&state.cursors.length)return wfLoadUnreadInbox('prior');
 if(current())render();
}
async function wfMarkInboxRead(id){
 if(app.tab!=='inbox')throw Error('請先開啟收件匣');
 const row=wfInboxRows().find(n=>n.id===id&&!n.read_at);
 if(!row)throw Error('找不到目前可標記的未讀通知');
 if(app.mode==='demo'){
  const page=wfIsEmployeeTrial()?wfUnreadPage():null,key=wfInboxScope();
  await action('notify_read',{id});
  if(page&&wfUnreadInbox===page&&wfInboxScope()===key&&wfIsEmployeeTrial())await wfLoadUnreadInbox('refresh');
  return;
 }
 if(!app.token||!app.user?.id||!app.tenantId)throw Error('請先確認企業登入');
 const key=wfInboxScope(),data=app.data,page=wfUnreadPage(),tenant=app.tenantId,user=app.user.id,acting=role();
 if(wfInboxMark?.key===key)return;
 const pending={key};wfInboxMark=pending;
 const scopeCurrent=()=>wfInboxMark===pending&&key===wfInboxScope();
 const check=()=>{if(!scopeCurrent()||app.data!==data||page!==wfUnreadPage()||!wfInboxRows().includes(row))
  throw Error('通知或登入範圍已變更，請重新查詢');};
 render();
 try{
  const own=await wfVerifyScopedScheduleRole(tenant,user,acting,check,'未讀通知');
  if(row.tenant_id!==tenant||row.recipient_member_id!==own.id)throw Error('只能標記本人的通知');
  const q=wfInboxUnreadParams(tenant,own.id);
  q.set('select','id,tenant_id,recipient_member_id,read_at');q.set('id','eq.'+id);q.set('limit','2');
  const visible=await query('wm_notifications',q.toString());check();
  if(!Array.isArray(visible)||visible.length!==1||visible[0].id!==id||visible[0].tenant_id!==tenant||
    visible[0].recipient_member_id!==own.id||visible[0].read_at!==null)throw Error('無法確認已讀，請重新查詢');
  const result=await call('/rest/v1/rpc/wm_mark_notification_read','POST',{p_id:id},app.token);check();
  if(result!==true)throw Error('無法確認已讀，請重新查詢');
  // A confirmed write and the following read are independent outcomes.
  if(page)await wfLoadUnreadInbox('refresh');else await reload(true);
  if(!scopeCurrent())return;
  const refreshed=wfUnreadPage();
  const synced=page?Array.isArray(refreshed?.rows)&&!refreshed.rows.some(n=>n.id===id):
   app.data!==data&&!wfInboxRows().some(n=>n.id===id&&!n.read_at);
  if(synced)banner('已標記已讀');
  else banner('已標記已讀，但清單尚未更新。請重新查詢通知。',true);
 }catch(error){if(scopeCurrent())banner(error.message,true);}
 finally{if(wfInboxMark===pending){wfInboxMark=null;if(key===wfInboxScope()&&app.data===data)render();}}
}
// Trial decision notices may reference only the current employee's matching decided request.
function wfTrialNoticeRequest(data,member,notice){
 const tenant=data?.tenant?.id,id=member?.id;
 if(!tenant||!id||member.tenant_id!==tenant||member.status!=='active'||
    notice?.tenant_id!==tenant||notice.recipient_member_id!==id||
    typeof notice.request_id!=='string'||!notice.request_id||
    !['approved','rejected'].includes(notice.request_decision))return null;
 const rows=(data.requests||[]).filter(r=>r.id===notice.request_id&&r.tenant_id===tenant&&r.member_id===id);
 if(rows.length!==1)return null;
 const [row]=rows;
 if(!['leave','overtime','correction'].includes(row.kind)||row.status!==notice.request_decision||
    !(Date.parse(row.starts_at)<Date.parse(row.ends_at)))return null;
 return row;
}
function wfOpenTrialDecisionNotice(opener){
 if(!wfIsEmployeeTrial()||app.tab!=='inbox'||!opener.isConnected)return;
 const notice=wfInboxRows().find(n=>n.id===opener.dataset.id);
 const row=wfTrialNoticeRequest(app.data,wfTrialActor(app.data),notice);
 if(!row)throw Error('找不到本人的原申請，請重新確認通知。');
 openModal('原申請明細',
  '<div class="notice"><p><strong>'+esc(wfRequestTypeLabel(row))+'</strong> '+status(row.status)+'</p>'+
  '<p class="muted">申請時間（台灣）</p>'+wfRequestPeriodCell(row)+
  '<p><strong>申請說明</strong></p>'+wfTrialApplicantReason(row)+'</div>'+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">關閉</button></div>');
 const dialog=$('overlay').firstElementChild,close=dialog.querySelectorAll('[data-action="closeModal"]');
 wfModalOpener.set(dialog,opener);close[0].focus();
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();closeModal();}
  if(e.key==='Tab'&&(e.shiftKey&&e.target===close[0]||!e.shiftKey&&e.target===close[1])){
   e.preventDefault();close[e.shiftKey?1:0].focus();
  }
 });
}
// Route only an issued trial notification to the recipient's exact existing cover record.
function wfTrialCoverNoticeTarget(data,actor,notice){
 const tenant=data?.tenant?.id,view=notice?.trial_cover_view;
 if(!data?.tenant?.is_demo||!tenant||actor?.tenant_id!==tenant||actor.status!=='active'||
    notice?.tenant_id!==tenant||notice.recipient_member_id!==actor.id||
    !['own','offer','review'].includes(view)||typeof notice.trial_cover_request_id!=='string'||!notice.trial_cover_request_id)return null;
 const rows=(data.requests||[]).filter(r=>r.id===notice.trial_cover_request_id&&r.tenant_id===tenant&&r.kind==='cover');
 if(rows.length!==1)return null;
 const [request]=rows;
 if(!(Date.parse(request.starts_at)<Date.parse(request.ends_at)))return null;
 if(view==='own'&&request.member_id!==actor.id||view==='offer'&&request.target_member_id!==actor.id)return null;
 if(view==='review'){
  const target=(data.members||[]).find(m=>m.id===request.target_member_id&&m.tenant_id===tenant&&m.status==='active');
  if(request.reviewer_member_id!==actor.id||!wfTrialCanReview(data,{...request,kind:'swap'},actor)||
     !wfTrialReviewScope(data,target,'swap',actor))return null;
 }
 const branch=(data.branches||[]).find(b=>b.id===request.cover_offer?.branch_id&&b.tenant_id===tenant);
 if(!branch)return null;
 const current=wfTrialHandoffView(data,request);
 if(!['pending','approved','rejected','withdrawn','expired'].includes(current.status))return null;
 return {view,request:current,site:branch.name,tab:view==='review'?'approvals':'schedule'};
}
async function wfOpenTrialCoverNotice(opener){
 if(!wfIsEmployeeTrial()||app.tab!=='inbox'||app.busy||!opener.isConnected)return;
 const scope=wfWorkspaceScope(),id=opener.dataset.id;
 // Do not mark as read, and re-evaluate exact identity/permissions from the current trial snapshot.
 await reload(true);
 if(scope!==wfWorkspaceScope()||app.tab!=='inbox')return;
 const data=app.data,notice=(data.notifications||[]).find(n=>n.id===id);
 const target=wfTrialCoverNoticeTarget(data,wfTrialActor(data),notice);
 if(!target)throw Error('這筆代班已不在目前身分的可見範圍，未開啟或變更任何資料。');
 if(target.tab==='schedule'){
  app.date=taiDay(target.request.starts_at);
  wfSelectEmployeeSchedule('mine');
 }else wfTrialReviewView=target.request.status==='pending'?'pending':'processed';
 setTab(target.tab);
 const row=$('appContent').querySelector('[data-wf-cover-'+target.view+'="'+CSS.escape(target.request.id)+'"]');
 if(!row)throw Error('目前無法定位原代班紀錄，未變更任何資料。');
 row.focus({preventScroll:true});
 row.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
}
function wfTrialRosterNoticeView(data,actor,notice){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 if(!tenant||actor?.tenant_id!==tenant||actor.status!=='active'||actor.role==='owner'||notice?.tenant_id!==tenant||
    notice.recipient_member_id!==actor.id||!['published','cancelled'].includes(notice.trial_roster_event)||
    !Array.isArray(notice.trial_roster_slots)||!notice.trial_roster_slots.length||notice.trial_roster_slots.length>WF_BATCH_DRAFT_LIMIT)return null;
 const used=new Set(),rows=[];
 for(const slot of notice.trial_roster_slots){
  if(!slot?.id||!slot.branch||typeof slot.site!=='string'||!slot.site||used.has(slot.id)||
     !(Date.parse(slot.starts_at)<Date.parse(slot.ends_at)))return null;
  used.add(slot.id);
  // Past messages explain the original change, not the schedule of a new assignee.
  const current=(data.shifts||[]).filter(s=>s.id===slot.id&&s.tenant_id===tenant&&s.member_id===actor.id&&
   s.branch_id===slot.branch&&s.starts_at===slot.starts_at&&s.ends_at===slot.ends_at&&['published','cancelled'].includes(s.status));
  rows.push({site:slot.site,start:slot.starts_at,end:slot.ends_at,status:current.length===1?current[0].status:null});
 }
 return rows;
}
function wfOpenTrialRosterNotice(opener){
 if(!wfIsEmployeeTrial()||app.tab!=='inbox'||app.busy||!opener.isConnected)return;
 const live=wfTrialRead(),actor=wfTrialActor(live);
 const notice=(live.notifications||[]).find(n=>n.id===opener.dataset.id&&n.tenant_id===app.tenantId&&n.recipient_member_id===actor?.id);
 const rows=wfTrialRosterNoticeView(live,actor,notice);
 if(!rows)throw Error('找不到本人的這筆班次異動。');
 openModal(notice.title,'<div id="wfTrialShiftNotice"><p>'+esc(notice.body||'')+'</p>'+
  wfResponsiveRecordTable('通知內的試用班次',[['site','門市'],['start','原開始（台灣）'],['end','原結束（台灣）'],['status','目前狀態']],
   rows.map(r=>[esc(r.site),esc(taiStamp(r.start)),esc(taiStamp(r.end)),r.status?status(r.status):'已異動，請查看我的班表']))+
  '<p class="muted">這是本機試用通知，不等於同意或確認上班；實際時段以「我的班表」為準。</p>'+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">關閉</button></div></div>');
 const dialog=$('overlay').firstElementChild,close=dialog.querySelectorAll('[data-action="closeModal"]');
 wfModalOpener.set(dialog,opener);close[0].focus();
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();closeModal();}
  if(e.key==='Tab'&&(e.shiftKey&&e.target===close[0]||!e.shiftKey&&e.target===close[1])){
   e.preventDefault();close[e.shiftKey?1:0].focus();
  }
 });
}
function showInbox(){
 heading();
 const sel=getSelected(),page=wfUnreadPage(),visible=wfInboxRows();
 const controls=(app.mode==='real'||wfIsEmployeeTrial())?'<div class="toolbar">'+
  '<button type="button" class="btn small" data-extra="inboxRecent" aria-pressed="'+!page+'">最近通知</button>'+
  '<button type="button" class="btn small" data-extra="inboxUnread" aria-pressed="'+Boolean(page)+'">查詢未讀</button></div>'+
  '<p class="muted">'+(page?'按時間由新到舊查詢本人的所有未讀通知。':'顯示最近 200 筆；較早的未讀通知可用「查詢未讀」查看。')+'</p>':'';
 const trialActor=wfIsEmployeeTrial()?wfTrialActor(app.data):null;
 const rows=visible.map(n=>{
  const request=trialActor?wfTrialNoticeRequest(app.data,trialActor,n):null;
  const cover=trialActor?wfTrialCoverNoticeTarget(app.data,trialActor,n):null;
  const open=request?'<button type="button" class="btn small" data-action="trialNoticeRequest" data-id="'+esc(n.id)+'">查看原申請</button>':
   cover?'<button type="button" class="btn small" data-action="trialCoverNotice" data-id="'+esc(n.id)+'">查看這筆代班</button>':
   trialActor&&wfTrialRosterNoticeView(app.data,trialActor,n)?
    '<button type="button" class="btn small" data-action="trialRosterNotice" data-id="'+esc(n.id)+'">查看班次異動</button>':'';
  const mark=n.read_at?'':'<button type="button" class="btn small" data-action="readNotice" data-id="'+esc(n.id)+'" '+
   (wfInboxMark?.key===wfInboxScope()?'disabled':'')+'>標記已讀</button>';
  return [esc(n.title),esc(n.body||'')+(request?wfRequestPeriodCell(request):
   cover?'<p class="muted">'+esc(cover.site)+'｜目前：'+wfTrialCoverStatus(cover.request)+'</p>'+wfRequestPeriodCell(cover.request):''),taiStamp(n.created_at),
   n.read_at?'<span class="chip active">已讀</span>':'<span class="chip pending">未讀</span>',
   open?'<div class="flex">'+open+mark+'</div>':mark];
 });
 const content=page&&!page.rows?'<p role="status" class="notice">'+esc(page.error?wfUserError(page.error):'正在查詢未讀通知…')+'</p>'+
  (page.error?'<button type="button" class="btn small" data-extra="inboxRetry">重試這一頁</button>':''):
  wfResponsiveRecordTable('站內通知',[['title','通知'],['body','內容'],['created','產生時間'],['status','狀態'],['actions','操作']],rows);
 const nav=page?.rows?'<div class="toolbar" aria-label="未讀通知分頁">'+
  (page.cursors.length?'<button type="button" class="btn small" data-extra="inboxPrior">上一頁</button>':'')+
  (page.more?'<button type="button" class="btn small" data-extra="inboxNext">下一頁</button>':'')+'</div>':'';
 $('appContent').innerHTML=
 (app.mode==='demo'&&!wfIsEmployeeTrial()?'<div class="toolbar"><div class="field"><label for="notificationMember">示範員工</label><select id="notificationMember">'+options(app.data.members||[],x=>x.display_name,sel)+'</select></div></div>':'')+
 panel('站內通知',controls+content+nav)+
 '';
}
app.monthSelected=dayAdd(today().slice(0,7)+'-01',-1).slice(0,7);
app.monthPreview=null;
app.monthPreviewRun=null;
let wfPeriodRequest=null;
function wfResetMonthPreview(){app.monthPreview=null;app.monthPreviewRun=null;}
function wfValidPeriodMonth(month){
 return typeof month==='string'&&/^(?:20[0-9]{2}|21(?:[0-4][0-9]|50))-(?:0[1-9]|1[0-2])$/.test(month);
}
function wfSelectPeriodMonth(month){
 if(!wfValidPeriodMonth(month)){
  const picker=$('monthPicker');
  if(picker)picker.value=app.monthSelected;
  banner('請選擇有效月份，已保留原月份與結果。',true);
  return;
 }
 if(app.monthSelected===month)return;
 app.monthSelected=month;wfResetMonthPreview();render();
}
function wfMonthPreviewState(){
 const run=app.monthPreviewRun;
 return run?.scope===wfWorkspaceScope()&&run.month===app.monthSelected&&run.role===role()?run:null;
}
function wfMonthSummaryMatches(summary,tenant,year,month,requireCount){
 if(!summary||summary.tenant_id!==tenant||summary.year!==year||summary.month!==month||
    !Array.isArray(summary.rows))return false;
 if((requireCount||Object.hasOwn(summary,'member_count'))&&summary.member_count!==summary.rows.length)return false;
 const codes=new Set(),members=new Set();
 for(const row of summary.rows){
  if(!row||typeof row.employee_code!=='string'||!row.employee_code.trim()||codes.has(row.employee_code))return false;
  codes.add(row.employee_code);
  if(row.member_id!==undefined){
   if(typeof row.member_id!=='string'||!row.member_id.trim()||members.has(row.member_id))return false;
   members.add(row.member_id);
  }
 }
 return true;
}
function wfPeriodState(){
 const month=app.monthSelected;
 if(!wfValidPeriodMonth(month))return {kind:'invalid'};
 const year=Number(month.slice(0,4)),mo=Number(month.slice(5,7));
 if(app.mode==='demo'){
  const closure=(app.data?.closures||[]).find(x=>x.year===year&&x.month===mo);
  if(closure&&(!Number.isFinite(Date.parse(closure.closed_at))||!wfMonthSummaryMatches(closure.snapshot,app.tenantId,year,mo,false)))return {kind:'error'};
  return {kind:closure?'closed':'open',closure,adjustments:(app.data?.adjustments||[]).filter(x=>x.closure_id===closure?.id)};
 }
 if(!['owner','hr'].includes(role()))return {kind:'forbidden'};

 const key=[wfWorkspaceScope(),month,role()].join('|'),data=app.data;
 if(wfPeriodRequest?.key!==key||wfPeriodRequest.data!==data){
  const request={key,data,kind:'loading'},tenant=app.tenantId,user=app.user?.id,expectedRole=role();
  wfPeriodRequest=request;
  const current=()=>wfPeriodRequest===request&&app.tab==='periods'&&app.data===data&&
   key===[wfWorkspaceScope(),app.monthSelected,role()].join('|');
  const check=()=>{if(!current())throw Error('月份、企業或登入身分已變更');};
  request.done=Promise.resolve().then(async()=>{
   const verify=async()=>{
    check();
    if(!user||!app.token)throw Error('無法驗證登入身分');
    const own=await query('wm_members',new URLSearchParams({select:'id,tenant_id,user_id,role,status',tenant_id:'eq.'+tenant,
     user_id:'eq.'+user,status:'eq.active',limit:'2'}).toString());
    check();
    if(!Array.isArray(own)||own.length!==1||own[0].tenant_id!==tenant||own[0].user_id!==user||
      own[0].status!=='active'||own[0].role!==expectedRole||!own[0].id)throw Error('無法驗證這個企業的月結權限');
    return own[0].id;
   };
   const member=await verify();
   const rows=await query('wm_period_closures',new URLSearchParams({
    select:'id,tenant_id,year,month,status,closed_at,snapshot',tenant_id:'eq.'+tenant,year:'eq.'+year,month:'eq.'+mo,limit:'2'}).toString());
   check();
   if(!Array.isArray(rows)||rows.length>1||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)))
    throw Error('無法確認所選月結');
   const closure=rows[0];
   if(closure&&(closure.tenant_id!==tenant||closure.year!==year||closure.month!==mo||closure.status!=='closed'||
     !/^[a-f0-9-]{36}$/i.test(closure.id||'')||!Number.isFinite(Date.parse(closure.closed_at))||
     !wfMonthSummaryMatches(closure.snapshot,tenant,year,mo,true)))throw Error('無法確認所選月結');
   let adjustments=null;
   if(closure){
    try{
     adjustments=await wfReadTenantKeyset('wm_period_adjustments',{select:'id,tenant_id,closure_id,member_id,minutes_delta,reason,created_at,staff:wm_members!wm_period_adjustments_tenant_id_member_id_fkey(employee_code)',
      closure_id:'eq.'+closure.id},tenant,check);
     if(adjustments.some(x=>x.closure_id!==closure.id||!Number.isInteger(x.minutes_delta)||typeof x.reason!=='string'||
      !x.staff?.employee_code||!Number.isFinite(Date.parse(x.created_at))))throw Error('更正資料不完整');
     adjustments.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id));
    }catch{adjustments=null;}
   }
   if(await verify()!==member)throw Error('員工身分已變更');
   Object.assign(request,{kind:closure?'closed':'open',closure,adjustments});
  }).catch(()=>{if(current())request.kind='error';}).finally(()=>{if(current())render();});
 }
 return wfPeriodRequest;
}
// A trial adjustment belongs to an employee ID in one immutable, exact-month snapshot.
function wfTrialLockedPeriodEvidence(data,month,closureId){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 if(!tenant||!closureId||!wfValidPeriodMonth(month))return null;
 const [year,mo]=month.split('-').map(Number);
 const closures=(data.closures||[]).filter(c=>c.tenant_id===tenant&&c.year===year&&c.month===mo);
 const [closure]=closures;
 if(closures.length!==1||closure.id!==closureId||!Number.isFinite(Date.parse(closure.closed_at))||
    !wfMonthSummaryMatches(closure.snapshot,tenant,year,mo,false))return null;
 const people=closure.snapshot.rows;
 // Older local snapshots remain readable, but a current roster cannot establish a past employee ID.
 if(people.some(m=>!m.member_id))return {closure,people:null,rows:null};
 const indexed=new Map(people.map(m=>[m.member_id,m]));
 const events=(data.adjustments||[]).filter(e=>e.closure_id===closureId);
 const ids=new Set(),rows=[];
 for(const e of events){
  const original=indexed.get(e.member_id);
  if(!e.id||ids.has(e.id)||e.tenant_id!==tenant||!original||typeof e.reason!=='string'||
     e.employee_code!==undefined&&e.employee_code!==original.employee_code||!Number.isInteger(e.minutes_delta)||
     !e.minutes_delta||Math.abs(e.minutes_delta)>43200||!Number.isFinite(Date.parse(e.created_at)))
   return {closure,people,rows:null};
  ids.add(e.id);
  rows.push({id:e.id,staff:{employee_code:original.employee_code},minutes_delta:e.minutes_delta,created_at:e.created_at});
 }
 rows.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||String(a.id).localeCompare(String(b.id)));
 return {closure,people,rows};
}
function wfTrialPeriodCurrentMember(data,original){
 const tenant=data?.tenant?.id;
 return (data.members||[]).filter(m=>m.tenant_id===tenant&&m.id===original.member_id&&m.employee_code===original.employee_code).length===1;
}
function wfExportTrialPeriodAdjustments(){
 const selected=wfPeriodState(),month=app.monthSelected;
 if(!wfAdminMode||app.tab!=='periods'||app.mode!=='demo'||selected.kind!=='closed')
  throw Error('請先選取已鎖定的試用月份。');
 const current=wfTrialRead(),proof=wfTrialLockedPeriodEvidence(current,month,selected.closure.id);
 if(current.tenant?.id!==app.tenantId||proof?.closure.closed_at!==selected.closure.closed_at||!proof?.rows?.length)
  throw Error('無法核對這個試用月結的完整更正，未下載。');
 wfDownloadPeriodAdjustments(month,proof.rows,'workforce-trial-period-adjustments-');
}
let wfPeriodExportFlight=null;
async function wfExportPeriodAdjustments(){
 if(app.mode==='demo')return wfExportTrialPeriodAdjustments();
 const initial=wfPeriodState(),month=app.monthSelected;
 if(wfPeriodExportFlight===initial)return;
 if(app.tab!=='periods'||app.mode!=='real'||initial.kind!=='closed'||!Array.isArray(initial.adjustments))
  throw Error('無法確認完整月結更正，未下載');
 wfPeriodRequest=null;
 const status=wfPeriodState();
 wfPeriodExportFlight=status;
 render();
 try{await status.done;}finally{
  if(wfPeriodExportFlight===status){
   wfPeriodExportFlight=null;
   if(app.tab==='periods'&&wfPeriodRequest===status)render();
  }
 }
 if(app.tab!=='periods'||wfPeriodRequest!==status||wfPeriodState()!==status||status.kind!=='closed'||
  status.closure.id!==initial.closure.id||!Array.isArray(status.adjustments))
  throw Error('月結資料或範圍已變更，未下載');
 wfDownloadPeriodAdjustments(month,status.adjustments);
}
function wfDownloadPeriodAdjustments(month,adjustments,prefix='workforce-period-adjustments-'){
 const rows=[['月結月份','員工編號','調整分鐘','更正時間（台灣）'],
  ...adjustments.map(x=>[month,x.staff.employee_code,x.minutes_delta,taiStamp(x.created_at)])];
 const body='\uFEFF'+rows.map(r=>r.map(v=>typeof v==='number'?String(v):reportCell(v)).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([body],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
 link.href=url;link.download=prefix+month+'.csv';
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function wfSelectedMonthSummary(){
 const month=app.monthSelected,year=Number(month.slice(0,4)),mo=Number(month.slice(5,7));
 const period=wfPeriodState(),closure=period.closure;
 const preview=app.monthPreview;
 const currentPreview=preview?.scope===wfWorkspaceScope()&&preview.role===role()&&preview.result.year===year&&preview.result.month===mo?
  preview.result:null;
 return {month,closure,period,summary:closure?.snapshot||currentPreview};
}
function wfMonthExportSource(closure){
 return closure?{label:'月結快照',suffix:'locked',lockedAt:taiStamp(closure.closed_at)}:
  {label:'月度試算',suffix:'preview',lockedAt:''};
}
function wfMonthMinuteValue(value){
 return Number.isSafeInteger(value)&&value>=0?value:null;
}
// The SQL summary may carry a zero placeholder when hourly rate is unset.
// Screen and every monthly CSV must agree on whether a cost can be shown.
function wfMonthEstimatedCost(row){
 if(app.mode!=='demo'&&!['owner','hr'].includes(role()))return null;
 const {hourly_rate:rate,estimated_cost:cost}=row;
 return Number.isFinite(rate)&&rate>=0&&Number.isFinite(cost)&&cost>=0?cost:null;
}
function showPeriods(){
 heading();
 const {month,closure,period,summary:r}=wfSelectedMonthSummary(),previewState=wfMonthPreviewState();
 const hours=value=>{const minutes=wfMonthMinuteValue(value);return minutes===null?'—':(minutes/60).toFixed(2);};
 let rows=(r?.rows||[]).map(x=>{
  const cost=wfMonthEstimatedCost(x);
  return tr([
   esc(x.name),esc(x.employee_code),hours(x.scheduled_minutes),
   hours(x.observed_minutes),hours(x.leave_minutes),
   esc(x.incomplete_count),cost===null?'—':'NT$ '+cost.toLocaleString('zh-TW')
  ]);
 });
 const trial=app.mode==='demo'&&closure?wfTrialLockedPeriodEvidence(app.data,month,closure.id):null;
 const trialNotice=closure&&app.mode==='demo'?(trial?.people?
  (trial.rows===null?'<p class="muted">既有更正無法完整對回原月結快照，未開放更正 CSV，不會略過資料。</p>':
   '<p class="muted">試用更正另列，不會覆寫原月結；CSV 不含更正原因、工時試算或成本。</p>'):
  '<p class="muted">舊試用快照未保留可核對的原員工身分，只顯示已保留的紀錄，不從現任名冊猜測。</p>'):'';
 const adjust=(period.adjustments||[]).map(x=>[
  x.staff?esc(x.staff.employee_code):personLabel(x.member_id),String(x.minutes_delta)+' 分',esc(x.reason),taiStamp(x.created_at)]);
 const adjustList=trial?wfResponsiveRecordTable('試用月結更正紀錄',
  [['person','員工'],['delta','調整'],['reason','原因'],['at','時間（台灣）']],adjust):
  table([app.mode==='demo'?'員工':'員工編號','調整','原因','時間'],adjust.map(tr));
 let tool='<div class="toolbar"><div class="field"><label for="monthPicker">選擇月份</label><input id="monthPicker" type="month" class="filter" value="'+esc(month)+'"></div>'+
 '<button class="btn" data-action="monthPreview" '+(app.busy||period.kind==='invalid'?'disabled':'')+'>'+
 (previewState?.kind==='loading'?'試算中…':previewState?.kind==='error'?'重試月度試算':'試算所選月份工時')+'</button>'+
 (period.kind==='open'&&r?'<button class="btn primary" data-action="monthClose">確認鎖定月結</button>':'')+
 '<button class="btn" data-action="monthExport" '+(!r||['loading','error','invalid'].includes(period.kind)?'disabled':'')+'>匯出'+wfMonthExportSource(closure).label+' CSV</button></div>';
 const previewNotice=previewState?.kind==='loading'?'正在試算所選月份。':
  previewState?.kind==='error'?(closure?'試算失敗。下方仍為既有月結快照。':'試算失敗。前次試算已撤下，請重試。'):'';
 $('appContent').innerHTML=panel('月度工時與假勤彙整',tool+
 (previewNotice?'<p class="muted" role="status">'+previewNotice+'</p>':'')+
 (wfPeriodExportFlight===period?'<p class="muted" role="status">正在準備月結更正 CSV…</p>':'')+
 '<div class="notice warning">這是以打卡事件配對和班表計算的行政試算；未涵蓋全部法定工時、補休及薪資規則，不可直接用來發放薪資。</div>'+
 (closure?'<p><span class="chip approved">已鎖定</span>　'+esc(taiStamp(closure.closed_at))+'，已鎖定紀錄不會被覆寫。</p>':'<p class="muted" role="status">'+esc({open:'目前未月結；請先試算並處理異常。',loading:'正在確認所選月份的月結狀態…',
  forbidden:'此角色無權查看月結狀態；試算不是月結紀錄。',invalid:'請選擇有效月份。',error:'無法確認月結狀態；請重試。'}[period.kind])+
  '</p>'+(period.kind==='error'?'<button class="btn" data-action="monthReadRetry">重試月結查詢</button>':''))+
 table(['員工','編號','排定時數','觀察工時','核准請假','未完成事件','預估成本'],rows))+
 (closure?panel('月結追溯更正',period.adjustments===null?
  '<p class="muted">無法取得完整更正資料，未開放匯出或新增。請重新查詢。</p><button class="btn" data-action="monthReadRetry">重試月結查詢</button>':
  adjustList+trialNotice,
  period.adjustments===null?'':(app.mode==='real'||trial?.people?.length?
   '<button class="btn small" data-action="newAdjustment" data-id="'+esc(closure.id)+'">＋ 新增調整單</button>':'')+
  (app.mode==='real'?'<button class="btn small" data-action="monthAdjustmentExport" ' +(wfPeriodExportFlight===period?'disabled':'')+'>匯出月結更正 CSV</button><p class="muted">CSV 僅含月份、員工編號、調整分鐘及時間，不含原因或操作者。</p>':
   trial?.rows?.length?'<button type="button" class="btn small" data-action="monthAdjustmentExport">匯出試用更正 CSV</button>':'')):'');
}
const extraNames=new Set(['department','template','requirement','availability','branch_gps',
 'assign_department','employee_status','withdraw','notify_read','month_report',
 'month_close','period_adjustment','copy_week','trial_copy_week','trial_availability_decide','trial_leave_cancel','trial_leave_amendment']);
function wfAvailabilityReceipt(result,tenant,payload){
 const row=Array.isArray(result)&&result.length===1?result[0]:null;
 return !(!row||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(row.id||''))||
       row.tenant_id!==tenant||row.member_id!==payload.member_id||row.status!=='pending'||
       row.available!==payload.available||Date.parse(row.starts_at)!==Date.parse(payload.starts_at)||
       Date.parse(row.ends_at)!==Date.parse(payload.ends_at));
}
function wfPeriodAdjustmentPayload(data){
 const input=String(data.minutes_delta??'').trim(),minutes=Number(input);
 const reason=String(data.reason??'').trim(),length=Array.from(reason).length;
 if(!/^-?\d+$/.test(input)||!Number.isSafeInteger(minutes)||minutes===0||Math.abs(minutes)>43200)
  throw Error('請輸入正負 43,200 以內且非零的整數分鐘。');
 if(length<3||length>500)throw Error('更正原因請填寫 3 至 500 字。');
 return {...data,minutes_delta:minutes,reason};
}
function wfAssertPeriodAdjustmentReceipt(result,closure){
 const id=result?.adjustment_id;
 if(result?.closure_id!==closure||typeof id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)||
    id==='00000000-0000-0000-0000-000000000000')
  throw Error('無法確認月結更正已儲存，請先重新查詢原月份，不要直接重送。');
}
const baseAction=action;
action=async function(name,data,submitForm=null){
 if(!extraNames.has(name))return baseAction(name,data,submitForm);
 if(name==='trial_attendance_scan'&&!wfCanTrialPunctualityScan())throw Error('只能從企業公開試用掃描出勤異常。');
 if(name==='trial_leave_amendment'&&!wfCanTrialLeaveAmendment(data.decision))throw Error('此功能僅在公開員工試用版提供。');
 if(name==='trial_copy_week'&&!wfCanTrialCopyWeek())throw Error('只能在企業公開試用使用週複製。');
 if((name.startsWith('trial_cover_')||['trial_availability_decide','trial_leave_cancel'].includes(name))&&!wfIsEmployeeTrial())
  throw Error('此功能僅在公開員工試用版提供。');
 if(app.busy)throw Error('上一個操作仍在處理中，請勿重複送出');
 if(name==='requirement'&&app.mode==='real')return wfSubmitStaffingRequirement(data,submitForm);
 if(name==='attendance_explain'&&app.mode==='real')return wfSubmitAnomalyExplanation(data,submitForm);
 if(name==='attendance_resolve'&&app.mode==='demo')return wfSubmitTrialAttendanceResolution(data,submitForm);
 if(name==='availability'){
  if(app.mode==='real'&&(!data.member_id||data.member_id!==wfAvailabilitySelf()?.id))
   throw Error('登入或在職身分已變更，請重新開啟可排班時段表單');
  const window=wfAvailabilityWindow(data.starts_at,data.ends_at);
  if(window.error)throw Error(window.error);
 }
 if(name==='swap_create'&&!wfSwapOptions().targets(data.source_shift_id).some(s=>s.id===data.target_shift_id))
  throw Error('班次已變更，請重新選擇本人和另一位在職員工尚未開始的班次');
 if(name==='assign_branch')wfValidateBranchSupport(data);
 if(name==='department')data=wfDepartmentConfig(data,app.data?.branches,app.mode==='demo'?null:app.tenantId);
 const gpsConfig=name==='branch_gps'?wfBranchGpsConfig(data):null;
 if(gpsConfig?.error)throw Error(gpsConfig.error.message);
 if(app.mode==='demo'&&['attendance_rule','branch_gps'].includes(name))return wfTrialSave(name,data,gpsConfig);
 if(name==='schedule_rules')data=wfScheduleRuleConfig(data);
 if(name==='requirement')wfStaffingRequirementConfig(data); // Preserve existing validation in preview mode.
 const templateConfig=name==='template'?wfShiftTemplateConfig(data):null;
 if(templateConfig?.error)throw Error(templateConfig.error.message);
 if(name==='leave_policy')wfCheckLeavePolicyEditor(data);
 if(name==='leave_grant'&&!wfLeaveGrantEditors.get($('overlay').querySelector('form[data-form="leave_grant"]'))?.(data))
  throw Error('請重新確認員工、假別和年度，並輸入本次核定總時數。');
 if(name==='leave_grant'&&app.mode==='real')return wfSubmitLeaveGrant(data,submitForm);
 if(name==='assign_department')wfCheckMemberDepartment(data.member_id,data.department_id);
 if(name==='period_adjustment'){
  const p=wfPeriodState();
  if(p.kind!=='closed'||p.closure.id!==data.closure_id||!Array.isArray(p.adjustments)||
    wfPeriodFormScope!==[wfWorkspaceScope(),app.monthSelected,p.closure.id].join('|'))throw Error('月結或企業已變更，請重新開啟更正表單');
  data=wfPeriodAdjustmentPayload(data);
 }
 if(name==='attendance_resolve'&&app.mode==='real'&&(!wfAttendanceCaseForm||!manager()||
   wfAttendanceCaseForm.result!==wfAttendanceResult()||wfAttendanceCaseForm.id!==data.id||
   !wfAttendanceCaseItems().some(x=>x.id===data.id&&x.status==='open')))
  throw Error('案件或查詢範圍已變更，請重新開啟結案表單');
 const monthScope=name==='month_report'?wfWorkspaceScope():null;
 const monthRun=monthScope?{scope:monthScope,role:role(),month:data.year+'-'+String(data.month).padStart(2,'0'),kind:'loading'}:null;
 const stillMonth=()=>monthRun&&app.tab==='periods'&&wfMonthPreviewState()===monthRun;
 const staleMonth=()=>monthScope&&monthScope!==wfWorkspaceScope();
 const swapCreateScope=name==='swap_create'&&app.mode==='real'?wfWorkspaceScope():null;
 const staleSwapCreate=()=>swapCreateScope!==null&&swapCreateScope!==wfWorkspaceScope();
 const moveScope=name==='shift_move'?wfWorkspaceScope():null;
 const staleMove=()=>moveScope&&moveScope!==wfWorkspaceScope();
 const withdrawScope=name==='withdraw'&&app.mode==='real'?wfWorkspaceScope():null;
 const staleWithdraw=()=>withdrawScope!==null&&withdrawScope!==wfWorkspaceScope();
 const availabilityScope=name==='availability'&&app.mode==='real'?wfWorkspaceScope():null;
 const assignmentScope=['assign_branch','assign_department'].includes(name)&&app.mode==='real'?wfWorkspaceScope():null;
 const staleAssignment=()=>assignmentScope!==null&&(assignmentScope!==wfWorkspaceScope()||!manager());
 const staleAvailabilityScope=()=>availabilityScope!==null&&availabilityScope!==wfWorkspaceScope();
 const staleAvailabilityForm=()=>availabilityScope!==null&&submitForm&&
  (!submitForm.isConnected||$('overlay').querySelector('form')!==submitForm);
 const availabilityUnconfirmed=()=>Object.assign(
  Error('無法確認可排班時段是否已送出，請先查看待審紀錄，不要直接重送。'),{code:'availability_unconfirmed'});
 const resumeWorkspace=()=>{app.busy=false;app.reloadQueued=false;return reload(true);};
 app.busy=true;
 try{
  if(monthRun){
   // A current preview is only usable until another recalculation starts.
   app.monthPreview=null;app.monthPreviewRun=monthRun;
   if(stillMonth())render();
  }
  let result;
  if(app.mode==='demo'){result=await demo(name,data);}
  else{
   if(!app.token||!app.tenantId)throw Error('請先完成企業登入');
   const tenant_id=app.tenantId;
   const rpc=(fn,values)=>call('/rest/v1/rpc/'+fn,'POST',values,app.token);
   const insert=(table,values)=>call('/rest/v1/'+table,'POST',{tenant_id,...values},app.token);
   const patch=(table,id,values)=>call('/rest/v1/'+table+'?tenant_id=eq.'+encodeURIComponent(tenant_id)+'&id=eq.'+encodeURIComponent(id),'PATCH',values,app.token);
   if(name==='department'){
    result=await insert('wm_departments',data);
    if(!wfDepartmentReceipt(result,tenant_id,data))
     throw Error('無法確認部門已建立，請先重新查詢，不要直接重送。');
   }
   else if(name==='template'){
    result=await insert('wm_shift_templates',templateConfig.values);
    if(!wfShiftTemplateReceipt(result,tenant_id,templateConfig.values))
     throw Error('班型範本的儲存結果無法確認，請先重新查詢，不要直接重送。');
   }
   else if(name==='assign_department'){
    const member=data.member_id,department=data.department_id||null;
    const uncertain=()=>Error('無法確認部門指派已儲存，請先查詢原員工資料，不要直接重送。');
    try{result=await patch('wm_members',member,{department_id:department});}
    catch(error){
     if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
     throw error;
    }
    if(staleAssignment())return resumeWorkspace();
    if(!wfMemberDepartmentReceipt(result,tenant_id,member,department))throw uncertain();
   }
   else if(name==='employee_status')result=await patch('wm_members',data.member_id,{status:data.status});
   else if(name==='branch_gps')result=await patch('wm_branches',data.branch_id,gpsConfig.values);
   else if(name==='withdraw')result=await wfWithdrawRequestReceipt(data.id,withdrawScope,()=>rpc('wm_withdraw_request',{p_request:data.id}));
   else if(name==='month_report')result=await rpc('wm_month_report',{p_tenant:tenant_id,p_year:Number(data.year),p_month:Number(data.month)});
   else if(name==='month_close')result=await rpc('wm_close_month',{p_tenant:tenant_id,p_year:Number(data.year),p_month:Number(data.month)});
   else if(name==='period_adjustment'){
    result=await rpc('wm_adjust_closed_month',{p_close_id:data.closure_id,p_member_id:data.member_id,p_minutes:data.minutes_delta,p_reason:data.reason});
    wfAssertPeriodAdjustmentReceipt(result,data.closure_id);
   }
   else if(name==='copy_week')result=await rpc('wm_copy_week',{p_tenant:tenant_id,p_week_start:data.week_start});
   else if(name==='employee_import')result=await rpc('wm_import_employees',{p_tenant:tenant_id,p_rows:data.rows});
   else if(name==='auto_draft')result=await rpc('wm_insert_draft_schedule',{p_tenant:tenant_id,p_assignments:data.assignments});
   else if(name==='leave_policy')result=await rpc('wm_save_leave_policy',{
    p_tenant:tenant_id,p_kind:data.leave_kind,p_label:data.label,p_effective:data.effective_from,
    p_basis:data.yearly_basis,p_needs_balance:data.balance_required==='true',
    p_carryover:Number(data.carryover_hours),p_levels:Number(data.approval_levels),
    p_document:data.requires_document==='true',p_active:data.is_active==='true'});
   else if(name==='attendance_scan')result=await rpc('wm_scan_attendance',{
    p_tenant:tenant_id,p_from:data.from,p_to:data.through});
   else if(name==='attendance_resolve'){
    const form=wfAttendanceCaseForm,user=app.user?.id,acting=role();
    const check=()=>{if(wfAttendanceCaseForm!==form||wfAttendanceResult()!==form.result||!manager())
     throw Error('案件或查詢範圍已變更，請重新開啟結案表單');};
    await wfVerifyScopedScheduleRole(tenant_id,user,acting,check,'異常結案');
    const q=new URLSearchParams({select:'id,tenant_id,status',tenant_id:'eq.'+tenant_id,id:'eq.'+data.id,status:'eq.open',limit:'2'});
    const visible=await query('wm_attendance_anomalies',q.toString());check();
    if(!Array.isArray(visible)||visible.length!==1||visible[0].id!==data.id||
       visible[0].tenant_id!==tenant_id||visible[0].status!=='open')throw Error('無法確認此案件仍可結案');
    result=await wfCloseAttendanceCase(rpc,data.id,data.note);
   }
   else if(name==='assign_branch')result=await wfConfirmBranchAssignment(rpc,query,tenant_id,data,staleAssignment);
   else if(name==='schedule_rules'){
    result=await rpc('wm_save_schedule_rules',{p_tenant:tenant_id,p_effective:data.effective_from,
     p_min_rest:data.min_rest_minutes,p_max_shift:data.max_shift_minutes,p_max_week:data.max_week_minutes});
    if(result?.saved!==true||result.effective_from!==data.effective_from)
     throw Error('無法確認排班規則已儲存，請重新查詢該生效日，不要直接重送。');
   }
   else if(name==='attendance_rule'){
    const values=wfAttendanceRulePayload(data);
    result=await rpc('wm_save_attendance_rule',{
     p_tenant:tenant_id,p_grace:values.grace_minutes,p_sla:values.anomaly_sla_hours,
     p_quiet_from:values.quiet_from,p_quiet_until:values.quiet_until});
    if(result?.saved!==true)throw Error('無法確認出勤規則已儲存。請先重新查詢目前規則，再決定是否重送。');
   }
   else if(name==='swap_create')result=await wfConfirmCreatedSwap(rpc,query,tenant_id,data,staleSwapCreate);
   else if(name==='swap_accept'||name==='swap_review')result=await wfConfirmSwapDecision(rpc,name,data);
   else if(name==='shift_move'){
    result=await call('/rest/v1/rpc/wm_move_shift','POST',{p_tenant:tenant_id,p_shift:data.id,p_start:data.starts_at},app.token,false);
    if(result?.id!==data.id||Date.parse(result?.starts_at)!==Date.parse(data.starts_at)||
      Date.parse(result?.ends_at)!==Date.parse(data.expected_end))
     throw Object.assign(Error('改期已送出，但回傳時間與預覽不符。請重新整理確認結果，不要直接重送。'),{code:'shift_move_unconfirmed'});
   }
   else if(name==='availability'){
    const payload={member_id:data.member_id,starts_at:data.starts_at,ends_at:data.ends_at,available:data.available===true||data.available==='true',note:data.note||''};
    try{result=await insert('wm_availability',payload);}
    catch(error){
     if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw availabilityUnconfirmed();
     throw error;
    }
    if(!wfAvailabilityReceipt(result,tenant_id,payload))throw availabilityUnconfirmed();
   }
  }
  if(staleMonth()||staleMove()||staleAvailabilityScope()||staleAssignment()||staleWithdraw()||staleSwapCreate())return resumeWorkspace();
  if(staleAvailabilityForm()){app.busy=false;if(app.reloadQueued)return resumeWorkspace();return;}
  if(monthScope){
   app.busy=false;
   if(!wfMonthSummaryMatches(result,app.tenantId,Number(data.year),Number(data.month),app.mode==='real'))
    throw Error('月度試算回傳的企業、月份或員工明細不符，未顯示結果');
   const shown=stillMonth()?{scope:monthScope,role:monthRun.role,result}:null;
   if(shown)app.monthPreview=shown;
   if(app.monthPreviewRun===monthRun)app.monthPreviewRun=null;
   if(app.reloadQueued)await resumeWorkspace();
   else if(app.tab==='periods')render();
   if(shown&&app.monthPreview===shown&&!staleMonth()&&app.monthSelected===monthRun.month)banner('所選月份工時試算完成');
   return result;
  }
  const copied=['copy_week','trial_copy_week'].includes(name)?wfCopyWeekMessage(result):'';
  app.busy=false;if(withdrawScope===null)closeModal();
  if(['attendance_resolve','attendance_explain'].includes(name)){wfAttendanceCaseSearch=null;wfAttendanceCaseForm=null;}
  if(name!=='notify_read')app.autoSuggestions=null;
  if(name==='month_close')app.monthPreview=null;
  await reload(true);if(!staleMove()&&!staleAvailabilityScope()&&!staleAssignment()&&!staleWithdraw()&&!staleSwapCreate()&&(withdrawScope===null||app.tab==='requests')&&
   !(availabilityScope!==null&&submitForm&&$('overlay').querySelector('form'))&&
   !['employee_import','auto_draft'].includes(name))banner(copied||'已儲存');
  return result;
 }catch(e){
  if(staleMonth()||staleMove()||staleAvailabilityScope()||staleAssignment()||staleWithdraw()||staleSwapCreate())return resumeWorkspace();
  if(staleAvailabilityForm()){app.busy=false;if(app.reloadQueued)return resumeWorkspace();return;}
  app.busy=false;
  if(monthRun){
   const current=stillMonth();
   if(current)monthRun.kind='error';
   else if(app.monthPreviewRun===monthRun)app.monthPreviewRun=null;
   if(app.reloadQueued)await resumeWorkspace();
   else if(app.tab==='periods')render();
   if(!current)return;
  }else if(!['shift_move','trial_availability_decide','trial_leave_cancel'].includes(name))banner(e.message,true);
  throw e;
 }
};
async function wfConfirmCreatedSwap(rpc,query,tenant,data,stale){
 const uncertain=()=>Object.assign(Error('無法確認換班申請已送出。請先查看申請紀錄，不要直接重送。'),{code:'request_unconfirmed'});
 const source=data.source_shift_id,target=data.target_shift_id;
 let receipt;
 try{receipt=await rpc('wm_create_swap',{p_source:source,p_target:target,p_reason:data.reason||''});}
 catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 const id=receipt?.request_id;
 if(stale()||typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||
    receipt.status!=='pending')throw uncertain();
 const filter=new URLSearchParams({select:'id,tenant_id,kind,source_shift_id,target_shift_id',
  id:'eq.'+id,tenant_id:'eq.'+tenant,limit:'2'});
 let rows;
 try{rows=await query('wm_requests',filter.toString());}catch{throw uncertain();}
 const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 if(stale()||row?.id!==id||row.tenant_id!==tenant||row.kind!=='swap'||
    row.source_shift_id!==source||row.target_shift_id!==target)throw uncertain();
 return receipt;
}
async function wfConfirmSwapDecision(rpc,name,data){
 const consent=name==='swap_accept',field=consent?'accepted':'approved';
 const decision=data[field];
 if(typeof data.id!=='string'||!data.id.trim()||typeof decision!=='boolean')
  throw Error('無法辨識這筆換班決定。');
 const uncertain=()=>Error('無法確認換班決定已儲存。請先重新查詢原申請，不要直接重送。');
 let receipt;
 try{
  receipt=await rpc(consent?'wm_consent_swap':'wm_review_swap',
   {p_request:data.id,['p_'+field]:decision});
 }catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 if(receipt?.id!==data.id||receipt[field]!==decision)throw uncertain();
 return receipt;
}
async function wfCloseAttendanceCase(rpc,id,note){
 const uncertain=()=>Error('無法確認出勤異常已結案。請先重新查詢原案件，不要直接重送。');
 let result;
 try{result=await rpc('wm_resolve_attendance_anomaly',{p_id:id,p_note:note});}
 catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 if(!result||result.id!==id||result.status!=='resolved')throw uncertain();
 return result;
}
function showExtraForm(title,name,fields,submit){openModal(title,modalForm(name,fields,submit));}
function wfAvailabilitySelf(){
 const user=app.user?.id,tenant=app.tenantId;
 if(!user||!tenant)return null;
 const matches=(app.data?.members||[]).filter(m=>m.user_id===user&&m.tenant_id===tenant&&m.status==='active');
 return matches.length===1&&matches[0].id?matches[0]:null;
}
function wfAvailabilityWindow(startsAt,endsAt){
 const start=Date.parse(startsAt),end=Date.parse(endsAt);
 if(!Number.isFinite(start)||!Number.isFinite(end))return {error:'請填寫完整的開始與結束日期及時間。'};
 if(end<=start)return {error:'結束時間必須晚於開始。若跨午夜，請將結束日期改為隔天。'};
 const minutes=Math.round((end-start)/60000),hours=Math.floor(minutes/60),rest=minutes%60;
 const span=(hours?hours+' 小時':'')+(hours&&rest?' ':'')+(rest||!hours?rest+' 分鐘':'');
 const crossed=taiDay(startsAt)!==taiDay(endsAt);
 return {minutes,summary:'台灣時間：'+(crossed?'跨日，':'同日，')+'共 '+span};
}
function wfTrialAvailabilityCutoff(policy,startsAt,now=Date.now()){
 const hours=policy?.cutoff_hours??0;
 if(!Number.isInteger(hours)||hours<0||hours>336)return {error:'無法確認試用截止時間，請重新載入。'};
 const start=Date.parse(startsAt),instruction='試用規則：開始前須超過 '+hours+' 小時送出。';
 if(!Number.isFinite(start))return {error:'請填寫有效的開始時間。',instruction};
 if(start<=now+hours*3600000)return {error:'已超過試用企業的 '+hours+' 小時提交截止時間，請改選較晚的時段。',instruction};
 return {error:null,instruction};
}
function showAvailability(){
 const selected=app.tab==='schedule'?(wfScheduleMonthFocus()||app.date):'';
 const day=wfValidWeeklyDate(selected)?selected:today();
 const self=app.mode==='real'?wfAvailabilitySelf():null;
 const trial=app.mode==='demo'&&wfIsEmployeeTrial();
 if(app.mode==='real'&&!self)throw Error('目前企業沒有可確認的在職本人帳號，無法提供可排班時段');
 showExtraForm('提供可排班時段','availability',[
  {name:'member_id',label:'員工',html:(trial?wfTrialEmployee():self)?'<select id="member_id" name="member_id" required><option value="'+
   esc((trial?wfTrialEmployee():self).id)+'">'+esc((trial?wfTrialEmployee():self).display_name||'本人')+'</option></select>':memberFilter(getSelected())},
  {name:'available',label:'狀態',html:selectField('available','<option value="true">可上班</option><option value="false">不可上班／排休</option>')},
  {name:'starts_at',label:'開始',html:input('starts_at','datetime-local',day+'T09:00','required aria-describedby="wfAvailabilityWindow"')},
  {name:'ends_at',label:'結束',html:input('ends_at','datetime-local',day+'T18:00','required aria-describedby="wfAvailabilityWindow"')+
   '<p id="wfAvailabilityWindow" class="muted" role="status"></p>'},
  {name:'note',label:'備註',wide:true,html:'<input id="note" name="note" maxlength="200">'}
 ],'送出時段');
 const form=$('overlay').querySelector('form[data-form="availability"]');
 const start=form.elements.starts_at,end=form.elements.ends_at;
 const submit=form.querySelector('button[type="submit"]'),hint=form.querySelector('#wfAvailabilityWindow');
 const instant=field=>{try{return tzIso(field.value);}catch{return '';}};
 const update=()=>{
  const from=instant(start),window=wfAvailabilityWindow(from,instant(end));
  const cutoff=trial?wfTrialAvailabilityCutoff(app.data?.availabilityPolicy,from):null;
  hint.textContent=window.error||cutoff?.error||[window.summary,cutoff?.instruction,trial?'送出後由主管審核；此時段不會改動已發布班表':''].filter(Boolean).join('。');
  submit.disabled=!!(window.error||cutoff?.error);
 };
 for(const field of [start,end])for(const event of ['input','change'])field.addEventListener(event,update);
 update();
}
function wfShiftTemplateReceipt(result,tenant,values){
 const row=Array.isArray(result)&&result.length===1?result[0]:null;
 const minutes=value=>typeof value==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9](?::00)?$/.test(value)?value.slice(0,5):null;
 const clock=(stored,entered)=>minutes(entered)!==null&&minutes(stored)===minutes(entered);
 return !!row&&typeof row.id==='string'&&row.id.trim()!==''&&row.tenant_id===tenant&&
  row.name===values.name&&clock(row.starts_local,values.starts_local)&&
  clock(row.ends_local,values.ends_local)&&row.break_minutes===values.break_minutes;
}
function wfShiftTemplateConfig(data){
 const minute=value=>{
  const m=/^([01][0-9]|2[0-3]):([0-5][0-9])(?::00)?$/.exec(String(value??''));
  return m?Number(m[1])*60+Number(m[2]):null;
 };
 const start=minute(data.starts_local),end=minute(data.ends_local),break_minutes=Number(data.break_minutes||0);
 const invalid=(field,message)=>({error:{field,message}});
 const name=String(data.name??'').trim();
 if(!name||Array.from(name).length>80)return invalid('name','請輸入班型名稱'+(name?'，最多 80 個字':'')+'。');
 if(start===null||end===null)return invalid(start===null?'starts_local':'ends_local','請填寫有效的開始與結束時間。');
 // The existing template application interprets an end at or before start as the next day.
 const duration=end+(end<=start?24*60:0)-start;
 if(!Number.isInteger(break_minutes)||break_minutes<0||break_minutes>240)
  return invalid('break_minutes','休息時間須為 0 到 240 分鐘的整數。');
 if(break_minutes>=duration)
  return invalid('break_minutes','休息時間須短於班型長度（'+duration+' 分鐘）。');
 return {values:{name,starts_local:data.starts_local,ends_local:data.ends_local,break_minutes}};
}
function showTemplate(){
 showExtraForm('建立班型範本','template',[
  {name:'name',label:'班型名稱',html:input('name','text',app.mode==='demo'?'示範班型':'','maxlength="80" aria-describedby="wfTemplateDurationHint"')},
  {name:'break_minutes',label:'休息分鐘',html:input('break_minutes','number','60','min="0" max="240" step="1" aria-describedby="wfTemplateDurationHint"')},
  {name:'starts_local',label:'開始時間',html:input('starts_local','time','09:00','required aria-describedby="wfTemplateDurationHint"')},
  {name:'ends_local',label:'結束時間',html:input('ends_local','time','18:00','required aria-describedby="wfTemplateDurationHint"')+
   '<p class="muted" id="wfTemplateDurationHint" role="status"></p>'}
 ],'儲存班型');
 const start=$('starts_local'),end=$('ends_local'),pause=$('break_minutes'),hint=$('wfTemplateDurationHint');
 const name=$('name'),fields=[name,start,end,pause];
 const update=()=>{
  const {error}=wfShiftTemplateConfig({name:name.value,starts_local:start.value,ends_local:end.value,break_minutes:pause.value});
  for(const field of fields)field.setCustomValidity(error?.field===field.name?error.message:'');
  hint.textContent=error?.message||'';
 };
 for(const field of fields){
  for(const event of ['input','change'])field.addEventListener(event,update);
  field.addEventListener('invalid',event=>{update();if(hint.textContent)event.preventDefault();});
 }
 update();
}
function wfStaffingEndLabel(start,end){
 const time=/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?$/;
 if(!time.test(start)||!time.test(end))return '';
 const seconds=clock=>{const [h,m,s='0']=clock.split(':');return Number(h)*3600+Number(m)*60+Number(s);};
 const from=seconds(start),to=seconds(end);
 return to===from?'（翌日結束，共 24 小時）':to<from?'（翌日結束）':'';
}
function wfScheduleRuleConfig(data){
 const day=data.effective_from;
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day.startsWith('0000-')||
    !Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)
  throw Error('請輸入有效的排班規則生效日');
 const minutes=(key,limit)=>{
  const raw=data[key];
  if((typeof raw!=='number'&&typeof raw!=='string')||!/^\d+$/.test(String(raw).trim())||Number(raw)>limit)
   throw Error('請填寫正確的排班規則分鐘數；不限制請明確填 0');
  return Number(raw);
 };
 return {effective_from:day,min_rest_minutes:minutes('min_rest_minutes',1440),
  max_shift_minutes:minutes('max_shift_minutes',1440),max_week_minutes:minutes('max_week_minutes',10080)};
}
function wfStaffingRequirementConfig(data){
 const clock=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
 const branch=String(data.branch_id??'').trim();
 const weekday=String(data.weekday??'');
 const count=String(data.needed??'');
 if(!branch||!/^[0-6]$/.test(weekday))throw Error('請選擇門市與星期。');
 if(!clock.test(data.starts_local)||!clock.test(data.ends_local))throw Error('請輸入有效的開始與結束時間。');
 if(!/^\d{1,3}$/.test(count)||Number(count)<1||Number(count)>100)throw Error('最低人數須為 1 到 100 的整數。');
 return {branch_id:branch,weekday:Number(weekday),starts_local:data.starts_local,ends_local:data.ends_local,needed:Number(count)};
}
const wfStaffingRequirementForms=new WeakMap();
const wfStaffingRequirementUnconfirmed='無法確認最低人力需求是否已儲存，請重新載入原門市設定，不要直接重送。';
async function wfReadStaffingRequirementWrite(body,send){
 const uncertain=()=>Object.assign(Error(wfStaffingRequirementUnconfirmed),{code:'staffing_requirement_unconfirmed'});
 let rows;
 try{rows=await send(body);}catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 const sameTime=(returned,value)=>returned===value||returned===value+':00'||/^0+$/.test(
  typeof returned==='string'&&returned.startsWith(value+':00.')?returned.slice(value.length+4):'');
 if(typeof row?.id!=='string'||!row.id.trim()||row.tenant_id!==body.tenant_id||
    row.branch_id!==body.branch_id||row.weekday!==body.weekday||row.needed!==body.needed||
    !sameTime(row.starts_local,body.starts_local)||!sameTime(row.ends_local,body.ends_local))throw uncertain();
 return row;
}
async function wfSubmitStaffingRequirement(data,form){
 const scope=wfWorkspaceScope(),actor=role(),snapshot=app.data,token=app.token;
 const current=()=>scope===wfWorkspaceScope()&&app.tab==='schedule'&&role()===actor&&wfCanEditSchedule();
 const origin=()=>current()&&form?.isConnected&&$('overlay').querySelector('form[data-form="requirement"]')===form;
 if(!token||wfStaffingRequirementForms.get(form)!==scope||!origin())throw Error('企業或排班權限已變更，請重新開啟設定');
 const values=wfStaffingRequirementConfig(data);
 if(!app.data?.branches?.some(b=>b.id===values.branch_id&&b.tenant_id===app.tenantId))throw Error('門市已變更，請重新選擇');
 const body={tenant_id:app.tenantId,...values};
 app.busy=true;
 let receipt;
 try{receipt=await wfReadStaffingRequirementWrite(body,payload=>call('/rest/v1/wm_staffing_requirements','POST',payload,token,false));}
 catch(error){if(origin())throw error;}
 finally{
  app.busy=false;
  if(!origin()&&app.reloadQueued){app.reloadQueued=false;await reload(true);}
 }
 if(!receipt||!origin())return receipt;
 closeModal();app.reloadQueued=false;
 try{await reload(true);}catch{}finally{
  if(current()&&!$('overlay').querySelector('form'))
   banner(app.data!==snapshot?'最低人力需求已儲存':'最低人力需求已儲存，請重新載入核對。');
 }
 return receipt;
}
function showRequirement(){
 showExtraForm('設定分店最低人力需求','requirement',[
  {name:'branch_id',label:'門市',html:selectField('branch_id',options(app.data?.branches||[],b=>b.name))},
  {name:'weekday',label:'星期',html:selectField('weekday',Array.from({length:7},(_,i)=>'<option value="'+i+'">週'+['日','一','二','三','四','五','六'][i]+'</option>').join(''))},
  {name:'starts_local',label:'開始時間',html:input('starts_local','time','09:00','required')},
  {name:'ends_local',label:'結束時間',html:input('ends_local','time','18:00','required aria-describedby="wfRequirementWindow"')+
   '<p class="muted" id="wfRequirementWindow" role="status"></p>'},
  {name:'needed',label:'最低人數',html:input('needed','number','2','required min="1" max="100" step="1"'),wide:true}
 ],'儲存人力需求');
 const form=$('overlay').querySelector('form[data-form="requirement"]');
 if(app.mode==='real'&&form)wfStaffingRequirementForms.set(form,wfWorkspaceScope());
 const from=$('starts_local'),to=$('ends_local'),detail=$('wfRequirementWindow');
 const update=()=>{
  detail.textContent=from.value&&to.value&&from.validity.valid&&to.validity.valid
   ?'臺灣時間：'+from.value+' 至 '+to.value+(wfStaffingEndLabel(from.value,to.value)||'（同日結束）')
   :'請輸入開始及結束時間。';
 };
 for(const field of [from,to])for(const event of ['input','change'])field.addEventListener(event,update);
 update();
}
function wfDepartmentConfig(data,branches,tenant){
 const name=typeof data?.name==='string'?data.name.trim():'',branch_id=data?.branch_id;
 if(!name||name.length>80)throw Error('請輸入 1 至 80 字的部門名稱');
 if(typeof branch_id!=='string'||!branch_id||
    !(branches||[]).some(b=>b.id===branch_id&&(tenant===null||b.tenant_id===tenant)))
  throw Error('請重新選擇目前企業的門市');
 return {name,branch_id};
}
function wfDepartmentReceipt(result,tenant,expected){
 const row=Array.isArray(result)&&result.length===1?result[0]:null;
 return !!row&&typeof row.id==='string'&&row.id.trim()!==''&&row.tenant_id===tenant&&
  row.branch_id===expected.branch_id&&row.name===expected.name;
}
function showDepartment(){
 showExtraForm('新增部門','department',[
  {name:'name',label:'部門名稱',html:input('name','text','','maxlength="80"')},
  {name:'branch_id',label:'所屬分店',html:branchFilter()}
 ],'新增部門');
}
function wfMemberDepartmentReceipt(result,tenant,member,department){
 const row=Array.isArray(result)&&result.length===1?result[0]:null;
 return !!row&&row.id===member&&row.tenant_id===tenant&&row.department_id===department;
}
const wfChooseDepartment='__choose_department__';
function wfMemberDepartments(member){
 const all=app.data?.departments||[];
 return app.mode==='demo'?all:all.filter(d=>member.tenant_id===app.tenantId&&d.tenant_id===app.tenantId&&
  !!member.branch_id&&(d.branch_id===member.branch_id||d.cross_location===true));
}
function wfMemberDepartmentField(member,name){
 const choices=wfMemberDepartments(member),assigned=member.department_id||'';
 const unresolved=!!assigned&&!choices.some(d=>d.id===assigned);
 const prompt=unresolved?'<option value="'+wfChooseDepartment+'" selected disabled>原部門不屬於此門市或已不可用，請重新選擇</option>':'';
 return '<select id="'+name+'" name="'+name+'" aria-describedby="'+name+'-branch-note">'+prompt+
  '<option value="">不指定部門</option>'+options(choices,d=>d.name,assigned)+'</select>'+
  '<p class="muted" id="'+name+'-branch-note">'+(app.mode==='demo'?'選擇這位試用員工的部門。':
   '可選所屬據點及跨據點組織單位，跨店支援不改變所屬組織。')+'</p>';
}
function wfCheckMemberDepartment(memberId,departmentId){
 if(app.mode==='demo')return;
 const member=(app.data?.members||[]).find(m=>m.id===memberId&&m.tenant_id===app.tenantId);
 if(!member||typeof departmentId!=='string'||(departmentId&&!wfMemberDepartments(member).some(d=>d.id===departmentId)))
  throw Error('請選擇這位員工所屬據點或跨據點組織單位，或不指定單位。');
}
function wfBindMemberOrganizationChoices(form,departmentName){
 const choices=[form.elements.namedItem(departmentName),form.elements.namedItem('p_reports_to')].filter(Boolean);
 const submit=form.querySelector('[type="submit"]');
 const update=()=>{submit.disabled=choices.some(select=>!select.selectedOptions[0]||select.selectedOptions[0].disabled);};
 for(const select of choices)select.addEventListener('change',update);
 update();
}
function showEmployeeSettings(id){
 const m=person(id);
 if(!m)return;
 showExtraForm('員工設定：'+m.display_name,'assign_department',[
  {name:'member_id',label:'員工',html:'<input id="member_id" name="member_id" type="hidden" value="'+esc(m.id)+'"><span>'+esc(m.display_name)+'</span>'},
  {name:'department_id',label:'所屬組織單位',html:wfMemberDepartmentField(m,'department_id')}
 ],'儲存部門');
 wfBindMemberOrganizationChoices($('department_id').form,'department_id');
}
function wfBranchGpsConfig(data){
 const gps_required=data.gps_required===true||data.gps_required==='true';
 const coordinate=value=>String(value??'').trim()===''?null:Number(value);
 const latitude=coordinate(data.latitude),longitude=coordinate(data.longitude),radius_m=Number(data.radius_m);
 const invalid=(field,message)=>({error:{field,message}});
 if(gps_required&&(latitude===null||longitude===null))
  return invalid(latitude===null?'latitude':'longitude','啟用強制定位前，請填寫門市的緯度與經度。');
 if((latitude===null)!==(longitude===null))
  return invalid(latitude===null?'latitude':'longitude','門市緯度與經度需一併填寫，或一併留空。');
 if(latitude!==null&&(!Number.isFinite(latitude)||latitude < -90||latitude > 90))
  return invalid('latitude','緯度須介於 −90 到 90 度。');
 if(longitude!==null&&(!Number.isFinite(longitude)||longitude < -180||longitude > 180))
  return invalid('longitude','經度須介於 −180 到 180 度。');
 if(!Number.isInteger(radius_m)||radius_m<30||radius_m>5000)
  return invalid('radius_m','允許半徑須為 30 到 5000 公尺的整數。');
 return {values:{gps_required,latitude,longitude,radius_m}};
}
function showGpsSettings(id){
 const b=branch(id);if(!b)return;
 showExtraForm('定位打卡規則：'+b.name,'branch_gps',[
  {name:'branch_id',label:'分店',html:'<input id="branch_id" name="branch_id" type="hidden" value="'+esc(b.id)+'"><span>'+esc(b.name)+'</span>'},
  {name:'gps_required',label:'強制定位',html:selectField('gps_required','<option value="false" '+(!b.gps_required?'selected':'')+'>否</option><option value="true" '+(b.gps_required?'selected':'')+'>是</option>')},
  {name:'wfGpsLocate',label:'門市位置',wide:true,html:'<button type="button" class="btn" id="wfGpsLocate">◎ 取得目前位置</button><p class="muted" id="wfGpsLocateStatus" role="status">'+(app.mode==='demo'?'試用定位只保留在此裝置，不會上傳。':'請在門市現場操作，允許瀏覽器定位後自動填入。')+'</p>'},
  {name:'latitude',label:'緯度',html:'<input id="latitude" name="latitude" type="number" min="-90" max="90" step="any" aria-describedby="wfGpsSettingsHint" value="'+esc(b.latitude??'')+'">'},
  {name:'longitude',label:'經度',html:'<input id="longitude" name="longitude" type="number" min="-180" max="180" step="any" aria-describedby="wfGpsSettingsHint" value="'+esc(b.longitude??'')+'">'},
  {name:'radius_m',label:'半徑（公尺）',html:input('radius_m','number',b.radius_m??200,'min="30" max="5000" step="1" required aria-describedby="wfGpsSettingsHint"')+
   '<p class="muted" id="wfGpsSettingsHint" role="status"></p>',wide:true}
 ],'儲存打卡規則');
 const toggle=$('gps_required'),latitude=$('latitude'),longitude=$('longitude'),radius=$('radius_m'),hint=$('wfGpsSettingsHint');
 const fields=[latitude,longitude,radius];
 const update=()=>{
  const required=toggle.value==='true';
  latitude.required=longitude.required=required;
  const {error}=wfBranchGpsConfig({gps_required:required,latitude:latitude.value,longitude:longitude.value,radius_m:radius.value});
  for(const field of fields)field.setCustomValidity(error?.field===field.name?error.message:'');
  hint.textContent=error?.message||'';
 };
 for(const field of [toggle,...fields])for(const event of ['input','change'])field.addEventListener(event,update);
 // The inline message announces the same issue without obscuring either coordinate.
 for(const field of fields)field.addEventListener('invalid',event=>{update();if(hint.textContent)event.preventDefault();});
 const scope=wfWorkspaceScope();
 let coordinateRevision=0;
 for(const field of [latitude,longitude])for(const event of ['input','change'])field.addEventListener(event,()=>coordinateRevision++);
 const locate=$('wfGpsLocate'),status=$('wfGpsLocateStatus'),form=locate.closest('form');
 locate.addEventListener('click',()=>{
  if(!navigator.geolocation){status.textContent='此瀏覽器不支援定位，請手動輸入。';return;}
  if(locate.disabled)return;
  const requestedRevision=coordinateRevision;
  locate.disabled=true;status.textContent='正在取得位置，請允許瀏覽器使用定位…';
  const active=()=>scope===wfWorkspaceScope()&&form.isConnected&&$('wfGpsLocate')===locate;
  navigator.geolocation.getCurrentPosition(pos=>{
   if(!active())return;
   if(coordinateRevision!==requestedRevision){
    locate.disabled=false;status.textContent='已保留您手動填寫的座標；如要使用目前位置，請再按一次。';return;
   }
   latitude.value=String(pos.coords.latitude);longitude.value=String(pos.coords.longitude);update();
   status.textContent='已填入目前位置（估計誤差 '+Math.ceil(pos.coords.accuracy)+' 公尺）。請確認門市位置後再儲存。';
   locate.disabled=false;
  },error=>{
   if(!active())return;
   status.textContent=({1:'定位權限遭拒絕，請在瀏覽器網站設定允許位置存取後重試。',2:'目前無法取得位置，請確認裝置定位功能已開啟。',3:'定位逾時，請移至訊號較佳處重試。'})[error.code]||'定位失敗，仍可手動輸入。';
   locate.disabled=false;
  },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 });
 update();
}
let wfPeriodFormScope=null;
function showPeriodAdjustment(id){
 const trial=app.mode==='demo',live=trial?wfTrialRead():null;
 const eligible=trial?wfTrialLockedPeriodEvidence(live,app.monthSelected,id):null;
 const members=eligible?.people?.filter(m=>wfTrialPeriodCurrentMember(live,m))||[];
 if(trial&&(!wfAdminMode||app.tab!=='periods'||live?.tenant?.id!==app.tenantId||!members.length))
  throw Error('這個試用月結無可核對的原員工。');
 const choose=trial?selectField('member_id','<option value="">請選擇原月結員工</option>'+
  members.map(m=>'<option value="'+esc(m.member_id)+'">'+esc(m.name+'（'+m.employee_code+'）')+'</option>').join(''))+
  '<p class="muted">僅列原月結快照的員工。不會修改原月結、原始打卡或薪資。</p>':memberFilter(getSelected());
 wfPeriodFormScope=[wfWorkspaceScope(),app.monthSelected,id].join('|');
 showExtraForm('月結更正單','period_adjustment',[
  {name:'closure_id',label:trial?'試用鎖定月份':'月結 ID',html:trial?
   '<input name="closure_id" type="hidden" value="'+esc(id)+'"><span>'+esc(app.monthSelected)+'</span>':
   '<input id="closure_id" name="closure_id" value="'+esc(id)+'" readonly>'},
  {name:'member_id',label:'員工',html:choose},
  {name:'minutes_delta',label:'調整分鐘（可正可負，不可為零）',html:input('minutes_delta','number','30','min="-43200" max="43200"')},
  {name:'reason',label:'更正原因',wide:true,html:'<textarea id="reason" name="reason" minlength="3" maxlength="500" required></textarea>'}
 ],'確認新增更正');
}
function monthCsvExport(){
 const {month,period,closure,summary:source}=wfSelectedMonthSummary();
 if(!source||['loading','error','invalid'].includes(period.kind))return banner('請先試算月份並確認月結狀態',true);
 const proof=wfMonthExportSource(closure);
 const rows=[['員工','員工編號','排班分鐘','出勤分鐘','請假分鐘','未完成事件','成本預估','月份','資料來源','鎖定時間（台灣）'],
  ...source.rows.map(r=>[r.name,r.employee_code,wfMonthMinuteValue(r.scheduled_minutes),wfMonthMinuteValue(r.observed_minutes),wfMonthMinuteValue(r.leave_minutes),r.incomplete_count,wfMonthEstimatedCost(r),month,proof.label,proof.lockedAt])];
 const cell=v=>{let text=String(v??'');if(/^[\s]*[=+@\-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
 const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='LINE-Workforce-'+month+'-'+proof.suffix+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const wfInviteCreateFlights=new Set();
async function showInvite(memberId){
 if(app.mode==='demo')throw Error('邀請正式員工需使用企業帳號，試用版不能綁定真人身分');
 if(role()!=='owner')throw Error('只有企業擁有者可以邀請');
 const scope=wfWorkspaceScope(),tenant=app.tenantId,key=JSON.stringify([scope,memberId]);
 const current=()=>scope===wfWorkspaceScope()&&role()==='owner';
 if(wfInviteCreateFlights.has(key))return;
 wfInviteCreateFlights.add(key);
 try{
 const token=await call('/rest/v1/rpc/wm_create_invite','POST',
  {p_tenant:tenant,p_member:memberId},app.token);
 if(!current())return;
 if(typeof token!=='string'||!/^[0-9a-f]{48}$/.test(token))throw Error('無法確認邀請已建立，請先核對員工狀態，不要直接重送。');
 const href=wfEmployeeEntry({legacy_invite:token});
 openModal('員工一次性邀請','<p>此邀請七日內有效，且只能使用一次。請將連結交給指定員工，他登入自己的帳號後才可加入企業。</p>'+
 '<div class="field"><label>邀請網址</label><textarea readonly id="inviteUrl" rows="4">'+esc(href)+'</textarea></div>'+
 '<div class="modal-actions"><button class="btn primary" data-extra="copyInvite">複製邀請連結</button></div>');
 }catch(error){if(current())throw error;}
 finally{wfInviteCreateFlights.delete(key);}
}
const wfInviteAcceptFlights=new Set();
async function acceptPendingInvite(){
 const hash=location.hash,token=new URLSearchParams(hash.slice(1)).get('invite');
 if(!/^[0-9a-f]{48}$/.test(token||''))throw Error('無效的邀請憑證');
 if(!app.token){showAuth();return;}
 const scope=wfWorkspaceScope(),key=scope+'|'+token;
 const current=()=>wfWorkspaceScope()===scope&&location.hash===hash;
 if(wfInviteAcceptFlights.has(key))return;
 wfInviteAcceptFlights.add(key);
 try{
  let accepted;
  try{accepted=await call('/rest/v1/rpc/wm_accept_invite','POST',{p_token:token},app.token);}
  catch(error){if(current())throw error;return;}
  if(!current())return;
  const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)&&s!=='00000000-0000-0000-0000-000000000000';
  if(!uuid(accepted?.tenant_id)||!uuid(accepted?.member_id))
   throw Error('無法確認邀請結果，請先重新載入並查看企業清單，不要直接重送。');
  history.replaceState(null,'',location.pathname+location.search);
  wfWorkspaceGeneration++;
  app.attendanceDetail=null;app.attendanceDetailDraft=null;app.monthPreview=null;app.monthPreviewRun=null;
  app.data=null;app.focusMember='';app.mode='real';app.tenantId=accepted.tenant_id;
  const joinedScope=wfWorkspaceScope();
  $('appContent').innerHTML='<div class="loading">正在讀取新企業資料...</div>';
  $('pageActions').innerHTML='';
  try{await reload(true);}catch{
   if(wfWorkspaceScope()===joinedScope)banner('已接受邀請，但資料尚未載入；請重新整理。',true);
   return;
  }
  if(wfWorkspaceScope()===joinedScope){
   const failed=!!$('appContent').querySelector('#retryLoad');
   banner(failed?'已接受邀請，但資料尚未載入；請重新整理。':'已接受員工邀請',failed);
  }
 }finally{wfInviteAcceptFlights.delete(key);}
}
const originalNoTenant=noTenant;
noTenant=function(){
 originalNoTenant();
 if(location.hash.includes('invite=')){
  $('appContent').insertAdjacentHTML('beforeend','<div class="notice">偵測到員工邀請。登入或註冊後可接受邀請。</div>'+
   '<button class="btn primary" data-extra="acceptInvite">接受員工邀請</button>');
 }
};
const olderRender=render;
render=function(){olderRender();if(app.tab==='overview'&&app.data&&(app.data.notifications||[]).some(x=>!x.read_at)){
 $('appContent').insertAdjacentHTML('beforeend',panel('通知提醒',
  '<p>你有尚未閱讀的班表或審核通知。</p><button class="btn" data-extra="openInbox">前往通知收件匣</button>'));
}};
$('appContent').addEventListener('change',e=>{
 if(e.target.id==='notificationMember'){app.focusMember=e.target.value;render();}
 if(e.target.id==='monthPicker')wfSelectPeriodMonth(e.target.value);
});
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-action],[data-extra]');if(!b)return;
 const a=b.dataset.action||b.dataset.extra;
 try{
  if(a==='newAvailability')showAvailability();
  else if(a==='newTemplate')showTemplate();
  else if(a==='newRequirement')showRequirement();
  else if(a==='newDepartment')showDepartment();
  else if(a==='employeeEdit')showEmployeeSettings(b.dataset.id);
  else if(a==='gpsEdit')showGpsSettings(b.dataset.id);
  else if(a==='newAdjustment'){
   const p=wfPeriodState();
   if(p.kind!=='closed'||p.closure.id!==b.dataset.id||!Array.isArray(p.adjustments))throw Error('無法確認所選月結及更正狀態');
   showPeriodAdjustment(b.dataset.id);
  }
  else if(a==='monthReadRetry'){wfPeriodRequest=null;render();}
  else if(a==='monthAdjustmentExport')await wfExportPeriodAdjustments();
  else if(a==='inviteMember')await showInvite(b.dataset.id);
  else if(a==='withdrawReq'){if(confirm('撤回後不得恢復，確定嗎？'))await action('withdraw',{id:b.dataset.id});}
  else if(a==='trialNoticeRequest')wfOpenTrialDecisionNotice(b);
  else if(a==='trialCoverNotice')await wfOpenTrialCoverNotice(b);
  else if(a==='trialRosterNotice')wfOpenTrialRosterNotice(b);
  else if(a==='readNotice')await wfMarkInboxRead(b.dataset.id);
  else if(a==='inboxRecent'){wfUnreadInbox=null;render();}
  else if(a==='inboxUnread')await wfLoadUnreadInbox();
  else if(a==='inboxRetry'&&wfUnreadPage()?.error)await wfLoadUnreadInbox('refresh');
  else if(a==='inboxPrior')await wfLoadUnreadInbox('prior');
  else if(a==='inboxNext')await wfLoadUnreadInbox('next');
  else if(a==='monthPreview')await action('month_report',{year:Number(app.monthSelected.slice(0,4)),month:Number(app.monthSelected.slice(5,7))});
  else if(a==='monthClose'){
   const selected=wfSelectedMonthSummary();
   if(selected.period.kind!=='open'||!selected.summary)throw Error('須先確認未月結並完成試算');
   const month=selected.month;
   if(confirm('確認鎖定 '+month+' 的月結？鎖定後只能用更正單調整，不能覆寫快照。')){
    const current=wfSelectedMonthSummary();
    if(current.month!==month||current.period.kind!=='open'||current.summary!==selected.summary)
     throw Error('月份或試算結果已變更，請重新確認再鎖定。');
    await action('month_close',{year:Number(month.slice(0,4)),month:Number(month.slice(5,7))});
   }
  }
  else if(a==='monthExport')monthCsvExport();
  else if(a==='copyWeek'){
   const date=wfScheduleMonthFocus()||app.date;
   if(!wfValidWeeklyDate(date))throw Error('請先選擇有效的班表日期。');
   const d=new Date(date+'T12:00:00Z');
   const mon=dayAdd(date,-((d.getUTCDay()+6)%7)),next=dayAdd(mon,7);
   if(confirm('將 '+mon+'～'+dayAdd(mon,6)+' 的未取消班次（含草稿）複製為 '+next+'～'+dayAdd(next,6)+' 的草稿？有衝突的班別會保留原資料。'))
    await action('copy_week',{week_start:mon+'T00:00:00+08:00'});
  }
  else if(a==='openInbox')setTab('inbox');
  else if(a==='acceptInvite')await acceptPendingInvite();
 }catch(e){banner(e.message,true);}
});
$('overlay').addEventListener('click',async e=>{
 const b=e.target.closest('[data-extra]');if(!b)return;
 if(b.dataset.extra==='copyInvite'){
  try{await navigator.clipboard.writeText($('inviteUrl').value);banner('邀請網址已複製');}
  catch{banner('無法存取剪貼簿，請手動複製',true);}
 }
});



/* HR-SCH-06: two-party shift exchange; manager review cannot bypass target consent. */
extraNames.add('swap_create');
extraNames.add('swap_accept');
extraNames.add('swap_review');
for(const name of ['trial_cover_create','trial_cover_respond','trial_cover_review'])extraNames.add(name);
const priorScheduleForSwap=schedule;
schedule=function(){
 priorScheduleForSwap();
 $('appContent').insertAdjacentHTML('beforeend',
  panel('換班／代班申請',
    '<p class="muted">申請人選自己的已發布班別，再指定同企業另一位員工的班別。對方同意後仍須主管核准；核准前兩個班別都不會改變。</p>'+
    '<button class="btn" data-extra="newSwap">提出換班申請</button>'));
};
const priorRequestsForSwap=requests;
requests=function(){
 priorRequestsForSwap();
 const all=(app.data?.requests||[]).filter(r=>r.kind==='swap'&&r.status==='pending');
 const actionable=all.filter(r=>app.mode==='demo'||person(r.target_member_id)?.user_id===app.user?.id);
 const rows=actionable.map(r=>tr([
  personLabel(r.member_id),personLabel(r.target_member_id),
  taiStamp(r.starts_at),r.target_accepted_at?'<span class="chip approved">對方已同意</span>':
   '<div class="flex"><button class="btn small primary" data-extra="swapConsent" data-id="'+esc(r.id)+'">同意</button>'+
   '<button class="btn small danger" data-extra="swapDecline" data-id="'+esc(r.id)+'">拒絕</button></div>'
 ]));
 if(actionable.length)$('appContent').insertAdjacentHTML('beforeend',
  panel('等待我確認的換班',table(['提出人','被交換人','原班別','操作／狀態'],rows)));
};
async function wfCurrentSwapSnapshot(){
 const scope=wfWorkspaceScope(),mode=app.mode;
 const upcoming=rows=>rows.filter(s=>s.status==='published'&&Date.parse(s.starts_at)>Date.now());
 if(mode==='demo'){
  const d=wfTrialRead(),actor=wfIsEmployeeTrial()?wfTrialActor(d):null;
  if(wfIsEmployeeTrial()&&!actor)throw Error('無法確認示範員工身分');
  return {shifts:upcoming(d.shifts||[]),members:d.members||[],isDemo:true,sourceMemberId:actor?.id||null,scope,
   canExchange:(source,target)=>!wfTrialSwapConflicts(d.shifts||[],source,target)};
 }
 if(!app.token||!app.tenantId||!app.user?.id)throw Error('請先登入並選擇企業');
 const tenant=app.tenantId,userId=app.user.id,p='tenant_id=eq.'+encodeURIComponent(tenant);
 const [shifts,members]=await Promise.all([query('wm_shifts','select=id,member_id,branch_id,starts_at,ends_at,status&'+p+'&status=eq.published&starts_at=gt.'+encodeURIComponent(new Date().toISOString())+'&order=starts_at.asc&limit=600'),query('wm_members','select=id,user_id,display_name,role,status&'+p+'&status=eq.active')]);
 if(scope!==wfWorkspaceScope())throw Error('企業或登入身分已變更，請重新開啟換班表單');
 if(!Array.isArray(shifts)||!Array.isArray(members)||shifts.length>=600)throw Error('無法確認完整可換班清單');
 return {shifts:upcoming(shifts),members,isDemo:false,userId,scope};
}
window.wfSwapContext={snapshot:wfCurrentSwapSnapshot,scope:wfWorkspaceScope};
function wfSwapOptions(){
 const demo=app.mode==='demo',tenant=app.tenantId;
 const memberId=wfIsEmployeeTrial()?(getSelected()||''):demo?null:(wfAvailabilitySelf()?.id||'');
 const active=new Set((app.data?.members||[]).filter(m=>m.status==='active'&&(demo||m.tenant_id===tenant)).map(m=>m.id));
 const now=Date.now(),shifts=app.data?.shifts||[];
 const all=shifts.filter(s=>s.status==='published'&&Date.parse(s.starts_at)>now&&active.has(s.member_id)&&(demo||s.tenant_id===tenant));
 const sources=memberId===null?all:all.filter(s=>s.member_id===memberId);
 return {sources,targets:id=>{
  const source=sources.find(s=>s.id===id);
  return source?all.filter(s=>s.member_id!==source.member_id&&(!demo||!wfTrialSwapConflicts(shifts,source,s))):[];
 }};
}
function showSwapDialog(){
 const {sources:sourceShifts,targets}=wfSwapOptions();
 if(!sourceShifts.length)throw Error('你目前沒有可供交換的已發布班表');
 if(!sourceShifts.some(s=>targets(s.id).length))throw Error('目前沒有其他員工可供交換的已發布班表');
 const choice=all=>all.map(s=>'<option value="'+esc(s.id)+'">'+
  personLabel(s.member_id)+' · '+taiDay(s.starts_at)+' '+taiTime(s.starts_at)+'—'+taiTime(s.ends_at)+
  '</option>').join('');
 showExtraForm('提出換班申請','swap_create',[
  {name:'source_shift_id',label:'我原本的班次',wide:true,html:selectField('source_shift_id',choice(sourceShifts))},
  {name:'target_shift_id',label:'想交換的班次（另一位員工）',wide:true,html:selectField('target_shift_id','<option value="">請選擇另一位員工的班次</option>')},
  {name:'reason',label:'原因',wide:true,html:'<textarea id="reason" name="reason" maxlength="500"></textarea>'}
 ],'送出換班申請');
 const form=$('overlay').querySelector('form[data-form="swap_create"]');
 const source=form?.querySelector('#source_shift_id'),target=form?.querySelector('#target_shift_id');
 if(source&&target){
  const sync=()=>{
   const selected=target.value,options=wfSwapOptions().targets(source.value);
   target.innerHTML='<option value="">請選擇另一位員工的班次</option>'+choice(options);
   if(options.some(s=>s.id===selected))target.value=selected;
  };
  source.addEventListener('change',sync);
  sync();
 }
}
const priorApprove=approve;
approve=async function(id,approved){
 const req=(app.data?.requests||[]).find(r=>r.id===id);
 if(req?.kind==='cover'&&wfIsEmployeeTrial()){
  if(confirm(approved?'確認把這一班轉給代班人？':'確定駁回代班申請並保留原班表？'))
   await action('trial_cover_review',{id,accepted:approved});
  return;
 }
 if(req?.kind==='swap'){
  if(!confirm(approved?'對方已同意且班表沒有衝突才會核准。確認嗎？':'確定駁回換班嗎？'))return;
  await action('swap_review',{id,approved});
  return;
 }
 return priorApprove(id,approved);
};
const priorRenderWithInvite=render;
render=function(){
 priorRenderWithInvite();
 if(app.token&&location.hash.includes('invite=')&&!$('appContent').querySelector('[data-extra="acceptInvite"]')){
  $('appContent').insertAdjacentHTML('afterbegin',
    '<div class="notice">你收到一份尚未接受的員工邀請。</div>'+
    '<button class="btn primary" data-extra="acceptInvite">接受邀請加入企業</button>');
 }
};
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b)return;
 try{
  if(b.dataset.extra==='newSwap')showSwapDialog();
  else if(b.dataset.extra==='requestTimeline')await wfOpenRequestTimeline(b.dataset.id);
  else if(b.dataset.extra==='swapConsent'||b.dataset.extra==='swapDecline'){
   const accepted=b.dataset.extra==='swapConsent';
   if(confirm(accepted?'同意交換這個班別？':'拒絕換班申請？'))
    await action('swap_accept',{id:b.dataset.id,accepted});
  }
 }catch(err){banner(err.message,true);}
});



/* HR-ORG-02 / HR-SCH-07: transactional staff import and manager-reviewed auto drafts. */
extraNames.add('employee_import');
extraNames.add('auto_draft');
const existingEmployeesWithCsv=employees;
employees=function(){
 existingEmployeesWithCsv();
 if(app.mode==='demo'||role()==='owner'){
  $('appContent').insertAdjacentHTML('beforeend',
   panel('員工 CSV 批次匯入',
   '<p class="muted">只新增員工，不會修改或覆寫相同編號的既有員工。檔案採 UTF-8 CSV，欄位為員工編號、姓名、分店、角色、聘僱類型。</p>'+
   '<div class="flex"><button class="btn" data-extra="importCsv">選取 CSV 匯入</button>'+
   '<button class="btn" data-extra="sampleCsv">下載範例 CSV</button></div>'));
 }
};
const WF_EMPLOYMENT_TYPES=new Map([['full_time','正職'],['part_time','兼職'],['hourly','計時']]);
const wfEmploymentLabel=code=>WF_EMPLOYMENT_TYPES.get(code)||'聘僱型態不明';
// The isolated trial backend only retains full-time and part-time values.
const wfEmploymentAvailable=code=>WF_EMPLOYMENT_TYPES.has(code);
function csvRows(text){
 const source=String(text||'').replace(/^\uFEFF/,'');
 const limit=app.mode==='demo'?20:200,records=[];
 let cell='',row=[],quoted=false,closed=false,problem='',line=1,rowStart=1;
 const finishCell=()=>{row.push(cell);cell='';closed=false;};
 const finishRecord=()=>{
  finishCell();
  if(problem||row.some(x=>x.trim())){
   records.push({row,line:rowStart,problem});
   if(records.length>limit+1)throw Error('本次最多檢查 '+limit+' 筆員工資料');
  }
  row=[];problem='';
 };
 for(let i=0;i<source.length;i++){
  const c=source[i],eol=c==='\r'||c==='\n';
  const crlf=c==='\r'&&source[i+1]==='\n';
  if(quoted){
   if(c==='"'){
    if(source[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}
   }else if(eol){cell+=crlf?'\r\n':c;line++;if(crlf)i++;}
   else cell+=c;
  }else if(eol){
   finishRecord();line++;rowStart=line;if(crlf)i++;
  }else if(c===',')finishCell();
  else if(closed){
   if(c!==' '&&c!=='\t')problem||='結束引號後只能是分隔符號';
  }else if(c==='"'){
   if(cell)problem||='欄位內的引號必須成對並包住整欄';
   else quoted=true;
  }else cell+=c;
 }
 if(quoted)throw Error('第 '+rowStart+' 列起：CSV 引號沒有正確結束，無法讀取後續資料');
 finishRecord();
 if(records.length<2||records[0].problem)throw Error('CSV 缺少有效標題或員工資料');
 const names=records.shift().row.map(x=>x.trim());
 const col=alts=>{
  const matches=names.flatMap((n,i)=>alts.includes(n)?[i]:[]);
  if(matches.length>1)throw Error('CSV 標題重複（'+alts[0]+'）');
  return matches[0];
 };
 const code=col(['員工編號','employee_code','code']),name=col(['姓名','員工姓名','name','display_name']);
 const br=col(['分店','分店名稱','branch','branch_id']),rolecol=col(['角色','role']),typecol=col(['聘僱類型','employment_type']);
 if(code===undefined||name===undefined||br===undefined)throw Error('CSV 必須包含員工編號、姓名、分店欄位');
 const branches=(app.data?.branches||[]).filter(b=>app.mode==='demo'||b.tenant_id===app.tenantId);
 const issues=[],rows=[],review=[],seen=new Set();
 let duplicates=0;
 for(const {row:r,line,problem} of records){
  const b=String(r[br]||'').trim();
  const explicit=branches.find(x=>x.id===b);
  // A template generated here can carry the same spreadsheet protection as reports.
  // If an unchanged label and a protected label point to different branches, choose neither.
  const matchingBranches=b?branches.filter(x=>String(x.name??'').trim()===b||wfCsvCellText(x.name).trim()===b):[];
  const branchRecord=explicit||(matchingBranches.length===1?matchingBranches[0]:null);
  let role=String(r[rolecol]||'employee').trim().toLowerCase();
  role=({'員工':'employee','主管':'manager','店長':'manager','人資':'hr'})[role]||role;
  let employment_type=String(r[typecol]||'full_time').trim().toLowerCase();
  employment_type=[...WF_EMPLOYMENT_TYPES].find(([,label])=>label===employment_type)?.[0]??employment_type;
  const x={code:String(r[code]||'').trim(),name:String(r[name]||'').trim(),branch_id:branchRecord?.id,role,employment_type};
  const reasons=[];
  if(problem)reasons.push(problem);
  if(r.slice(names.length).some(c=>c.trim()))reasons.push('資料欄位超出標題');
  if(!branchRecord)reasons.push(!b?'缺少分店':matchingBranches.length>1?'分店名稱相近，無法判斷應使用哪一家；請先確認分店名稱':'分店不存在（'+b.slice(0,120)+'）');
  if(!x.code)reasons.push('缺少員工編號');
  else if([...x.code].length>40)reasons.push('員工編號超過 40 字');
  if(!x.name)reasons.push('缺少姓名');
  else if([...x.name].length>100)reasons.push('姓名超過 100 字');
  if(!['employee','manager','hr'].includes(role))reasons.push('角色格式不正確');
  if(!WF_EMPLOYMENT_TYPES.has(employment_type))reasons.push('聘僱類型格式不正確');
  else if(!wfEmploymentAvailable(employment_type))reasons.push('試用版無法保存計時類型；正式企業可匯入計時人員');
  if(reasons.length){issues.push({line,reasons});continue;}
  const duplicate=seen.has(x.code);
  if(duplicate)duplicates++;
  seen.add(x.code);rows.push(x);
  review.push({line,code:x.code,name:x.name,branch:branchRecord.name,role:x.role,employmentType:x.employment_type,duplicate});
 }
 return {rows,review,issues,duplicates,total:records.length};
}
function downloadCsv(){
 const branchName=app.data?.branches?.[0]?.name||wfTrialAddressExamples[0].name;
 const rows=[
  ['員工編號','姓名','分店','角色','聘僱類型'],
  ['CSV001','測試小華',branchName,'員工','正職'],
  ['CSV002','測試小林',branchName,'員工','兼職']
 ];
 // A user-defined branch name may contain commas, quotes, newlines or formula prefixes.
 // Apply the same injection-safe CSV quoting used by attendance exports.
 const data='\uFEFF'+rows.map(row=>row.map(reportCell).join(',')).join('\r\n');
 const blob=new Blob([data],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='workforce-employee-template.csv';document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function wfCsvImportAllowed(){return app.mode==='demo'||(app.mode==='real'&&!!app.token&&role()==='owner');}
let wfCsvPreview=null;
let wfCsvReading=null;
let wfCsvSubmitting=false;
function wfCsvContext(){
 const input=$('csvFile');
 return {scope:wfWorkspaceScope(),snapshot:app.data,input,file:input?.files?.[0]};
}
function wfAssertCsvContext(c){
 if(c.scope!==wfWorkspaceScope()||c.snapshot!==app.data||!wfCsvImportAllowed())
  throw Error('企業或登入身分已變更，請重新檢查 CSV');
 if($('csvFile')!==c.input||c.input?.files?.[0]!==c.file)throw Error('已取消原本的 CSV，請重新選擇');
}
function wfCsvPreviewMarkup(p){
 const tally='<p>共 '+p.total+' 筆，格式正確 '+p.rows.length+' 筆，需修正 '+p.issues.length+
  ' 筆，檔內重複 '+p.duplicates+' 筆。資料庫中既有編號會於匯入時略過，這次預覽不查詢也不寫入資料庫。</p>';
 const show=(items,draw,label)=>draw(items.slice(0,20))+(items.length>20?
  '<details><summary>展開其餘 '+(items.length-20)+' '+label+'</summary>'+draw(items.slice(20))+'</details>':'');
 const errors=p.issues.length?
  '<p><strong>整批尚不可匯入；請修正檔案後重新檢查。</strong></p>'+
  show(p.issues,rows=>table(['檔案起始列','原因'],rows.map(r=>tr([r.line,esc(r.reasons.join('；'))]))),'筆錯誤'):'';
 const valid=p.review.length?show(p.review,rows=>table(['檔案起始列','員工編號','姓名','分店','角色／聘僱','狀態'],
  rows.map(r=>tr([r.line,esc(r.code),esc(r.name),esc(r.branch),esc((({owner:'企業負責人',hr:'人資',manager:'主管',employee:'員工'})[r.role]||'角色不明')+'／'+wfEmploymentLabel(r.employmentType)),
   r.duplicate?'同檔重複，匯入時略過':'格式正確']))),'筆明細'):'';
 return tally+errors+valid;
}
function openCsvImport(){
 if(!wfCsvImportAllowed())throw Error('只有企業擁有者可以匯入員工');
 wfCsvPreview=null;wfCsvReading=null;
 openModal('員工 CSV 匯入','<p class="muted">先在這個裝置檢查檔案。只有確認匯入才新增員工；相同編號不會覆寫。</p>'+
  '<div class="field"><label for="csvFile">UTF-8 CSV 檔案</label>'+
  '<input id="csvFile" type="file" accept=".csv,text/csv" required></div>'+
  '<div id="wfCsvPreviewResult" role="status"><p class="muted">選擇檔案後先檢查。</p></div>'+
  '<div class="modal-actions"><button class="btn" data-extra="previewImport">檢查檔案（不會匯入）</button>'+
  '<button class="btn primary" data-extra="runImport" id="wfCsvConfirm" disabled>確認匯入</button></div>');
}
async function previewCsvImport(){
 if(!wfCsvImportAllowed())throw Error('只有企業擁有者可以匯入員工');
 const c=wfCsvContext();
 if(!c.file)throw Error('請先選擇 CSV 檔案');
 if(c.file.size>500000)throw Error('檔案超過 500 KB');
 wfCsvReading=c;wfCsvPreview=null;
 const submit=$('wfCsvConfirm'),out=$('wfCsvPreviewResult');
 if(submit)submit.disabled=true;
 if(out)out.textContent='檢查檔案中…';
 try{
  const bytes=await c.file.arrayBuffer();
  wfAssertCsvContext(c);
  if(bytes.byteLength>500000)throw Error('檔案超過 500 KB');
  if(wfCsvReading!==c)throw Error('已取消原本的 CSV，請重新選擇');
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch{throw Error('請使用有效 UTF-8 編碼的 CSV');}
  const reviewed=csvRows(text);
  wfCsvPreview={...c,reviewed};
  if(out)out.innerHTML=wfCsvPreviewMarkup(reviewed);
  if(submit)submit.disabled=!!reviewed.issues.length||!reviewed.rows.length;
  return reviewed;
 }catch(err){
  if(wfCsvReading===c&&$('csvFile')===c.input&&c.scope===wfWorkspaceScope()&&out)out.textContent=wfUserError(err);
  throw err;
 }finally{if(wfCsvReading===c)wfCsvReading=null;}
}
async function runCsvImport(){
 if(wfCsvSubmitting)throw Error('正在匯入，請稍候');
 const p=wfCsvPreview;
 if(!p)throw Error('請先檢查所選 CSV');
 wfAssertCsvContext(p);
 const items=p.reviewed;
 if(items.issues.length||!items.rows.length)throw Error('請先修正檔案錯誤，這批資料尚未匯入');
 const tenantName=app.data?.tenant?.name||'目前企業';
 if(!confirm('將已檢查的 '+items.rows.length+' 筆資料匯入「'+tenantName+'」？重複編號會略過，不會覆寫。'))return;
 wfAssertCsvContext(p);
 if(wfCsvPreview!==p)throw Error('檔案已更換，請重新檢查 CSV');
 wfCsvPreview=null;wfCsvSubmitting=true;
 try{
  const {created,skipped_existing}=await action('employee_import',{rows:items.rows})||{};
  if(p.scope!==wfWorkspaceScope())return;
  if(!Number.isInteger(created)||!Number.isInteger(skipped_existing)||created<0||skipped_existing<0||
     created+skipped_existing!==items.rows.length)throw Error('無法確認匯入筆數，請核對員工名單後再操作');
  banner('已新增 '+created+' 人，略過重複 '+skipped_existing+' 人');
 }finally{wfCsvSubmitting=false;}
}
app.autoSuggestions=null;
function wfAutoWeekWindows(date,rules){
 const monday=dayAdd(date,-((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));
 const windows=[];
 for(let offset=0;offset<7;offset++){
  const day=dayAdd(monday,offset),weekday=new Date(day+'T12:00:00Z').getUTCDay();
  for(const rule of rules.filter(r=>r.weekday===weekday)){
   const start=day+'T'+String(rule.starts_local).slice(0,5)+':00+08:00';
   const endDay=String(rule.ends_local)<=String(rule.starts_local)?dayAdd(day,1):day;
   const end=endDay+'T'+String(rule.ends_local).slice(0,5)+':00+08:00';
   windows.push({date:day,weekday,rule,startMs:Date.parse(start),endMs:Date.parse(end)});
  }
 }
 return {monday,windows};
}
// Use one validated trial policy for the review, the final write and the gap explanation.
// Never silently split a demand window or rewrite existing assignments.
function wfTrialAutoTimeRules(d){
 const r=d?.scheduleRules;
 if(d?.tenant?.is_demo!==true||!d.tenant.id||r==null)return null;
 const day=r.effective_from,valid=(value,limit)=>Number.isInteger(value)&&value>=0&&value<=limit;
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||
    new Date(day).toISOString().slice(0,10)!==day||!valid(r.max_shift_minutes,1440)||
    !valid(r.min_rest_minutes,1440)||!valid(r.max_week_minutes,10080))
  throw Error('無法核對試用企業的休息與工時規則，請先檢查設定再重新預覽。');
 return {effective_from:day,max_shift_minutes:r.max_shift_minutes,min_rest_minutes:r.min_rest_minutes,max_week_minutes:r.max_week_minutes};
}
function wfTrialAutoTimeFit(slots,start,end,monday,date,policy){
 const mondayMs=Date.parse(monday+'T00:00:00+08:00'),week=7*86400000;
 const spans=slots.map(s=>[Date.parse(s.starts_at),Date.parse(s.ends_at)]).filter(([a,b])=>Number.isFinite(a)&&a<b);
 const load=(a,b)=>wfTrialWindowLoadMs(spans,a,b);
 const weekMs=load(mondayMs,mondayMs+week);
 let shortRest=false,ruleRest=false,overWeek=false,ruleWeek=false;
 for(const [a,b] of spans){
  const gap=b<=start?start-b:end<=a?a-end:null;if(gap===null)continue;
  // It is the later assignment whose start must satisfy the applicable rest rule.
  const active=taiDay(new Date(Math.max(a,start)).toISOString())>=policy.effective_from;
  const rest=active?policy.min_rest_minutes:660;
  if(rest>0&&gap<rest*60000){shortRest=true;ruleRest||=active;}
 }
 for(const lo of [mondayMs,mondayMs+week]){
  const hi=lo+week,part=Math.max(0,Math.min(hi,end)-Math.max(lo,start));if(!part)continue;
  const active=wfTrialWeekPolicyActive(lo,start,policy.effective_from),weekly=active?policy.max_week_minutes:2400;
  if(weekly>0&&(lo===mondayMs?weekMs:load(lo,hi))+part>weekly*60000){overWeek=true;ruleWeek||=active;}
 }
 return {weekMs,tooClose:shortRest,overWeek,ruleRest,ruleWeek};
}
function proposeWorkforceWeek(d=app.data||{},date=app.date){
 const rules=d.requirements||[],{monday,windows}=wfAutoWeekWindows(date,rules),shiftCap=wfTrialAutoTimeRules(d);
 const assigned=[...(d.shifts||[]).filter(s=>s.status!=='cancelled').map(s=>({...s}))];
 const approvedLeaves=(d.requests||[]).filter(r=>r.kind==='leave'&&r.status==='approved');
 const suggestions=[],gaps=[],reviewLimit=30,trialReview=d.trialBranchReview===true;
 const weekdayNames=['日','一','二','三','四','五','六'];
 if(!rules.length)return {suggestions,gaps:[{day:monday,reason:'尚未設定分店最低人力需求'}]};
 for(const {date,weekday,rule,startMs,endMs} of windows){
   // A suggestion covers the whole window. Size it to the largest simultaneous
   // shortfall, counting distinct people and subtracting only approved leave.
   const overlapsWindow=r=>Date.parse(r.starts_at)<endMs&&Date.parse(r.ends_at)>startMs;
   const [coverage]=wfPublishedCoverageSlices([{start:startMs,end:endMs,needed:rule.needed}],
    assigned.filter(s=>s.branch_id===rule.branch_id&&overlapsWindow(s)),approvedLeaves.filter(overlapsWindow));
   let vacancies=coverage.slices.reduce((max,s)=>Math.max(max,s.missing),0);
   if(vacancies>0&&shiftCap?.max_shift_minutes>0&&date>=shiftCap.effective_from&&
      endMs-startMs>shiftCap.max_shift_minutes*60000){
    gaps.push({day:date,branch_id:rule.branch_id,missing:vacancies,reason:'超過企業單班排定上限',
     cap:shiftCap.max_shift_minutes,minutes:(endMs-startMs)/60000,start:new Date(startMs).toISOString(),end:new Date(endMs).toISOString()});
    continue;
   }
   let limitReasons=null;
   while(vacancies>0&&(trialReview||suggestions.length<reviewLimit)){
    const candidates=(d.members||[]).filter(m=>m.status==='active'&&(m.branch_id===rule.branch_id||
     d.tenant?.is_demo===true&&m.tenant_id===d.tenant.id&&wfTrialHasBranchGrant(d.memberBranches,d.tenant.id,m.id,rule.branch_id,date))).map(m=>{
     const ms=assigned.filter(s=>s.member_id===m.id);
     const overlaps=ms.some(s=>new Date(s.starts_at)<endMs&&new Date(s.ends_at)>startMs);
     const fit=shiftCap?wfTrialAutoTimeFit(ms,startMs,endMs,monday,date,shiftCap):null;
     const tooClose=fit?.tooClose??ms.some(s=>{
      const st=new Date(s.starts_at).getTime(),en=new Date(s.ends_at).getTime();
      return (en<=startMs&&startMs-en<11*3600000)||(st>=endMs&&st-endMs<11*3600000);
     });
     const weekMs=fit?.weekMs??ms.filter(s=>taiDay(s.starts_at)>=monday&&taiDay(s.starts_at)<=dayAdd(monday,6))
       .reduce((sum,s)=>sum+(new Date(s.ends_at).getTime()-new Date(s.starts_at).getTime()),0);
     const conflicts=(d.requests||[]).some(r=>r.member_id===m.id&&r.kind==='leave'&&r.status==='approved'
       &&new Date(r.starts_at)<endMs&&new Date(r.ends_at)>startMs);
     const availability=(d.availability||[]).filter(x=>x.member_id===m.id&&new Date(x.starts_at)<endMs&&new Date(x.ends_at)>startMs&&(x.status==='approved'||app.mode==='demo'&&x.status==null));
     // A not-yet-reviewed employee blackout is respected conservatively.
     const pendingBlackout=(d.availability||[]).some(x=>x.member_id===m.id&&x.status==='pending'&&!x.available&&new Date(x.starts_at)<endMs&&new Date(x.ends_at)>startMs);
     const blocked=availability.some(x=>!x.available)||pendingBlackout;
     const positive=(d.availability||[]).filter(x=>x.member_id===m.id&&x.available&&(x.status==='approved'||app.mode==='demo'&&x.status==null)&&taiDay(x.starts_at)>=monday&&taiDay(x.starts_at)<=dayAdd(monday,6));
     const preferred=positive.some(x=>new Date(x.starts_at)<=startMs&&new Date(x.ends_at)>=endMs);
     const mustMatch=positive.length>0&&!preferred;
     const otherwise=!overlaps&&!conflicts&&!blocked&&!mustMatch;
     const overWeek=fit?.overWeek??(weekMs+endMs-startMs>40*3600000);
     return {m,weekMs,preferred,eligible:otherwise&&!tooClose&&!overWeek,ruleRest:otherwise&&fit?.ruleRest,ruleWeek:otherwise&&fit?.ruleWeek};
    });
    // Support fills an actual shortage; it does not displace an eligible home-store person.
    const eligible=candidates.filter(x=>x.eligible).sort((a,b)=>Number(a.m.branch_id!==rule.branch_id)-Number(b.m.branch_id!==rule.branch_id)||
     Number(b.preferred)-Number(a.preferred)||a.weekMs-b.weekMs||a.m.employee_code.localeCompare(b.m.employee_code));
    if(!eligible.length){
     if(shiftCap)limitReasons={rest:candidates.some(x=>x.ruleRest)?shiftCap.min_rest_minutes:null,
      weekly:candidates.some(x=>x.ruleWeek)?shiftCap.max_week_minutes:null};
     break;
    }
    // At the review limit look only for the next *eligible* place. A real
    // staffing shortage and a remaining review batch are different outcomes.
    if(trialReview&&suggestions.length===reviewLimit)
     return {suggestions,gaps,monday,continuation:{start:new Date(startMs).toISOString(),end:new Date(endMs).toISOString()}};
    const chosen=eligible[0];
    const proposal={member_id:chosen.m.id,branch_id:rule.branch_id,
      starts_at:new Date(startMs).toISOString(),ends_at:new Date(endMs).toISOString(),
      reason:'週'+weekdayNames[weekday]+'人力需求 '+rule.needed+' 人；'+(chosen.m.branch_id!==rule.branch_id?
       '本店可排人力不足，依當日跨店支援授權補位':'先排較少工時且無衝突者')};
    suggestions.push(proposal);assigned.push({...proposal,status:'draft'});vacancies--;
   }
   if(vacancies>0)gaps.push({day:date,branch_id:rule.branch_id,missing:vacancies,reason:'可排人員不足或休息／請假衝突',
    ...(limitReasons&&(limitReasons.rest||limitReasons.weekly)?{...limitReasons,start:new Date(startMs).toISOString(),end:new Date(endMs).toISOString()}: {})});
 }
 return {suggestions,gaps,monday};
}
const wfAutoMaxRows=3000;
const wfAutoColumns={
 members:'id,tenant_id,branch_id,role,status,reports_to,employee_code',
 requirements:'id,tenant_id,branch_id,weekday,starts_local,ends_local,needed',
 shifts:'id,tenant_id,member_id,branch_id,status,starts_at,ends_at',
 requests:'id,tenant_id,member_id,kind,status,starts_at,ends_at',
 availability:'id,tenant_id,member_id,available,status,starts_at,ends_at'
};
let wfAutoWork=null;
function wfTrialAutoBranchId(){
 return app.mode==='demo'&&typeof wfAdminMode==='boolean'&&wfAdminMode?wfStaffingBranch()?.id||'':'';
}
function wfAutoContext(){
 const context=[wfWorkspaceScope(),app.tab,role(),app.date],trialBranch=wfTrialAutoBranchId();
 if(trialBranch)context.push(trialBranch);
 return context.join('|');
}
function wfAutoIntegrity(input,acting,own,week){
 return JSON.stringify([acting,own,week,...Object.entries(wfAutoColumns).map(([name,columns])=>
  (input[name]||[]).map(row=>columns.split(',').map(k=>row[k])) )]);
}
// Trial replanning plans against one selected branch while keeping other assignments as constraints.
function wfTrialAutoInputs(data,tenant,branch,date){
 if(tenant!==DEMO_ID||data?.tenant?.id!==tenant||!wfValidWeeklyDate(date)||
    !(data.branches||[]).some(site=>site.id===branch&&site.tenant_id===tenant))
  throw Error('請選擇目前試用企業的門市和班表日期。');
 const own=rows=>(rows||[]).filter(row=>row.tenant_id===tenant);
 // Keep the validated trial identity when projecting the planner input. Availability
 // checks must receive the same tenant scope at preview and confirmation.
 const input={trialBranchReview:true,tenant:{id:tenant,is_demo:data.tenant.is_demo===true},scheduleRules:wfTrialAutoTimeRules(data),
  members:own(data.members),requirements:own(data.requirements).filter(row=>row.branch_id===branch),
  shifts:own(data.shifts),requests:own(data.requests),availability:own(data.availability)};
 const {monday}=wfAutoWeekWindows(date,input.requirements);
 // Only changes to dated support for the reviewed branch/week can invalidate this preview.
 const last=dayAdd(monday,6),period=(x)=>x.active_from<=last&&(!x.active_until||x.active_until>=monday);
 input.memberBranches=own(data.memberBranches).filter(x=>x.branch_id===branch&&period(x));
 const grants=input.memberBranches.map(x=>[x.member_id,x.branch_id,x.active_from,x.active_until||null]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return {input,fingerprint:JSON.stringify([wfAutoIntegrity(input,'trial',branch,monday),input.scheduleRules,grants])};
}
function wfTrialVerifiedAutoDrafts(data,submission){
 const review=submission.trialReplan,assignments=submission.assignments;
 if(!review||!Array.isArray(assignments)||!assignments.length)
  throw Error('試用補排尚未審閱，未建立草稿。');
 const {input,fingerprint}=wfTrialAutoInputs(data,review.tenant,review.branch,review.date);
 if(fingerprint!==review.fingerprint||JSON.stringify(proposeWorkforceWeek(input,review.date).suggestions)!==JSON.stringify(assignments))
  throw Error('排班來源已有更新，未建立草稿，請重新預覽。');
 // Validate the entire batch before adding anything, without ever changing a published row.
 const existing=[...input.shifts];
 for(const [i,x] of assignments.entries()){
  const check={...x,id:'trial-replan-preview-'+i,status:'draft'};
  wfTrialAdminShiftEligible(data,check);
  wfValidateTrialShift(existing,check);
  existing.push(check);
 }
 return assignments;
}
async function wfReadAutoInputs(context,check){
 const {tenant,user,acting,date,snapshot}=context;
 const verify=()=>wfVerifyScopedScheduleRole(tenant,user,acting,check,'自動排班');
 const uuid=v=>/^[a-f0-9-]{36}$/i.test(v||'');
 const valid=Number.isFinite;
 if(!['owner','hr','manager'].includes(acting)||!uuid(tenant)||
   !/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!valid(Date.parse(date))||dayAdd(date,0)!==date)
  throw Error('無法確認排班企業、角色或日期');
 const page=async(name,table,filters={})=>{
  const select=wfAutoColumns[name];
  const q=new URLSearchParams({...filters,select:'id',tenant_id:'eq.'+tenant,limit:'1'});
  const endpoint='/rest/v1/'+table+'?'+q;
  check();const count=await call(endpoint,'HEAD',null,app.token);check();
  if(!Number.isSafeInteger(count)||count<0||count>wfAutoMaxRows)
   throw Error('自動排班來源超出可核對範圍，未產生建議');
  const rows=count?await wfReadTenantKeyset(table,{...filters,select},tenant,check,'自動排班建議',wfAutoMaxRows):[];
  const last=await call(endpoint,'HEAD',null,app.token);check();
  if(last!==count||rows.length!==count||rows.some(row=>row.tenant_id!==tenant||!uuid(row.id)))
   throw Error('自動排班來源不完整或已有更新，請重新查詢');
  return rows;
 };
 const own=await verify();
 const [members,requirements]=await Promise.all([page('members','wm_members'),page('requirements','wm_staffing_requirements')]);
 const people=new Map(members.map(m=>[m.id,m]));
 const knownBranch=new Set((snapshot.branches||[]).filter(b=>b.tenant_id===tenant).map(b=>b.id));
 const inTeam=m=>{
  if(m.id===own.id)return m.status==='active';
  const visited=new Set();
  while(m?.status==='active'&&!visited.has(m.id)&&visited.size<64){
   if(m.reports_to===own.id)return true;
   visited.add(m.id);m=people.get(m.reports_to);
  }
  return false;
 };
 const me=people.get(own.id);
 if(me?.role!==acting||me.status!=='active'||people.size!==members.length||members.some(m=>
   typeof m.employee_code!=='string'||!['active','inactive'].includes(m.status)||
   (m.branch_id!=null&&!uuid(m.branch_id))||(acting==='manager'&&!inTeam(m)))||
   requirements.some(r=>!knownBranch.has(r.branch_id)||!Number.isInteger(r.weekday)||r.weekday<0||r.weekday>6||
   !/^\d\d:\d\d(?::\d\d(?:\.\d{1,6})?)?$/.test(r.starts_local||'')||
   !/^\d\d:\d\d(?::\d\d(?:\.\d{1,6})?)?$/.test(r.ends_local||'')||
   !Number.isInteger(r.needed)||r.needed<1))
  throw Error('無法驗證自動排班的人員、範圍或最低人力需求');
 const {monday,windows}=wfAutoWeekWindows(date,requirements);
 const iso=x=>new Date(x).toISOString();
 const input={members,requirements,shifts:[],requests:[],availability:[]};
 if(windows.length){
  if(windows.some(w=>!valid(w.startMs)||!valid(w.endMs)||w.endMs<=w.startMs))
   throw Error('最低人力時段的開始或結束無法驗證');
  const weekStart=Date.parse(monday+'T00:00:00+08:00'),weekEnd=Date.parse(dayAdd(monday,7)+'T00:00:00+08:00');
  const from=Math.min(...windows.map(w=>w.startMs)),to=Math.max(...windows.map(w=>w.endMs));
  const rest=11*3600000,shiftFrom=Math.min(weekStart,from-rest),shiftTo=Math.max(weekEnd,to+rest);
  const prefTo=Math.max(weekEnd,to);
  const over=(left,right)=>({starts_at:'lt.'+iso(right),ends_at:'gt.'+iso(left)});
  const [shifts,requests,availability]=await Promise.all([
   page('shifts','wm_shifts',{...over(shiftFrom,shiftTo),status:'in.(draft,published)'}),
   page('requests','wm_requests',{...over(from,to),kind:'eq.leave',status:'eq.approved'}),
   page('availability','wm_availability',{...over(weekStart,prefTo),or:'(status.eq.approved,and(status.eq.pending,available.eq.false))'})
  ]);
  const relevant=(r,left,right)=>{
   const start=Date.parse(r.starts_at),end=Date.parse(r.ends_at);
   return people.has(r.member_id)&&valid(start)&&valid(end)&&end>start&&start<right&&end>left;
  };
  if(shifts.some(s=>!relevant(s,shiftFrom,shiftTo)||!uuid(s.branch_id)||!['draft','published'].includes(s.status))||
     requests.some(r=>!relevant(r,from,to)||r.kind!=='leave'||r.status!=='approved')||
     availability.some(r=>!relevant(r,weekStart,prefTo)||typeof r.available!=='boolean'||
       !(r.status==='approved'||r.status==='pending'&&!r.available)))
   throw Error('來源時間、員工或狀態無法驗證，未產生自動排班建議');
  Object.assign(input,{shifts,requests,availability});
 }
 if((await verify()).id!==own.id)throw Error('自動排班身分已變更');
 check();
 const fingerprint=wfAutoIntegrity(input,acting,own.id,monday);
 // The old visible demand order can decide which overlapping slot gets the only available worker.
 // Keep its known prefix/order for computation, but compare the canonical source rows for freshness.
 const priorOrder=new Map();
 for(const r of snapshot.requirements||[])if(!priorOrder.has(r.id))priorOrder.set(r.id,priorOrder.size);
 const rank=id=>priorOrder.get(id)??Number.MAX_SAFE_INTEGER;
 input.requirements=[...requirements].sort((a,b)=>rank(a.id)-rank(b.id)||a.id.localeCompare(b.id));
 return {input,fingerprint};
}
async function wfAutoOperate(submit=false){
 if(app.tab!=='schedule'||!manager()||!app.data)throw Error('無權處理目前企業的自動排班');
 const scope=wfWorkspaceScope(),snapshot=app.data,date=app.date;
 const key=wfAutoContext(),context={tenant:app.tenantId,user:app.user?.id,acting:role(),date,snapshot};
 const trialBranch=wfTrialAutoBranchId(),trialAdmin=app.mode==='demo'&&typeof wfAdminMode==='boolean'&&wfAdminMode;
 if(trialAdmin&&(!trialBranch||!wfCanEditSchedule()||wfIsEmployeeTrial()))throw Error('只有企業試用管理端可依所選門市補排。');
 if(wfAutoWork?.key===key)return;
 const prior=wfCurrentSchedulePreview();
 const reviewed=prior?.result.suggestions||[];
 if(submit&&!reviewed.length)throw Error('請先依目前班表重新產生排班建議');
 if(submit&&!confirm(trialAdmin?'確認建立 '+reviewed.length+' 個試用草稿？員工須等日後發布才會看見。':
  '確認將 '+reviewed.length+' 個建議寫入資料庫草稿？不會直接發布。'))return;
 const work={key,submit};wfAutoWork=work;let prepareNext=false;
 const current=()=>work===wfAutoWork&&key===wfAutoContext()&&snapshot===app.data;
 const check=()=>{if(!current()||(submit&&prior!==wfCurrentSchedulePreview()))throw Error('企業或班表已變更，請重新產生排班建議');};
 if(!submit)app.autoSuggestions=null;
 render();
 try{
  check();
  const demoMode=app.mode==='demo';
  const source=trialAdmin?wfTrialAutoInputs(snapshot,context.tenant,trialBranch,date):
   demoMode?{input:snapshot,fingerprint:null}:await wfReadAutoInputs(context,check);
  check();
  if(!submit){
   app.autoSuggestions={scope,snapshot,date,contextKey:key,fingerprint:source.fingerprint,result:proposeWorkforceWeek(source.input,date)};
  }else{
   if(source.fingerprint!==prior.fingerprint){
    app.autoSuggestions=null;throw Error('排班來源已有更新，未建立草稿，請重新預覽');
   }
   const trialReplan=trialAdmin?{tenant:context.tenant,branch:trialBranch,date,fingerprint:prior.fingerprint}:null;
   const result=await action('auto_draft',{assignments:reviewed,...(trialReplan?{trialReplan}:{})});
   if(work!==wfAutoWork||key!==wfAutoContext())return;
   if(result?.draft_count!==reviewed.length||result?.published!==false)
    throw Error('無法確認建立草稿結果，請重新載入核對');
   app.autoSuggestions=null;
   prepareNext=Boolean(trialAdmin&&prior.result.continuation);
   banner('已建立 '+result.draft_count+' 個草稿'+(prepareNext?'；下一批要重新審閱，不會自動建立或發布。':'，請主管逐一確認發布'));
  }
 }catch(error){
  if(work===wfAutoWork&&key===wfAutoContext()){
   if(submit&&app.autoSuggestions===prior)app.autoSuggestions=null;
   banner(error.message,true);
  }
 }
 finally{if(wfAutoWork===work){wfAutoWork=null;if(key===wfAutoContext())render();}}
 // No retained queue of names. Recompute from current drafts and qualifications;
 // show the next batch, but do not submit it on the reviewer's behalf.
 if(prepareNext&&!wfAutoWork&&key===wfAutoContext())await wfAutoOperate(false);
}
function wfCurrentSchedulePreview(){
 const preview=app.autoSuggestions;
 return app.tab==='schedule'&&preview?.scope===wfWorkspaceScope()&&preview.snapshot===app.data&&preview.date===app.date&&
  (!wfTrialAutoBranchId()||preview.contextKey===wfAutoContext())?preview:null;
}
const previousScheduleAuto=schedule;
schedule=function(){
 previousScheduleAuto();
 const p=wfCurrentSchedulePreview()?.result;
 const busy=wfAutoWork?.key===wfAutoContext(),disabled=busy?' disabled':'';
 const controls=wfCanEditSchedule()?'<div class="flex"><button class="btn" data-extra="autoPreview"'+disabled+'>產生排班建議</button>'+
 (p?.suggestions?.length?'<button class="btn primary" data-extra="autoCommit"'+disabled+'>確認建立 '+p.suggestions.length+' 個班表草稿</button>':'')+'</div>':'';
 const trialBranch=wfTrialAutoBranchId(),scopeNote=app.mode==='demo'?'試用版使用試用版紀錄，不代表完整排班資料。':
  role()==='manager'?'以台灣週、本人及所轄人員可見資料估算；不代表整間分店人力。':'以目前企業可查閱的台灣週資料估算。';
 const fields=[['member','員工'],['branch','分店'],['start','開始'],['end','結束'],['reason','建議原因']];
 const rows=(p?.suggestions||[]).map(s=>[personLabel(s.member_id),esc(branch(s.branch_id)?.name||''),esc(taiStamp(s.starts_at)),
  esc(taiStamp(s.ends_at)),esc(s.reason)]);
 const preview=p&&!rows.length&&!p.gaps.length?
  '<p role="status">這份預覽中的最低人力需求已由現有班表滿足，無須新增草稿。</p>':p?(trialBranch?
  wfResponsiveRecordTable('試用補排建議',fields,rows):table(fields.map(([,label])=>label),rows.map(tr))):
  '<p class="muted">設定分店所需人數，產生排班建議，確認後儲存為草稿。</p>';
 const notice=trialBranch?'<div data-wf-trial-replan-controls><div class="toolbar">'+
  '<div class="field"><label for="wfTrialAutoBranch">補排門市</label><select id="wfTrialAutoBranch">'+
  options((app.data.branches||[]).filter(site=>site.tenant_id===app.tenantId),site=>site.name,trialBranch)+
  '</select></div><p><strong>'+esc(wfAutoWeekWindows(app.date,[]).monday)+' 這週（台灣）</strong></p></div>'+
  '<p class="muted">和人力覆蓋使用同一門市。預覽含草稿，不改已發布班次，也不會直接發布。</p>'+
  (p?.continuation?'<div class="notice" role="status" data-wf-review-continuation>本批列出 '+esc(p.suggestions.length)+' 個草稿建議。'+
   '從 '+esc(taiStamp(p.continuation.start))+' 開始還有可補的班；確認本批後會重新計算下一批，不會自動建立或發布。</div>':'')+controls+'</div>':
  controls+'<p class="muted">'+scopeNote+'</p>';
 const gaps=p?.gaps?.length===1&&!p.gaps[0].branch_id?
  '<div class="notice">尚未設定分店最低人力需求，沒有產生排班建議。</div>':
  p?.gaps?.length?'<div class="notice warning">'+(p.continuation?'已檢查的範圍有 ':'目前有 ')+p.gaps.length+' 個未滿足人力需求的班段，系統不會強制排出超時／衝突班表。</div>':'';
 $('appContent').insertAdjacentHTML('beforeend',
  panel('自動排班建議（主管確認後才存草稿）',
   notice+(busy?'<p role="status">正在整理排班建議…</p>':'')+'<div class="notice">排班建議參考員工班表、休假、可上班時間及工時，仍須由主管確認是否符合勞動法規。</div>'+
   preview+gaps+(trialBranch&&p?.gaps.some(g=>g.cap||g.rest||g.weekly)?'<section aria-label="排班規則造成的補排缺口"><h3>受排班規則限制，這些人力尚未補足</h3><ul>'+
    p.gaps.filter(g=>g.cap||g.rest||g.weekly).map(g=>'<li>'+esc(taiStamp(g.start))+' ～ '+esc(taiStamp(g.end))+'：'+
     [g.cap?'需排 '+g.minutes+' 分鐘，單班上限 '+g.cap+' 分鐘':'',g.rest?'班間休息至少 '+g.rest+' 分鐘':'',
      g.weekly?'每週排定上限 '+g.weekly+' 分鐘':''].filter(Boolean).map(esc).join('；')+'，仍缺 '+esc(g.missing)+' 人。</li>').join('')+'</ul></section>':'')));
};
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b)return;
 try{
  if(b.dataset.extra==='importCsv')openCsvImport();
  else if(b.dataset.extra==='sampleCsv')downloadCsv();
  else if(b.dataset.extra==='autoPreview')await wfAutoOperate();
  else if(b.dataset.extra==='autoCommit')await wfAutoOperate(true);
 }catch(err){banner(err.message,true);}
});
$('overlay').addEventListener('click',async e=>{
 const b=e.target.closest('[data-extra]');if(!b)return;
 if(!['previewImport','runImport'].includes(b.dataset.extra)||b.disabled)return;
 const scope=wfWorkspaceScope();
 b.disabled=true;
 try{
  if(b.dataset.extra==='previewImport')await previewCsvImport();
  else await runCsvImport();
 }catch(err){if(b.isConnected&&scope===wfWorkspaceScope())banner(err.message,true);}
 finally{
  if(b.isConnected){
   const check=b.dataset.extra==='previewImport',p=wfCsvPreview;
   b.disabled=!check&&(!p||p.reviewed.issues.length>0);
  }
 }
});
$('overlay').addEventListener('change',e=>{
 if(e.target?.id!=='csvFile')return;
 wfCsvPreview=null;wfCsvReading=null;
 const button=$('wfCsvConfirm'),out=$('wfCsvPreviewResult');
 if(button)button.disabled=true;
 if(out)out.textContent='檔案已變更，請重新檢查。';
});


/* Prevent a shift-swap form from defaulting to the same worker. */
$('overlay').addEventListener('change',e=>{
 if(e.target?.id==='source_shift_id'){
  const selected=(app.data?.shifts||[]).find(s=>s.id===e.target.value);
  const target=$('target_shift_id');if(!selected||!target)return;
  target.innerHTML=(app.data?.shifts||[]).filter(s=>s.status==='published'&&s.member_id!==selected.member_id&&(!wfIsEmployeeTrial()||taiDay(s.starts_at)>=today()))
    .map(s=>'<option value="'+esc(s.id)+'">'+personLabel(s.member_id)+' · '+taiDay(s.starts_at)+' '+taiTime(s.starts_at)+'</option>').join('');
 }
});



/* HR-LVE policies: tenant-scoped rule versions, entitlement grants and staged approvals. */
extraNames.add('leave_policy');extraNames.add('leave_grant');
function currentLeavePolicies(){
 const data=[...(app.data?.leavePolicies||[])].filter(x=>x.effective_from<=today())
  .sort((a,b)=>b.effective_from.localeCompare(a.effective_from));
 const latest=[];const seen=new Set();
 for(const p of data){if(!seen.has(p.leave_kind)){seen.add(p.leave_kind);latest.push(p);}}
 return latest;
}
const priorLeaveRequests=requests;
requests=function(){
 priorLeaveRequests();
 const policies=currentLeavePolicies();
 const canEdit=app.mode==='demo'||['owner','hr'].includes(role());
 const rows=policies.map(p=>tr([
  esc(p.label),esc(p.yearly_basis==='anniversary'?'週年制':'曆年制'),
  p.balance_required?'需要核定額度':'依假別規則',
  esc(p.approval_levels)+' 層',status(p.is_active?'active':'inactive'),
  esc(p.effective_from)
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('假別政策與生效版本',table(['假別','年度制','額度','簽核','狀態','生效日'],rows),
    canEdit?'<div class="flex"><button class="btn small" data-extra="newLeavePolicy">設定假別政策</button>'+
     '<button class="btn small" data-extra="newLeaveGrant">核定員工假期時數</button></div>':'')+
  '<div class="notice">假別時數由企業配置；待審申請會預先占用額度。這不是自動核發的法定特休，也不代表已完成勞動法令檢核。</div>');
};
const wfLeavePolicyEditors=new WeakMap();
function wfCheckLeavePolicyEditor(data){
 const form=$('overlay').querySelector('form[data-form="leave_policy"]');
 if(!wfLeavePolicyEditors.get(form)?.canSave(data.leave_kind,data.effective_from))
  throw Error('請先確認所選假別和生效日期的規則版本，再儲存。');
}
function showLeavePolicyForm(){
 if(!(app.mode==='demo'||['owner','hr'].includes(role())))throw Error('只有企業負責人或人資可以設定假別');
 const choices=new Map(wfBuiltinLeaveChoices);
 for(const p of [...(app.data?.leavePolicies||[])].sort((a,b)=>a.effective_from.localeCompare(b.effective_from)))choices.set(p.leave_kind,p.label);
 const newCode='custom_'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>String.fromCharCode(97+(b>>4),97+(b&15))).join('');
 showExtraForm('假別與生效規則','leave_policy',[
  {name:'leave_kind',label:'選擇假別',html:selectField('leave_kind',[...choices].map(([code,label])=>'<option value="'+esc(code)+'" '+(code==='annual'?'selected':'')+'>'+esc(label)+'</option>').join('')+'<option value="'+newCode+'">新增自訂假別</option>')},
  {name:'label',label:'假別名稱',html:input('label','text',choices.get('annual')||'特別休假','maxlength="80" required')},
  {name:'effective_from',label:'生效日期',wide:true,html:input('effective_from','date',today())+
   '<p class="muted" id="wfLeavePolicyStatus" role="status"></p>'+
   '<p class="muted">換假別或日期會切換版本；切回原選項可找回本次未儲存的草稿。</p>'+
   '<button class="btn small" id="wfLeavePolicyRetry" type="button" hidden>重試讀取規則</button>'},
  {name:'yearly_basis',label:'年度規則',html:selectField('yearly_basis',
    '<option value="calendar">曆年制</option><option value="anniversary">到職週年制</option>')},
  {name:'balance_required',label:'是否須有核定額度',html:selectField('balance_required',
    '<option value="true">須有額度並扣除待審</option><option value="false">不強制核定額度</option>')},
  {name:'carryover_hours',label:'企業核定結轉時數',html:input('carryover_hours','number','0','min="0" max="4000" step="0.01"')},
  {name:'approval_levels',label:'簽核層數',html:selectField('approval_levels',
    '<option value="1">單層</option>'+(app.mode==='demo'?'':'<option value="2">兩層（不同主管）</option><option value="3">三層（不同主管）</option>'))},
  {name:'requires_document',label:'證明文件',html:selectField('requires_document',
    '<option value="false">不要求</option><option value="true">須提供證明文件（尚需附件開通）</option>')},
  {name:'is_active',label:'規則狀態',html:selectField('is_active',
    '<option value="true">啟用</option><option value="false">停用</option>')}
 ],'儲存規則版本');
 const form=$('leave_kind').form,el=name=>form.elements.namedItem(name);
 const select=el('leave_kind'),date=el('effective_from'),submit=form.querySelector('[type="submit"]'),
  status=$('wfLeavePolicyStatus'),retry=$('wfLeavePolicyRetry');
 const fields=['label','yearly_basis','balance_required','carryover_hours','approval_levels','requires_document','is_active'];
 const scope=wfWorkspaceScope(),tenant=app.tenantId,acting=role(),snapshot=app.data,demo=app.mode==='demo';
 const inScope=()=>form.isConnected&&scope===wfWorkspaceScope()&&app.data===snapshot&&role()===acting&&app.tab==='requests';
 const drafts=new Map();
 let load=null;
 const key=(kind,day)=>kind+'|'+day;
 wfLeavePolicyEditors.set(form,{canSave:(kind,day)=>inScope()&&load?.state==='ready'&&load.key===key(kind,day)});
 const setDisabled=disabled=>{submit.disabled=disabled;for(const name of fields)el(name).disabled=disabled;};
 const update=async()=>{
  const kind=select.value,day=date.value,k=key(kind,day);
  if(load?.key===k&&['ready','loading'].includes(load.state)&&inScope())return;
  if(load?.state==='ready')drafts.set(load.key,new Map(fields.flatMap((name,index)=>{
   const value=el(name).value;
   return value===load.baseline[index]?[]:[[name,value]];
  })));
  const request=load={key:k,state:'loading'};
  const current=()=>load===request&&inScope()&&key(select.value,date.value)===k;
  setDisabled(true);retry.hidden=true;
  for(const name of fields)el(name).value='';
  if(!inScope()){status.textContent='企業資料已變更，請關閉後重新開啟規則表單。';request.state='error';return;}
  if(!/^[a-z_]{2,40}$/.test(kind)||!wfValidWeeklyDate(day)){
   status.textContent='請先選擇有效的假別和生效日期。';request.state='error';return;
  }
  status.textContent='正在讀取所選日期適用的假別規則…';
  try{
   const matching=row=>row.tenant_id===tenant&&row.leave_kind===kind&&wfValidWeeklyDate(row.effective_from)&&row.effective_from<=day;
   const params=new URLSearchParams({select:'tenant_id,leave_kind,effective_from,'+fields.join(','),
    tenant_id:'eq.'+tenant,leave_kind:'eq.'+kind,effective_from:'lte.'+day,order:'effective_from.desc',limit:'1'});
   const rows=demo?(snapshot?.leavePolicies||[]).filter(matching).sort((a,b)=>b.effective_from.localeCompare(a.effective_from)).slice(0,1):
    await query('wm_leave_policies',params.toString());
   if(!current())return;
   if(!Array.isArray(rows)||rows.length>1||rows.some(row=>!matching(row)))throw Error('假別版本不符');
   const row=rows[0],defaults=[new Map(wfBuiltinLeaveChoices).get(kind)||'','calendar','true','0','1','false','true'];
   if(row&&(!row.label||!['calendar','anniversary'].includes(row.yearly_basis)||
     typeof row.balance_required!=='boolean'||typeof row.requires_document!=='boolean'||typeof row.is_active!=='boolean'||
     !Number.isFinite(row.carryover_hours)||row.carryover_hours<0||row.carryover_hours>4000||
     ![1,2,3].includes(row.approval_levels)))throw Error('假別版本資料不完整');
   request.baseline=row?fields.map(name=>String(row[name])):defaults;
   const draft=drafts.get(k);
   fields.forEach((name,index)=>{el(name).value=draft?.get(name)??request.baseline[index];});
   if(fields.some(name=>el(name).tagName==='SELECT'&&!el(name).value))throw Error('假別版本選項不完整');
   status.textContent=row?(row.effective_from===day?'已載入同一天的版本；儲存會更新此版本。':
    '已帶入 '+row.effective_from+' 的規則；儲存會建立所選日期的新版本。'):
    '所選日期沒有先前版本，將建立新的假別規則。';
   request.state='ready';setDisabled(false);
  }catch{
   if(!current())return;
   request.state='error';status.textContent='無法確認此假別版本，未開放儲存。';retry.hidden=false;
  }
 };
 select.addEventListener('change',update);
 date.addEventListener('change',update);
 retry.addEventListener('click',update);
 void update();
}
async function wfConfirmLeaveGrant(rpc,read,tenant,data,current){
 const uncertain=()=>Object.assign(Error('無法確認核定額度是否已儲存。請關閉後重查原員工、假別和年度，不要直接重送。'),{code:'request_unconfirmed'});
 const member=data.member_id,kind=data.leave_kind,year=Number(data.year),hours=Number(data.hours);
 if(!current())return null;
 let receipt;
 try{receipt=await rpc('wm_grant_leave_hours',{p_tenant:tenant,p_member:member,p_year:year,p_kind:kind,p_hours:hours});}
 catch(error){if(!current())return null;if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();throw error;}
 if(!current())return null;
 const id=receipt?.id;
 if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||
   id==='00000000-0000-0000-0000-000000000000'||!Number.isFinite(receipt.hours)||receipt.hours!==hours)throw uncertain();
 const args=new URLSearchParams({select:'id,tenant_id,member_id,year,leave_kind,hours',id:'eq.'+id,
  tenant_id:'eq.'+tenant,member_id:'eq.'+member,year:'eq.'+year,leave_kind:'eq.'+kind,limit:'2'});
 let rows;
 try{rows=await read('wm_leave_entitlements',args.toString());}
 catch{if(!current())return null;throw uncertain();}
 if(!current())return null;
 const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 if(row?.id!==id||row.tenant_id!==tenant||row.member_id!==member||row.year!==year||
    row.leave_kind!==kind||row.hours!==hours)throw uncertain();
 return row;
}
const wfUnconfirmedLeaveGrantForms=new WeakSet();
async function wfSubmitLeaveGrant(data,form){
 if(wfUnconfirmedLeaveGrantForms.has(form))return;
 const scope=wfWorkspaceScope(),tenant=app.tenantId,acting=role(),tab=app.tab,token=app.token;
 const active=()=>scope===wfWorkspaceScope()&&app.tab===tab&&role()===acting&&['owner','hr'].includes(acting);
 const current=()=>active()&&form?.isConnected&&$('overlay').querySelector('form[data-form="leave_grant"]')===form;
 if(!token||!tenant||!current())throw Error('企業或權限已變更，請重新開啟額度核定表單');
 const fields=['member_id','leave_kind','year','hours'].map(name=>form.elements.namedItem(name));
 if(fields.some(field=>!field))throw Error('額度核定表單不完整，請重新開啟');
 const disabled=fields.map(field=>field.disabled);
 fields.forEach(field=>{field.disabled=true;});app.busy=true;
 let result;
 try{result=await wfConfirmLeaveGrant((fn,payload)=>call('/rest/v1/rpc/'+fn,'POST',payload,token,false),query,tenant,data,current);}
 catch(error){
  if(error?.code==='request_unconfirmed'){
   wfUnconfirmedLeaveGrantForms.add(form);
   if(current()){
    const submit=form.querySelector('[type="submit"]');
    if(submit)submit.disabled=true;
    form.insertAdjacentHTML('beforeend','<p class="notice" role="alert">'+esc(error.message)+'</p>');
   }
  }
  throw error;
 }
 finally{
  app.busy=false;fields.forEach((field,i)=>{field.disabled=disabled[i];});
  if(!current()&&app.reloadQueued){app.reloadQueued=false;await reload(true);}
 }
 if(!result||!current())return;
 closeModal();app.reloadQueued=false;
 try{await reload(true);}
 catch{if(active()&&!$('overlay').querySelector('form'))banner('假期額度已核定，但清單未更新；請重新整理核對。',true);return result;}
 if(active()&&!$('overlay').querySelector('form'))banner('員工假期額度已核定');
 return result;
}
const wfLeaveGrantEditors=new WeakMap();
function showLeaveGrantForm(){
 if(!(app.mode==='demo'||['owner','hr'].includes(role())))throw Error('只有企業負責人或人資可以核定額度');
 const policies=currentLeavePolicies();
 const select=policies.map(p=>'<option value="'+esc(p.leave_kind)+'">'+esc(p.label)+'</option>').join('')
  ||'<option value="annual">特別休假</option>';
 showExtraForm('核定員工假期時數','leave_grant',[
  {name:'member_id',label:'員工',html:memberFilter(getSelected())},
  {name:'leave_kind',label:'假別',html:selectField('leave_kind',select)},
  {name:'year',label:'所屬年度／週年期起始年度',html:input('year','number',today().slice(0,4),'min="2000" max="2150"')},
  {name:'hours',label:'本次核定總時數',html:input('hours','number',app.mode==='demo'?'80':'','min="0" max="4000" step="0.01" aria-describedby="wfGrantHint"')+
   '<p class="muted" id="wfGrantCurrent" role="status"'+(app.mode==='demo'?' hidden':'')+'></p>'+
   '<button type="button" class="btn small" id="wfGrantRetry" hidden>重試查詢原額度</button>'+
   '<p class="muted" id="wfGrantHint" role="status">輸入新的總時數；儲存會取代這位員工該假別、該年度的核定額度，不是追加。</p>'}
 ],'儲存員工額度');
 const form=$('hours').form,fields=form.elements,hours=fields.namedItem('hours'),hint=$('wfGrantHint');
 const scope=wfWorkspaceScope(),actor=role(),snapshot=app.data,demo=app.mode==='demo';
 const current=$('wfGrantCurrent'),retry=$('wfGrantRetry'),submit=form.querySelector('[type="submit"]');
 const live=()=>form.isConnected&&scope===wfWorkspaceScope()&&actor===role()&&app.data===snapshot;
 const key=()=>JSON.stringify(['member_id','leave_kind','year'].map(k=>fields.namedItem(k).value));
 let target=key(),entered=demo?{target:key(),value:hours.value}:null,receipt=null;
 async function readGrant(){
  if(demo||!live()||wfUnconfirmedLeaveGrantForms.has(form))return;
  const [member,kind,year]=JSON.parse(key());
  receipt=null;submit.disabled=true;retry.hidden=true;
  if(!member||!kind||!/^\d{4}$/.test(year)||Number(year)<2000||Number(year)>2150){
   current.textContent='請選擇員工、假別及有效年度。';return;
  }
  const request={key:key(),ready:false};receipt=request;current.textContent='正在查詢目前的核定總時數…';
  try{
   const tenant=app.tenantId;
   const filters=new URLSearchParams({select:'tenant_id,member_id,leave_kind,year,hours',tenant_id:'eq.'+tenant,
    member_id:'eq.'+member,leave_kind:'eq.'+kind,year:'eq.'+year,limit:'2'});
   const rows=await query('wm_leave_entitlements',filters.toString());
   if(!live()||receipt!==request||request.key!==key())return;
   if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.tenant_id!==tenant||r.member_id!==member||
     r.leave_kind!==kind||r.year!==Number(year)||!Number.isFinite(r.hours)||r.hours<0||r.hours>4000))
    throw Error('無法確認核定額度');
   current.textContent=rows.length?'目前核定總時數：'+rows[0].hours+' 小時（不是剩餘時數）。':'此員工在所選假別及年度尚未核定額度。';
   request.ready=true;submit.disabled=wfUnconfirmedLeaveGrantForms.has(form);
  }catch{
   if(live()&&receipt===request&&request.key===key()){
    current.textContent='無法確認原額度，暫停儲存；請重試。';retry.hidden=false;
   }
  }
 }
 const syncTarget=()=>{
  if(key()!==target){
   target=key();entered=null;hours.value='';
   if(!demo){receipt=null;submit.disabled=true;retry.hidden=true;current.textContent='請確認新對象，重新查詢原額度。';}
   hint.textContent='核定對象已變更，請重新輸入總時數。儲存會取代原額度，不是追加。';
  }
 };
 for(const field of ['member_id','leave_kind','year']){
  fields.namedItem(field).addEventListener('input',syncTarget);
  fields.namedItem(field).addEventListener('change',()=>{syncTarget();void readGrant();});
 }
 hours.addEventListener('input',()=>{syncTarget();entered={target:key(),value:hours.value};});
 retry.addEventListener('click',readGrant);void readGrant();
 wfLeaveGrantEditors.set(form,data=>live()&&(demo||(receipt?.ready&&receipt.key===key()))&&
  (demo||(entered?.target===key()&&entered.value===data.hours))&&data.hours!==''&&form.checkValidity()&&
  ['member_id','leave_kind','year'].every(k=>fields.namedItem(k).value===data[k]));
}
/* HR-LVE-04: query the authoritative leave ledger for a selected policy day.
 * This is a recalculation from current records, not a stored past-day snapshot. */
let wfLeaveBalanceView=null;
function wfLeaveBalanceScope(){
 return [wfWorkspaceScope(),app.tab,role()].join('|');
}
function wfLeaveBalanceMembers(){
 const own=role()==='employee';
 return (app.data?.members||[]).filter(m=>m.tenant_id===app.tenantId&&
  (!own||(m.user_id===app.user?.id&&m.status==='active')));
}
function wfLeaveBalanceForm(selected){
 const members=wfLeaveBalanceMembers(),scope=wfLeaveBalanceScope();
 const previous=wfLeaveBalanceView?.scope===scope?wfLeaveBalanceView:null;
 const member=members.some(m=>m.id===previous?.member)?previous.member:
  members.some(m=>m.id===selected)?selected:members[0]?.id||'';
 return {members,member,on:previous?.on??today(),previous};
}
function wfValidateLeaveBalances(rows,on){
 const hours=['granted_hours','carryover_hours','approved_hours','pending_hours','remaining_hours'];
 const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
 const day=x=>typeof x==='string'&&wfValidWeeklyDate(x);
 if(!Array.isArray(rows)||rows.some(r=>!id(r?.policy_id)||typeof r.kind!=='string'||!r.kind||
  typeof r.label!=='string'||!r.label||!['calendar','anniversary'].includes(r.yearly_basis)||
  !day(r.starts_on)||!day(r.ends_before)||r.starts_on>on||r.ends_before<=on||
  r.year!==Number(r.starts_on.slice(0,4))||hours.some(k=>typeof r[k]!=='number'||!Number.isFinite(r[k])||r[k]<0))||
  new Set(rows.map(r=>r.kind)).size!==rows.length||
  new Set(rows.map(r=>r.policy_id.toLowerCase())).size!==rows.length||rows.some(r=>{
   // SQL uses exact numeric hours; allow only rounding noise from JSON doubles,
   // not a different ledger balance. A negative balance is clamped to zero.
   const expected=Math.max(0,r.granted_hours+r.carryover_hours-r.approved_hours-r.pending_hours);
   const tolerance=Number.EPSILON*16*Math.max(1,...hours.map(k=>r[k]));
   return !Number.isFinite(expected)||Math.abs(r.remaining_hours-expected)>tolerance;
  }))
  throw Error('伺服器回傳的假額期間或時數無法確認，請重新查詢');
 return rows;
}
function wfLeaveBalanceContent(form){
 const {member,on,previous}=form,data=app.data;
 if(!member)return '<p class="muted">目前沒有可查詢的員工。</p>';
 const valid=previous?.data===data&&previous.member===member&&previous.on===on;
 if(valid&&previous.status==='loading')return '<p class="muted">正在查詢假別生效版本與額度…</p>';
 if(valid&&previous.status==='error')return '<p class="muted">'+esc(wfUserError(previous.error))+'</p>';
 let rows=valid&&previous.status==='ready'?previous.rows:null;
 if(!previous&&data?.leaveBalanceOn===on&&Array.isArray(data.leaveBalances?.[member])){
  try{rows=wfValidateLeaveBalances(data.leaveBalances[member],on);}
  catch(error){return '<p class="muted">'+esc(wfUserError(error))+'</p>';}
 }
 if(!rows)return '<p class="muted">請依所選員工與日期查詢，未顯示上一次的額度。</p>';
 const note='<p class="muted">依 '+esc(on)+' 適用的假別規則及目前紀錄計算，僅供參考，不可直接作為薪資或法定假期依據。</p>';
 if(!rows.length)return note+'<p class="muted">這個日期沒有可顯示的生效假別。</p>';
 const time=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(n)+' 小時';
 return note+rows.map(r=>{
  const policy=(data?.leavePolicies||[]).find(p=>p.id===r.policy_id&&p.leave_kind===r.kind&&
   wfValidWeeklyDate(p.effective_from)&&p.effective_from<=on);
  return '<div class="bar-row"><span>'+esc(r.label)+' · '+esc(r.yearly_basis==='anniversary'?'週年制':'曆年制')+
   '</span><strong>可用 '+esc(time(r.remaining_hours))+'</strong></div>'+
   '<p>'+esc(r.starts_on+' ～ '+dayAdd(r.ends_before,-1))+'</p>'+
   (policy?'<p class="muted">適用假別版本自 '+esc(policy.effective_from)+' 生效</p>':'')+
   '<p class="muted">核定 '+esc(time(r.granted_hours))+'、結轉 '+esc(time(r.carryover_hours))+
   '、已核准 '+esc(time(r.approved_hours))+'、待審保留 '+esc(time(r.pending_hours))+'</p>';
 }).join('');
}
function wfLeaveBalancePanel(selected){
 const f=wfLeaveBalanceForm(selected);
 return '<div class="toolbar"><div class="field"><label for="balanceMember">查詢員工</label>'+
  '<select id="balanceMember">'+options(f.members,m=>m.display_name,f.member)+'</select></div>'+
  '<div class="field"><label for="wfBalanceDate">依日期查詢假額期間（台灣）</label>'+
  '<input id="wfBalanceDate" type="date" value="'+esc(f.on)+'"></div>'+
  '<button type="button" class="btn" data-extra="lookupLeaveBalance" '+(f.member?'':'disabled')+'>查詢額度期間</button></div>'+
  '<div id="wfBalanceOutput" aria-live="polite">'+wfLeaveBalanceContent(f)+'</div>';
}
function wfRenderLeaveBalanceOutput(){
 const output=$('wfBalanceOutput');
 if(output)output.innerHTML=wfLeaveBalanceContent(wfLeaveBalanceForm($('balanceMember')?.value));
}
function wfEditLeaveBalance(){
 if(app.mode!=='real'||app.tab!=='requests'||!$('wfBalanceOutput'))return;
 wfLeaveBalanceView={scope:wfLeaveBalanceScope(),data:app.data,member:$('balanceMember')?.value,
  on:$('wfBalanceDate')?.value,status:'edited'};
 wfRenderLeaveBalanceOutput();
}
async function refreshLeaveMemberBalance(id,on){
 if(app.mode!=='real'||app.tab!=='requests'||!app.token||!app.tenantId||
    !wfLeaveBalanceMembers().some(m=>m.id===id))throw Error('無法確認這位員工的查詢範圍');
 if(!wfValidWeeklyDate(on))throw Error('請選擇有效的額度查詢日期');
 const scope=wfLeaveBalanceScope(),data=app.data,tenant=app.tenantId;
 if(wfLeaveBalanceView?.scope===scope&&wfLeaveBalanceView.data===data&&wfLeaveBalanceView.member===id&&
    wfLeaveBalanceView.on===on&&wfLeaveBalanceView.status==='loading')return;
 const work={scope,data,member:id,on,status:'loading'};
 wfLeaveBalanceView=work;wfRenderLeaveBalanceOutput();
 const current=()=>wfLeaveBalanceView===work&&scope===wfLeaveBalanceScope()&&data===app.data;
 try{
  const rows=await call('/rest/v1/rpc/wm_leave_balances','POST',
   {p_tenant:tenant,p_member:id,p_on:on},app.token);
  if(!current())return;
  work.rows=wfValidateLeaveBalances(rows,on);work.status='ready';
 }catch(error){
  if(!current())return;
  work.error=error.message||'無法查詢假額期間，請重試';work.status='error';
 }
 if(current())wfRenderLeaveBalanceOutput();
}
for(const event of ['input','change'])$('appContent').addEventListener(event,e=>{
 if(['balanceMember','wfBalanceDate'].includes(e.target?.id))wfEditLeaveBalance();
});
const previousStageApprovals=approvals;
approvals=function(){
 previousStageApprovals();
 const steps=app.data?.requestStages||[];
 const list=(app.data?.requests||[]).filter(x=>x.status==='pending'&&x.kind==='leave');
 const rows=list.map(r=>{
  const version=(app.data.leavePolicies||[]).find(p=>p.id===r.leave_policy_id);
  const required=Number(version?.approval_levels||1);
  const completed=steps.filter(x=>x.request_id===r.id).length;
  return tr([personLabel(r.member_id),esc(wfLeaveRecordLabel(r)),
   esc(completed)+' / '+esc(required)]);
 });
 if(list.length)$('appContent').insertAdjacentHTML('beforeend',
  panel('多層請假簽核進度',table(['申請員工','假別','已完成／需要'],rows)));
};
document.addEventListener('click',e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b)return;
 try{
  if(b.dataset.extra==='lookupLeaveBalance')void refreshLeaveMemberBalance($('balanceMember')?.value,$('wfBalanceDate')?.value)
   .catch(error=>banner(error.message,true));
  else if(b.dataset.extra==='newLeavePolicy')showLeavePolicyForm();
  else if(b.dataset.extra==='newLeaveGrant')showLeaveGrantForm();
 }catch(err){banner(err.message,true);}
});


/* PRD HR-LVE: display configured custom leave names without changing statuses. */
const oldLeaveKind=kind;
function wfLeaveRecordLabel(record,policies=app.data?.leavePolicies||[]){
 const v=record?.leave_kind;
 if(typeof v!=='string'||!v)return oldLeaveKind(v);
 const versions=policies.filter(p=>p.leave_kind===v&&(app.mode!=='real'||p.tenant_id===app.tenantId));
 if(record.leave_policy_id)return versions.find(p=>p.id===record.leave_policy_id)?.label||oldLeaveKind(v);
 const day=Number.isFinite(Date.parse(record.starts_at))?taiDay(record.starts_at):today();
 const current=versions.filter(p=>wfValidWeeklyDate(p.effective_from)&&p.effective_from<=day)
  .sort((a,b)=>b.effective_from.localeCompare(a.effective_from))[0];
 return current?.label||oldLeaveKind(v);
}
kind=function(v){return wfLeaveRecordLabel({leave_kind:v});};;



/* PRD HR-ATT-05/08: server-produced anomalies, resolution SLA and rules. */
TABS.anomalies=['出勤異常','檢查已完成班別的遲到、早退與缺卡；主管追蹤異常與補卡原因。'];

extraNames.add('attendance_scan');extraNames.add('trial_attendance_scan');extraNames.add('attendance_resolve');extraNames.add('attendance_rule');extraNames.add('attendance_explain');
app.anomalyFrom=dayAdd(today(),-7);
app.anomalyThrough=today();
const anomalyTitles={missing_in:'缺上班卡',missing_out:'缺下班卡',late:'遲到',early:'早退'};
const wfMissingPunchTypes={missing_in:'漏上班卡',missing_out:'漏下班卡'};
const wfTrialCorrectionTypes=new Set(['漏上班卡','漏下班卡','上下班皆漏卡','出勤時間更正']);
function wfTrialStoredCorrectionType(request){
 // Older pending browser trials store the structured choice in this exact prefix.
 const old=/^【([^】]+)】/.exec(request?.reason||'')?.[1];
 const type=request?.trial_correction_type||old;
 return wfTrialCorrectionTypes.has(type)?type:null;
}
function wfTrialApprovedCorrectionVersion(data,request,actor,now){
 const tenant=data?.tenant?.id,type=wfTrialStoredCorrectionType(request);
 const m=(data?.members||[]).find(row=>row.id===request?.member_id&&row.tenant_id===tenant&&row.status==='active');
 if(!data?.tenant?.is_demo||!tenant||request?.tenant_id!==tenant||request.kind!=='correction'||
    request.status!=='pending'||!request.id||!m||!type||!(Date.parse(request.starts_at)<Date.parse(request.ends_at))||
    !Number.isFinite(Date.parse(now))||actor?.tenant_id!==tenant||actor.status!=='active'||
    !wfTrialCanReview(data,request,actor)||(data.corrections||[]).some(r=>r.tenant_id===tenant&&r.request_id===request.id))
  throw Error('無法確認這筆待審補卡的來源、類型或簽核權限，未建立補卡紀錄。');
 // Only an explicit originating anomaly may attribute a scheduled site.
 const origin=wfTrialCorrectionOrigin(data,request);
 return {trial_revision:true,request_id:request.id,member_id:request.member_id,version:1,type,
  starts_at:request.starts_at,ends_at:request.ends_at,approved_at:now,approved_by:actor.id,
  original_case_id:origin?.case_id||null,scheduled_branch_id:origin?.branch_id||null};
}
// Only a request started from this exact trial case is linked; never guess from a date or reason.
function wfTrialMissingCorrectionState(data,member,row){
 const tenant=data?.tenant?.id;
 if(!tenant||member?.tenant_id!==tenant||member.status!=='active'||row?.tenant_id!==tenant||
    row.member_id!==member.id||!row.id||!Object.hasOwn(wfMissingPunchTypes,row.kind))return '';
 let state='';
 for(const request of data.requests||[]){
  if(request.tenant_id!==tenant||request.member_id!==member.id||request.kind!=='correction'||
     request.trial_anomaly_id!==row.id)continue;
  if(request.status==='approved')return 'approved';
  if(request.status==='pending')state='pending';
 }
 return state;
}
// The scheduled site is case evidence, not the employee's home branch or the GPS punch location.
function wfTrialAnomalyOrigin(data,row){
 const tenant=data?.tenant?.id;
 const expected=Date.parse(row?.expected_at),created=Date.parse(row?.created_at);
 if(!tenant||row?.tenant_id!==tenant||!row.member_id||!row.id||!Number.isFinite(expected)||
    !['missing_in','missing_out','late','early'].includes(row.kind))return null;
 const result={tenant_id:tenant,member_id:row.member_id,case_id:row.id,expected_at:row.expected_at,branch_id:null};
 const matches=(data.shifts||[]).filter(s=>s.tenant_id===tenant&&s.id===row.shift_id);
 if(matches.length!==1)return result;
 const shift=matches[0],edge=['missing_in','late'].includes(row.kind)?shift.starts_at:shift.ends_at;
 const version=Date.parse(shift.updated_at);
 if(shift.member_id!==row.member_id||shift.status!=='published'||Date.parse(edge)!==expected||
   !Number.isFinite(created)||!Number.isFinite(version)||version>created)return result;
 const sites=(data.branches||[]).filter(b=>b.tenant_id===tenant&&b.id===shift.branch_id);
 if(sites.length===1)result.branch_id=sites[0].id;
 return result;
}
function wfTrialCorrectionOrigin(data,request){
 if(request?.kind!=='correction'||!request.trial_anomaly_id||!request.member_id||
    !data?.tenant?.id||request.tenant_id!==data.tenant.id)return null;
 const prior=request.trial_anomaly_origin;
 if(prior&&prior.tenant_id===request.tenant_id&&prior.member_id===request.member_id&&
    prior.case_id===request.trial_anomaly_id&&Number.isFinite(Date.parse(prior.expected_at)))return prior;
 const rows=(data.attendanceCases||[]).filter(x=>x.id===request.trial_anomaly_id&&
  x.tenant_id===request.tenant_id&&x.member_id===request.member_id&&Object.hasOwn(wfMissingPunchTypes,x.kind));
 return rows.length===1?wfTrialAnomalyOrigin(data,rows[0]):null;
}
function wfTrialAnomalyBranchLabel(data,origin){
 const tenant=data?.tenant?.id;
 if(!tenant||origin?.tenant_id!==tenant||!origin.branch_id)return '無法確認原班次門市';
 const sites=(data.branches||[]).filter(b=>origin.branch_id===b.id&&b.tenant_id===tenant);
 return sites.length===1&&typeof sites[0].name==='string'&&sites[0].name.trim()?sites[0].name:'無法確認原班次門市';
}
function wfTrialCorrectionOriginHtml(origin,data=app.data){
 if(!origin)return '';
 return '<div class="muted" data-wf-correction-origin><strong>原異常班次門市：</strong>'+esc(wfTrialAnomalyBranchLabel(data,origin))+
  '｜<strong>原應打卡：</strong>'+esc(taiStamp(origin.expected_at))+'（台灣）</div>';
}
function wfTrialCorrectionDateHint(kind){
 return kind==='missing_in'?'出勤開始日期須為異常日期（台灣），時間仍可照實填寫。':
  '出勤結束日期須為異常日期（台灣）；跨夜班可從前一天開始。';
}
function wfValidateTrialMissingCorrection(data,applicant,payload,trialEmployee){
 const caseRow=(data.attendanceCases||[]).find(x=>x.id===payload.trial_anomaly_id&&
  x.member_id===applicant.id&&x.tenant_id===data.tenant?.id);
 const error=message=>Object.assign(Error(message),{code:'trial_missing_correction'});
 if(!trialEmployee||payload.kind!=='correction'||caseRow?.status!=='open'||
    !Object.hasOwn(wfMissingPunchTypes,caseRow.kind)||payload.trial_correction_type!==wfMissingPunchTypes[caseRow.kind])
  throw error('缺卡案件已結案或變更，請回到清單重新確認。');
 const state=wfTrialMissingCorrectionState(data,applicant,caseRow);
 if(state)throw error('這個缺卡案件'+(state==='approved'?'的補卡已核准':'已有待審補卡')+'，未重複送出。');
 const edge=caseRow.kind==='missing_in'?payload.starts_at:payload.ends_at;
 if(!Number.isFinite(Date.parse(edge))||!Number.isFinite(Date.parse(caseRow.expected_at))||
    taiDay(edge)!==taiDay(caseRow.expected_at))throw error(wfTrialCorrectionDateHint(caseRow.kind)+'補卡未送出。');
 return wfTrialAnomalyOrigin(data,caseRow);
}

let wfMissingCorrectionPending=null;
let wfAttendanceCaseSearch=null,wfAttendanceCaseForm=null;
function wfAttendanceCaseDates(from,through){
 const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&dayAdd(d,0)===d;
 if(!valid(from)||!valid(through)||through<from||through>dayAdd(from,30))
  throw Error('請選擇正確的起訖，單次最多 31 天');
 return {begin:new Date(from+'T00:00:00+08:00').toISOString(),end:new Date(dayAdd(through,1)+'T00:00:00+08:00').toISOString()};
}
// Trial scanner only classifies an unambiguous original IN/OUT pair, not absences or guessed punches.
function wfTrialPunctualityPlan(data,from,through,at){
 const tenant=data.tenant?.id,now=Date.parse(at),bounds=wfAttendanceCaseDates(from,through);
 if(data.tenant?.is_demo!==true||!tenant||!Number.isFinite(now))throw Error('無法確認試用掃描範圍。');
 const rules=wfAttendanceRulePayload(data.attendanceRules),padding=120*60000;
 const start=Date.parse(bounds.begin),end=Date.parse(bounds.end);
 const staff=new Set((data.members||[]).filter(m=>m.tenant_id===tenant&&m.status==='active').map(m=>m.id));
 const branches=new Set((data.branches||[]).filter(b=>b.tenant_id===tenant).map(b=>b.id));
 const work=(data.shifts||[]).filter(s=>s.tenant_id===tenant&&staff.has(s.member_id)&&s.status==='published')
  .map(s=>({s,a:Date.parse(s.starts_at),b:Date.parse(s.ends_at)}));
 const byMember=new Map(),malformed=new Set(),ids=new Map();
 for(const p of data.punches||[]){
  if(p.tenant_id!==tenant||!staff.has(p.member_id)||!['IN','OUT'].includes(p.kind))continue;
  const t=Date.parse(p.punched_at);
  if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!Number.isFinite(t)){
   malformed.add(p.member_id);if(ids.has(p.id))malformed.add(ids.get(p.id));continue;
  }
  ids.set(p.id,p.member_id);
  if(!byMember.has(p.member_id))byMember.set(p.member_id,[]);
  byMember.get(p.member_id).push({p,t});
 }
 const rows=[],prior=new Set((data.attendanceCases||[]).filter(x=>x.tenant_id===tenant)
  .map(x=>JSON.stringify([x.member_id,x.shift_id,x.kind])));
 let reviewed=0,skipped=0;
 for(const {s,a,b} of work){
  if(!(a>=start&&a<end)||!(b<=now))continue;
  if(!s.id||!branches.has(s.branch_id)||!(b>a)||b-a>86400000||malformed.has(s.member_id)){
   skipped++;continue;
  }
  if((data.requests||[]).some(r=>{
   if(r.tenant_id!==tenant||r.member_id!==s.member_id||r.kind!=='leave'||r.status!=='approved')return false;
   const left=Date.parse(r.starts_at),right=Date.parse(r.ends_at);
   return !(left<right)||left<b&&right>a;
  })){skipped++;continue;}
  const local=(byMember.get(s.member_id)||[]).filter(e=>e.t>=a-padding&&e.t<=b+padding&&e.t<=now);
  const ins=local.filter(e=>e.p.kind==='IN'),outs=local.filter(e=>e.p.kind==='OUT'),first=ins[0],last=outs[0];
  if(ins.length!==1||outs.length!==1||!(first.t<last.t&&first.t<b&&last.t>a)||
    [first,last].some(({p})=>p.branch_id&&p.branch_id!==s.branch_id)||
    work.some(x=>x.s!==s&&x.s.member_id===s.member_id&&(!Number.isFinite(x.a)||!Number.isFinite(x.b)||
     Math.max(first.t,x.a)<Math.min(last.t,x.b)))){
   skipped++;continue;
  }
  reviewed++;
  for(const [kind,delta,event,expected] of [['late',first.t-a,first,s.starts_at],['early',b-last.t,last,s.ends_at]]){
   if(delta<=rules.grace_minutes*60000)continue; // Equality is still within the configured tolerance.
   const key=JSON.stringify([s.member_id,s.id,kind]);
   if(prior.has(key))continue;
   prior.add(key);
   rows.push({member_id:s.member_id,shift_id:s.id,kind,status:'open',expected_at:expected,observed_at:event.p.punched_at,
    deviation_minutes:Math.ceil(delta/60000),created_at:at,due_at:new Date(now+rules.anomaly_sla_hours*3600000).toISOString(),
    employee_note:'',resolution_note:'',trial_scan_branch_id:s.branch_id,trial_scan_event_id:event.p.id,
    trial_scan_grace_minutes:rules.grace_minutes,trial_scan_sla_hours:rules.anomaly_sla_hours});
  }
 }
 return {rows,reviewed,skipped};
}
function wfCanTrialPunctualityScan(){
 return wfAdminMode&&!wfWebDeepLink&&new URLSearchParams(location.search).get('view')==='trial'&&
  app.mode==='demo'&&!app.user&&!app.token&&app.tenantId===DEMO_ID&&app.tab==='anomalies'&&app.anomalyManagement===true&&manager();
}
let wfTrialPunctualityReceipt=null;
function wfAttendanceCaseKey(){
 return [wfWorkspaceScope(),app.tab,role(),app.anomalyFrom,app.anomalyThrough].join('|');
}
function wfAttendanceResult(){
 const result=wfAttendanceCaseSearch;
 return result?.key===wfAttendanceCaseKey()&&result.data===app.data?result:null;
}
function wfTrialAttendanceCasePeriod(){
 if(app.mode!=='demo'||wfIsEmployeeTrial()||!manager())return null;
 try{return wfAttendanceCaseDates(app.anomalyFrom,app.anomalyThrough);}
 catch{return {invalid:true};}
}
function wfAttendanceCaseItems(period=wfTrialAttendanceCasePeriod()){
 if(app.mode!=='demo')return wfAttendanceResult()?.rows||[];
 const rows=app.data?.attendanceCases||[];
 if(!period)return rows;
 if(period.invalid)return [];
 const begin=Date.parse(period.begin),end=Date.parse(period.end);
 const shifts=new Map((app.data?.shifts||[]).map(x=>[x.id,x]));
 return rows.filter(row=>{
  const shift=shifts.get(row.shift_id),at=Date.parse(shift?.starts_at);
  return shift?.member_id===row.member_id&&shift?.tenant_id===row.tenant_id&&Number.isFinite(at)&&at>=begin&&at<end;
 });
}
async function wfLoadAttendanceCases(manual=false){
 if(app.mode!=='real'||app.tab!=='anomalies'||!app.user?.id||!app.token||!app.tenantId||!app.data)return;
 if(wfAttendanceResult()?.loading||(manual&&!manager()))return;
 const result={key:wfAttendanceCaseKey(),data:app.data,rows:null,error:null,loading:true};
 wfAttendanceCaseSearch=result;
 const tenant=app.tenantId,user=app.user.id,acting=role();
 const current=()=>wfAttendanceResult()===result;
 const check=()=>{if(!current())throw Error('異常查詢範圍已變更');};
 render();
 try{
  const from=app.anomalyFrom,through=app.anomalyThrough;
  const {begin,end}=wfAttendanceCaseDates(from,through);
  const own=await wfVerifyScopedScheduleRole(tenant,user,acting,check,'出勤異常');
  check();
  const scan=await call('/rest/v1/rpc/wm_refresh_attendance','POST',{p_tenant:tenant,p_from:from,p_to:through},app.token,false);check();
  if(scan?.from!==from||scan.through!==through||
    !Number.isSafeInteger(scan.checked_shifts)||scan.checked_shifts<0||
    !Number.isSafeInteger(scan.created_anomalies)||scan.created_anomalies<0)
   throw Error('無法確認所選期間的異常掃描結果，請重新查詢。');
  const params=new URLSearchParams({tenant_id:'eq.'+tenant,'shift.tenant_id':'eq.'+tenant,
   'shift.and':'(starts_at.gte.'+begin+',starts_at.lt.'+end+')'});
  if(acting==='employee')params.set('member_id','eq.'+own.id);
  const columns='id,tenant_id,member_id,shift_id,kind,status,expected_at,observed_at,deviation_minutes,due_at,employee_note,employee_noted_at,resolution_note,shift:wm_shifts!inner(id,tenant_id,member_id,branch_id,starts_at)';
  const endpoint='/rest/v1/wm_attendance_anomalies?select=id,shift:wm_shifts!inner(id)&'+params;
  const count=await call(endpoint,'HEAD',null,app.token);check();
  if(!Number.isSafeInteger(count)||count<0||count>4000)throw Error('無法確認完整案件；請縮小日期範圍');
  const rows=await wfHistoryPages('wm_attendance_anomalies',columns,params.toString(),count,
   async(table,q)=>{check();const part=await query(table,q);check();return part;});
  const finalCount=await call(endpoint,'HEAD',null,app.token);check();
  if(finalCount!==count||rows.some(x=>x.tenant_id!==tenant||(acting==='employee'&&x.member_id!==own.id)||
    !x.shift||x.shift.id!==x.shift_id||x.shift.tenant_id!==tenant||x.shift.member_id!==x.member_id||
    !Number.isFinite(Date.parse(x.shift.starts_at))||Date.parse(x.shift.starts_at)<Date.parse(begin)||Date.parse(x.shift.starts_at)>=Date.parse(end)))
   throw Error('案件範圍或筆數有變動，請重新查詢');
  const confirmed=await wfVerifyScopedScheduleRole(tenant,user,acting,check,'出勤異常');
  if(confirmed.id!==own.id)throw Error('出勤異常查閱身分已變更，請重新查詢');
  result.rows=rows.sort((a,b)=>Date.parse(b.expected_at)-Date.parse(a.expected_at)||a.id.localeCompare(b.id));
  if(manual)banner('已完成 '+scan.checked_shifts+' 個班別檢查，新增 '+scan.created_anomalies+' 件異常');
 }catch(err){if(current())result.error=err.message;}
 finally{result.loading=false;}
 if(current())render();
}
function wfOwnOpenAnomaly(id){
 if(app.tab!=='anomalies')return null;
 const own=wfIsEmployeeTrial()?wfTrialEmployee():(app.mode==='real'&&app.token?app.data?.members?.find(m=>m.tenant_id===app.tenantId&&m.user_id===app.user?.id&&m.status==='active'):null);
 return own?wfAttendanceCaseItems().find(x=>x.id===id&&x.tenant_id===app.tenantId&&x.member_id===own.id&&x.status==='open'):null;
}
const wfAnomalyExplanationForms=new WeakMap(),wfUnconfirmedAnomalyExplanations=new WeakMap();
const wfAnomalyExplanationUncertain='無法確認異常說明是否已送出，請重新查詢原案件，不要直接重送。';
async function wfSaveAnomalyExplanation(id,note,send){
 const uncertain=()=>Object.assign(Error(wfAnomalyExplanationUncertain),{code:'anomaly_explanation_unconfirmed'});
 let receipt;
 try{receipt=await send({p_id:id,p_note:note});}
 catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 if(receipt?.id!==id||receipt?.status!=='open')throw uncertain();
 return receipt;
}
async function wfSubmitAnomalyExplanation(data,form){
 const source=wfAnomalyExplanationForms.get(form);
 const active=()=>source?.scope===wfAttendanceCaseKey()&&source.result===wfAttendanceResult()&&
  source.row===wfOwnOpenAnomaly(data.id);
 const origin=()=>active()&&form.isConnected&&$('overlay').querySelector('form')===form;
 if(!origin())throw Error('案件、查詢期間或登入身分已變更，請重新開啟說明表單');
 if(wfUnconfirmedAnomalyExplanations.get(source.result)?.has(data.id))throw Error(wfAnomalyExplanationUncertain);
 const note=typeof data.note==='string'?data.note.trim():'';
 if(note.length<3||note.length>500)throw Error('請填寫 3～500 字說明');
 const submit=form.querySelector('button[type="submit"]'),field=form.querySelector('textarea[name="note"]'),token=app.token;
 if(!submit||!field)return;
 submit.disabled=true;field.readOnly=true;app.busy=true;
 let receipt;
 try{
  receipt=await wfSaveAnomalyExplanation(data.id,note,body=>
   call('/rest/v1/rpc/wm_explain_attendance_anomaly','POST',body,token,false));
 }catch(error){
  if(error?.code==='anomaly_explanation_unconfirmed'){
   const pending=wfUnconfirmedAnomalyExplanations.get(source.result)||new Set();
   pending.add(data.id);wfUnconfirmedAnomalyExplanations.set(source.result,pending);
   if(origin()){
    submit.textContent='重新查詢後核對';
    form.insertAdjacentHTML('beforeend','<p class="notice" role="alert">'+esc(wfAnomalyExplanationUncertain)+'</p>');
   }
  }
  if(origin()&&error?.code!=='anomaly_explanation_unconfirmed')throw error;
 }finally{
  app.busy=false;
  if(submit.isConnected&&!wfUnconfirmedAnomalyExplanations.get(source.result)?.has(data.id)){submit.disabled=false;field.readOnly=false;}
  if(!origin()&&app.reloadQueued){app.reloadQueued=false;await reload(true);}
 }
 if(!receipt||!origin())return;
 closeModal();wfAttendanceCaseSearch=null;wfAttendanceCaseForm=null;
 app.reloadQueued=false;
 let refreshed=true;
 try{await reload(true);}catch{refreshed=false;}
 if(source.scope===wfAttendanceCaseKey()&&!$('overlay').querySelector('form'))
  banner(refreshed?'異常說明已送出':'異常說明已送出，清單未更新。請重新查詢，不用重送。');
 return receipt;
}
function showAnomalyExplanation(id){
 const x=wfOwnOpenAnomaly(id);if(!x)throw Error('只能說明本人的待處理案件');
 const result=wfAttendanceResult();
 if(app.mode==='real'&&wfUnconfirmedAnomalyExplanations.get(result)?.has(id))throw Error(wfAnomalyExplanationUncertain);
 showExtraForm('異常說明：'+(anomalyTitles[x.kind]||'出勤異常'),'attendance_explain',[
 {name:'id',label:'異常日期',html:'<input type="hidden" name="id" value="'+esc(x.id)+'"><span>'+esc(taiStamp(x.expected_at))+'</span>'},
 {name:'note',label:'原因說明',wide:true,html:'<textarea name="note" id="note" required minlength="3" maxlength="500" rows="4">'+esc(x.employee_note||'')+'</textarea>'}
 ],'送出說明');
 if(app.mode==='real'){
  const form=$('overlay').querySelector('form[data-form="attendance_explain"]');
  if(form)wfAnomalyExplanationForms.set(form,{scope:wfAttendanceCaseKey(),result,row:x});
 }
}
function wfOwnMissingAnomaly(id){
 if(app.tab!=='anomalies'||app.mode!=='real'||!app.token||!app.user?.id||role()!=='employee'||
   !/^[a-f0-9-]{36}$/i.test(id||''))return null;
 const row=wfAttendanceCaseItems().find(x=>x.id===id&&x.tenant_id===app.tenantId&&x.status==='open'&&
  Object.hasOwn(wfMissingPunchTypes,x.kind)&&!/[^a-f0-9-]/i.test(x.shift_id||'')&&x.shift_id?.length===36);
 if(!row||!app.data.members?.some(m=>m.id===row.member_id&&m.tenant_id===app.tenantId&&m.user_id===app.user.id&&
   m.role==='employee'&&m.status==='active'))return null;
 const shift=(app.data.shifts||[]).find(s=>s.id===row.shift_id);
 return shift&&shift.status!=='published'?null:row;
}
async function wfOpenOwnMissingCorrection(id){
 if(wfIsEmployeeTrial()){
  const x=wfOwnOpenAnomaly(id);
  if(!x||!Object.hasOwn(wfMissingPunchTypes,x.kind))throw Error('只能從本人的待確認缺卡開啟補卡');
  if(wfTrialMissingCorrectionState(app.data,wfTrialEmployee(),x))throw Error('這個缺卡案件已有補卡紀錄，請先查看進度。');
  showRequest('correction',{member:x.member_id,type:wfMissingPunchTypes[x.kind],day:taiDay(x.expected_at),trialAnomalyId:x.id,
   trialOrigin:wfTrialAnomalyOrigin(app.data,x)});return;
 }
 const cached=wfOwnMissingAnomaly(id);
 if(!cached)throw Error('只能從本人的待確認缺卡開啟補卡');
 const data=app.data,scope=wfWorkspaceScope(),tenant=app.tenantId,user=app.user.id,attempt={id};
 wfMissingCorrectionPending=attempt;
 const check=()=>{
  if(wfMissingCorrectionPending!==attempt||data!==app.data||scope!==wfWorkspaceScope()||wfOwnMissingAnomaly(id)!==cached)
   throw Error('異常或登入範圍已變更，請重新查閱');
 };
 const verify=()=>wfVerifyScopedScheduleRole(tenant,user,'employee',check,'本人補卡');
 const own=await verify();
 if(own.id!==cached.member_id)throw Error('只能從本人的待確認缺卡開啟補卡');
 const read=async(table,filters)=>{
  check();const q=new URLSearchParams({...filters,tenant_id:'eq.'+tenant,member_id:'eq.'+own.id,limit:'2'});
  const rows=await query(table,q.toString());check();
  const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  if(!row||row.tenant_id!==tenant||row.member_id!==own.id)throw Error('無法確認本人的這筆異常或班次');
  return row;
 };
 const verifyEvent=async()=>{
  const r=await read('wm_attendance_anomalies',{select:'id,tenant_id,member_id,shift_id,kind,status,expected_at',
   id:'eq.'+id,status:'eq.open',kind:'eq.'+cached.kind});
  if(r.id!==id||r.shift_id!==cached.shift_id||r.kind!==cached.kind||r.status!=='open'||!Number.isFinite(Date.parse(r.expected_at))||
    Date.parse(r.expected_at)!==Date.parse(cached.expected_at))throw Error('缺卡已變更，請先更新清單');
  return r;
 };
 const event=await verifyEvent();
 const [shift,again,confirmed]=await Promise.all([
  read('wm_shifts',{select:'id,tenant_id,member_id,status',id:'eq.'+event.shift_id,status:'eq.published'}),
  verifyEvent(),verify()
 ]);
 if(shift.id!==event.shift_id||shift.status!=='published'||confirmed.id!==own.id||
   Date.parse(again.expected_at)!==Date.parse(event.expected_at))throw Error('無法確認這筆班次仍可補卡');
 check();
 if($('overlay')?.hidden===false)throw Error('請先關閉目前的表單');
 showRequest('correction',{member:own.id,type:wfMissingPunchTypes[event.kind],day:taiDay(event.expected_at)});
}
function wfAttendanceRulesPanel(){
 const rule=app.data?.attendanceRules||{};
 return panel('企業異常判定設定',
  table(['異常項目','目前規則'],[tr(['遲到／早退','容許 '+esc(rule.grace_minutes??5)+' 分鐘']),tr(['缺少上下班打卡','依已發布班表與原始打卡判斷']),tr(['案件處理期限',esc(rule.anomaly_sla_hours??48)+' 小時']),tr(['通知靜音時段',esc(String(rule.quiet_from||'22:00').slice(0,5))+'–'+esc(String(rule.quiet_until||'08:00').slice(0,5))])])+
  '<div class="notice">異常只比對原始打卡與已發布班表，不會修改打卡、判定法定加班或自動扣薪。已核准且涵蓋整班的請假不列缺卡。</div>',
  (app.mode==='demo'||(app.mode==='real'&&['owner','hr'].includes(role())))?'<button class="btn small" data-extra="anomalyRule">設定出勤規則</button>':'');
}
function renderAttendanceCases(){
 if(wfAdminMode&&!app.anomalyManagement){
  heading();
  $('appContent').innerHTML=wfAttendanceRulesPanel()+'<div class="flex" style="margin-top:12px"><button class="btn" data-extra="anomalyManageView">查看異常案件</button></div>';
  return;
 }
 heading(wfAdminMode?'<button class="btn" data-extra="anomalyRulesView">異常規則設定</button>':'');
 const trialPeriod=wfTrialAttendanceCasePeriod();
 const items=wfAttendanceCaseItems(trialPeriod),
  search=app.mode==='real'?wfAttendanceResult():null;
 const me=wfIsEmployeeTrial()?items.filter(x=>x.member_id===getSelected()):app.mode==='real'&&!manager()?
    items.filter(x=>person(x.member_id)?.user_id===app.user?.id):items;
 const opened=me.filter(x=>x.status==='open');
 const trialMember=wfIsEmployeeTrial()?wfTrialEmployee():null;
 const cards=me.map(x=>{
  const correction=trialMember?wfTrialMissingCorrectionState(app.data,trialMember,x):'';
  const buttons=(wfOwnOpenAnomaly(x.id)?'<button type="button" class="btn small" data-extra="anomalyExplain" data-id="'+esc(x.id)+'">'+(x.employee_note?'修改說明':'提交說明')+'</button> ':'')+
   ((wfOwnMissingAnomaly(x.id)||(trialMember&&!correction&&wfOwnOpenAnomaly(x.id)&&Object.hasOwn(wfMissingPunchTypes,x.kind)))?'<button type="button" class="btn small" data-extra="anomalyOwnCorrection" data-id="'+esc(x.id)+'">提出本人補卡</button> ':'')+
   (x.status==='open'&&manager()&&!wfIsEmployeeTrial()?'<button type="button" class="btn small" data-extra="anomalyResolve" data-id="'+esc(x.id)+'">結案</button>':'');
  const state=x.status==='open'?'<span class="chip pending">'+(x.employee_note?'待主管處理':'待確認')+'</span>':'<span class="chip approved">已結案</span>';
  const field=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
  return '<article class="wf-anomaly-card" data-anomaly-id="'+esc(x.id)+'"><div class="wf-anomaly-top"><div><strong>'+esc(anomalyTitles[x.kind]||'其他出勤異常')+'</strong><small>'+ (manager()?personLabel(x.member_id)+' · ':'')+esc(app.mode==='real'?branch(x.shift?.branch_id)?.name||'—':
    wfTrialAnomalyBranchLabel(app.data,wfTrialAnomalyOrigin(app.data,x)))+'</small></div>'+state+'</div>'+
   '<dl class="wf-anomaly-facts">'+field('應打卡',esc(taiStamp(x.expected_at)))+field('實際打卡',x.observed_at?esc(taiStamp(x.observed_at)):'未打卡')+(x.deviation_minutes?field('偏差',esc(x.deviation_minutes)+' 分鐘'):'')+
   (x.trial_scan_event_id?field('試用處理期限',esc(taiStamp(x.due_at)))+field('本次規則','容許 '+esc(x.trial_scan_grace_minutes)+' 分鐘，從掃描起 '+esc(x.trial_scan_sla_hours)+' 小時'):'')+'</dl>'+
   (correction?'<div class="wf-anomaly-note"><b>'+(
    correction==='approved'?'補卡已核准':'補卡待審核')+
    '</b><p>不必重送。可到「請假與差勤」核對；補卡申請不會自動結案。</p></div>':'')+
   (x.employee_note?'<div class="wf-anomaly-note"><b>員工說明</b><p>'+esc(x.employee_note)+'</p></div>':'')+
   (x.resolution_note?'<div class="wf-anomaly-note"><b>結案結果</b><p>'+esc(x.resolution_note)+'</p></div>':'')+
   (buttons?'<div class="wf-anomaly-actions">'+buttons+'</div>':'')+'</article>';
 }).join('');
 const controls=(!wfIsEmployeeTrial()&&(manager()||app.mode==='real'))?'<div class="toolbar"><div class="field"><label for="anomalyFrom">班次起日（台灣）</label>'+
  '<input type="date" id="anomalyFrom" class="filter" value="'+esc(app.anomalyFrom)+'"></div>'+
  '<div class="field"><label for="anomalyThrough">班次迄日（台灣）</label><input type="date" id="anomalyThrough" class="filter" value="'+esc(app.anomalyThrough)+'"></div>'+
  (app.mode==='real'?'<button class="btn" data-extra="lookupAttendance">查詢異常</button>':'')+
  (manager()&&app.mode==='real'?'<button class="btn" data-extra="scanAttendance">掃描已完成班次</button>':'')+
  (wfCanTrialPunctualityScan()?'<button type="button" class="btn" data-extra="trialAttendanceScan" '+
   (trialPeriod?.invalid?'disabled':'')+'>掃描試用遲到／早退</button>':'')+'</div>':'';
 const ready=!trialPeriod?.invalid&&(app.mode!=='real'||Array.isArray(search?.rows));
 const detail=trialPeriod?.invalid?'<p role="status" class="notice">請選擇正確的起訖，單次最多 31 天。</p>':ready?(cards?'<div class="wf-anomaly-list" data-anomaly-ready="true">'+cards+'</div>':'<p class="muted" data-anomaly-ready="true">所選期間沒有出勤異常。</p>'):
  '<p role="status" class="notice">'+esc(search?.error?wfUserError(search.error):(!search?'請選日期後查詢異常':'正在查詢出勤異常…'))+'</p>';

 $('appContent').innerHTML=(ready?'<div class="cards wf-anomaly-summary">'+stat('待處理異常',opened.length)+
  stat('已結案',me.filter(x=>x.status==='resolved').length)+
  stat('逾期未處理',opened.filter(x=>new Date(x.due_at)<new Date()).length)+'</div>':'')+
  panel('出勤異常清單',controls+(wfCanTrialPunctualityScan()?
   '<p class="muted">只比對本機同一員工已完成的公開班次與唯一一對原始上下班卡；最多核對班前／後 2 小時內的卡。以班次的台灣起始日篩選，偏差分鐘向上取整。門市取自已發布班次，不等於 GPS 打卡地點。期限由本次掃描起算；不猜缺卡、不改舊紀錄、不發通知。</p>'+
   (wfTrialPunctualityReceipt?.key===wfAttendanceCaseKey()?'<p id="wfTrialScanStatus" class="notice" role="status">最近一次掃描：新建 '+
    esc(wfTrialPunctualityReceipt.created)+' 件；已核對 '+esc(wfTrialPunctualityReceipt.reviewed)+' 班，略過資料不足或不適用的 '+
    esc(wfTrialPunctualityReceipt.skipped)+' 班。原始打卡不變。</p>':''):'')+detail);
}
const prevRenderForAnomalies=render;
render=function(){
 prevRenderForAnomalies();
 if(app.data&&app.tab==='anomalies'){
  renderAttendanceCases();
  if((!wfAdminMode||app.anomalyManagement)&&app.mode==='real'&&!wfAttendanceResult()){
   const key=wfAttendanceCaseKey(),data=app.data;
   queueMicrotask(()=>{if(!wfAttendanceResult()&&data===app.data&&key===wfAttendanceCaseKey())void wfLoadAttendanceCases();});
  }
 }
};
function wfTrialAttendanceSnapshot(row){
 return {id:row.id,tenant:row.tenant_id,member:row.member_id,shift:row.shift_id,
  kind:row.kind,expected:row.expected_at,observed:row.observed_at??null,
  note:row.employee_note??'',notedAt:row.employee_noted_at??null};
}
function wfTrialAttendanceResolutionVersion(tenant,row,reviewed){
 const current=wfTrialAttendanceSnapshot(row);
 if(!tenant||current.tenant!==tenant||!current.id||!current.member||!current.shift||row.status!=='open'||
    !reviewed||['id','tenant','member','shift','kind','expected','observed'].some(key=>reviewed[key]!==current[key]))
  throw Error('異常案件已變更或結案，請回到清單重新確認。');
 return reviewed.note===current.note&&reviewed.notedAt===current.notedAt?'same':'changed';
}
async function wfSubmitTrialAttendanceResolution(data,form){
 const review=wfAttendanceCaseForm;
 const current=()=>app.mode==='demo'&&app.tab==='anomalies'&&manager()&&!wfIsEmployeeTrial()&&
  form?.isConnected&&form===$('overlay').querySelector('form')&&review===wfAttendanceCaseForm&&
  review?.form===form&&review.trialScope===wfAttendanceCaseKey()&&review.id===data.id;
 if(!current())throw Error('案件或查詢範圍已變更，請重新開啟結案表單');
 app.busy=true;
 let result;
 try{result=await demo('attendance_resolve',{id:data.id,note:data.note,reviewed:review.snapshot});}
 finally{app.busy=false;}
 if(current()){
  if(result?.reviewChanged)wfRenderAnomalyResolution(result.reviewChanged,true);
  else{closeModal();wfAttendanceCaseForm=null;banner('試用案件已結案');}
 }
 app.reloadQueued=false;
 await reload(true);
}
function wfRenderAnomalyResolution(item,refreshNote=false){
 const trial=app.mode==='demo';
 const {id}=item,title=anomalyTitles[item.kind]||'其他出勤異常';
 const fields=[{name:'id',label:'出勤異常',html:'<input id="id" name="id" type="hidden" value="'+esc(id)+'"><span>'+personLabel(item.member_id)+' · '+esc(title)+(trial?' · '+esc(taiStamp(item.expected_at)):'')+'</span>'}];
 if(trial)fields.push({name:'wfTrialAttendanceExplanation',label:'員工最新說明',wide:true,
  html:'<output class="wf-anomaly-note" id="wfTrialAttendanceExplanation" style="display:block;white-space:pre-wrap">'+esc(item.employee_note||'尚未收到員工說明')+'</output>'});
 fields.push({name:'note',label:'結案理由／補卡處理結果',wide:true,
  html:'<textarea id="note" name="note" minlength="3" maxlength="500" required></textarea>'});
 showExtraForm('結案：'+title,'attendance_resolve',fields,'確認結案');
 const form=$('overlay').querySelector('form[data-form="attendance_resolve"]');
 wfAttendanceCaseForm={result:wfAttendanceResult(),id};
 if(trial){
  Object.assign(wfAttendanceCaseForm,{form,trialScope:wfAttendanceCaseKey(),snapshot:wfTrialAttendanceSnapshot(item)});
  if(refreshNote){
   form.insertAdjacentHTML('afterbegin','<p class="notice" tabindex="-1" role="alert">員工說明已更新，請閱讀最新版本，再重新填寫結案理由。</p>');
   form.querySelector('[role="alert"]').focus();
  }
 }
}
function showAnomalyResolve(id){
 const item=wfAttendanceCaseItems().find(x=>x.id===id&&x.status==='open');
 if(app.tab!=='anomalies'||!manager()||wfIsEmployeeTrial()||!item)throw Error('找不到仍可結案的異常案件');
 wfRenderAnomalyResolution(item);
}
function showAnomalyRule(){
 if(app.mode!=='demo'&&(app.mode!=='real'||!['owner','hr'].includes(role())))throw Error('僅企業負責人或人資可以設定');
 const a=app.data.attendanceRules||{};
 showExtraForm('出勤異常偵測規則','attendance_rule',[
  {name:'grace_minutes',label:'遲到／早退容許分鐘',html:input('grace_minutes','number',a.grace_minutes??5,'min="0" max="120"')},
  {name:'anomaly_sla_hours',label:'案件處理期限（小時）',html:input('anomaly_sla_hours','number',a.anomaly_sla_hours??48,'min="1" max="720"')},
  {name:'quiet_from',label:'通知靜音開始',html:input('quiet_from','time',String(a.quiet_from||'22:00').slice(0,5))},
  {name:'quiet_until',label:'通知靜音結束',html:input('quiet_until','time',String(a.quiet_until||'08:00').slice(0,5))}
 ],'儲存出勤規則');
}
$('appContent').addEventListener('change',e=>{
 if(!['anomalyFrom','anomalyThrough'].includes(e.target.id))return;
 app[e.target.id]=e.target.value;
 wfAttendanceCaseSearch=null;wfAttendanceCaseForm=null;wfMissingCorrectionPending=null;
 renderAttendanceCases();
});
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b)return;
 try{
  if(b.dataset.extra==='scanAttendance'){
   if(!manager())throw Error('只有主管可掃描出勤異常');
   await wfLoadAttendanceCases(true);
  }
  else if(b.dataset.extra==='trialAttendanceScan'){
   if(!wfCanTrialPunctualityScan()||app.busy)return;
   const key=wfAttendanceCaseKey(),result=await action('trial_attendance_scan',{from:app.anomalyFrom,through:app.anomalyThrough});
   if(wfCanTrialPunctualityScan()&&key===wfAttendanceCaseKey()){
    wfTrialPunctualityReceipt={key,...result};renderAttendanceCases();
   }
  }
  else if(b.dataset.extra==='lookupAttendance')await wfLoadAttendanceCases();
  else if(b.dataset.extra==='anomalyManageView'&&manager()){app.anomalyManagement=true;wfAttendanceCaseSearch=null;render();}
   else if(b.dataset.extra==='anomalyRulesView'&&wfAdminMode){app.anomalyManagement=false;wfAttendanceCaseSearch=null;render();}
   else if(b.dataset.extra==='anomalyExplain')showAnomalyExplanation(b.dataset.id);
   else if(b.dataset.extra==='anomalyOwnCorrection')await wfOpenOwnMissingCorrection(b.dataset.id);
  else if(b.dataset.extra==='anomalyResolve')showAnomalyResolve(b.dataset.id);
  else if(b.dataset.extra==='anomalyRule')showAnomalyRule();
 }catch(error){banner(error.message,true);}
});



/* HR-LVE-07: verified-identity private evidence files for formally authenticated companies only. */
const beforeRequestDocs=requests;
requests=function(){
 beforeRequestDocs();
 const d=app.data||{},canUpload=app.mode==='real'&&!!app.token;
 let rows=(d.requests||[]).filter(x=>['leave','correction','overtime'].includes(x.kind)).slice(0,50).map(r=>{
  const docs=(d.requestDocs||[]).filter(x=>x.request_id===r.id);
  const isOwn=person(r.member_id)?.user_id===app.user?.id;
  const pending=r.status==='pending';
  const current=(d.leavePolicies||[]).find(p=>p.id===r.leave_policy_id);
  const proofRequired=r.kind==='leave'&&current?.requires_document;
  return tr([
   personLabel(r.member_id),esc(kind(r.kind))+(r.kind==='leave'?' · '+esc(wfLeaveRecordLabel(r)):''),
   status(r.status)+(proofRequired?'<span class="chip pending">須證明</span>':''),
   esc(docs.length)+' 件',
   '<div class="flex">'+
    (canUpload&&pending&&(isOwn||manager())?'<button type="button" class="btn small" data-extra="evidenceUpload" data-id="'+esc(r.id)+'">新增附件</button>':'')+
    docs.map(x=>'<button type="button" class="btn small" data-extra="evidenceDownload" data-id="'+esc(x.id)+'">'+esc(x.filename)+'</button>').join('')+
   '</div>'
  ]);
 });
 $('appContent').insertAdjacentHTML('beforeend',
  panel('申請證明附件（私人檔案）',
   '<div class="notice">僅正式企業模式可上傳，PDF／PNG／JPEG，單一檔案最多 5 MB，每份待審申請最多 5 份。附件限本人及有權限的主管查看；附件不會對外公開。</div>'+
   table(['員工','申請項目','狀態','附件數','操作'],rows)));
};
function showEvidenceUploader(id){
 if(app.mode!=='real'||!app.token)throw Error('上傳證明請先登入正式企業');
 const item=(app.data?.requests||[]).find(x=>x.id===id);
 if(!item||item.status!=='pending')throw Error('只有待審申請可以上傳文件');
 const owner=person(item.member_id)?.user_id===app.user?.id;
 if(!owner&&!manager())throw Error('沒有權限存取此申請');
 openModal('新增請假／補卡證明附件',
  '<div class="notice">證明文件可能包含健康或個人資訊，僅限申請者及具備審核權限的人員查看。請勿上傳不必要的個資。</div>'+
  '<input type="hidden" id="evidenceRequestId" value="'+esc(id)+'">'+
  '<div class="field"><label for="evidenceFile">選擇 PDF／PNG／JPG（最大 5 MB）</label>'+
  '<input id="evidenceFile" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"></div>'+
  '<div class="modal-actions"><button type="button" class="btn primary" data-extra="evidenceUploadSubmit">上傳到企業私人空間</button></div>');
}
async function uploadEvidence(){
 const {tenantId,token,user}=app;
 if(app.mode!=='real'||!token||!tenantId||!user?.id)throw Error('需要企業登入');
 if(app.busy)throw Error('正在執行其他操作，請重新嘗試');
 const input=$('evidenceFile'),file=input?.files?.[0],requestId=$('evidenceRequestId')?.value;
 if(!file||!requestId)throw Error('請選擇證明檔案');
 const types={'application/pdf':'.pdf','image/png':'.png','image/jpeg':'.jpg'};
 const ext=types[file.type];
 if(!ext||file.size<1||file.size>5242880)throw Error('檔案必須是 PDF、PNG 或 JPG，大小不超過 5 MB');
 const r=(app.data?.requests||[]).find(x=>x.id===requestId);
 if(!r||r.status!=='pending')throw Error('這份申請已不接受新增附件');
 const existing=(app.data?.requestDocs||[]).filter(x=>x.request_id===requestId).length;
 if(existing>=5)throw Error('這份申請已達 5 份附件上限');
 const scope=wfWorkspaceScope(),authGeneration=wfAuthGeneration,actor=user.id;
 const sameSession=()=>authGeneration===wfAuthGeneration&&app.mode==='real'&&app.user?.id===actor&&!!app.token;
 const storagePath=tenantId+'/'+requestId+'/'+crypto.randomUUID()+ext;
 const metadata={tenant_id:tenantId,request_id:requestId,storage_path:storagePath,
  filename:file.name.slice(0,180),mime_type:file.type,byte_size:file.size,uploaded_by:actor};
 let refreshed=false;
 app.busy=true;
 try{
  const response=await fetch(API+'/storage/v1/object/wm-private-evidence/'+storagePath,{
   method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,
    'Content-Type':file.type,'x-upsert':'false'},body:file,cache:'no-store'});
  if(!sameSession())throw Error('登入身分已變更，請回原企業確認附件狀態');
  if(!response.ok){
   const detail=await response.json().catch(()=>null);
   throw Error(detail?.message||detail?.error||'私人附件上傳失敗 ('+response.status+')');
  }
  // The storage write already started under this actor. Finish only its original metadata.
  await call('/rest/v1/wm_request_documents','POST',metadata,app.token);
 }catch(error){
  if(!sameSession())throw Error('登入身分已變更，請回原企業確認附件狀態');
  if(scope!==wfWorkspaceScope())throw Error('企業已變更，請回原企業確認附件狀態');
  throw error;
 }finally{
  app.busy=false;
  if(app.reloadQueued||scope!==wfWorkspaceScope()){
   app.reloadQueued=false;
   refreshed=true;
   await reload(true);
  }
 }
 if(scope!==wfWorkspaceScope())return;
 if($('evidenceFile')===input)closeModal();
 if(!refreshed)await reload(true);
 if(scope===wfWorkspaceScope())banner('已儲存私人附件並綁定申請單');
}
async function downloadEvidence(id){
 if(app.mode!=='real'||!app.token)throw Error('需要企業登入');
 const record=(app.data?.requestDocs||[]).find(x=>x.id===id);
 if(!record)throw Error('找不到本企業授權的文件');
 const scope=wfWorkspaceScope();
 const assertScope=()=>{
  if(scope!==wfWorkspaceScope())throw Error('企業或登入身分已變更，已取消附件下載');
 };
 let response,blob;
 try{
  response=await fetch(API+'/storage/v1/object/authenticated/wm-private-evidence/'+record.storage_path,{
   method:'GET',headers:{apikey:KEY,Authorization:'Bearer '+app.token},cache:'no-store'});
 }finally{assertScope();}
 if(!response.ok)throw Error('沒有檔案權限或文件已不存在 ('+response.status+')');
 try{blob=await response.blob();}
 finally{assertScope();}
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=record.filename;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
}
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b)return;
 try{
  if(b.dataset.extra==='evidenceUpload')showEvidenceUploader(b.dataset.id);
  if(b.dataset.extra==='evidenceDownload')await downloadEvidence(b.dataset.id);
 }catch(error){banner(error.message,true);}
});
$('overlay').addEventListener('click',async e=>{
 const b=e.target.closest('[data-extra]');if(!b)return;
 if(b.dataset.extra==='evidenceUploadSubmit'){
  b.disabled=true;
  try{await uploadEvidence();}catch(error){banner(error.message,true);}
  finally{b.disabled=false;}
 }
});



/* HR-SCH-02: time editing, templates, day/week/month calendar and export. */
extraNames.add('shift_move');
app.scheduleView='week';
// Trial draft names the exact selected template only when its timeline matches the assignment.
function wfShiftTemplateWallRange(template,date){
 const clock=value=>typeof value==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9](?::00)?$/.test(value)?value.slice(0,5):null;
 const start=clock(template.starts_local),end=clock(template.ends_local);
 if(!start||!end)return null;
 return {start,end,overnight:end<=start,startsAt:date+'T'+start,endsAt:(end<=start?dayAdd(date,1):date)+'T'+end};
}
function wfTrialMatchingShiftTemplate(shift,template=shift.trial_template){
 const start=Date.parse(shift.starts_at),end=Date.parse(shift.ends_at);
 if(!template?.id||typeof template.name!=='string'||!template.name.trim()||
    Array.from(template.name).length>80||!(start<end))return null;
 const range=wfShiftTemplateWallRange(template,taiDay(shift.starts_at));
 return range&&Date.parse(tzIso(range.startsAt))===start&&Date.parse(tzIso(range.endsAt))===end?template:null;
}
function wfTrialShiftTemplateSnapshot(data,id,shift){
 const tenant=data.tenant?.id;
 const matches=(data.templates||[]).filter(t=>tenant&&t.tenant_id===tenant&&t.id===id);
 const [template]=matches;
 const snapshot=template&&{id:template.id,name:typeof template.name==='string'?template.name.trim():'',
  starts_local:template.starts_local,ends_local:template.ends_local,...(Number.isInteger(template.break_minutes)?{break_minutes:template.break_minutes}:{})};
 if(matches.length!==1||!wfTrialMatchingShiftTemplate(shift,snapshot))
  throw Error('班型與目前時間不符，請重新套用範本或選「自訂」。');
 return snapshot;
}
function wfTrialPlannedBreakMinutes(shift){
 const value=shift.trial_template?.break_minutes;
 return Number.isInteger(value)&&value>=0&&value<=240&&wfTrialMatchingShiftTemplate(shift)&&
  value*60000<Date.parse(shift.ends_at)-Date.parse(shift.starts_at)?value:null;
}
function wfTrialClearMismatchedShiftTemplate(shift){
 if(shift.trial_template&&!wfTrialMatchingShiftTemplate(shift))delete shift.trial_template;
}
function wfTrialShiftTemplateLabel(shift){
 const template=wfTrialMatchingShiftTemplate(shift);
 return template?'<div class="muted" data-wf-trial-shift-template>班型：'+esc(template.name)+'</div>':'';
}
function wfRenderTrialShiftBranchPreview(form){
 const hint=form?.querySelector('#wfTrialShiftBranchCheck');
 if(!hint||!wfAdminMode||app.mode!=='demo'||!app.data?.tenant?.id)return;
 const read=name=>form.elements.namedItem(name)?.value;
 const result=wfTrialShiftBranchPreview(app.data,{member_id:read('member_id'),branch_id:read('branch_id'),starts_at:read('starts_at')});
 hint.textContent=result.reason;
 hint.classList.toggle('warning',!result.eligible);
 form.querySelector('button[type="submit"]').disabled=!result.eligible;
}
function wfBindTrialShiftBranchPreview(form){
 if(!wfAdminMode||app.mode!=='demo'||!app.data?.tenant?.id)return;
 form.querySelector('.form-grid').insertAdjacentHTML('beforeend',
  '<div class="field wide"><div id="wfTrialShiftBranchCheck" class="notice" role="status"></div></div>');
 form.elements.namedItem('branch_id').setAttribute('aria-describedby','wfTrialShiftBranchCheck');
 const onEdit=e=>{if(['member_id','branch_id','starts_at'].includes(e.target.name))wfRenderTrialShiftBranchPreview(form);};
 form.addEventListener('input',onEdit);form.addEventListener('change',onEdit);
 wfRenderTrialShiftBranchPreview(form);
}
const baseShiftForm=showShift;
showShift=function(){
 baseShiftForm();
 const form=$('overlay')?.querySelector('form[data-form="shift"]');
 if(!form)return;
 const templates=app.data?.templates||[];
 if(templates.length)form.insertAdjacentHTML('afterbegin',
  '<div class="field wide"><label for="shiftTemplate">套用班型範本</label>'+
  '<select id="shiftTemplate"><option value="">自訂</option>'+
  templates.map(t=>{
   const range=wfAdminMode&&app.mode==='demo'?wfShiftTemplateWallRange(t,form.dataset.defaultStartDay):null;
   const times=range?'｜'+range.start+'–'+range.end+(range.overnight?'（翌日）':''):'';
   return '<option value="'+esc(t.id)+'">'+esc(t.name+times)+'</option>';}).join('')+'</select></div>');
 wfBindTrialShiftBranchPreview(form);
};
// Editing either time switches to custom, so the same template can be applied again.
$('overlay').addEventListener('input',e=>{
 if(!e.target.matches?.('[name="starts_at"],[name="ends_at"]'))return;
 const template=e.target.closest('form[data-form="shift"]')?.querySelector('#shiftTemplate');
 if(template?.value)template.value='';
});
$('overlay').addEventListener('change',e=>{
 if(e.target.id!=='shiftTemplate')return;
 const t=(app.data?.templates||[]).find(x=>x.id===e.target.value);
 if(!t)return;
 const form=e.target.closest('form[data-form="shift"]');
 const start=form?.elements.namedItem('starts_at'),end=form?.elements.namedItem('ends_at');
 if(!start||!end)return;
 // Prefer the day already edited in this form; an empty field falls back to its opening day.
 const date=start.value.slice(0,10)||form.dataset.defaultStartDay;
 if(wfAdminMode&&app.mode==='demo'){
  const range=wfShiftTemplateWallRange(t,date);
  if(!range){e.target.value='';banner('無法讀取班型時段；請改用自訂。',true);return;}
  start.value=range.startsAt;end.value=range.endsAt;wfRenderTrialShiftBranchPreview(form);return;
 }
 const startTime=String(t.starts_local).slice(0,5),endTime=String(t.ends_local).slice(0,5);
 start.value=date+'T'+startTime;
 end.value=(endTime<=startTime?dayAdd(date,1):date)+'T'+endTime;
});
const oldShiftActions=rowButtons;
rowButtons=function(id,mode){
 const current=oldShiftActions(id,mode);
 if(!wfCanEditSchedule())return current;
 return current+'<button class="btn small" data-extra="moveShift" data-id="'+esc(id)+'">改期</button>'+
  (wfCurrentAuditShift(id)?'<button class="btn small" data-extra="shiftAudit" data-id="'+esc(id)+'">異動明細</button>':'');
};
// Show only the already recorded, selected published shift's date changes or swaps.
function wfCanSeeShiftAudit(){
 return app.mode==='real'&&!!app.token&&!!app.user?.id&&app.tab==='schedule'&&['owner','hr'].includes(role());
}
function wfCurrentAuditShift(id){
 if(!wfCanSeeShiftAudit()||!/^[a-f0-9-]{36}$/i.test(id||''))return null;
 return calendarRows().find(s=>s.id===id&&s.tenant_id===app.tenantId&&s.status==='published')||null;
}
async function wfReadShiftAudit(id,stillOpen=()=>true){
 const shift=wfCurrentAuditShift(id);
 if(!shift)throw Error('只能查詢目前排班中已發布的班次（限負責人／人資）');
 const scope=wfWorkspaceScope(),tenant=app.tenantId,own=app.user.id,snapshot=app.data,date=app.date,view=app.scheduleView;
 const version=shift.updated_at;
 const check=()=>{
  if(!stillOpen()||scope!==wfWorkspaceScope()||snapshot!==app.data||date!==app.date||view!==app.scheduleView||
     shift!==wfCurrentAuditShift(id)||version!==shift.updated_at)
   throw Error('排班或登入範圍已變更，請重新查詢異動');
 };
 const verifyRole=async()=>{
  check();
  const filters=new URLSearchParams({select:'tenant_id,user_id,role,status',
   tenant_id:'eq.'+tenant,user_id:'eq.'+own,status:'eq.active',limit:'2'});
  const rows=await query('wm_members',filters.toString());check();
  if(!Array.isArray(rows)||rows.length!==1||rows[0].tenant_id!==tenant||rows[0].user_id!==own||
     rows[0].status!=='active'||!['owner','hr'].includes(rows[0].role))
   throw Error('無法確認負責人或人資的查閱權限');
 };
 await verifyRole();
 const moves=await wfReadTenantKeyset('wm_audit',{
  select:'id,tenant_id,target_type,target_id,action,at,old_start:details->>old_start,old_end:details->>old_end,new_start:details->>new_start,new_end:details->>new_end',
  action:'eq.shift_time_moved',target_type:'eq.shift',target_id:'eq.'+id
 },tenant,check);
 const swaps=await wfReadTenantKeyset('wm_shift_revisions',{
  select:'id,tenant_id,shift_id,old_member_id,new_member_id,changed_at',shift_id:'eq.'+id
 },tenant,check);
 await verifyRole();check();
 const validDate=t=>typeof t==='string'&&Number.isFinite(Date.parse(t));
 const span=(start,end)=>taiStamp(start)+' ～ '+taiStamp(end);
 const memberName=id=>(snapshot.members||[]).find(m=>m.tenant_id===tenant&&m.id===id)?.display_name||'目前名冊未列此員工';
 const result=[];
 for(const r of moves){
  if(r.target_id!==id||r.target_type!=='shift'||r.action!=='shift_time_moved'||
     ![r.at,r.old_start,r.old_end,r.new_start,r.new_end].every(validDate)||
     Date.parse(r.old_end)<=Date.parse(r.old_start)||Date.parse(r.new_end)<=Date.parse(r.new_start))
   throw Error('班次改期紀錄不完整，未顯示部分結果');
  result.push({event:'改期',when:r.at,old:span(r.old_start,r.old_end),next:span(r.new_start,r.new_end)});
 }
 for(const r of swaps){
  if(r.shift_id!==id||!r.old_member_id||!r.new_member_id||!validDate(r.changed_at))
   throw Error('班次換班紀錄不完整，未顯示部分結果');
  result.push({event:'換班分配變更',when:r.changed_at,old:memberName(r.old_member_id),next:memberName(r.new_member_id)});
 }
 return result.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when));
}
async function wfOpenShiftAudit(id){
 const shift=wfCurrentAuditShift(id);
 if(!shift)throw Error('沒有此已發布班次的查閱權限');
 openModal('班次異動明細','<div id="wfShiftAuditBody" role="status">正在查詢這個班次已記錄的改期與換班…</div><button type="button" class="btn" id="wfShiftAuditRetry" hidden>重新查詢異動</button>');
 const body=$('wfShiftAuditBody'),retry=$('wfShiftAuditRetry'),scope=wfWorkspaceScope();
 const live=()=>body?.isConnected&&$('wfShiftAuditBody')===body&&scope===wfWorkspaceScope();
 const date=app.date,view=app.scheduleView;
 const sameSelection=()=>date===app.date&&view===app.scheduleView&&Boolean(wfCurrentAuditShift(id));
 const selectionChanged='排班檢視已變更，請關閉後從目前班次重新開啟異動明細。';
 let busy=false;
 async function load(){
 if(!live()||busy)return;
 const showChanged=()=>{
  body.textContent=selectionChanged;
  if(document.activeElement===retry){body.tabIndex=-1;body.focus();}
  retry.hidden=true;
 };
 if(!sameSelection()){showChanged();return;}
 busy=true;retry.setAttribute('aria-disabled','true');
 body.textContent='正在查詢這個班次已記錄的改期與換班…';
 try{
  const rows=await wfReadShiftAudit(id,()=>live()&&sameSelection());
  if(!live())return;
  if(!sameSelection()){showChanged();return;}
  body.innerHTML='<p class="muted">只列出已記錄的改期與換班分配，姓名顯示目前名冊資料。不代表每次發布或取消都有版本。</p>'+
   (rows.length?table(['異動時間（台灣）','項目','原資料','新資料'],
    rows.map(r=>tr([esc(taiStamp(r.when)),esc(r.event),esc(r.old),esc(r.next)]))):
    '<p>這個班次沒有已記錄的改期或換班分配。</p>');
  if(document.activeElement===retry){body.tabIndex=-1;body.focus();}
  retry.hidden=true;
 }catch(error){if(live()){
  if(!sameSelection())showChanged();
  else{body.textContent=wfUserError(error);retry.hidden=false;}
 }}
 finally{busy=false;retry.removeAttribute('aria-disabled');}
 }
 retry.addEventListener('click',load);
 await load();
}

function calendarRows(){
 if(wfPeriodCalendarContext())return wfPeriodCalendarCurrent()?.rows||[];
 const all=(app.data?.shifts||[]).filter(x=>['draft','published'].includes(x.status));
 const date=app.date,d=new Date(date+'T12:00:00Z'),monday=dayAdd(date,-((d.getUTCDay()+6)%7));
 return all.filter(s=>{
  const day=taiDay(s.starts_at);
  return app.scheduleView==='day'?day===date:
    app.scheduleView==='month'?day.slice(0,7)===date.slice(0,7):
    day>=monday&&day<=dayAdd(monday,6);
 }).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
}

// Authenticated calendars read the selected period, never the newest-600 home snapshot.
let wfPeriodCalendarState=null;
function wfPeriodCalendarContext(){
 if(app.mode!=='real'||app.tab!=='schedule'||!app.token||!app.user?.id||!app.data)return null;
 const acting=manager()?role():'employee';
 return {acting,key:[wfWorkspaceScope(),app.date,app.scheduleView||'week',acting].join('|'),
  tenant:app.tenantId,user:app.user.id,day:app.date,view:app.scheduleView||'week',snapshot:app.data};
}
function wfPeriodCalendarCurrent(){
 const scope=wfPeriodCalendarContext();
 return scope&&wfPeriodCalendarState?.key===scope.key&&wfPeriodCalendarState.snapshot===scope.snapshot?wfPeriodCalendarState:null;
}
function wfPeriodCalendarNotice(current){
 const label=manager()?'管理範圍內的班次':'已發布班次';
 if(current?.status==='error')return '<p class="notice warning" role="status">無法核對此期間的'+label+'，請重新查詢。</p>'+
  '<button type="button" class="btn" data-action="readPeriodCalendar">重新查詢'+(manager()?'管理':'我的')+'班表</button>';
 return '<p class="muted" role="status">正在核對你所選期間的'+label+'…</p>';
}
// Use current active reporting links, not the cached employee list or a tenant-wide
// manager shift query. Only request children of an already-authorized manager/member.
async function wfCalendarTeam(tenant,self,check){
 const ids=new Set([self]),limit=5000,maxReportDepth=63;
 const ownRows=await query('wm_members','select=id,org_managed_unit_ids&tenant_id=eq.'+encodeURIComponent(tenant)+'&id=eq.'+encodeURIComponent(self));check();
 if(Array.isArray(ownRows?.[0]?.org_managed_unit_ids)){
  const rows=await wfReadTenantKeyset('wm_members',new URLSearchParams({select:'id,tenant_id,status',status:'eq.active'}),tenant,check,'管理班表',limit);
  for(const row of rows){if(row.tenant_id!==tenant||row.status!=='active')throw Error('管理範圍已變更');ids.add(row.id);}
  return Array.from(ids).sort();
 }
 let parents=[self];
 for(let depth=0;parents.length;depth++){
  const next=[];
  for(let i=0;i<parents.length;i+=50){
   const chunk=parents.slice(i,i+50);
   const rows=await wfReadTenantKeyset('wm_members',new URLSearchParams({select:'id,tenant_id,reports_to,status',
    status:'eq.active',reports_to:'in.('+chunk.join(',')+')'}),tenant,check,'管理班表',limit);
   // Probe the last known level; never present a truncated roster as complete.
   if(depth===maxReportDepth&&rows.length)throw Error('管理名冊超過班表可核對的層級，未顯示班表');
   for(const r of rows){
    if(r.tenant_id!==tenant||r.status!=='active'||!chunk.includes(r.reports_to)||ids.has(r.id)||ids.size===limit)
     throw Error('管理名冊不完整或有循環，未顯示班表');
    ids.add(r.id);next.push(r.id);
   }
  }
  parents=next;
 }
 return Array.from(ids).sort();
}
async function wfReadPeriodCalendarRows(scope,check){
 const {tenant,user,day,view,acting}=scope,staff=acting==='employee';
 const label=staff?'本人班表':'管理班表';
 const verify=()=>wfVerifyScopedScheduleRole(tenant,user,acting,check,label);
 const self=await verify();check();
 const team=acting==='manager'?await wfCalendarTeam(tenant,self.id,check):null;
 const {from,to}=wfSchedulePeriod(day,view);
 const rows=[];
 const batches=team?Array.from({length:Math.ceil(team.length/50)},(_,i)=>team.slice(i*50,(i+1)*50)):[null];
 for(const batch of batches){
  const q=new URLSearchParams({tenant_id:'eq.'+tenant,status:staff?'eq.published':'in.(draft,published)',
   select:'id,tenant_id,member_id,branch_id,starts_at,ends_at,status'+(staff?'':',updated_at')});
  if(staff)q.set('member_id','eq.'+self.id);
  else if(batch)q.set('member_id','in.('+batch.join(',')+')');
  q.append('starts_at','gte.'+from);q.append('starts_at','lt.'+to);
  const countParams=new URLSearchParams(q);countParams.set('select','id');countParams.set('limit','1');
  const count=async()=>{
   check();const n=await call('/rest/v1/wm_shifts?'+countParams,'HEAD',null,app.token);check();
   if(!Number.isSafeInteger(n)||n<0||n+rows.length>5000)throw Error('無法確認所選期間班表筆數');
   return n;
  };
  const before=await count();
  const part=before?await wfReadTenantKeyset('wm_shifts',q,tenant,check,label):[];
  const after=await count();
  const valid=r=>r.tenant_id===tenant&&(staff?r.member_id===self.id&&r.status==='published':
   ['draft','published'].includes(r.status)&&(!batch||batch.includes(r.member_id))&&
   typeof r.updated_at==='string'&&/^[0-9TZtz:.+\-]+$/.test(r.updated_at)&&Number.isFinite(Date.parse(r.updated_at)))&&
   /^[0-9a-f-]{36}$/i.test(r.id||'')&&/^[0-9a-f-]{36}$/i.test(r.member_id||'')&&typeof r.branch_id==='string'&&
   Number.isFinite(Date.parse(r.starts_at))&&Number.isFinite(Date.parse(r.ends_at))&&
   Date.parse(r.starts_at)>=Date.parse(from)&&Date.parse(r.starts_at)<Date.parse(to)&&Date.parse(r.ends_at)>Date.parse(r.starts_at);
  if(before!==after||part.length!==before||!part.every(valid))throw Error('所選期間的班表不完整或已變更');
  rows.push(...part);
 }
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('所選期間的班次出現重複');
 if(team&&team.join()!==(await wfCalendarTeam(tenant,self.id,check)).join())throw Error('管理範圍已變更，請重新查詢班表');
 const confirmed=await verify();check();
 if(confirmed.id!==self.id)throw Error('員工身分已變更，請重新查詢班表');
 return rows.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id));
}
async function wfLoadPeriodCalendar(retry=false,trigger=null){
 const scope=wfPeriodCalendarContext(),current=wfPeriodCalendarCurrent();
 if(!scope||current?.status==='loading'||(current&&!retry))return;
 const work={...scope,status:'loading',rows:null};wfPeriodCalendarState=work;
 if(retry){
  const restoreFocus=Boolean(trigger)&&document.activeElement===trigger;
  render();
  // Loading replaces the retry control. Use the stable date picker rather than dropping focus to the page.
  if(restoreFocus&&document.activeElement===document.body)$('weekPicker')?.focus({preventScroll:true});
 }
 const check=()=>{if(wfPeriodCalendarCurrent()!==work)throw Error('日期、檢視或登入範圍已變更');};
 try{
  const rows=await wfReadPeriodCalendarRows(scope,check);check();work.rows=rows;work.status='ready';
 }catch{
  if(wfPeriodCalendarCurrent()!==work)return;
  work.status='error';
 }
 if(wfPeriodCalendarCurrent()===work)render();
}
function wfStepScheduleDate(date,view,direction){
 if(view!=='month')return dayAdd(date,direction*(view==='day'?1:7));
 const target=new Date(date.slice(0,7)+'-01T12:00:00Z');
 target.setUTCMonth(target.getUTCMonth()+direction);
 const last=new Date(target);
 last.setUTCMonth(last.getUTCMonth()+1,0);
 target.setUTCDate(Math.min(Number(date.slice(8,10)),last.getUTCDate()));
 return target.toISOString().slice(0,10);
}
async function wfChangeVisibleShiftStatus(id,next,previous){
 const prior=next==='published'?'draft':next==='cancelled'?(previous==='draft'?'draft':'published'):null;
 const selected=()=>prior&&app.tab==='schedule'&&wfCanEditSchedule()&&
  calendarRows().find(s=>s.id===id&&s.status===prior&&(app.mode==='demo'||s.tenant_id===app.tenantId));
 const row=selected(),scope=wfWorkspaceScope(),snapshot=app.data,view=app.scheduleView,date=app.date;
 if(!row)throw Error('找不到目前檢視中可操作的班次');
 const version=row.updated_at,trialReview=next==='published'&&app.mode==='demo'&&wfAdminMode?wfTrialPublishPlan(snapshot,[row]):null;
 const prompt=trialReview?.cautions.length?'排班規則提醒（試用）\n'+trialReview.cautions.map(wfTrialPublishText).join('\n')+'\n仍要發布這筆班次嗎？':
  next==='cancelled'&&prior==='draft'?'確認取消這筆未發布的排班草稿？原記錄會保留。':'確認更新班別狀態？';
 if(!confirm(prompt))return;
 if(scope!==wfWorkspaceScope()||snapshot!==app.data||view!==app.scheduleView||date!==app.date||selected()!==row||row.updated_at!==version)
  throw Error('班表或登入已變更，請重新檢視這筆班次');
 await action('shift_status',{id,status:next,expected_status:prior,expected_updated_at:version,...(trialReview?{trialReviewStamp:trialReview.stamp}:{})});
}
async function wfPatchSingleShiftStatus(data,tenant){
 const prior=data.status==='published'?'draft':data.status==='cancelled'&&['draft','published'].includes(data.expected_status)?data.expected_status:null;
 if(!prior||data.expected_status!==prior||!/^[a-f0-9-]{36}$/i.test(data.id||'')||
   !/^[0-9TZtz:.+\-]+$/.test(data.expected_updated_at||'')||!Number.isFinite(Date.parse(data.expected_updated_at)))
  throw Error('無法確認目前班次版本，請重新整理班表');
 const where=new URLSearchParams({id:'eq.'+data.id,tenant_id:'eq.'+tenant,status:'eq.'+prior,
  updated_at:'eq.'+data.expected_updated_at,select:'id,tenant_id,status'});
 const rows=await call('/rest/v1/wm_shifts?'+where.toString(),'PATCH',
  {status:data.status,updated_at:new Date().toISOString()},app.token,false);
 if(!Array.isArray(rows)||rows.length!==1||rows[0].id!==data.id||rows[0].tenant_id!==tenant||rows[0].status!==data.status)
  throw Error('班次已變更或未更新，請重新整理後確認');
 return rows;
}
// A confirmed write is separate from its subsequent read-only refresh.
async function wfRunSingleShiftStatus(data,tenant){
 const view=wfBatchViewKey();
 let result,writeError;
 try{result=await wfPatchSingleShiftStatus(data,tenant);}
 catch(e){writeError=e;}
 finally{app.busy=false;}
 if(view!==wfBatchViewKey()){
  if(app.reloadQueued){try{await reload(true);}catch{}}
  return;
 }
 if(writeError){
  const text=writeError.httpStatus>=400&&writeError.httpStatus<500&&writeError.httpStatus!==408
   ?writeError.message
   :'無法確認班次是否更新，請重新載入班表核對，不要直接重送。';
  banner(text,true);
  return;
 }
 let refreshFailed=false;
 try{await reload(true);refreshFailed=!!$('appContent')?.querySelector('#retryLoad');}
 catch{refreshFailed=true;}
 if(view!==wfBatchViewKey())return;
 const notice=data.status==='published'?'班次已發布':'班次已取消';
 banner(notice+(refreshFailed?'；畫面未能更新，請重新載入，不要直接重送。':''),refreshFailed);
 return result;
}
// Explicit review before publishing selected drafts through the existing shift UPDATE policy.
const WF_BATCH_DRAFT_LIMIT=20;
let wfBatchDraftBusy=false;
function wfBatchViewKey(){
 return [wfWorkspaceScope(),app.tab,app.scheduleView,app.date].join('|');
}
function wfCanBatchPublish(){
 return app.tab==='schedule'&&wfCanEditSchedule()&&
  (app.mode==='real'?!!app.token:app.mode==='demo'&&wfAdminMode);
}
function wfBatchPublishButton(){
 return wfCanBatchPublish()?'<button type="button" class="btn" data-extra="batchPublishDrafts" '+
  (wfBatchDrafts().length?'':'disabled')+'>批次發布草稿</button>':'';
}
function wfBatchDrafts(){
 if(!wfCanBatchPublish())return [];
 return calendarRows().filter(s=>s.tenant_id===app.tenantId&&s.status==='draft'&&
  /^[a-f0-9-]{36}$/i.test(s.id)&&/^[0-9TZtz:.+\-]+$/.test(s.updated_at||'')&&Number.isFinite(Date.parse(s.updated_at)));
}
// Validate the whole selected set against one current browser-local trial snapshot.
function wfApplyTrialBatchDrafts(data,reviewed,now){
 const tenant=data.tenant?.id,ids=new Set(reviewed.map(row=>row.id));
 if(tenant!==DEMO_ID||!ids.size||ids.size!==reviewed.length||ids.size>WF_BATCH_DRAFT_LIMIT)
  throw Error('無法確認這次勾選的試用草稿');
 const pending=reviewed.map(row=>{
  const matches=(data.shifts||[]).filter(s=>s.id===row.id&&s.tenant_id===tenant);
  if(matches.length!==1)throw Error('選取的草稿已更新，請重新檢視後發布');
  const shift=matches[0];
  if(['member_id','branch_id','starts_at','ends_at'].some(key=>row[key]!==shift[key]))
   throw Error('選取的草稿已更新，請重新檢視後發布');
  const change={status:'published',expected_status:'draft',expected_updated_at:row.updated_at};
  wfTrialAdminShiftTransition(data,shift,change);
  wfValidateTrialShift(data.shifts,{...shift,status:change.status});
  return shift;
 });
 // Nothing changes before every selected draft passes the ordinary single-draft guards.
 for(const shift of pending){
  shift.status='published';shift.updated_at=now;
  if(shift.trial_template)wfTrialClearMismatchedShiftTemplate(shift);
 }
 wfTrialRecordRosterNotices(data,pending,'draft',now);
 return {published:ids,unconfirmed:[]};
}
async function wfPublishSelectedDrafts(reviewed,expectedView,trialReviewStamp){
 if(wfBatchDraftBusy||app.busy)throw Error('已有排班操作進行中');
 if(!wfCanBatchPublish()||wfBatchViewKey()!==expectedView)throw Error('排班範圍已變更，請重新檢視草稿');
 const byId=new Map(wfBatchDrafts().map(s=>[s.id,s.updated_at]));
 const selected=new Set(reviewed.map(s=>s.id));
 if(!selected.size||selected.size!==reviewed.length||selected.size>WF_BATCH_DRAFT_LIMIT)
  throw Error('請選擇 1 至 '+WF_BATCH_DRAFT_LIMIT+' 筆班表草稿');
 if(reviewed.some(s=>!byId.has(s.id)||byId.get(s.id)!==s.updated_at))
  throw Error('選取的草稿已更新，請重新檢視後發布');
 const tenant=app.tenantId, token=app.token;
 wfBatchDraftBusy=true;
 try{
  if(app.mode==='demo'){
   const trial=wfTrialRead(),selectedShifts=(trial.shifts||[]).filter(s=>selected.has(s.id));
   if((trialReviewStamp??'[]')!==wfTrialPublishPlan(trial,selectedShifts).stamp)
    throw Error('排班規則提醒已變更。未發布，請重新開啟批次草稿再確認');
   const result=wfApplyTrialBatchDrafts(trial,reviewed,new Date().toISOString());
   wfTrialPersist(trial);
   return result;
  }
  const where=new URLSearchParams({
   tenant_id:'eq.'+tenant,status:'eq.draft',select:'id,tenant_id,status',
   or:'('+reviewed.map(s=>'and(id.eq.'+s.id+',updated_at.eq.'+s.updated_at+')').join(',')+')'
  });
  const response=await call('/rest/v1/wm_shifts?'+where.toString(),'PATCH',
   {status:'published',updated_at:new Date().toISOString()},token,false);
  if(wfBatchViewKey()!==expectedView)return null;
  const published=new Set();
  if(!Array.isArray(response))throw Error('無法確認發布結果，請重新整理班表');
  for(const row of response){
   if(row.tenant_id!==tenant||row.status!=='published'||!selected.has(row.id)||published.has(row.id))
    throw Error('無法確認發布結果，請重新整理班表');
   published.add(row.id);
  }
  return {published,unconfirmed:reviewed.filter(s=>!published.has(s.id))};
 }finally{wfBatchDraftBusy=false;}
}
function wfOpenBatchPublishDrafts(){
 if(wfBatchDraftBusy||app.busy)throw Error('已有排班操作進行中');
 const candidates=wfBatchDrafts().map(s=>({...s})),view=wfBatchViewKey(),scope=wfWorkspaceScope(),snapshot=app.mode==='demo'?app.data:null;
 if(!candidates.length)throw Error('目前排班檢視沒有可發布的草稿');
 const slots=candidates.map(s=>'<label class="bar-row"><span><input type="checkbox" name="wfBatchDraft" value="'+esc(s.id)+'"> '+
  personLabel(s.member_id)+' · '+esc(branch(s.branch_id)?.name||'—')+'</span><span>'+
  esc(taiStamp(s.starts_at))+' ～ '+esc(taiStamp(s.ends_at))+'</span></label>').join('');
 openModal('審閱並批次發布草稿',
  '<p>只發布目前檢視中勾選的班次，每次最多 '+WF_BATCH_DRAFT_LIMIT+' 筆。未勾選的班次維持草稿；發布後員工才看得到。'+
  (app.mode==='demo'?'本次操作僅影響此瀏覽器的試用班表。':'未確認的班次不會算成發布成功。')+'</p>'+
  '<div id="wfBatchDraftList"'+(app.mode==='demo'?' class="wf-trial-batch-list"':'')+'>'+slots+'</div>'+
  (snapshot?'<div id="wfBatchTrialPublishWarnings" class="notice warning" role="status" hidden></div>':'')+
  '<div class="modal-actions"><span id="wfBatchDraftCount" aria-live="polite">已選 0 筆</span>'+
  '<button class="btn primary" type="button" id="wfBatchDraftSubmit" disabled>確認發布選取班次</button></div>');
 const list=$('wfBatchDraftList'),submit=$('wfBatchDraftSubmit'),count=$('wfBatchDraftCount');
 const checkboxes=[...list.querySelectorAll('input[name="wfBatchDraft"]')];
 const selections=()=>new Set(checkboxes.filter(el=>el.checked).map(el=>el.value));
 let trialReview=null;
 const setControls=(busy=false)=>{
  const chosen=selections(),size=chosen.size,alert=$('wfBatchTrialPublishWarnings');
  if(alert){
   trialReview=wfTrialPublishPlan(snapshot,candidates.filter(s=>chosen.has(s.id)));
   alert.hidden=!trialReview.cautions.length;
   alert.innerHTML=trialReview.cautions.length?'<strong>已選班次的排班規則提醒（試用）</strong>'+wfTrialPublishMarkup(trialReview.cautions):'';
  }
  count.textContent='已選 '+size+' 筆';
  submit.disabled=busy||!size;
  checkboxes.forEach(el=>{el.disabled=busy||(!el.checked&&size>=WF_BATCH_DRAFT_LIMIT);});
 };
 list.addEventListener('change',()=>setControls());
 submit.onclick=async()=>{
  if(submit.disabled||wfBatchDraftBusy)return;
  const ids=selections();
  const reviewed=candidates.filter(s=>ids.has(s.id)).map(s=>({id:s.id,updated_at:s.updated_at,
   name:person(s.member_id)?.display_name||'未知員工',member_id:s.member_id,branch_id:s.branch_id,
   starts_at:s.starts_at,ends_at:s.ends_at}));
  setControls(true);
  try{
   let result,writeError;
   try{
    result=await wfPublishSelectedDrafts(reviewed,view,trialReview?.stamp);
    if(!result)return;
   }catch(err){
    writeError=err?.message||'無法確認發布結果';
    if(wfBatchViewKey()!==view)return;
   }
   if(submit.isConnected)closeModal();
   let refreshFailed=false;
   try{await reload(true);refreshFailed=!!$('appContent').querySelector('#retryLoad');}
   catch{refreshFailed=true;}
   if(wfWorkspaceScope()!==scope)return;
   if(writeError){
    banner(writeError+'；請核對班表後再操作。',true);
    return;
   }
   const tail=refreshFailed?'；畫面未能更新，請重新載入，不要直接重送。':'';
   if(result.unconfirmed.length){
    const labels=result.unconfirmed.map(s=>s.name+' '+taiStamp(s.starts_at)).join('、');
    banner('確認發布 '+result.published.size+' 筆；未確認 '+result.unconfirmed.length+' 筆，請查閱最新版：'+labels+tail,true);
   }else banner('已確認發布 '+result.published.size+' 筆班次'+tail,refreshFailed);
  }finally{if(submit.isConnected)setControls();}
 };
}
// HR-SCH-04: review confirmed published staffing separately from planning suggestions.
let wfStaffingCoverage=null;
let wfStaffingRequest=null;
function wfStaffingBusy(context,snapshot){
 return wfStaffingRequest?.context===context&&wfStaffingRequest.snapshot===snapshot;
}
let wfAdminStaffingPeriod=null;
function wfStaffingPeriod(){
 if(!wfAdminMode)return {date:app.date,view:app.scheduleView};
 const scope=wfWorkspaceScope();
 return wfAdminStaffingPeriod?.scope===scope?wfAdminStaffingPeriod:{scope,date:today(),view:'week'};
}
function wfCanReadFullCoverage(){
 return app.tab==='schedule'&&(app.mode==='demo'||(app.mode==='real'&&!!app.token&&['owner','hr'].includes(role())));
}
function wfStaffingBranch(){
 const branches=app.data?.branches||[];
 return branches.find(b=>b.id===app.coverageBranch&&b.tenant_id===app.tenantId)||
  branches.find(b=>b.tenant_id===app.tenantId);
}
function wfStaffingContext(){
 const {view,date}=wfStaffingPeriod();
 return [wfWorkspaceScope(),app.tab,role(),view,date,wfStaffingBranch()?.id].join('|');
}
function wfStaffingDays(date,view){
 if(!/^\d{4}-\d\d-\d\d$/.test(date||'')||!Number.isFinite(Date.parse(date))||+date.slice(0,4)<2000||+date.slice(0,4)>2150)
  throw Error('排班日期不適用於人力覆蓋查詢');
 if(view==='day')return [date];
 if(view==='month'){
  const first=date.slice(0,7)+'-01';
  return Array.from({length:31},(_,i)=>dayAdd(first,i)).filter(d=>d.slice(0,7)===date.slice(0,7));
 }
 const monday=dayAdd(date,-((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));
 return Array.from({length:7},(_,i)=>dayAdd(monday,i));
}
function wfStaffingWindows(rules,days){
 const t=(day,clock)=>{
  if(!/^\d\d:\d\d(?::\d\d(?:\.\d{1,6})?)?$/.test(clock||''))throw Error('最低人力班段格式無法確認');
  const parsed=Date.parse(day+'T'+(clock.length===5?clock+':00':clock)+'+08:00');
  if(!Number.isFinite(parsed))throw Error('最低人力班段格式無法確認');
  return parsed;
 };
 if(!days.length)return [];
 const viewStart=t(days[0],'00:00'),viewEnd=t(dayAdd(days.at(-1),1),'00:00');
 return [dayAdd(days[0],-1),...days].flatMap(day=>
  rules.filter(r=>r.weekday===new Date(day+'T12:00:00Z').getUTCDay()).map(rule=>{
   const ruleStart=t(day,rule.starts_local),sameDayEnd=t(day,rule.ends_local);
   const ruleEnd=sameDayEnd<=ruleStart?t(dayAdd(day,1),rule.ends_local):sameDayEnd;
   if(!Number.isInteger(rule.needed)||rule.needed<1||rule.needed>100||ruleEnd<=ruleStart)
    throw Error('最低人力需求格式無法確認');
   return {ruleStart,ruleEnd,start:Math.max(ruleStart,viewStart),end:Math.min(ruleEnd,viewEnd),needed:rule.needed};
  })).filter(w=>w.end>w.start).sort((a,b)=>a.start-b.start||a.ruleStart-b.ruleStart||a.needed-b.needed);
}
function wfPublishedCoverageSlices(windows,shifts,leaves){
 const span=row=>{
  const start=Date.parse(row.starts_at),end=Date.parse(row.ends_at);
  if(!row.member_id||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)
   throw Error('班次或核准請假時段無法確認');
  return {member:row.member_id,start,end};
 };
 const schedule=shifts.map(span);
 const absenceByMember=new Map();
 for(const a of leaves.map(span)){
  if(!absenceByMember.has(a.member))absenceByMember.set(a.member,[]);
  absenceByMember.get(a.member).push(a);
 }
 return windows.map(w=>{
  const marks=new Map([[w.start,new Map()],[w.end,new Map()]]);
  const mark=(when,member,delta)=>{
   if(!marks.has(when))marks.set(when,new Map());
   const entries=marks.get(when);
   entries.set(member,(entries.get(member)||0)+delta);
  };
  for(const shift of schedule){
   if(shift.end<=w.start||shift.start>=w.end)continue;
   let portions=[[Math.max(shift.start,w.start),Math.min(shift.end,w.end)]];
   for(const a of absenceByMember.get(shift.member)||[]){
    portions=portions.flatMap(([s,e])=>a.end<=s||a.start>=e?[[s,e]]:
     [[s,Math.min(e,a.start)],[Math.max(s,a.end),e]].filter(([left,right])=>right>left));
   }
   for(const [s,e] of portions){mark(s,shift.member,+1);mark(e,shift.member,-1);}
  }
  const people=new Map(),slices=[];
  const points=[...marks.keys()].sort((a,b)=>a-b);
  for(let i=0;i+1<points.length;i++){
   const start=points[i],end=points[i+1];
   for(const [member,delta] of marks.get(start)){
    const count=(people.get(member)||0)+delta;
    if(count>0)people.set(member,count);else people.delete(member);
   }
   const covered=people.size,previous=slices.at(-1);
   if(previous?.covered===covered)previous.end=end;
   else slices.push({start,end,covered,missing:Math.max(0,w.needed-covered)});
  }
  return {...w,slices};
 });
}
async function wfReadTenantKeyset(table,filters,tenant,check,description=null,maximum=5000){
 const rows=[],ids=new Set();
 let cursor='';
 while(true){
  check();
  const q=new URLSearchParams(filters);
  const limit=Math.min(250,maximum-rows.length+1);
  q.set('tenant_id','eq.'+tenant);q.set('order','id.asc');q.set('limit',String(limit));
  if(cursor)q.append('id','gt.'+cursor);
  const page=await query(table,q.toString());
  check();
  if(!Array.isArray(page)||page.length>limit)throw Error(description?'來源分頁無法驗證，未產生'+description:'來源分頁無法驗證，未產生人力統計');
  if(!page.length)return rows;
  for(const row of page){
   if(row.tenant_id!==tenant||!/^[a-f0-9-]{36}$/i.test(row.id)||ids.has(row.id)||(cursor&&row.id.toLowerCase()<=cursor.toLowerCase()))
    throw Error(description?'來源分頁異常，未產生'+description:'來源分頁異常，未產生人力統計');
   if(rows.length===maximum)throw Error('資料超過 '+maximum+' 筆，'+(description?'未產生'+description+'，請改用明細篩選':'請縮小排班檢視'));
   rows.push(row);ids.add(row.id);cursor=row.id;
  }
 }
}
async function wfRunStaffingCoverage(){
 if(app.mode==='demo'){
  const b=wfStaffingBranch(),p=wfStaffingPeriod();if(!b)throw Error('請選擇門市');
  const windows=wfStaffingWindows((app.data.requirements||[]).filter(x=>x.branch_id===b.id),wfStaffingDays(p.date,p.view));
  wfStaffingCoverage={context:wfStaffingContext(),snapshot:app.data,result:wfPublishedCoverageSlices(windows,app.data.shifts.filter(x=>x.branch_id===b.id&&x.status==='published'),app.data.requests.filter(x=>x.kind==='leave'&&x.status==='approved'))};render();return;
 }
 if(!wfCanReadFullCoverage()||!app.user?.id)throw Error('只有負責人或人資能核對完整分店人力');
 const branch=wfStaffingBranch(),period=wfStaffingPeriod(),context=wfStaffingContext(),snapshot=app.data,tenant=app.tenantId,user=app.user.id;
 if(!branch)throw Error('請選擇目前企業的分店');
 if(wfStaffingBusy(context,snapshot))return;
 const request={context,snapshot};
 const current=()=>wfStaffingRequest===request&&snapshot===app.data&&wfCanReadFullCoverage()&&context===wfStaffingContext();
 const check=()=>{if(!current())throw Error('排班或企業範圍已變更，請重新查詢');};
 wfStaffingRequest=request;wfStaffingCoverage=null;
 const page=(table,filters)=>wfReadTenantKeyset(table,filters,tenant,check);
 const validateRole=async()=>{
  const rows=await page('wm_members',{select:'id,tenant_id,user_id,status,role',user_id:'eq.'+user,status:'eq.active'});
  if(rows.length!==1||rows[0].user_id!==user||rows[0].status!=='active'||!['owner','hr'].includes(rows[0].role))
   throw Error('無法確認完整分店資料權限，未產生人力統計');
 };
 const beginToast=()=>{if(current())render();};
 try{
  beginToast();
  const days=wfStaffingDays(period.date,period.view);
  await validateRole();
  const rules=await page('wm_staffing_requirements',{select:'id,tenant_id,branch_id,weekday,starts_local,ends_local,needed',
   branch_id:'eq.'+branch.id});
  if(rules.some(r=>r.branch_id!==branch.id||!Number.isInteger(r.weekday)||r.weekday<0||r.weekday>6))
   throw Error('最低人力需求不符合查詢範圍');
  const windows=wfStaffingWindows(rules,days);
  let result=[];
  if(windows.length){
   const left=new Date(Math.min(...windows.map(w=>w.start))).toISOString();
   const right=new Date(Math.max(...windows.map(w=>w.end))).toISOString();
   const overlaps=row=>{
    const start=Date.parse(row.starts_at),end=Date.parse(row.ends_at);
    return Number.isFinite(start)&&Number.isFinite(end)&&start<end&&start<Date.parse(right)&&end>Date.parse(left);
   };
   const shifts=await page('wm_shifts',{select:'id,tenant_id,branch_id,member_id,status,starts_at,ends_at',
    branch_id:'eq.'+branch.id,status:'eq.published',starts_at:'lt.'+right,ends_at:'gt.'+left});
   if(shifts.some(s=>s.branch_id!==branch.id||s.status!=='published'||!s.member_id||!overlaps(s)))
    throw Error('已發布班表不符合查詢範圍');
   const members=[...new Set(shifts.map(s=>s.member_id))];
   if(members.some(id=>!/^[a-f0-9-]{36}$/i.test(id)))throw Error('班表人員範圍無法確認');
   const leaves=[];
   for(let offset=0;offset<members.length;offset+=50){
    const group=members.slice(offset,offset+50),membership=new Set(group),selected='in.('+group.join(',')+')';
    const verified=await page('wm_members',{select:'id,tenant_id',id:selected});
    if(verified.length!==group.length||verified.some(m=>!membership.has(m.id)))
     throw Error('分店人員資料不完整，未產生人力統計');
    const approved=await page('wm_requests',{select:'id,tenant_id,member_id,kind,status,starts_at,ends_at',
     member_id:selected,kind:'eq.leave',status:'eq.approved',starts_at:'lt.'+right,ends_at:'gt.'+left});
    if(approved.some(x=>!membership.has(x.member_id)||x.kind!=='leave'||x.status!=='approved'||!overlaps(x)))
     throw Error('核准請假不符合查詢範圍');
    leaves.push(...approved);
    if(leaves.length>5000)throw Error('核准請假超過 5,000 筆，請縮小排班檢視');
   }
   result=wfPublishedCoverageSlices(windows,shifts,leaves);
  }
  await validateRole();check();
  wfStaffingCoverage={context,snapshot,result};
 }catch(error){
  if(!wfAdminMode||current())throw error;
 }finally{
  if(wfStaffingRequest===request){
   wfStaffingRequest=null;
   if(wfCanReadFullCoverage()&&context===wfStaffingContext()&&snapshot===app.data)render();
  }
 }
}
function wfStaffingPanel(){
 if(!wfCanReadFullCoverage())return '';
 const branch=wfStaffingBranch(),period=wfStaffingPeriod(),key=wfStaffingContext(),busy=wfStaffingBusy(key,app.data);
 const validDate=!wfAdminMode||(wfValidWeeklyDate(period.date)&&period.date>='2000-01-01'&&period.date<='2150-12-31');
 const periodFields=wfAdminMode?'<div class="field"><label for="wfStaffingDate">統計日期（台灣）</label>'+
  '<input id="wfStaffingDate" type="date" min="2000-01-01" max="2150-12-31" value="'+esc(period.date)+'"></div>'+
  '<div class="field"><label for="wfStaffingView">統計範圍</label><select id="wfStaffingView">'+
  [['day','單日'],['week','整週（週一開始）'],['month','整月']].map(([k,label])=>
   '<option value="'+k+'" '+(period.view===k?'selected':'')+'>'+label+'</option>').join('')+'</select></div>':'';
 const latest=key===wfStaffingCoverage?.context&&app.data===wfStaffingCoverage.snapshot?wfStaffingCoverage.result:app.mode==='demo'&&branch&&validDate?wfPublishedCoverageSlices(wfStaffingWindows(app.data.requirements.filter(x=>x.branch_id===branch.id),wfStaffingDays(period.date,period.view)),app.data.shifts.filter(x=>x.branch_id===branch.id&&x.status==='published'),app.data.requests.filter(x=>x.kind==='leave'&&x.status==='approved')):null;
 const branchSelector='<div class="field"><label for="wfStaffingBranch">分店</label>'+
  '<select id="wfStaffingBranch">'+options((app.data?.branches||[]).filter(b=>b.tenant_id===app.tenantId),b=>b.name,branch?.id)+'</select></div>';
 const segments=(latest||[]).flatMap(result=>result.slices.map(s=>({result,s})));
 const shortages=segments.filter(({s})=>s.missing>0).length;
 const rows=segments.map(({result,s})=>tr([
  esc(taiStamp(result.ruleStart)+' ～ '+taiStamp(result.ruleEnd)),esc(taiStamp(s.start)+' ～ '+taiStamp(s.end)),
  result.needed,s.covered,s.missing?'<span class="chip rejected">缺 '+s.missing+' 人</span>':'達標'
 ]).replace('<tr>','<tr data-staffing-shortage="'+(s.missing>0?'yes':'no')+'">'));
 return panel('已發布班表人力覆蓋',
  '<p class="muted">依目前日／週／月檢視，計算同時排定人數，扣除已核准請假。草稿不計；這不是實際到班或工時法遵。</p>'+
  '<div class="toolbar">'+branchSelector+periodFields+
  '<button class="btn" data-extra="staffingCoverage" '+(!branch||busy||!validDate?'disabled':'')+'>'+(busy?'核對中…':'核對已發布人力')+'</button></div>'+
  (latest?(latest.length?'<div id="wfStaffingResults" data-segments="'+segments.length+'" data-shortages="'+shortages+'">'+
   (wfAdminMode?'<label><input type="checkbox" id="wfStaffingOnlyShortages"> 只看人力缺口</label>'+
   '<p class="muted" role="status" id="wfStaffingResultCount">共 '+segments.length+' 個時段，'+shortages+' 個有缺口。</p>':'')+
   table(['最低人力班段','檢視區間（台灣）','最低需求','已排定','缺口'],rows)+'</div>':
   '<p class="muted" role="status">此分店於所選期間沒有已設定的最低人力班段。</p>'):''));
}
document.addEventListener('change',event=>{
 const check=event.target;
 if(check.id!=='wfStaffingOnlyShortages')return;
 const results=check.closest('#wfStaffingResults');
 if(!results)return;
 const {segments,shortages}=results.dataset;
 for(const row of results.querySelectorAll('[data-staffing-shortage="no"]'))row.hidden=check.checked;
 results.querySelector('.table-wrap').hidden=check.checked&&shortages==='0';
 results.querySelector('#wfStaffingResultCount').textContent=check.checked?
  shortages==='0'?'所選期間沒有排班缺口。':'顯示 '+shortages+' 個有缺口的時段。':
  '共 '+segments+' 個時段，'+shortages+' 個有缺口。';
});
function exportCalendar(){return wfExportScopedSchedule('csv');}
function wfPrintScheduleRows(rows,context){
 const days=wfStaffingDays(context.date,context.view);
 const sheet=document.createElement('section');
 sheet.id='wfSchedulePrintSheet';
 const range=days[0]===days.at(-1)?days[0]:days[0]+' ～ '+days.at(-1);
 const scope=context.mode==='demo'?'試用版紀錄（非完整歷史）':'依目前企業與角色權限';
 const lines=rows.slice(1).map(row=>tr(row.map((value,i)=>
  esc(i!==5?value:value==='draft'?'草稿':value==='published'?'已發布':value))));
 sheet.innerHTML='<h1>排班明細</h1><p>'+esc(range)+'（台灣起班日） · '+scope+' · '+lines.length+' 筆班次</p>'+
  table(rows[0],lines);
 const dispose=()=>{
  sheet.remove();window.removeEventListener('afterprint',dispose);window.removeEventListener('pagehide',dispose);
 };
 document.getElementById(sheet.id)?.wfDispose?.();
 sheet.wfDispose=dispose;
 document.body.appendChild(sheet);
 window.addEventListener('afterprint',dispose);window.addEventListener('pagehide',dispose);
 try{window.print();}catch(error){dispose();throw error;}
}
let wfScheduleExportFlight=null;
function wfScheduleExportKey(){
 return [wfWorkspaceScope(),app.tab,app.date,app.scheduleView,role()].join('|');
}
async function wfVerifyScopedScheduleRole(tenant,user,expectedRole,check,label='班表'){
  check();
  const filters=new URLSearchParams({select:'id,tenant_id,user_id,role,status',
   tenant_id:'eq.'+tenant,user_id:'eq.'+user,status:'eq.active',limit:'2'});
  const own=await query('wm_members',filters.toString());check();
  if(!Array.isArray(own)||own.length!==1||own[0].tenant_id!==tenant||own[0].user_id!==user||own[0].status!=='active'||
     own[0].role!==expectedRole||!['owner','hr','manager','employee'].includes(expectedRole)||
     !/^[a-f0-9-]{36}$/i.test(own[0].id||''))throw Error('無法確認目前企業及'+label+'查閱權限');
  return own[0];
}
function wfSchedulePeriod(date,view){
 // Date.parse accepts impossible dates by rolling them into the next month.
 // A report must never silently query a different period from the one shown.
 if(!['day','week','month'].includes(view)||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||
    date<'2000-01-01'||date>'2150-12-31'||!Number.isFinite(Date.parse(date))||dayAdd(date,0)!==date)
  throw Error('排班日期或檢視無效，請重新選擇。');
 const days=wfStaffingDays(date,view);
 return {from:new Date(days[0]+'T00:00:00+08:00').toISOString(),
  to:new Date(dayAdd(days.at(-1),1)+'T00:00:00+08:00').toISOString()};
}
async function wfScheduleExportRows(context,check){
 const {date,view,tenant,user,snapshot,mode}=context;
 const {from,to}=wfSchedulePeriod(date,view);
 const headers=['員工編號','姓名','門市','開始時間','結束時間','狀態'];
 if(mode==='demo'){
  if(!Array.isArray(snapshot?.shifts)||snapshot.shifts.some(s=>!s.id||!s.member_id||!Number.isFinite(Date.parse(s.starts_at))||!Number.isFinite(Date.parse(s.ends_at))))throw Error('示範資料快照不完整，未下載');
  return [headers,...calendarRows().map(s=>[person(s.member_id)?.employee_code||'',
   person(s.member_id)?.display_name||'',branch(s.branch_id)?.name||'',taiStamp(s.starts_at),taiStamp(s.ends_at),s.status])];
 }
 if(mode!=='real'||!user||!app.token)throw Error('請先登入有效的企業帳號');
 const expectedRole=role();
 const verifyRole=()=>wfVerifyScopedScheduleRole(tenant,user,expectedRole,check);
 const own=await verifyRole(),staff=own.role==='employee';
 const filters=new URLSearchParams({select:'id,tenant_id,member_id,branch_id,starts_at,ends_at,status',
  status:staff?'eq.published':'in.(draft,published)'});
 filters.append('starts_at','gte.'+from);filters.append('starts_at','lt.'+to);
 if(staff)filters.set('member_id','eq.'+own.id);
 const shifts=await wfReadTenantKeyset('wm_shifts',filters,tenant,check);
 const validStatus=staff?['published']:['draft','published'];
 if(shifts.some(s=>!validStatus.includes(s.status)||(staff&&s.member_id!==own.id)||
    !Number.isFinite(Date.parse(s.starts_at))||!Number.isFinite(Date.parse(s.ends_at))||
    Date.parse(s.starts_at)<Date.parse(from)||Date.parse(s.starts_at)>=Date.parse(to)||Date.parse(s.ends_at)<=Date.parse(s.starts_at)))
  throw Error('班表回應超出目前角色或日期，未下載');
 const readNames=async(table,ids,select)=>{
  const unique=[...new Set(ids)],out=new Map();
  if(unique.some(id=>!/^[a-f0-9-]{36}$/i.test(id||'')))throw Error('班表的人員或門市無法確認');
  for(let start=0;start<unique.length;start+=50){
   const batch=unique.slice(start,start+50),wanted=new Set(batch);
   const rows=await wfReadTenantKeyset(table,{select,id:'in.('+batch.join(',')+')'},tenant,check);
   if(rows.length!==batch.length||rows.some(r=>!wanted.has(r.id)))throw Error('人員或門市資料不完整，未下載部分內容');
   rows.forEach(r=>out.set(r.id,r));
  }
  return out;
 };
 const people=await readNames('wm_members',shifts.map(s=>s.member_id),'id,tenant_id,employee_code,display_name');
 const stores=await readNames('wm_branches',shifts.map(s=>s.branch_id),'id,tenant_id,name');
 if([...people.values()].some(r=>typeof r.employee_code!=='string'||typeof r.display_name!=='string')||
    [...stores.values()].some(r=>typeof r.name!=='string'))throw Error('人員或門市欄位不完整，未下載部分內容');
 const confirmed=await verifyRole();check();
 if(confirmed.id!==own.id)throw Error('員工身分已變更，請重新匯出');
 shifts.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id));
 return [headers,...shifts.map(s=>[people.get(s.member_id).employee_code,people.get(s.member_id).display_name,
  stores.get(s.branch_id).name,taiStamp(s.starts_at),taiStamp(s.ends_at),s.status])];
}
async function wfExportScopedSchedule(format){
 if(app.tab!=='schedule'||!app.data)throw Error('請先開啟目前企業的排班');
 const key=wfScheduleExportKey(),old=wfScheduleExportFlight;
 if(old?.key===key&&old.snapshot===app.data){
  if(old.format===format)return;
  throw Error('正在準備排班檔案，請稍候');
 }
 const context={key,format,date:app.date,view:app.scheduleView,tenant:app.tenantId,user:app.user?.id,snapshot:app.data,mode:app.mode};
 const check=()=>{
  if(wfScheduleExportFlight!==context||key!==wfScheduleExportKey()||context.snapshot!==app.data)
   throw Error('排班日期或登入範圍已變更，未下載');
 };
 wfScheduleExportFlight=context;
 try{
  const rows=await wfScheduleExportRows(context,check);check();
  if(format==='print'){wfPrintScheduleRows(rows,context);return;}
  const excel=format==='xlsx';
  const blob=excel?wfDetailXlsxBlob(rows,'schedule'):
   new Blob(['\uFEFF'+rows.map(row=>row.map(reportCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='workforce-schedule-'+context.date+(excel?'.xlsx':'.csv');
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }finally{if(wfScheduleExportFlight===context)wfScheduleExportFlight=null;}
}
let wfCancelledHistory=null;
function wfCanReadCancelledHistory(){
 return app.tab==='schedule'&&app.mode==='real'&&!!app.token&&!!app.user?.id&&['owner','hr','manager'].includes(role());
}
function wfCancelledState(){
 if(!wfCanReadCancelledHistory()||wfCancelledHistory?.key!==wfScheduleExportKey()||
    wfCancelledHistory.data!==app.data)wfCancelledHistory=null;
 return wfCancelledHistory;
}
async function wfReadCancelledHistory(){
 if(!wfCanReadCancelledHistory())throw Error('此角色無權查看已取消班次');
 if(wfCancelledState()?.status==='loading')return;
 const tenant=app.tenantId,user=app.user.id,date=app.date,view=app.scheduleView,expectedRole=role();
 const request={key:wfScheduleExportKey(),data:app.data,status:'loading'};
 wfCancelledHistory=request;
 const current=()=>wfCancelledState()===request;
 const check=()=>{if(!current())throw Error('日期、企業或登入身分已變更');};
 render();
 try{
  const {from,to}=wfSchedulePeriod(date,view),verify=()=>wfVerifyScopedScheduleRole(tenant,user,expectedRole,check);
  const own=await verify();
  const criteria=new URLSearchParams({select:'id,tenant_id,member_id,branch_id,starts_at,ends_at,status',status:'eq.cancelled'});
  criteria.append('starts_at','gte.'+from);criteria.append('starts_at','lt.'+to);
  const rows=await wfReadTenantKeyset('wm_shifts',criteria,tenant,check,'已取消班次');
  if(rows.some(s=>s.status!=='cancelled'||!s.member_id||!s.branch_id||
    !Number.isFinite(Date.parse(s.starts_at))||!Number.isFinite(Date.parse(s.ends_at))||
    Date.parse(s.starts_at)<Date.parse(from)||Date.parse(s.starts_at)>=Date.parse(to)||Date.parse(s.ends_at)<=Date.parse(s.starts_at)))
   throw Error('取消班次資料超出範圍');
  if((await verify()).id!==own.id)throw Error('已變更企業成員身分');
  check();
  request.rows=rows.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id));
  request.status='ready';
 }catch{
  if(current())request.status='error';
 }finally{if(current())render();}
}
function wfCancelledPanel(){
 const result=wfCancelledState();
 if(!wfCanReadCancelledHistory())return '';
 const text=result?.status==='loading'?'讀取中…':result?.status==='error'?'查詢失敗，沒有顯示不完整資料。':
  result?.status==='ready'?'所選期間沒有可查閱的取消班次。':'尚未查詢所選期間。';
 const lines=(result?.rows||[]).map(s=>tr([
  esc(person(s.member_id)?.display_name||'目前名冊未列此員工'),
  esc(branch(s.branch_id)?.name||'—'),taiStamp(s.starts_at),taiStamp(s.ends_at),status('cancelled')]));
 const body='<p class="muted">以目前檢視的台灣起班日查詢，跨夜保留原班期。此清單不計入有效排班，不提供重新發布、取消人員或取消時間。</p>'+
  (lines.length?table(['員工','分店','原開始時間','原結束時間','狀態'],lines):
   '<p class="muted" role="status">'+text+'</p>');
 return '<div class="wf-cancelled-history">'+panel('已取消班次',body,'<button type="button" class="btn small" data-extra="readCancelledShifts" '+
  (result?.status==='loading'?'disabled':'')+'>查詢已取消班次</button>')+'</div>';
}
function wfScheduleCardTime(shift){
 const start=taiDay(shift.starts_at),end=taiDay(shift.ends_at);
 const times='<span>'+esc(taiTime(shift.starts_at)+'–'+taiTime(shift.ends_at))+'</span>';
 return start===end?times:times+'<div class="muted" data-wf-shift-end-day>結束日：'+esc(end)+'</div>';
}
// The overview is a Taipei calendar-day view, not a shift-start-date view.
function wfMiniTodayShifts(rows,own,tenant,day){
 if(!own?.id||own.tenant_id!==tenant||own.status!=='active')return [];
 return wfPublishedDayShifts(rows,tenant,day,own.id);
}
function wfPublishedDayShifts(rows,tenant,day,memberId=null){
 if(!wfValidWeeklyDate(day))return [];
 return wfPublishedWindowShifts(rows,tenant,Date.parse(day+'T00:00:00+08:00'),
  Date.parse(dayAdd(day,1)+'T00:00:00+08:00'),memberId);
}
function wfPublishedWeekShifts(rows,tenant,monday,memberId=null){
 if(!wfValidWeeklyDate(monday))return [];
 return wfPublishedWindowShifts(rows,tenant,Date.parse(monday+'T00:00:00+08:00'),
  Date.parse(dayAdd(monday,7)+'T00:00:00+08:00'),memberId);
}
function wfPublishedWindowShifts(rows,tenant,from,to,memberId){
 if(!tenant||!(from<to))return [];
 return (Array.isArray(rows)?rows:[]).filter(x=>{
  if(x?.tenant_id!==tenant||x.status!=='published'||(memberId!==null&&x.member_id!==memberId))return false;
  const start=Date.parse(x.starts_at),end=Date.parse(x.ends_at);
  return start<end&&start<to&&end>from;
 }).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||Date.parse(a.ends_at)-Date.parse(b.ends_at));
}
// The generic calendar cache is ordered by start time and limited to 600 rows.
// Future shifts can displace every current-day row. Read only the day/role in use.
async function wfLoadTodayShiftOverview(tenant,actor,day,check,read=wfReadTenantKeyset){
 if(!actor||!tenant||actor.tenant_id!==tenant||actor.status!=='active'||!actor.id||
    !['owner','hr','manager','employee'].includes(actor.role)||!wfValidWeeklyDate(day))
  throw Error('無法確認今日班表查詢範圍');
 const from=new Date(day+'T00:00:00+08:00').toISOString(),to=new Date(dayAdd(day,1)+'T00:00:00+08:00').toISOString();
 const memberId=actor.role==='employee'?actor.id:null;
 const filters={select:'id,tenant_id,member_id,branch_id,starts_at,ends_at,status',
  status:'eq.published',starts_at:'lt.'+to,ends_at:'gt.'+from};
 if(memberId)filters.member_id='eq.'+memberId;
 const rows=await read('wm_shifts',filters,tenant,check,'今日班表');check();
 const visible=wfPublishedDayShifts(rows,tenant,day,memberId);
 if(visible.length!==rows.length)throw Error('今日班表資料不完整');
 return visible;
}
function wfTodayOverviewRows(day){
 if(app.mode==='demo')return wfPublishedDayShifts(app.data?.shifts,app.tenantId,day);
 return app.data?.todayRoster?.day===day?app.data.todayRoster.rows:null;
}
function wfTodayOverviewUnavailable(){
 return '<p class="muted" role="status">暫時無法確認今日班表，請重新載入。</p><button type="button" class="btn small" data-action="retryLoad">重新載入</button>';
}
function wfMiniTodayShiftTime(shift,day){
 return wfScheduleCardTime(shift)+(taiDay(shift.starts_at)!==day?
  '<div class="muted" data-wf-shift-start-day>開始日：'+esc(taiDay(shift.starts_at))+'</div>':'');
}
function dateCard(day,view,shifts,weekday,focus){
 const compact=view==='month',limit=compact?3:view==='day'?50:shifts.length;
 const padding=compact&&day.slice(0,7)!==app.date.slice(0,7);
 const head=compact&&!padding?'<button type="button" class="wf-month-day" data-extra="monthScheduleDay" data-day="'+esc(day)+
  '" aria-controls="wfScheduleDetails" aria-pressed="'+(focus===day)+'" aria-label="'+esc(day+'：'+shifts.length+' 筆班次')+'">'+
  '<strong>'+esc(day.slice(-2))+'</strong><small>'+shifts.length+' 班</small></button>':
  '<strong'+(padding?' aria-hidden="true"':'')+'>'+esc(compact?day.slice(-2):day.slice(5))+
  (view==='week'?'　'+esc('一二三四五六日'[weekday]):'')+'</strong>';
 return '<div class="day '+(day===today()?'today ':'')+(padding?'month-padding':'')+'" data-schedule-day="'+esc(day)+'">'+head+
  (compact?'<div class="wf-month-card-list">':'')+
  shifts.slice(0,limit).map(x=>'<div class="shift-card '+esc(x.status)+'" '+(wfCanEditSchedule()?'draggable="true"':'')+
   ' data-shift-id="'+esc(x.id)+'"><b>'+personLabel(x.member_id)+'</b>'+wfScheduleCardTime(x)+
   '<div class="muted">'+(view==='week'?esc(branch(x.branch_id)?.name||'')+' · ':'')+
   esc(x.status==='draft'?'草稿':'已發布')+'</div></div>').join('')+
  (shifts.length>limit?(view==='day'
   ?'<a class="btn small" href="#wfScheduleDetails">查看其餘 '+(shifts.length-limit)+' 筆班次</a>'
   :'<small>另 '+(shifts.length-limit)+' 筆</small>'):'')+
  (!shifts.length&&!padding?'<small class="muted">無班次</small>':'')+(compact?'</div>':'')+'</div>';
}
$('appContent').addEventListener('change',e=>{
 const id=e.target.id,value=e.target.value;
 if(!['wfStaffingBranch','wfStaffingDate','wfStaffingView','wfTrialAutoBranch'].includes(id)||!wfCanReadFullCoverage()||
    id==='wfTrialAutoBranch'&&!wfTrialAutoBranchId())return;
 if(id==='wfStaffingBranch'||id==='wfTrialAutoBranch'){
  if(wfTrialAutoBranchId()&&app.coverageBranch!==value){app.autoSuggestions=null;wfAutoWork=null;}
  app.coverageBranch=value;
 }
 else if(wfAdminMode&&(id==='wfStaffingDate'||['day','week','month'].includes(value))){
  wfAdminStaffingPeriod={...wfStaffingPeriod(),[id==='wfStaffingDate'?'date':'view']:value};
 }else return;
 if(wfAdminMode){wfStaffingCoverage=null;wfStaffingRequest=null;}
 render();
});
const formerCalendar=schedule;
schedule=function(){
 formerCalendar();
 const main=$('appContent'),view=app.scheduleView;
 const buttons=['day','week','month'].map((x,i)=>
  '<button class="btn '+(x===view?'primary':'')+'" data-extra="scheduleView" data-view="'+x+'">'+['日','週','月'][i]+'</button>').join('');
 main.insertAdjacentHTML('afterbegin',panel('排班檢視及匯出',
  '<div class="toolbar">'+buttons+'<button class="btn" data-extra="exportSchedule">匯出 CSV</button>'+
  '<button class="btn" data-extra="exportScheduleXlsx">匯出 Excel (.xlsx)</button>'+
  '<button class="btn" data-extra="printSchedule">列印</button>'+
  (app.mode==='real'?wfBatchPublishButton():'')+
  '</div><p class="muted">'+(app.mode==='demo'?'列印與匯出僅使用試用版紀錄，不是完整歷史。':
   '列印與匯出按班次開始的台灣日期取得當前日／週／月；跨夜保留完整時段。員工只匯出本人已發布班次，管理角色依可見權限含草稿。')+'</p>'));
 if(wfCanReadFullCoverage())main.insertAdjacentHTML('beforeend',wfStaffingPanel());
 main.insertAdjacentHTML('beforeend',wfCancelledPanel());
};
let wfShiftMove=null,draggingShift=null;
const wfShiftMoveFields=['id','tenant_id','member_id','branch_id','status','starts_at','ends_at','updated_at'];
function wfTrialVerifyDraftShiftMove(data,source,next,version){
 const tenant=data?.tenant?.id;
 if(!data?.tenant?.is_demo||!tenant||source?.tenant_id!==tenant||source.status!=='draft'||
    !Number.isFinite(Date.parse(source.updated_at))||!Array.isArray(version)||version.length!==wfShiftMoveFields.length||
    wfShiftMoveFields.some((name,i)=>source[name]!==version[i]))
  throw Error('草稿已更動或已發布；未改期，請重新核對班表。');
 const {start,end}=wfShiftInterval(source),moved=wfShiftInterval(next);
 if(moved.end-moved.start!==end-start||moved.start===start)throw Error('改期須保留原班次長度。');
 if(wfTrialPeriodIsClosed(data,source)||wfTrialPeriodIsClosed(data,next))
  throw Error('原班次或新日期涉及已月結月份，未改期。');
 wfTrialAdminShiftEligible(data,next);
}
function wfShiftMoveSource(id){
 if(app.tab!=='schedule'||!wfCanEditSchedule()||typeof wfIsEmployeeTrial==='function'&&wfIsEmployeeTrial())return null;
 const row=calendarRows().find(x=>x.id===id&&['draft','published'].includes(x.status));
 const trialDraft=app.mode==='demo'&&typeof wfAdminMode==='boolean'&&wfAdminMode;
 if(!row||((app.mode==='real'||trialDraft)&&(row.tenant_id!==app.tenantId||!row.updated_at))||
    trialDraft&&row.status!=='draft')return null;
 const start=Date.parse(row.starts_at),end=Date.parse(row.ends_at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return null;
 return {id,row,scope:wfWorkspaceScope(),snapshot:app.data,date:app.date,view:app.scheduleView,
  acting:app.mode==='real'?role():null,tenant:app.tenantId,user:app.user?.id,mode:app.mode,trialDraft,
  start,end,values:wfShiftMoveFields.map(k=>row[k])};
}
function wfShiftMoveCurrent(c){
 return !!c&&c.scope===wfWorkspaceScope()&&c.snapshot===app.data&&c.date===app.date&&
  c.view===app.scheduleView&&wfShiftMoveSource(c.id)?.row===c.row&&
  wfShiftMoveFields.every((k,i)=>c.row[k]===c.values[i])&&(c.mode!=='real'||c.acting===role());
}
function wfShiftLocal(ms){
 return new Date(ms+28800000).toISOString().slice(0,23).replace(/\.000$/,'').replace(/:00$/,'');
}
function wfShiftMovePreview(source,local){
 if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]{1,3})?)?$/.test(local||''))return null;
 const normalized=local.length===16?local+':00.000':local.length===19?local+'.000':local.padEnd(23,'0');
 const start=Date.parse(normalized+'+08:00'),duration=source.end-source.start;
 if(!Number.isFinite(start)||new Date(start+28800000).toISOString().slice(0,23)!==normalized)return null;
 return {start,end:start+duration,changed:start!==source.start};
}
function wfRenderShiftMovePreview(){
 const form=wfShiftMove?.form;
 if(!form||!form.isConnected)return;
 const input=form.querySelector('#shiftNewStart'),result=form.querySelector('#wfShiftMovePreview');
 const p=wfShiftMoveCurrent(wfShiftMove)?wfShiftMovePreview(wfShiftMove,input.value):null;
 form.querySelector('button[type=submit]').disabled=!p?.changed||wfShiftMove.saving||wfShiftMove.unconfirmed;
 result.textContent=!p?'請輸入有效的台灣日期與開始時間；班次若有變動請重新開啟。':
  !p.changed?'開始時間未變更。':'調整後：'+taiStamp(p.start)+' ～ '+taiStamp(p.end);
}
function changeShiftDate(id,day=''){
 const source=wfShiftMoveSource(id);
 if(!source)throw Error('找不到目前班表中可改期的班次');
 const initial=wfShiftLocal(source.start),local=day?day+initial.slice(10):initial;
 openModal('確認班次改期',
  '<form id="wfShiftMoveForm"><p>'+personLabel(source.row.member_id)+' · '+esc(branch(source.row.branch_id)?.name||'')+'</p>'+
  '<p>原班次（台灣時間）：'+esc(taiStamp(source.start)+' ～ '+taiStamp(source.end))+'</p>'+
  '<div class="field"><label for="shiftNewStart">新開始時間（台灣時間）</label>'+
  '<input id="shiftNewStart" type="datetime-local" step="0.001" required value="'+esc(local)+'" aria-describedby="wfShiftMovePreview"></div>'+
  '<p id="wfShiftMovePreview" role="status"></p>'+
  '<p class="muted">調整日期不會改變班次長度，已月結或時間衝突的班次不可調整。</p>'+
  (source.trialDraft?'<p class="notice">只更新原草稿，員工仍看不到。請在核對後另行發布。</p>':'')+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">取消</button>'+
  '<button type="submit" class="btn primary" disabled>確認改期</button></div></form>');
 wfShiftMove={...source,form:$('wfShiftMoveForm'),saving:false};
 wfRenderShiftMovePreview();
}
async function wfSaveShiftMove(source,preview,check){
 check();
 if(source.mode==='real'){
  if(!['owner','hr','manager'].includes(source.acting))throw Error('沒有目前企業的改期權限');
  await wfVerifyScopedScheduleRole(source.tenant,source.user,source.acting,check,'改期');
  const q=new URLSearchParams({select:'id,tenant_id,member_id,branch_id,status,starts_at,ends_at,updated_at',
   id:'eq.'+source.id,tenant_id:'eq.'+source.tenant,limit:'2'});
  const rows=await query('wm_shifts',q.toString());check();
  const actual=rows?.[0];
  if(!Array.isArray(rows)||rows.length!==1||wfShiftMoveFields.some((k,i)=>actual[k]!==source.values[i]))
   throw Error('班次已變更或已不在可見範圍，請重新整理班表後再改期');
 }
 check();source.dispatched=true;
 await action('shift_move',{id:source.id,starts_at:new Date(preview.start).toISOString(),
  expected_end:new Date(preview.end).toISOString(),...(source.trialDraft?{trialDraftVersion:source.values}:{})});
}
async function commitShiftMove(source){
 const check=()=>{
  if(app.busy||wfShiftMove!==source||!source.form.isConnected||!wfShiftMoveCurrent(source))
   throw Error('目前班表或登入已變更；沒有送出改期');
 };
 if(source.saving||source.unconfirmed)return;
 const input=source.form.querySelector('#shiftNewStart');
 const preview=wfShiftMovePreview(source,input.value);
 if(!preview?.changed)throw Error('請輸入不同的有效開始時間');
 source.saving=true;source.dispatched=false;input.disabled=true;wfRenderShiftMovePreview();
 try{await wfSaveShiftMove(source,preview,check);}
 catch(error){
  if(error?.code==='shift_move_unconfirmed'||source.dispatched&&
      (error instanceof TypeError||error?.httpStatus===408||error?.httpStatus>=500)){
   source.unconfirmed=true;
   if(error?.code!=='shift_move_unconfirmed')throw Error('改期已嘗試送出，但連線沒有回執。請重新整理確認結果，不要直接重送。');
  }
  throw error;
 }
 finally{source.saving=false;input.disabled=false;if(wfShiftMove===source)wfRenderShiftMovePreview();}
}
$('appContent').addEventListener('dragstart',e=>{
 const shift=e.target.closest('[data-shift-id]');
 draggingShift=shift?wfShiftMoveSource(shift.dataset.shiftId):null;
 if(!draggingShift)return;
 e.dataTransfer.setData('text/plain',draggingShift.id);e.dataTransfer.effectAllowed='move';
});
$('appContent').addEventListener('dragover',e=>{
 if(wfShiftMoveCurrent(draggingShift)&&e.target.closest('[data-schedule-day]'))e.preventDefault();
});
$('appContent').addEventListener('dragend',()=>{draggingShift=null;});
$('appContent').addEventListener('drop',e=>{
 const day=e.target.closest('[data-schedule-day]')?.dataset.scheduleDay,source=draggingShift;
 draggingShift=null;
 if(!day||!wfShiftMoveCurrent(source))return;
 e.preventDefault();
 if(taiDay(source.start)===day)return;
 try{changeShiftDate(source.id,day);}catch(error){banner(error.message,true);}
});
document.addEventListener('click',e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b)return;
 try{
  if(b.dataset.extra==='scheduleView'){app.scheduleView=b.dataset.view;render();}
  else if(b.dataset.extra==='monthScheduleDay')wfSelectScheduleMonthDay(b.dataset.day);
  else if(b.dataset.extra==='allMonthSchedule')wfSelectScheduleMonthDay('');
  else if(['exportSchedule','exportScheduleXlsx','printSchedule'].includes(b.dataset.extra)){
   const key=wfScheduleExportKey();
   void (b.dataset.extra==='exportSchedule'?exportCalendar():wfExportScopedSchedule(b.dataset.extra==='printSchedule'?'print':'xlsx'))
    .catch(err=>{if(key===wfScheduleExportKey())banner(err.message,true);});
  }
  else if(b.dataset.extra==='readCancelledShifts')void wfReadCancelledHistory().catch(err=>banner(err.message,true));
  else if(['queryRequestHistory','priorRequestHistory','nextRequestHistory','retryRequestHistory','returnRequestHistory'].includes(b.dataset.extra)){
   const dir={queryRequestHistory:'first',priorRequestHistory:'prior',nextRequestHistory:'next',retryRequestHistory:'retry',returnRequestHistory:'return'}[b.dataset.extra];
   void wfLoadRequestHistory(dir).catch(err=>banner(err.message,true));
  }else if(b.dataset.extra==='requestHistoryReason')void wfOpenHistoryReason(b.dataset.id).catch(err=>banner(err.message,true));
  else if(b.dataset.extra==='withdrawHistoricRequest')void wfWithdrawHistoricRequest(b.dataset.id).catch(err=>banner(err.message,true));
  else if(b.dataset.extra==='batchPublishDrafts')wfOpenBatchPublishDrafts();
  else if(b.dataset.extra==='shiftAudit')void wfOpenShiftAudit(b.dataset.id).catch(err=>banner(err.message,true));
  else if(b.dataset.extra==='staffingCoverage'){
   const scope=wfStaffingContext();
   void wfRunStaffingCoverage().catch(err=>{if(scope===wfStaffingContext())banner(err.message,true);});
  }
  else if(b.dataset.extra==='moveShift')changeShiftDate(b.dataset.id);
 }catch(error){banner(error.message,true);}
});
$('overlay').addEventListener('input',e=>{
 if(e.target.id==='shiftNewStart')wfRenderShiftMovePreview();
});
$('overlay').addEventListener('submit',e=>{
 const form=e.target;
 if(form.id!=='wfShiftMoveForm')return;
 e.preventDefault();
 if(form!==wfShiftMove?.form)return;
 void commitShiftMove(wfShiftMove).catch(error=>{if(form.isConnected)banner(error.message,true);});
});

/* HR-LINE-01..04: authenticated employee LINE binding and monitored deliveries. */
TABS.line=['LINE 通知','綁定 LINE 帳號，查看通知發送狀況。'];

app.lineState=null;
app.lineConfig=null;
app.lineDelivery=null;
async function lineEndpoint(data=null,retry=true){
 const headers={apikey:KEY,'Content-Type':'application/json'};
 const initialToken=data&&app.mode==='real'?app.token:null,generation=wfAuthGeneration;
 if(data&&!initialToken)throw Error('請先登入企業帳號');
 if(initialToken)headers.Authorization='Bearer '+initialToken;
 const res=await fetch(API+'/rest/v1/rpc/'+(data?'wm_line_action':'wm_line_config'),{
  method:'POST',headers,body:JSON.stringify(data?{p_input:data}:{}),cache:'no-store'});
 if(res.status===401&&retry&&initialToken){
  if(generation!==wfAuthGeneration)throw Error('登入身分已變更，請重新操作');
  if(initialToken===app.token)await renewSession();
  return lineEndpoint(data,false);
 }
 const result=await res.json().catch(()=>({error:'LINE_RESPONSE_INVALID'}));
 if(!res.ok)throw Error(result.message||result.error||'LINE 服務發生問題 ('+res.status+')');
 return result;
}
async function refreshLineStatus(){
 if(app.mode!=='real'||!app.token||!app.tenantId){
  app.lineState=null;app.lineDelivery=null;return;
 }
 const tenant=app.tenantId,generation=wfAuthGeneration;
 try{
  const authorized=['owner','hr'].includes(role());
  const [linked,delivery]=await Promise.all([
   lineEndpoint({action:'status',tenant_id:tenant}),
   authorized?call('/rest/v1/rpc/wm_line_delivery_status','POST',
    {p_tenant:tenant},app.token).catch(error=>({error:error.message})):Promise.resolve(null)
  ]);
  if(tenant!==app.tenantId||generation!==wfAuthGeneration)return;
  app.lineConfig=linked;app.lineState=linked;app.lineDelivery=delivery;
  if(app.tab==='line')render();
 }catch(error){
  if(tenant!==app.tenantId||generation!==wfAuthGeneration)return;
  app.lineState={error:error.message};app.lineDelivery=null;
  if(app.tab==='line')render();
 }
}
function wfRenderLinePage(){
 heading();
 const trial=app.mode==='demo',info=trial?{linked:!!app.data.employeeTrialLine?.[getSelected()]}:app.lineState||{};
 const cfg=trial?{liffId:'trial',messagingConfigured:true}:app.lineConfig||{};
 const delivery=trial?(app.data.trialLine||wfTrialSetup.line):app.lineDelivery;
 const activeMiniConfig=cfg.miniEnvironments?.[wfMiniEnvironment];
 const activeLiffId=wfMiniMode&&!wfEmployeeMode?activeMiniConfig?.liffId:cfg.liffId;
 const linkInfo=!trial&&!app.token?'<div class="notice">請先登入企業帳號。</div>'
  :'<div class="bar-row"><span>我的 LINE 帳號</span><strong>'+
     esc(info.error?'無法確認：'+wfUserError(info.error):info.linked?'已綁定':'尚未綁定')+'</strong></div>'+
   (!activeLiffId?'<p class="notice">目前無法綁定 LINE，請稍後再試。</p>':'')+
   (!cfg.messagingConfigured?'<p class="notice">LINE 通知目前無法使用，仍可查看站內通知。</p>':'')+
   '<div class="flex"><button class="btn primary" data-line="bind" '+(!activeLiffId?'disabled':'')+'>綁定 LINE 帳號</button>'+
     (info.linked?'<button class="btn" data-line="unbind">解除我的綁定</button>':'')+
     '<button class="btn" data-line="refresh">重新檢查</button></div>'+
   '<p class="muted">在職員工登入企業帳號後，即可綁定自己的 LINE。</p>';
 const controls=['owner','hr'].includes(role())?
   (delivery?.error?'<div class="notice">暫時無法查詢通知發送紀錄：'+esc(wfUserError(delivery.error))+'</div>':
    delivery?'<div class="bar-row"><span>已綁定 LINE 員工</span><strong>'+esc(delivery.linked)+'</strong></div>'+
     '<div class="bar-row"><span>等待發送</span><strong>'+esc(delivery.pending)+'</strong></div>'+
     '<div class="bar-row"><span>已交由 LINE 發送</span><strong>'+esc(delivery.sent)+'</strong></div>'+
     '<div class="bar-row"><span>未發送</span><strong>'+esc(delivery.skipped)+'</strong></div>':
     '<div class="notice">正在讀取通知發送統計…</div>')+
   '<button class="btn" data-line="flush">要求處理待發 LINE 通知</button>':'';
 $('appContent').innerHTML=
  panel('我的 LINE 帳號綁定',linkInfo)+
  panel('LINE 通知中心',
  '<p class="muted">班表發布、排班異動、申請結果及出勤異常會顯示站內通知。完成 LINE 綁定後，也可接收 LINE 通知。</p>'+
  '<div class="notice">'+(trial?'試用版僅模擬操作，不會發送真實 LINE 訊息。':'通知由工作怪獸 LINE 官方帳號發送。')+'</div>'+
  controls+
  '<p class="muted">LINE API 已接受不代表收件人已讀；實際送達與額度依 LINE 平台記錄。</p>');
}
const priorLineRender=render;
render=function(){
 priorLineRender();
 if(app.data&&app.tab==='line')wfRenderLinePage();
};
async function wfTrialLineAction(action){
 if(app.mode!=='demo'||app.tab!=='line')return;
 if(action==='refresh'){render();return;}
 if(!['bind','unbind','flush'].includes(action))return;
 if(action==='unbind'&&!confirm('確定解除 LINE 通知綁定？'))return;
 const snapshot=wfTrialRead(),delivery=snapshot.trialLine||structuredClone(wfTrialSetup.line);
 if(action==='flush'){
  if(!['owner','hr'].includes(role()))throw Error('只有企業負責人與人資可發送');
  const count=Math.min(5,delivery.pending);delivery.pending-=count;delivery.sent+=count;
  banner(count?'已模擬發送 '+count+' 筆，未傳送真實 LINE 訊息':'目前沒有待發送通知');
 }else{
  const id=getSelected();if(!id||!snapshot.members.some(m=>m.id===id&&m.status==='active'))throw Error('無法確認員工身分');
  const linked=!!snapshot.employeeTrialLine?.[id],next=action==='bind';
  snapshot.employeeTrialLine={...snapshot.employeeTrialLine,[id]:next};
  if(linked!==next)delivery.linked=Math.max(0,delivery.linked+(next?1:-1));
  banner(next?'已模擬綁定 LINE 帳號':'已模擬解除 LINE 綁定');
 }
 snapshot.trialLine=delivery;wfTrialPersist(snapshot);app.data=snapshot;render();
}
const previousLineTab=setTab;
setTab=function(tab){
 previousLineTab(tab);
 if(tab==='line')void refreshLineStatus();
};
async function loadLineSdk(){
 if(window.liff)return window.liff;
 const script=document.createElement('script');script.src='https://static.line-scdn.net/liff/edge/2/sdk.js';
 script.async=true;
 const promise=new Promise((resolve,reject)=>{
  script.onload=()=>resolve(window.liff);
  script.onerror=()=>reject(Error('無法載入 LINE LIFF SDK'));
 });
 document.head.appendChild(script);
 return await promise;
}
let wfMiniInitPromise=null;
let wfMiniChannelLiffId='';
function wfMiniStartupStatus(key,value){
 const banner=$('wfMiniBanner');if(banner)banner.dataset[key]=value;
}
function wfMiniBanner(message,link=''){
 const block=$('wfMiniBanner');if(!block)return;
 block.hidden=false;$('wfMiniText').textContent=message;
 const btn=$('wfMiniOpen');if(btn){btn.hidden=!link;if(link)btn.href=link;}
}
async function initializeWFMini(){
 if(!wfMiniMode||wfEmployeeMode)return null;
 if(wfMiniInitPromise)return wfMiniInitPromise;
 wfMiniInitPromise=(async()=>{
  wfMiniStartupStatus('startupStage','config');
  const config=await lineEndpoint();
  if(!Object.hasOwn(wfMiniEnvironmentNames,wfMiniEnvironment))throw Error('未知的 MINI App 環境');
  const selected=config.miniEnvironments?.[wfMiniEnvironment];
  if(!selected?.configured||!selected.liffId)throw Error('尚未設定工作怪獸 '+wfMiniEnvironmentNames[wfMiniEnvironment]+' Channel');
  if(!/^[0-9]+-[A-Za-z0-9]+$/.test(selected.liffId))throw Error('MINI App LIFF ID 格式不正確');
  wfMiniChannelLiffId=selected.liffId;
  wfMiniStartupStatus('startupStage','sdk');
  const liff=await loadLineSdk();
  if(!liff)throw Error('LINE SDK 載入失敗');
  // External browsers only show the entry banner. Initializing LIFF here can
  // redirect a deep link to the channel's configured endpoint.
  if(!liff.isInClient()){
   wfMiniStartupStatus('startupStage','complete');
   render();
   return liff;
  }
  wfMiniStartupStatus('startupStage','init');
  await liff.init({liffId:selected.liffId,withLoginOnExternalBrowser:false});
  wfMiniClientReady=liff.isInClient()&&liff.isLoggedIn();
  if(wfMiniClientReady){wfMiniOpenRequestedTab();initializeOrgInvite();}
  wfMiniStartupStatus('startupStage','complete');
  render();
  return liff;
 })();
 return wfMiniInitPromise;
}
// This timer bounds the loading message, not authentication. If LINE
// completes later, only its original in-client and logged-in checks can unlock the app.
async function showWFMiniStartup(){
 const fallback='目前無法開啟 LINE 服務，請從 LINE 重新開啟。';
 const present=(state,text)=>{
  wfMiniStartupStatus('startupState',state);wfMiniBanner(text,wfPublishedMiniUrl);
 };
 present('loading','正在開啟工作怪獸…');
 const timeout=setTimeout(()=>{
  present('timeout',fallback);render();
 },15000);
 try{
  await initializeWFMini();
  if(wfMiniClientReady){wfMiniStartupStatus('startupState','ready');$('wfMiniBanner').hidden=true;}
  else present('external','請在 LINE 內開啟工作怪獸。');
 }catch{
  present('error',fallback);render();
 }finally{
  clearTimeout(timeout);
 }
}
async function connectWorkforceLine(){
 if(app.mode!=='real'||!app.token)throw Error('請先登入企業帳號');
 const config=await lineEndpoint();
 const selectedId=wfMiniMode&&!wfEmployeeMode?config.miniEnvironments?.[wfMiniEnvironment]?.liffId:config.liffId;
 if(!selectedId)throw Error(wfMiniMode?'尚未設定 WF MINI App LIFF ID':'平台尚未提供此人資入口的 LIFF ID');
 const liff=wfMiniMode&&!wfEmployeeMode?await initializeWFMini():await loadLineSdk();
 if(!liff)throw Error('LINE SDK 初始化失敗');
 if(!wfMiniMode||wfEmployeeMode)await liff.init({liffId:selectedId});
 if(!liff.isLoggedIn()){if(wfMiniMode&&!wfEmployeeMode)throw Error('請從 LINE 開啟工作怪獸');liff.login({redirectUri:location.href});return;}
 const idToken=liff.getIDToken();
 if(!idToken)throw Error('LINE 尚未授權 openid 身分，請重新授權');
 // The edge function independently verifies the LINE token and current Supabase employee membership.
 const result=await lineEndpoint({action:'bind',tenant_id:app.tenantId,id_token:idToken,
  channel_type:wfMiniMode&&!wfEmployeeMode?'mini':'login',channel_env:wfMiniMode&&!wfEmployeeMode?wfMiniEnvironment:null});
 if(result.linked){wfMiniMenuContext='';banner('LINE 身分驗證與員工綁定完成');await refreshLineStatus();if(wfMiniMode)void wfSyncMiniMenu();}
}
if(wfMiniMode&&!wfEmployeeMode){void showWFMiniStartup();}
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-line]');if(!b)return;
 if(b.disabled)return;
 b.disabled=true;
 try{
  if(app.mode==='demo'){await wfTrialLineAction(b.dataset.line);return;}
  if(b.dataset.line==='bind')await connectWorkforceLine();
  else if(b.dataset.line==='refresh')await refreshLineStatus();
  else if(b.dataset.line==='unbind'){
   if(confirm('確定解除 LINE 通知綁定？')){
    await lineEndpoint({action:'unbind',tenant_id:app.tenantId});
    banner('已解除 LINE 綁定');await refreshLineStatus();
   }
  }
  else if(b.dataset.line==='flush'){
   if(!['owner','hr'].includes(role()))throw Error('只有企業負責人與人資可發送');
   const result=await lineEndpoint({action:'flush',tenant_id:app.tenantId,limit:5});
   if(!result.queued)throw Error('通知處理未受理');
   banner('已要求處理待發通知，發送結果請以通知統計為準');
   await refreshLineStatus();
  }
 }catch(error){banner(error.message,true);}
 finally{b.disabled=false;}
});



/* HR-SCH-05: company-specific scheduling bounds rather than one-size-fits-all law assumptions. */
extraNames.add('schedule_rules');
const beforeScheduleRules=schedule;
schedule=function(){
 beforeScheduleRules();
 const r=app.data?.scheduleRules||{};
 const canSet=app.mode==='demo'||['owner','hr'].includes(role());
 $('appContent').insertAdjacentHTML('beforeend',
  panel('企業排班休息與工時規則',
   '<div class="bar-row"><span>生效日期</span><strong>'+esc(r.effective_from||'尚未設定')+'</strong></div>'+
   '<div class="bar-row"><span>班間最低休息</span><strong>'+esc(r.min_rest_minutes||0)+' 分鐘</strong></div>'+
   '<div class="bar-row"><span>單班排定時間上限</span><strong>'+esc(r.max_shift_minutes||0)+' 分鐘</strong></div>'+
   '<div class="bar-row"><span>每週排定時間上限</span><strong>'+esc(r.max_week_minutes||0)+' 分鐘</strong></div>'+
   '<div class="notice">填寫 0 表示不限制。排班須符合企業設定及勞動法規。</div>',
   canSet?'<button class="btn small" data-extra="showScheduleRules">設定企業排班規則</button>':''));
};
function showScheduleRulesForm(){
 if(!(app.mode==='demo'||['owner','hr'].includes(role())))throw Error('只有企業負責人或人資可以修改');
 const r=app.data?.scheduleRules||{};
 const rest='min="0" max="1440" step="1"';
 const maxShift=input('max_shift_minutes','number',r.max_shift_minutes??0,'min="0" max="1440" step="1"');
 const maxWeek=input('max_week_minutes','number',r.max_week_minutes??0,'min="0" max="10080" step="1"');
 showExtraForm('企業排班規則','schedule_rules',[
  {name:'effective_from',label:'規則生效日',html:input('effective_from','date',r.effective_from||today())},
  {name:'min_rest_minutes',label:'班間最低休息分鐘（0 不限制）',
   html:input('min_rest_minutes','number',r.min_rest_minutes??0,rest)},
  {name:'max_shift_minutes',label:'單班最大排定分鐘',html:maxShift},
  {name:'max_week_minutes',label:'每週最大排定分鐘',html:maxWeek}
 ],'儲存排班規則');
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra="showScheduleRules"]');if(!b)return;
 try{showScheduleRulesForm();}catch(error){banner(error.message,true);}
});



/* HR-ORG-03: explicitly authorized cross-store support period. */
extraNames.add('assign_branch');
const beforeCrossShopEmployees=employees;
const wfBranchSupportPageSize=100;
let wfBranchSupportPage=null;
employees=function(){
 beforeCrossShopEmployees();
 const canAssign=manager(),source=app.data?.memberBranches||[],scope=wfWorkspaceScope();
 const pageCount=Math.max(1,Math.ceil(source.length/wfBranchSupportPageSize));
 const page=wfBranchSupportPage?.scope===scope&&wfBranchSupportPage.snapshot===app.data
  ?Math.min(wfBranchSupportPage.page,pageCount-1):0;
 const start=page*wfBranchSupportPageSize;
 const rows=source.slice(start,start+wfBranchSupportPageSize).map(a=>tr([
  personLabel(a.member_id),esc(branch(a.branch_id)?.name||'—'),
  esc(a.active_from),esc(a.active_until||'無設定期限')]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('員工跨店支援授權',
   '<div class="notice">只有已經被主管指派支援該門市的在職員工，才能建立跨店班次。職務與排班日期仍須符合企業規則。</div>'+
   table(['員工','獲授權支援的門市','生效日','結束日'],rows)+
   (pageCount>1?'<div class="toolbar" aria-label="跨店授權分頁">'+
    '<button type="button" class="btn small" data-wf-branch-support-step="-1" '+(!page?'disabled':'')+'>上一頁授權</button>'+
    '<span role="status">第 '+(page+1)+'／'+pageCount+' 頁（本次載入 '+source.length+' 筆）</span>'+
    '<button type="button" class="btn small" data-wf-branch-support-step="1" '+(page===pageCount-1?'disabled':'')+'>下一頁授權</button></div>':''),
   canAssign?'<button class="btn small" data-extra="showBranchSupport">新增跨店支援</button>':''));
};
$('appContent').addEventListener('click',e=>{
 const button=e.target.closest('button[data-wf-branch-support-step]');
 if(!button||button.disabled||app.tab!=='employees')return;
 const scope=wfWorkspaceScope(),snapshot=app.data;
 const page=wfBranchSupportPage?.scope===scope&&wfBranchSupportPage.snapshot===snapshot?wfBranchSupportPage.page:0;
 const step=Number(button.dataset.wfBranchSupportStep),next=page+step;
 const total=(snapshot?.memberBranches||[]).length;
 if(![-1,1].includes(step)||next<0||next*wfBranchSupportPageSize>=total)return;
 wfBranchSupportPage={scope,snapshot,page:next};
 render();
 const selector='[data-wf-branch-support-step="'+step+'"]';
 const nextButton=$('appContent').querySelector(selector);
 (nextButton&&!nextButton.disabled?nextButton:$('appContent').querySelector('[data-wf-branch-support-step="'+(-step)+'"]'))?.focus({preventScroll:true});
});
const wfBranchSupportDateError='結束日期不能早於開始日期。';
function wfBranchSupportOptions(){
 const belongs=x=>app.mode==='demo'||x.tenant_id===app.tenantId;
 return {staff:(app.data?.members||[]).filter(m=>belongs(m)&&m.status==='active'),
  branches:(app.data?.branches||[]).filter(belongs)};
}
async function wfConfirmBranchAssignment(rpc,query,tenant,data,stale){
 const expected={tenant_id:tenant,member_id:data.member_id,branch_id:data.branch_id,
  active_from:data.active_from,active_until:data.active_until||null};
 const uncertain=()=>Error('無法確認跨店支援已儲存，請先重新查詢原企業的授權清單，不要直接重送。');
 if(stale())throw uncertain();
 let receipt;
 try{receipt=await rpc('wm_assign_branch',{p_tenant:tenant,p_member:expected.member_id,
  p_branch:expected.branch_id,p_from:expected.active_from,p_until:expected.active_until});}
 catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 if(stale()||typeof receipt?.id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(receipt.id))throw uncertain();
 const params=new URLSearchParams({select:'id,tenant_id,member_id,branch_id,active_from,active_until',
  id:'eq.'+receipt.id,tenant_id:'eq.'+tenant,limit:'2'});
 let rows;
 try{rows=await query('wm_member_branches',params.toString());}catch{throw uncertain();}
 if(stale()||!Array.isArray(rows)||rows.length!==1||rows[0]?.id!==receipt.id||
    Object.entries(expected).some(([key,value])=>rows[0][key]!==value))throw uncertain();
 return receipt;
}
function wfValidateBranchSupport(data){
 if(!manager())throw Error('需要主管權限');
 const {staff,branches}=wfBranchSupportOptions(),{member_id,branch_id,active_from,active_until}=data;
 if(!staff.some(m=>m.id===member_id)||!branches.some(b=>b.id===branch_id))
  throw Error('請重新選擇目前企業的在職員工與支援門市。');
 if(!wfValidWeeklyDate(active_from)||active_until&&!wfValidWeeklyDate(active_until))
  throw Error('請選擇有效的支援日期。');
 if(active_until&&active_until<active_from)throw Error(wfBranchSupportDateError);
}
function showBranchSupportForm(){
 if(!manager())throw Error('需要主管權限');
 const {staff,branches}=wfBranchSupportOptions();
 if(!staff.length||!branches.length)throw Error('目前沒有可指派的在職員工或門市。');
 showExtraForm('指派跨店支援','assign_branch',[
  {name:'member_id',label:'支援員工',html:selectField('member_id',options(staff,m=>m.display_name,getSelected()))},
  {name:'branch_id',label:'支援門市',html:selectField('branch_id',options(branches,b=>b.name))},
  {name:'active_from',label:'開始日期',html:input('active_from','date',today(),'required')},
  {name:'active_until',label:'結束日期（可不填）',
   html:'<input id="active_until" name="active_until" type="date" aria-describedby="wfBranchSupportDateHint">'+
    '<p class="muted" id="wfBranchSupportDateHint" role="status"></p>'}
 ],'儲存跨店授權');
 const from=$('active_from'),until=$('active_until'),hint=$('wfBranchSupportDateHint');
 const validate=()=>{
  until.min=from.value;
  const error=from.value&&until.value&&until.value<from.value?wfBranchSupportDateError:'';
  until.setCustomValidity(error);
  hint.textContent=error;
 };
 for(const element of [from,until])for(const event of ['input','change'])element.addEventListener(event,validate);
 validate();
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra="showBranchSupport"]');if(!b)return;
 try{showBranchSupportForm();}catch(error){banner(error.message,true);}
});



/* Attendance uses only the authenticated direct punch flow. Legacy QR history remains readable. */

/* HR-RPT-02/03/05: privacy-preserving date/employee/department filtering and personal CSV. */
app.attendanceDetail=null;
app.attendanceDetailDraft=null;
let wfAttendanceDetailGeneration=0;
const wfRawReportMaxRows=5000;
// The weekly panel redraws the report tab. Keep unsubmitted detail filters separate
// from verified/downloadable results, and never bring a draft to a different workspace.
function wfAttendanceDetailDraftInScope(){
 const draft=app.attendanceDetailDraft;
 return draft?.scope===wfWorkspaceScope()&&draft.role===role()?draft.values:null;
}
function wfDetailFilterOptions(items,label,selected){
 if(selected&&!items.some(item=>item.id===selected))
  return '<option value="'+esc(selected)+'" selected disabled>原篩選已不可用，請重新選擇</option>'+options(items,label);
 return options(items,label,selected);
}
function wfReportDepartmentOptions(branchId,selected){
 let departments=app.data?.departments||[];
 let label=d=>d.name;
 if(app.mode==='real'&&wfAdminMode){
  departments=departments.filter(d=>d.tenant_id===app.tenantId&&(!branchId||d.branch_id===branchId));
  if(!branchId){
   const duplicates=new Set(),seen=new Set();
   for(const d of departments){
    if(seen.has(d.name))duplicates.add(d.name);
    seen.add(d.name);
   }
   const branches=new Map((app.data?.branches||[]).filter(b=>b.tenant_id===app.tenantId).map(b=>[b.id,b.name]));
   label=d=>duplicates.has(d.name)&&branches.has(d.branch_id)?d.name+' · '+branches.get(d.branch_id):d.name;
  }
 }
 return '<option value="">全部</option>'+wfDetailFilterOptions(departments,label,selected);
}
function wfReportLeaveOptions(through,selected){
 const defaults=new Map([['annual','特休'],['personal','事假'],['sick','病假'],['other','其他假']]);
 const policies=app.data?.leavePolicies||[];
 let items;
 if(app.mode==='real'&&wfAdminMode){
  const asOf=wfValidWeeklyDate(through)?through:today();
  const versions=policies.filter(p=>p.tenant_id===app.tenantId&&p.leave_kind&&typeof p.label==='string'&&
    p.label.trim()&&wfValidWeeklyDate(p.effective_from)).sort((a,b)=>a.effective_from.localeCompare(b.effective_from));
  const known=new Map(defaults),upcoming=new Map();
  for(const policy of versions){
   if(policy.effective_from<=asOf)known.set(policy.leave_kind,policy.label);
   else if(!upcoming.has(policy.leave_kind))upcoming.set(policy.leave_kind,policy.label);
  }
  // A known future policy must not erase the filter for a legacy record of the same kind.
  items=[...new Set([...known.keys(),...upcoming.keys()])].map(id=>({id,
   label:known.get(id)??upcoming.get(id)+'（迄日尚無版本）'}));
 }else{
  const codes=[...new Set([...defaults.keys(),...policies.map(p=>p.leave_kind)].filter(Boolean))];
  items=codes.map(id=>({id,label:kind(id)}));
 }
 return '<option value="">全部已核准假別</option>'+wfDetailFilterOptions(items,item=>item.label,selected);
}
function wfAttendanceDetailInScope(){
 const detail=app.attendanceDetail;
 if(detail?.scope!==wfWorkspaceScope())return null;
 if(detail.mode==='events'&&(detail.rawSnapshot!==app.data||detail.rawRole!==role()))return null;
 return detail;
}
function wfCurrentAttendanceDetail(){
 const detail=wfAttendanceDetailInScope();
 return detail?.generation===wfAttendanceDetailGeneration?detail:null;
}
function wfInvalidateAttendanceDetail(message,mode){
 const generation=++wfAttendanceDetailGeneration,detail=app.attendanceDetail;
 // Keep the last completed filter choices, not its personal data or downloadable snapshot.
 if(detail){const {trialReportPlan:discarded,...filters}=detail;app.attendanceDetail={...filters,rows:[],eventCount:0};}
 if(message){
  $('appContent')?.querySelectorAll('[data-extra="exportAttendanceDetail"],[data-extra="exportAttendanceXlsx"]')
   .forEach(button=>{button.disabled=true;});
  const rows=$('detailResultRows'),label=$('detailResultStatus');
  if(rows)rows.innerHTML=table(wfDetailHeaders(mode||detail?.mode),[]);
  if(label)label.textContent=message;
 }
 return generation;
}
function wfPrepareAttendanceDetailReload(){
 const current=wfAttendanceDetailDraftInScope()||wfAttendanceDetailInScope();
 if(current){
  const {from,to,branchId,departmentId,memberId,jobTitle,mode,leaveKind}=current;
  app.attendanceDetailDraft={scope:wfWorkspaceScope(),role:role(),
   values:{from,to,branchId,departmentId,memberId,jobTitle,mode,leaveKind}};
 }
 wfInvalidateAttendanceDetail('資料重新整理中；請重新查詢後再下載。',current?.mode);
}
function reportCell(v){return '"'+wfCsvCellText(v).replaceAll('"','""')+'"';}
function wfCsvCellText(v){
 const x=String(v??'');return /^\s*[=+\-@]/.test(x)?"'"+x:x;
}
const wfDetailPunchHeaders=['員工編號','員工姓名','職稱','班次開始日','上班時間','下班時間','實際工作分鐘','資料狀態'];
const wfDetailEventFields=[['code','員工編號'],['name','員工姓名'],['job','職稱'],['taipei','打卡時間（台灣）'],
 ['original','原始紀錄時間（含時區）'],['status','事件'],['source','來源']];
const wfDetailEventHeaders=wfDetailEventFields.map(([,label])=>label);
const wfDetailEventKinds=new Set(['IN','OUT','BREAK_START','BREAK_END']);
const wfDetailEventSources=new Map([['web','網頁'],['liff','LINE'],['qr','門市 QR'],['admin_demo','示範']]);
const wfDetailLeaveHeaders=['員工編號','員工姓名','職稱','假別','核准開始','核准結束','查詢區間重疊分鐘'];
const wfDetailCompareHeaders=['員工編號','員工姓名','職稱','台灣起始日','已發布班表區間分鐘','實際打卡分鐘','差異分鐘（打卡－排班）','對照結果'];
function wfDetailHeaders(mode){
 return mode==='events'?wfDetailEventHeaders:mode==='leave'?wfDetailLeaveHeaders:mode==='compare'?wfDetailCompareHeaders:wfDetailPunchHeaders;
}
function wfReportDetailCriteria(){
 const selected=$('detailMode')?.value,mode=['events','leave','compare'].includes(selected)?selected:'punch';
 return {from:$('detailFrom')?.value,to:$('detailTo')?.value,branchId:$('detailBranch')?.value||'',
  departmentId:$('detailDepartment')?.value||'',memberId:$('detailMember')?.value||'',
  jobTitle:$('detailJobTitle')?.value.trim()||'',mode,
  leaveKind:mode==='leave'?$('detailLeaveKind')?.value.trim()||'':''};
}
function wfDetailValues(row,mode){
 if(mode==='events')return [row.code,row.name,row.jobTitle,row.displayAt,row.rawAt,row.event,row.source];
 if(mode==='leave')return [row.code,row.name,row.jobTitle,row.leaveLabel,row.inAt,row.outAt,row.overlapMinutes];
 if(mode==='compare')return [row.code,row.name,row.jobTitle,row.day,row.plannedMinutes,row.observedMinutes,row.deltaMinutes,row.comparisonStatus];
 return [row.code,row.name,row.jobTitle,row.day,row.inAt,row.outAt||'',row.workMinutes,row.incomplete?'未完成':'已配對'];
}
// The preview may adapt its layout; the export still uses the same ordered raw fields.
function wfDetailPreviewTable(mode,rows){
 const values=rows.map(r=>wfDetailValues(r,mode).map(x=>x==null?'—':esc(x)));
 return mode==='events'?wfResponsiveRecordTable('逐筆原始打卡',wfDetailEventFields,values):
  table(wfDetailHeaders(mode),values.map(tr));
}
// Workbook-only OOXML packaging. No external relationships, macros, formulas or ZIP dependencies.
function wfXlsxText(value){
 const text=String(value??'');
 if(text.length>32767)throw Error('欄位超出 Excel 可保存的長度，未產生檔案');
 // SpreadsheetML reserves _xHHHH_; preserve literal occurrences. Use its required CR escape.
 return text.replace(/_(?=x[0-9a-f]{4}_)/gi,'_x005F_')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu,'\uFFFD')
  .replaceAll('\r','_x000D_').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
function wfDetailXlsxParts(rows,mode){
 const ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const packageRel='http://schemas.openxmlformats.org/package/2006/relationships';
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const sht=mode==='schedule'?'排班表':mode==='events'?'原始打卡事件':mode==='leave'?'已核准請假':mode==='compare'?'排班出勤對照':'出勤明細';
 let sheetUnits=0;
 const worksheet=rows.map((row,i)=>{
  const at=i+1;
  const markup='<row r="'+at+'">'+row.map((value,j)=>{
   const address=String.fromCharCode(65+j)+at;
   if(value==null)return '<c r="'+address+'"/>';
   return typeof value==='number'&&Number.isFinite(value)?
    '<c r="'+address+'" t="n"><v>'+value+'</v></c>':
    '<c r="'+address+'" t="inlineStr"><is><t xml:space="preserve">'+wfXlsxText(value)+'</t></is></c>';
  }).join('')+'</row>';
  sheetUnits+=markup.length;if(sheetUnits>8*1024*1024)throw Error('Excel 檔案過大，請縮短查詢期間');
  return markup;
 }).join('');
 return [
  ['[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
   '<Default Extension="xml" ContentType="application/xml"/>'+
   '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
   '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
  ['_rels/.rels','<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml','<workbook xmlns="'+ss+'" xmlns:r="'+rel+'"><sheets><sheet name="'+sht+'" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels','<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
  ['xl/worksheets/sheet1.xml','<worksheet xmlns="'+ss+'"><sheetData>'+worksheet+'</sheetData></worksheet>']
 ].map(([name,contents])=>[name,xml+contents]);
}
function wfDetailXlsxBlob(rows,mode){
 const encoder=new TextEncoder(),files=wfDetailXlsxParts(rows,mode);
 const local=[],central=[];
 let offset=0,directorySize=0;
 for(const [path,contents] of files){
  const name=encoder.encode(path),data=encoder.encode(contents);
  if(offset+data.length>8*1024*1024)throw Error('Excel 檔案過大，請縮短查詢期間');
  let crc=0xFFFFFFFF;
  for(const byte of data){
   crc^=byte;
   for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xEDB88320:0);
  }
  crc=(crc^0xFFFFFFFF)>>>0;
  const entry=new Uint8Array(30+name.length),v=new DataView(entry.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);
  v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);
  v.setUint16(26,name.length,true);entry.set(name,30);
  const dir=new Uint8Array(46+name.length),dv=new DataView(dir.buffer);
  dv.setUint32(0,0x02014b50,true);dv.setUint16(4,20,true);dv.setUint16(6,20,true);dv.setUint16(14,33,true);
  dv.setUint32(16,crc,true);dv.setUint32(20,data.length,true);dv.setUint32(24,data.length,true);
  dv.setUint16(28,name.length,true);dv.setUint32(42,offset,true);dir.set(name,46);
  local.push(entry,data);central.push(dir);offset+=entry.length+data.length;directorySize+=dir.length;
 }
 const end=new Uint8Array(22),ev=new DataView(end.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
 ev.setUint32(12,directorySize,true);ev.setUint32(16,offset,true);
 return new Blob([...local,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function reportDownload(){return wfReportDetailExport('csv');}
function wfReportDetailExport(format){
 const data=wfCurrentAttendanceDetail();
 if(!data)throw Error('請先查詢目前企業的出勤明細');
 if(JSON.stringify(wfReportDetailCriteria())!==data.criteriaKey)throw Error('篩選條件已變更，請先重新查詢');
 const rows=[wfDetailHeaders(data.mode),...data.rows.map(r=>wfDetailValues(r,data.mode))];
 const isExcel=format==='xlsx';
 const blob=isExcel?wfDetailXlsxBlob(rows,data.mode):
  new Blob(['\uFEFF'+rows.map(r=>r.map(v=>typeof v==='number'&&Number.isFinite(v)?'"'+v+'"':reportCell(v)).join(',')).join('\r\n')],
   {type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='workforce-'+(data.mode==='events'?'punch-events':data.mode==='leave'?'approved-leave':data.mode==='compare'?'schedule-attendance-comparison':'attendance')+'-'+data.from+'-'+data.to+(isExcel?'.xlsx':'.csv');
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function attendanceRows(events,from,to,findMember=person,malformedStarts=null,includeBreaks=false,includeWorkSpans=false){
 const rows=[];
 const byMember=new Map();
 for(const p of events){
  if(!byMember.has(p.member_id))byMember.set(p.member_id,[]);
  byMember.get(p.member_id).push(p);
 }
 for(const [memberId,items] of byMember){
  const member=findMember(memberId);if(!member)continue;
  items.sort((a,b)=>Date.parse(a.punched_at)-Date.parse(b.punched_at));
  let started=null,segment=null,minutes=0,breakStart=null,breakMs=0,breakPairs=0,workSpans=[];
  const addWorkedUntil=end=>{
   const a=Date.parse(segment),b=Date.parse(end);
   minutes+=Math.max(0,(b-a)/60000);
   if(includeWorkSpans&&a<b)workSpans.push([a,b]);
  };
  const finish=(last,incomplete)=>{
   if(!started)return;
   if(malformedStarts?.has(memberId+'|'+Date.parse(started)))incomplete=true;
   if(!incomplete&&segment&&last)addWorkedUntil(last);
   const day=taiDay(started);
   if(day>=from&&day<=to)rows.push({
    member_id:memberId,code:member.employee_code,name:member.display_name,jobTitle:member.job_title||'',
    branch_id:member.branch_id,department_id:member.department_id,
    day,inAt:taiStamp(started),outAt:last?taiStamp(last):'',
    workMinutes:incomplete?(malformedStarts===null?0:null):Math.round(minutes),incomplete,
    ...(includeBreaks?{breakMs:!incomplete&&breakPairs>0?breakMs:null}:{}),
    ...(includeWorkSpans?{workSpans:incomplete?[]:workSpans}:{})
   });
   started=null;segment=null;minutes=0;breakStart=null;breakMs=0;breakPairs=0;workSpans=[];
  };
  for(const p of items){
   if(p.kind==='IN'){
    if(started)finish(null,true);
    started=p.punched_at;segment=p.punched_at;minutes=0;
   }else if(p.kind==='BREAK_START'&&started&&segment){
    addWorkedUntil(p.punched_at);
    segment=null;breakStart=Date.parse(p.punched_at);
   }else if(p.kind==='BREAK_END'&&started&&!segment){
    segment=p.punched_at;
    if(breakStart!==null&&Date.parse(segment)>breakStart){breakMs+=Date.parse(segment)-breakStart;breakPairs++;}
    breakStart=null;
   }else if(p.kind==='OUT'&&started){
    finish(p.punched_at,false);
   }
  }
  if(started)finish(null,true);
 }
 return rows.sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code));
}
// Use the same sequence validation for the enterprise detail and the daily comparison.
function wfInspectAttendanceEvents(events){
 const list=events.map(r=>{
  const time=Date.parse(r.punched_at);
  if(!Number.isFinite(time)||!['IN','OUT','BREAK_START','BREAK_END'].includes(r.kind))
   throw Error('原始打卡格式無法確認，未產生工時結果');
  return {...r,punched_at:new Date(time).toISOString(),time};
 }).sort((a,b)=>a.time-b.time||String(a.id).localeCompare(String(b.id)));
 const states=new Map(),problems=[],malformedStarts=new Set();
 const recordProblem=(member,time,sessionStart=false)=>{
  problems.push({member,time});
  if(sessionStart)malformedStarts.add(member+'|'+time);
 };
 for(const r of list){
  const active=states.get(r.member_id);
  if(r.kind==='IN'){
   if(active)recordProblem(r.member_id,active.start,true);
   states.set(r.member_id,{start:r.time,last:r.time,phase:'work',bad:false});
   continue;
  }
  if(!active){recordProblem(r.member_id,r.time);continue;}
  if(r.time<=active.last||r.time-active.start>36*3600000)active.bad=true;
  active.last=r.time;
  if(r.kind==='BREAK_START'){
   if(active.phase!=='work')active.bad=true;
   active.phase='break';
  }else if(r.kind==='BREAK_END'){
   if(active.phase!=='break')active.bad=true;
   active.phase='work';
  }else{
   if(active.bad||active.phase==='break')recordProblem(r.member_id,active.start,true);
   if(r.time-active.start>36*3600000)recordProblem(r.member_id,r.time);
   states.delete(r.member_id);
  }
 }
 for(const [member,state] of states)recordProblem(member,state.start,true);
 return {list,problems,malformedStarts};
}
function wfAdminPairedPunchRows(events,from,to,permitted){
 const {list,malformedStarts}=wfInspectAttendanceEvents(events);
 return attendanceRows(list,from,to,id=>permitted.get(id),malformedStarts);
}
// The public trial's weekly total is a sum of complete sessions, not of whole-day comparisons.
function wfTrialWeeklyPairedRows(events,from,to,permitted){
 const {list,problems,malformedStarts}=wfInspectAttendanceEvents(events);
 const rows=attendanceRows(list,from,to,id=>permitted.get(id),malformedStarts).map(r=>({
  code:r.code,observedMinutes:r.workMinutes,
  comparisonStatus:r.incomplete?'原始打卡不完整':'已配對'
 }));
 // Also mark orphan events (such as a lone OUT) that cannot produce a paired row.
 for(const {member,time} of problems){
  const code=permitted.get(member)?.employee_code,day=taiDay(new Date(time).toISOString());
  if(code&&day>=from&&day<=to)rows.push({code,observedMinutes:null,comparisonStatus:'原始打卡不完整'});
 }
 return rows;
}
// This diagnostic uses only approved, visible trial requests. Reasons and attachments never enter the report.
function wfTrialApprovedLeaveForComparison(data,tenant,permitted){
 const byMember=new Map();
 if(!tenant||data?.tenant?.id!==tenant)return byMember;
 const timestamp=value=>typeof value==='string'&&
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&
  wfValidWeeklyDate(value.slice(0,10))?Date.parse(value):NaN;
 for(const row of data.requests||[]){
  if(row.tenant_id!==tenant||permitted.get(row.member_id)?.tenant_id!==tenant||row.kind!=='leave'||row.status!=='approved')continue;
  const from=timestamp(row.starts_at),to=timestamp(row.ends_at);
  if(!Number.isFinite(from)||!Number.isFinite(to)||from>=to)continue;
  if(!byMember.has(row.member_id))byMember.set(row.member_id,[]);
  byMember.get(row.member_id).push({from,to});
 }
 return byMember;
}
function wfTrialCompareWorkAgainstLeave(work,leave){
 const results=[];
 for(const {from,to} of leave){
  for(const [a,b] of work){
   const start=Math.max(a,from),end=Math.min(b,to);
   if(start<end)results.push({start,end,leaveFrom:from,leaveTo:to});
  }
 }
 return results.sort((a,b)=>a.start-b.start||a.end-b.end||a.leaveFrom-b.leaveFrom);
}
function wfCompareReportRows(events,shifts,from,to,permitted,trialBreakReview=false,trialLeave=null){
 // Never present a conflict from mixed-tenant punches, even if a trial record was malformed.
 const checkTrialLeave=trialLeave?.byMember?.size>0&&events.every(event=>event.tenant_id===trialLeave.tenant);
 const key=(id,day)=>id+'|'+day;
 const daily=new Map();
 const get=(id,day)=>{
  if(day<from||day>to)return null;
  const m=permitted.get(id);
  if(!m)throw Error('出勤對照的人員不符合查詢範圍');
  const k=key(id,day);
  if(!daily.has(k))daily.set(k,{day,code:m.employee_code,name:m.display_name,jobTitle:m.job_title||'',
   planned:[],observed:[],unpaired:false,...(trialBreakReview?{breakPlan:[],breakActual:[]}:{}),
   ...(checkTrialLeave?{member:id,workSpans:[]}:{})});
  return daily.get(k);
 };
 const planned=shifts.map(s=>{
  const start=Date.parse(s.starts_at),end=Date.parse(s.ends_at);
  if(s.status!=='published'||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)
   throw Error('已發布班次時間無法確認，未產生對照');
  return {member:s.member_id,start,end,day:taiDay(new Date(start).toISOString()),
   ...(trialBreakReview?{breakMinutes:wfTrialPlannedBreakMinutes(s)}:{})};
 }).sort((a,b)=>a.start-b.start||a.end-b.end);
 const lastPlan=new Map();
 for(const span of planned){
  const prior=lastPlan.get(span.member);
  if(prior&&prior.day!==span.day&&prior.end>span.start)
   throw Error('同一員工的跨日已發布班次互相重疊，未產生對照');
  lastPlan.set(span.member,{day:span.day,end:prior?Math.max(prior.end,span.end):span.end});
  const row=get(span.member,span.day);
  row?.planned.push([span.start,span.end]);
  if(row&&trialBreakReview)row.breakPlan.push({value:span.breakMinutes,overlap:!!prior&&prior.end>span.start});
 }
 const {list,problems}=wfInspectAttendanceEvents(events);
 // A damaged session or orphan event must also invalidate the corresponding day's comparison.
 for(const {member,time} of problems){
  const day=get(member,taiDay(new Date(time).toISOString()));
  if(day)day.unpaired=true;
 }
 for(const parsed of attendanceRows(list,from,to,id=>permitted.get(id),null,trialBreakReview,checkTrialLeave)){
  const row=get(parsed.member_id,parsed.day);
  if(parsed.incomplete)row.unpaired=true;
  else{
   row.observed.push(parsed.workMinutes);
   if(checkTrialLeave)row.workSpans.push(...parsed.workSpans);
   if(trialBreakReview&&parsed.breakMs!==null)row.breakActual.push(parsed.breakMs);
  }
 }
 const unionMinutes=spans=>{
  if(!spans.length)return null;
  let first=null,end=null,total=0;
  for(const [a,b] of spans.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
   if(first===null){first=a;end=b;}
   else if(a<=end)end=Math.max(end,b);
   else{total+=end-first;first=a;end=b;}
  }
  return Math.round((total+end-first)/60000);
 };
 return [...daily.values()].map(d=>{
  const plannedMinutes=unionMinutes(d.planned);
  const observedMinutes=!d.unpaired&&d.observed.length?d.observed.reduce((sum,m)=>sum+m,0):null;
  const comparable=plannedMinutes!==null&&observedMinutes!==null;
  const plannedBreak=trialBreakReview&&d.breakPlan.length&&d.breakPlan.every(x=>x.value!==null&&!x.overlap)?
   d.breakPlan.reduce((sum,x)=>sum+x.value,0):null;
  const recordedBreak=trialBreakReview&&!d.unpaired&&d.breakActual.length?
   Math.round(d.breakActual.reduce((sum,n)=>sum+n,0)/60000):null;
  return {code:d.code,name:d.name,jobTitle:d.jobTitle,day:d.day,plannedMinutes,observedMinutes,
   ...(trialBreakReview?{plannedBreak,recordedBreak,breakIncomplete:d.unpaired}:{}),
   ...(checkTrialLeave&&!d.unpaired?{trialLeaveOverlap:wfTrialCompareWorkAgainstLeave(d.workSpans,trialLeave.byMember.get(d.member)||[])}:{}),
   deltaMinutes:comparable?observedMinutes-plannedMinutes:null,
   comparisonStatus:d.unpaired?'原始打卡不完整':comparable?'已配對可比較':plannedMinutes===null?'無已發布排班':'無原始打卡'};
 }).sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code));
}
async function wfReadCompletePunchReport(table,filters,tenant,check,maximum){
 const countParams=new URLSearchParams(filters);
 countParams.set('tenant_id','eq.'+tenant);
 countParams.set('select','id');countParams.set('limit','1');
 countParams.delete('order');
 const count=async()=>{
  check();
  const n=await call('/rest/v1/'+table+'?'+countParams,'HEAD',null,app.token);
  check();
  if(!Number.isSafeInteger(n)||n<0||n>maximum)throw Error('原始打卡的查詢範圍無法確認或合計超過 5,000 筆，請縮小查詢範圍');
  return n;
 };
 const before=await count();
 const rows=before?await wfReadTenantKeyset(table,filters,tenant,check,'原始打卡明細',maximum):[];
 if(rows.length!==before||await count()!==before)throw Error('原始打卡來源不完整或已變更，請重新查詢');
 return rows;
}
function wfRawPunchRows(events,permitted){
 return events.map(r=>{
  const time=Date.parse(r.punched_at),m=permitted.get(r.member_id);
  if(!m||!Number.isFinite(time)||!wfDetailEventKinds.has(r.kind)||!wfDetailEventSources.has(r.source))
   throw Error('原始打卡格式無法確認，未產生明細');
  // Preserve the returned database timestamp, including its offset and sub-millisecond precision.
  return {id:r.id,time,code:m.employee_code,name:m.display_name,jobTitle:m.job_title||'',
   displayAt:taiStamp(r.punched_at),rawAt:r.punched_at,event:kind(r.kind),source:wfDetailEventSources.get(r.source)};
 }).sort((a,b)=>a.time-b.time||a.rawAt.localeCompare(b.rawAt)||String(a.id).localeCompare(String(b.id)));
}
async function runAttendanceDetail(){
 const expected=wfAttendanceDetailGeneration+1;
 try{return await wfRunAttendanceQuery();}
 catch(error){
  if(wfAdminMode&&(expected!==wfAttendanceDetailGeneration||app.tab!=='reports'))return;
  if(expected===wfAttendanceDetailGeneration&&app.tab==='reports'){
   const status=$('detailResultStatus');
   if(status)status.textContent='查詢失敗。未顯示或匯出舊資料，請重試。';
  }
  throw error;
 }
}
async function wfRunAttendanceQuery(weekly=null){
 const scope=wfWorkspaceScope(),tenant=app.tenantId,userId=app.user?.id,mode=app.mode;
 const criteria=weekly?{from:weekly.from,to:weekly.to,branchId:'',departmentId:'',memberId:'',jobTitle:'',mode:'weekly',leaveKind:''}:wfReportDetailCriteria(),
  criteriaKey=JSON.stringify(criteria);
 const {from,to,branchId,departmentId,memberId,jobTitle,mode:reportMode,leaveKind}=criteria;
 const isRaw=reportMode==='events',previewData=app.data;
 const generation=weekly?null:wfInvalidateAttendanceDetail('正在查詢明細；查詢完成前不能下載。',reportMode),
  rawRole=isRaw?role():null;
 const assertScope=()=>{
  if(scope!==wfWorkspaceScope()||(!weekly&&generation!==wfAttendanceDetailGeneration)||
     (isRaw&&(app.tab!=='reports'||previewData!==app.data||rawRole!==role())))
   throw Error('企業、報表頁、篩選條件或登入身分已變更，取消明細查詢');
 };
 const assertCriteria=()=>{if(weekly)return weekly.check();if(JSON.stringify(wfReportDetailCriteria())!==criteriaKey)
  throw Error('篩選條件已變更，請重新查詢');};
 const appliedFilters=['detailBranch','detailDepartment','detailMember',...(reportMode==='leave'?['detailLeaveKind']:[])];
 if(!weekly&&appliedFilters.some(id=>$(id)?.selectedOptions?.[0]?.disabled))
  throw Error('原篩選條件已不可用，請重新選擇');
 if(!from||!to||to<from||dayAdd(from,30)<to)throw Error('查詢日期必須在連續 31 日內');
 if(jobTitle.length>80||leaveKind.length>48)throw Error('職稱或假別超過查詢長度');
 const isLeave=reportMode==='leave',compare=reportMode==='compare',extended=compare||weekly,ownOnly=mode!=='demo'&&!manager();
 const startMs=Date.parse(from+'T00:00:00+08:00'),endMs=Date.parse(dayAdd(to,1)+'T00:00:00+08:00');
 const branchDeptMember=(m)=>(!wfIsEmployeeTrial()||m.id===getSelected())&&(!branchId||m.branch_id===branchId)&&(!departmentId||m.department_id===departmentId)&&
  (!memberId||m.id===memberId)&&(!jobTitle||m.job_title===jobTitle)&&(!ownOnly||m.user_id===userId);
 const checkRaw=()=>{assertScope();assertCriteria();};
 const readPages=async(table,filters,label,maximum=wfRawReportMaxRows)=>{
  if(isRaw)return wfReadCompletePunchReport(table,filters,tenant,checkRaw,maximum);
  if(weekly)return wfReadTenantKeyset(table,filters,tenant,()=>{assertScope();assertCriteria();},'七日工時');
  const count=500,seen=new Set(),rows=[];
  for(let offset=0;offset<=5000;offset+=count){
   assertScope();assertCriteria();
   const params=new URLSearchParams(filters);
   params.set('tenant_id','eq.'+tenant);
   params.set('limit',count);params.set('offset',offset);
   const chunk=await query(table,params.toString());
   assertScope();assertCriteria();
   if(!Array.isArray(chunk)||chunk.length>count)throw Error(label+'回應不完整，請重新查詢');
   for(const r of chunk){
    if(!r.id||r.tenant_id!==tenant||seen.has(r.id))throw Error(label+'查詢時有資料異動，請重新查詢');
    seen.add(r.id);rows.push(r);
   }
   if(rows.length>5000)throw Error(label+'超過 5,000 筆，請縮小查詢範圍');
   if(chunk.length<count)return rows;
  }
  throw Error(label+'查詢範圍過大，請縮小範圍');
 };
 const datePredicate=(r)=>r.kind==='leave'&&r.status==='approved'&&(!leaveKind||r.leave_kind===leaveKind)&&
   Date.parse(r.starts_at)<endMs&&Date.parse(r.ends_at)>startMs;
 const inRawRange=r=>Number.isFinite(Date.parse(r.punched_at))&&Date.parse(r.punched_at)>=startMs&&Date.parse(r.punched_at)<endMs;
 let entries=[],people=[],published=[],rawOwn=null;
 if(mode==='demo'){
  entries=isLeave?(previewData?.requests||[]).filter(datePredicate):[...(previewData?.punches||[])];
  if(isRaw)entries=entries.filter(inRawRange);
  people=(previewData?.members||[]).filter(branchDeptMember);
  if(compare)published=(previewData?.shifts||[]).filter(s=>s.status==='published'&&people.some(m=>m.id===s.member_id));
 }else{
  if(ownOnly&&!userId)throw Error('無法確認員工身分');
  if(isRaw){
   if(!app.token||!userId)throw Error('請先登入有效的企業帳號');
   rawOwn=await wfVerifyScopedScheduleRole(tenant,userId,rawRole,checkRaw,'原始打卡');
  }
  const memberFilter={select:'id,tenant_id,user_id,employee_code,display_name,branch_id,department_id,job_title',order:'id.asc'};
  if(memberId)memberFilter.id='eq.'+memberId;
  if(branchId)memberFilter.branch_id='eq.'+branchId;
  if(departmentId)memberFilter.department_id='eq.'+departmentId;
  if(jobTitle)memberFilter.job_title='eq.'+jobTitle;
  if(ownOnly)memberFilter.user_id='eq.'+userId;
  people=await readPages('wm_members',memberFilter,'員工');
  if(isRaw&&people.some(m=>!branchDeptMember(m)||(ownOnly&&m.id!==rawOwn.id)))
   throw Error('原始打卡的人員回應超出查詢範圍，請重新查詢');
  people=people.filter(branchDeptMember);
  if(people.some(m=>!/^[a-z0-9-]+$/i.test(m.id)))throw Error('無法確認員工範圍，請重新查詢');
  const eventsFilter=isLeave?{select:'id,tenant_id,member_id,kind,status,leave_kind,leave_policy_id,starts_at,ends_at',
   kind:'eq.leave',status:'eq.approved',starts_at:'lt.'+new Date(endMs).toISOString(),
   ends_at:'gt.'+new Date(startMs).toISOString(),order:'starts_at.asc,id.asc'}:
   {select:'tenant_id,member_id,kind,punched_at,id'+(isRaw?',source':''),
    punched_at:'gte.'+new Date(isRaw?startMs:Date.parse(dayAdd(from,extended?-2:-1)+'T00:00:00+08:00')).toISOString(),
    order:'punched_at.asc,id.asc'};
  if(isLeave&&leaveKind)eventsFilter.leave_kind='eq.'+leaveKind;
  const params=new URLSearchParams(eventsFilter);
  if(!isLeave)params.append('punched_at','lt.'+new Date(isRaw?endMs:Date.parse(dayAdd(to,extended?3:2)+'T00:00:00+08:00')).toISOString());
  // Only fetch events for the already filtered, RLS-visible employee IDs. Bound the
  // IN URL size and require the entire scoped result or fail without a partial export.
  for(let offset=0;offset<people.length;offset+=50){
   const ids=people.slice(offset,offset+50).map(row=>row.id),allowed=new Set(ids);
   params.set('member_id','in.('+ids.join(',')+')');
   const batch=await readPages(isLeave?'wm_requests':'wm_punches',params,isLeave?'核准請假':'打卡事件',
    isRaw?wfRawReportMaxRows-entries.length:undefined);
   if(batch.some(r=>!allowed.has(r.member_id)))throw Error('明細回應超出員工範圍，請重新查詢');
   if(isRaw&&batch.some(r=>!inRawRange(r)))throw Error('打卡事件超出所選期間，未產生原始明細');
   if(weekly&&batch.some(r=>!Number.isFinite(Date.parse(r.punched_at))||
    Date.parse(r.punched_at)<Date.parse(params.get('punched_at').slice(4))||
    Date.parse(r.punched_at)>=Date.parse(params.getAll('punched_at')[1].slice(3))))
    throw Error('打卡事件超出所選期間，未產生週報');
   entries.push(...batch);
   if(entries.length>5000)throw Error(weekly?'打卡事件超過 5,000 筆，未產生七日工時，請改用明細篩選':'明細超過 5,000 筆，請縮小查詢範圍');
   if(compare){
    const filters=new URLSearchParams({select:'id,tenant_id,member_id,status,starts_at,ends_at',status:'eq.published',
     member_id:'in.('+ids.join(',')+')',order:'starts_at.asc,id.asc'});
    // Read overlapping plans to detect conflicts crossing the view's first midnight.
    // The report still attributes each whole interval to its Taiwan start date.
    filters.set('ends_at','gt.'+new Date(startMs).toISOString());
    filters.set('starts_at','lt.'+new Date(endMs).toISOString());
    const plan=await readPages('wm_shifts',filters,'已發布班次');
    if(plan.some(s=>!allowed.has(s.member_id)||s.status!=='published'||
      Date.parse(s.ends_at)<=startMs||Date.parse(s.starts_at)>=endMs))throw Error('已發布班表不符合查詢範圍');
    published.push(...plan);
    if(published.length>5000)throw Error('已發布班次超過 5,000 筆，請縮小查詢範圍');
   }
  }
  if(isLeave)entries=entries.filter(datePredicate);
  if(isRaw&&(await wfVerifyScopedScheduleRole(tenant,userId,rawRole,checkRaw,'原始打卡')).id!==rawOwn.id)
   throw Error('原始打卡的查閱身分已變更，請重新查詢');
 }
 const permitted=new Map(people.map(m=>[m.id,m]));
 entries=entries.filter(r=>permitted.has(r.member_id));
 const leaveLabels=new Map((previewData?.leavePolicies||[]).map(p=>[p.id,p.label]));
 const trialLeave=mode==='demo'&&compare?{tenant,byMember:wfTrialApprovedLeaveForComparison(previewData,tenant,permitted)}:null;
 const rows=isLeave?entries.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id)).map(r=>{
  const m=permitted.get(r.member_id);
  const overlapMinutes=Math.round((Math.min(Date.parse(r.ends_at),endMs)-Math.max(Date.parse(r.starts_at),startMs))/60000);
  return {code:m.employee_code,name:m.display_name,jobTitle:m.job_title||'',leaveLabel:leaveLabels.get(r.leave_policy_id)||wfLeaveRecordLabel(r),
   inAt:taiStamp(r.starts_at),outAt:taiStamp(r.ends_at),overlapMinutes};
 }):isRaw?wfRawPunchRows(entries,permitted):weekly&&mode==='demo'?wfTrialWeeklyPairedRows(entries,from,to,permitted):
  extended?wfCompareReportRows(entries,published,from,to,permitted,mode==='demo'&&compare,trialLeave):
  mode==='real'&&wfAdminMode?wfAdminPairedPunchRows(entries,from,to,permitted):attendanceRows(entries,from,to,id=>permitted.get(id));
 assertScope();assertCriteria();
 if(weekly)return {people,entries,rows};
 // Padded punches still pair across midnight; the displayed count is only the selected dates.
 const trialMember=compare&&wfIsEmployeeTrial()?wfTrialActor(previewData):null;
 const trialReportPlan=trialMember?{member:trialMember.id,days:Object.fromEntries(rows.map(row=>[
  row.day,wfTrialReportPlanSlots({...previewData,shifts:published},trialMember,row.day)
 ]).filter(([,slots])=>slots.length))}:null;
 const trialCorrectionAudit=mode==='demo'&&compare&&(wfIsEmployeeTrial()||wfAdminMode)?
  wfTrialCorrectionAuditRows(previewData,tenant,permitted,startMs,endMs,branchId):null;
 app.attendanceDetail={...criteria,scope,criteriaKey,rows,eventCount:isLeave?entries.length:entries.filter(inRawRange).length,generation,
  ...(isRaw?{rawRole,rawSnapshot:previewData}:{}),...(trialReportPlan?{trialReportPlan}:{}),
  ...(trialCorrectionAudit?{trialCorrectionAudit}:{})};
 app.attendanceDetailDraft=null;
 render();
}
// Employee-trial drill-down: the report groups by Taipei start date, not the day the shift ends.
function wfTrialReportPlanSlots(data,member,day){
 const tenant=data?.tenant?.id;
 if(!tenant||member?.status!=='active'||member.tenant_id!==tenant||!member.id||!wfSharedWeekFromDate(day))return [];
 const sites=new Map((data.branches||[]).filter(x=>x.tenant_id===tenant).map(x=>[x.id,x.name]));
 return (data.shifts||[]).filter(s=>s.tenant_id===tenant&&s.member_id===member.id&&s.status==='published'&&
  Number.isFinite(Date.parse(s.starts_at))&&Date.parse(s.ends_at)>Date.parse(s.starts_at)&&taiDay(s.starts_at)===day)
  .map(s=>({id:s.id,branch:s.branch_id,site:sites.get(s.branch_id)||'門市未確認',start:s.starts_at,end:s.ends_at}))
  .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||String(a.id).localeCompare(String(b.id)));
}
function wfTrialReportPlanPanel(detail){
 const plan=detail?.trialReportPlan;
 if(!plan||!Object.keys(plan.days).length||plan.member!==wfTrialEmployee()?.id)return '';
 return '<div class="notice" data-wf-trial-report-plan><p>核對本人已發布班次（唯讀）</p><p>按台灣班次起日選擇；跨夜班仍顯示完整結束日期。</p>'+
  '<div class="flex">'+Object.keys(plan.days).map(day=>'<button type="button" class="btn small" data-wf-trial-report-plan-day="'+esc(day)+'">查看 '+esc(day)+' 班次</button>').join('')+'</div></div>';
}
function wfTrialReadReportPlan(day){
 if(!wfIsEmployeeTrial()||app.tab!=='reports'||app.busy||!wfSharedWeekFromDate(day))return null;
 const detail=wfCurrentAttendanceDetail(),report=detail?.trialReportPlan,own=wfTrialEmployee();
 if(detail?.mode!=='compare'||!own||report?.member!==own.id||!report.days||!Object.hasOwn(report.days,day)||
    JSON.stringify(wfReportDetailCriteria())!==detail.criteriaKey)return null;
 const current=wfTrialRead(),member=wfTrialActor(current),slots=wfTrialReportPlanSlots(current,member,day);
 if(current.tenant?.id!==app.tenantId||member?.id!==own.id||!slots.length||JSON.stringify(slots)!==JSON.stringify(report.days[day]))return null;
 return slots;
}
function wfTrialOpenReportPlan(day,jump=false){
 const slots=wfTrialReadReportPlan(day);
 if(!slots){
  if(jump)closeModal();
  const message='班表或報表條件已變更，請重新查詢出勤明細。';
  wfInvalidateAttendanceDetail(message,'compare');
  $('appContent').querySelector('[data-extra="runAttendanceDetail"]')?.focus({preventScroll:true});
  banner(message,true);return;
 }
 if(jump){
  closeModal();wfSelectEmployeeSchedule('mine');app.date=day;setTab('schedule');
  wfFocusEmployeeScheduleTab('mine');void reload(true);return;
 }
 const fields=[['branch','門市'],['start','台灣開始時間'],['end','台灣結束時間']];
 const rows=slots.map(s=>[esc(s.site),esc(taiStamp(s.start)),esc(taiStamp(s.end))]);
 openModal(day+'｜本人已發布班次',
  '<p class="muted">這是工作排定，不是實際打卡或補卡紀錄。</p>'+wfResponsiveRecordTable('本人已發布班次',fields,rows)+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">回到出勤明細</button>'+
  '<button type="button" class="btn primary" data-wf-trial-report-plan-jump="'+esc(day)+'">開啟該週我的班表</button></div>');
}
function wfTrialCorrectionAuditRows(data,tenant,permitted,begin,end,branchId){
 if(!tenant||data?.tenant?.id!==tenant||!data.tenant.is_demo||!(begin<end))return [];
 const requests=new Map(),audits=new Map();
 const unique=(map,id,value)=>map.set(id,map.has(id)?null:value);
 for(const r of data.requests||[])
  if(r.tenant_id===tenant&&r.kind==='correction'&&r.id)unique(requests,r.id,r);
 for(const a of data.corrections||[])
  if(a.tenant_id===tenant&&a.trial_revision===true&&a.request_id)unique(audits,a.request_id,a);
 const members=new Map((data.members||[]).filter(m=>m.tenant_id===tenant).map(m=>[m.id,m]));
 const branches=new Map((data.branches||[]).filter(b=>b.tenant_id===tenant).map(b=>[b.id,b.name]));
 return [...audits.values()].filter(a=>{
  if(!a?.id||a.version!==1||!wfTrialCorrectionTypes.has(a.type))return false;
  const r=requests.get(a.request_id),m=permitted.get(a.member_id),reviewer=members.get(a.approved_by);
  const starts=Date.parse(a.starts_at),ends=Date.parse(a.ends_at);
  const origin=r?.trial_anomaly_origin;
  if(!m||m.tenant_id!==tenant||!reviewer||!r||r.status!=='approved'||r.member_id!==a.member_id||
     r.decided_by!==a.approved_by||r.decided_at!==a.approved_at||!Number.isFinite(Date.parse(a.approved_at))||
     r.starts_at!==a.starts_at||r.ends_at!==a.ends_at||wfTrialStoredCorrectionType(r)!==a.type||
     a.original_case_id&&(a.original_case_id!==r.trial_anomaly_id||origin&&origin.case_id!==a.original_case_id)||
     a.scheduled_branch_id&&(!a.original_case_id||!branches.has(a.scheduled_branch_id)||origin&&origin.branch_id!==a.scheduled_branch_id))return false;
  return starts<ends&&starts<end&&ends>begin&&(!branchId||a.scheduled_branch_id===branchId);
 }).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id)).map(a=>({
    id:a.id,requestId:a.request_id,type:a.type,member:permitted.get(a.member_id).display_name,
    reviewer:members.get(a.approved_by).display_name,site:branches.get(a.scheduled_branch_id)||'未確認原班次門市',
    from:a.starts_at,to:a.ends_at,approvedAt:a.approved_at,version:a.version
 }));
}
function wfTrialCorrectionAuditPanel(detail){
 const rows=detail?.trialCorrectionAudit;
 if(!rows?.length)return '';
 const title='已核准補卡的獨立紀錄（試用）';
 return '<section class="notice" data-wf-trial-correction-audit aria-label="'+title+'"><h3>'+title+'</h3>'+
  '<p>依補卡時段與所選台灣日期的重疊列出。這裡只有獨立簽核紀錄，不補寫原始打卡、不改工時或月結；門市是原異常班次，不表示實際打卡地點。</p>'+
  wfResponsiveRecordTable(title,[['member','員工'],['type','補卡類型'],['period','申請時段（台灣）'],['site','原班次門市'],
   ['approved','核准時間（台灣）'],['reviewer','核准主管'],['version','版本']],rows.map(row=>[
   esc(row.member),esc(row.type),wfRequestPeriodCell({starts_at:row.from,ends_at:row.to}),esc(row.site),
   esc(taiStamp(row.approvedAt)),esc(row.reviewer),'第 '+esc(row.version)+' 版']))+'</section>';
}
function wfTrialAttendanceLeaveOverlapPreview(rows){
 const conflicts=rows.flatMap(row=>(row.trialLeaveOverlap||[]).map(x=>[row,x]));
 if(!conflicts.length)return '';
 const heading='出勤與已核准請假重疊（試用）',period=(a,b)=>taiStamp(new Date(a).toISOString())+' ～ '+taiStamp(new Date(b).toISOString());
 return '<section class="notice warning" data-wf-trial-attendance-leave-overlap aria-label="'+esc(heading)+'"><h3>'+esc(heading)+'</h3>'+
  '<p>同一位員工有實際配對工作區間落在已核准請假內，請核對原始打卡與假單。休息不計入；僅提示，不改工時、假單或薪資。</p>'+
  wfResponsiveRecordTable(heading,[['worker','員工'],['overlap','實際重疊時段（台灣）'],['leave','已核准請假時段（台灣）']],
   conflicts.map(([r,x])=>[esc(r.code+' · '+r.name),esc(period(x.start,x.end)),esc(period(x.leaveFrom,x.leaveTo))]))+'</section>';
}
function wfTrialBreakReviewPreview(rows){
 const fields=[['name','員工'],['date','台灣班次起日'],['plan','班型預排休息'],['actual','打卡配對休息'],['status','核對提示']];
 const duration=min=>min===null?'—':min+' 分鐘';
 return panel('休息核對（公開試用）',
  '<p class="muted">預排只取已發布時保留的班型分鐘；實際只計同一班段內可配對的休息打卡。缺資料不視為 0，不回填打卡或判定休息法規／薪資。</p>'+
  wfResponsiveRecordTable('休息核對（公開試用）',fields,rows.map(r=>[
   esc(r.name),esc(r.day),esc(duration(r.plannedBreak)),esc(duration(r.recordedBreak)),
   r.breakIncomplete?'原始打卡不完整':r.plannedBreak===null?'沒有可確認的預排休息':r.recordedBreak===null?'沒有可配對的休息打卡':
   r.recordedBreak<r.plannedBreak?'打卡休息少於預排，請核對':r.recordedBreak>r.plannedBreak?'打卡休息多於預排，請核對':'打卡休息分鐘與預排一致'
  ])));
}
const beforeAttendanceReport=reports;
reports=function(){
 beforeAttendanceReport();
 const me=app.mode==='demo'||manager()?app.data.members||[]:
  (app.data.members||[]).filter(m=>m.user_id===app.user?.id);
 const d=wfCurrentAttendanceDetail(),saved=wfAttendanceDetailDraftInScope()||wfAttendanceDetailInScope(),rows=d?.rows||[],
  isLeave=saved?.mode==='leave',compare=saved?.mode==='compare',isRaw=saved?.mode==='events';
 const jobs=[...new Set(me.map(m=>m.job_title).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-TW'));
 const dates='<div class="toolbar">'+
  '<div class="field"><label for="detailFrom">起日</label><input type="date" id="detailFrom" value="'+esc(saved?.from??dayAdd(today(),-7))+'"></div>'+
  '<div class="field"><label for="detailTo">迄日</label><input type="date" id="detailTo" value="'+esc(saved?.to??today())+'"></div>'+
  '<div class="field"><label for="detailBranch">分店</label><select id="detailBranch"><option value="">全部</option>'+
  wfDetailFilterOptions(app.data.branches||[],x=>x.name,saved?.branchId)+'</select></div>'+
  '<div class="field"><label for="detailDepartment">部門</label><select id="detailDepartment">'+
  wfReportDepartmentOptions(saved?.branchId,saved?.departmentId)+'</select>'+
  (app.mode==='real'&&wfAdminMode?'<span class="muted">部門依所選分店列出；換店後請確認原部門。</span>':'')+'</div>'+
  '<div class="field"><label for="detailMember">員工</label><select id="detailMember"><option value="">全部</option>'+
  wfDetailFilterOptions(me,x=>x.display_name,saved?.memberId)+'</select></div>'+
  '<div class="field"><label for="detailJobTitle">職稱</label><input id="detailJobTitle" maxlength="80" list="detailJobTitles" placeholder="全部職稱" value="'+esc(saved?.jobTitle||'')+'">'+
  '<datalist id="detailJobTitles">'+jobs.map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist></div>'+
  '<div class="field"><label for="detailMode">明細種類</label><select id="detailMode"><option value="punch">打卡配對工時</option>'+
  '<option value="events" '+(isRaw?'selected':'')+'>逐筆原始打卡</option>'+
  '<option value="leave" '+(isLeave?'selected':'')+'>已核准請假</option>'+
  '<option value="compare" '+(compare?'selected':'')+'>排班與原始出勤對照</option></select></div>'+
  '<div class="field" id="detailLeaveField" '+(isLeave?'':'hidden')+'><label for="detailLeaveKind">假別</label>'+
  '<select id="detailLeaveKind">'+wfReportLeaveOptions(saved?.to,saved?.leaveKind)+'</select>'+
  (app.mode==='real'&&wfAdminMode?'<span class="muted">選項名稱依查詢迄日；明細沿用假單原版本。</span>':'')+'</div></div>'+
  '<div class="flex"><button class="btn primary" data-extra="runAttendanceDetail">查詢出勤明細</button>'+
  (wfAdminMode&&(app.mode==='demo'||['owner','hr'].includes(role()))?'<button type="button" class="btn" data-extra="resetAttendanceDetail">重設篩選條件</button>':'')+
  '<button class="btn" data-extra="exportAttendanceDetail" '+(!d?'disabled':'')+'>下載明細 CSV</button>'+
  '<button class="btn" data-extra="exportAttendanceXlsx" '+(!d?'disabled':'')+'>下載明細 Excel (.xlsx)</button></div>';
 const countLabel=isRaw?'原始打卡 '+rows.length+' 筆。包含未配對事件；按事件的台灣日期查詢，不套用補卡或推算工時。'+
  (app.mode==='demo'?' 試用版只顯示現有試用版紀錄。':''):isLeave?'已核准請假 '+rows.length+' 筆。顯示與查詢期間重疊的時間，不等於扣除假額。':
  compare?'已產生 '+rows.length+' 筆排班出勤對照。按台灣起始日歸類（跨夜不切割）；排班區間未扣預排休息，觀察分鐘已扣配對休息。'+(app.mode==='demo'?'分鐘未套用請假或補卡更正。':'不含請假或補卡更正。')+'缺資料顯示 —（匯出留空），不是 0；不代表法定薪資工時。':
  app.mode==='real'&&wfAdminMode?'班段 '+rows.length+' 筆，其中 '+rows.filter(row=>row.incomplete).length+
  ' 筆不完整。工時無法確認時顯示 —，下載留空。未配對的單筆事件可切換「逐筆原始打卡」查看。':
  '範圍內打卡事件 '+(d?.eventCount||0)+' 筆，配對 '+rows.length+' 筆。休息時段從工作分鐘扣除；不代表正式法定薪資工時。';
 $('appContent').insertAdjacentHTML('beforeend',
  panel('出勤明細',dates+
  '<p class="muted" id="detailResultStatus" role="status">'+
   esc(d?countLabel:'請先查詢目前篩選條件，再查看或下載明細。')+'</p>'+
  '<div id="detailResultRows">'+(d&&compare&&app.mode==='demo'?wfTrialCorrectionAuditPanel(d)+wfTrialAttendanceLeaveOverlapPreview(rows):'')+
  wfDetailPreviewTable(d?.mode??saved?.mode,rows)+(compare&&wfIsEmployeeTrial()?wfTrialReportPlanPanel(d):'')+'</div>'+
  '<p class="muted">'+(isRaw?'分店／部門依員工歸屬篩選，不表示打卡地點。正式員工僅可查詢與下載本人資料。':
   '跨日班依實際上班打卡日期歸類；跨店打卡的分店須另與班表核對。員工只能下載自己的資料。')+'</p>')+
  (d&&compare&&app.mode==='demo'?wfTrialBreakReviewPreview(rows):''));
};
for(const event of ['input','change'])$('appContent').addEventListener(event,e=>{
 if(!['detailFrom','detailTo','detailBranch','detailDepartment','detailMember','detailJobTitle','detailMode','detailLeaveKind'].includes(e.target.id))return;
 const c=wfReportDetailCriteria(),leave=$('detailLeaveField'),choice=$('detailLeaveKind');
 if(app.mode==='real'&&wfAdminMode){
  if(choice&&(e.target.id==='detailTo'||e.target.id==='detailMode'))
   choice.innerHTML=wfReportLeaveOptions(c.to,choice.value);
  const department=$('detailDepartment');
  if(department&&e.target.id==='detailBranch')
   department.innerHTML=wfReportDepartmentOptions(c.branchId,c.departmentId);
 }
 app.attendanceDetailDraft={scope:wfWorkspaceScope(),role:role(),
  values:{...c,leaveKind:choice?.value.trim()||''}};
 if(leave)leave.hidden=c.mode!=='leave';
 wfInvalidateAttendanceDetail('條件已變更，請重新查詢，再查看或下載明細。',c.mode);
});
document.addEventListener('click',async e=>{
 if(!e.target.closest('#appContent, #pageActions'))return;
 const b=e.target.closest('[data-extra]');if(!b||b.disabled)return;
 try{
  if(b.dataset.extra==='runAttendanceDetail'){b.disabled=true;await runAttendanceDetail();}
  else if(b.dataset.extra==='resetAttendanceDetail'&&app.tab==='reports'&&wfAdminMode&&(app.mode==='demo'||['owner','hr'].includes(role()))){
   app.attendanceDetailDraft=null;
   wfInvalidateAttendanceDetail();
   app.attendanceDetail=null;
   render();
   $('detailResultStatus').textContent='已重設篩選。請重新查詢，再查看或下載明細。';
   document.querySelector('[data-extra="resetAttendanceDetail"]')?.focus();
  }
  else if(b.dataset.extra==='exportAttendanceDetail')reportDownload();
  else if(b.dataset.extra==='exportAttendanceXlsx')wfReportDetailExport('xlsx');
 }catch(error){banner(error.message,true);}
 finally{b.disabled=false;}
});




/* Workforce SaaS multi-company organization console (2026-11-06).
   The page only presents rows made visible by server-side RLS. All edits and
   invitations are authorized in authenticated PostgreSQL RPCs. */
TABS.org=['組織管理','先建立組織單位及上下級關係，再於員工管理配置人員。'];
TABS.locations=['地點管理','集中管理工作地址、座標及 GPS 打卡設定。'];
(function installWorkforceOrgTab(){
 const label=document.createElement('span');
 label.className='top-identity';label.id='wfIdentity';label.hidden=true;label.setAttribute('aria-label','目前登入身分');
 const signIn=$('authBtn');signIn?.parentElement?.insertBefore(label,signIn);
})();
const WF_ROLES={owner:'企業總管理者',hr:'人資管理者',manager:'部門／團隊主管',employee:'一般員工'};
const wfAdmin=()=>app.mode==='real'&&['owner','hr'].includes(role());
const wfOrgCanEdit=()=>app.mode==='demo'&&!wfIsEmployeeTrial()||wfAdmin();
const wfManagerChoices=(exclude='')=>(app.data?.members||[]).filter(
 m=>m.id!==exclude&&m.status==='active'&&['owner','hr','manager'].includes(m.role));
const wfManagerOptions=(selected='',exclude='')=>'<option value="">不指定上級主管</option>'+
 wfManagerChoices(exclude).map(m=>'<option value="'+esc(m.id)+'" '+(selected===m.id?'selected':'')+'>'+
 esc(m.display_name+' · '+(m.job_title||WF_ROLES[m.role]))+'</option>').join('');
const wfOrgChooseSupervisor='__choose_supervisor__';
const wfDeptOptions=(selected='')=>'<option value="">不指定部門</option>'+
 (app.data?.departments||[]).map(x=>'<option value="'+esc(x.id)+'" '+(selected===x.id?'selected':'')+'>'+esc(x.name)+'</option>').join('');
const wfRoleOptions=(selected='employee')=>
 ['employee','manager','hr'].filter(r=>r!=='hr'||role()==='owner').map(r=>
 '<option value="'+r+'" '+(selected===r?'selected':'')+'>'+esc(WF_ROLES[r])+'</option>').join('');
function wfMyMember(){return wfIsEmployeeTrial()?wfTrialEmployee():(app.data?.members||[]).find(m=>m.user_id===app.user?.id);}
function wfIsReport(memberId){
 const own=wfMyMember();if(!own||!memberId||memberId===own.id)return false;
 if(Array.isArray(own.org_managed_unit_ids)){const target=person(memberId);return !!target&&target.status==='active'&&['employee','manager'].includes(target.role)&&[target.department_id,...(target.org_secondary_unit_ids||[])].some(id=>wfOrgChain(id,app.data?.departments||[]).some(d=>own.org_managed_unit_ids.includes(d.id)));}
 const seen=new Set();
 let member=(app.data?.members||[]).find(m=>m.id===memberId);
 while(member&&!seen.has(member.id)){
  seen.add(member.id);
  if(member.reports_to===own.id)return true;
  member=(app.data?.members||[]).find(m=>m.id===member.reports_to);
 }
 return false;
}
function wfCanEditSchedule(){return manager()&&(role()!=='manager'||wfMyMember()?.org_schedule_write_enabled!==false);}
function wfCanReview(memberId,kind=null){
 const x=(app.data?.members||[]).find(m=>m.id===memberId),own=wfMyMember();
 if(memberId===own?.id||x?.user_id&&x.user_id===app.user?.id)return false;
 if(['owner','hr'].includes(role()))return !!x;
 if(role()!=='manager')return false;
 if(app.mode==='real'&&Array.isArray(app.data?.orgReviewAccess)){const row=app.data.orgReviewAccess.find(r=>r.member_id===memberId);return !!row&&(kind?row.kinds.includes(kind):row.kinds.length>0);}
 return !!x&&own?.org_review_enabled!==false&&(!kind||!Array.isArray(own?.org_review_kinds)||own.org_review_kinds.includes(kind))&&wfIsReport(memberId);
}
function wfCard(member,depth=0){
 const title=String(member.job_title||'').trim();
 const department=(app.data.departments||[]).find(x=>x.id===member.department_id);
 const label=member.role==='owner'?'企業管理':
  member.role==='hr'?'人資':
  member.role==='manager'?'主管':'員工';
 const dot=member.role==='owner'?'owner':member.role==='hr'?'hr':member.role==='manager'?'manager':'employee';
 const editor=wfOrgCanEdit()&&member.role!=='owner'?
  '<button class="org-edit" type="button" data-org="edit" data-id="'+esc(member.id)+'">設定職位／層級</button>':'';
 return '<div class="org-person '+dot+'" style="--level:'+depth+'">'+
  '<span class="org-avatar">'+esc(member.display_name.slice(0,1))+'</span>'+
  '<div class="org-person-info"><strong style="overflow-wrap:anywhere">'+esc(member.display_name)+' <span style="font-weight:500;color:#526575">· '+esc(title||'未設定職位')+'</span></strong>'+
  (department?'<small>'+esc(department.name)+'</small>':'')+'</div>'+
  '<span class="org-role '+dot+'">'+label+'</span>'+editor+'</div>';
}
function wfTree(){
 const members=app.data?.members||[];
 if(!members.length)return '<div class="org-empty">目前還沒有已加入的員工。請邀請第一位同事。</div>';
 const ids=new Set(members.map(m=>m.id)),used=new Set();
 const descend=(parent,depth)=>{
  if(depth>16)return '';
  const children=members.filter(m=>m.reports_to===parent).sort((a,b)=>a.role.localeCompare(b.role)||a.display_name.localeCompare(b.display_name));
  return children.map(child=>{
   if(used.has(child.id))return '';
   used.add(child.id);
   return '<div class="org-node">'+wfCard(child,depth)+
   '<div class="org-children">'+descend(child.id,depth+1)+'</div></div>';
  }).join('');
 };
 const roots=members.filter(m=>!m.reports_to||!ids.has(m.reports_to));
 let tree=roots.map(m=>{
  if(used.has(m.id))return '';
  used.add(m.id);
  return '<div class="org-node">'+wfCard(m,0)+'<div class="org-children">'+descend(m.id,1)+'</div></div>';
 }).join('');
 for(const member of members){
  if(used.has(member.id))continue;
  used.add(member.id);tree+='<div class="org-node">'+wfCard(member,0)+'</div>';
 }
 return tree;
}
function wfOrgScheduleScope(){const n=app.data?.attendanceRules?.org_schedule_scope;return Number.isInteger(n)&&n>=-2&&n<=10?n:0;}
function wfOrgChain(id,units){
 const lookup=new Map(units.map(d=>[d.id,d])),chain=[],seen=new Set();
 while(id&&lookup.has(id)&&!seen.has(id)){seen.add(id);const d=lookup.get(id);chain.unshift(d);id=d.parent_department_id;}
 return chain;
}
function wfOrgMaxDepth(units){return units.reduce((max,d)=>Math.max(max,wfOrgChain(d.id,units).length),0);}
function wfOrgLevelNames(units=app.data?.departments||[]){
 const saved=app.data?.attendanceRules?.org_level_names;
 return Array.isArray(saved)?[...saved]:Array.from({length:Math.max(1,wfOrgMaxDepth(units))},(_,i)=>'第 '+(i+1)+' 層');
}
function wfOrgNamedTarget(){const n=app.data?.attendanceRules?.org_schedule_level;return Number.isInteger(n)?n:null;}
function wfValidateOrgLevels(levels,target,units){
 if(!Array.isArray(levels))throw Error('組織層級格式無效');
 const names=levels.map(n=>String(n??'').trim());
 if(names.some(n=>!n||[...n].length>60))throw Error('每個層級名稱須為 1 至 60 字');
 if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)throw Error('層級名稱不可重複');
 if(names.length<wfOrgMaxDepth(units))throw Error('仍有組織單位使用這些層級，請先調整其上級單位');
 if(!Number.isInteger(target)||target< -2||target>names.length)throw Error('請選擇有效班表範圍');
 return names;
}
function wfOrgScopeOptions(names,target){
 const opts=[[-2,'僅本人'],[0,'所屬組織單位'],...names.map((n,i)=>[i+1,n.trim()||'第 '+(i+1)+' 層']),[-1,'全企業']];
 return opts.map(([n,label])=>'<option value="'+n+'" '+(n===target?'selected':'')+'>'+esc(label)+'</option>').join('');
}
function wfOrgLevelRows(names){
 return names.map((name,i)=>'<div class="toolbar" style="align-items:end;gap:8px"><div class="field" style="flex:1;min-width:140px"><label for="wfOrgLevel'+i+'">第 '+(i+1)+' 層'+(i===0?'（最上層）':'')+'</label><input id="wfOrgLevel'+i+'" data-wf-org-level-name type="text" maxlength="60" value="'+esc(name)+'" placeholder="輸入層級名稱"></div><button type="button" class="btn small" aria-label="上移第 '+(i+1)+' 層" data-wf-org-level-move="'+i+'" data-step="-1" '+(i===0?'disabled':'')+'>上移</button><button type="button" class="btn small" aria-label="下移第 '+(i+1)+' 層" data-wf-org-level-move="'+i+'" data-step="1" '+(i===names.length-1?'disabled':'')+'>下移</button><button type="button" class="btn small danger" aria-label="移除第 '+(i+1)+' 層" data-wf-org-level-remove="'+i+'">移除</button></div>').join('');
}
function wfOrgDraftLevels(){return [...document.querySelectorAll('#wfOrgLevelEditor [data-wf-org-level-name]')].map(x=>x.value);}
function wfOrgRefreshLevelDraft(names,target){
 const editor=$('wfOrgLevelEditor'),select=$('wfOrgScheduleScope');if(!editor||!select)return;
 editor.innerHTML=wfOrgLevelRows(names);select.innerHTML=wfOrgScopeOptions(names,target);
}
function wfOrgUnitOptions(units){
 const all=app.data?.departments||[],names=wfOrgLevelNames(all);
 return units.map(d=>'<option value="'+esc(d.id)+'">'+esc((names[wfOrgChain(d.id,all).length-1]||'')+' · '+d.name+' · '+(branch(d.branch_id)?.name||''))+'</option>').join('');
}

// Schedule visibility rules: private server configuration; the public trial uses the same semantics locally.
const WF_VIS_SCOPES=[['self','本人'],['unit','所屬組織單位'],['children','所屬組織及所有下級'],['parent','上一級組織及其下級'],['peers','平行組織及其下級'],['direct','直屬下屬'],['reports','全部直屬及間接下屬'],['managed','獲授權管理的組織及人員'],['superior','直屬主管'],['company','全企業']];
function wfVisibilityMemberIds(data,actor,rules){
 const units=data.departments||[],members=(data.members||[]).filter(m=>m.status==='active'),byId=new Map(members.map(m=>[m.id,m]));
 if(!actor||!byId.has(actor.id))return new Set();
 const unitIds=m=>[m.department_id,...(m.org_secondary_unit_ids||[])].filter(Boolean);
 const chain=id=>wfOrgChain(id,units).map(d=>d.id);
 const inTree=(id,root)=>chain(id).includes(root);
 const reports=new Set([actor.id]);for(let changed=true;changed;){changed=false;for(const m of members)if(m.id!==actor.id&&reports.has(m.reports_to)&&!reports.has(m.id)){reports.add(m.id);changed=true;}}reports.delete(actor.id);
 const managed=m=>actor.role==='manager'&&m.id!==actor.id&&(Array.isArray(actor.org_managed_unit_ids)?['employee','manager'].includes(m.role)&&unitIds(m).some(id=>actor.org_managed_unit_ids.some(root=>inTree(id,root))):reports.has(m.id));
 const applicable=rules.filter(r=>(!r.actor_title||r.actor_title===actor.job_title)&&(!r.actor_member||r.actor_member===actor.id)&&(!r.actor_unit||unitIds(actor).some(id=>inTree(id,r.actor_unit))));
 const matches=(r,m)=>{
  if(r.target_title&&r.target_title!==m.job_title||r.target_member&&r.target_member!==m.id)return false;
  const sc=new Set(r.scopes||[]), au=unitIds(actor),mu=unitIds(m);
  if(sc.has('company')||sc.has('self')&&m.id===actor.id||sc.has('direct')&&m.reports_to===actor.id||sc.has('reports')&&reports.has(m.id)||sc.has('managed')&&managed(m)||sc.has('superior')&&m.id===actor.reports_to)return true;
  return mu.some(id=>(r.target_units||[]).some(root=>id===root||r.include_children&&inTree(id,root))||au.some(root=>{
   const parent=units.find(d=>d.id===root)?.parent_department_id;
   return sc.has('unit')&&id===root||sc.has('children')&&inTree(id,root)||sc.has('parent')&&!!parent&&inTree(id,parent)||sc.has('peers')&&!!parent&&units.some(d=>d.id!==root&&d.parent_department_id===parent&&inTree(id,d.id));
  }));
 };
 return new Set(members.filter(m=>m.id===actor.id||!applicable.some(r=>r.effect==='deny'&&matches(r,m))&&(actor.role==='owner'||managed(m)||applicable.some(r=>r.effect==='allow'&&matches(r,m)))).map(m=>m.id));
}
let wfVisibilityState=null;
function wfVisibilityBlank(){return {actor_title:'',actor_unit:'',actor_member:'',target_title:'',target_member:'',effect:'allow',scopes:[],target_units:[],include_children:true};}
function wfVisibilityKey(){return [app.mode,app.tenantId||app.data?.tenant?.id||'',app.user?.id||''].join('|');}
function wfVisibilityConfigValid(v){
 return typeof v?.enabled==='boolean'&&Number.isSafeInteger(v.revision)&&v.revision>=0&&Array.isArray(v.rules)&&v.rules.length<=200&&
  (v.enabled?v.revision>0:v.revision===0&&v.rules.length===0)&&v.rules.every(r=>r&&['allow','deny'].includes(r.effect)&&
   typeof r.include_children==='boolean'&&Array.isArray(r.scopes)&&r.scopes.every(x=>WF_VIS_SCOPES.some(([id])=>id===x))&&
   Array.isArray(r.target_units)&&r.target_units.every(x=>typeof x==='string'&&x));
}
function wfVisibilityPanel(){
 const key=wfVisibilityKey(),d=app.data;
 if(wfVisibilityState?.key!==key||wfVisibilityState?.snapshot!==d){
  const state={key,snapshot:d,config:null,draft:[],error:'',busy:false};wfVisibilityState=state;
  if(app.mode==='demo'){state.config=d.scheduleVisibility||{rules:[],revision:0,enabled:false};state.draft=structuredClone(state.config.rules);}
  else if(app.token){
   const tenant=app.tenantId,token=app.token,scope=wfWorkspaceScope(),actor=role();
   const current=()=>wfVisibilityState===state&&wfVisibilityKey()===key&&app.data===d&&wfWorkspaceScope()===scope&&role()===actor&&wfOrgCanEdit()&&!wfIsEmployeeTrial();
   void (async()=>{
    try{
     const v=await call('/rest/v1/rpc/wm_get_schedule_visibility','POST',{p_tenant:tenant},token);
     if(!current())return;
     if(!wfVisibilityConfigValid(v))throw Error('無法核對班表權限設定，請重新載入。');
     const draft=structuredClone(v.rules);
     state.config=v;state.draft=draft;
    }catch(error){if(current())state.error=error.message;}
    finally{
     if(current()&&app.tab==='org')wfVisibilityRefresh();
     else if(wfVisibilityState===state&&!current())wfVisibilityState=null;
    }
   })();
  }

 }
 return panel('職位與組織可見權限','<div id="wfVisibilityEditor">'+wfVisibilityMarkup(wfVisibilityState)+'</div>');
}
function wfVisibilityOptions(values,selected,blank){
 return '<option value="">'+esc(blank)+'</option>'+values.map(([value,label])=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(label)+'</option>').join('')+(selected&&!values.some(([v])=>v===selected)?'<option selected value="'+esc(selected)+'">已不存在：'+esc(selected)+'</option>':'');
}
function wfVisibilityMarkup(state){
 if(!state.config)return '<p class="muted">'+esc(state.error||'正在載入班表權限…')+'</p>'+(state.error?'<button type="button" class="btn" data-wf-vis="retry">重新載入</button>':'');
 const units=app.data.departments||[],members=(app.data.members||[]).filter(m=>m.status==='active'),titles=[...new Set(members.map(m=>m.job_title).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-TW')).map(x=>[x,x]);
 const uopts=units.map(d=>[d.id,wfOrgChain(d.id,units).map(x=>x.name).join(' / ')]),mopts=members.map(m=>[m.id,m.display_name+' · '+(m.job_title||'未設定職位')]);
 const field=(name,label,opts,selected,blank)=>'<div class="field"><label>'+esc(label)+'</label><select data-vis-field="'+name+'" aria-label="'+esc(label)+'">'+wfVisibilityOptions(opts,selected,blank)+'</select></div>';
 const cards=state.draft.map((r,i)=>'<section class="org-surface" data-vis-rule="'+i+'" style="margin:12px 0;padding:14px"><div class="flex" style="justify-content:space-between"><strong>規則 '+(i+1)+'</strong><button type="button" class="btn small danger" data-wf-vis="remove" data-index="'+i+'">移除</button></div><div class="toolbar" style="flex-wrap:wrap;align-items:end">'+field('effect','規則類型',[['allow','允許查看'],['deny','禁止查看']],r.effect,'請選擇')+field('actor_title','適用職位',titles,r.actor_title,'不限職位')+field('actor_unit','適用單位（含下級）',uopts,r.actor_unit,'不限單位')+field('actor_member','個別員工例外',mopts,r.actor_member,'不限個人')+'</div><p><strong>可以查看的對象範圍</strong></p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">'+WF_VIS_SCOPES.map(([id,label])=>'<label><input type="checkbox" data-vis-scope="'+id+'" '+(r.scopes.includes(id)?'checked':'')+'> '+esc(label)+'</label>').join('')+'</div><details open style="margin-top:12px"><summary>額外指定目標組織（可複選）</summary><div style="max-height:200px;overflow:auto;padding:8px">'+uopts.map(([id,label])=>'<label style="display:block;padding:4px"><input type="checkbox" data-vis-unit="'+esc(id)+'" '+(r.target_units.includes(id)?'checked':'')+'> '+esc(label)+'</label>').join('')+'</div><label><input type="checkbox" data-vis-field="include_children" '+(r.include_children?'checked':'')+'> 同時包含指定組織的下級單位</label></details><div class="toolbar" style="flex-wrap:wrap">'+field('target_title','僅查看目標職位',titles,r.target_title,'不限目標職位')+field('target_member','僅查看指定人員',mopts,r.target_member,'不限目標人員')+'</div></section>').join('');
 return (state.saveUncertain?'<p class="notice warning" role="alert">無法確認權限是否已儲存。先重新載入核對，不要直接重送。</p><button type="button" class="btn" data-wf-vis="retry">重新載入設定（捨棄草稿）</button>':'')+
 '<fieldset style="border:0;padding:0;margin:0;min-width:0" '+(state.busy?'disabled':'')+'><p class="muted">'+(state.config.enabled?'已啟用職位與組織規則。':'尚未啟用：仍使用原本班表範圍。首次儲存將切換成新規則。')+' 本人永遠可見；負責人與獲授權主管預設可查看其管理對象；禁止規則優先於允許。只影響組織班表，不授予修改或審核權。</p>'+cards+'<div class="flex" style="flex-wrap:wrap"><button type="button" class="btn" data-wf-vis="add">＋ 新增權限規則</button><button type="button" class="btn primary" data-wf-vis="save" '+(state.busy||state.saveUncertain?'disabled':'')+'>儲存並啟用規則</button></div><p class="muted">'+(app.mode==='demo'&&!state.config.enabled?'可先預覽已生效的舊版班表範圍，不必啟用新規則。':'儲存後可預覽指定員工實際能看到的人員。')+'</p><div class="toolbar"><div class="field"><label for="wfVisibilityPreviewMember">預覽員工</label><select id="wfVisibilityPreviewMember">'+wfVisibilityOptions(mopts,state.previewMember||'','請選擇員工')+'</select></div><button type="button" class="btn" data-wf-vis="preview" '+(!state.config.enabled&&app.mode!=='demo'||state.busy||state.saveUncertain?'disabled':'')+'>預覽可見人員</button></div><div id="wfVisibilityPreview">'+(state.preview?'<p>共 '+state.preview.length+' 位可見人員（不代表每人均有已發布班次）</p>'+table(['姓名','職位','組織'],state.preview.map(m=>tr([esc(m.name),esc(m.job_title||'—'),esc(m.department||'—')]))):'')+'</div></fieldset>';
}
function wfVisibilityRefresh(){const el=$('wfVisibilityEditor');if(el&&wfVisibilityState)el.innerHTML=wfVisibilityMarkup(wfVisibilityState);}
function wfVisibilityCanonical(v){return JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);}
function wfVisibilityReadDraft(){
 return [...document.querySelectorAll('#wfVisibilityEditor [data-vis-rule]')].map(el=>{
  const field=n=>el.querySelector('[data-vis-field="'+n+'"]');
  return {actor_title:field('actor_title').value,actor_unit:field('actor_unit').value,actor_member:field('actor_member').value,effect:field('effect').value,scopes:[...el.querySelectorAll('[data-vis-scope]:checked')].map(x=>x.dataset.visScope),target_units:[...el.querySelectorAll('[data-vis-unit]:checked')].map(x=>x.dataset.visUnit),include_children:field('include_children').checked,target_title:field('target_title').value,target_member:field('target_member').value};
 });
}
function wfVisibilityValidate(rules){
 if(rules.length>200)throw Error('最多 200 筆規則');
 for(const r of rules){if(!r.actor_title&&!r.actor_unit&&!r.actor_member)throw Error('每筆規則請指定適用職位、單位或人員');if(!r.scopes.length&&!r.target_units.length)throw Error('每筆規則請選擇可見範圍');if(!['allow','deny'].includes(r.effect))throw Error('請選擇規則類型');}
}
document.addEventListener('change',e=>{
 if(e.target.id!=='wfVisibilityPreviewMember'||app.tab!=='org'||!wfOrgCanEdit()||!wfVisibilityState)return;
 wfVisibilityState.previewMember=e.target.value;
 wfVisibilityState.preview=null;
 $('wfVisibilityPreview')?.replaceChildren();
});
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-wf-vis]');if(!btn||app.tab!=='org'||!wfOrgCanEdit()||wfIsEmployeeTrial())return;
 const st=wfVisibilityState,op=btn.dataset.wfVis;if(!st||st.busy)return;
 const scope=wfWorkspaceScope(),current=()=>wfVisibilityState===st&&app.tab==='org'&&
  wfWorkspaceScope()===scope&&wfOrgCanEdit()&&!wfIsEmployeeTrial();
 if(op==='retry'){wfVisibilityState=null;render();return;}
 if(!st.config||st.saveUncertain&&(op==='save'||op==='preview'))return;
 st.draft=wfVisibilityReadDraft();st.previewMember=$('wfVisibilityPreviewMember')?.value||'';
 if(op==='add'){st.draft.push(wfVisibilityBlank());st.preview=null;wfVisibilityRefresh();return;}
 if(op==='remove'){st.draft.splice(Number(btn.dataset.index),1);st.preview=null;wfVisibilityRefresh();return;}
 st.busy=true;
 wfVisibilityRefresh();
 try{
  if(op==='save'){
   const rules=structuredClone(st.draft),revision=st.config.revision;
   wfVisibilityValidate(rules);
   if(!st.config.enabled&&!confirm('啟用新規則後，原本全企業共用的班表可見範圍將不再適用。沒有匹配規則的一般員工只能看本人。確定啟用？'))return;
   if(app.mode==='demo'){
    const d=wfTrialRead();if((d.scheduleVisibility?.revision||0)!==revision)throw Error('其他分頁已更新，請重新載入');
    const config={rules,revision:revision+1,enabled:true};
    d.scheduleVisibility=config;wfTrialPersist(d);app.data=d;st.snapshot=d;st.config=config;
   }else{
    if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)
     throw Error('無法確認設定版本，請重新載入');
    let reply;
    try{
     reply=await call('/rest/v1/rpc/wm_save_schedule_visibility','POST',{p_tenant:app.tenantId,p_rules:rules,p_revision:revision},app.token,false);
    }catch{
     if(current()){st.saveUncertain=true;st.preview=null;}
     return;
    }
    if(!current())return;
    if(reply?.enabled!==true||reply.revision!==revision+1||!Array.isArray(reply.rules)||
       wfVisibilityCanonical(reply.rules)!==wfVisibilityCanonical(rules)){
     st.saveUncertain=true;st.preview=null;
     return;
    }
    st.config=reply;
   }
   st.draft=structuredClone(st.config.rules);st.preview=null;banner('班表可見權限已儲存');
  }else if(op==='preview'){
   st.preview=null;
   const member=st.previewMember;
   if(!member)throw Error('請選擇預覽員工');
   if(wfVisibilityCanonical(st.draft)!==wfVisibilityCanonical(st.config.rules))throw Error('請先儲存變更再預覽');
   if(app.mode==='demo'){
    const actor=app.data.members.find(m=>m.id===member&&m.status==='active');
    if(!actor)throw Error('找不到可預覽的在職員工');
    const {ids}=wfTrialScheduleVisibility(app.data,actor);
    st.preview=app.data.members.filter(m=>ids.has(m.id)).map(m=>({id:m.id,name:m.display_name,job_title:m.job_title,department:app.data.departments.find(d=>d.id===m.department_id)?.name}));
   }
   else {
    const reply=await call('/rest/v1/rpc/wm_preview_schedule_visibility','POST',{p_tenant:app.tenantId,p_member:member},app.token);
    if(!current()||st.previewMember!==member)return;
    if(!Array.isArray(reply)||!reply.some(row=>row?.id===member)||
       !reply.every(row=>typeof row?.id==='string'&&row.id&&typeof row.name==='string')||
       new Set(reply.map(row=>row.id)).size!==reply.length)
     throw Error('無法核對所選員工的預覽資料，請重新預覽。');
    st.preview=reply;
   }
  }
 }catch(err){if(current())banner(err.message,true);}finally{st.busy=false;if(current())wfVisibilityRefresh();}
});

function wfOrgScheduleSettings(legacyOpen=false){
 if(!wfOrgCanEdit()||wfIsEmployeeTrial())return '';
 const units=app.data?.departments||[],names=wfOrgLevelNames(units),legacy=wfOrgScheduleScope(),target=wfOrgNamedTarget()??(legacy<=0?legacy:0),opts=wfOrgScopeOptions(names,target);
 return panel('自訂組織層級','<p class="muted">由上往下排列，自訂名稱與層數。組織單位仍依實際上下級關係歸屬。</p><div id="wfOrgLevelEditor">'+wfOrgLevelRows(names)+'</div><div class="flex"><button type="button" class="btn" data-wf-org-level-add>＋ 新增層級</button></div><details class="wf-org-legacy-scope" style="margin-top:16px"'+(legacyOpen?' open':'')+'><summary>舊版班表範圍（新規則啟用後不適用）</summary><div class="field"><label for="wfOrgScheduleScope">舊版組織班表範圍</label><select id="wfOrgScheduleScope">'+opts+'</select></div></details>'+(wfOrgNamedTarget()===null&&legacy>0?'<p class="muted">原相對範圍仍有效，首次儲存時請選擇新的可見層級。</p>':'')+'<div class="flex" style="margin-top:12px"><button type="button" class="btn primary" data-wf-org-scope-save>儲存組織層級</button></div>')+wfVisibilityPanel();
}
function wfOrgUnitPeople(members,unitId){
 const assigned=members.filter(m=>m.status==='active'&&(m.department_id===unitId||m.org_secondary_unit_ids?.includes(unitId)));
 const leads=members.filter(m=>m.status==='active'&&m.role==='manager'&&Array.isArray(m.org_managed_unit_ids)&&m.org_managed_unit_ids.includes(unitId));
 const leadIds=new Set(leads.map(m=>m.id));
 return {assigned,leads,direct:assigned.filter(m=>!leadIds.has(m.id))};
}
let wfOrgSelection={scope:'',root:'',unit:'',unassigned:false,collapsed:new Set()};
let wfManageModes={scope:'',org:'table',employees:'table'};
function wfManageMode(tab=app.tab){
 const scope=wfWorkspaceScope();if(wfManageModes.scope!==scope)wfManageModes={scope,org:'table',employees:'table'};
 return wfManageModes[tab]||'table';
}
function wfManageModeBar(tab){
 const mode=wfManageMode(tab);
 return '<div class="wf-manage-switch" role="group" aria-label="編輯模式">'+['table','tree'].map(x=>'<button type="button" class="wf-manage-mode'+(mode===x?' active':'')+'" aria-pressed="'+(mode===x)+'" data-org="manageMode" data-id="'+x+'">'+(x==='table'?'<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="1.5"/><path d="M3 8h14M3 12h14M8 4v12"/></svg>表格':'<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="7" y="2" width="6" height="5" rx="1"/><rect x="2" y="13" width="6" height="5" rx="1"/><rect x="12" y="13" width="6" height="5" rx="1"/><path d="M10 7v3M5 13v-3h10v3"/></svg>圖形')+'</button>').join('')+'</div>';
}
function wfManageHeader(tab,title,summary,edit){
 const create=tab==='org'?'department':'invite',label=tab==='org'?'新增組織':'新增員工';
 return '<header class="wf-manage-header wf-manage-header-inline"><div class="wf-manage-heading"><h2>'+esc(title)+'</h2><p>'+esc(summary)+'</p></div>'+wfManageModeBar(tab)+'<div class="wf-manage-top-actions"><button type="button" class="btn wf-manage-full" data-org="fullChart"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M8 3H3v5m9-5h5v5M3 12v5h5m9-5v5h-5"/></svg>完整組織圖</button>'+(edit?'<button type="button" class="btn primary wf-manage-add" data-org="'+create+'">＋ '+label+'</button>':'')+'</div></header>';
}
function wfFullOrgChartHTML(){
 const units=app.data?.departments||[],members=(app.data?.members||[]).filter(m=>m.status==='active'),ids=new Set(units.map(u=>u.id)),byParent=new Map(),byUnit=new Map(),managed=new Map(),seen=new Set();
 for(const u of units){const p=ids.has(u.parent_department_id)?u.parent_department_id:null;if(!byParent.has(p))byParent.set(p,[]);byParent.get(p).push(u);}
 for(const m of members){for(const id of new Set([m.department_id,...(m.org_secondary_unit_ids||[])])){if(!ids.has(id))continue;if(!byUnit.has(id))byUnit.set(id,[]);byUnit.get(id).push(m);}if(m.role==='manager')for(const id of new Set(m.org_managed_unit_ids||[])){if(!ids.has(id))continue;if(!managed.has(id))managed.set(id,[]);managed.get(id).push(m);}}
 const person=(m,label)=>'<li><strong>'+esc(m.display_name)+'</strong><span>'+esc([label,m.job_title].filter(Boolean).join(' · '))+'</span></li>';
 function node(u){
  if(seen.has(u.id))return '';seen.add(u.id);
  const leads=managed.get(u.id)||[],leadIds=new Set(leads.map(m=>m.id)),assigned=(byUnit.get(u.id)||[]).filter(m=>!leadIds.has(m.id)),children=(byParent.get(u.id)||[]).map(node).filter(Boolean);
  return '<li class="wf-full-org-node"><article class="wf-full-org-card"><h3>'+esc(u.name)+'</h3><ul>'+leads.map(m=>person(m,'主管')).join('')+assigned.map(m=>person(m,m.department_id===u.id?'':'兼任')).join('')+'</ul>'+(!leads.length&&!assigned.length?'<p>尚無人員</p>':'')+'</article>'+(children.length?'<ul class="wf-full-org-children">'+children.join('')+'</ul>':'')+'</li>';
 }
 const forests=(byParent.get(null)||[]).map(node);for(const u of units)if(!seen.has(u.id))forests.push(node(u));
 const unassigned=members.filter(m=>!ids.has(m.department_id)&&!(m.org_secondary_unit_ids||[]).some(id=>ids.has(id)));
 return '<div class="wf-full-org-canvas"><ul class="wf-full-org-forest">'+forests.join('')+'</ul>'+(!units.length?'<p class="wf-org-empty">尚未建立組織</p>':'')+(unassigned.length?'<article class="wf-full-org-card wf-full-org-unassigned"><h3>未分配組織人員</h3><ul>'+unassigned.map(m=>person(m,'')).join('')+'</ul></article>':'')+'</div>';
}
function wfOpenFullOrgChart(){
 const units=app.data?.departments||[],members=(app.data?.members||[]).filter(m=>m.status==='active');
 openModal('完整組織圖','<div class="wf-full-org-toolbar"><span class="muted">'+units.length+' 個組織單位 · '+members.length+' 位在職員工</span><div class="wf-org-actions"><button type="button" class="btn small" data-org="chartZoomOut" aria-label="縮小">−</button><span id="wfFullOrgZoom">100%</span><button type="button" class="btn small" data-org="chartZoomIn" aria-label="放大">＋</button><button type="button" class="btn small" data-org="chartZoomReset">重設</button></div></div><div class="wf-full-org-scroll" tabindex="0" aria-label="完整組織圖，可上下左右捲動">'+wfFullOrgChartHTML()+'</div>');
 const modal=$('overlay').querySelector('.modal');modal?.classList.add('wf-full-org-modal');modal?.querySelector('.wf-full-org-scroll')?.focus();
}
function wfFullOrgZoom(action){
 const canvas=$('overlay').querySelector('.wf-full-org-canvas'),label=$('wfFullOrgZoom');if(!canvas||!label)return;
 const old=Number(canvas.dataset.zoom)||100,next=action==='chartZoomReset'?100:Math.min(160,Math.max(30,old+(action==='chartZoomIn'?10:-10)));
 canvas.dataset.zoom=String(next);canvas.style.zoom=String(next/100);label.textContent=next+'%';
}
function wfManageTable(headers,rows,kind){
 return '<div class="table-wrap wf-manage-table-wrap"><table class="data-table wf-manage-table wf-manage-'+kind+'-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(row=>'<tr>'+row.map((cell,i)=>'<td data-label="'+esc(headers[i])+'">'+cell+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'" class="wf-manage-empty">目前沒有資料</td></tr>')+'</tbody></table></div>';
}
function wfManageSub(value){return '<small class="wf-manage-sub">'+esc(value)+'</small>';}

function wfManageRedraw(){if(app.tab==='org')wfOrgView();else if(app.tab==='employees')render();}
function wfManageButton(label,op,id='',extra=''){return '<button type="button" class="btn small '+extra+'" data-org="'+op+'" data-id="'+esc(id)+'">'+label+'</button>';}
function wfManageCanEditMember(m){return wfOrgCanEdit()&&m.role!=='owner'&&(role()==='owner'||m.role!=='hr');}
function wfManageMemberActions(m){
 if(!wfManageCanEditMember(m))return '';
 const active=m.status==='active',trial=wfTrialEmploymentAllowed()&&!m.user_id&&['active','inactive'].includes(m.status);
 return '<div class="wf-org-actions">'+wfManageButton('編輯','edit',m.id)+(app.mode==='real'||trial?
  '<button type="button" class="btn small '+(active?'danger':'')+'" data-wf-lifecycle="employment" data-id="'+esc(m.id)+'" data-status="'+(active?'inactive':'active')+'">'+
   (trial?(active?'停用試用身分':'恢復試用身分'):(active?'停用／離職':'恢復在職'))+'</button>':'')+
  (trial&&(app.data?.trialEmploymentHistory||[]).some(e=>e.tenant_id===app.tenantId&&e.member_id===m.id)?
   '<button type="button" class="btn small" data-wf-lifecycle="trialEmploymentHistory" data-id="'+esc(m.id)+'">查看異動歷程</button>':'')+
  (app.mode==='real'&&role()==='owner'&&!m.user_id?'<button type="button" class="btn small" data-action="inviteMember" data-id="'+esc(m.id)+'">產生邀請</button>':'')+'</div>';
}
function wfManageUnitTable(){
 const units=app.data?.departments||[],edit=wfOrgCanEdit();
 return wfManageTable(['組織名稱','上級單位','地點名稱','操作'],units.map(u=>[esc(u.name),esc(units.find(p=>p.id===u.parent_department_id)?.name||'無'),esc(wfLocationLabel(branch(u.branch_id))),edit?'<div class="wf-org-actions wf-manage-row-actions">'+wfManageButton('編輯','editUnit',u.id)+wfManageButton('移動','moveUnit',u.id)+wfManageButton('刪除','deleteUnit',u.id,'danger')+'</div>':'—']),'unit');
}
function wfManageEmployeeTable(){
 const units=app.data?.departments||[],members=app.data?.members||[];
 return wfManageTable(['姓名／編號','所屬組織','職位／角色','直屬主管','地點名稱','狀態','操作'],members.map(m=>[esc(m.display_name)+wfManageSub(m.employee_code||'—'),esc(units.find(u=>u.id===m.department_id)?.name||'未分配')+wfManageSub(wfOrgChain(m.department_id,units).slice(0,-1).map(u=>u.name).join(' / ')),esc(m.job_title||'未設定')+wfManageSub(WF_ROLES[m.role]||m.role),esc(members.find(x=>x.id===m.reports_to)?.display_name||'—'),esc(wfLocationLabel(branch(m.branch_id))),status(m.status)+wfManageSub(wfEmploymentLabel(m.employment_type)),wfManageMemberActions(m)||'—']),'employee');
}

function wfManageEmployeeView(){
 const edit=wfOrgCanEdit(),members=app.data?.members||[],content=$('appContent');
 const keep=[...content.querySelectorAll('.panel')].filter(p=>['員工 CSV 批次匯入','員工跨店支援授權'].includes(p.querySelector('.section-title h2')?.textContent.trim()));
 heading();
 content.innerHTML='<div class="org-surface wf-manage-panel">'+wfManageHeader('employees','員工管理',members.length+' 位員工 · '+members.filter(m=>m.status==='active').length+' 位在職',edit)+(wfManageMode('employees')==='tree'?wfOrgChart(true):wfManageEmployeeTable())+'</div>';
 if(edit&&keep.length){const d=document.createElement('details');d.className='wf-org-settings';d.innerHTML='<summary>批次匯入及跨店支援</summary>';d.append(...keep);content.append(d);}
 if(app.mode==='demo'&&(app.data.trialInvites||[]).length)content.insertAdjacentHTML('beforeend',panel('邀請紀錄',table(['姓名','Email','狀態'],app.data.trialInvites.map(i=>tr([esc(i.name),esc(i.email),'待加入'])))));
}
function wfOrgSelect(id){
 const units=app.data?.departments||[],chain=wfOrgChain(id,units);if(!chain.length)return;
 wfOrgSelection.root=chain[0].id;wfOrgSelection.unit=id;wfOrgSelection.unassigned=false;
 chain.forEach(x=>wfOrgSelection.collapsed.delete(x.id));
}
function wfOrgChart(peopleMode=false){
 const units=app.data?.departments||[],members=app.data?.members||[],ids=new Set(units.map(u=>u.id)),edit=wfOrgCanEdit(),scope=wfWorkspaceScope()+'|'+(peopleMode?'employees':'org');
 const roots=units.filter(u=>!u.parent_department_id||!ids.has(u.parent_department_id));
 if(wfOrgSelection.scope!==scope)wfOrgSelection={scope,root:'',unit:'',unassigned:false,collapsed:new Set()};
 if(!roots.some(u=>u.id===wfOrgSelection.root)){wfOrgSelection.root=roots[0]?.id||'';wfOrgSelection.unit=wfOrgSelection.root;}
 if(!ids.has(wfOrgSelection.unit)||wfOrgChain(wfOrgSelection.unit,units)[0]?.id!==wfOrgSelection.root)wfOrgSelection.unit=wfOrgSelection.root;
 const st=wfOrgSelection,unit=units.find(u=>u.id===st.unit),root=roots.find(u=>u.id===st.root),button=wfManageButton;
 const count=id=>{const sub=new Set(units.filter(u=>wfOrgChain(u.id,units).some(x=>x.id===id)).map(u=>u.id));return members.filter(m=>m.status==='active'&&(sub.has(m.department_id)||(m.org_secondary_unit_ids||[]).some(x=>sub.has(x)))).length;};
 const child=u=>units.filter(x=>x.parent_department_id===u.id);
 const seen=new Set(),node=u=>{
  if(seen.has(u.id))return '';seen.add(u.id);const kids=child(u),closed=st.collapsed.has(u.id);
  return '<div class="wf-org-tree-node"><div class="wf-org-tree-row'+(!st.unassigned&&st.unit===u.id?' selected':'')+'"><button type="button" class="wf-org-toggle" aria-label="'+(closed?'展開':'收合')+'" aria-expanded="'+(!closed)+'" data-org="toggleTree" data-id="'+esc(u.id)+'" '+(kids.length?'':'disabled')+'>'+(kids.length?(closed?'▸':'▾'):'·')+'</button><button type="button" class="wf-org-tree-name" data-org="selectUnit" data-id="'+esc(u.id)+'">'+esc(u.name)+'</button>'+(peopleMode?'<span class="muted">'+count(u.id)+' 人</span>':'')+'</div>'+(kids.length&&!closed?'<div class="wf-org-tree-children">'+kids.map(node).join('')+'</div>':'')+'</div>';
 };
 const unassigned=members.filter(m=>!ids.has(m.department_id)&&!(m.org_secondary_unit_ids||[]).some(id=>ids.has(id)));
 const personRow=(m,u)=>'<div class="wf-org-person-row"><span class="org-avatar">'+esc(m.display_name.slice(0,1))+'</span><div class="wf-org-person-text"><strong>'+esc(m.display_name)+'</strong><small>'+esc(m.job_title||'未設定職位')+(u&&m.department_id!==u.id?' · 兼任／管理':'')+' · '+(m.status==='active'?'在職':'非在職')+'</small></div>'+wfManageMemberActions(m)+'</div>';
 const section=(title,actions,body)=>'<section class="wf-org-section"><div class="wf-org-section-title"><h3>'+title+'</h3><div class="wf-org-actions">'+actions+'</div></div>'+body+'</section>';
 const empty=t=>'<p class="wf-org-empty">'+t+'</p>';
 const addChild=u=>'<button type="button" class="btn small" data-org="department" data-parent="'+esc(u.id)+'">＋ 新增下級單位</button>';
 let detail='';
 if(peopleMode&&st.unassigned)detail='<h2>未分配組織人員</h2>'+section('人員（'+unassigned.length+'）','',unassigned.map(m=>personRow(m,null)).join('')||empty('目前沒有未分配人員'));
 else if(unit){
  const {leads,direct}=wfOrgUnitPeople(members,unit.id),kids=child(unit),b=branch(unit.branch_id),inactive=members.filter(m=>m.status!=='active'&&m.department_id===unit.id);
  detail='<div class="wf-org-crumb">'+wfOrgChain(unit.id,units).map(x=>esc(x.name)).join(' / ')+'</div><div class="wf-org-detail-head"><h2>'+esc(unit.name)+'</h2><div class="wf-org-actions">'+(edit&&!peopleMode?button('編輯','editUnit',unit.id)+button('移動','moveUnit',unit.id)+button('刪除','deleteUnit',unit.id,'danger'):'')+'</div></div><div class="wf-org-address">地點名稱：'+esc(wfLocationLabel(b))+(b&&edit&&!peopleMode?' '+button('GPS 設定','unitGps',b.id):'')+'</div>';
  if(peopleMode)detail+=section('主管（'+leads.length+'）',edit?button('指定主管','grantUnit',unit.id):'',leads.map(m=>personRow(m,unit)).join('')||empty('尚未指定主管'))+section('直屬人員（'+direct.length+'）',edit?button('加入現有人員','assignUnit',unit.id)+'<button type="button" class="btn small primary" data-org="invite" data-unit="'+esc(unit.id)+'">＋ 新增員工</button>':'',direct.map(m=>personRow(m,unit)).join('')||empty('尚未配置人員'))+(inactive.length?section('非在職人員（'+inactive.length+'）','',inactive.map(m=>personRow(m,unit)).join('')):'');
  detail+=section('下級單位（'+kids.length+'）',edit&&!peopleMode?addChild(unit):'',kids.map(u=>'<div class="wf-org-child-row"><strong>'+esc(u.name)+'</strong>'+(peopleMode?'<span class="muted">'+count(u.id)+' 人</span>':'')+button('查看','selectUnit',u.id)+'</div>').join('')||empty('無下級單位'));
 }else detail=empty(peopleMode?'請先建立組織，或查看未分配組織人員':'請新增組織單位');
 return '<div class="wf-org-workspace"><div class="wf-org-tabs" aria-label="獨立體系">'+roots.map(r=>'<button type="button" class="wf-org-tab'+(st.root===r.id&&!st.unassigned?' active':'')+'" aria-pressed="'+(st.root===r.id&&!st.unassigned)+'" data-org="selectUnit" data-id="'+esc(r.id)+'">'+esc(r.name)+(peopleMode?' <small>'+count(r.id)+'</small>':'')+'</button>').join('')+(edit&&!peopleMode?'<button type="button" class="wf-org-tab" data-org="department" aria-label="新增獨立體系">＋</button>':'')+'</div><div class="wf-org-layout"><aside class="wf-org-sidebar"><div class="wf-org-section-title"><strong>組織架構</strong>'+(edit&&unit&&!peopleMode?addChild(unit):'')+'</div>'+(root?node(root):empty('尚未建立體系'))+(peopleMode?'<div class="wf-org-unassigned">'+button('未分配組織人員（'+unassigned.length+'）','unassigned')+'</div>':'')+'</aside><div class="wf-org-detail">'+detail+'</div></div></div>';
}

/* Advanced organization workspace. Shared by the real and local trial modes. */
function wfOrgReviewKinds(){return [['leave','請假'],['overtime','加班'],['correction','補卡'],['swap','換班'],['availability','可排班時段'],['leave_cancellation','請假取消'],['leave_amendment','請假日期變更']];}
function wfOrgKindChecks(name,selected=null){return '<div class="flex" style="flex-wrap:wrap;gap:8px">'+wfOrgReviewKinds().map(([k,label])=>'<label><input type="checkbox" name="'+name+'" value="'+k+'" '+(selected===null||selected.includes(k)?'checked':'')+'> '+label+'</label>').join('')+'</div>';}
function wfOrgSecondaryFields(member=null){
 const units=app.data?.departments||[],selected=member?.org_secondary_unit_ids||[];
 return {name:'wf_org_secondary',label:'兼任組織（可複選）',wide:true,html:'<div style="max-height:160px;overflow:auto">'+units.map(d=>'<label style="display:block"><input type="checkbox" name="wf_org_secondary" value="'+esc(d.id)+'" '+(selected.includes(d.id)?'checked':'')+'> '+esc(wfOrgChain(d.id,units).map(u=>u.name).join(' / '))+'</label>').join('')+'</div>'};
}
function wfOrgEffectiveField(){return {name:'wf_effective',label:'生效日期',wide:true,html:'<input type="date" name="wf_effective" value="'+today()+'" min="'+today()+'" required>'};}
function wfOrgSnapshotLocal(d){
 const fields=['id','display_name','employee_code','branch_id','role','status','job_title','reports_to','department_id','org_secondary_unit_ids','org_managed_unit_ids','org_review_enabled','org_review_kinds','org_schedule_write_enabled'];
 const pick=(x,keys)=>Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,x[k]]));
 return {format:'work-org-v1',tenant_id:d.tenant.id,units:(d.departments||[]).map(x=>pick(x,['id','name','branch_id','parent_department_id','cross_location'])),members:(d.members||[]).map(x=>pick(x,fields)),levels:pick(d.attendanceRules||{},['org_level_names','org_schedule_level','org_schedule_scope'])};
}
function wfOrgTrialCapture(d){
 if(!d?.tenant||!Array.isArray(d.departments)||!Array.isArray(d.members))return;
 const snapshot=wfOrgSnapshotLocal(d),history=d.orgHistory||(d.orgHistory=[]);
 if(JSON.stringify(history[history.length-1]?.snapshot)!==JSON.stringify(snapshot))history.push({at:new Date().toISOString(),snapshot});
}
// Preserve already-assigned trial work; a changed organization does not automatically transfer an approval.
function wfOrgTrialLostReviewCounts(before,after){
 const tenant=before?.tenant?.id;
 const lost=new Map();
 if(!tenant||before.tenant.is_demo!==true||after?.tenant?.id!==tenant||after.tenant.is_demo!==true)return lost;
 const active=data=>new Map((data.members||[]).filter(m=>m.tenant_id===tenant&&m.status==='active').map(m=>[m.id,m]));
 const priorMembers=active(before),nextMembers=active(after);
 for(const request of before.requests||[]){
  if(request.tenant_id!==tenant||request.status!=='pending'||!request.id||!request.reviewer_member_id||
     !wfTrialRoutedRequestKind(request.kind))continue;
  if(!wfTrialRequestReviewer(before,priorMembers.get(request.member_id),request.kind,request.reviewer_member_id))continue;
  if(wfTrialRequestReviewer(after,nextMembers.get(request.member_id),request.kind,request.reviewer_member_id))continue;
  lost.set(request.kind,(lost.get(request.kind)||0)+1);
 }
 return lost;
}
function wfOrgAssertTrialReviewContinuity(before,after){
 const lost=wfOrgTrialLostReviewCounts(before,after);
 if(!lost.size)return;
 const total=[...lost.values()].reduce((sum,n)=>sum+n,0),types=[...lost].map(([k,n])=>kind(k)+' '+n+' 筆').join('、');
 throw Object.assign(Error('這次異動會讓 '+total+' 筆待審申請失去原審核主管（'+types+'）。請先讓原主管處理，或由本人撤回後，再儲存異動。'),
  {code:'trial_org_open_reviews'});
}
function wfShowTrialOrgReviewBlock(form,message){
 let note=form.querySelector('[data-wf-trial-org-review-block]');
 if(!note){
  note=document.createElement('p');note.className='notice warning';note.setAttribute('role','alert');note.tabIndex=-1;
  note.dataset.wfTrialOrgReviewBlock='';
  (form.querySelector('.modal-actions')||form.lastElementChild)?.before(note);
 }
 note.textContent=message;note.focus({preventScroll:true});note.scrollIntoView({block:'nearest',behavior:'instant'});
}
function wfOrgTrialMerge(d,payload){
 if(payload?.format!=='work-org-v1'||payload.tenant_id!==d.tenant.id)throw Error('匯入格式或企業不符');
 const units=payload.units??[],members=payload.members??[];
 if(!Array.isArray(units)||!Array.isArray(members)||units.length>2000||members.length>10000||new Set(units.map(x=>x.id)).size!==units.length||new Set(members.map(x=>x.id)).size!==members.length)throw Error('匯入資料格式無效或 ID 重複');
 const next=structuredClone(d),lookup=new Map(next.departments.map(x=>[x.id,x]));
 for(const u of units){if(!/^[a-f0-9-]{36}$/i.test(u.id||'')||!String(u.name||'').trim()||String(u.name).trim().length>60||(u.branch_id!=null&&!next.branches.some(b=>b.id===u.branch_id)))throw Error('組織單位資料無效');lookup.set(u.id,{id:u.id,tenant_id:d.tenant.id,name:u.name.trim(),branch_id:u.branch_id||null,parent_department_id:u.parent_department_id||null,cross_location:u.branch_id==null||u.cross_location===true});}
 next.departments=[...lookup.values()];
 for(const u of next.departments){const seen=new Set([u.id]);let id=u.parent_department_id;while(id){if(seen.has(id)||!lookup.has(id))throw Error('組織上級無效或形成循環');seen.add(id);id=lookup.get(id).parent_department_id;}}
 if(Array.isArray(payload.levels?.org_level_names)){const names=wfValidateOrgLevels(payload.levels.org_level_names,payload.levels.org_schedule_level??0,next.departments);next.attendanceRules={...next.attendanceRules,org_level_names:names,org_schedule_level:payload.levels.org_schedule_level??0};}
 else if(Array.isArray(next.attendanceRules?.org_level_names)){const names=[...next.attendanceRules.org_level_names];while(names.length<wfOrgMaxDepth(next.departments)){let n='第 '+(names.length+1)+' 層';while(names.includes(n))n+='（新增）';names.push(n);}next.attendanceRules={...next.attendanceRules,org_level_names:names};}
 const keys=['role','reports_to','job_title','department_id','org_managed_unit_ids','org_review_enabled','org_secondary_unit_ids','org_review_kinds','org_schedule_write_enabled'];
 for(const row of members){const m=next.members.find(x=>x.id===row.id);if(!m)throw Error('找不到本企業員工');if(m.role==='owner')continue;for(const key of keys)if(Object.hasOwn(row,key))m[key]=structuredClone(row[key]);if(!['employee','manager','hr'].includes(m.role))throw Error('角色無效');if(m.role!=='manager'){m.org_managed_unit_ids=null;m.org_review_enabled=true;m.org_schedule_write_enabled=true;}if(m.org_schedule_write_enabled!==undefined&&typeof m.org_schedule_write_enabled!=='boolean')throw Error('排班權限格式無效');const sec=m.org_secondary_unit_ids||[];if(!Array.isArray(sec)||[m.department_id,...sec].filter(Boolean).some(id=>!lookup.has(id)||(!lookup.get(id).cross_location&&lookup.get(id).branch_id!==m.branch_id)))throw Error('組織歸屬無效');m.org_secondary_unit_ids=[...new Set(sec.filter(id=>id!==m.department_id))];if(m.org_managed_unit_ids!==null&&m.org_managed_unit_ids!==undefined&&(!Array.isArray(m.org_managed_unit_ids)||m.org_managed_unit_ids.some(id=>!lookup.has(id))))throw Error('管理範圍無效');if(m.org_review_kinds&&(!Array.isArray(m.org_review_kinds)||m.org_review_kinds.some(k=>!wfOrgReviewKinds().some(([v])=>v===k))))throw Error('審核類型無效');}
 for(const m of next.members){const seen=new Set([m.id]);let id=m.reports_to;while(id){const parent=next.members.find(x=>x.id===id);if(!parent||seen.has(id)||!['owner','manager','hr'].includes(parent.role)||parent.status!=='active')throw Error('主管關係無效或循環');seen.add(id);id=parent.reports_to;}if([m.department_id,...(m.org_secondary_unit_ids||[])].filter(Boolean).some(id=>!lookup.has(id)||(!lookup.get(id).cross_location&&lookup.get(id).branch_id!==m.branch_id)))throw Error('仍有不相容的組織歸屬');}
 wfOrgAssertTrialReviewContinuity(d,next);
 return {data:next,result:{units:units.length,members:members.length}};
}
function wfOrgTrialApplyDue(d){
 const pending=(d.orgPlans||[]).filter(p=>p.status==='pending'&&p.effective_on<=today()).sort((a,b)=>a.effective_on.localeCompare(b.effective_on)||a.created_at.localeCompare(b.created_at));
 if(!pending.length)return;
 for(const p of pending){try{const next=wfOrgTrialMerge(d,p.payload).data;d.departments=next.departments;d.members=next.members;d.attendanceRules=next.attendanceRules;p.status='applied';}catch(e){p.status='failed';p.error=e.message;}p.processed_at=new Date().toISOString();}
 wfTrialPersist(d);
}
function wfOrgPayload(units=[],members=[],levels=undefined){return {format:'work-org-v1',tenant_id:app.mode==='demo'?DEMO_ID:app.tenantId,units,members,...(levels?{levels}:{})};}
async function wfOrgCommit(payload,effective=today()){
 if(!wfOrgCanEdit()||wfIsEmployeeTrial())throw Error('沒有組織設定權限');
 const workspace=wfWorkspaceScope();
 if(!wfValidWeeklyDate(effective)||effective<today())throw Error('生效日期不可早於今天');
 const future=effective>today();
 if(app.mode==='demo'){
  const d=wfTrialRead(),checked=wfOrgTrialMerge(d,payload);
  if(future){d.orgPlans=[...(d.orgPlans||[]),{id:crypto.randomUUID(),effective_on:effective,payload,units:checked.result.units,members:checked.result.members,status:'pending',created_at:new Date().toISOString()}];wfTrialPersist(d);}
  else{wfTrialSetup.orgMembers.clear();wfTrialSetup.orgDepartments=[];wfTrialPersist(checked.data);}
 }else{
  if(future)await call('/rest/v1/rpc/wm_org_plan_change','POST',{p_tenant:app.tenantId,p_effective:effective,p_payload:payload},app.token);
  else await call('/rest/v1/rpc/wm_org_import','POST',{p_tenant:app.tenantId,p_payload:payload,p_preview:false},app.token);
 }
 if(workspace!==wfWorkspaceScope())return;closeModal();await reload(true);banner(future?'已排定組織異動生效日期':'組織設定已更新');
}
function wfOrgPlanLabel(plan,d){
 const payload=plan?.payload,parts=[];
 if(payload?.format==='work-org-v1'&&payload.tenant_id===d.tenant?.id&&payload.tenant_id){
  const units=Array.isArray(payload.units)?payload.units:[],members=Array.isArray(payload.members)?payload.members:[];
  for(const u of units.slice(0,3)){
   if(!u?.id||typeof u.name!=='string')continue;
   const parent=Object.hasOwn(u,'parent_department_id')?(u.parent_department_id?(units.find(x=>x?.id===u.parent_department_id)?.name||d.departments?.find(x=>x.id===u.parent_department_id)?.name||'未取得上級名稱'):'無（獨立體系）'):'未提供';
   parts.push(u.name+'（預定上級：'+parent+'）');
  }
  for(const m of members.slice(0,3-parts.length)){const who=d.members?.find(x=>x.id===m?.id);if(who)parts.push('人員：'+who.display_name);}
  if(parts.length&&units.length+members.length>parts.length)parts.push('另有 '+(units.length+members.length-parts.length)+' 筆');
 }
 return parts.length?parts.join('、'):'未提供對象明細';
}
function wfOrgPlanReference(plan){return plan?.id?'異動編號：'+plan.id:'無異動編號';}
function wfOrgAdvancedPanel(){
 if(!wfOrgCanEdit()||wfIsEmployeeTrial())return '';
 const d=app.data||{},grants=d.orgDelegations||[],plans=d.orgPlans||[];
 const names=Object.fromEntries(wfOrgReviewKinds());
 return panel('組織進階管理','<div class="flex" style="flex-wrap:wrap"><button type="button" class="btn" data-org="delegation">＋ 代理審核</button><button type="button" class="btn" data-org="history">歷史組織圖</button><button type="button" class="btn" data-org="exportOrg">匯出組織 JSON</button><button type="button" class="btn" data-org="importOrg">批次匯入／預覽</button></div><div id="wfOrgAdvancedLists">'+
 (grants.length?'<h3>代理審核</h3>'+table(['原主管','代理人','期間','授權類型','狀態'],grants.map(g=>tr([personLabel(g.principal_id),personLabel(g.delegate_id),esc(g.starts_on+' ～ '+g.ends_on),esc((g.kinds||[]).map(k=>names[k]||k).join('、')),g.revoked_at?'已撤銷':g.ends_on<today()?'已到期':'<button type="button" class="btn small danger" data-org="revokeDelegate" data-id="'+esc(g.id)+'">撤銷</button>']))):'')+
 (plans.length?'<h3>預定異動</h3>'+wfManageTable(['異動對象','生效日','狀態','操作'],plans.map(p=>[esc(wfOrgPlanLabel(p,d))+wfManageSub((p.units??p.payload?.units?.length??0)+' 單位／'+(p.members??p.payload?.members?.length??0)+' 人員')+wfManageSub(wfOrgPlanReference(p)),esc(p.effective_on),esc(({pending:'等待生效',applied:'已生效',failed:'失敗',cancelled:'已取消'})[p.status]||p.status)+(p.error?'<br><small>'+esc(p.error)+'</small>':''),p.status==='pending'?'<button type="button" class="btn small danger" data-org="cancelPlan" data-id="'+esc(p.id)+'">取消</button>':'—']),'plan'):'')+'</div>');
}
function wfOrgHistoryChart(snapshot){
 const units=snapshot.units||[],members=snapshot.members||[],seen=new Set(),lookup=new Map(units.map(u=>[u.id,u]));
 const draw=u=>{if(seen.has(u.id))return '';seen.add(u.id);const {direct:people,leads}=wfOrgUnitPeople(members,u.id);return '<div class="org-node"><div class="org-surface" style="padding:12px"><strong>'+esc(u.name)+'</strong><p class="muted">主管：'+esc(leads.map(m=>m.display_name+(m.job_title?'（'+m.job_title+'）':'')).join('、')||'—')+'</p><strong>直屬人員（'+people.length+'）</strong>'+people.map(m=>'<div>'+esc(m.display_name)+(m.department_id!==u.id?'（兼任）':'')+'</div>').join('')+'</div><div class="org-children">'+units.filter(x=>x.parent_department_id===u.id).map(draw).join('')+'</div></div>';};
 return '<div class="org-tree">'+units.filter(u=>!lookup.has(u.parent_department_id)).map(draw).join('')+units.filter(u=>!seen.has(u.id)).map(draw).join('')+((members.filter(m=>m.status==='active'&&!lookup.has(m.department_id)&&!(m.org_secondary_unit_ids||[]).some(id=>lookup.has(id)))).length?'<div class="org-surface"><h3>未分配組織人員</h3>'+members.filter(m=>m.status==='active'&&!lookup.has(m.department_id)&&!(m.org_secondary_unit_ids||[]).some(id=>lookup.has(id))).map(m=>'<div>'+esc(m.display_name)+'</div>').join('')+'</div>':'')+'</div>';
}
function wfOrgDownload(snapshot){const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Work-組織-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const wfOrgDelegationForms=new WeakMap();
async function wfOrgAdvancedClick(b){
 const name=b.dataset.org;if(!['delegation','history','exportOrg','importOrg','revokeDelegate','cancelPlan'].includes(name))return false;
 if(!wfOrgCanEdit()||wfIsEmployeeTrial())throw Error('沒有組織設定權限');
 if(name==='delegation'){
  const managers=(app.data.members||[]).filter(m=>m.status==='active'&&m.role==='manager'&&(app.mode==='demo'||m.user_id));
  if(managers.length<2)throw Error('至少需要兩位在職主管');
  openModal('新增代理審核',modalForm('wf_org_delegation',[{name:'principal',label:'原主管',html:selectField('principal',options(managers,m=>m.display_name))},{name:'delegate',label:'代理主管',html:selectField('delegate',options(managers,m=>m.display_name,managers[1].id))},{name:'start',label:'開始日期',html:input('start','date',today())},{name:'end',label:'結束日期',html:input('end','date',dayAdd(today(),7))},{name:'kinds',label:'代理申請類型',wide:true,html:wfOrgKindChecks('kinds')}],'儲存代理'));
  const form=$('overlay').querySelector('[data-form="wf_org_delegation"]');
  if(form)wfOrgDelegationForms.set(form,{scope:wfWorkspaceScope(),actor:role(),sent:false});
 }else if(name==='history'){
  openModal('歷史組織圖',modalForm('wf_org_history',[{name:'at',label:'查詢時間（台灣）',wide:true,html:input('at','datetime-local',taiDay(new Date().toISOString())+'T'+taiTime(new Date().toISOString()))}],'查詢')+'<div id="wfOrgHistoryResult"></div>');
 }else if(name==='exportOrg'){
  if(b.disabled)return true;
  const scope=wfWorkspaceScope(),tenant=app.mode==='demo'?app.data?.tenant?.id:app.tenantId;
  const current=()=>scope===wfWorkspaceScope()&&app.tab==='org'&&b.isConnected&&wfOrgCanEdit()&&!wfIsEmployeeTrial();
  b.disabled=true;
  try{
   const snap=app.mode==='demo'?wfOrgSnapshotLocal(app.data):await call('/rest/v1/rpc/wm_org_snapshot','POST',{p_tenant:tenant,p_at:null},app.token);
   if(!current())return true;
   if(!tenant||snap?.format!=='work-org-v1'||snap.tenant_id!==tenant||!Array.isArray(snap.units)||!Array.isArray(snap.members))
    throw Error('無法核對目前企業的組織資料，未下載檔案。');
   wfOrgDownload(snap);
  }catch(err){if(current())throw err;}
  finally{b.disabled=false;}
 }else if(name==='importOrg'){
  openModal('批次匯入組織',modalForm('wf_org_import',[{name:'file',label:'組織 JSON 檔',wide:true,html:'<input type="file" name="file" accept=".json,application/json">'},{name:'payload',label:'或貼上 JSON',wide:true,html:'<textarea name="payload" rows="5" placeholder="可先匯出本企業的組織 JSON 作為範本"></textarea>'},wfOrgEffectiveField()],'驗證與預覽')+'<div id="wfOrgImportResult"></div><p class="muted">只新增／修改檔案中列出的組織單位及既有員工設定，不刪除未列出的資料。</p>');
 }else{
  if(b.disabled)return true;
  const plan=name==='cancelPlan'?(app.data?.orgPlans||[]).find(p=>p.id===b.dataset.id&&p.status==='pending'):null;
  if(name==='cancelPlan'&&!plan)throw Error('這筆異動已不是等待生效，請更新清單。');
  if(!confirm(plan?['確定取消這筆預定異動？',plan.effective_on,wfOrgPlanLabel(plan,app.data),wfOrgPlanReference(plan)].join('\n'):'確定撤銷代理權限？'))return true;
  if(app.mode==='demo'){const d=wfTrialRead(),row=(name==='revokeDelegate'?d.orgDelegations:d.orgPlans)?.find(x=>x.id===b.dataset.id);if(!row)throw Error('找不到紀錄');if(name==='revokeDelegate')row.revoked_at=new Date().toISOString();else{if(row.status!=='pending')throw Error('這筆異動已不是等待生效，請更新清單。');row.status='cancelled';}wfTrialPersist(d);}
  else{
   const scope=wfWorkspaceScope(),actor=role(),tenant=app.tenantId,token=app.token,id=b.dataset.id;
   const current=()=>scope===wfWorkspaceScope()&&actor===role()&&app.tab==='org'&&wfOrgCanEdit()&&!wfIsEmployeeTrial();
   if(!current()||!b.isConnected||!tenant||!token||!id||b.disabled)return true;
   const revoke=name==='revokeDelegate',key=revoke?'revoked':'cancelled';
   const unconfirmed=()=>Error('無法確認處理結果，請重新載入核對，不要重複送出。');
   let confirmed=false,uncertain=false;
   b.disabled=true;
   try{
    const receipt=await call('/rest/v1/rpc/'+(revoke?'wm_org_revoke_delegation':'wm_org_cancel_plan'),'POST',{p_tenant:tenant,p_id:id},token,false);
    if(receipt?.[key]!==true){uncertain=true;throw unconfirmed();}
    confirmed=true;
    if(current()&&b.isConnected)await reload(true);
   }catch(error){
    if(!confirmed&&(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500))uncertain=true;
    if(current()&&b.isConnected)throw uncertain?unconfirmed():error;
   }finally{
    if(!confirmed&&!uncertain)b.disabled=false;
   }
   return true;
  }
  await reload(true);
 }
 return true;
}
async function wfOrgAdvancedSubmit(form,f,grants){
 const type=form.dataset.form,effective=f.wf_effective||today();
 if(['wf_org_department','wf_org_edit'].includes(type)&&(!wfValidWeeklyDate(effective)||effective<today()))throw Error('生效日期不可早於今天');
 if(type==='wf_org_department'&&app.mode!=='demo'&&!f.branch_id)throw Error('正式資料庫目前仍需設定地址；試用版可留空。');
 if(['wf_org_department','wf_org_edit'].includes(type)&&(effective>today()||app.mode==='demo')){
  const units=type==='wf_org_department'?[{id:f.p_unit||crypto.randomUUID(),name:f.name,branch_id:f.branch_id||null,parent_department_id:f.parent_department_id||null,cross_location:!f.branch_id||form.elements.namedItem('cross_location').checked}]:[];
  const members=type==='wf_org_edit'?[{id:f.p_member,role:f.p_role,reports_to:f.p_reports_to||null,job_title:f.p_job_title||'',department_id:f.p_department||null,org_managed_unit_ids:grants.p_units,org_review_enabled:grants.p_review,org_secondary_unit_ids:grants.p_secondary,org_review_kinds:grants.p_kinds,org_schedule_write_enabled:grants.p_schedule_write}]:[];
  await wfOrgCommit(wfOrgPayload(units,members),effective);if(units.length&&effective===today()){wfOrgSelect(units[0].id);wfOrgView();}return true;
 }
 if(type==='wf_org_delegation'){
  const kinds=[...new FormData(form).getAll('kinds')];if(f.principal===f.delegate||!kinds.length||!wfValidWeeklyDate(f.start)||!wfValidWeeklyDate(f.end)||f.end<f.start||f.end<today())throw Error('請確認代理主管、日期及申請類型');
  const origin=wfOrgDelegationForms.get(form),tenant=app.tenantId,token=app.token;
  const context=()=>origin?.scope===wfWorkspaceScope()&&origin.actor===role()&&app.tab==='org'&&wfOrgCanEdit()&&!wfIsEmployeeTrial();
  const current=()=>form.isConnected&&context();
  if(!current())throw Error('企業或登入身分已變更，請重新開啟代理設定。');
  if(origin.sent)return true;
  const demo=app.mode==='demo';
  const active=id=>(app.data?.members||[]).some(m=>m.id===id&&m.status==='active'&&m.role==='manager'&&(demo||m.user_id));
  if(!active(f.principal)||!active(f.delegate))throw Error('請選擇此企業中兩位在職主管');
  if(demo){const d=wfTrialRead();d.orgDelegations=[...(d.orgDelegations||[]),{id:crypto.randomUUID(),principal_id:f.principal,delegate_id:f.delegate,starts_on:f.start,ends_on:f.end,kinds,created_at:new Date().toISOString()}];wfTrialPersist(d);}
  else{
   origin.sent=true;
   try{
    const received=await call('/rest/v1/rpc/wm_org_save_delegation','POST',{p_tenant:tenant,p_principal:f.principal,p_delegate:f.delegate,p_start:f.start,p_end:f.end,p_kinds:kinds},token,false);
    if(!wfPunchUuid(received?.id))throw Error('缺少代理設定編號');
   }catch{
    if(current())banner('無法確認代理是否已儲存，請回原企業核對代理紀錄，不要直接重送。',true);
    return true;
   }
  }
  if(!current())return true;
  closeModal();try{await reload(true);}catch{}
  if(context()&&!$('overlay').querySelector('form'))banner('代理設定已儲存');
  return true;
 }
 if(type==='wf_org_history'){
  const submit=form.querySelector('[type="submit"]'),atField=form.elements.namedItem('at');
  const result=form.closest('.modal')?.querySelector('#wfOrgHistoryResult');
  const scope=wfWorkspaceScope(),tenant=app.tenantId,acting=role(),demo=app.mode==='demo';
  const current=()=>Boolean(result?.isConnected&&form.isConnected&&app.tab==='org'&&
    form.closest('.modal')?.querySelector('#wfOrgHistoryResult')===result&&scope===wfWorkspaceScope()&&
    role()===acting&&wfOrgCanEdit()&&!wfIsEmployeeTrial()&&
    form.elements.namedItem('at')===atField&&atField?.value===f.at);
  if(!current()){if(submit?.isConnected)submit.disabled=false;return true;}
  result.textContent='';
  try{
   const local=typeof f.at==='string'&&/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d$/.exec(f.at);
   if(!local||!wfValidWeeklyDate(local[1]))throw Error('請選擇有效時間');
   const at=new Date(f.at+':59+08:00');if(!Number.isFinite(at.getTime()))throw Error('請選擇有效時間');if(at.getTime()>Date.now()+60000)throw Error('不能查詢未來的歷史版本');const iso=new Date(Math.min(at.getTime(),Date.now())).toISOString();
   let snapshot;if(demo){const rows=app.data.orgHistory||[];snapshot=[...rows].reverse().find(x=>Date.parse(x.at)<=Date.parse(iso))?.snapshot;if(!snapshot)throw Error('此時間早於可查詢的組織歷史');}
   else snapshot=await call('/rest/v1/rpc/wm_org_snapshot','POST',{p_tenant:tenant,p_at:iso},app.token);
   if(!current())return true;
   if(snapshot?.format!=='work-org-v1'||snapshot.tenant_id!==tenant||!Array.isArray(snapshot.units)||
     !Array.isArray(snapshot.members)||(!demo&&Date.parse(snapshot.as_of)!==Date.parse(iso)))
    throw Error('無法核對這次查詢的企業或時間，未顯示歷史組織圖。');
   result.innerHTML='<p class="muted">查詢時間（台灣）：'+esc(taiStamp(iso))+'</p>'+wfOrgHistoryChart(snapshot);
  }catch(error){if(current())throw error;}
  finally{if(submit?.isConnected)submit.disabled=false;}
  return true;
 }
 if(type==='wf_org_import'){
  const scope=wfWorkspaceScope(),actor=role(),demo=app.mode==='demo',tenant=demo?app.data?.tenant?.id:app.tenantId,token=app.token;
  const fileField=form.elements.namedItem('file'),jsonField=form.elements.namedItem('payload'),dateField=form.elements.namedItem('wf_effective'),submit=form.querySelector('[type="submit"]');
  const file=fileField?.files?.[0],text=jsonField?.value,chosenDate=dateField?.value;
  const current=()=>form.isConnected&&app.tab==='org'&&scope===wfWorkspaceScope()&&actor===role()&&wfOrgCanEdit()&&!wfIsEmployeeTrial()&&(app.mode==='demo')===demo&&
   form.elements.namedItem('file')===fileField&&form.elements.namedItem('payload')===jsonField&&form.elements.namedItem('wf_effective')===dateField&&
   fileField?.files?.[0]===file&&jsonField?.value===text&&dateField?.value===chosenDate;
  const stop=()=>{if(form.isConnected&&submit)submit.disabled=false;return true;};
  if(!current())return stop();
  if(file&&file.size>3000000)throw Error('檔案超過 3 MB');
  let raw;try{raw=file?await file.text():text;}catch(error){if(!current())return stop();throw error;}
  if(!current())return stop();
  let payload;try{payload=JSON.parse(raw);}catch{throw Error('請提供有效 JSON 檔案');}
  if(!tenant||payload?.format!=='work-org-v1'||payload.tenant_id!==tenant)throw Error('匯入格式或企業不符');
  const units=payload.units??[],members=payload.members??[];
  if(!Array.isArray(units)||!Array.isArray(members))throw Error('匯入資料格式無效');
  let result;try{result=demo?wfOrgTrialMerge(wfTrialRead(),payload).result:await call('/rest/v1/rpc/wm_org_import','POST',{p_tenant:tenant,p_payload:payload,p_preview:true},token);}
  catch(error){if(!current())return stop();throw error;}
  if(!current())return stop();
  if(!Number.isSafeInteger(result?.units)||result.units!==units.length||!Number.isSafeInteger(result.members)||result.members<0||result.members>members.length)
   throw Error('無法確認這次組織匯入預覽，未儲存。');
  if(!confirm('預覽驗證通過：'+result.units+' 個組織單位、'+result.members+' 位員工。'+(effective>today()?'於 '+effective+' 生效。':'立即套用。')+'確定儲存？')||!current())return stop();
  await wfOrgCommit(payload,effective);return true;
 }

 return false;
}

let wfOrgRenderedScope=null;
function wfOrgView(){
 const edit=wfOrgCanEdit(),units=app.data?.departments||[],content=$('appContent'),scope=wfWorkspaceScope();
 // Keep disclosures only while redrawing this workspace's existing organization view.
 const prior=edit&&wfOrgRenderedScope===scope?content.querySelector('.wf-org-settings'):null;
 const settingsOpen=prior?.open,legacyOpen=prior?.querySelector('.wf-org-legacy-scope')?.open;
 wfOrgRenderedScope=edit?scope:null;
 heading();
 content.innerHTML='<div class="org-surface wf-manage-panel">'+wfManageHeader('org','組織管理',units.filter(u=>!u.parent_department_id).length+' 個獨立體系 · '+units.length+' 個組織單位',edit)+(wfManageMode('org')==='tree'?wfOrgChart(false):wfManageUnitTable())+'</div>'+(edit?'<details class="wf-org-settings"'+(settingsOpen?' open':'')+'><summary>組織權限及進階管理</summary>'+wfOrgScheduleSettings(legacyOpen)+wfOrgAdvancedPanel()+'</details>':'');
}
function wfOrgManagerFields(member=null){
 const units=app.data?.departments||[],selected=member?.org_managed_unit_ids,explicit=Array.isArray(selected)||!member;
 return [{name:'wf_org_mode',label:'主管管理範圍',wide:true,html:'<select id="wf_org_mode" name="wf_org_mode"><option value="units" '+(explicit?'selected':'')+'>指定組織單位（包含下級）</option><option value="legacy" '+(!explicit?'selected':'')+'>依直屬主管關係</option></select>'},{name:'wf_org_units',label:'授權管理的單位（可複選）',wide:true,html:'<div id="wfOrgUnitGrantList" style="max-height:220px;overflow:auto">'+units.map(d=>'<label style="display:block;padding:4px 0"><input type="checkbox" name="wf_org_units" value="'+esc(d.id)+'" '+(selected?.includes(d.id)?'checked':'')+'> '+esc(wfOrgChain(d.id,units).map(u=>u.name).join(' / '))+'</label>').join('')+'</div>'},{name:'wf_org_review',label:'簽核權限',wide:true,html:'<label><input type="checkbox" name="wf_org_review" '+(member?.org_review_enabled!==false?'checked':'')+'> 允許核准／駁回管理範圍內的差勤申請</label>'},{name:'wf_org_kinds',label:'可審核的申請類型',wide:true,html:wfOrgKindChecks('wf_org_kinds',member?.org_review_kinds??null)},{name:'wf_org_schedule_write',label:'排班修改權限',wide:true,html:'<label><input type="checkbox" name="wf_org_schedule_write" '+(member?.org_schedule_write_enabled!==false?'checked':'')+'> 允許新增、調整、發布及取消班次</label>'}];
}
function wfOrgBindManagerFields(){const form=$('overlay').querySelector('form');if(!form)return;const roleSelect=form.elements.namedItem('p_role'),mode=form.elements.namedItem('wf_org_mode');if(!roleSelect||!mode)return;const update=()=>{for(const id of ['wf_org_mode','wf_org_units','wf_org_review','wf_org_kinds','wf_org_schedule_write']){const label=form.querySelector('label[for="'+id+'"]');if(label)label.closest('.field').hidden=roleSelect.value!=='manager';}const list=$('wfOrgUnitGrantList');if(list)list.hidden=mode.value!=='units';};roleSelect.addEventListener('change',update);mode.addEventListener('change',update);update();}
function wfOrgGrantPayload(form,f){return {p_units:f.p_role==='manager'&&f.wf_org_mode==='units'?[...new FormData(form).getAll('wf_org_units')]:null,p_review:f.p_role!=='manager'||form.elements.namedItem('wf_org_review')?.checked===true,p_secondary:[...new FormData(form).getAll('wf_org_secondary')].filter(id=>id!==f.p_department),p_kinds:f.p_role==='manager'?[...new FormData(form).getAll('wf_org_kinds')]:wfOrgReviewKinds().map(([k])=>k),p_schedule_write:f.p_role!=='manager'||form.elements.namedItem('wf_org_schedule_write')?.checked===true};}
function wfTrialInviteEmail(value){return typeof value==='string'?value.trim().toLowerCase():'';}
function wfTrialInviteMatches(data,email,tenant){
 const key=wfTrialInviteEmail(email);
 if(!key||!tenant||data?.tenant?.id!==tenant||data.tenant.is_demo!==true)return [];
 return (data.trialInvites||[]).filter(i=>i&&(!i.tenant_id||i.tenant_id===tenant)&&wfTrialInviteEmail(i.email)===key);
}
function wfShowTrialInviteConflict(form,matches){
 let alert=form.querySelector('[data-wf-trial-invite-conflict]');
 const email=form.elements.p_email;
 if(!alert){
  alert=document.createElement('div');alert.className='notice warning';alert.id='wfTrialInviteConflict';
  alert.setAttribute('role','alert');alert.dataset.wfTrialInviteConflict='';
  email.after(alert);
 }
 const names=matches.length===1&&matches[0].name?'<p>原邀請：<strong>'+esc(matches[0].name)+'</strong></p>':
  (matches.length>1?'<p>此瀏覽器已有 '+matches.length+' 筆舊邀請，未自動合併或刪除。</p>':'');
 const title=matches.length===1?'這個 Email 已有一筆試用邀請':'這個 Email 已有多筆試用邀請';
 alert.innerHTML='<p><strong>'+title+'</strong>，沒有建立新的員工，也沒有更新原本的資料。</p>'+
  names+'<p>請回「邀請紀錄」查核原邀請，或輸入另一位員工的 Email。</p>';
 email.setAttribute('aria-invalid','true');email.setAttribute('aria-describedby',alert.id);email.focus();
 email.addEventListener('input',()=>{
  alert.remove();email.removeAttribute('aria-invalid');email.removeAttribute('aria-describedby');
 },{once:true});
}
function wfTrialInviteDepartments(workspace,branchId){
 const tenant=workspace?.tenant?.id;if(!tenant||!branchId)return [];
 return (workspace.departments||[]).filter(d=>d.tenant_id===tenant&&(d.cross_location===true||d.branch_id===branchId));
}
function wfTrialInviteReviewers(workspace,branchId,departmentId,secondary=[]){
 const tenant=workspace?.tenant?.id;if(!tenant||!branchId)return [];
 const allowed=new Set(wfTrialInviteDepartments(workspace,branchId).map(x=>x.id));
 if([departmentId,...secondary].filter(Boolean).some(id=>!allowed.has(id)))return [];
 return (workspace.members||[]).filter(actor=>
  actor.tenant_id===tenant&&actor.status==='active'&&
  wfTrialReviewScope(workspace,{status:'active',department_id:departmentId,org_secondary_unit_ids:secondary,reports_to:actor.id},'leave',actor));
}
function wfBindTrialInviteRouting(form){
 const branchInput=form.elements.p_branch,unitInput=form.elements.p_department,managerInput=form.elements.p_reports_to;
 const update=()=>{
  const departments=wfTrialInviteDepartments(app.data,branchInput.value),priorUnit=unitInput.value,priorManager=managerInput.value;
  unitInput.innerHTML='<option value="">不指定部門</option>'+options(departments,d=>d.name,priorUnit);
  const secondary=new FormData(form).getAll('wf_org_secondary').filter(id=>id!==unitInput.value);
  const managers=wfTrialInviteReviewers(app.data,branchInput.value,unitInput.value,secondary);
  managerInput.innerHTML='<option value="">不指定上級主管</option>'+
   options(managers,m=>m.display_name+' · '+(m.job_title||WF_ROLES[m.role]),priorManager);
  $('wfTrialInviteRoutingHint').textContent=managerInput.value?'員工的試用請假會送交這位主管。':
   managers.length?'如需試用請假及主管核准，請選擇可審核的直屬主管。':'目前選擇的組織沒有可審核請假的主管，請先選擇適合的地點與組織。';
 };
 form.addEventListener('change',e=>{
  if(['p_branch','p_department','p_reports_to','wf_org_secondary'].includes(e.target.name))update();
 });
 update();
}
function wfInviteModal(unitId=''){
 if(!wfOrgCanEdit())throw Error('只有企業管理者可以邀請員工');
 const trial=app.mode==='demo';
 const supervisor={name:'p_reports_to',label:'直屬主管',html:'<select name="p_reports_to" id="p_reports_to"'+(trial?' aria-describedby="wfTrialInviteRoutingHint"':'')+'>'+wfManagerOptions()+'</select>'+
  (trial?'<p id="wfTrialInviteRoutingHint" class="muted" role="status"></p>':'')};
 openModal(trial?'模擬邀請員工（不寄信）':'邀請員工加入企業',modalForm('wf_org_invite',[
 {name:'p_email',label:'員工登入 Email',wide:true,html:'<input name="p_email" id="p_email" type="email" required placeholder="staff@company.com" autocomplete="off">'},
 {name:'p_name',label:'姓名',html:input('p_name','text','','maxlength="60"')},
 {name:'p_role',label:'帳號角色',html:selectField('p_role',wfRoleOptions())},
 {name:'p_job_title',label:'職位',html:'<input name="p_job_title" id="p_job_title" maxlength="80" placeholder="例如：門市專員">'},
 ...(!trial?[supervisor]:[]),
 {name:'p_branch',label:'地點名稱',html:selectField('p_branch',options(app.data.branches||[],wfLocationLabel,(app.data.departments||[]).find(d=>d.id===unitId)?.branch_id))},
 {name:'p_department',label:'所屬組織單位',html:'<select name="p_department" id="p_department">'+wfDeptOptions(unitId)+'</select>'},
 ...(trial?[supervisor]:[]),wfOrgSecondaryFields(),...wfOrgManagerFields()
 ],app.mode==='demo'?'模擬建立邀請':'產生專屬邀請連結')+'<p class="org-form-tip">'+(app.mode==='demo'?'請使用虛構資料。本次僅模擬邀請結果，不會寄信或建立登入憑證。':'邀請連結僅能由指定 Email 完成驗證與綁定，7 天後失效，且只能使用一次。平台不會自動替員工設定密碼。')+'</p>');
 wfOrgBindManagerFields();const form=$('overlay').querySelector('form');if(trial)wfBindTrialInviteRouting(form);if(unitId){const cb=[...form.querySelectorAll('[name="wf_org_units"]')].find(x=>x.value===unitId);if(cb)cb.checked=true;}
}
function wfEditModal(id){
 if(!wfOrgCanEdit())throw Error('只有企業管理者可以編輯組織');
 const m=(app.data?.members||[]).find(x=>x.id===id);
 if(!m||!wfManageCanEditMember(m))throw Error('沒有編輯此員工的權限');
 const supervisor=m.reports_to||'';
 // A missing option must not turn an existing reporting relationship into null.
 const requiresChoice=!!supervisor&&!wfManagerChoices(m.id).some(parent=>parent.id===supervisor);
 const prompt=requiresChoice?'<option value="'+wfOrgChooseSupervisor+'" selected disabled>原直屬主管已不可用，請重新選擇</option>':'';
 openModal('編輯員工 · '+m.display_name,modalForm('wf_org_edit',[
 {name:'p_member',label:'員工身分',wide:true,html:'<input name="p_member" value="'+esc(m.id)+'" type="hidden"><div class="org-edit-subject">'+esc(m.display_name)+'</div>'},
 {name:'p_role',label:'角色權限',html:selectField('p_role',wfRoleOptions(m.role))},
 {name:'p_job_title',label:'職位（自訂）',html:'<input id="p_job_title" name="p_job_title" maxlength="80" placeholder="例如：營運部長、資深專員" value="'+esc(m.job_title||'')+'">'},
 {name:'p_reports_to',label:'直屬主管',html:'<select id="p_reports_to" name="p_reports_to"'+
  (requiresChoice?' aria-describedby="wfOrgSupervisorHint"':'')+'>'+prompt+wfManagerOptions(supervisor,m.id)+'</select>'+
  (requiresChoice?'<p id="wfOrgSupervisorHint" class="muted">請選擇有效主管，或明確選「不指定上級主管」。系統不會自動清除原有直屬關係。</p>':'')},
 {name:'p_department',label:'所屬組織單位',html:wfMemberDepartmentField(m,'p_department')},wfOrgSecondaryFields(m),...wfOrgManagerFields(m),wfOrgEffectiveField()
 ],'儲存組織設定')+
 '<p class="org-form-tip">職位是企業自訂名稱，不會自動授予主管或簽核權限。主管權限依角色與組織授權設定；不能設定跨企業上級，也不能形成循環管理鏈。</p>');
 wfBindMemberOrganizationChoices($('p_department').form,'p_department');wfOrgBindManagerFields();
}
function wfDepartmentModal(parent='',id='',moveOnly=false){
 if(!wfOrgCanEdit())throw Error('只有企業管理者可以設定組織單位');
 const all=app.data?.departments||[],unit=all.find(d=>d.id===id),p=all.find(d=>d.id===parent);
 const allowed=all.filter(d=>d.id!==id&&!wfOrgChain(d.id,all).some(x=>x.id===id));
 const selected=unit?unit.parent_department_id||'':parent;
 const parentOptions='<option value="">無</option>'+allowed.map(d=>'<option value="'+esc(d.id)+'" '+(d.id===selected?'selected':'')+'>'+esc(wfOrgChain(d.id,all).map(x=>x.name).join(' / '))+'</option>').join('');
 openModal(moveOnly?'移動組織單位':unit?'編輯組織單位':parent?'新增下級單位':'新增獨立體系',modalForm('wf_org_department',[
 {name:'p_unit',label:'',html:'<input type="hidden" name="p_unit" value="'+esc(id)+'">',wide:true},
 {name:'name',label:'組織單位名稱',wide:true,html:input('name','text',unit?.name||'','maxlength="60"')},
 {name:'branch_id',label:'地點名稱',wide:true,html:'<select id="branch_id" name="branch_id"><option value="">無</option>'+options(app.data.branches||[],wfLocationLabel,unit?.branch_id||'')+'</select><p class="muted">地址與組織隸屬分開。可在左側「地點管理」新增地址及設定座標。</p>'},
 {name:'parent_department_id',label:'上級單位',wide:true,html:'<select id="parent_department_id" name="parent_department_id">'+parentOptions+'</select>'},
 {name:'cross_location',label:'',html:'<input name="cross_location" type="checkbox" hidden '+(!unit||unit.cross_location?'checked':'')+'>'},wfOrgEffectiveField()
 ],'儲存單位'));const form=$('overlay').querySelector('form');for(const name of ['p_unit','cross_location'])form.elements.namedItem(name)?.closest('.field')?.setAttribute('hidden','');if(moveOnly){for(const name of ['name','branch_id'])form.elements.namedItem(name)?.closest('.field')?.setAttribute('hidden','');}
}
function wfOrgAddressList(){
 heading();
 if(!wfOrgCanEdit()){$('appContent').innerHTML=panel('地點管理','<p>沒有地點管理權限。</p>');return;}
 const branches=app.data.branches||[];
 const rows=branches.map(b=>[esc(b.name),esc(b.address||'未設定'),esc(b.longitude??'—'),esc(b.latitude??'—'),b.gps_required?'強制定位':'未強制','<button type="button" class="btn small" data-org="addressEdit" data-id="'+esc(b.id)+'">編輯</button>']);
 $('appContent').innerHTML='<div class="org-surface wf-manage-panel"><header class="wf-manage-header wf-manage-header-inline"><div class="wf-manage-heading"><h2>地點管理</h2><p>'+branches.length+' 個地點</p></div><div class="wf-manage-top-actions"><button type="button" class="btn primary wf-manage-add" data-org="addressEdit">＋ 新增地點</button></div></header>'+wfManageTable(['地點名稱','地點地址','經度','緯度','GPS 打卡','操作'],rows,'location')+'</div>';
}
// Only load map assets when the workplace editor is opened.
var wfLocationMap=null,wfLeafletReady=null;
function wfDisposeLocationMap(){if(wfLocationMap){wfLocationMap.map.remove();wfLocationMap=null;}}
function wfLocationPoint(form){
 const lat=form.elements.namedItem('latitude').value.trim(),lng=form.elements.namedItem('longitude').value.trim();
 if(!lat||!lng)return null;
 const p=[Number(lat),Number(lng)];return p.every(Number.isFinite)&&Math.abs(p[0])<=85.05112878&&Math.abs(p[1])<=180?p:null;
}
function wfLoadLocationLeaflet(){
 if(window.L?.map)return Promise.resolve(window.L);
 if(!wfLeafletReady)wfLeafletReady=new Promise((resolve,reject)=>{
 const link=document.createElement('link');link.rel='stylesheet';link.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';link.crossOrigin='anonymous';
 const script=document.createElement('script');script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';script.crossOrigin='anonymous';script.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
 let done=false;const finish=(ok)=>{if(done)return;done=true;clearTimeout(timer);if(ok)resolve(window.L);else{link.remove();script.remove();reject(Error('地圖載入失敗'));}};
 const timer=setTimeout(()=>finish(false),15000);let cssReady=false,jsReady=false;const check=()=>{if(cssReady&&jsReady)finish(!!window.L?.map);};link.onload=()=>{cssReady=true;check();};script.onload=()=>{jsReady=true;check();};link.onerror=script.onerror=()=>finish(false);document.head.append(link,script);
 }).catch(e=>{wfLeafletReady=null;throw e;});
 return wfLeafletReady;
}
function wfLocationRadius(form){const n=Number(form.elements.namedItem('radius_m').value);return Number.isFinite(n)&&n>=30&&n<=5000?n:0;}
function wfLocationDraftEdited(form){form.wfLocationDraftVersion=(form.wfLocationDraftVersion||0)+1;}
function wfLocationSetPoint(form,p){
 wfLocationDraftEdited(form);
 form.elements.namedItem('latitude').value=p[0].toFixed(7);form.elements.namedItem('longitude').value=p[1].toFixed(7);
 if(form.wfLocationBaseline)wfLocationResetAvailability(form);
}
// Keep the persisted address and coordinates together for the lifetime of this editor.
function wfLocationDraftPosition(form){
 return Object.fromEntries(['address','latitude','longitude'].map(k=>[k,form.elements.namedItem(k).value]));
}
function wfLocationResetAvailability(form){
 const reset=form.querySelector('#wfLocationReset'),origin=form.wfLocationBaseline;
 if(reset)reset.disabled=!origin||Object.entries(wfLocationDraftPosition(form)).every(([k,v])=>origin[k]===v);
}
function wfRestoreLocationPosition(form){
 const origin=form.wfLocationBaseline;if(!origin)return;
 wfLocationDraftEdited(form);
 for(const [key,value] of Object.entries(origin))form.elements.namedItem(key).value=value;
 form.querySelector('#wfLocationLookupStatus').textContent='已恢復原始地址與座標，其他設定保留。';
 wfLocationResetAvailability(form);
}
async function wfSyncLocationMap(form,{center=false}={}){
 if(!form?.isConnected)return;
 const box=form.querySelector('#wfLocationMap'),note=form.querySelector('#wfLocationMapNote'),reset=form.querySelector('#wfLocationReset');
 if(!box||!note)return;
 let p=wfLocationPoint(form);
 wfLocationResetAvailability(form);
 if(!p){if(wfLocationMap?.form===form){const st=wfLocationMap;if(st.marker)st.map.removeLayer(st.marker);if(st.circle)st.map.removeLayer(st.circle);st.marker=st.circle=null;}note.textContent='請先查詢地址或輸入經緯度，再調整地圖位置。';box.hidden=true;return;}
 box.hidden=false;
 try{
 const L=await wfLoadLocationLeaflet();if(!form.isConnected)return;
 p=wfLocationPoint(form);if(!p){box.hidden=true;return;}
 if(wfLocationMap?.form!==form){
  wfDisposeLocationMap();
  const map=L.map(box,{scrollWheelZoom:false,worldCopyJump:true}).setView(p,18);
  const st=wfLocationMap={form,map,marker:null,circle:null};
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'}).addTo(map);
  tiles.on('tileerror',()=>{if(form.isConnected)note.textContent='部分圖資暫時無法載入，仍可手動輸入座標。';});
  map.on('click',e=>{if(!form.isConnected||!wfLocationPoint(form))return;const q=map.wrapLatLng(e.latlng);wfLocationSetPoint(form,[q.lat,q.lng]);wfSyncLocationMap(form);});
 }
 const st=wfLocationMap;
 if(!st.marker){
  const icon=L.divIcon({className:'wf-location-pin',html:'<svg viewBox="0 0 32 44" width="32" height="44" aria-hidden="true"><path d="M16 42S2 25 2 16a14 14 0 0 1 28 0c0 9-14 26-14 26Z" fill="#63429e" stroke="white" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="white"/></svg>',iconSize:[32,44],iconAnchor:[16,42]});
  st.marker=L.marker(p,{draggable:true,icon,autoPan:true,title:'打卡位置'}).addTo(st.map);
  st.circle=L.circle(p,{radius:wfLocationRadius(form),color:'#63429e',weight:2,fillOpacity:.12,interactive:false}).addTo(st.map);
  st.marker.on('drag',()=>{const q=st.marker.getLatLng(),wrapped=st.map.wrapLatLng(q);wfLocationSetPoint(form,[wrapped.lat,wrapped.lng]);st.circle.setLatLng(q);});
 }else{st.marker.setLatLng(p);st.circle.setLatLng(p);st.circle.setRadius(wfLocationRadius(form));}
 st.map.invalidateSize();if(center)st.map.setView(p,18);note.textContent='直接拖曳紫色圖釘或點選地圖，經緯度將同步更新。';
 }catch(e){if(form.isConnected){box.hidden=true;note.textContent='地圖暫時無法載入，仍可手動輸入經緯度。';}}
}
function wfLocationCoordinateRequirement(form){
 const needed=form.elements.namedItem('gps_required').value==='true';
 for(const name of ['latitude','longitude'])form.elements.namedItem(name).required=needed;
 form.querySelector('#wfLocationCoordinateHint').textContent=needed?
  '強制 GPS 打卡需同時填寫經度與緯度。':'未強制 GPS 時可不填座標；若填寫，經度與緯度請一併填寫。';
}
function wfLocationSaveReceipt(receipt,tenant,id,expected){
 if(!Array.isArray(receipt)||receipt.length!==1)return false;
 const row=receipt[0];
 return !!row&&row.tenant_id===tenant&&typeof row.id==='string'&&/^[0-9a-f-]{36}$/i.test(row.id)&&
  (!id||row.id===id)&&Object.entries(expected).every(([key,value])=>row[key]===value);
}
function wfOrgAddressEdit(id=''){
 if(!wfOrgCanEdit())throw Error('沒有地址管理權限');
 const b=id?branch(id):null;if(id&&!b)throw Error('找不到地址');
 openModal(b?'編輯地點':'新增地點',modalForm('wf_org_address',[
 {name:'p_branch',label:'',wide:true,html:'<input type="hidden" name="p_branch" value="'+esc(id)+'">'},
 {name:'name',label:'地點名稱',wide:true,html:'<input id="name" name="name" required maxlength="120" value="'+esc(b?.name||'')+'" placeholder="例如：台北總店">'},
 {name:'address',label:'地點地址',wide:true,html:'<div class="wf-location-lookup"><input id="address" name="address" maxlength="200" value="'+esc(b?.address||'')+'" placeholder="請輸入完整門牌地址"><button type="button" class="btn" data-org="lookupAddress">查詢經緯度</button></div><p id="wfLocationLookupStatus" class="muted" role="status"></p>'},
 {name:'longitude',label:'經度',html:'<input id="longitude" name="longitude" type="number" min="-180" max="180" step="any" aria-describedby="wfLocationCoordinateHint" value="'+esc(b?.longitude??'')+'">'},
 {name:'latitude',label:'緯度',html:'<input id="latitude" name="latitude" type="number" min="-90" max="90" step="any" aria-describedby="wfLocationCoordinateHint" value="'+esc(b?.latitude??'')+'">'},
 {name:'wf_location_map',label:'',wide:true,html:'<div class="wf-location-map-wrap"><div id="wfLocationMap" aria-label="可拖曳圖釘的打卡位置地圖" hidden></div><div class="wf-location-map-footer"><span id="wfLocationMapNote" class="muted" role="status">正在準備地圖…</span><button type="button" class="btn small" id="wfLocationReset" disabled>恢復原始地址與座標</button></div></div>'},
 {name:'gps_required',label:'強制 GPS 打卡',wide:true,html:selectField('gps_required','<option value="false" '+(!b?.gps_required?'selected':'')+'>否</option><option value="true" '+(b?.gps_required?'selected':'')+'>是</option>')+'<p class="muted" id="wfLocationCoordinateHint" role="status"></p>'},
 {name:'radius_m',label:'允許打卡半徑（公尺）',wide:true,html:input('radius_m','number',b?.radius_m??200,'min="30" max="5000" step="1" required')}
 ],'儲存地點')+'<p class="muted">座標來自 Address 台灣門牌資料，請核對實際打卡位置；查不到時可手動填寫。</p>');
 const form=$('overlay').querySelector('form');form.querySelector('[name="p_branch"]')?.closest('.field')?.setAttribute('hidden','');
 form.wfLocationBaseline=wfLocationDraftPosition(form);
 const addr=form.elements.namedItem('address');addr.addEventListener('input',()=>{wfLocationDraftEdited(form);form.elements.namedItem('longitude').value='';form.elements.namedItem('latitude').value='';form.querySelector('#wfLocationLookupStatus').textContent='地址已修改，請重新查詢或手動填寫座標。';wfSyncLocationMap(form);});
 form.elements.namedItem('gps_required').addEventListener('change',()=>wfLocationCoordinateRequirement(form));
 wfLocationCoordinateRequirement(form);
 form.closest('.modal')?.classList.add('wf-location-editor-modal');
 for(const name of ['longitude','latitude']){
  const input=form.elements.namedItem(name);
  input.addEventListener('input',()=>{wfLocationDraftEdited(form);wfLocationResetAvailability(form);});
  input.addEventListener('change',()=>wfSyncLocationMap(form,{center:true}));
 }
 form.elements.namedItem('radius_m').addEventListener('input',()=>{if(wfLocationMap?.form===form)wfLocationMap.circle?.setRadius(wfLocationRadius(form));});
 form.querySelector('#wfLocationReset').addEventListener('click',()=>{wfRestoreLocationPosition(form);wfSyncLocationMap(form,{center:true});});
 wfSyncLocationMap(form,{center:true});
}
async function wfLookupLocation(button){
 const form=button.closest('form');if(!form||button.disabled||form.dataset.form!=='wf_org_address'||!wfOrgCanEdit())return;
 const address=form.elements.namedItem('address'),raw=address.value.trim(),hint=form.querySelector('#wfLocationLookupStatus');
 if(!raw){hint.textContent='請先輸入地點地址';address.focus();return;}
 const scope=wfWorkspaceScope(),version=form.wfLocationDraftVersion||0;
 const stillHere=()=>form.isConnected&&wfWorkspaceScope()===scope;
 const draftEdited=()=>address.value.trim()!==raw||(form.wfLocationDraftVersion||0)!==version;
 const keepDraft='地址或座標已修改，保留目前位置。';
 button.disabled=true;hint.textContent='正在查詢門牌座標…';
 const submit=form.querySelector('[type="submit"]');submit.disabled=true;
 try{
  const {lookupWorkAddress}=await import('./address-lookup.mjs');
  const result=await lookupWorkAddress(raw);
  if(!stillHere())return;
  if(draftEdited()){hint.textContent=keepDraft;return;}
  if(!['matched','inferred'].includes(result.status)||!Number.isFinite(result.longitude)||Math.abs(result.longitude)>180||!Number.isFinite(result.latitude)||Math.abs(result.latitude)>90){hint.textContent='未找到可確認的門牌座標，請核對地址或手動輸入。';return;}
  form.elements.namedItem('longitude').value=String(result.longitude);form.elements.namedItem('latitude').value=String(result.latitude);
  hint.textContent='已帶入座標'+(result.address?'：'+result.address:'')+'，請確認位置。';
  await wfSyncLocationMap(form,{center:true});
 }catch(error){if(stillHere())hint.textContent=draftEdited()?keepDraft:'門牌查詢暫時無法使用，請稍後重試或手動輸入。';}
 finally{if(form.isConnected){button.disabled=false;submit.disabled=false;}}
}

function wfOrgDeleteModal(id){
 if(!wfOrgCanEdit())throw Error('沒有組織設定權限');
 const unit=(app.data.departments||[]).find(u=>u.id===id);if(!unit)throw Error('找不到組織單位');
 const all=app.data.departments||[],kids=all.filter(u=>u.parent_department_id===id),members=(app.data.members||[]).filter(m=>m.department_id===id||m.org_managed_unit_ids?.includes(id)||m.org_secondary_unit_ids?.includes(id));
 const targets=all.filter(u=>!wfOrgChain(u.id,all).some(x=>x.id===id));
 if(app.mode!=='demo'&&(kids.length||members.length)){openModal('刪除組織單位 · '+unit.name,'<p>此單位仍有 '+kids.length+' 個下級單位及 '+members.length+' 筆人員／主管關聯。請先移動下級單位，並透過人員異動解除歸屬或授權，再刪除單位。</p><p class="muted">不會刪除員工帳號或歷史資料。</p><button type="button" class="btn" data-action="closeModal">關閉</button>');return;}
 openModal('刪除組織單位 · '+unit.name,modalForm('wf_org_delete_rehome',[
 {name:'p_unit',label:'',html:'<input type="hidden" name="p_unit" value="'+esc(id)+'">',wide:true},
 {name:'target',label:'原下級單位及直屬人員移往',wide:true,html:'<select name="target" '+(app.mode==='demo'?'':'disabled')+'><option value="">提升為獨立體系／人員暫不分配</option>'+options(targets,u=>wfOrgChain(u.id,all).map(x=>x.name).join(' / '),unit.parent_department_id||'')+'</select><p class="muted">只刪除此單位；員工帳號及歷史資料保留，原單位的主管授權與兼任關聯解除。</p>'}
 ],'確認刪除'));
 $('overlay').querySelector('[name="p_unit"]')?.closest('.field')?.setAttribute('hidden','');
}
function wfOrgGrantUnit(id){
 if(!wfOrgCanEdit())throw Error('沒有組織設定權限');
 const unit=(app.data.departments||[]).find(d=>d.id===id);if(!unit)throw Error('找不到組織單位');
 const list=(app.data.members||[]).filter(m=>m.status==='active'&&['employee','manager'].includes(m.role));
 openModal('指定主管 · '+unit.name,modalForm('wf_org_grant_unit',[
 {name:'p_unit',label:'管理單位',html:'<input type="hidden" name="p_unit" value="'+esc(id)+'">'+esc(unit.name),wide:true},
 {name:'p_member',label:'指定人員',html:selectField('p_member',list.length?options(list,m=>m.display_name+' · '+(m.job_title||WF_ROLES[m.role])):'<option value="">無可指定人員</option>'),wide:true},
 {name:'p_review',label:'簽核權限',html:'<label><input type="checkbox" name="p_review" checked> 允許核准／駁回差勤申請</label>',wide:true},
 {name:'p_schedule_write',label:'排班修改權限',html:'<label><input type="checkbox" name="p_schedule_write" checked> 允許管理範圍內排班修改</label>',wide:true}
 ],'儲存主管授權')+'<p class="muted">指定組織主管將包含該單位及全部下級；原本依人員直屬關係管理的主管會改為明確的單位授權，已有明確單位授權者則追加此單位。</p>');
 const form=$('overlay').querySelector('form'),select=form.elements.namedItem('p_member');const sync=()=>{const m=person(select.value);form.elements.namedItem('p_review').checked=m?.org_review_enabled!==false;form.elements.namedItem('p_schedule_write').checked=m?.org_schedule_write_enabled!==false;};select.addEventListener('change',sync);sync();
}
function wfOrgAssignUnit(id){
 if(!wfOrgCanEdit())throw Error('沒有組織設定權限');
 const unit=(app.data.departments||[]).find(d=>d.id===id);if(!unit)throw Error('找不到組織單位');
 const list=(app.data.members||[]).filter(m=>m.status==='active'&&m.role!=='owner'&&m.department_id!==id&&(unit.cross_location||unit.branch_id===m.branch_id)&&(role()==='owner'||m.role!=='hr'));
 openModal('加入現有人員 · '+unit.name,modalForm('wf_org_assign_unit',[{name:'p_unit',label:'組織單位',html:'<input type="hidden" name="p_unit" value="'+esc(id)+'">'+esc(unit.name)},{name:'p_member',label:'選擇員工',html:selectField('p_member',list.length?options(list,m=>m.display_name):'<option value="">無可加入人員</option>')}],'移入此單位'));
}
function wfInvitationResult(result){
 const link=wfEmployeeEntry({invite:result.token});
 openModal('邀請已建立','<div class="org-invite-result"><div class="org-result-mark">✓</div><h3>已建立專屬員工邀請</h3>'+
 '<p>將下方連結傳給 <b>'+esc(result.email)+'</b>。員工註冊或登入、完成 Email 驗證後，就能加入這家公司。</p>'+
 '<label for="orgInviteLink">專屬邀請網址</label><input id="orgInviteLink" readonly value="'+esc(link)+'">'+
 '<div class="org-form-tip">請只將邀請連結傳給指定員工，過期後須重新邀請。</div>'+
 '<div class="modal-actions"><button class="btn" data-action="closeModal">關閉</button>'+
 '<button class="btn primary" type="button" data-org="copyInvite">複製邀請連結</button></div></div>');
}
document.addEventListener('click',async event=>{
 const b=event.target.closest('[data-org]');if(!b)return;
 event.preventDefault();event.stopPropagation();
 try{
  if(await wfOrgAdvancedClick(b))return;
  if(b.dataset.org==='fullChart'){if(['org','employees'].includes(app.tab))wfOpenFullOrgChart();return;}
  if(['chartZoomOut','chartZoomIn','chartZoomReset'].includes(b.dataset.org)){wfFullOrgZoom(b.dataset.org);return;}
  if(b.dataset.org==='manageMode'){if(!['org','employees'].includes(app.tab)||!['table','tree'].includes(b.dataset.id))return;wfManageMode();wfManageModes[app.tab]=b.dataset.id;wfManageRedraw();return;}
  if(b.dataset.org==='selectUnit'){wfOrgSelect(b.dataset.id);wfManageRedraw();return;}
  if(b.dataset.org==='toggleTree'){const c=wfOrgSelection.collapsed,id=b.dataset.id;c.has(id)?c.delete(id):c.add(id);wfManageRedraw();return;}
  if(b.dataset.org==='unassigned'){wfOrgSelection.unassigned=true;wfManageRedraw();return;}
  if(b.dataset.org==='moveUnit'){wfDepartmentModal('',b.dataset.id,true);return;}
  if(b.dataset.org==='unitGps'){showGpsSettings(b.dataset.id);return;}
  if(b.dataset.org==='addresses'){if(wfOrgCanEdit())setTab('locations');return;}
  if(b.dataset.org==='addressEdit'){wfOrgAddressEdit(b.dataset.id||'');return;}
  if(b.dataset.org==='lookupAddress'){await wfLookupLocation(b);return;}
  if(b.dataset.org==='invite')wfInviteModal(b.dataset.unit||'');
  else if(b.dataset.org==='edit')wfEditModal(b.dataset.id);
  else if(b.dataset.org==='department')wfDepartmentModal(b.dataset.parent||'');
  else if(b.dataset.org==='editUnit')wfDepartmentModal('',b.dataset.id);
  else if(b.dataset.org==='assignUnit')wfOrgAssignUnit(b.dataset.id);
  else if(b.dataset.org==='grantUnit')wfOrgGrantUnit(b.dataset.id);
  else if(b.dataset.org==='deleteUnit'){wfOrgDeleteModal(b.dataset.id);}
  else if(b.dataset.org==='copyInvite'){
   const field=$('orgInviteLink');if(!field||b.disabled)return;
   const value=field.value,workspace=wfWorkspaceScope();
   const stillCurrent=()=>b.isConnected&&field.isConnected&&field.value===value&&workspace===wfWorkspaceScope();
   b.disabled=true;
   try{
    let copied=false;
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);copied=true;}}catch{}
    if(!stillCurrent())return;
    if(!copied){
     field.focus();field.select();
     try{copied=document.execCommand('copy')===true;}catch{}
    }
    banner(copied?'專屬邀請連結已複製':'無法自動複製，請手動複製已選取的邀請連結',!copied);
   }finally{b.disabled=false;}
  }
  else if(b.dataset.org==='orgTab')setTab('org');
 }catch(error){banner(error.message,true);}
},true);
$('overlay').addEventListener('submit',async event=>{
 const form=event.target;
 if(!form?.dataset?.form?.startsWith('wf_org_'))return;
 event.preventDefault();event.stopImmediatePropagation();
 if(!wfOrgCanEdit()){banner('沒有權限設定組織',true);return;}
 const submit=form.querySelector('[type="submit"]');if(submit)submit.disabled=true;
 const f=Object.fromEntries(new FormData(form).entries());
 const grants=wfOrgGrantPayload(form,f);
 try{
  if(form.dataset.form==='wf_org_address'){
    const name=String(f.name||'').trim(),address=String(f.address||'').trim();if(!name||name.length>120||address.length>200)throw Error('請確認地點名稱及地址');
    const config=wfBranchGpsConfig(f);if(config.error)throw Error(config.error.message);
    if(app.mode==='demo'){const d=wfTrialRead(),existing=d.branches.find(b=>b.id===f.p_branch);if(f.p_branch&&!existing)throw Error('找不到地址');if(d.branches.some(b=>b.id!==f.p_branch&&b.name===name))throw Error('地址名稱已存在');if(existing)Object.assign(existing,{name,address,...config.values});else d.branches.push({id:crypto.randomUUID(),tenant_id:DEMO_ID,name,address,...config.values});wfTrialPersist(d);}
    else{
     const workspace=wfWorkspaceScope(),tenant=app.tenantId,id=f.p_branch;
     const values={name,address:address||null,...config.values};
     if(id&&!branch(id))throw Error('找不到地址');
     const receipt=id?await call('/rest/v1/wm_branches?id=eq.'+encodeURIComponent(id)+'&tenant_id=eq.'+encodeURIComponent(tenant),'PATCH',values,app.token):
      await call('/rest/v1/wm_branches','POST',{tenant_id:tenant,...values},app.token);
     if(workspace!==wfWorkspaceScope()||!form.isConnected)return;
     if(!wfLocationSaveReceipt(receipt,tenant,id,values))
      throw Error('無法確認地點是否已儲存。請先查核地點清單，再決定是否重送。');
    }
    closeModal();await reload(true);banner('地點已儲存');return;
   }
   if(form.dataset.form==='wf_org_delete_rehome'){
    if(app.mode!=='demo'){await action('org_delete_unit',{unit:f.p_unit});return;}
    const d=wfTrialRead(),id=f.p_unit,target=f.target||null,unit=d.departments.find(u=>u.id===id);if(!unit||target&&(!d.departments.some(u=>u.id===target)||wfOrgChain(target,d.departments).some(u=>u.id===id)))throw Error('無效的移動目標');
    const dest=d.departments.find(u=>u.id===target);if(dest&&!dest.cross_location&&d.members.some(m=>m.department_id===id&&m.branch_id!==dest.branch_id))throw Error('目標單位仍限制據點，請選擇其他單位或未分配');
    const before=structuredClone(d);
    d.departments=d.departments.filter(u=>u.id!==id).map(u=>u.parent_department_id===id?{...u,parent_department_id:target}:u);
    for(const m of d.members){if(m.department_id===id)m.department_id=target;if(Array.isArray(m.org_managed_unit_ids))m.org_managed_unit_ids=m.org_managed_unit_ids.filter(x=>x!==id);if(Array.isArray(m.org_secondary_unit_ids))m.org_secondary_unit_ids=m.org_secondary_unit_ids.filter(x=>x!==id&&x!==m.department_id);}
    wfOrgAssertTrialReviewContinuity(before,d);
    wfTrialPersist(d);closeModal();await reload(true);if(target)wfOrgSelect(target);wfOrgView();banner('已刪除單位，員工帳號及歷史資料保留');return;
   }
   if(await wfOrgAdvancedSubmit(form,f,grants))return;
  if(form.dataset.form==='wf_org_department'){
   await action('org_save_unit',{unit:f.p_unit||null,name:f.name,branch:f.branch_id,parent:f.parent_department_id||null,cross:!f.branch_id||form.elements.namedItem('cross_location').checked});return;
  }
  if(form.dataset.form==='wf_org_grant_unit'){
   const member=person(f.p_member),unit=(app.data.departments||[]).find(x=>x.id===f.p_unit);if(!member||!unit||!['employee','manager'].includes(member.role)||member.status!=='active')throw Error('請選擇有效主管及單位');
   const units=[...new Set([...(member.org_managed_unit_ids||[]),unit.id])],review=form.elements.namedItem('p_review').checked,write=form.elements.namedItem('p_schedule_write').checked;
   if(app.mode==='demo'){
    await wfOrgCommit(wfOrgPayload([],[{id:member.id,role:'manager',org_managed_unit_ids:units,org_review_enabled:review,org_schedule_write_enabled:write}]));return;
   }
   await call('/rest/v1/rpc/wm_org_set_member_v2','POST',{p_member:member.id,p_role:'manager',p_reports_to:member.reports_to||null,p_job_title:member.job_title||'',p_department:member.department_id||null,p_units:units,p_review:review,p_secondary:member.org_secondary_unit_ids||[],p_kinds:member.org_review_kinds??wfOrgReviewKinds().map(([k])=>k),p_schedule_write:write},app.token);closeModal();await reload(true);return;
  }
  if(form.dataset.form==='wf_org_assign_unit'){
   const member=person(f.p_member),unit=(app.data.departments||[]).find(x=>x.id===f.p_unit);
   if(!member||!unit||!wfMemberDepartments(member).some(x=>x.id===unit.id))throw Error('請選擇有效員工與單位');
   if(app.mode==='demo'){
    await wfOrgCommit(wfOrgPayload([],[{id:member.id,department_id:unit.id,org_secondary_unit_ids:(member.org_secondary_unit_ids||[]).filter(x=>x!==unit.id)}]));return;
   }
   await call('/rest/v1/rpc/wm_org_set_member_v2','POST',{p_member:member.id,p_role:member.role,p_reports_to:member.reports_to||null,p_job_title:member.job_title||'',p_department:unit.id,p_units:member.org_managed_unit_ids??null,p_review:member.org_review_enabled!==false,p_secondary:(member.org_secondary_unit_ids||[]).filter(x=>x!==unit.id),p_kinds:member.org_review_kinds??wfOrgReviewKinds().map(([k])=>k),p_schedule_write:member.org_schedule_write_enabled!==false},app.token);closeModal();await reload(true);return;
  }
  if(app.mode==='demo'){
   if(form.dataset.form==='wf_org_invite'){
    // Check the latest browser-local workspace, not an invite form opened in an older tab.
    if(wfIsEmployeeTrial()||app.token||app.user||app.tenantId!==DEMO_ID)throw Error('沒有試用邀請權限');
    const d=wfTrialRead(),email=wfTrialInviteEmail(f.p_email);
    if(d.tenant?.id!==DEMO_ID||d.tenant.is_demo!==true||!email)throw Error('請確認試用企業和員工 Email');
    const matches=wfTrialInviteMatches(d,email,DEMO_ID);
    if(matches.length){
     wfShowTrialInviteConflict(form,matches);if(submit)submit.disabled=false;return;
    }
    const allowed=wfTrialInviteDepartments(d,f.p_branch).map(unit=>unit.id);
    if([f.p_department,...grants.p_secondary].filter(Boolean).some(id=>!allowed.includes(id)))throw Error('請確認所屬及兼任組織的工作據點');
    if(f.p_reports_to&&!wfTrialInviteReviewers(d,f.p_branch,f.p_department,grants.p_secondary).some(m=>m.id===f.p_reports_to))
     throw Error('請重新選擇可以審核此組織請假的在職主管');
    const id=crypto.randomUUID();
    d.trialInvites=[...(d.trialInvites||[]),{name:f.p_name,email,member_id:id,tenant_id:DEMO_ID}];
    d.members.push({id,tenant_id:DEMO_ID,display_name:f.p_name,employee_code:'INV-'+id.slice(0,8),role:f.p_role,branch_id:f.p_branch,department_id:f.p_department||null,reports_to:f.p_reports_to||null,job_title:f.p_job_title||'',status:'active',employment_type:'full_time',user_id:null,org_managed_unit_ids:grants.p_units,org_review_enabled:grants.p_review,org_secondary_unit_ids:grants.p_secondary,org_review_kinds:grants.p_kinds,org_schedule_write_enabled:grants.p_schedule_write});
    wfTrialPersist(d);app.data=d;render();
    openModal('示範邀請已建立','<p>已模擬建立員工邀請。正式企業才會產生有效的專屬網址；本次不寄信、不建立帳號。</p><div class="modal-actions"><button type="button" class="btn primary" data-action="closeModal">完成</button></div>');return;
   }
   if(form.dataset.form==='wf_org_department'){
    if(!branch(f.branch_id)||!f.name.trim())throw Error('請輸入部門名稱及分店');
    if(Array.isArray(app.data.attendanceRules?.org_level_names)&&!app.data.attendanceRules.org_level_names.length)throw Error('請先在組織層級設定新增一個層級');
    wfTrialSetup.orgDepartments.push({id:crypto.randomUUID(),tenant_id:DEMO_ID,name:f.name.trim(),branch_id:f.branch_id});
   }else if(form.dataset.form==='wf_org_edit'){
    const member=person(f.p_member);
    if(!member||member.role==='owner'||!['employee','manager','hr'].includes(f.p_role)||f.p_reports_to===wfOrgChooseSupervisor||f.p_department===wfChooseDepartment)throw Error('請確認員工及組織設定');
    if(f.p_reports_to&&!wfManagerChoices(member.id).some(m=>m.id===f.p_reports_to))throw Error('請選擇有效主管');
    const seen=new Set([member.id]);let parent=f.p_reports_to;
    while(parent){if(seen.has(parent))throw Error('不可形成循環管理鏈');seen.add(parent);parent=person(parent)?.reports_to;}
    if(f.p_department&&!wfMemberDepartments(member).some(d=>d.id===f.p_department))throw Error('請選擇有效部門');
    wfTrialSetup.orgMembers.set(member.id,{role:f.p_role,job_title:f.p_job_title||'',reports_to:f.p_reports_to||null,department_id:f.p_department||null,org_managed_unit_ids:grants.p_units,org_review_enabled:grants.p_review,org_secondary_unit_ids:grants.p_secondary,org_review_kinds:grants.p_kinds,org_schedule_write_enabled:grants.p_schedule_write});
   }else throw Error('不支援的示範操作');
   wfTrialApply(app.data);wfTrialPersist(app.data);closeModal();render();banner('示範組織設定已儲存於此裝置');return;
  }
  if(form.dataset.form==='wf_org_invite'){
   const scope=wfWorkspaceScope(),actor=role();
   const current=()=>form.isConnected&&scope===wfWorkspaceScope()&&actor===role()&&wfOrgCanEdit()&&!wfIsEmployeeTrial();
   if(!current())return;
   const payload={p_tenant:app.tenantId,p_email:f.p_email,p_name:f.p_name,
    p_role:f.p_role,p_reports_to:f.p_reports_to||null,p_job_title:f.p_job_title||'',
    p_branch:f.p_branch,p_department:f.p_department||null,...grants};
   const uncertain=()=>Error('無法確認邀請是否已建立，請回原企業核對，不要直接重送。');
   let result;
   try{result=await call('/rest/v1/rpc/wm_org_invite_v2','POST',payload,app.token,false);}
   catch(error){
    if(!current())return;
    if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
    throw error;
   }
   if(!current())return;
   const email=typeof payload.p_email==='string'?payload.p_email.trim().toLowerCase():'';
   if(!email||result?.email!==email||typeof result?.token!=='string'||!/^[0-9a-f]{48}$/.test(result.token))throw uncertain();
   await reload(true);
   if(current())wfInvitationResult(result);
  }else if(form.dataset.form==='wf_org_edit'){
   if(typeof f.p_reports_to!=='string'||f.p_reports_to===wfOrgChooseSupervisor)
    throw Error('請先選擇有效的直屬主管，或指定不設主管。');
   wfCheckMemberDepartment(f.p_member,f.p_department);
   await call('/rest/v1/rpc/wm_org_set_member_v2','POST',{
    p_member:f.p_member,p_role:f.p_role,p_reports_to:f.p_reports_to||null,
    p_job_title:f.p_job_title||'',p_department:f.p_department||null,...grants},app.token);
   closeModal();await reload(true);banner('組織層級與權限已更新');
  }else if(form.dataset.form==='wf_org_department'){
   await call('/rest/v1/wm_departments','POST',{
    name:f.name,tenant_id:app.tenantId,branch_id:f.branch_id},app.token);
   closeModal();await reload(true);banner('部門已建立');
  }
 }catch(error){
  if(error.code==='trial_org_open_reviews'&&form.isConnected&&app.mode==='demo')wfShowTrialOrgReviewBlock(form,error.message);
  else banner(error.message||'操作失敗',true);
  if(submit)submit.disabled=false;
 }
},true);

const wfPreviousRender=render;
render=function(){
 wfPreviousRender();
 const identity=$('wfIdentity');
 if(identity){
  const me=wfMyMember();
  identity.hidden=app.mode==='demo'||!app.token;
  identity.textContent=identity.hidden?'':(me?.display_name||app.user?.email||'已登入')+' · '+(WF_ROLES[role()]||'員工');
  identity.title=app.data?.tenant?.name||'';
 }
 if(app.data&&app.tab==='locations')wfOrgAddressList();
 if(app.data&&app.tab==='approvals'&&app.mode==='real'){
  for(const btn of $('appContent').querySelectorAll('[data-action="approve"],[data-action="reject"]')){
   const request=(app.data.requests||[]).find(r=>r.id===btn.dataset.id);
   if(request&&!wfCanReview(request.member_id,request.kind))btn.remove();
  }
 }
 if(app.data&&app.tab==='employees')wfManageEmployeeView();
};
// On invited links, remove bearer token from the visible address before accepting.
function initializeOrgInvite(){
 if(wfMiniMode&&!wfMiniClientReady)return;
 const url=new URL(location.href),legacy=url.searchParams.get('legacy_invite');
 if(legacy){url.searchParams.delete('legacy_invite');url.hash='invite='+encodeURIComponent(legacy);history.replaceState(null,'',url.pathname+url.search+url.hash);if(app.token)void acceptPendingInvite().catch(e=>banner(e.message,true));else showAuth();return;}
 const token=url.searchParams.get('invite');
 if(!token)return;
 url.searchParams.delete('invite');
 history.replaceState(null,'',url.pathname+url.search+url.hash);
 sessionStorage.setItem('wm_org_pending_invite',token);
 if(app.token){
  call('/rest/v1/rpc/wm_org_accept_invite','POST',{p_token:token},app.token).then(v=>{
   sessionStorage.removeItem('wm_org_pending_invite');app.mode='real';app.tenantId=v.tenant_id;
   app.data=null;return reload(true);
  }).then(()=>{setTab(wfMiniMode?'overview':'org');banner('已成功加入企業');})
   .catch(e=>banner(e.message,true));
 }else{
  app.mode='real';app.data=null;app.tab='overview';
  setTimeout(()=>{render();showAuth();},120);
 }
}
initializeOrgInvite();


/* Workforce account recovery (email reset).
   Supabase Auth owns email verification and password update; the public client
   never stores a recovery access token in persistent browser storage. */
const wfOriginalShowAuth=showAuth;
showAuth=function(){
 wfOriginalShowAuth();
 const form=$('overlay')?.querySelector('form[data-form="auth"]');
 if(form&&!$('overlay').querySelector('[data-wf-account="forgot"]')){
  form.insertAdjacentHTML('afterend',
   '<div class="auth-note"><button type="button" class="linklike" data-wf-account="forgot">忘記密碼？使用電子郵件重設</button>　<button type="button" class="linklike" data-wf-account="resend">重新寄送註冊驗證信</button></div>');
 }
};
let wfRecoveryAccessToken=null;
function wfAuthReturnUrl(){
 const root=new URL(wfMiniMode||wfAdminMode?'../':'./',location.href);
 root.searchParams.set('view','login');
 return root.href;
}
function wfResendConfirmationModal(){
 const email=$('overlay')?.querySelector('form[data-form="auth"] input[name="email"]')?.value||'';
 openModal('重新寄送註冊驗證信',
  '<p class="muted">僅尚未完成信箱驗證的帳號會收到驗證信。已驗證的帳號請直接登入，忘記密碼可重設。</p>'+
  '<form data-form="wf_resend_confirmation"><div class="field"><label for="wfResendEmail">電子郵件</label>'+
  '<input id="wfResendEmail" name="email" type="email" value="'+esc(email)+'" required autocomplete="email"></div>'+
  '<div class="modal-actions"><button type="button" class="btn" data-wf-account="back">返回登入</button><button class="btn primary" type="submit">重新寄送</button></div></form>');
}
function wfForgotPasswordModal(){
 const email=$('overlay')?.querySelector('form[data-form="auth"] input[name="email"]')?.value||'';
 openModal('忘記密碼', 
  '<p class="muted">輸入企業帳號的電子郵件。如果帳號存在，系統會寄出重設密碼連結。</p>'+
  '<form data-form="wf_forgot_password"><div class="field"><label for="wfRecoveryEmail">電子郵件</label>'+
  '<input id="wfRecoveryEmail" name="email" type="email" value="'+esc(email)+'" required autocomplete="email"></div>'+
  '<div class="modal-actions"><button type="button" class="btn" data-wf-account="back">返回登入</button>'+
  '<button class="btn primary" type="submit">寄送重設連結</button></div></form>');
}
function wfNewPasswordModal(){
 openModal('設定新密碼',
  '<p class="muted">已確認重設連結，請設定新的登入密碼。</p>'+
  '<form data-form="wf_set_password"><div class="form-grid">'+
  '<div class="field wide"><label for="wfNewPassword">新密碼</label><input id="wfNewPassword" name="password" type="password" required autocomplete="new-password"></div>'+
  '<div class="field wide"><label for="wfConfirmPassword">再次輸入新密碼</label><input id="wfConfirmPassword" name="confirm" type="password" required autocomplete="new-password"></div></div>'+
  '<div class="modal-actions"><button class="btn primary" type="submit">更新密碼</button></div></form>');
}
async function wfReceiveRecoveryLink(){
 const params=new URLSearchParams(location.hash.slice(1));
 if(params.get('type')==='signup'){
  const signupToken=params.get('access_token');
  history.replaceState(null,'',location.pathname+location.search);
  if(!signupToken){banner('驗證連結已失效，請重新寄送驗證信。',true);showAuth();return;}
  try{
   const response=await fetch(API+'/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+signupToken},cache:'no-store'});
   if(!response.ok)throw Error('驗證連結已失效，請重新寄送驗證信。');
   banner('電子郵件驗證完成，請登入。');showAuth();
  }catch(err){banner(wfUserError(err),true);showAuth();}
  return;
 }
 if(params.get('type')!=='recovery')return;
 const token=params.get('access_token');
 // Remove the token from the address bar before making any network requests.
 history.replaceState(null,'',location.pathname+location.search);
 if(!token){banner('密碼重設連結沒有有效授權，請重新申請',true);return;}
 try{
  const r=await fetch(API+'/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+token},cache:'no-store'});
  if(!r.ok)throw Error('重設連結已失效，請重新申請');
  wfRecoveryAccessToken=token;
  wfNewPasswordModal();
 }catch(err){wfRecoveryAccessToken=null;banner(err.message,true);}
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-wf-account]');
 if(!button)return;
 e.preventDefault();
 if(button.dataset.wfAccount==='forgot')wfForgotPasswordModal();
 else if(button.dataset.wfAccount==='resend')wfResendConfirmationModal();
 else if(button.dataset.wfAccount==='back')showAuth();
});
$('overlay').addEventListener('submit',async e=>{
 const form=e.target;
 if(!['wf_forgot_password','wf_set_password','wf_resend_confirmation'].includes(form?.dataset?.form))return;
 e.preventDefault();
 e.stopImmediatePropagation();
 const submit=form.querySelector('button[type="submit"]');
 if(submit)submit.disabled=true;
 try{
  const values=Object.fromEntries(new FormData(form).entries());
  if(form.dataset.form==='wf_resend_confirmation'){
   await call('/auth/v1/resend?redirect_to='+encodeURIComponent(wfAuthReturnUrl()),'POST',{type:'signup',email:String(values.email||'').trim()});
   showAuth();banner('若帳號尚未驗證，驗證信將寄至指定信箱；已驗證請直接登入。');
  }else if(form.dataset.form==='wf_forgot_password'){
   const redirect=wfAuthReturnUrl();
   // This redirect must be allowlisted in Supabase Auth URL Configuration.
   await call('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),'POST',{email:String(values.email||'').trim()});
   closeModal();
   banner('如帳號存在，重設密碼郵件將寄至指定信箱');
  }else{
   if(!wfRecoveryAccessToken)throw Error('重設授權已過期，請重新申請');
   if(values.password!==values.confirm)throw Error('兩次輸入的密碼不一致');
   const response=await fetch(API+'/auth/v1/user',{
    method:'PUT',headers:{apikey:KEY,Authorization:'Bearer '+wfRecoveryAccessToken,'Content-Type':'application/json'},
    body:JSON.stringify({password:values.password}),cache:'no-store'
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(result.msg||result.message||result.error_description||'密碼更新失敗');
   wfRecoveryAccessToken=null;
   wfAuthGeneration++;wfClearPunchRecovery();wfClearAuth();
   app.token=null;app.user=null;app.data=null;app.tenants=[];app.mode=wfMiniMode?'real':'demo';app.tenantId=wfMiniMode?'':DEMO_ID;
   closeModal();await reload(true);
   banner('密碼已更新，請使用新密碼重新登入');
  }
 }catch(err){banner(wfUserError(err),true);if(submit)submit.disabled=false;}
},true);
void wfReceiveRecoveryLink();


/* HR-LVE-03/04 and HR-ORG-03:
   Reviewed cancellation of approved leave; employee offboarding and return.
   These are additional controls around the existing request/member models,
   never a second implementation of requests, approvals or attendance. */
function wfHasPendingLeaveChange(data,memberId,requestId){
 return [data?.leaveAmendments,data?.leaveCancellations].some(rows=>(rows||[]).some(r=>r.member_id===memberId&&r.request_id===requestId&&r.status==='pending'));
}
function wfEligibleOwnLeaveChange(r,memberId,mode,now){
 const deadline=mode==='cancel'?r?.ends_at:r?.starts_at;
 return !!memberId&&r?.member_id===memberId&&r.kind==='leave'&&r.status==='approved'&&Date.parse(deadline)>now;
}
function wfAssertOwnLeaveChange(id,mode){
 const own=(app.data?.members||[]).find(m=>m.user_id===app.user?.id&&m.tenant_id===app.tenantId);
 const r=(app.data?.requests||[]).find(x=>x.id===id);
 if(!wfEligibleOwnLeaveChange(r,own?.id,mode,Date.now()))
  throw Error(mode==='cancel'?'只能取消本人尚未結束、已核准的請假':'只能變更本人尚未開始、已核准的請假');
 if(wfHasPendingLeaveChange(app.data,own.id,id))throw Error('這筆請假已有待審變更或取消申請');
 return r;
}
const wfPriorLeaveCancelRequests=requests;
requests=function(){
 wfPriorLeaveCancelRequests();
 if(app.mode!=='real'||!app.token)return;
 const own=(app.data?.members||[]).find(m=>m.user_id===app.user?.id&&m.tenant_id===app.tenantId);
 if(!own)return;
 const cancels=(app.data.leaveCancellations||[]).filter(c=>c.member_id===own.id);
 const now=Date.now();
 const eligible=(app.data.requests||[]).filter(r=>wfEligibleOwnLeaveChange(r,own.id,'cancel',now));
 const requestRows=eligible.map(r=>tr([
  esc(wfLeaveRecordLabel(r)),taiStamp(r.starts_at),taiStamp(r.ends_at),
  wfHasPendingLeaveChange(app.data,own.id,r.id)?'<span class="chip pending">有待審變更／取消</span>':
   '<button type="button" class="btn small" data-wf-lifecycle="requestCancel" data-id="'+esc(r.id)+'">申請取消</button>'
 ]));
 const history=cancels.map(c=>tr([
  esc(wfLeaveRecordLabel(c)),taiStamp(c.starts_at),
  c.status==='pending'?'<span class="chip pending">待審核</span>':
   c.status==='approved'?'<span class="chip approved">已同意取消</span>':'<span class="chip rejected">取消遭駁回</span>',
  esc(c.reason),esc(c.decision_note||'—')
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('已核准請假：申請取消',
    '<div class="notice">只有本人可以申請取消。原請假在主管同意之前仍然有效，不能直接改動已月結的紀錄。</div>'+
    table(['假別','開始','結束','操作'],requestRows))+
  panel('我的請假取消申請歷史',
    table(['假別','開始','結果','取消原因','審核備註'],history)));
};
const wfPriorLeaveCancelApprovals=approvals;
approvals=function(){
 wfPriorLeaveCancelApprovals();
 if(app.mode!=='real'||!manager())return;
 const pending=(app.data?.leaveCancellations||[]).filter(c=>
  c.status==='pending'&&wfCanReview(c.member_id,'leave_cancellation'));
 const rows=pending.map(c=>tr([
  personLabel(c.member_id),esc(wfLeaveRecordLabel(c)),
  taiStamp(c.starts_at)+'～'+taiStamp(c.ends_at),
  esc(c.reason),
  '<div class="flex">'+
  '<button type="button" class="btn small primary" data-wf-lifecycle="decideCancel" data-ok="true" data-id="'+esc(c.id)+'">同意取消</button>'+
  '<button type="button" class="btn small danger" data-wf-lifecycle="decideCancel" data-ok="false" data-id="'+esc(c.id)+'">駁回取消</button></div>'
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('待審核：已核准請假取消',table(['員工','假別','原請假期間','取消原因','處理'],rows))+
  '<p class="muted">同意取消後才釋放假期額度；已月結案件不允許直接取消。審核人不得審核自己的請假。</p>');
};
const wfPriorLifecycleEmployees=employees;
employees=function(){
 wfPriorLifecycleEmployees();
 if(app.mode!=='real'||!['owner','hr'].includes(role()))return;
 const rows=(app.data?.members||[]).filter(m=>m.role!=='owner'&&(role()==='owner'||m.role!=='hr'))
 .map(m=>tr([
  esc(m.display_name),esc(m.job_title||''),status(m.status),
  esc(m.hired_on||'—'),esc(m.left_on||'—'),
  '<button type="button" class="btn small '+(m.status==='active'?'danger':'')+'" data-wf-lifecycle="employment" data-id="'+esc(m.id)+'" data-status="'+(m.status==='active'?'inactive':'active')+'">'+
   (m.status==='active'?'停用／離職':'恢復在職')+'</button>'
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('員工在職狀態／復職',
   '<div class="notice">異動需輸入原因並記入稽核。離職不會刪除任何歷史打卡、請假或月結資料；有未來已發布班次、未審申請或下屬的主管不能直接停用。</div>'+
   table(['員工','職稱','狀態','到職日','離職日','操作'],rows)));
};
function wfOpenLeaveCancelRequest(id){
 const r=wfAssertOwnLeaveChange(id,'cancel');
 openModal('申請取消已核准請假',modalForm('wf_leave_cancel',[
  {name:'p_request',label:'原申請',wide:true,html:'<input name="p_request" type="hidden" value="'+esc(id)+'"><p>'+esc(wfLeaveRecordLabel(r))+' · '+taiStamp(r.starts_at)+'～'+taiStamp(r.ends_at)+'</p>'},
  {name:'p_reason',label:'取消原因（3–500 字）',wide:true,html:'<textarea name="p_reason" required minlength="3" maxlength="500" rows="4"></textarea>'}
 ],'送出取消申請')+'<p class="muted">送出後原請假仍為「已核准」，主管同意取消才會變更。</p>');
}
function wfOpenLeaveCancelDecision(id,approve){
 const c=(app.data?.leaveCancellations||[]).find(x=>x.id===id&&x.status==='pending');
 if(!c||!wfCanReview(c.member_id,'leave_cancellation'))throw Error('無權審核此取消申請');
 openModal(approve?'同意取消已核准請假':'駁回取消申請',
  modalForm('wf_leave_cancel_decision',[
   {name:'p_cancellation',label:'取消案件',wide:true,html:'<input type="hidden" name="p_cancellation" value="'+esc(id)+'"><p>'+personLabel(c.member_id)+' · '+taiStamp(c.starts_at)+'～'+taiStamp(c.ends_at)+'</p>'},
   {name:'p_note',label:'審核說明',wide:true,html:'<textarea name="p_note" maxlength="500" rows="3" placeholder="可留空"></textarea>'},
   {name:'p_approve',label:'審核決定',wide:true,html:'<input name="p_approve" type="hidden" value="'+String(approve)+'"><p>'+(approve?'同意取消原請假':'維持原已核准請假')+'</p>'}
  ],approve?'確認同意取消':'確認駁回'));
}
// ORG-10/15 employment lifecycle rehearsal; identity and original records are never replaced.
function wfTrialEmploymentAllowed(data=app.data){
 return wfAdminMode&&app.mode==='demo'&&['employees','org'].includes(app.tab)&&data?.tenant?.is_demo===true&&data.tenant.id===app.tenantId;
}
function wfTrialEmploymentSnapshot(data,id,to,at){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 const owners=(data?.members||[]).filter(m=>m.tenant_id===tenant&&m.role==='owner'&&m.status==='active'&&!m.user_id);
 const matching=(data?.members||[]).filter(m=>m.id===id&&m.tenant_id===tenant&&!m.user_id&&m.role!=='owner');
 const m=matching[0],now=Date.parse(at);
 if(!tenant||owners.length!==1||matching.length!==1||!Number.isFinite(now)||!['active','inactive'].includes(m?.status)||
    !['active','inactive'].includes(to)||m.status===to)return null;
 const blocks=[];
 if(to==='inactive'){
  const mine=row=>row.tenant_id===tenant;
  if(data.members.some(x=>mine(x)&&x.reports_to===id&&x.status==='active'))
   blocks.push('仍有在職直屬員工，請先調整主管關係。');
  if((data.shifts||[]).some(s=>mine(s)&&s.member_id===id&&s.status==='published'&&!(Date.parse(s.ends_at)<=now)))
   blocks.push('尚有未完成的已發布班次，請先取消或完成交接。');
  if(['requests','leaveCancellations','leaveAmendments','availability'].some(table=>(data[table]||[]).some(r=>
   mine(r)&&r.status==='pending'&&[r.member_id,r.target_member_id,r.reviewer_member_id].includes(id))))
   blocks.push('仍有尚未處理的申請，請先完成審核、交接或撤回。');
  const latest=wfTrialLatestPunch(data,id),stamp=Date.parse(latest?.punched_at);
  if(['IN','BREAK_START','BREAK_END'].includes(latest?.kind)&&stamp<=now&&stamp>now-36*3600000)
   blocks.push('原始打卡仍在上班或休息中，請先完成下班。');
 }
 return {id,tenant,actor:owners[0].id,from:m.status,to,revision:m.trial_employment_revision||null,
  name:m.display_name,leftOn:m.left_on||null,blocks};
}
function wfApplyTrialEmployment(data,payload,now){
 const current=wfTrialEmploymentSnapshot(data,payload.member_id,payload.status,now),original=payload.trialReview;
 if(!current||!original||['id','tenant','actor','from','to','revision','name','leftOn'].some(k=>current[k]!==original[k]))
  throw Error('員工狀態或資料已變更，請重新查看後操作。');
 if(current.blocks.length)throw Error(current.blocks.join(' '));
 const note=String(payload.reason||'').trim();
 if([...note].length<5||[...note].length>500)throw Error('請填寫 5～500 字人員異動原因。');
 const member=data.members.find(m=>m.tenant_id===current.tenant&&m.id===current.id),revision=crypto.randomUUID();
 Object.assign(member,{status:current.to,left_on:current.to==='inactive'?taiDay(now):null,trial_employment_revision:revision});
 (data.trialEmploymentHistory||=[]).push({id:revision,tenant_id:current.tenant,member_id:current.id,
  actor_id:current.actor,from:current.from,to:current.to,at:now,reason:note});
 return {member_id:current.id,status:current.to,history_preserved:true};
}
function wfOpenTrialEmploymentHistory(opener){
 if(!wfTrialEmploymentAllowed()||app.busy||!opener.isConnected)return;
 const live=wfTrialRead(),id=opener.dataset.id;
 const m=(live.members||[]).find(x=>x.id===id&&x.tenant_id===app.tenantId&&!x.user_id&&x.role!=='owner');
 if(!m||!wfTrialEmploymentAllowed(live))throw Error('無法確認這位試用員工。');
 const events=(live.trialEmploymentHistory||[]).filter(e=>e.member_id===id&&e.tenant_id===m.tenant_id)
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 openModal('試用人員異動歷程','<div id="wfTrialEmploymentHistory"><p><strong>'+esc(m.display_name)+'</strong> · '+
  esc(m.employee_code)+' '+status(m.status)+'</p>'+
  wfResponsiveRecordTable('試用人員異動歷程',[['time','時間（台灣）'],['changes','狀態異動'],['actor','操作人'],['reason','原因']],
   events.map(e=>[esc(taiStamp(e.at)),status(e.from)+' → '+status(e.to),
    esc((live.members||[]).find(x=>x.id===e.actor_id&&x.tenant_id===m.tenant_id)?.display_name||'企業試用管理者'),esc(e.reason)]))+
  '<p class="muted">只顯示本瀏覽器的管理者試用紀錄，既有班表及原始出勤並未刪除。</p></div>');
 const dialog=$('overlay').firstElementChild,close=dialog.querySelector('[data-action="closeModal"]');
 wfModalOpener.set(dialog,opener);close.focus();
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeModal();}else if(e.key==='Tab')e.preventDefault();});
}
async function wfSubmitTrialEmployment(form,submit){
 const source=wfEmploymentForms.get(form),current=()=>form.isConnected&&wfTrialEmploymentAllowed()&&source?.scope===wfWorkspaceScope()&&source.tab===app.tab;
 const error=$('wfTrialEmploymentProblem');
 if(!current()||!source?.trial||app.busy||submit.disabled)return;
 const fields=new FormData(form);
 if(fields.get('p_member')!==source.id||fields.get('p_status')!==source.status)return;
 submit.disabled=true;app.busy=true;
 let result;
 try{result=await demo('employee_status',{member_id:source.id,status:source.status,trialReview:source.trial,reason:fields.get('p_reason')});}
 catch(e){if(current()&&error){error.textContent=e.message;error.hidden=false;error.focus();}return;}
 finally{app.busy=false;if(current())submit.disabled=false;}
 if(!current()||result?.member_id!==source.id||result.status!==source.status)return;
 closeModal();await reload(true);
 banner('試用身分已'+(result.status==='inactive'?'停用':'恢復')+'，原始紀錄已保留。');
}
const wfEmploymentForms=new WeakMap(),wfEmploymentWrites=new WeakSet();
const wfEmploymentUnknown='無法確認在職狀態是否已變更，請先重新載入核對原員工，不要直接重送。';
function wfEmploymentTarget(id,targetStatus){
 const m=(app.data?.members||[]).find(x=>x.id===id&&x.tenant_id===app.tenantId);
 return m&&m.status!==targetStatus&&m.role!=='owner'&&!(role()==='hr'&&m.role==='hr')&&
  ['owner','hr'].includes(role())&&['active','inactive'].includes(targetStatus)?m:null;
}
async function wfVerifyEmploymentWrite(body,send){
 const uncertain=()=>Object.assign(Error(wfEmploymentUnknown),{code:'employment_status_unconfirmed'});
 let receipt;
 try{receipt=await send(body);}catch(error){
  if(!Number.isInteger(error?.httpStatus)||error.httpStatus===408||error.httpStatus>=500)throw uncertain();
  throw error;
 }
 if(receipt?.member_id!==body.p_member||receipt?.status!==body.p_status||receipt?.history_preserved!==true)throw uncertain();
 return receipt;
}
async function wfSubmitEmploymentStatus(form,submit){
 const source=wfEmploymentForms.get(form),actor=role(),token=app.token;
 const current=()=>source?.scope===wfWorkspaceScope()&&source.tab===app.tab&&role()===actor;
 const origin=()=>current()&&form.isConnected&&$('overlay').querySelector('form')===form;
 const problem=message=>{if(origin())banner(message,true);};
 if(wfEmploymentWrites.has(form)||form.dataset.wfEmploymentUnconfirmed==='true')return;
 if(!origin()||!token||!['employees','org'].includes(app.tab)){
  if(form.isConnected)banner('企業或員工清單已變更，請重新開啟人員異動。',true);
  return;
 }
 if(app.busy){problem('上一個操作仍在處理中，請勿重複送出');return;}
 const fields=Object.fromEntries(new FormData(form).entries());
 const person=wfEmploymentTarget(source.id,source.status),reason=String(fields.p_reason||'').trim();
 if(!person||person.status!==source.prior||source.id!==fields.p_member||source.status!==fields.p_status){
  problem('員工或在職狀態已變更，請重新開啟人員異動。');return;
 }
 if([...reason].length<5||[...reason].length>500){problem('請填寫 5～500 字人員異動原因。');return;}
 const body={p_member:source.id,p_status:source.status,p_reason:reason};
 const note=form.elements.namedItem('p_reason');
 wfEmploymentWrites.add(form);app.busy=true;
 if(submit)submit.disabled=true;
 if(note)note.readOnly=true;
 let receipt;
 try{receipt=await wfVerifyEmploymentWrite(body,payload=>call('/rest/v1/rpc/wm_set_employment_status','POST',payload,token,false));}
 catch(error){
  if(error?.code==='employment_status_unconfirmed'){
   form.dataset.wfEmploymentUnconfirmed='true';
   if(origin()){
    if(submit)submit.textContent='重新載入後核對';
    form.insertAdjacentHTML('beforeend','<p class="notice" role="alert">'+esc(wfEmploymentUnknown)+'</p>');
   }
  }else problem(error.message||'操作失敗');
 }finally{
  wfEmploymentWrites.delete(form);app.busy=false;
  if(form.isConnected&&form.dataset.wfEmploymentUnconfirmed!=='true'){
   if(submit)submit.disabled=false;
   if(note)note.readOnly=false;
  }
  if(!origin()&&app.reloadQueued){app.reloadQueued=false;await reload(true);}
 }
 if(!receipt||!origin())return;
 closeModal();app.reloadQueued=false;
 const snapshot=app.data;
 try{await reload(true);}catch{}finally{
  if(current()&&!$('overlay').querySelector('form'))banner(app.data!==snapshot?'在職狀態已變更，歷程已保留':'在職狀態已變更，請重新載入核對。');
 }
}
function wfOpenEmploymentChange(id,targetStatus){
 const m=wfEmploymentTarget(id,targetStatus);
 if(!m)throw Error('沒有權限調整員工在職狀態，或員工狀態已變更');
 const isTrial=wfTrialEmploymentAllowed(),trial=isTrial?wfTrialEmploymentSnapshot(wfTrialRead(),id,targetStatus,new Date().toISOString()):null;
 if(isTrial&&!trial)throw Error('無法核對試用員工，請重新查看。');
 openModal(isTrial?(targetStatus==='inactive'?'停用試用身分':'恢復試用身分'):(targetStatus==='inactive'?'停用／離職員工':'恢復員工在職'),
  modalForm('wf_employment_status',[
  {name:'p_member',label:'對象',wide:true,html:'<input name="p_member" type="hidden" value="'+esc(id)+'"><p>'+esc(trial?.name||m.display_name)+'</p>'},
  {name:'p_status',label:'目標狀態',wide:true,html:'<input name="p_status" type="hidden" value="'+esc(targetStatus)+'"><p>'+(targetStatus==='inactive'?'停用（保留歷史紀錄）':'恢復在職')+'</p>'},
  {name:'p_reason',label:'人員異動原因（至少 5 字）',wide:true,html:'<textarea name="p_reason" required minlength="5" maxlength="500" rows="3"></textarea>'}
  ],targetStatus==='inactive'?'確認停用':'確認恢復')+
  '<p class="muted">如有未來已發布班表或待審申請，請先安排交接再停用。</p>'+
  (trial?'<p class="muted">只練習本機試用身分，不會停用真實帳號。</p>':''));
 const form=$('overlay').querySelector('form[data-form="wf_employment_status"]');
 if(form){
  wfEmploymentForms.set(form,{scope:wfWorkspaceScope(),tab:app.tab,id,status:targetStatus,prior:m.status,trial});
  if(trial){
   const notice=trial.blocks.join(' ');
   form.querySelector('.modal-actions').insertAdjacentHTML('beforebegin',
    '<p class="notice warning" id="wfTrialEmploymentProblem" role="alert" tabindex="-1" '+(notice?'':'hidden')+'>'+esc(notice)+'</p>');
   if(trial.blocks.length)form.querySelector('button[type="submit"]').disabled=true;
  }
 }
}
document.addEventListener('click',event=>{
 const btn=event.target.closest('[data-wf-lifecycle]');
 if(!btn||!btn.closest('#appContent'))return;
 event.preventDefault();
 try{
  if(btn.dataset.wfLifecycle==='requestCancel')wfOpenLeaveCancelRequest(btn.dataset.id);
  else if(btn.dataset.wfLifecycle==='decideCancel')
   wfOpenLeaveCancelDecision(btn.dataset.id,btn.dataset.ok==='true');
  else if(btn.dataset.wfLifecycle==='employment')
   wfOpenEmploymentChange(btn.dataset.id,btn.dataset.status);
  else if(btn.dataset.wfLifecycle==='trialEmploymentHistory')wfOpenTrialEmploymentHistory(btn);
 }catch(err){banner(err.message,true);}
});
$('overlay').addEventListener('submit',async event=>{
 const form=event.target;
 if(!['wf_leave_cancel','wf_leave_cancel_decision','wf_employment_status'].includes(form?.dataset?.form))return;
 event.preventDefault();event.stopImmediatePropagation();
 const submit=form.querySelector('[type="submit"]');
 if(form.dataset.form==='wf_employment_status'&&wfTrialEmploymentAllowed())return await wfSubmitTrialEmployment(form,submit);
 if(app.mode!=='real'||!app.token){banner('請先登入企業帳號',true);return;}
 if(form.dataset.form==='wf_employment_status')return await wfSubmitEmploymentStatus(form,submit);
 if(form.dataset.leaveCancelWrite)return;
 if(submit)submit.disabled=true;
 const scope=wfWorkspaceScope(),current=()=>scope===wfWorkspaceScope()&&form.isConnected;
 let sent=false;
 try{
  const fields=Object.fromEntries(new FormData(form).entries());
  const request=form.dataset.form==='wf_leave_cancel';
  let receipt,expected;
  if(request){
   wfAssertOwnLeaveChange(fields.p_request,'cancel');
   const reason=String(fields.p_reason||'').trim();
   if(reason.length<3||reason.length>500)throw Error('取消原因須為 3 至 500 字');
   expected={request_id:fields.p_request,status:'pending'};
   sent=true;
   form.dataset.leaveCancelWrite='pending';
   receipt=await call('/rest/v1/rpc/wm_request_leave_cancellation','POST',{
    p_request:fields.p_request,p_reason:reason},app.token);
  }else{
   const item=(app.data?.leaveCancellations||[]).find(x=>x.id===fields.p_cancellation&&x.status==='pending');
   if(!item?.request_id||!wfCanReview(item.member_id,'leave_cancellation'))throw Error('取消申請已變更或無權審核');
   if(!['true','false'].includes(fields.p_approve))throw Error('無效的審核決定');
   const approve=fields.p_approve==='true';
   expected={id:item.id,request_id:item.request_id,status:approve?'approved':'rejected',
    original_status:approve?'cancelled':'approved'};
   sent=true;
   form.dataset.leaveCancelWrite='pending';
   receipt=await call('/rest/v1/rpc/wm_decide_leave_cancellation','POST',{
    p_cancellation:item.id,p_approve:approve,p_note:fields.p_note},app.token);
  }
  if(!current())return;
  if(typeof receipt?.id!=='string'||!receipt.id.trim()||
     !Object.entries(expected).every(([key,value])=>receipt[key]===value))throw Error('取消申請回覆不符');
  closeModal();
  try{await reload(true);}catch{}
  if(scope===wfWorkspaceScope()&&!$('overlay').querySelector('form'))banner(request?'取消申請已送出，原請假仍為已核准':'取消申請審核已儲存');
 }catch(err){
  if(!current())return;
  if(sent){banner('無法確認取消申請結果，請重新載入原申請核對，不要直接重送。',true);return;}
  banner(err.message||'操作失敗',true);if(submit)submit.disabled=false;
 }
},true);


/* HR-SCH-03: existing availability table now has real supervisor decisions.
   Approved preferences influence automatic drafts; pending blackout windows
   block risky automatic scheduling until the employee request is reviewed. */
let wfPendingAvailability=null,wfPendingForm=null,wfPendingWrite=null,wfPendingDates=null;
const wfPendingUnconfirmed=new WeakMap();
function wfPendingScope(){
 return [wfWorkspaceScope(),app.tab,app.date,role()].join('|');
}
function wfPendingRange(){
 if(wfPendingDates?.key===wfPendingScope())return wfPendingDates;
 const days=wfStaffingDays(app.date,'week');
 return {key:wfPendingScope(),from:days[0],through:days.at(-1)};
}
function wfPendingQueue(){
 const q=wfPendingAvailability;
 return q?.key===wfPendingScope()&&q.data===app.data?q:null;
}
function wfPendingAllowed(row,own){
 const member=person(row.member_id);
 if(row.tenant_id!==app.tenantId)return false;
 if(own.id===row.member_id)return member?.status==='active'&&member.user_id===app.user?.id;
 return role()!=='employee'&&wfCanReview(row.member_id,'availability');
}
function wfPendingAvailabilityParams(tenant,own,acting){
 const q=new URLSearchParams({tenant_id:'eq.'+tenant,status:'eq.pending'});
 if(acting==='employee')q.set('member_id','eq.'+own);
 return q;
}
async function wfLoadPendingAvailability(){
 if(app.tab!=='schedule'||app.mode!=='real'||!app.user?.id||!app.token||!app.tenantId||!app.data)throw Error('請登入後開啟班表');
 if(wfPendingQueue()?.loading)return;
 const tenant=app.tenantId,user=app.user.id,acting=role(),range=wfPendingRange();
 const state={key:wfPendingScope(),data:app.data,range,rows:null,error:null,loading:true};
 wfPendingAvailability=state;wfPendingForm=null;
 const current=()=>wfPendingQueue()===state;
 const check=()=>{if(!current())throw Error('待審區間或工作區已變更');};
 const verify=()=>wfVerifyScopedScheduleRole(tenant,user,acting,check,'可排班時段');
 render();
 try{
  const {begin,end}=wfAttendanceCaseDates(range.from,range.through);
  const own=await verify(),q=wfPendingAvailabilityParams(tenant,own.id,acting);
  let rows,count,finalCount;
  if(acting==='manager'){
   rows=await call('/rest/v1/rpc/wm_org_pending_availability','POST',{p_tenant:tenant,p_begin:begin,p_end:end},app.token);check();
   if(!Array.isArray(rows)||rows.length>2000)throw Error('無法確認待審時段');
   count=finalCount=rows.length;
  }else{
   q.set('starts_at','lt.'+end);q.set('ends_at','gt.'+begin);
   q.set('member.status','eq.active');q.set('member.tenant_id','eq.'+tenant);
   const columns='id,tenant_id,member_id,starts_at,ends_at,available,note,status,member:wm_members!inner(id,tenant_id,status)';
   const countUrl='/rest/v1/wm_availability?select=id,member:wm_members!inner(id)&'+q;
   count=await call(countUrl,'HEAD',null,app.token);check();
   if(!Number.isSafeInteger(count)||count<0||count>2000)throw Error('無法確認完整待審時段，請縮小日期區間');
   rows=await wfHistoryPages('wm_availability',columns,q.toString(),count,async(table,params)=>{check();const result=await query(table,params);check();return result;});
   finalCount=await call(countUrl,'HEAD',null,app.token);check();
  }
  const ids=new Set();
  if(finalCount!==count||rows.some(r=>{
   if(!r||typeof r.id!=='string'||typeof r.available!=='boolean')return true;
   const id=r.id.toLowerCase();
   if(ids.has(id))return true;
   ids.add(id);
   const start=Date.parse(r.starts_at),endAt=Date.parse(r.ends_at);
   return !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.id)||r.status!=='pending'||!wfPendingAllowed(r,own)||
    !r.member||r.member.id!==r.member_id||r.member.tenant_id!==tenant||r.member.status!=='active'||
    !Number.isFinite(start)||!Number.isFinite(endAt)||endAt<=start||start>=Date.parse(end)||endAt<=Date.parse(begin);
  }))throw Error('待審時段資料或查閱範圍已變更，請重新查詢');
  if((await verify()).id!==own.id)throw Error('查閱身分已變更，請重新查詢');
  state.rows=rows.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id));
 }catch(error){if(current())state.error=error.message;}
 finally{state.loading=false;}
 if(current())render();
}
function wfPendingItem(id){
 return wfPendingQueue()?.rows?.find(x=>x.id===id)||null;
}
async function wfSavePendingAvailability(item,decision,note,queue){
 const key=wfPendingScope(),tenant=app.tenantId,user=app.user?.id,acting=role();
 if(wfPendingWrite?.key===key)return;
 const job={key};wfPendingWrite=job;
 const current=()=>wfPendingWrite===job&&key===wfPendingScope();
 const check=()=>{
  if(!current()||wfPendingQueue()!==queue||wfPendingItem(item.id)!==item)
   throw Error('待審時段或登入範圍已變更，請重新查詢');
 };
 try{
  check();
  if(wfPendingUnconfirmed.get(queue)?.has(item.id))throw Error("無法確認待審時段處理結果，請先重新查詢，勿直接重送");
  const own=await wfVerifyScopedScheduleRole(tenant,user,acting,check,'待審時段');
  const want=decision==='withdrawn'?'withdrawn':decision==='approved'?'approved':'rejected';
  if(want!==decision||!wfPendingAllowed(item,own)||
    (want==='withdrawn'?item.member_id!==own.id:!wfCanReview(item.member_id,'availability')))
   throw Error('沒有執行此待審操作的權限');
  const q=wfPendingAvailabilityParams(tenant,own.id,acting);
  q.set('select','id,tenant_id,member_id,starts_at,ends_at,available,status');
  q.set('id','eq.'+item.id);q.set('member_id','eq.'+item.member_id);q.set('limit','2');
  const rows=await query('wm_availability',q.toString());check();
  const r=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  if(!r||r.tenant_id!==tenant||r.member_id!==item.member_id||r.id!==item.id||r.status!=='pending'||
    Date.parse(r.starts_at)!==Date.parse(item.starts_at)||Date.parse(r.ends_at)!==Date.parse(item.ends_at)||
    r.available!==item.available)throw Error('此時段已處理或有變動，請重新查詢');
  const isWithdraw=want==='withdrawn';
  const unconfirmed=()=>{
   if(!wfPendingUnconfirmed.has(queue))wfPendingUnconfirmed.set(queue,new Set());
   wfPendingUnconfirmed.get(queue).add(item.id);
   return Error('無法確認待審時段處理結果，請先重新查詢，勿直接重送');
  };
  let result;
  try{
   result=await call('/rest/v1/rpc/'+(isWithdraw?'wm_withdraw_availability':'wm_review_availability'),'POST',
    isWithdraw?{p_availability:item.id}:{p_availability:item.id,p_approved:want==='approved',p_note:note},app.token,false);
  }catch{throw unconfirmed();}
  check();
  if(result?.id!==item.id||result?.status!==want)throw unconfirmed();
  if(!isWithdraw)closeModal();
  await reload(true);
  if(!current())return;
  await wfLoadPendingAvailability();
  if(current())banner(isWithdraw?'已撤回時段申請':want==='approved'?'已核准可排班時段':'已駁回可排班時段');
 }catch(error){if(current())throw error;}
 finally{if(wfPendingWrite===job)wfPendingWrite=null;}
}
const wfPriorAvailabilitySchedule=schedule;
schedule=function(){
 wfPriorAvailabilitySchedule();
 if(app.mode!=='demo'&&(app.mode!=='real'||!app.token))return;
 const cutoff=Number(app.data?.availabilityPolicy?.cutoff_hours??0);
 const isAdmin=['owner','hr'].includes(role());
 const policy=panel('可排班時段提交截止時間',
  '<p>員工需在可排班時段開始前'+(app.mode==='demo'?'超過':'至少')+' <strong>'+cutoff+' 小時</strong>送出（0 代表可在開始前提交）。</p>'+
  '<p class="muted">'+(app.mode==='demo'?'員工送出的時段要等主管審核。「不可上班」送出後，自動補排就會避開；核准後仍會避開。':'主管必須核准後才視為正式偏好；尚未審核的不可上班區間也會暫時阻止自動排班。')+'</p>',
  isAdmin?'<button type="button" class="btn small" data-wf-availability="cutoff">設定截止時間</button>':'');
 if(app.mode==='demo'){$('appContent').insertAdjacentHTML('beforeend',policy);return;}
 const range=wfPendingRange(),queue=wfPendingQueue(),pending=queue?.rows||[];
 const rows=pending.map(a=>{
  const self=person(a.member_id)?.user_id===app.user?.id;
  return tr([personLabel(a.member_id),taiStamp(a.starts_at),taiStamp(a.ends_at),
   a.available?'可上班':'不可上班',esc(a.note||'—'),
   self?'<button type="button" class="btn small danger" data-wf-availability="withdraw" data-id="'+esc(a.id)+'">撤回</button>':
   '<button type="button" class="btn small primary" data-wf-availability="review" data-id="'+esc(a.id)+'" data-ok="true">核准</button> '+
   '<button type="button" class="btn small danger" data-wf-availability="review" data-id="'+esc(a.id)+'" data-ok="false">駁回</button>']);
 });
 const controls='<div class="toolbar"><div class="field"><label for="pendingAvailabilityFrom">起日（台灣）</label>'+
  '<input type="date" id="pendingAvailabilityFrom" value="'+esc(range.from)+'"></div>'+
  '<div class="field"><label for="pendingAvailabilityThrough">迄日（台灣）</label>'+
  '<input type="date" id="pendingAvailabilityThrough" value="'+esc(range.through)+'"></div>'+
  '<button type="button" class="btn" data-wf-availability="lookup">查詢待審時段</button></div>'+
  '<p class="muted">僅列可存取且尚未處理的時段，跨夜與指定日期重疊也會列入。查詢不會送出審核或撤回。</p>';
 const content=queue?.rows?table(['員工','開始','結束','偏好','原因','操作'],rows):
  '<p role="status" class="notice">'+esc(queue?.error?wfUserError(queue.error):(!queue?'請選日期後查詢待審時段':'查詢待審時段中…'))+'</p>';
 $('appContent').insertAdjacentHTML('beforeend',policy+panel('待審核的可排班時段',controls+content));
};
function wfAvailabilityReviewModal(id,approved){
 const item=wfPendingItem(id);
 if(!item||!wfCanReview(item.member_id,'availability'))throw Error('沒有審核此員工的權限');
 const decision=approved?'approved':'rejected';
 openModal(approved?'核准可排班時段':'駁回可排班時段',
  modalForm('wf_availability_review',[
   {name:'p_availability',label:'申請內容',wide:true,html:'<input name="p_availability" type="hidden" value="'+esc(id)+'"><p>'+
    personLabel(item.member_id)+' · '+taiStamp(item.starts_at)+'～'+taiStamp(item.ends_at)+'</p>'},
   {name:'p_approved',label:'決定',html:'<input name="p_approved" type="hidden" value="'+String(approved)+'"><p>'+(approved?'核准':'駁回')+'</p>'},
   {name:'p_note',label:'審核備註',wide:true,html:'<textarea name="p_note" maxlength="500" rows="3"></textarea>'}
  ],approved?'確認核准':'確認駁回'));
 wfPendingForm={node:$('overlay').querySelector('[data-form="wf_availability_review"]'),queue:wfPendingQueue(),item,decision};
}
const wfAvailabilityCutoffForms=new WeakMap();
const wfAvailabilityCutoffCurrent=form=>{
 const at=wfAvailabilityCutoffForms.get(form);
 return Boolean(at&&form.isConnected&&at.scope===wfWorkspaceScope()&&at.actor===role());
};
function wfAvailabilityCutoffModal(){
 if(!['owner','hr'].includes(role())||(app.mode!=='real'&&app.mode!=='demo'))throw Error('只有企業負責人或人資可設定');
 openModal('設定可排班時段截止時間',
  modalForm('wf_availability_cutoff',[
   {name:'p_cutoff_hours',label:'提前多少小時截止（0–336）',
    html:'<input name="p_cutoff_hours" type="number" min="0" max="336" step="1" required value="'+Number(app.data?.availabilityPolicy?.cutoff_hours??0)+'">'}
  ],'儲存企業規則')+
  '<p class="muted">只影響之後提交的時段；已送出的申請仍保留原審核紀錄。</p>');
 const form=$('overlay').querySelector('[data-form="wf_availability_cutoff"]');
 if(form)wfAvailabilityCutoffForms.set(form,{scope:wfWorkspaceScope(),actor:role()});
}
$('appContent').addEventListener('change',event=>{
 const field={pendingAvailabilityFrom:'from',pendingAvailabilityThrough:'through'}[event.target.id];
 if(!field)return;
 wfPendingDates={...wfPendingRange(),[field]:event.target.value};wfPendingAvailability=null;wfPendingForm=null;
 render();
});
document.addEventListener('click',async event=>{
 const btn=event.target.closest('[data-wf-availability]');
 if(!btn||!btn.closest('#appContent')||btn.disabled)return;
 event.preventDefault();
 try{
  if(btn.dataset.wfAvailability==='lookup')await wfLoadPendingAvailability();
  else if(btn.dataset.wfAvailability==='review')wfAvailabilityReviewModal(btn.dataset.id,btn.dataset.ok==='true');
  else if(btn.dataset.wfAvailability==='cutoff')wfAvailabilityCutoffModal();
  else if(btn.dataset.wfAvailability==='withdraw'){
   const item=wfPendingItem(btn.dataset.id),queue=wfPendingQueue();
   if(!item||person(item.member_id)?.user_id!==app.user?.id)throw Error('只能撤回本人待審的時段');
   if(!confirm('確定撤回這筆尚未審核的可排班時段？'))return;
   btn.disabled=true;
   await wfSavePendingAvailability(item,'withdrawn','',queue);
  }
 }catch(err){banner(err.message,true);btn.disabled=false;}
});
$('overlay').addEventListener('submit',async event=>{
 const form=event.target;
 if(!['wf_availability_review','wf_availability_cutoff'].includes(form?.dataset?.form))return;
 event.preventDefault();event.stopImmediatePropagation();
 if(form.dataset.cutoffWrite)return;
 const submit=form.querySelector('[type="submit"]');if(submit)submit.disabled=true;
 try{
  const f=Object.fromEntries(new FormData(form).entries());
  if(form.dataset.form==='wf_availability_cutoff'&&!wfAvailabilityCutoffCurrent(form))
   throw Error('企業或登入權限已變更，請重新開啟截止時間設定。');
  if(app.mode==='demo'&&form.dataset.form==='wf_availability_cutoff'){
   const hours=Number(f.p_cutoff_hours);if(!String(f.p_cutoff_hours??'').trim()||!Number.isInteger(hours)||hours<0||hours>336)throw Error('請輸入 0 至 336 小時');
   wfTrialSetup.cutoff=hours;wfTrialApply(app.data);wfTrialPersist(app.data);closeModal();render();banner('試用截止時間已儲存於此裝置');return;
  }
  if(app.mode!=='real'||!app.token)throw Error('請登入正式企業帳號');
  if(form.dataset.form==='wf_availability_review'){
   const pending=wfPendingForm;
   if(pending?.node!==form||pending.item.id!==f.p_availability||
     (f.p_approved!=='true'&&f.p_approved!=='false')||pending.decision!==(f.p_approved==='true'?'approved':'rejected'))
    throw Error('待審時段表單已變更，請重新開啟');
   await wfSavePendingAvailability(pending.item,pending.decision,f.p_note,pending.queue);
   return;
  }
  const hours=Number(f.p_cutoff_hours),tenant=app.tenantId,scope=wfWorkspaceScope();
  if(!String(f.p_cutoff_hours??'').trim()||!Number.isInteger(hours)||hours<0||hours>336)
   throw Error('請輸入 0 至 336 小時');
  if(!['owner','hr'].includes(role()))throw Error('只有企業負責人或人資可設定');
  const actor=role(),current=()=>wfAvailabilityCutoffCurrent(form);
  form.dataset.cutoffWrite='pending';
  try{
   const receipt=await call('/rest/v1/rpc/wm_set_availability_policy','POST',
    {p_tenant:tenant,p_cutoff_hours:hours},app.token,false);
   if(!current())return;
   if(receipt?.saved!==true||receipt.cutoff_hours!==hours)throw Error('未收到符合設定的回覆');
  }catch{
   if(current())banner('無法確認截止時間是否已儲存，請重新載入企業設定核對，不要直接重送。',true);
   return;
  }
  closeModal();
  try{await reload(true);}catch{}
  if(scope===wfWorkspaceScope()&&actor===role()&&!$('overlay').querySelector('form'))banner('截止時間已儲存');
 }catch(err){banner(err.message,true);if(submit)submit.disabled=false;}
},true);


/* HR-LVE-03: date amendment for approved leave. Reuse wm_requests, request_actions,
 * existing member hierarchy and policy balances. The server checks all auth,
 * stages, month locks, duplicate leave, and policy version before committing. */
const wfPreviousAmendmentRequests=requests;
requests=function(){
 wfPreviousAmendmentRequests();
 if(app.mode!=='real'||!app.token)return;
 const me=(app.data?.members||[]).find(m=>m.user_id===app.user?.id&&m.tenant_id===app.tenantId);
 if(!me)return;
 const now=Date.now();
 const requestsForMember=(app.data?.requests||[]).filter(r=>wfEligibleOwnLeaveChange(r,me.id,'amend',now));
 const amendments=(app.data?.leaveAmendments||[]).filter(a=>a.member_id===me.id);
 const rows=requestsForMember.map(r=>tr([
  esc(wfLeaveRecordLabel(r)),esc(taiStamp(r.starts_at)),esc(taiStamp(r.ends_at)),
  wfHasPendingLeaveChange(app.data,me.id,r.id)?
   '<span class="chip pending">有待審變更／取消</span>':
   '<button type="button" class="btn small" data-wf-leave-amend="submit" data-id="'+esc(r.id)+'">修改請假日期</button>'
 ]));
 const history=amendments.map(a=>tr([
  esc(taiStamp(a.original_starts_at))+'～'+esc(taiStamp(a.original_ends_at)),
  esc(taiStamp(a.proposed_starts_at))+'～'+esc(taiStamp(a.proposed_ends_at)),
  a.status==='pending'?'待審核（'+Number(a.completed_steps||0)+'／'+Number(a.required_steps||1)+' 關）':
    a.status==='approved'?'已核准變更':'變更遭駁回',
  esc(a.reason),esc(a.decision_note||'—')
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('修改已核准請假',
   '<div class="notice">申請變更期間，原本核准的假單不變；所有審核關卡完成後才更新日期。已開始或已月結的日期不能直接修改。</div>'+
   table(['假別','原開始','原結束','操作'],rows))+
  panel('請假日期變更紀錄',table(['原期間','變更期間','審核結果','原因','審核備註'],history)));
};
const wfPreviousAmendmentApprovals=approvals;
approvals=function(){
 wfPreviousAmendmentApprovals();
 if(app.mode!=='real'||!app.token||!manager())return;
 const waiting=(app.data?.leaveAmendments||[]).filter(a=>a.status==='pending'&&wfCanReview(a.member_id,'leave_amendment'));
 const rows=waiting.map(a=>tr([
  personLabel(a.member_id),
  esc(taiStamp(a.original_starts_at))+'～'+esc(taiStamp(a.original_ends_at)),
  esc(taiStamp(a.proposed_starts_at))+'～'+esc(taiStamp(a.proposed_ends_at)),
  esc(a.reason),
  Number(a.completed_steps||0)+'／'+Number(a.required_steps||1),
  '<button type="button" class="btn small primary" data-wf-leave-amend="review" data-id="'+esc(a.id)+'" data-ok="true">核准本關</button> '+
  '<button type="button" class="btn small danger" data-wf-leave-amend="review" data-id="'+esc(a.id)+'" data-ok="false">駁回</button>'
 ]));
 $('appContent').insertAdjacentHTML('beforeend',
  panel('待審核的請假日期變更',
   table(['員工','原核准期間','新申請期間','變更原因','完成簽核','操作'],rows)+
   '<p class="muted">多層審核必須由不同主管完成；所有關卡完成前原請假日期與額度不會改動。</p>'));
};
function wfLocalDateTime(iso){
 const parts=new Intl.DateTimeFormat('en-CA',{
  timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).formatToParts(new Date(iso));
 const out=Object.fromEntries(parts.filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 return out.year+'-'+out.month+'-'+out.day+'T'+out.hour+':'+out.minute;
}
function wfLeaveAmendPayload(values, original, now=Date.now()){
 const toIso=value=>{
  const m=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/.exec(value||'');
  return m&&wfValidWeeklyDate(m[1])?tzIso(value):'';
 };
 const start=toIso(values.p_start),end=toIso(values.p_end);
 const from=Date.parse(start),through=Date.parse(end);
 if(!start||!end||through<=from||through-from>31*86400000)
  throw Error('新請假期間起訖不正確，且不得超過 31 天。');
 if(from<=now)throw Error('新請假開始時間須晚於現在。');
 if(from===Date.parse(original.starts_at)&&through===Date.parse(original.ends_at))
  throw Error('新舊請假期間相同，無須申請變更。');
 const reason=String(values.p_reason??'').trim(),length=Array.from(reason).length;
 if(length<3||length>500)throw Error('請輸入 3 至 500 字的變更原因。');
 return {p_request:values.p_request,p_start:start,p_end:end,p_reason:reason};
}
function wfShowLeaveAmendment(id){
 const r=wfAssertOwnLeaveChange(id,'amend');
 openModal('申請修改已核准請假日期',modalForm('wf_leave_amend_request',[
  {name:'p_request',label:'原核准假期',wide:true,html:
   '<input type="hidden" name="p_request" value="'+esc(id)+'">'+
   '<p>'+esc(wfLeaveRecordLabel(r))+' · '+esc(taiStamp(r.starts_at))+'～'+esc(taiStamp(r.ends_at))+'</p>'},
  {name:'p_start',label:'新請假開始',html:input('p_start','datetime-local',wfLocalDateTime(r.starts_at))},
  {name:'p_end',label:'新請假結束',html:input('p_end','datetime-local',wfLocalDateTime(r.ends_at))},
  {name:'p_reason',label:'變更原因（3–500 字）',wide:true,
   html:'<textarea name="p_reason" minlength="3" maxlength="500" rows="3" required></textarea>'}
 ],'送出變更申請')+
 '<p class="muted">原核准日期在主管完成簽核前不受影響。新期間會重新檢查請假重疊、假額與月結規則。</p>');
}
function wfShowLeaveAmendDecision(id,approve){
 const a=(app.data?.leaveAmendments||[]).find(x=>x.id===id&&x.status==='pending');
 if(!a||!wfCanReview(a.member_id,'leave_amendment'))throw Error('沒有審核此日期變更的權限');
 openModal(approve?'核准請假日期變更':'駁回請假日期變更',
  modalForm('wf_leave_amend_review',[
   {name:'p_amendment',label:'變更內容',wide:true,html:
    '<input type="hidden" name="p_amendment" value="'+esc(id)+'"><p>'+
    personLabel(a.member_id)+' · '+esc(taiStamp(a.proposed_starts_at))+'～'+
    esc(taiStamp(a.proposed_ends_at))+'</p>'},
   {name:'p_approved',label:'審核決定',html:
    '<input type="hidden" name="p_approved" value="'+String(approve)+'"><p>'+
    (approve?'核准本關（需完成所有簽核才生效）':'駁回並保留原核准期間')+'</p>'},
   {name:'p_note',label:'簽核意見',wide:true,
    html:'<textarea name="p_note" maxlength="500" rows="3"></textarea>'}
  ],approve?'確認核准':'確認駁回'));
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-wf-leave-amend]');
 if(!button||!button.closest('#appContent'))return;
 event.preventDefault();
 try{
  if(button.dataset.wfLeaveAmend==='submit')wfShowLeaveAmendment(button.dataset.id);
  else if(button.dataset.wfLeaveAmend==='review')
    wfShowLeaveAmendDecision(button.dataset.id,button.dataset.ok==='true');
 }catch(err){banner(err.message||'操作失敗',true);}
});
const wfLeaveAmendFlights=new WeakSet();
function wfLeaveAmendReceipt(result,values,isRequest){
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 if(typeof result?.id!=='string'||!uuid.test(result.id))return null;
 const required=result.required_steps,completed=result.completed_steps;
 if(!Number.isInteger(required)||required<1||required>3)return null;
 if(isRequest)return result.request_id===values.p_request&&result.status==='pending'?'已送出日期變更，等待簽核':null;
 if(result.id!==values.p_amendment)return null;
 if(values.p_approved==='false')return result.status==='rejected'&&completed===0?'已駁回日期變更，保留原核准期間':null;
 if(values.p_approved!=='true')return null;
 if(result.status==='pending'&&Number.isInteger(completed)&&completed>=1&&completed<required)
  return '已核准本關，日期仍待後續簽核';
 if(result.status==='approved'&&completed===required)
  return '日期變更已完成核准';
 return null;
}

$('overlay').addEventListener('submit',async event=>{
 const form=event.target;
 if(!['wf_leave_amend_request','wf_leave_amend_review'].includes(form?.dataset?.form))return;
 event.preventDefault();event.stopImmediatePropagation();
 if(wfLeaveAmendFlights.has(form))return;
 const scope=wfWorkspaceScope();
 const current=()=>wfWorkspaceScope()===scope&&$('overlay').contains(form);
 if(!current())return;
 wfLeaveAmendFlights.add(form);
 const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
 const uncertain='無法確認日期變更是否已保存。請先重新載入核對該筆紀錄，不要直接再送。';
 let confirmed,submitted=false;
 try{
  if(app.mode!=='real'||!app.token)throw Error('請先登入企業帳號');
  const values=Object.fromEntries(new FormData(form).entries());
  const isRequest=form.dataset.form==='wf_leave_amend_request';
  let receipt;
  if(isRequest){
   const original=wfAssertOwnLeaveChange(values.p_request,'amend');
   const payload=wfLeaveAmendPayload(values,original);
   submitted=true;
   receipt=await call('/rest/v1/rpc/wm_request_leave_amendment','POST',payload,app.token,false);
  }else{
   if(!['true','false'].includes(values.p_approved))throw Error('請重新開啟日期變更審核');
   submitted=true;
   receipt=await call('/rest/v1/rpc/wm_review_leave_amendment','POST',{
    p_amendment:values.p_amendment,p_approved:values.p_approved==='true',p_note:values.p_note},app.token,false);
  }
  confirmed=wfLeaveAmendReceipt(receipt,values,isRequest);
 }catch(err){
  if(submitted){if(current())banner(uncertain,true);return;}
  wfLeaveAmendFlights.delete(form);
  if(current()){banner(err.message||'操作失敗',true);if(submit)submit.disabled=false;}
  return;
 }
 if(!current())return;
 if(!confirmed){
  banner(uncertain,true);
  return;
 }
 closeModal();
 const refreshWarning='已保存，但畫面未能更新；請重新載入確認，無須再送出。';
 try{await reload(true);}catch{
  if(wfWorkspaceScope()===scope)banner(refreshWarning,true);
  return;
 }
 if(wfWorkspaceScope()===scope){
  const syncFailed=!!$('appContent').querySelector('#retryLoad');
  banner(syncFailed?refreshWarning:confirmed,syncFailed);
 }
},true);


/* PRD HR-ATT-10 / HR-RPT-05: audited multi-year attendance export.
 * Existing punch, correction, review action and adjustment sources are used.
 * Every REST result is checked against the authenticated snapshot counts.
 * A partial download is never presented as a successful legal record export. */
const wfPriorHistoryReports=reports;
const WF_HISTORY_EXPORT_LABEL='下載完整出勤歷程 CSV';
const WF_HISTORY_EXPORT_PENDING='正在準備出勤歷程…';
let wfHistoryExportFlight=null;
function wfHistoryExportCurrent(flight){
 if(!flight||wfHistoryExportFlight!==flight||flight.scope!==wfWorkspaceScope()||app.tab!=='reports')return false;
 const form=$('wfHistoryExportForm');
 return !!form&&['member_id','from','to'].every(key=>form.elements.namedItem(key)?.value===flight.values[key]);
}
reports=function(){
 wfPriorHistoryReports();
 if(app.mode!=='real'||!app.token)return;
 const self=wfMyMember();
 const candidates=(app.data?.members||[]).filter(m=>manager()||m.user_id===app.user?.id);
 const selected=app.historyExportMemberId&&candidates.some(m=>m.id===app.historyExportMemberId)?
  app.historyExportMemberId:self?.id||candidates[0]?.id||'';
 const memberOptions=candidates.map(m=>'<option value="'+esc(m.id)+'" '+
  (m.id===selected?'selected':'')+'>'+esc(m.display_name)+'</option>').join('');
 const from=app.historyExportFrom||dayAdd(today(),-30),to=app.historyExportTo||today();
 const historyPending=wfHistoryExportFlight?.scope===wfWorkspaceScope();
 $('appContent').insertAdjacentHTML('beforeend',panel('下載出勤與補卡紀錄',
  '<div class="notice">可下載單一員工最多五年的打卡、補卡申請及審核紀錄。匯出操作會留下紀錄。</div>'+
  '<form id="wfHistoryExportForm"><div class="form-grid">'+
  '<div class="field"><label for="wfHistoryMember">員工</label><select id="wfHistoryMember" name="member_id" required>'+memberOptions+'</select></div>'+
  '<div class="field"><label for="wfAttendanceExportFrom">開始日期</label><input id="wfAttendanceExportFrom" name="from" type="date" required value="'+esc(from)+'"></div>'+
  '<div class="field"><label for="wfAttendanceExportTo">結束日期</label><input id="wfAttendanceExportTo" name="to" type="date" required value="'+esc(to)+'"></div>'+
  '</div><div class="modal-actions"><button class="btn primary" type="submit"'+(historyPending?' disabled':'')+'>'+
  (historyPending?WF_HISTORY_EXPORT_PENDING:WF_HISTORY_EXPORT_LABEL)+'</button></div></form>'+
  '<p class="muted">只會下載查詢完整且有權查看的出勤及補卡紀錄。這些紀錄不等同最終核定的薪資工時。</p>'
 ));
};
function wfHistoryRange(from,to){
 if(!wfValidWeeklyDate(from)||!wfValidWeeklyDate(to)||from>to)
  throw Error('出勤匯出起訖日期不正確');
 const years=new Date(from+'T00:00:00Z');
 years.setUTCFullYear(years.getUTCFullYear()+5);
 if(new Date(to+'T00:00:00Z')>years)throw Error('每次最多匯出連續五年，請分批查詢');
 return {begin:new Date(from+'T00:00:00+08:00').toISOString(),
   end:new Date(dayAdd(to,1)+'T00:00:00+08:00').toISOString()};
}
async function wfHistoryPages(table,columns,conditions,count,read=query){
 const rows=[],size=500;
 if(!Number.isSafeInteger(count)||count<0)throw Error('伺服器的出勤事件筆數格式錯誤');
 for(let offset=0;offset<count;offset+=size){
  const take=Math.min(size,count-offset);
  const params='select='+columns+'&'+conditions+
   '&order='+((table==='wm_request_actions')?'at.asc,id.asc':
     (table==='wm_punches')?'punched_at.asc,id.asc':
     (table==='wm_attendance_adjustments')?'created_at.asc,id.asc':'created_at.asc,id.asc')+
   '&limit='+take+'&offset='+offset;
  const part=await read(table,params);
  if(!Array.isArray(part)||part.length!==take)
    throw Error('讀取 '+table+' 第 '+(offset+1)+' 筆時缺少資料，已取消匯出');
  rows.push(...part);
 }
 if(rows.length!==count)throw Error('歷史紀錄筆數不一致，已取消匯出');
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('歷史資料分頁重複，已取消匯出');
 return rows;
}
async function wfExportAttendanceHistory(from,to,memberId,stillCurrent=()=>true){
 if(app.mode!=='real'||!app.token||!app.tenantId)throw Error('請登入企業再下載');
 const tenant=app.tenantId,scope=wfWorkspaceScope();
 const assertScope=()=>{
  if(scope!==wfWorkspaceScope()||!stillCurrent())throw Error('出勤匯出範圍已變更，請重新下載');
 };
 // Every page belongs to the workspace that approved the export; rotating a token is not a switch.
 const inScope=async request=>{
  assertScope();
  try{return await request();}
  finally{assertScope();}
 };
 const read=(table,params)=>inScope(()=>query(table,params));
 const member=(app.data?.members||[]).find(m=>m.id===memberId);
 if(!member||(!manager()&&member.user_id!==app.user?.id))
  throw Error('無權匯出這位員工的出勤紀錄');
 const range=wfHistoryRange(from,to);
 const prepared=await inScope(()=>call('/rest/v1/rpc/wm_prepare_attendance_export','POST',
  {p_tenant:tenant,p_member:memberId,p_from:from,p_to:to},app.token));
 if(!prepared||prepared.tenant_id!==tenant||prepared.member_id!==memberId)
  throw Error('伺服器未授權本次出勤匯出');
 const asOf=encodeURIComponent(prepared.as_of),t=encodeURIComponent(tenant),m=encodeURIComponent(memberId);
 const begin=encodeURIComponent(range.begin),end=encodeURIComponent(range.end);
 const common='tenant_id=eq.'+t+'&member_id=eq.'+m;
 const punches=await wfHistoryPages('wm_punches',
  'id,tenant_id,member_id,kind,punched_at,source,actor_id,idempotency_key',
  common+'&punched_at=gte.'+begin+'&punched_at=lt.'+end+
   '&punched_at=lt.'+asOf,Number(prepared.punch_count),read);
 const correctionFilters=common+'&kind=eq.correction&starts_at=lt.'+end+
  '&ends_at=gt.'+begin+'&created_at=lt.'+asOf;
 const corrections=await wfHistoryPages('wm_requests',
  'id,tenant_id,member_id,kind,correction_type,starts_at,ends_at,reason,status,created_at,reviewer_id,decided_at,decision_note',
  correctionFilters,Number(prepared.correction_count),read);
 const adjustments=await wfHistoryPages('wm_attendance_adjustments',
  'id,tenant_id,member_id,request_id,corrected_start,corrected_end,created_at',
  common+'&corrected_start=lt.'+end+'&corrected_end=gt.'+begin+
  '&created_at=lt.'+asOf,Number(prepared.adjustment_count),read);
 const actions=[];
 // Request IDs are selected by an RLS-authorized fetch, not derived from user input.
 for(let i=0;i<corrections.length;i+=25){
  const requestIds=corrections.slice(i,i+25).map(r=>r.id);
  const ids=requestIds.join(',');
  for(let actionOffset=0;;actionOffset+=500){
   const chunk=await read('wm_request_actions','select=id,tenant_id,request_id,actor_id,action,note,at'+
     '&tenant_id=eq.'+t+'&request_id=in.('+ids+')&at=lt.'+asOf+
     '&order=at.asc,id.asc&limit=500&offset='+actionOffset);
   if(!Array.isArray(chunk))throw Error('補卡審核歷程回傳資料不正確');
   actions.push(...chunk);
   if(actions.length>Number(prepared.action_count))
     throw Error('補卡審核歷程筆數異常，取消匯出');
   if(chunk.length<500)break;
  }
 }
 if(actions.length!==Number(prepared.action_count)||
  new Set(actions.map(r=>r.id)).size!==actions.length)
  throw Error('補卡審核歷程筆數不一致，取消不完整匯出');
 assertScope();
 const csv=[
  ['LINE Workforce｜出勤與補正原始紀錄'],
  ['匯出驗證編號',prepared.export_id],
  ['企業識別',tenant],['員工',member.display_name],['員工編號',member.employee_code||''],
  ['開始日期',from],['結束日期',to],['資料截止 UTC',prepared.as_of],
  ['原始打卡筆數',punches.length],['補卡申請筆數',corrections.length],
  ['申請簽核動作筆數',actions.length],['補卡更正筆數',adjustments.length],
  [],
  ['種類','紀錄 ID','所屬申請 ID','台灣時間','原始時間 UTC','狀態／動作',
   '期間開始 UTC','期間結束 UTC','說明','來源／類型','操作者 UUID']
 ];
 for(const p of punches)csv.push(['原始打卡',p.id,'',taiStamp(p.punched_at),p.punched_at,
  kind(p.kind),'','',p.idempotency_key||'',p.source||'',p.actor_id||'']);
 for(const r of corrections)csv.push(['補卡申請',r.id,r.id,taiStamp(r.created_at),r.created_at,
  status(r.status),r.starts_at,r.ends_at,r.reason||'',r.correction_type||'未分類',r.reviewer_id||'']);
 for(const h of actions)csv.push(['補卡審核歷程',h.id,h.request_id,taiStamp(h.at),h.at,
  h.action,'','',h.note||'','',h.actor_id||'']);
 for(const a of adjustments)csv.push(['補卡核准後更正',a.id,a.request_id,taiStamp(a.created_at),a.created_at,
  '更正紀錄',a.corrected_start,a.corrected_end,'保留原始打卡','資料庫更正', '']);
 const csvText='\uFEFF'+csv.map(row=>row.map(reportCell).join(',')).join('\r\n');
 const blob=new Blob([csvText],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob);
 try{
  const link=document.createElement('a');
  link.href=url;link.download='workforce-history-'+memberId.slice(0,8)+'-'+from+'-'+to+'.csv';
  document.body.appendChild(link);link.click();link.remove();
 }finally{setTimeout(()=>URL.revokeObjectURL(url),1500);}
 return {events:punches.length,corrections:corrections.length,
  actions:actions.length,adjustments:adjustments.length};
}
$('appContent').addEventListener('submit',async event=>{
 const form=event.target;
 if(form?.id!=='wfHistoryExportForm')return;
 event.preventDefault();
 const submit=form.querySelector('button[type="submit"]');
 const scope=wfWorkspaceScope();
 if(!form.isConnected||app.tab!=='reports'||submit?.disabled||wfHistoryExportFlight?.scope===scope)return;
 const vals=Object.fromEntries(new FormData(form).entries());
 const flight={scope,values:vals};
 const stillCurrent=()=>wfHistoryExportCurrent(flight);
 wfHistoryExportFlight=flight;
 if(submit){submit.disabled=true;submit.textContent=WF_HISTORY_EXPORT_PENDING;}
 try{
  app.historyExportMemberId=vals.member_id;app.historyExportFrom=vals.from;app.historyExportTo=vals.to;
  const out=await wfExportAttendanceHistory(vals.from,vals.to,vals.member_id,stillCurrent);
  if(stillCurrent())banner('完整出勤歷史 CSV 已下載：打卡 '+out.events+'、補卡 '+out.corrections+
   '、審核 '+out.actions+'、更正 '+out.adjustments+' 筆');
 }catch(err){if(stillCurrent())banner(err.message||'出勤歷史匯出失敗',true);}
 finally{
  if(wfHistoryExportFlight===flight){
   wfHistoryExportFlight=null;
   if(scope===wfWorkspaceScope()&&app.tab==='reports'){
    const live=$('wfHistoryExportForm')?.querySelector('button[type="submit"]');
    if(live){live.disabled=false;live.textContent=WF_HISTORY_EXPORT_LABEL;}
   }
  }
 }
});


/* HR-OPS: manually downloadable owner/HR operational archive. Browser-only:
   no Cloudflare Worker, no scheduled jobs, no authentication secrets, no writes.
   This is NOT an atomic Supabase backup or a database restore mechanism. */
const WF_ARCHIVE_TABLES=[
 'wm_tenants',
 'wm_branches',
 'wm_departments',
 'wm_members',
 'wm_shifts',
 'wm_punches',
 'wm_requests',
 'wm_request_actions',
 'wm_notifications',
 'wm_leave_entitlements',
 'wm_leave_policies',
 'wm_period_closures',
 'wm_period_adjustments',
 'wm_attendance_adjustments',
 'wm_attendance_anomalies',
 'wm_attendance_rules',
 'wm_availability',
 'wm_availability_policies',
 'wm_shift_templates',
 'wm_staffing_requirements',
 'wm_schedule_rules',
 'wm_member_branches',
 'wm_branch_qr_settings',
 'wm_request_documents',
 'wm_leave_amendment_steps',
 'wm_leave_amendments',
 'wm_leave_cancellations',
 'wm_line_deliveries',
 'wm_org_role_audit',
 'wm_request_approval_steps',
 'wm_shift_revisions',
 'wm_audit',
 'wm_qr_uses'
];
const WF_ARCHIVE_PAGE_SIZE=500;
const WF_ARCHIVE_MAX_ROWS=50000;
TABS.backup=['企業營運資料匯出','由企業負責人或人資手動下載營運資料，供內部保存與稽核。'];

app.archiveBusy=false;
const wfBeforeArchiveRender=render;
render=function(){
 wfBeforeArchiveRender();
 const archiveNav=document.querySelector('#nav [data-tab="backup"]');
 if(archiveNav)archiveNav.hidden=app.mode!=='real'||!app.data||!['owner','hr'].includes(role());
 if(!app.data||app.tab!=='backup')return;
 heading();
 if(app.mode!=='real'||!app.token||!['owner','hr'].includes(role())){
  $('appContent').innerHTML=panel('權限限制',
   '<p>只有正式企業的負責人或人資管理者可以匯出企業營運資料。</p>');
  return;
 }
 const content='<p>下載企業營運資料（JSON 格式），供企業自行保存。'
  +'檔案直接下載至你的裝置。</p>'+
  '<p class="muted">包含員工個資、班表、打卡、請假、簽核、通知、月結等營運紀錄。'
  +'不包含帳號密碼、登入憑證、邀請密鑰、附件原始檔或整個資料庫的還原能力。'
  +'執行期間有人修改資料可能造成非同一時間點的結果；這份檔案不能用來完整還原系統。</p>'+
  '<div class="notice warning">檔案包含敏感個資，請儲存在受控、加密的裝置，'
  +'不要透過公開聊天群組或不受信任的雲端硬碟傳送。'
  +'雇主仍須另行確保出勤紀錄至少保存五年及可依法提供。</div>'+
  '<button type="button" class="btn primary" data-wf-archive="download"'+
  (app.archiveBusy?' disabled':'')+'>'+
  (app.archiveBusy?'正在整理資料…':'下載企業資料')+'</button>'+
  '<p class="muted" id="wmArchiveProgress" role="status" aria-live="polite">'+
  (app.archiveBusy?'正在整理企業資料，請勿切換企業。':'')+'</p>'+
  '<hr><p><strong>驗證已下載的資料檔案</strong></p>'+
  '<p class="muted">檢查下載的檔案是否屬於本企業，檔案不會上傳。'+
  '此檢查不能證明檔案未被修改，也不能還原系統。</p>'+
  '<div class="field"><label for="wmArchiveVerifyFile">選擇先前下載的企業資料檔</label>'+
  '<input type="file" id="wmArchiveVerifyFile" accept=".json,application/json"></div>'+
  '<button type="button" class="btn" data-wf-archive="verify">檢查資料檔</button>';
 $('appContent').innerHTML=panel('企業營運資料匯出',content);
};
function wfAssertArchiveAccess(tenant,generation,userId){
 if(app.mode!=='real'||!app.token||!['owner','hr'].includes(role())||
  app.tenantId!==tenant||app.user?.id!==userId||wfAuthGeneration!==generation)
  throw Error('企業或登入身分已變更，取消資料匯出');
}
function wfArchiveRowKey(table,row){
 const valid=value=>typeof value==='string'&&value.length>0&&value.trim()===value&&!value.includes(':');
 if(!row||typeof row!=='object'||Array.isArray(row))return null;
 if(table==='wm_qr_uses')return valid(row.challenge_id)&&valid(row.member_id)?row.challenge_id+':'+row.member_id:null;
 if(table==='wm_branch_qr_settings')return valid(row.branch_id)?row.branch_id:null;
 if(['wm_attendance_rules','wm_availability_policies','wm_schedule_rules'].includes(table))
  return valid(row.tenant_id)?row.tenant_id:null;
 return valid(row.id)?row.id:null;
}
async function wfArchivePages(table,tenant,generation,userId,progress){
 const records=[],seen=new Set();
 let expected=null;
 for(let offset=0;;offset+=WF_ARCHIVE_PAGE_SIZE){
  wfAssertArchiveAccess(tenant,generation,userId);
  const page=await call('/rest/v1/rpc/wm_archive_table_page','POST',{
   p_tenant:tenant,p_table:table,p_offset:offset,p_limit:WF_ARCHIVE_PAGE_SIZE
  },app.token);
  wfAssertArchiveAccess(tenant,generation,userId);
  const total=page?.total_count,values=page?.rows;
  if(page?.tenant_id!==tenant||page?.table!==table||page?.offset!==offset||
   !Number.isSafeInteger(total)||total<0||!Array.isArray(values)||
   values.length>WF_ARCHIVE_PAGE_SIZE)
   throw Error(table+' 回傳資料格式或企業不正確，取消匯出');
  if(expected===null)expected=total;
  if(total!==expected)throw Error(table+' 匯出期間筆數變動，已取消匯出');
  if(expected>WF_ARCHIVE_MAX_ROWS)throw Error(table+' 超過每次匯出安全上限');
  for(const row of values){
   const key=row&&wfArchiveRowKey(table,row);
   const owner=table==='wm_tenants'?row?.id:row?.tenant_id;
   if(owner!==tenant||!key||seen.has(key))
    throw Error(table+' 含跨企業資料或重複識別碼，取消匯出');
   seen.add(key);records.push(row);
  }
  if(progress)progress.textContent='已取得 '+table+'：'+records.length+' / '+expected+' 筆';
  if(values.length<WF_ARCHIVE_PAGE_SIZE)break;
 }
 if(records.length!==expected)throw Error(table+' 筆數不足，已取消不完整匯出');
 return records;
}
async function wfExportTenantArchive(progress=null){
 const tenant=app.tenantId,generation=wfAuthGeneration,userId=app.user?.id;
 wfAssertArchiveAccess(tenant,generation,userId);
 const started=new Date().toISOString(),tables={},counts={};
 for(const table of WF_ARCHIVE_TABLES){
  const rows=await wfArchivePages(table,tenant,generation,userId,progress);
  tables[table]=rows;counts[table]=rows.length;
 }
 wfAssertArchiveAccess(tenant,generation,userId);
 const file={format:'workforce-operational-export-v2',tenant_id:tenant,
  started_at_utc:started,finished_at_utc:new Date().toISOString(),
  limitations:'Authorization-scoped non-transactional export. No Auth accounts, private wages, storage objects, LINE bindings, invite or QR secrets, or automated recovery.',
  table_counts:counts,tables};
 const text=JSON.stringify(file);
 const blob=new Blob([text],{type:'application/json;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 try{
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download='workforce-export-'+tenant.slice(0,8)+'-'+today()+'.json';
  document.body.appendChild(anchor);anchor.click();anchor.remove();
 }finally{setTimeout(()=>URL.revokeObjectURL(url),5000);}
 return counts;
}
function wfValidateArchiveContent(content,tenant){
 let archive;
 try{archive=JSON.parse(content);}catch{throw Error('封存檔不是有效 JSON');}
 if(!archive||archive.format!=='workforce-operational-export-v2'||
  archive.tenant_id!==tenant||!archive.tables||!archive.table_counts)
  throw Error('封存格式或所屬企業不符合');
 const names=Object.keys(archive.tables);
 const counts=Object.keys(archive.table_counts);
 if(names.length!==WF_ARCHIVE_TABLES.length||
  counts.length!==WF_ARCHIVE_TABLES.length||
  names.some(x=>!WF_ARCHIVE_TABLES.includes(x))||
  counts.some(x=>!WF_ARCHIVE_TABLES.includes(x)))
  throw Error('封存資料類別不完整或含額外表格');
 let total=0;
 for(const table of WF_ARCHIVE_TABLES){
  const rows=archive.tables[table],expected=archive.table_counts[table];
  if(!Array.isArray(rows)||!Number.isSafeInteger(expected)||expected<0||
   expected>WF_ARCHIVE_MAX_ROWS||rows.length!==expected)
   throw Error(table+' 封存筆數不一致');
  const seen=new Set();
  for(const row of rows){
   const id=row&&wfArchiveRowKey(table,row);
   const parent=table==='wm_tenants'?row?.id:row?.tenant_id;
   if(!id||parent!==tenant||seen.has(id))
    throw Error(table+' 有重複識別碼或混入其他企業紀錄');
   seen.add(id);
  }
  total+=expected;
 }
 return {tables:names.length,records:total};
}
document.addEventListener('click',async event=>{
 if(!event.target.closest('#appContent, #pageActions'))return;
 const button=event.target.closest('[data-wf-archive]');
 if(!button||button.disabled||app.tab!=='backup'||app.archiveBusy)return;
 if(button.dataset.wfArchive==='verify'){
  const input=$('wmArchiveVerifyFile'),file=input?.files?.[0];
  const tenant=app.tenantId,user=app.user?.id,generation=wfAuthGeneration,acting=role();
  const current=()=>app.tab==='backup'&&button.isConnected&&$('wmArchiveVerifyFile')===input&&
   input?.files?.[0]===file&&app.mode==='real'&&!!app.token&&app.tenantId===tenant&&
   app.user?.id===user&&wfAuthGeneration===generation&&role()===acting&&['owner','hr'].includes(acting);
  if(!current())return;
  if(!file){banner('請先選擇封存 JSON 檔',true);return;}
  if(file.size>100*1024*1024){banner('檔案超過 100 MB，請使用桌面資料驗證工具',true);return;}
  button.disabled=true;
  try{
   const raw=await file.text();
   if(!current())return;
   const result=wfValidateArchiveContent(raw,tenant);
   banner('檔案結構檢查通過：'+result.tables+' 類、'+result.records+' 筆。請妥善保管。');
  }catch(error){if(current())banner(error.message||'封存檔案驗證失敗',true);}
  finally{button.disabled=false;}
  return;
 }
 if(button.dataset.wfArchive!=='download')return;
 if(!confirm('此檔包含企業員工個資、出勤及假勤紀錄。確認在受控裝置下載並妥善加密保存？'))return;
 app.archiveBusy=true;button.disabled=true;
 const progress=$('wmArchiveProgress');
 try{
  const counts=await wfExportTenantArchive(progress);
  banner('企業營運資料已下載：'+Object.values(counts).reduce((sum,n)=>sum+n,0)+' 筆');
 }catch(error){banner(error.message||'匯出失敗，沒有產生不完整的檔案',true);}
 finally{app.archiveBusy=false;if(app.tab==='backup')render();}
});


/* Separate product surfaces. Existing database authorizations remain unchanged. */
let wfMiniMenuContext='';
async function wfSyncMiniMenu(){
 if(!wfMiniMode||wfEmployeeMode||!wfMiniClientReady||wfMiniEnvironment!=='published'||!app.token||!app.data||!window.liff)return;
 const key=wfWorkspaceScope()+'|'+role();
 if(wfMiniMenuContext===key)return;
 const token=window.liff.getIDToken();if(!token)return;
 wfMiniMenuContext=key;
 try{
  const result=await lineEndpoint({action:'sync_menu',tenant_id:app.tenantId,channel_env:'published',id_token:token});
  if(wfMiniMenuContext!==key||key!==wfWorkspaceScope()+'|'+role())return;
  if(result.linked===false)banner('請在「LINE 帳號綁定」完成設定，聊天室將顯示適合你的功能。');
 }catch{/* A menu refresh must not interrupt normal attendance and applications. */}
}
function wfSurfaceTabs(){
 if(wfIsEmployeeTrial())return new Set(app.trialEmployeeCode===''?[]:
  ['overview','schedule','punch','requests','inbox','reports','anomalies','line',...(manager()?['approvals']:[])]);
 const manages=app.mode==='demo'||(app.token&&app.data&&manager());
 if(wfMiniMode){
  if(!wfMiniClientReady||!app.token||!app.data)return new Set();
  const daily=['overview','schedule','punch','requests','inbox','line','reports','anomalies'];
  if(manages)daily.push('approvals');
  return new Set(daily);
 }
 if(wfAdminMode){
  if(!manages)return new Set();
  const setup=['overview','employees','org','schedule','requests','reports','settings','anomalies','line','periods'];
  if(wfOrgCanEdit())setup.push('locations');
  if(app.mode==='real'&&['owner','hr'].includes(role()))setup.push('backup');
  return new Set(setup);
 }
 return new Set(Object.keys(TABS));
}
const wfAdminPanelTitles={
 schedule:new Set(['班型範本','門市最低人力需求','企業排班休息與工時規則','可排班時段提交截止時間','已發布班表人力覆蓋']),
 requests:new Set(['假別政策與生效版本']),
 anomalies:new Set(['企業異常判定設定']),
 line:new Set(['LINE 通知中心'])
};
const wfLineConfigurationPanels=new Set(['企業打卡規則','班型範本','門市最低人力需求','企業排班休息與工時規則','假別政策與生效版本','企業異常判定設定','LINE 通知中心']);
const wfAdminNames={overview:'企業管理總覽',schedule:'排班設定',requests:'假別設定',anomalies:'出勤異常規則',line:'LINE 通知管理'};
const wfLineNames={overview:'工作總覽',schedule:'班表',punch:'出勤打卡',requests:'差勤申請',approvals:'審核中心',inbox:'通知',line:'LINE 帳號綁定',reports:'工時紀錄',anomalies:'出勤異常'};
// The menu structure and labels are rendered in each entry's HTML.
// Only permissions, active state and group expansion change at runtime.
function wfGroupSidebar(){
 const nav=$('nav');if(!nav)return;
 const changed=nav.dataset.wfGroupedTab!==app.tab;
 for(const group of nav.querySelectorAll('.wf-menu-group')){
  const items=[...group.querySelectorAll('button[data-tab]')];group.hidden=!items.some(b=>!b.hidden);
  if(changed&&items.some(b=>b.dataset.tab===app.tab&&!b.hidden))group.open=true;
 }
 nav.dataset.wfGroupedTab=app.tab;
 for(const b of nav.querySelectorAll('button[data-tab]')){if(b.dataset.tab===app.tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
}
function wfSurfaceMenu(){
 const allowed=wfSurfaceTabs(),nav=$('nav');
 for(const btn of nav.querySelectorAll('button[data-tab]')){
  const tab=btn.dataset.tab;btn.hidden=!allowed.has(tab);
  btn.classList.toggle('active',tab===app.tab);
 }
 wfGroupSidebar();
 const names=wfMiniMode?wfLineNames:wfAdminNames;
 const title=wfIsEmployeeTrial()&&app.trialEmployeeCode===''?'選擇試用身分':names[app.tab];
 if(title){$('pageTitle').textContent=title;$('pageName').textContent=title;}
}
const wfSurfaceSetTab=setTab;
let wfTrialReviewView='pending',wfTrialReviewReceipt=null;
setTab=function(tab){
 if(tab!==app.tab&&app.tab==='approvals'){wfTrialReviewView='pending';wfTrialReviewReceipt=null;}
 if(tab!==app.tab){wfSharedScheduleResult=null;app.anomalyManagement=false;}
 if((wfMiniMode||wfAdminMode)&&!wfSurfaceTabs().has(tab))return;
 return wfSurfaceSetTab(tab);
};
let wfTrialRosterDisclosure=null;
function wfTrialRosterSection(main){
 const calendar=main.querySelector('#weekPicker')?.closest('.panel'),rows=main.querySelector('#wfScheduleDetails');
 if(!calendar||!rows)return null;
 const scope=wfWorkspaceScope(),section=document.createElement('details');
 section.className='wf-org-settings';section.dataset.wfTrialRoster='';
 section.innerHTML='<summary>試用排班發布</summary><p class="muted">草稿只給管理者看。發布後員工才會在自己的班表看到；取消會移除可見班次並保留原紀錄。本區不修改正式班表。</p>'+
  '<div class="flex"><button type="button" class="btn primary" data-action="newShift">＋ 新增班次草稿</button>'+
  wfBatchPublishButton()+(wfCanTrialCopyWeek()?'<button type="button" class="btn" data-wf-trial-copy-week>複製本週至下週（草稿）</button>':'')+'</div>';
 section.querySelector('[data-wf-trial-copy-week]')?.addEventListener('click',e=>{
  try{wfShowTrialCopyWeek(e.currentTarget);}catch(error){banner(error.message,true);}
 });
 section.open=wfTrialRosterDisclosure?.scope===scope&&wfTrialRosterDisclosure.open===true;
 section.querySelector('summary').addEventListener('click',()=>{wfTrialRosterDisclosure={scope,open:!section.open};});
 section.addEventListener('toggle',()=>{if(section.isConnected)wfTrialRosterDisclosure={scope,open:section.open};});
 section.append(calendar,rows);
 for(const button of rows.querySelectorAll('[data-action="publishShift"]')){
  const draft=(app.data.shifts||[]).find(s=>s.id===button.dataset.id&&s.status==='draft');
  if(!draft)continue;
  const {cautions}=wfTrialPublishPlan(app.data,[draft]);
  if(cautions.length)button.insertAdjacentHTML('afterend','<div class="notice warning" data-wf-trial-publish-warning="'+esc(draft.id)+'">'+wfTrialPublishMarkup(cautions)+'</div>');
 }
 // Reviewable button is available to unpublished drafts only. Never drag or edit a published trial shift.
 const drafts=new Set((app.data.shifts||[]).filter(s=>s.status==='draft'&&s.tenant_id===app.tenantId).map(s=>s.id));
 section.querySelectorAll('[data-extra="moveShift"]').forEach(b=>{if(!drafts.has(b.dataset.id))b.remove();});
 section.querySelectorAll('[draggable="true"]').forEach(card=>card.draggable=false);
 return section;
}
const wfSurfaceRender=render;
render=function(){
 if(!wfMiniMode&&!wfAdminMode){const result=wfSurfaceRender();wfGroupSidebar();return result;}
 const switchLink=$('wfTrialSwitch');if(switchLink)switchLink.hidden=app.mode!=='demo';
 if(wfIsEmployeeTrial()&&app.data){
  if(app.miniRequestedTab){if(wfSurfaceTabs().has(app.miniRequestedTab))app.tab=app.miniRequestedTab;app.miniRequestedTab=null;}
  if(!wfSurfaceTabs().has(app.tab))app.tab='overview';
  $('modePill').textContent='試用版';$('modePill').className='pill demo-pill';$('tenantPicker').hidden=true;$('authBtn').hidden=false;$('authBtn').textContent='員工登入';$('refreshBtn').hidden=false;
  wfEmployeeTrialRender();wfSurfaceMenu();return;
 }
 const tabs=wfSurfaceTabs();
 if(wfMiniMode&&tabs.size&&app.miniRequestedTab){const tab=app.miniRequestedTab;app.miniRequestedTab=null;if(tabs.has(tab))app.tab=tab;}
 if(tabs.size&&!tabs.has(app.tab))app.tab='overview';
 if(wfMiniMode&&!wfMiniClientReady){
  $('pageActions').innerHTML='';$('appContent').innerHTML='';$('authBtn').hidden=true;$('tenantPicker').hidden=true;$('refreshBtn').hidden=true;
  $('overlay').hidden=true;wfSurfaceMenu();$('pageTitle').textContent='工作怪獸';$('pageDescription').textContent='請在 LINE 內使用。';return;
 }
 $('authBtn').hidden=false;$('refreshBtn').hidden=false;
 wfSurfaceRender();
 wfSurfaceMenu();
 const main=$('appContent');
 if(wfMiniMode&&!app.data&&app.token&&!app.busy){$('pageActions').innerHTML='';main.innerHTML=panel('尚未加入企業','<p>請向企業管理者索取邀請連結。</p>');return;}
 if(!app.data)return;
 if(wfAdminMode&&!tabs.size){
  $('pageActions').innerHTML='';$('pageTitle').textContent='員工請使用工作入口';$('pageDescription').textContent='此後台僅供企業管理者使用。';
  main.innerHTML=panel('工作怪獸員工入口','<p>打卡、班表、請假及其他日常操作請使用獨立工作入口。</p><a class="btn primary" href="'+wfEmployeeEntry()+'">開啟員工工作入口</a>');return;
 }
 if(wfAdminMode&&app.tab==='overview'){
  $('pageActions').innerHTML='';$('pageDescription').textContent='管理企業制度、組織與報表。';
  main.innerHTML='<div class="cards">'+stat('在職員工',(app.data.members||[]).filter(m=>m.status==='active').length)+stat('門市',(app.data.branches||[]).length)+stat('部門',(app.data.departments||[]).length)+'</div>';return;
 }
 if(wfAdminMode&&wfAdminPanelTitles[app.tab]&&app.tab!=='anomalies'){
  const titles=wfAdminPanelTitles[app.tab];
  const canViewLeaveBalance=app.tab==='requests'&&(app.mode==='demo'||['owner','hr'].includes(role()));
  const keep=[...main.querySelectorAll('.panel')].filter(p=>{
   const title=p.querySelector('.section-title h2')?.textContent.trim();
   return titles.has(title)||(canViewLeaveBalance&&title==='假期額度')||
    (app.mode==='demo'&&app.tab==='schedule'&&
     (title==='可上班／不可上班時段'||title==='自動排班建議（主管確認後才存草稿）'));
  });
  const trialRoster=app.mode==='demo'&&app.tab==='schedule'?wfTrialRosterSection(main):null;
  main.replaceChildren(...(trialRoster?[trialRoster,...keep]:keep));$('pageActions').innerHTML='';
  if(!keep.length&&!trialRoster)main.innerHTML=panel('企業設定','<p>請登入具備設定權限的企業帳號後使用此功能。</p>');
  main.querySelectorAll('[data-action="copyWeek"]').forEach(b=>b.remove());
  $('pageDescription').textContent=({schedule:'設定班型、人力需求與排班規則。',requests:'設定假別、審核層級及員工假期額度。',anomalies:'設定出勤異常判定與提醒規則。',line:'查看企業 LINE 通知發送狀況。'})[app.tab];
 }
 if(wfMiniMode){
  void wfSyncMiniMenu();
  const own=(app.data.members||[]).find(m=>m.user_id===app.user?.id&&m.tenant_id===app.tenantId);
  if(app.tab==='overview'&&!manager()){
   const todayKey=today(),daily=wfTodayOverviewRows(todayKey),shifts=daily?wfMiniTodayShifts(daily,own,app.tenantId,todayKey):null;
   const pending=(app.data.requests||[]).filter(x=>x.member_id===own?.id&&x.status==='pending').length;
   const punches=(app.data.punches||[]).filter(x=>x.member_id===own?.id);
   $('pageActions').innerHTML=requestShortcutButtons();$('pageDescription').textContent='查看自己的班表、打卡及申請進度。';
   main.innerHTML='<div class="cards">'+stat('今日班次',shifts?.length??'—')+stat('待審申請',pending)+'</div>'+panel('今日班表',shifts?table(['門市','時間'],shifts.map(x=>tr([esc(branch(x.branch_id)?.name||'—'),wfMiniTodayShiftTime(x,todayKey)]))):wfTodayOverviewUnavailable())+panel('最近打卡',table(['時間','類型'],punches.slice(0,5).map(x=>tr([taiStamp(x.punched_at),esc(kind(x.kind))]))));return;
  }
  for(const p of main.querySelectorAll('.panel')){
   const title=p.querySelector('.section-title h2')?.textContent.trim();
   if(wfLineConfigurationPanels.has(title)){
    if(title==='班型範本'){
     const copy=p.querySelector('[data-action="copyWeek"]');if(copy&&manager())$('pageActions').appendChild(copy);
    }
    p.remove();
   }
  }
  main.querySelectorAll('[data-wf-availability="cutoff"]').forEach(b=>b.remove());
  if(app.tab==='schedule'&&app.miniRequestedSection==='swap'){
   app.miniRequestedSection=null;
   [...main.querySelectorAll('.panel')].find(p=>p.querySelector('.section-title h2')?.textContent.trim()==='換班／代班申請')?.scrollIntoView({block:'start'});
  }
  if(!manager())for(const p of main.querySelectorAll('.panel'))if(p.querySelector('.section-title h2')?.textContent.includes('自動排班建議'))p.remove();
 }
};

// Organization schedules use an isolated read-only API.
let wfEmployeeScheduleChoice=null,wfSharedScheduleResult=null;
function wfSelectEmployeeSchedule(view){
 wfEmployeeScheduleChoice={key:wfWorkspaceScope(),view};
 wfSharedScheduleResult=null;
}
function wfEmployeeScheduleView(){
 const key=wfWorkspaceScope(),choice=wfEmployeeScheduleChoice;
 if(choice?.key!==key)return 'mine';
 if(choice.view==='manage'&&(wfIsEmployeeTrial()||!manager())){
  wfEmployeeScheduleChoice=null;
  wfSharedScheduleResult=null;
  return 'mine';
 }
 return choice.view;
}
function wfEmployeeScheduleTabs(){
 const selected=wfEmployeeScheduleView(),views=[['mine','我的班表'],['org','組織班表']];
 if(!wfIsEmployeeTrial()&&manager())views.push(['manage','管理班表']);
 return '<div class="flex" style="margin-bottom:16px" role="group" aria-label="班表類型">'+views.map(([v,label])=>'<button type="button" class="btn '+(selected===v?'primary':'')+'" aria-pressed="'+(selected===v)+'" data-wf-employee-schedule="'+v+'">'+label+'</button>').join('')+'</div>';
}
// The existing schedule RPC accepts 2000-01-01..2150-12-31. Its argument
// is a Monday, so dates before the first supported Monday cannot be browsed.
const WF_SHARED_WEEK_MIN='2000-01-03',WF_SHARED_WEEK_MAX='2150-12-31';
function wfSharedWeekFromDate(date){
 if(!wfValidWeeklyDate(date)||date<WF_SHARED_WEEK_MIN||date>WF_SHARED_WEEK_MAX)return null;
 return dayAdd(date,-((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));
}
function wfFocusEmployeeScheduleTab(view){
 const group=$('appContent')?.querySelector('[role="group"][aria-label="班表類型"]');
 const button=group?.querySelector('[data-wf-employee-schedule="'+view+'"][aria-pressed="true"]');
 button?.focus({preventScroll:true});
}
function wfEmployeeScheduleWeek(){return wfSharedWeekFromDate(app.date)||wfSharedWeekFromDate(today())||WF_SHARED_WEEK_MIN;}
// Resolve the current simulated visibility once for both HR preview and the employee roster.
function wfTrialScheduleVisibility(data,actor,view='org'){
 if(view==='org'&&data.scheduleVisibility?.enabled)
  return {scope:0,label:'職位與組織可見權限',ids:wfVisibilityMemberIds(data,actor,data.scheduleVisibility.rules)};
 const units=data.departments||[],rules=data.attendanceRules||{},configured=rules.org_schedule_level;
 const target=view==='mine'||!Number.isInteger(configured)?null:configured;
 const legacy=rules.org_schedule_scope;
 const scope=view==='mine'?-2:target??(Number.isInteger(legacy)&&legacy>=-2&&legacy<=10?legacy:0);
 const allowed=new Set(),roots=[];
 if(scope>=0)for(const id of [actor?.department_id,...(actor?.org_secondary_unit_ids||[])]){
  const chain=wfOrgChain(id,units),root=target!==null&&target>0?chain[target-1]:chain[Math.max(0,chain.length-1-scope)];
  if(root&&!allowed.has(root.id)){allowed.add(root.id);roots.push(root);}
 }
 for(let changed=true;changed;){changed=false;for(const d of units)if(allowed.has(d.parent_department_id)&&!allowed.has(d.id)){allowed.add(d.id);changed=true;}}
 const baseline=view==='org'?wfVisibilityMemberIds(data,actor,[]):new Set();
 const ids=new Set(actor?(data.members||[]).filter(m=>m.status==='active'&&
  (m.id===actor.id||scope===-1||baseline.has(m.id)||[m.department_id,...(m.org_secondary_unit_ids||[])].some(id=>allowed.has(id)))).map(m=>m.id):[]);
 const label=scope===-1||view==='org'&&actor?.role==='owner'?'全企業':
  (roots.map(x=>x.name).sort().join(' / ')||'僅本人')+(view==='org'&&actor?.role==='manager'?' ＋ 管理範圍':'');
 return {scope,label,ids};
}
function wfTrialSharedSchedule(week,view){
 const data=app.data,{scope,label,ids}=wfTrialScheduleVisibility(data,wfTrialEmployee(),view);
 const units=data.departments||[],members=new Map((data.members||[]).filter(m=>ids.has(m.id)).map(m=>[m.id,m]));
 const rows=wfPublishedWeekShifts(data.shifts,data.tenant.id,week).filter(x=>members.has(x.member_id)).map(x=>{
  const m=members.get(x.member_id);
  return {member_id:m.id,name:m.display_name,department:units.find(d=>d.id===m.department_id)?.name,branch:branch(x.branch_id)?.name,starts_at:x.starts_at,ends_at:x.ends_at};
 });
 return {scope,label,rows};
}
function wfSharedScheduleKey(){return [wfWorkspaceScope(),wfEmployeeScheduleView(),wfEmployeeScheduleWeek()].join('|');}
function wfSharedScheduleActive(key,snapshot){return app.tab==='schedule'&&wfSharedScheduleKey()===key&&app.data===snapshot;}
function wfSharedScheduleTable(result,week){
 const days=Array.from({length:7},(_,i)=>dayAdd(week,i)),staff=new Map();
 for(const s of result.rows||[]){if(!staff.has(s.member_id))staff.set(s.member_id,{name:s.name,department:s.department,shifts:[]});staff.get(s.member_id).shifts.push(s);}
 const rows=[...staff.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'zh-TW')).map(m=>'<tr><th scope="row">'+esc(m.name)+(m.department?'<br><small class="muted">'+esc(m.department)+'</small>':'')+'</th>'+days.map(day=>{
  const from=Date.parse(day+'T00:00:00+08:00'),to=Date.parse(dayAdd(day,1)+'T00:00:00+08:00');
  const items=m.shifts.filter(s=>Date.parse(s.starts_at)<to&&Date.parse(s.ends_at)>from).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  return items.length?items.map(s=>'<div>'+esc((taiDay(s.starts_at)===day?taiTime(s.starts_at):taiDay(s.starts_at).slice(5)+' '+taiTime(s.starts_at))+'–'+(taiDay(s.ends_at)===day?taiTime(s.ends_at):taiDay(s.ends_at).slice(5)+' '+taiTime(s.ends_at)))+'<br><small class="muted">'+esc(s.branch||'')+'</small></div>').join(''):'—';
 }).map(cell=>'<td>'+cell+'</td>').join('')+'</tr>');
 const columns=['員工',...days.map((d,i)=>d.slice(5)+'（'+['一','二','三','四','五','六','日'][i]+'）')];
 return '<p class="muted wf-shared-week-scroll-note" id="wfSharedWeekScrollNote">左右滑動查看其他日期，員工姓名會固定在左側。</p>'+
  '<div class="table-wrap wf-shared-week-table" tabindex="0" role="region" aria-label="每週班表" aria-describedby="wfSharedWeekScrollNote">'+
  '<table class="data-table"><thead><tr>'+columns.map(label=>'<th scope="col">'+esc(label)+'</th>').join('')+
  '</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
}
function wfSharedScheduleReceipt(data,week,view,ownMemberId){
 if(view==='mine'){
  if(data?.scope!==-2||typeof ownMemberId!=='string'||!ownMemberId)return false;
 }else if(view!=='org'||!Number.isInteger(data?.scope)||data.scope < -1)return false;
 if(typeof data?.label!=='string'||!data.label.trim()||!Array.isArray(data.rows))return false;
 const from=Date.parse(week+'T00:00:00+08:00'),to=Date.parse(dayAdd(week,7)+'T00:00:00+08:00');
 const instant=value=>{
  const match=/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  return match&&dayAdd(match[1],0)===match[1]?Date.parse(value):NaN;
 };
 return data.rows.every(s=>{
  if(typeof s?.member_id!=='string'||!s.member_id.trim()||typeof s.name!=='string'||
     typeof s.starts_at!=='string'||typeof s.ends_at!=='string'||(view==='mine'&&s.member_id!==ownMemberId))return false;
  const start=instant(s.starts_at),end=instant(s.ends_at);
  return start<end&&start<to&&end>from;
 });
}
function wfRenderSharedSchedule(){
 const view=wfEmployeeScheduleView(),week=wfEmployeeScheduleWeek(),key=wfSharedScheduleKey(),snapshot=app.data,trial=wfIsEmployeeTrial();
 const state=wfSharedScheduleResult?.key===key&&wfSharedScheduleResult.snapshot===snapshot?wfSharedScheduleResult:null;
 const result=trial?wfTrialSharedSchedule(week,view):state?.result;
 const active=document.activeElement, content=$('appContent');
 const scheduleTabFocused=content?.contains(active)&&active.matches('button[data-wf-employee-schedule][aria-pressed="true"]');
 const weekStep=content?.contains(active)&&active.matches('button[data-wf-shared-week]')?active.dataset.wfSharedWeek:null;
 const weekDate=content?.contains(active)&&active.id==='wfSharedWeek';
 const retryFocus=content?.contains(active)&&active.matches('[data-wf-shared-retry]');
 heading();$('pageDescription').textContent=view==='org'?'查看企業授權範圍內同事的已發布班次。':'查看自己的已發布班次。';
 $('appContent').innerHTML=wfEmployeeScheduleTabs()+panel(view==='org'?'組織班表':'我的班表',
  '<div class="toolbar"><div class="field"><label for="wfSharedWeek">查看週次</label><input type="date" id="wfSharedWeek" min="'+WF_SHARED_WEEK_MIN+'" max="'+WF_SHARED_WEEK_MAX+'" value="'+esc(week)+'"></div><button type="button" class="btn" data-wf-shared-week="-1" '+(!wfSharedWeekFromDate(dayAdd(week,-7))?'disabled':'')+'>上一週</button><button type="button" class="btn" data-wf-shared-week="0">本週</button><button type="button" class="btn" data-wf-shared-week="1" '+(!wfSharedWeekFromDate(dayAdd(week,7))?'disabled':'')+'>下一週</button></div>'+
  (result?'<p class="muted">可見範圍：'+esc(result.label)+' · '+esc(week+' ～ '+dayAdd(week,6))+'</p>'+(result.rows.length?wfSharedScheduleTable(result,week):'<p role="status">這週沒有可查看的已發布班次。</p>'):state?.error?'<p class="notice warning">無法取得班表，請重新查詢。</p><button type="button" class="btn" data-wf-shared-retry>重新查詢</button>':'<p role="status">正在讀取班表…</p>'));
 if(weekStep!==null){
  const next=content.querySelector('[data-wf-shared-week="'+weekStep+'"]');
  (next&&!next.disabled?next:$('wfSharedWeek'))?.focus({preventScroll:true});
 }else if(weekDate||retryFocus)$('wfSharedWeek')?.focus({preventScroll:true});
 else if(scheduleTabFocused)wfFocusEmployeeScheduleTab(view);
 if(!trial&&!state&&app.token){
  const request={key,snapshot};wfSharedScheduleResult=request;
  const ownMemberId=view==='mine'?wfMyMember()?.id:null;
  void (async()=>{try{const data=await call('/rest/v1/rpc/wm_employee_schedule','POST',{p_tenant:app.tenantId,p_week:week,p_view:view},app.token);if(wfSharedScheduleResult!==request||!wfSharedScheduleActive(key,snapshot))return;if(!wfSharedScheduleReceipt(data,week,view,ownMemberId))throw Error('無法核對班表資料');request.result=data;}catch(e){if(wfSharedScheduleResult!==request||!wfSharedScheduleActive(key,snapshot))return;request.error=true;}if(wfSharedScheduleResult===request&&wfSharedScheduleActive(key,snapshot))render();})();
 }
}
const wfBeforeEmployeeSchedule=schedule;
schedule=function(){
 if(wfMiniMode&&app.mode==='real'){
  const view=wfEmployeeScheduleView();
  if(view==='org'||(view==='mine'&&manager())){wfRenderSharedSchedule();return;}
  wfBeforeEmployeeSchedule();$('appContent').insertAdjacentHTML('afterbegin',wfEmployeeScheduleTabs());return;
 }
 return wfBeforeEmployeeSchedule();
};
document.addEventListener('input',e=>{
 if(e.target.matches('#wfOrgLevelEditor [data-wf-org-level-name]')&&app.tab==='org'){
  const select=$('wfOrgScheduleScope');if(select)select.innerHTML=wfOrgScopeOptions(wfOrgDraftLevels(),Number(select.value));
 }
});
document.addEventListener('change',e=>{
 if(e.target.id==='wfOrgChildUnit'){
  const units=app.data?.departments||[],unit=units.find(d=>d.id===e.target.value),parent=$('wfOrgParentUnit'),save=document.querySelector('[data-wf-org-parent-save]');
  if(!parent||!save)return;
  parent.innerHTML='<option value="">無（最上層）</option>'+wfOrgUnitOptions(units.filter(d=>d.id!==unit?.id));
  parent.disabled=save.disabled=!unit;parent.value=unit?.parent_department_id||'';
 }
 if(e.target.id==='wfSharedWeek'&&wfMiniMode&&app.tab==='schedule'){
  const selected=wfSharedWeekFromDate(e.target.value),current=wfEmployeeScheduleWeek();
  if(!selected){
   e.target.value=current;
   banner('請選擇可查詢的班表日期',true);
   return;
  }
  if(selected===current){e.target.value=current;return;}
  app.date=selected;wfSharedScheduleResult=null;render();
 }
});
document.addEventListener('click',async e=>{
 const toggle=e.target.closest('[data-wf-employee-schedule]');
 if(toggle&&wfMiniMode&&app.tab==='schedule'){
  const view=toggle.dataset.wfEmployeeSchedule;if(!['mine','org','manage'].includes(view)||view==='manage'&&(wfIsEmployeeTrial()||!manager()))return;
  wfSelectEmployeeSchedule(view);render();wfFocusEmployeeScheduleTab(view);return;
 }
 const step=e.target.closest('[data-wf-shared-week]');
 if(step&&wfMiniMode&&app.tab==='schedule'){
  const n=Number(step.dataset.wfSharedWeek),current=wfEmployeeScheduleWeek();
  const selected=[-1,0,1].includes(n)&&wfSharedWeekFromDate(n?dayAdd(current,n*7):today());
  if(!selected||selected===current)return;
  app.date=selected;wfSharedScheduleResult=null;render();return;
 }
 if(e.target.closest('[data-wf-shared-retry]')&&wfMiniMode&&app.tab==='schedule'){wfSharedScheduleResult=null;render();return;}
 const levelAdd=e.target.closest('[data-wf-org-level-add]'),levelRemove=e.target.closest('[data-wf-org-level-remove]'),levelMove=e.target.closest('[data-wf-org-level-move]');
 if((levelAdd||levelRemove||levelMove)&&app.tab==='org'&&wfOrgCanEdit()&&!wfIsEmployeeTrial()){
  const names=wfOrgDraftLevels(),target=Number($('wfOrgScheduleScope')?.value);let next=target;
  if(levelAdd)names.push('');
  else if(levelRemove){
   if(names.length<=wfOrgMaxDepth(app.data?.departments||[])){banner('仍有組織單位使用這些層級，請先調整其上級單位',true);return;}
   const i=Number(levelRemove.dataset.wfOrgLevelRemove);names.splice(i,1);if(target>0&&target>=i+1)next=0;
  }else{
   const i=Number(levelMove.dataset.wfOrgLevelMove),j=i+Number(levelMove.dataset.step);
   if(j<0||j>=names.length)return;
   [names[i],names[j]]=[names[j],names[i]];if(target>0&&(target===i+1||target===j+1))next=0;
  }
  wfOrgRefreshLevelDraft(names,next);if(levelAdd)$('wfOrgLevel'+(names.length-1))?.focus();return;
 }
 const saveScope=e.target.closest('[data-wf-org-scope-save]'),saveParent=e.target.closest('[data-wf-org-parent-save]');
 if((!saveScope&&!saveParent)||app.tab!=='org'||!wfOrgCanEdit()||wfIsEmployeeTrial())return;
 const btn=saveScope||saveParent;if(btn.disabled||app.busy)return;btn.disabled=true;
 try{
  if(saveScope){const target=Number($('wfOrgScheduleScope')?.value),levels=wfValidateOrgLevels(wfOrgDraftLevels(),target,app.data?.departments||[]);await action('org_levels',{levels,target});}
  else{const department=$('wfOrgChildUnit')?.value,parent=$('wfOrgParentUnit')?.value;if(!department)throw Error('請選擇組織單位');await action('org_department_parent',{department,parent:parent||null});}
 }catch(err){banner(err.message,true);}finally{if(btn.isConnected)btn.disabled=false;}
});

document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&wfMiniMode&&app.mode==='real'&&app.tab==='schedule'&&wfEmployeeScheduleView()==='org'&&app.token&&!app.busy){wfSharedScheduleResult=null;render();}});

// Employee trial follows daily workflows without impersonating a real account.
function wfTrialActor(data,code=app.trialEmployeeCode??'W002'){
 return code?(data?.members||[]).find(m=>m.employee_code===code&&m.status==='active'&&m.role!=='owner'):null;
}
function wfTrialEmployee(){return wfTrialActor(app.data);}
function wfTrialRoutedRequestKind(kindValue){return ['leave','overtime','correction'].includes(kindValue);}
function wfTrialRequestReviewer(data,applicant,kindValue,reviewerId=applicant?.reports_to){
 const tenant=data.tenant?.id;
 if(!tenant||applicant?.tenant_id!==tenant||applicant.status!=='active'||!reviewerId||
    !wfTrialRoutedRequestKind(kindValue))return null;
 const actor=(data.members||[]).find(m=>m.id===reviewerId&&m.tenant_id===tenant&&m.status==='active');
 return actor&&wfTrialCanReview(data,{member_id:applicant.id,reviewer_member_id:reviewerId,kind:kindValue},actor)?actor:null;
}
function wfTrialCanReview(data,request,actor=wfTrialActor(data)){
 if(!actor||actor.role!=='manager'||actor.org_review_enabled===false||!request||request.member_id===actor.id)return false;
 const applicant=(data.members||[]).find(m=>m.id===request.member_id&&m.status==='active');
 return !!applicant&&(request.reviewer_member_id||applicant.reports_to)===actor.id&&wfTrialReviewScope(data,applicant,request.kind,actor);
}
function wfTrialReviewScope(data,member,kind,actor){
 return !!actor&&actor.role==='manager'&&actor.org_review_enabled!==false&&!!member&&member.status==='active'&&member.id!==actor.id&&(!Array.isArray(actor.org_review_kinds)||actor.org_review_kinds.includes(kind))&&(Array.isArray(actor.org_managed_unit_ids)?[member.department_id,...(member.org_secondary_unit_ids||[])].some(id=>wfOrgChain(id,data.departments||[]).some(u=>actor.org_managed_unit_ids.includes(u.id))):member.reports_to===actor.id);
}
// Both trial leave decisions use the same tenant/member and half-open published-shift intersection.
function wfTrialLeaveStamp(value){
 return typeof value==='string'&&value.includes('T')&&wfValidWeeklyDate(value.slice(0,10))?Date.parse(value):NaN;
}
function wfTrialPublishedLeaveOverlap(data,member,from,to){
 const tenant=data?.tenant?.id;
 if(!tenant||!member||!Number.isFinite(from)||!Number.isFinite(to)||from>=to)return null;
 const siteById=new Map((data.branches||[]).filter(site=>site.tenant_id===tenant).map(site=>[site.id,site.name]));
 const shifts=[],ids=new Set();
 for(const shift of data.shifts||[]){
  if(shift.tenant_id!==tenant||shift.member_id!==member||shift.status!=='published')continue;
  const a=wfTrialLeaveStamp(shift.starts_at),b=wfTrialLeaveStamp(shift.ends_at);
  if(typeof shift.id!=='string'||!shift.id||ids.has(shift.id)||!Number.isFinite(a)||!Number.isFinite(b)||!(a<b))return null;
  ids.add(shift.id);
  const left=Math.max(from,a),right=Math.min(to,b);
  if(left>=right)continue; // Adjoining shifts are not conflicts.
  shifts.push({id:shift.id,branch:shift.branch_id,site:siteById.get(shift.branch_id)||'門市未確認',
   from:a,to:b,left,right,version:shift.updated_at||null});
 }
 return shifts.sort((a,b)=>a.from-b.from||a.to-b.to||String(a.id).localeCompare(String(b.id)));
}
// Preview and commit read the same scoped roster impact. The preview never changes a shift.
function wfTrialLeaveApprovalSnapshot(data,request,actor){
 const tenant=data?.tenant?.id;
 if(!tenant||actor?.tenant_id!==tenant||request?.tenant_id!==tenant||request.kind!=='leave'||request.status!=='pending'||
    !request.id||!wfTrialCanReview(data,request,actor))return null;
 const from=wfTrialLeaveStamp(request.starts_at),to=wfTrialLeaveStamp(request.ends_at);
 const shifts=wfTrialPublishedLeaveOverlap(data,request.member_id,from,to);
 if(!shifts)return null;
 return {request:request.id,member:request.member_id,reviewer:actor.id,tenant,from,to,leaveKind:request.leave_kind||'',
  reason:request.reason||'',shifts};
}
function wfTrialRequireLeaveApprovalReview(data,request,actor,review){
 const current=wfTrialLeaveApprovalSnapshot(data,request,actor);
 if(!current||!review?.snapshot||JSON.stringify(current)!==JSON.stringify(review.snapshot))
  throw Object.assign(Error('班表或假單已變更，尚未核准；請重新開啟核對。'),{code:'trial_leave_review_stale'});
 if(current.shifts.length&&review.acknowledged!==true)throw Error('請先確認受影響的班次。');
}
function wfOpenTrialLeaveApprovalReview(id){
 const live=wfTrialRead(),actor=wfTrialActor(live),request=(live.requests||[]).find(r=>r.id===id);
 const snapshot=wfTrialLeaveApprovalSnapshot(live,request,actor),scope=wfWorkspaceScope();
 if(!snapshot)throw Error('無法確認這筆待審假單，請重新整理。');
 const title='核准請假前核對班次',period=(a,b)=>taiStamp(new Date(a).toISOString())+' ～ '+taiStamp(new Date(b).toISOString());
 const periodCell=(a,b)=>'<span class="wf-trial-leave-period">'+[['起',a],['迄',b]].map(([label,ms])=>{
  const iso=new Date(ms).toISOString();
  return '<span>'+label+' <time datetime="'+esc(iso)+'">'+esc(taiStamp(iso))+'</time></span>';
 }).join('')+'</span>';
 const conflicts=snapshot.shifts.length>0,opener=document.activeElement;
 openModal(title,'<form id="wfTrialLeaveApprovalForm"><p><strong>'+personLabel(snapshot.member)+'</strong> · '+
  esc(wfRequestTypeLabel(request))+'<br>'+esc(period(snapshot.from,snapshot.to))+'</p>'+
  (conflicts?'<div class="notice warning" role="status">以下班次與請假時段重疊。核准後，已核准請假的重疊時段會從人力覆蓋扣除；原班次不會被取消或改派。</div>'+
   wfResponsiveRecordTable('受影響的已發布班次',[['site','門市'],['shift','原班次（台灣）'],['overlap','重疊時段（台灣）']],
    snapshot.shifts.map(s=>[esc(s.site),periodCell(s.from,s.to),periodCell(s.left,s.right)]))+
   '<p><label><input name="acknowledged" type="checkbox" required> 我已確認受影響班次</label></p>':
   '<p class="notice" role="status">目前沒有重疊的已發布班次。</p>')+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">取消</button>'+
  '<button class="btn primary" type="submit" '+(conflicts?'disabled':'')+'>確認核准請假</button></div></form>');
 const form=$('wfTrialLeaveApprovalForm'),button=form.querySelector('button[type="submit"]'),check=form.elements.namedItem('acknowledged');
 if(opener?.isConnected)wfModalOpener.set($('overlay').firstElementChild,opener);
 if(!check)form.querySelector('[data-action="closeModal"]').focus();
 let saving=false;
 check?.addEventListener('change',()=>{button.disabled=saving||!check.checked;});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(saving||button.disabled||!form.isConnected||scope!==wfWorkspaceScope()||app.tab!=='approvals')return;
  saving=true;button.disabled=true;
  try{await wfReviewRequest(id,true,'',form,{snapshot,acknowledged:!!check?.checked});}
  catch(error){
   if(scope!==wfWorkspaceScope()||!form.isConnected)return;
   if(error?.code==='trial_leave_review_stale')closeModal();
   banner(error.message||'尚未核准，請重新查詢。',true);
  }finally{
   saving=false;
   if(form.isConnected)button.disabled=!!check&&!check.checked;
  }
 });
}
// HR-LVE-05: show recorded attendance separately from the decision, without deriving payable time.
function wfTrialOvertimeEvidenceAccess(data,id,actorId,view){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 if(!tenant||!id||!['own','review'].includes(view))return null;
 const members=(data.members||[]).filter(m=>m.tenant_id===tenant&&m.status==='active');
 const actor=members.find(m=>m.id===actorId&&m.role!=='owner');
 const request=(data.requests||[]).find(r=>r.id===id&&r.tenant_id===tenant&&r.kind==='overtime');
 const applicant=request&&members.find(m=>m.id===request.member_id);
 if(!actor||!applicant||!['pending','approved','rejected','withdrawn'].includes(request.status))return null;
 if(view==='own'?actor.id!==applicant.id:!wfTrialCanReview(data,request,actor))return null;
 return {tenant,request,applicant};
}
function wfTrialOvertimeEvidence(data,access,at=Date.now()){
 const {request,applicant,tenant}=access;
 const stamp=value=>typeof value==='string'&&value.includes('T')&&wfValidWeeklyDate(value.slice(0,10))?Date.parse(value):NaN;
 const from=stamp(request.starts_at),to=stamp(request.ends_at);
 const minutes=(to-from)/60000;
 if(!Number.isInteger(minutes)||minutes<=0||minutes>1440)return {kind:'invalid'};
 if(to>at)return {kind:'not-ended',minutes};
 const since=from-36*3600000;
 try{
  const events=(data.punches||[]).filter(e=>{
   if(e.tenant_id!==tenant||e.member_id!==applicant.id)return false;
   const time=Date.parse(e.punched_at);
   if(!Number.isFinite(time))throw Error('invalid punch date');
   // Keep earlier history so a closed session crossing our look-back limit
   // cannot be misread as a lone OUT. Later events cannot change this interval.
   return time<=Math.min(at,to+36*3600000);
  });
  const {list,problems,malformedStarts}=wfInspectAttendanceEvents(events);
  if(problems.some(p=>p.time>=since&&p.time<to))return {kind:'incomplete',minutes};
  const day=ms=>taiDay(new Date(ms).toISOString());
  const spans=attendanceRows(list,day(since),day(to),id=>id===applicant.id?applicant:null,malformedStarts,false,true)
   .flatMap(row=>row.workSpans.map(([a,b])=>[Math.max(a,from),Math.min(b,to)]))
   .filter(([a,b])=>a<b).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  return {kind:'compared',minutes,spans,overlap:spans.reduce((n,[a,b])=>n+(b-a),0)/60000};
 }catch{return {kind:'incomplete',minutes};}
}
function wfTrialOvertimeEvidenceButton(row){
 return row.kind==='overtime'?'<button type="button" class="btn small" data-wf-overtime-evidence="'+
  esc(row.id)+'">對照原始打卡</button>':'';
}
function wfOpenTrialOvertimeEvidence(id){
 const view={requests:'own',approvals:'review'}[app.tab];
 if(!view||!wfIsEmployeeTrial()||app.busy)return;
 const data=wfTrialRead(),actor=wfTrialActor(data);
 const access=wfTrialOvertimeEvidenceAccess(data,id,actor?.id,view);
 if(!access||access.tenant!==app.tenantId)throw Error('無法確認目前身分有權查閱這筆加班。');
 const proof=wfTrialOvertimeEvidence(data,access),request=access.request;
 const label=ms=>taiStamp(new Date(ms).toISOString());
 const minutes=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(n)+' 分鐘';
 const distinct=proof.kind==='compared'&&proof.spans.length>0;
 const explanation=proof.kind==='invalid'?'申請時間無法確認，未產生打卡對照。':
  proof.kind==='not-ended'?'申請時段尚未結束，現在不判定是否有出勤。':
  proof.kind==='incomplete'?'鄰近有漏卡或無法確認的打卡，不能判定這段時數。':
  '查無與申請區間重疊的完整原始打卡，不代表沒有工作。';
 openModal('加班申請與原始打卡對照','<div id="wfTrialOvertimeEvidence"><p><strong>'+
  esc(access.applicant.display_name)+'</strong> · '+esc(wfRequestTypeLabel(request))+' '+status(request.status)+'</p>'+
  '<p><strong>申請區間'+(Number.isFinite(proof.minutes)?' '+esc(minutes(proof.minutes)):'')+'</strong></p>'+wfRequestPeriodCell(request)+
  (distinct?'<p class="notice"><strong>原始打卡重疊 '+esc(minutes(proof.overlap))+'</strong></p>'+
   wfResponsiveRecordTable('申請區間內的完整打卡片段',[['start','起（台灣）'],['end','迄（台灣）']],
    proof.spans.map(([a,b])=>[esc(label(a)),esc(label(b))])):
   '<p class="notice">'+esc(explanation)+'</p>')+
  '<p class="muted">僅比對已配對的原始打卡與申請時段，已扣除有完整打卡的休息。核准申請不等於認列加班、補休或薪資，也不會更動原始打卡。</p>'+
  '<div class="modal-actions"><button type="button" class="btn" data-action="closeModal">關閉</button></div></div>');
}
const wfTrialApplicantFields=[['type','類型'],['period','申請期間'],['reason','申請原因'],['reviewer','審核主管'],['status','狀態'],['actions','操作']];
const wfTrialReviewFields=[['applicant','申請人'],['type','類型'],['period','期間'],['reason','原因'],['status','狀態'],['actions','操作']];
function wfTrialApplicantReason(row){
 if(row.status==='expired'&&['swap','cover'].includes(row.kind))
  return esc(row.reason||'—')+'<div class="wf-trial-request-feedback"><strong>失效原因</strong><div>'+esc(row.decision_note||'原班次無法再使用。')+'</div></div>';
 const note=typeof row.decision_note==='string'?row.decision_note.trim():'';
 const hasFeedback=row.status==='rejected'||(row.status==='approved'&&note);
 return esc(row.reason||'—')+(hasFeedback?
  '<div class="wf-trial-request-feedback"><strong>'+(row.status==='rejected'?'駁回原因':'審核說明')+
  '</strong><div>'+esc(note||'未留下說明')+'</div></div>':'');
}
function wfResponsiveRecordTable(label,fields,rows,coverRows=null){
 const header=fields.map(([,name])=>'<th role="columnheader" scope="col">'+esc(name)+'</th>').join('');
 const body=rows.map((values,n)=>{
  const anchor=coverRows?.rows[n];
  const coverAnchor=anchor?.kind==='cover'&&['own','review'].includes(coverRows.view);
  const reviewAnchor=anchor&&coverRows.view==='review'&&wfTrialRoutedRequestKind(anchor.kind);
  const attrs=(coverAnchor||reviewAnchor?' tabindex="-1"':'')+
   (coverAnchor?' data-wf-cover-'+coverRows.view+'="'+esc(anchor.id)+'"':'')+
   (reviewAnchor?' data-wf-review-id="'+esc(anchor.id)+'"':'');
  return '<tr role="row" class="wf-trial-request-row"'+attrs+'>'+fields.map(([key,name],i)=>
  '<td role="cell" data-field="'+key+'"><span class="wf-trial-field-label" aria-hidden="true">'+esc(name)+'</span>'+
  '<div class="wf-trial-field-value">'+values[i]+'</div></td>').join('')+'</tr>';
 }).join('');
 return '<div class="table-wrap wf-trial-request-wrap"><table class="data-table wf-trial-request-table" role="table" aria-label="'+esc(label)+'">'+
  '<thead role="rowgroup"><tr role="row">'+header+'</tr></thead><tbody role="rowgroup">'+
  (body||'<tr role="row"><td role="cell" colspan="'+fields.length+'" class="empty">目前沒有資料</td></tr>')+'</tbody></table></div>';
}
function wfTrialReviewLists(data,actor){
 const queue={pending:[],processed:[]};
 for(const row of data?.requests||[]){
  if(row.tenant_id!==data.tenant?.id||!wfTrialCanReview(data,row.kind==='cover'?{...row,kind:'swap'}:row,actor))continue;
  const request=wfTrialHandoffView(data,row);
  if(request.status==='pending')queue.pending.push(request);
  else if(['approved','rejected','withdrawn'].includes(request.status)||
   request.status==='expired'&&wfTrialHandoffReferences(request).length)queue.processed.push(request);
 }
 return queue;
}
const wfTrialReviewViewNames={pending:'待我審核',processed:'處理紀錄'};
// A trial receipt is shown only after matching the write to the authoritative local readback.
function wfTrialReviewReceiptRow(data,actor,proof){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 if(!tenant||actor?.tenant_id!==tenant||actor.role!=='manager'||actor.status!=='active'||proof?.tenant_id!==tenant||
    proof.decided_by!==actor.id||!proof.id||!['approved','rejected'].includes(proof.status)||
    !Number.isFinite(Date.parse(proof.decided_at)))return null;
 const rows=(data.requests||[]).filter(r=>r.id===proof.id&&r.tenant_id===tenant);
 const [row]=rows;
 if(rows.length!==1||!wfTrialRoutedRequestKind(row.kind)||!wfTrialCanReview(data,row,actor)||
   !['member_id','status','decided_by','decided_at','starts_at','ends_at'].every(k=>row[k]===proof[k]))return null;
 return row;
}
function wfTrialReviewReceiptMarkup(row){
 if(!row)return '';
 return '<div class="notice" id="wfTrialReviewReceipt"><p role="status"><strong>本次簽核已完成</strong> '+status(row.status)+
  ' · '+personLabel(row.member_id)+' · '+esc(wfRequestTypeLabel(row))+'</p>'+wfRequestPeriodCell(row)+
  '<div class="flex"><button type="button" class="btn small" data-wf-trial-review-receipt="'+esc(row.id)+'">查看這筆處理紀錄</button></div></div>';
}
function wfOpenTrialReviewReceipt(button){
 if(!wfIsEmployeeTrial()||app.tab!=='approvals'||app.busy||!button.isConnected)return;
 const current=wfTrialRead(),row=wfTrialReviewReceiptRow(current,wfTrialActor(current),wfTrialReviewReceipt);
 if(!row||row.tenant_id!==app.tenantId||row.id!==button.dataset.wfTrialReviewReceipt){
  wfTrialReviewReceipt=null;void reload(true);
  throw Error('無法確認這筆處理紀錄或目前的查閱權限。');
 }
 app.data=current;wfTrialReviewView='processed';render();
 const open=$('appContent').querySelector('[data-wf-review-id="'+CSS.escape(row.id)+'"]');
 if(open){open.focus({preventScroll:true});open.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});}
}
function wfTrialReviewQueue(){
 const actor=wfTrialEmployee(),lists=wfTrialReviewLists(app.data,actor);
 const rows=lists[wfTrialReviewView].map(r=>{
  const swap=r.kind==='swap',canReviewBoth=!swap||wfTrialReviewScope(app.data,person(r.target_member_id),'swap',wfTrialEmployee());
  const cover=r.kind==='cover',coverBlocked=cover&&(!wfTrialCoverState(app.data,r)?'班次、權限或時段已變更':!r.target_accepted_at?'等待代班人同意':'');
  const blocked=cover?coverBlocked:!swap?'':!wfTrialSwapPair(app.data,r)?'班次已變更或已開始':!r.target_accepted_at?'等待對方同意':!canReviewBoth?'無雙方審核權限':'';
  const approve=blocked?'<span class="muted">'+blocked+'</span>':'<button class="btn small primary" data-action="approve" data-id="'+esc(r.id)+'">核准</button>';
  return [personLabel(r.member_id),esc(wfRequestTypeLabel(r)),wfRequestPeriodCell(r),esc(r.reason||'—')+wfTrialCorrectionOriginHtml(wfTrialCorrectionOrigin(app.data,r))+(cover?'<p class="muted">代班人：'+personLabel(r.target_member_id)+'｜'+esc(branch(r.cover_offer?.branch_id)?.name||'—')+'</p>':''),cover?wfTrialCoverStatus(r):wfTrialHandoffStatus(r),r.status==='pending'?'<div class="flex">'+approve+'<button class="btn small danger" data-action="reject" data-id="'+esc(r.id)+'">駁回</button>'+wfTrialOvertimeEvidenceButton(r)+'</div>':esc(r.decision_note||'已處理')+(r.kind==='overtime'?'<div class="flex">'+wfTrialOvertimeEvidenceButton(r)+'</div>':'')];
 });
 const chooser='<div class="request-filters" role="group" aria-label="簽核清單篩選">'+
  Object.entries(wfTrialReviewViewNames).map(([key,label])=>'<button type="button" class="request-filter '+
   (key===wfTrialReviewView?'active':'')+'" data-wf-trial-review-view="'+key+'" aria-pressed="'+(key===wfTrialReviewView)+'">'+
   label+' <span>'+lists[key].length+'</span></button>').join('')+'</div>';
 const results=rows.length?wfResponsiveRecordTable('我的簽核工作清單',wfTrialReviewFields,rows,{view:'review',rows:lists[wfTrialReviewView]}):
  '<p role="status">'+(wfTrialReviewView==='pending'?'目前沒有待你審核的一般差勤申請。可排班時段另列於下方。':'目前無已處理的一般差勤申請。')+'</p>';
 const receipt=wfTrialReviewReceiptRow(app.data,actor,wfTrialReviewReceipt);
 $('appContent').innerHTML=panel('我的簽核工作清單',chooser+wfTrialReviewReceiptMarkup(receipt)+results+
  '<p class="muted">僅顯示指派給你的在職下屬申請。已核准、駁回或撤回的申請可在處理紀錄核對。</p>')+
  wfTrialAvailabilityPanel(app.data,actor,true)+wfTrialLeaveCancelPanel(app.data,actor,true)+wfTrialLeaveAmendmentPanel(app.data,actor,true);
}
// E2E-12: separate decision on the cancellation; leave stays effective while pending or denied.
function wfTrialLeaveCancelReviewer(data,member){
 const tenant=data?.tenant?.id;
 const reviewer=(data?.members||[]).find(x=>x.id===member?.reports_to&&x.tenant_id===tenant&&x.status==='active');
 return member?.tenant_id===tenant&&reviewer&&wfTrialReviewScope(data,member,'leave_cancellation',reviewer)?reviewer:null;
}
function wfTrialPeriodIsClosed(data,row){
 const from=Date.parse(row.starts_at),to=Date.parse(row.ends_at),tenant=data.tenant.id;
 return (data.closures||[]).some(c=>{
  if(c.tenant_id!==tenant)return false;
  const year=Number(c.year),month=Number(c.month);
  if(!Number.isInteger(year)||year<2000||year>2150||!Number.isInteger(month)||month<1||month>12)return true;
  const label=(y,m)=>y+'-'+String(m).padStart(2,'0')+'-01T00:00:00+08:00';
  return from<Date.parse(label(year+(month===12?1:0),month===12?1:month+1))&&to>Date.parse(label(year,month));
 });
}
function wfTrialLeaveCancelSnapshot(data,actor,id,decision,at=Date.now()){
 const tenant=data?.tenant?.id,own=decision==='submit';
 if(!['submit','approved','rejected'].includes(decision)||!data?.tenant?.is_demo||!tenant||
    actor?.tenant_id!==tenant||actor.status!=='active')return null;
 const c=own?null:(data.leaveCancellations||[]).find(x=>x.id===id&&x.tenant_id===tenant&&x.status==='pending');
 const r=(data.requests||[]).find(x=>x.id===(own?id:c?.request_id)&&x.tenant_id===tenant);
 if(!r||r.kind!=='leave'||r.status!=='approved'||!r.id||!(Date.parse(r.starts_at)<Date.parse(r.ends_at)))return null;
 const member=(data.members||[]).find(x=>x.id===r.member_id&&x.tenant_id===tenant&&x.status==='active');
 const approver=wfTrialLeaveCancelReviewer(data,member);
 if(!member||!approver)return null;
 const pending=[data.leaveCancellations,data.leaveAmendments].some(items=>(items||[]).some(x=>
  x.tenant_id===tenant&&x.member_id===member.id&&x.request_id===r.id&&x.status==='pending'));
 if(own?(member.id!==actor.id||pending):
  (approver.id!==actor.id||!wfTrialReviewScope(data,member,'leave_cancellation',actor)||
   c.member_id!==member.id||c.reviewer_member_id!==actor.id||c.leave_kind!==r.leave_kind||
   c.starts_at!==r.starts_at||c.ends_at!==r.ends_at||c.original_decided_at!==(r.decided_at||null)))return null;
 if(decision!=='rejected'&&(!wfEligibleOwnLeaveChange(r,member.id,'cancel',at)||wfTrialPeriodIsClosed(data,r)))return null;
 return {tenant,actor:actor.id,request:r.id,cancellation:c?.id||null,member:member.id,reviewer:approver.id,leave:r.leave_kind,
  starts:r.starts_at,ends:r.ends_at,decided:r.decided_at||null,created:c?.created_at||null};
}
function wfTrialLeaveCancelApply(data,actor,payload,now,add){
 const latest=wfTrialLeaveCancelSnapshot(data,actor,payload.id,payload.decision,Date.parse(now));
 if(!latest||JSON.stringify(latest)!==JSON.stringify(payload.snapshot))
  throw Object.assign(Error('假單、月結狀態或審核範圍已變更，這次沒有更動。'),{code:'trial_leave_cancel_stale'});
 const note=String(payload.note||'').trim(),length=Array.from(note).length;
 if(length>500||payload.decision!=='approved'&&length<3)throw Error('請填寫 3 至 500 字的說明。');
 if(payload.decision==='submit'){
  data.leaveCancellations||=[];
  add('leaveCancellations',{member_id:latest.member,request_id:latest.request,reviewer_member_id:latest.reviewer,
   status:'pending',starts_at:latest.starts,ends_at:latest.ends,leave_kind:latest.leave,reason:note,
   original_decided_at:latest.decided,created_at:now});return;
 }
 const c=data.leaveCancellations.find(x=>x.id===latest.cancellation&&x.tenant_id===latest.tenant);
 Object.assign(c,{status:payload.decision,decided_at:now,decided_by:actor.id,decision_note:note});
 if(payload.decision==='approved'){
  const r=data.requests.find(x=>x.id===latest.request&&x.tenant_id===latest.tenant);
  r.status='cancelled';r.trial_cancelled_by_request=c.id;
 }
}
function wfTrialOwnLeaveCancelControl(data,actor,row){
 const pending=(data.leaveCancellations||[]).some(c=>c.tenant_id===data.tenant?.id&&c.member_id===actor.id&&
  c.request_id===row.id&&c.status==='pending');
 if(pending&&row.status==='approved')return '<span class="chip pending">取消待審，原請假有效</span>';
 return row.status==='approved'&&wfTrialLeaveCancelSnapshot(data,actor,row.id,'submit')?
  '<button type="button" class="btn small" data-wf-trial-leave-cancel="submit" data-id="'+esc(row.id)+'">申請取消</button>':'—';
}
function wfTrialLeaveCancelPanel(data,actor,review){
 const tenant=data.tenant?.id,view=review&&wfTrialReviewView==='pending';
 const rows=(data.leaveCancellations||[]).filter(c=>{
  if(!actor||c.tenant_id!==tenant||actor.tenant_id!==tenant)return false;
  if(!review)return c.member_id===actor.id;
  const member=(data.members||[]).find(m=>m.id===c.member_id&&m.tenant_id===tenant&&m.status==='active');
  return c.reviewer_member_id===actor.id&&wfTrialLeaveCancelReviewer(data,member)?.id===actor.id&&
   (view?c.status==='pending':['approved','rejected'].includes(c.status));
 });
 if(!rows.length)return '';
 const title=review?(view?'待審核：取消已核准請假':'請假取消處理紀錄'):'我的請假取消申請歷史';
 const button=(c,decision,label,css)=>'<button type="button" class="btn small '+css+
  '" data-wf-trial-leave-cancel="'+decision+'" data-id="'+esc(c.id)+'">'+label+'</button>';
 return panel(title,'<p class="muted">只有主管同意取消才釋放原核准時數；不改動已發布班表。</p>'+
  wfResponsiveRecordTable(title,[...(review?[['member','員工']]:[]),['type','假別'],['period','原假期（台灣）'],
   ['note','取消原因'],['status','結果'],['actions','處理或審核說明']],rows.map(c=>[
   ...(review?[personLabel(c.member_id)]:[]),esc(wfLeaveRecordLabel(c)),wfRequestPeriodCell(c),esc(c.reason),
   c.status==='approved'?'<span class="chip approved">已同意取消</span>':c.status==='rejected'?'<span class="chip rejected">取消遭駁回</span>':
    '<span class="chip pending">待主管決定</span>',
   view?'<div class="flex">'+
    (wfTrialLeaveCancelSnapshot(data,actor,c.id,'approved')?button(c,'approved','同意取消','primary'):'<span class="muted">原假期目前不可取消</span>')+
    button(c,'rejected','駁回取消','danger')+'</div>':esc(c.decision_note||'—')
  ])));
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-wf-trial-leave-cancel]');
 if(!btn||!wfIsEmployeeTrial()||app.busy)return;
 const decision=btn.dataset.wfTrialLeaveCancel,id=btn.dataset.id,tab=decision==='submit'?'requests':'approvals';
 if(app.tab!==tab)return;
 const data=wfTrialRead(),actor=wfTrialActor(data),scope=wfWorkspaceScope();
 const snapshot=wfTrialLeaveCancelSnapshot(data,actor,id,decision);
 if(!snapshot){banner('假單、月結狀態或審核範圍已變更，這次沒有更動。',true);void reload(true);return;}
 const text={submit:['申請取消已核准請假','送出取消申請','取消原因'],approved:['同意取消原請假','確認同意取消','審核說明（選填）'],
  rejected:['駁回取消申請','確認駁回取消','駁回原因']}[decision];
 openModal(text[0],'<form id="wfTrialLeaveCancelForm"><p>'+esc(wfLeaveRecordLabel({leave_kind:snapshot.leave,starts_at:snapshot.starts}))+' · '+
  esc(taiStamp(snapshot.starts))+' ～ '+esc(taiStamp(snapshot.ends))+'</p>'+
  '<p class="notice">'+(decision==='approved'?'本次同意後才釋放原核准時數；不變動已發班次。':'原請假仍為已核准。')+'</p>'+
  '<div class="field"><label for="wfTrialLeaveCancelNote">'+text[2]+'</label><textarea id="wfTrialLeaveCancelNote" name="note" maxlength="500" '+
  (decision!=='approved'?'minlength="3" required':'')+'></textarea></div>'+
  '<div class="modal-actions"><button class="btn" type="button" data-action="closeModal">關閉</button><button class="btn primary" type="submit">'+text[1]+'</button></div></form>');
 const form=$('wfTrialLeaveCancelForm'),submit=form.querySelector('button[type="submit"]');
 wfModalOpener.set($('overlay').firstElementChild,btn);
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();
  if(app.busy||submit.disabled||scope!==wfWorkspaceScope()||app.tab!==tab||!form.isConnected)return;
  submit.disabled=true;
  try{await action('trial_leave_cancel',{id,decision,snapshot,note:form.elements.note.value});}
  catch(err){
   if(!form.isConnected||scope!==wfWorkspaceScope())return;
   if(err.code==='trial_leave_cancel_stale'){closeModal();await reload(true);}
   banner(err.message,true);
  }finally{if(submit.isConnected)submit.disabled=false;}
 });
});
// HR-LVE-03 / E2E-13: approval creates a new date version, never a second leave debit.
function wfCanTrialLeaveAmendment(decision){
 return wfIsEmployeeTrial()&&!app.token&&!app.user&&app.tenantId===DEMO_ID&&
  (decision==='submit'?app.tab==='requests':['approved','rejected'].includes(decision)&&app.tab==='approvals');
}
function wfTrialLeaveAmendmentReviewer(data,member){
 const tenant=data?.tenant?.id;
 const manager=(data?.members||[]).find(m=>m.id===member?.reports_to&&m.tenant_id===tenant&&m.status==='active');
 return member?.tenant_id===tenant&&manager&&wfTrialReviewScope(data,member,'leave_amendment',manager)?manager:null;
}
function wfTrialLeaveAmendmentPolicyVersion(data,range,kind){
 const start=Date.parse(range.starts_at),end=Date.parse(range.ends_at);
 if(!(end>start)||end-start>31*86400000)return false;
 // Refuse to approximate a policy version transition or multi-stage workflow in the trial.
 let version=null;
 for(let i=start;i<end;){
  const day=taiDay(new Date(i).toISOString());
  const policy=wfTrialLeavePolicies(data,day).find(p=>p.leave_kind===kind);
  if(policy?.approval_levels!==1||!policy.id)return null;
  const evidence=JSON.stringify([policy.id,policy.effective_from,policy.yearly_basis,
   policy.approval_levels,policy.balance_required,policy.carryover_hours??0]);
  if(version!==null&&evidence!==version)return null;
  version=evidence;
  const next=Date.parse(dayAdd(day,1)+'T00:00:00+08:00');
  if(!(next>i))return false;
  i=next;
 }
 return version;
}
function wfTrialLeaveAmendmentScope(data,actor,id,decision,at=Date.now()){
 const tenant=data?.tenant?.id,submit=decision==='submit';
 if(!tenant||data.tenant.is_demo!==true||actor?.tenant_id!==tenant||actor.status!=='active'||
    !['submit','approved','rejected'].includes(decision))return null;
 const item=submit?null:(data.leaveAmendments||[]).find(x=>x.id===id&&x.tenant_id===tenant&&x.status==='pending'&&x.trial_amendment===true);
 const row=(data.requests||[]).find(r=>r.id===(submit?id:item?.request_id)&&r.tenant_id===tenant&&r.kind==='leave'&&r.status==='approved');
 const member=row&&(data.members||[]).find(m=>m.id===row.member_id&&m.tenant_id===tenant&&m.status==='active');
 const reviewer=wfTrialLeaveAmendmentReviewer(data,member);
 if(!member||!reviewer)return null;
 const version=Number.isSafeInteger(row.trial_leave_version)&&row.trial_leave_version>=0?row.trial_leave_version:0;
 const otherChanges=[data.leaveAmendments,data.leaveCancellations].some(items=>(items||[]).some(x=>
  x.tenant_id===tenant&&x.member_id===member.id&&x.request_id===row.id&&x.status==='pending'&&x.id!==item?.id));
 if(otherChanges||(submit?actor.id!==member.id:
  (reviewer.id!==actor.id||item.member_id!==member.id||item.reviewer_member_id!==reviewer.id||
   item.original_version!==version||item.original_starts_at!==row.starts_at||item.original_ends_at!==row.ends_at||
   item.original_decided_at!==(row.decided_at||null)||item.leave_kind!==row.leave_kind)))return null;
 const policy=decision==='rejected'?null:wfTrialLeaveAmendmentPolicyVersion(data,row,row.leave_kind);
 if(decision!=='rejected'&&(!wfEligibleOwnLeaveChange(row,member.id,'amend',at)||
    wfTrialPeriodIsClosed(data,row)||!policy||item&&item.policy_version!==policy))return null;
 return {row,member,reviewer,item,proof:{tenant,id:row.id,member:member.id,reviewer:reviewer.id,actor:actor.id,
  starts:row.starts_at,ends:row.ends_at,kind:row.leave_kind,version,policy,decided:row.decided_at||null,
  item:item?[item.id,item.created_at,item.proposed_starts_at,item.proposed_ends_at,item.reason]:null}};
}
function wfTrialCheckLeaveAmendmentRange(data,right,proposed,at){
 const {row,member}=right,from=Date.parse(proposed.starts_at),to=Date.parse(proposed.ends_at);
 if(!Number.isFinite(from)||from<=at||!(to>from)||to-from>31*86400000||
    from===Date.parse(row.starts_at)&&to===Date.parse(row.ends_at))
  throw Error('新請假期間必須不同、尚未開始且不得超過 31 天。');
 if(wfTrialPeriodIsClosed(data,proposed))throw Error('新日期涉及已月結月份，原假單不變。');
 if(wfTrialLeaveAmendmentPolicyVersion(data,proposed,row.leave_kind)!==right.proof.policy)
  throw Error('新日期跨假別版本、無有效假別或需要正式多層審核；原假單不變。');
 // The existing leave rules work with actual occupancy. Release only this exact original for the comparison.
 const ledger={...data,requests:(data.requests||[]).filter(r=>r!==row)};
 try{wfTrialCheckLeaveQuota(ledger,member,{...proposed,leave_kind:row.leave_kind});}
 catch(error){
  throw Error(error.message.replace('與你','與同一員工').replace('本單未送出，請調整時段。','原核准期間不變。'));
 }
}
function wfTrialLeaveAmendmentRosterImpact(data,right){
 const {row,item,proof}=right;
 if(!item?.id||data.tenant?.id!==proof.tenant||row.tenant_id!==proof.tenant||
    item.tenant_id!==proof.tenant||item.member_id!==proof.member||row.member_id!==proof.member||
    item.request_id!==row.id||item.status!=='pending')return null;
 const overlap=range=>wfTrialPublishedLeaveOverlap(data,proof.member,wfTrialLeaveStamp(range[0]),wfTrialLeaveStamp(range[1]));
 const before=overlap([row.starts_at,row.ends_at]),after=overlap([item.proposed_starts_at,item.proposed_ends_at]);
 if(!before||!after)return null;
 const affected=new Map([...before,...after].map(shift=>[shift.id,shift]));
 const existing=(data.requests||[]).filter(r=>r.tenant_id===proof.tenant&&r.member_id===proof.member&&
  r.kind==='leave'&&r.status==='approved'&&r.id!==row.id);
 // An incomplete approved absence must not be treated as "no conflict" or escape the confirmation dialog.
 if(existing.some(r=>!(wfTrialLeaveStamp(r.ends_at)>wfTrialLeaveStamp(r.starts_at))))return null;
 const oldLeaves=[...existing,row],newLeaves=[...existing,{...row,starts_at:item.proposed_starts_at,ends_at:item.proposed_ends_at}];
 const shifts=[];
 for(const {id,branch,site,from,to,version} of affected.values()){
  const windows=[{start:from,end:to,needed:1}];
  const published=[{member_id:proof.member,starts_at:new Date(from).toISOString(),ends_at:new Date(to).toISOString()}];
  // Compare this person's contribution on this original shift using the actual staffing report's engine.
  const [oldDay]=wfPublishedCoverageSlices(windows,published,oldLeaves),[newDay]=wfPublishedCoverageSlices(windows,published,newLeaves);
  const boundaries=[...new Set([...oldDay.slices,...newDay.slices].flatMap(s=>[s.start,s.end]))].sort((a,b)=>a-b);
  const restore=[],remove=[];
  const covered=(segments,at)=>segments.find(s=>s.start<=at&&at<s.end)?.covered===1;
  const push=(ranges,start,end)=>{
   const tail=ranges.at(-1);
   if(tail?.[1]===start)tail[1]=end;
   else ranges.push([start,end]);
  };
  for(let i=0;i+1<boundaries.length;i++){
   const start=boundaries[i],end=boundaries[i+1],beforeCovered=covered(oldDay.slices,start),afterCovered=covered(newDay.slices,start);
   if(beforeCovered!==afterCovered)push(afterCovered?restore:remove,start,end);
  }
  if(restore.length||remove.length)shifts.push({id,branch,site,from,to,version,restore,remove});
 }
 shifts.sort((a,b)=>a.from-b.from||a.to-b.to||a.id.localeCompare(b.id));
 return {tenant:proof.tenant,member:proof.member,reviewer:proof.reviewer,amendment:item.id,shifts};
}
function wfTrialRequireLeaveAmendmentRosterReview(data,right,review){
 const latest=wfTrialLeaveAmendmentRosterImpact(data,right);
 if(!latest||JSON.stringify(latest)!==JSON.stringify(review?.impact))
  throw Object.assign(Error('已發布班次已變更或無法確認，未核准。請關閉後重新開啟核對。'),{code:'trial_amendment_roster_stale'});
 if(latest.shifts.length&&review.acknowledged!==true)throw Error('請先確認改期對已發布班次的人力影響。');
}
function wfTrialApplyLeaveAmendment(data,actor,payload,now,add){
 const at=Date.parse(now),right=wfTrialLeaveAmendmentScope(data,actor,payload.id,payload.decision,at);
 if(!right||JSON.stringify(right.proof)!==JSON.stringify(payload.proof))
  throw Object.assign(Error('原假單、審核權限或版本已變更，沒有異動。請重新開啟紀錄。'),{code:'trial_amendment_stale'});
 const {row,member,reviewer,item,proof}=right,note=String(payload.note||'').trim(),length=Array.from(note).length;
 if(length>500||payload.decision!=='approved'&&length<3)throw Error('請填寫 3 至 500 字的說明。');
 if(payload.decision==='submit'){
  const proposed=wfLeaveAmendPayload({p_request:row.id,p_start:payload.start,p_end:payload.end,p_reason:note},row,at);
  wfTrialCheckLeaveAmendmentRange(data,right,{starts_at:proposed.p_start,ends_at:proposed.p_end},at);
  add('leaveAmendments',{trial_amendment:true,request_id:row.id,member_id:member.id,reviewer_member_id:reviewer.id,
   leave_kind:row.leave_kind,status:'pending',created_at:now,original_decided_at:proof.decided,original_version:proof.version,policy_version:proof.policy,
   original_starts_at:proof.starts,original_ends_at:proof.ends,proposed_starts_at:proposed.p_start,proposed_ends_at:proposed.p_end,
   reason:note});return;
 }
 if(payload.decision==='approved'){
  wfTrialRequireLeaveAmendmentRosterReview(data,right,payload.rosterReview);
  wfTrialCheckLeaveAmendmentRange(data,right,{starts_at:item.proposed_starts_at,ends_at:item.proposed_ends_at},at);
  // Keep the original decision and one request ID; copy only the approved dates and a monotonic version pointer.
  item.approved_version=proof.version+1;
  Object.assign(row,{starts_at:item.proposed_starts_at,ends_at:item.proposed_ends_at,
   trial_leave_version:item.approved_version,trial_last_amendment_id:item.id});
 }
 Object.assign(item,{status:payload.decision,decided_by:actor.id,decided_at:now,decision_note:note});
}
function wfTrialOwnLeaveChangeControls(data,actor,row){
 const pending=(data.leaveAmendments||[]).some(x=>x.tenant_id===data.tenant?.id&&x.request_id===row.id&&
  x.member_id===actor.id&&x.status==='pending'&&x.trial_amendment===true);
 if(pending&&row.status==='approved')return '<span class="chip pending">日期變更待審，原請假有效</span>';
 const cancel=wfTrialOwnLeaveCancelControl(data,actor,row);
 const amend=wfTrialLeaveAmendmentScope(data,actor,row.id,'submit')?
  '<button type="button" class="btn small" data-wf-trial-leave-amendment="submit" data-id="'+esc(row.id)+'">申請修改日期</button>':'';
 return amend?'<div class="flex">'+(cancel==='—'?'':cancel)+amend+'</div>':cancel;
}
function wfTrialLeaveAmendmentPanel(data,actor,review){
 const tenant=data.tenant?.id,pending=review&&wfTrialReviewView==='pending';
 const rows=(data.leaveAmendments||[]).filter(r=>{
  if(!actor||actor.tenant_id!==tenant||actor.status!=='active'||r.tenant_id!==tenant||r.trial_amendment!==true)return false;
  if(!review)return r.member_id===actor.id;
  const member=(data.members||[]).find(m=>m.id===r.member_id&&m.tenant_id===tenant&&m.status==='active');
  return r.reviewer_member_id===actor.id&&wfTrialLeaveAmendmentReviewer(data,member)?.id===actor.id&&
   (pending?r.status==='pending':['approved','rejected'].includes(r.status));
 });
 if(!rows.length)return '';
 const title=review?(pending?'待審核：請假日期變更':'請假日期變更處理紀錄'):'我的請假日期變更紀錄';
 const interval=(from,to)=>'<span class="wf-trial-leave-period"><span>'+esc(taiStamp(from))+' 起</span><span>'+esc(taiStamp(to))+' 迄</span></span>';
 const label={pending:'待審核',approved:'已同意日期變更',rejected:'已駁回日期變更'};
 const button=(r,decision,caption,css)=>'<button type="button" class="btn small '+css+
  '" data-wf-trial-leave-amendment="'+decision+'" data-id="'+esc(r.id)+'">'+caption+'</button>';
 return panel(title,'<p class="muted">只有尚未開始的本人核准單可申請改期。單層試用審核通過前，原假期與時數不變；不會異動已發布班次。</p>'+
  wfResponsiveRecordTable(title,[...(review?[['member','員工']]:[]),['original','原核准期間'],['proposed','新申請期間'],
   ['note','變更原因'],['status','結果'],['actions','處理或審核說明']],rows.map(r=>[
    ...(review?[personLabel(r.member_id)]:[]),interval(r.original_starts_at,r.original_ends_at),
    interval(r.proposed_starts_at,r.proposed_ends_at),esc(r.reason),esc(label[r.status]||'未知'),
    pending?'<div class="flex">'+(wfTrialLeaveAmendmentScope(data,actor,r.id,'approved')?
     button(r,'approved','同意變更','primary'):'<span class="muted">原假期目前不可變更</span>')+
     (wfTrialLeaveAmendmentScope(data,actor,r.id,'rejected')?button(r,'rejected','駁回變更','danger'):'')+'</div>':esc(r.decision_note||'—')
   ])));
}
function wfTrialLeaveAmendmentImpactMarkup(impact){
 if(!impact.shifts.length)return '<p role="status" class="notice">比較舊、新期間：沒有已發布班次的人力扣減變動。</p>';
 const interval=(start,end)=>'<span class="wf-trial-leave-period">'+
  '<span>'+esc(taiStamp(start))+' 起</span><span>'+esc(taiStamp(end))+' 迄</span></span>';
 const segments=spans=>spans.length?spans.map(([a,b])=>interval(a,b)).join(''):'—';
 return '<p class="notice warning" role="status">核准後，原假期不再影響的區段恢復計入，新假期重疊區段才扣減。原班不取消、不改派，仍須另行處理人力缺口。</p>'+
  wfResponsiveRecordTable('請假改期對已發布班次的影響',
   [['site','門市'],['shift','原班（台灣）'],['restore','恢復計入'],['remove','新增扣減']],
   impact.shifts.map(s=>[esc(s.site),interval(s.from,s.to),segments(s.restore),segments(s.remove)]))+
  '<p><label><input type="checkbox" name="amendmentImpactConfirmed" required> 我已核對原、新區段的人力變動</label></p>';
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-wf-trial-leave-amendment]');
 if(!btn||!btn.closest('#appContent')||app.busy)return;
 const decision=btn.dataset.wfTrialLeaveAmendment,id=btn.dataset.id,submitting=decision==='submit';
 if(!wfCanTrialLeaveAmendment(decision))return;
 const data=wfTrialRead(),scope=wfWorkspaceScope(),right=wfTrialLeaveAmendmentScope(data,wfTrialActor(data),id,decision);
 if(!right){banner('原假單或審核權限已變更，沒有異動。',true);void reload(true);return;}
 const {row,item}=right,interval=(from,to)=>esc(taiStamp(from))+' ～ '+esc(taiStamp(to));
 const impact=decision==='approved'?wfTrialLeaveAmendmentRosterImpact(data,right):null;
 if(decision==='approved'&&!impact){banner('無法確認已發布班次，現在不能核准。',true);return;}
 const copy={submit:['申請修改已核准請假日期','送出日期變更','變更原因'],
  approved:['同意請假日期變更','確認同意變更','審核說明（選填）'],
  rejected:['駁回請假日期變更','確認駁回變更','駁回原因']}[decision];
 const dates=submitting?'<div class="form-grid"><div class="field"><label for="p_start">新請假開始</label>'+
  input('p_start','datetime-local',wfLocalDateTime(row.starts_at))+'</div><div class="field"><label for="p_end">新請假結束</label>'+
  input('p_end','datetime-local',wfLocalDateTime(row.ends_at))+'</div></div>':
  '<p><strong>新申請期間：</strong>'+interval(item.proposed_starts_at,item.proposed_ends_at)+'</p>';
 openModal(copy[0],'<form id="wfTrialLeaveAmendmentForm"><p><strong>原核准期間：</strong>'+interval(row.starts_at,row.ends_at)+'</p>'+
  dates+'<p class="notice">原期間在主管核准變更前繼續有效；駁回不改日期或額度。</p>'+
  (impact?wfTrialLeaveAmendmentImpactMarkup(impact):'')+
  '<div class="field"><label for="wfTrialLeaveAmendmentNote">'+copy[2]+'</label><textarea id="wfTrialLeaveAmendmentNote" name="note" maxlength="500" '+
  (decision!=='approved'?'minlength="3" required':'')+'></textarea></div>'+
  '<p class="notice warning" role="alert" tabindex="-1" hidden></p><div class="modal-actions"><button class="btn" type="button" data-action="closeModal">關閉</button>'+
  '<button class="btn primary" type="submit">'+copy[1]+'</button></div></form>');
 const form=$('wfTrialLeaveAmendmentForm'),submit=form.querySelector('button[type="submit"]'),alert=form.querySelector('[role="alert"]');
 const check=form.elements.namedItem('amendmentImpactConfirmed');
 let stale=false,saving=false;
 const state=()=>{submit.disabled=stale||saving||Boolean(check&&!check.checked);};
 check?.addEventListener('change',state);state();
 wfModalOpener.set($('overlay').firstElementChild,btn);
 if(impact)form.querySelector('[data-action="closeModal"]').focus();
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();
  if(app.busy||submit.disabled||scope!==wfWorkspaceScope()||!wfCanTrialLeaveAmendment(decision)||!form.isConnected)return;
  saving=true;state();alert.hidden=true;
  try{await action('trial_leave_amendment',{id,decision,proof:right.proof,note:form.elements.note.value,
   start:form.elements.p_start?.value,end:form.elements.p_end?.value,
   rosterReview:impact?{impact,acknowledged:check?.checked===true}:null});}
  catch(err){
   if(!form.isConnected||scope!==wfWorkspaceScope())return;
   alert.textContent=err.message;alert.hidden=false;alert.focus();
   stale=['trial_amendment_stale','trial_amendment_roster_stale'].includes(err.code);
  }finally{saving=false;if(form.isConnected)state();}
 });
});
// HR-SCH-03: the public trial has its own scoped approval state, no signed-in RPC.
function wfTrialAvailabilityReviewer(data,member){
 const tenant=data?.tenant?.id;
 if(!data?.tenant?.is_demo||!tenant||member?.tenant_id!==tenant||member.status!=='active')return null;
 const actor=(data.members||[]).find(m=>m.id===member.reports_to&&m.tenant_id===tenant&&m.status==='active');
 return actor&&wfTrialReviewScope(data,member,'availability',actor)?actor:null;
}
function wfTrialAvailabilityDecisionSnapshot(data,actor,item,decision){
 const tenant=data?.tenant?.id;
 if(!data?.tenant?.is_demo||!tenant||actor?.tenant_id!==tenant||actor.status!=='active'||
    item?.tenant_id!==tenant||!item.id||item.trial_availability_review!==true||item.status!=='pending')return null;
 const member=(data.members||[]).find(m=>m.id===item.member_id&&m.tenant_id===tenant&&m.status==='active');
 if(!member||!(decision==='withdrawn'?member.id===actor.id:
    ['approved','rejected'].includes(decision)&&wfTrialAvailabilityReviewer(data,member)?.id===actor.id))return null;
 return {tenant,actor:actor.id,item:item.id,member:member.id,starts:item.starts_at,ends:item.ends_at,
  available:item.available,note:item.note,created:item.created_at};
}
function wfTrialApplyAvailabilityDecision(data,actor,payload,now){
 const item=(data.availability||[]).find(a=>a.id===payload.id);
 const latest=wfTrialAvailabilityDecisionSnapshot(data,actor,item,payload.decision);
 if(!latest||JSON.stringify(latest)!==JSON.stringify(payload.snapshot))
  throw Object.assign(Error('這筆時段已處理或不在目前授權範圍，未變更資料。'),{code:'trial_availability_stale'});
 const note=String(payload.note||'').trim();
 if(payload.decision==='rejected'&&(!note||note.length>500))
  throw Error('請填寫駁回原因（最多 500 字）。');
 Object.assign(item,{status:payload.decision,reviewed_at:now,reviewed_by:actor.id,
  review_note:payload.decision==='withdrawn'?'員工自行撤回':payload.decision==='rejected'?note:''});
 return item;
}
function wfTrialAvailabilityStatus(item){
 if(item.status==='approved'&&!item.trial_availability_review)return '<span class="chip active">舊試用偏好</span>';
 return status(['pending','approved','rejected','withdrawn'].includes(item.status)?item.status:'unknown');
}
// Both the overview and the destination must count/filter the same actionable local trial rows.
function wfTrialAvailabilityRowsForActor(data,actor,review,view){
 const tenant=data?.tenant?.id;
 if(!tenant||data.tenant?.is_demo!==true||actor?.tenant_id!==tenant||actor.status!=='active')return [];
 return (data.availability||[]).filter(item=>{
  if(item.tenant_id!==tenant)return false;
  if(view==='pending'&&(!item.trial_availability_review||item.status!=='pending'))return false;
  if(view==='processed'&&!['approved','rejected','withdrawn'].includes(item.status))return false;
  if(!review)return item.member_id===actor.id;
  if(item.trial_availability_review!==true)return false;
  const member=(data.members||[]).find(m=>m.id===item.member_id&&m.tenant_id===tenant&&m.status==='active');
  return wfTrialAvailabilityReviewer(data,member)?.id===actor.id;
 }).sort((a,b)=>Date.parse(b.created_at||b.starts_at)-Date.parse(a.created_at||a.starts_at));
}
function wfTrialAvailabilityOverviewTile(label,ordinary,pending,scope){
 const availability=pending.length;
 const target=scope==='review'?'approvals':'schedule',action=scope==='review'?'開啟待審時段':'看我的待審時段';
 return '<div class="stat"><div class="label">'+esc(label)+'</div><div class="value">'+(ordinary+availability)+'</div>'+
  (availability?'<div class="note">含 '+availability+' 筆待審排班時段</div><button type="button" class="btn small" data-employee-trial-tab="'+target+
   '" data-wf-trial-availability-link="'+scope+'">'+action+'</button>':'<div class="note"></div>')+'</div>';
}
function wfTrialAvailabilityPanel(data,actor,review){
 const rows=wfTrialAvailabilityRowsForActor(data,actor,review,review?wfTrialReviewView:'all');
 const title=review?(wfTrialReviewView==='pending'?'待審核可排班時段':'可排班時段處理紀錄'):'可排班時段';
 const btn=(item,value,label,style='')=>'<button class="btn small '+style+'" type="button" data-wf-trial-availability-decision="'+value+
  '" data-id="'+esc(item.id)+'">'+label+'</button>';
 const fields=[['from','開始（台灣）'],['to','結束（台灣）'],['preference','偏好'],['note','備註'],['status','審核'],['actions','處理']];
 const result=rows.map(item=>{
  const controls=wfTrialAvailabilityDecisionSnapshot(data,actor,item,review?'approved':'withdrawn')?
   (review?'<div class="flex">'+btn(item,'approved','核准時段','primary')+btn(item,'rejected','駁回時段','danger')+'</div>':
    btn(item,'withdrawn','撤回時段')):item.review_note?esc(item.review_note):'—';
  return [...(review?[personLabel(item.member_id)]:[]),esc(taiStamp(item.starts_at)),esc(taiStamp(item.ends_at)),
   item.available?'可上班':'不可上班',esc(item.note||'—'),wfTrialAvailabilityStatus(item),controls];
 });
 return '<section role="region" aria-label="'+title+'" tabindex="-1" data-wf-trial-availability-panel="'+(review?'review':'own')+'">'+
  panel(title,(rows.length?wfResponsiveRecordTable(title,review?[['applicant','申請人'],...fields]:fields,result):
  '<p role="status">沒有符合條件的可排班時段。</p>')+
  '<p class="muted">'+(review?'只列目前授權的下屬時段；操作不改已發布班表。':'新時段送出後由主管審核；待審時可撤回。偏好不是已排班或已核准請假。')+'</p>',
  review?'':'<button class="btn" data-action="newAvailability">提供可排班時段</button>')+'</section>';
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-wf-trial-availability-decision]');
 if(!btn||!wfIsEmployeeTrial()||app.busy)return;
 const decision=btn.dataset.wfTrialAvailabilityDecision,source=wfTrialRead(),actor=wfTrialActor(source);
 const item=(source.availability||[]).find(a=>a.id===btn.dataset.id);
 const snapshot=wfTrialAvailabilityDecisionSnapshot(source,actor,item,decision);
 const tab=decision==='withdrawn'?'schedule':'approvals',scope=wfWorkspaceScope();
 if(!snapshot||tab!==app.tab){banner('這筆時段已處理或不在目前授權範圍，未變更資料。',true);return;}
 const label={approved:'核准',rejected:'駁回',withdrawn:'撤回'}[decision];
 openModal(label+'可排班時段','<form id="wfTrialAvailabilityDecision"><p>'+
  personLabel(snapshot.member)+' · '+(snapshot.available?'可上班':'不可上班')+'<br>'+esc(taiStamp(snapshot.starts))+' ～ '+esc(taiStamp(snapshot.ends))+
  '<br>時段備註：'+esc(snapshot.note||'—')+'</p>'+
  (decision==='rejected'?'<div class="field"><label for="wfAvailabilityDecisionNote">駁回原因</label>'+
   '<textarea id="wfAvailabilityDecisionNote" name="note" required maxlength="500"></textarea></div>':'')+
  '<p class="muted">此操作不更改已發布的班次。</p><div class="modal-actions">'+
  '<button type="button" class="btn" data-action="closeModal">取消</button>'+
  '<button class="btn primary" type="submit">確認'+label+'時段</button></div></form>');
 const form=$('wfTrialAvailabilityDecision'),submit=form.querySelector('button[type="submit"]');
 wfModalOpener.set($('overlay').firstElementChild,btn);
 if(decision!=='rejected')form.querySelector('[data-action="closeModal"]').focus();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(app.busy||submit.disabled||scope!==wfWorkspaceScope()||app.tab!==tab||!form.isConnected)return;
  submit.disabled=true;
  try{await action('trial_availability_decide',{id:item.id,decision,snapshot,note:form.elements.namedItem('note')?.value});}
  catch(error){
   if(!form.isConnected||scope!==wfWorkspaceScope())return;
   if(error.code==='trial_availability_stale'){closeModal();await reload(true);}
   banner(error.message,true);
  }finally{if(submit.isConnected)submit.disabled=false;}
 });
});
function wfTrialHandoffStatus(r){
 return r.status==='expired'?'<span class="chip inactive">已失效</span>':status(r.status);
}
function wfTrialCoverStatus(r){
 return r.status==='pending'?'<span class="chip pending">'+(r.target_accepted_at?'已同意，待主管核准':'等待代班人同意')+'</span>':wfTrialHandoffStatus(r);
}
function wfTrialCoverIncoming(data,id){
 const rows=(data.requests||[]).filter(r=>r.tenant_id===data.tenant?.id&&r.kind==='cover'&&r.target_member_id===id)
  .map(r=>wfTrialHandoffView(data,r)).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 if(!rows.length)return '';
 return panel('邀請我的代班',rows.map(r=>{
  const valid=r.status==='pending'&&wfTrialCoverState(data,r);
  const buttons=r.status!=='pending'||r.target_accepted_at?'':'<div class="flex">'+
   (valid?'<button type="button" class="btn small primary" data-wf-cover-respond="yes" data-id="'+esc(r.id)+'">同意代班</button>':'')+
   '<button type="button" class="btn small danger" data-wf-cover-respond="no" data-id="'+esc(r.id)+'">拒絕代班</button></div>';
  return '<section class="notice" tabindex="-1" data-wf-cover-offer="'+esc(r.id)+'"><p><strong>申請人：</strong>'+personLabel(r.member_id)+'</p>'+
   '<p><strong>邀請代班：</strong>'+esc(branch(r.cover_offer?.branch_id)?.name||'—')+'｜'+esc(taiStamp(r.starts_at))+' ～ '+esc(taiStamp(r.ends_at))+'</p>'+
   '<p>'+wfTrialCoverStatus(r)+'</p>'+(r.status==='pending'?'<p class="muted">'+(valid?'主管核准前，這一班仍屬於原員工。':'班次、權限或時段已變更，不能接受或核准。')+'</p>':'<p>'+esc(r.decision_note||'班表未變更。')+'</p>')+buttons+'</section>';
 }).join(''));
}
function wfShowTrialCover(){
 if(!wfIsEmployeeTrial()||app.tab!=='schedule')return;
 const data=wfTrialRead(),actor=wfTrialActor(data),slots=wfTrialCoverSlots(data,actor);
 if(!slots.length)throw Error('目前沒有可請同主管同事代班的已發布班次。請確認時段、門市及現有申請。');
 const options=slots.map(({shift:s})=>'<option value="'+esc(s.id)+'">'+esc(taiStamp(s.starts_at))+' ～ '+
  esc(taiStamp(s.ends_at))+'｜'+esc(branch(s.branch_id)?.name||'—')+'</option>').join('');
 showExtraForm('提出代班申請','trial_cover_create',[
  {name:'source_shift_id',label:'要請同事代班的班次',wide:true,html:selectField('source_shift_id',options)+
   '<input type="hidden" name="offered_version">'},
  {name:'target_member_id',label:'邀請同一主管的同事',wide:true,html:selectField('target_member_id','')+
   '<p class="muted">不需要交換對方的班；同事同意後仍要主管核准。</p>'},
  {name:'reason',label:'原因（選填）',wide:true,html:'<textarea id="reason" name="reason" maxlength="500"></textarea>'}
 ],'送出代班申請');
 const form=$('overlay').querySelector('[data-form="trial_cover_create"]');
 const sync=()=>{
  const slot=slots.find(x=>x.shift.id===form.elements.source_shift_id.value);
  form.elements.offered_version.value=slot?.shift.updated_at||'';
  form.elements.target_member_id.innerHTML='<option value="">請選擇代班人</option>'+
   (slot?.members||[]).map(m=>'<option value="'+esc(m.id)+'">'+esc(m.display_name)+'</option>').join('');
 };
 form.elements.source_shift_id.addEventListener('change',sync);sync();
}
function wfTrialSwapConsentPanel(id){
 const slot=s=>esc(branch(s.branch_id)?.name||'—')+'｜'+esc(taiStamp(s.starts_at))+' ～ '+esc(taiStamp(s.ends_at));
 const offers=(app.data.requests||[]).filter(r=>r.tenant_id===app.data.tenant?.id&&r.kind==='swap'&&r.target_member_id===id)
  .map(r=>wfTrialHandoffView(app.data,r));
 const requests=offers.filter(r=>r.status==='pending');
 const cards=requests.map(r=>{
  const pair=wfTrialSwapPair(app.data,r);
  const detail=pair?'<p><strong>我原本的班次：</strong>'+slot(pair[1])+'</p><p><strong>交換後我會上的班次：</strong>'+slot(pair[0])+'</p>':'<p class="muted">班次已變更、已開始或無法確認原提案。請原申請人重新提出。</p>';
  const actions=r.target_accepted_at
   ?'<p class="muted">'+(pair?'已同意，待主管審核':'先前已同意，但此提案已失效，無法核准。')+'</p>'
   :'<div class="flex">'+(pair?'<button type="button" class="btn small primary" data-extra="swapConsent" data-id="'+esc(r.id)+'">同意</button>':'')+'<button type="button" class="btn small danger" data-extra="swapDecline" data-id="'+esc(r.id)+'">拒絕</button></div>';
  return '<section class="notice" data-wf-trial-swap-offer="'+esc(r.id)+'"><p><strong>申請人：</strong>'+personLabel(r.member_id)+'</p>'+detail+actions+'</section>';
 });
 const expired=offers.filter(r=>r.status==='expired').map(r=>
  '<section class="notice" data-wf-trial-swap-offer="'+esc(r.id)+'"><p><strong>申請人：</strong>'+personLabel(r.member_id)+'</p>'+
  '<p>'+wfTrialHandoffStatus(r)+'</p><p>'+esc(r.decision_note||'原班次無法再使用。')+'</p></section>');
 return (cards.length?panel('等待我確認的換班',cards.join('')):'')+
  (expired.length?panel('已失效的換班邀請',expired.join('')):'');
}
function wfTrialOwnBranchSupport(data,member,day){
 const tenant=data.tenant?.id;
 if(!tenant||!member?.id||member.tenant_id!==tenant||member.status!=='active'||!wfValidWeeklyDate(day))return [];
 const branches=new Map((data.branches||[]).filter(b=>b.tenant_id===tenant&&b.id!==member.branch_id&&typeof b.name==='string'&&b.name.trim()).map(b=>[b.id,b.name]));
 const rows=[];
 for(const x of data.memberBranches||[]){
  if(x.tenant_id!==tenant||x.member_id!==member.id||!branches.has(x.branch_id)||!wfValidWeeklyDate(x.active_from))continue;
  const until=x.active_until==null||x.active_until===''?null:x.active_until;
  if(until!==null&&(typeof until!=='string'||!wfValidWeeklyDate(until)||until<x.active_from))continue;
  const state=day<x.active_from?'upcoming':until&&day>until?'ended':'active';
  rows.push({name:branches.get(x.branch_id),from:x.active_from,until,state});
 }
 const order={active:0,upcoming:1,ended:2};
 return rows.sort((a,b)=>order[a.state]-order[b.state]||a.from.localeCompare(b.from)||a.name.localeCompare(b.name,'zh-TW'));
}
function wfTrialOwnBranchSupportPanel(data,member,day){
 const rows=wfTrialOwnBranchSupport(data,member,day);
 const names={active:['approved','支援有效'],upcoming:['pending','尚未生效'],ended:['inactive','已結束']};
 return panel('我的跨店支援','<p class="muted">依選取日期 '+esc(day)+'（台灣）顯示授權狀態。以下是主管核發的支援期間，不是已排定的班次；實際工作時間請等主管發布班次。</p>'+
  (rows.length?'<ul class="wf-trial-branch-support-list">'+rows.map(x=>'<li data-wf-trial-branch-grant>'+
  '<div><strong>'+esc(x.name)+'</strong><span class="chip '+names[x.state][0]+'">'+names[x.state][1]+'</span></div>'+
  '<p class="muted">支援期間（台灣）：'+esc(x.from)+' ～ '+esc(x.until||'未設定結束日')+'</p></li>').join('')+'</ul>':
  '<p role="status">目前沒有本人的跨店支援授權。</p>'));
}
// Render the current employee's existing period ledger; do not derive another balance here.
function wfTrialOwnLeaveBalanceTable(rows){
 const hours=n=>esc(new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(n))+' 小時';
 const fields=[['label','假別'],['period','適用期間'],['granted','核定時數'],['carry','結轉時數'],
  ['approved','已核准'],['pending','待審占用'],['remaining','剩餘時數']];
 return '<p class="muted">核准後，時數從「待審占用」移到「已核准」，不會再扣一次。時數最多顯示兩位小數。</p>'+
  wfResponsiveRecordTable('我的假期額度',fields,rows.map(r=>[esc(r.label),
   esc(r.yearly_basis==='anniversary'?'到職週年制':'曆年制')+'<br>'+esc(r.starts_on)+' ～ '+esc(dayAdd(r.ends_before,-1)),
   hours(r.granted_hours),hours(r.carryover_hours),hours(r.approved_hours),hours(r.pending_hours),hours(r.remaining_hours)]));
}
// The export uses the same published week rows as the trial employee's own table.
function wfTrialOwnWeekShifts(data,member,week){
 const tenant=data?.tenant?.id;
 if(!tenant||!member?.id||member.tenant_id!==tenant||member.status!=='active')return [];
 return wfPublishedWeekShifts(data.shifts,tenant,week,member.id);
}
function wfTrialCancelledOwnWeek(data,member,week){
 const tenant=data?.tenant?.id;
 if(!tenant||!member?.id||member.tenant_id!==tenant||member.status!=='active'||!wfValidWeeklyDate(week))return [];
 const from=Date.parse(week+'T00:00:00+08:00'),to=Date.parse(dayAdd(week,7)+'T00:00:00+08:00');
 return (data.shifts||[]).filter(s=>{
  if(s.tenant_id!==tenant||s.member_id!==member.id||s.status!=='cancelled'||
     !Number.isFinite(Date.parse(s.trial_cancelled_published_at)))return false;
  const start=Date.parse(s.starts_at),end=Date.parse(s.ends_at);
  return start<end&&start<to&&end>from;
 }).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||String(a.id).localeCompare(String(b.id)));
}
function wfTrialCancelledOwnWeekPanel(data,member,week){
 const shifts=wfTrialCancelledOwnWeek(data,member,week);
 if(!shifts.length)return '';
 const branches=new Map((data.branches||[]).filter(b=>b.tenant_id===data.tenant.id).map(b=>[b.id,b.name]));
 const label='本週已取消班次';
 return panel(label,'<p class="muted">僅供核對原已發布的班次，不算有效班次。實際排班以上方已發布班表為準。</p>'+
  wfResponsiveRecordTable(label,[['start','原開始（台灣）'],['end','原結束（台灣）'],['branch','門市'],['status','狀態'],['changed','取消時間（台灣）']],
   shifts.map(s=>[esc(taiStamp(s.starts_at)),esc(taiStamp(s.ends_at)),esc(branches.get(s.branch_id)||'—'),
    status('cancelled'),esc(taiStamp(s.trial_cancelled_published_at))])));
}
function wfTrialOwnWeekCsv(data,member,week){
 const rows=wfTrialOwnWeekShifts(data,member,week);
 if(!rows.length)return null;
 const branches=new Map((data.branches||[]).filter(b=>b.tenant_id===data.tenant.id).map(b=>[b.id,b.name]));
 const fields=[['開始時間（台灣）','結束時間（台灣）','門市','班型'],
  ...rows.map(s=>[taiStamp(s.starts_at),taiStamp(s.ends_at),branches.get(s.branch_id)||'—',
   s.trial_template?wfTrialMatchingShiftTemplate(s)?.name||'':''])];
 return '\uFEFF'+fields.map(row=>row.map(reportCell).join(',')).join('\r\n');
}
function wfDownloadTrialOwnWeek(button){
 if(!wfIsEmployeeTrial()||app.busy||!button.isConnected||app.tab!=='schedule'||wfEmployeeScheduleView()!=='mine')return;
 const member=wfTrialEmployee(),week=wfEmployeeScheduleWeek();
 if(!member||button.dataset.wfTrialRosterWeek!==week||button.dataset.member!==member.id)return;
 const csv=wfTrialOwnWeekCsv(app.data,member,week);
 if(!csv)return;
 // A separate trial browser tab may already have changed this roster before storage events arrive.
 const current=wfTrialRead(),actor=wfTrialActor(current);
 if(actor?.id!==member.id||current.tenant?.id!==app.data.tenant?.id||wfTrialOwnWeekCsv(current,actor,week)!==csv){
  banner('班表剛有異動，已重新查詢。請核對後再下載。',true);void reload(true);return;
 }
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='work-trial-my-schedule-'+week+'.csv';document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// The disabled-trial return path has no active actor until the visitor confirms a choice.
function wfTrialRoleChoices(data){
 const tenant=data?.tenant?.is_demo===true&&data.tenant.id;
 if(!tenant)return [];
 const allowed=(data.members||[]).filter(m=>m.tenant_id===tenant&&m.status==='active'&&
  ['employee','manager','hr'].includes(m.role)&&typeof m.employee_code==='string'&&m.employee_code.trim());
 const counts=new Map();
 for(const m of allowed)counts.set(m.employee_code,(counts.get(m.employee_code)||0)+1);
 return allowed.filter(m=>counts.get(m.employee_code)===1);
}
function wfTrialRoleOptionMarkup(roles,selectedId){
 return roles.map(m=>'<option value="'+esc(m.employee_code)+'"'+(m.id===selectedId?' selected':'')+'>'+
  esc(m.display_name+(m.job_title?' · '+m.job_title:''))+'</option>').join('');
}
function wfRenderTrialRoleChoice(main){
 const roles=wfTrialRoleChoices(app.data);
 main.innerHTML=panel('選擇試用員工身分','<p>這裡只提供示範身分，不會登入真實帳號。先選一位在職試用員工，再進入自己的班表與紀錄。</p>'+
  (roles.length?'<form id="wfTrialChooseRole"><div class="field"><label for="wfTrialRoleChoice">在職試用員工</label>'+
   '<select id="wfTrialRoleChoice" name="employee" required><option value="" disabled selected>請選擇一位員工</option>'+
   wfTrialRoleOptionMarkup(roles,null)+'</select></div><div class="modal-actions">'+
   '<button type="submit" class="btn primary" disabled>進入試用</button></div></form>':
   '<p class="notice" role="status">目前沒有可用的試用員工，請至企業試用確認。</p>'));
}
function wfEmployeeTrialRender(){
 const me=wfTrialEmployee(),main=$('appContent');heading();
 if(app.trialEmployeeCode===''){wfRenderTrialRoleChoice(main);return;}
 if(!me){
  const selected=(app.data.members||[]).find(m=>m.tenant_id===app.tenantId&&m.employee_code===app.trialEmployeeCode);
  if(selected?.status==='inactive'&&!$('overlay').hidden)closeModal();
  main.innerHTML=selected?.status==='inactive'?panel('此試用員工已停用','<p>原始資料仍保留，這個頁面不會自動切換成其他員工。請等待企業試用管理者恢復，或回到員工入口自行選擇。</p><a class="btn" href="./?view=trial&amp;choose-role=1">返回試用員工入口</a>'):
   panel('沒有示範主管','<p>請切換企業試用版確認示範主管仍在職。</p>');
  return;
 }
 const id=me.id,ownShifts=(app.data.shifts||[]).filter(x=>x.member_id===id&&x.status==='published'),ownRequests=wfTrialOwnRequests(app.data.requests,app.tenantId,id).map(r=>wfTrialHandoffView(app.data,r)),events=(app.data.punches||[]).filter(x=>x.member_id===id).sort((a,b)=>Date.parse(b.punched_at)-Date.parse(a.punched_at));
 const shiftRows=(xs,weekStart=null)=>xs.map(x=>{
  const startDay=taiDay(x.starts_at),endDay=taiDay(x.ends_at);
  const time=taiTime(x.starts_at)+'–'+taiTime(x.ends_at)+(endDay===startDay?'':'（'+endDay+'）');
  const carry=weekStart&&startDay<weekStart?'<div class="muted" data-wf-week-carry>上週延續</div>':'';
  const instruction=x.trial_employee_instruction?wfTrialOwnShiftInstruction(app.data,me,x):'';
  return [esc(startDay)+carry,esc(branch(x.branch_id)?.name||'—'),esc(time)+(x.trial_template?wfTrialShiftTemplateLabel(x):'')+
   (instruction?'<div class="wf-trial-shift-instruction"><strong>班次說明：</strong> <span>'+esc(instruction)+'</span></div>':''),status(x.status)];
 });
 const punchRows=xs=>xs.map(x=>tr([esc(taiStamp(x.punched_at)),esc(kind(x.kind)),esc(wfPunchSourceLabel(x.source))]));
 const requestRows=xs=>xs.map(x=>{
  const reviewerId=x.reviewer_member_id||me.reports_to;
  const unrouted=x.status==='pending'&&wfTrialRoutedRequestKind(x.kind)&&!wfTrialRequestReviewer(app.data,me,x.kind,reviewerId);
  const route=unrouted?'<p class="muted">此筆目前沒有可審核的主管，請聯絡人資。</p>':'';
  const cover=x.kind==='cover';
  const existing=x.status==='pending'?'<button class="btn small" data-action="withdrawReq" data-id="'+esc(x.id)+'">撤回</button>':
   x.kind==='leave'?wfTrialOwnLeaveChangeControls(app.data,me,x):'—';
  const actions=x.kind==='overtime'?'<div class="flex">'+(x.status==='pending'?existing:'')+wfTrialOvertimeEvidenceButton(x)+'</div>':existing;
  return [esc(wfRequestTypeLabel(x)),wfRequestPeriodCell(x),wfTrialApplicantReason(x)+wfTrialCorrectionOriginHtml(wfTrialCorrectionOrigin(app.data,x))+(cover?'<p class="muted">代班人：'+personLabel(x.target_member_id)+'</p>':''),personLabel(reviewerId)+route,cover?wfTrialCoverStatus(x):wfTrialHandoffStatus(x),actions];
 });
 const shortcut=(tab,label)=>'<button type="button" class="btn" data-employee-trial-tab="'+tab+'">'+label+'</button>';
 if(app.tab==='overview'){
  const todays=wfMiniTodayShifts(ownShifts,me,app.tenantId,today());
  $('pageDescription').textContent='查看自己的班表、打卡及申請進度。';
  main.innerHTML='<div class="panel"><h2>'+esc(me.display_name)+'，你好</h2><p class="muted">'+esc(app.data.tenant?.name||'示範企業')+' · '+esc(branch(me.branch_id)?.name||'—')+' · '+esc(me.job_title||'主管')+'</p><p>上級主管：'+personLabel(me.reports_to)+'　｜　直屬人員：'+(app.data.members||[]).filter(m=>m.reports_to===me.id&&m.status==='active').length+' 人</p><div class="flex">'+shortcut('punch','立即打卡')+shortcut('schedule','查看我的班表')+shortcut('requests','請假與差勤')+(manager()?shortcut('approvals','審核下屬申請'):'')+'</div><div class="field" style="margin-top:14px;max-width:320px"><label for="wfTrialRole">切換示範員工身分</label><select id="wfTrialRole">'+wfTrialRoleOptionMarkup(wfTrialRoleChoices(app.data),id)+'</select></div></div><div class="cards">'+stat('今日班次',todays.length)+wfTrialAvailabilityOverviewTile('本人待審申請',ownRequests.filter(r=>r.status==='pending').length,wfTrialAvailabilityRowsForActor(app.data,me,false,'pending'),'own')+wfTrialAvailabilityOverviewTile('待我審核',wfTrialReviewLists(app.data,me).pending.length,wfTrialAvailabilityRowsForActor(app.data,me,true,'pending'),'review')+stat('最近打卡',events[0]?kind(events[0].kind):'尚未打卡')+'</div>'+panel('今日班表',table(['日期','門市','班次','狀態'],shiftRows(todays).map(tr)))+panel('最近打卡',table(['時間','類型','來源'],punchRows(events.slice(0,5))));
 }else if(app.tab==='punch'){punch();}
 else if(app.tab==='schedule'){
  if(wfEmployeeScheduleView()==='org'){wfRenderSharedSchedule();return;}
  const mon=wfEmployeeScheduleWeek(),date=wfSharedWeekFromDate(app.date)?app.date:mon,end=dayAdd(mon,6);
  const weekRows=wfTrialOwnWeekShifts(app.data,me,mon);
  const handoffs=ownRequests.filter(x=>['swap','cover'].includes(x.kind));
  const download='<button type="button" class="btn small" data-wf-trial-roster-week="'+esc(mon)+'" data-member="'+esc(id)+
   '" '+(weekRows.length?'':'disabled')+'>下載本週班表 CSV</button>';
  main.innerHTML=wfEmployeeScheduleTabs()+panel('我的班表','<div class="toolbar"><div class="field"><label>查看日期</label><input id="weekPicker" type="date" value="'+esc(date)+'"></div><button class="btn" data-action="prevWeek">上一週</button><button class="btn" data-action="todayWeek">本週</button><button class="btn" data-action="nextWeek">下一週</button>'+download+'</div><p class="muted">'+esc(mon+' ～ '+end)+'</p>'+wfResponsiveRecordTable('我的班表',[['date','日期'],['branch','門市'],['time','班次'],['status','狀態']],shiftRows(weekRows,mon)))+wfTrialCancelledOwnWeekPanel(app.data,me,mon)+wfTrialOwnBranchSupportPanel(app.data,me,date)+wfTrialAvailabilityPanel(app.data,me,false)+panel('換班／代班申請',wfResponsiveRecordTable('換班／代班申請',wfTrialApplicantFields,requestRows(handoffs),{view:'own',rows:handoffs}),'<div class="flex"><button class="btn" data-extra="newSwap">提出換班申請</button> <button type="button" class="btn" data-wf-new-cover>提出代班申請</button></div>')+wfTrialCoverIncoming(app.data,id);
 }else if(app.tab==='requests'){
  $('pageActions').innerHTML=requestShortcutButtons();
  const balances=app.data.leaveBalances?.[id]||[];
  const history=wfTrialRequestHistory(ownRequests,app.requestFilter);
  main.innerHTML=panel('我的申請紀錄',wfHistoryKindButtons(history.selected,history.counts,true)+
   wfResponsiveRecordTable('我的申請紀錄',wfTrialApplicantFields,requestRows(history.rows)))+panel('我的假期額度',wfTrialOwnLeaveBalanceTable(balances))+
   wfTrialLeaveCancelPanel(app.data,me,false)+wfTrialLeaveAmendmentPanel(app.data,me,false);
 main.insertAdjacentHTML('beforeend',wfTrialSwapConsentPanel(id));
 }else if(app.tab==='approvals'){wfTrialReviewQueue();
 }else if(app.tab==='inbox'){
  showInbox();
 }else if(app.tab==='reports'){reports();}
 else if(app.tab==='anomalies'){
  renderAttendanceCases();
 }else if(app.tab==='line'){
  wfRenderLinePage();
 }
}
function wfSwitchTrialEmployee(code){
 wfTrialReviewView='pending';wfTrialReviewReceipt=null;app.trialEmployeeCode=code;app.focusMember='';app.requestFilter='all';wfWeeklyReport=null;wfWeeklyRequest=null;wfTrialWeeklyAttempt=null;wfSharedScheduleResult=null;wfEmployeeScheduleChoice=null;closeModal();setTab('overview');banner('已切換試用員工身分');
}
document.addEventListener('change',e=>{
 if(!wfIsEmployeeTrial()||app.busy)return;
 const code=e.target.value;
 if(e.target.id==='wfTrialRoleChoice'&&app.trialEmployeeCode===''){
  const form=e.target.closest('#wfTrialChooseRole');
  if(form)form.querySelector('button[type="submit"]').disabled=!wfTrialRoleChoices(app.data).some(m=>m.employee_code===code);
 }else if(e.target.id==='wfTrialRole'&&app.trialEmployeeCode!==''&&wfTrialActor(app.data,code))wfSwitchTrialEmployee(code);
});
$('appContent').addEventListener('submit',e=>{
 const form=e.target;
 if(form.id!=='wfTrialChooseRole')return;
 e.preventDefault();
 if(!wfIsEmployeeTrial()||app.trialEmployeeCode!==''||app.busy||!form.isConnected)return;
 const code=new FormData(form).get('employee'),chosen=wfTrialRoleChoices(app.data).find(m=>m.employee_code===code);
 const current=wfTrialRead(),member=wfTrialRoleChoices(current).find(m=>m.employee_code===code);
 if(!chosen||!member||member.id!==chosen.id||current.tenant?.id!==app.tenantId){
  banner('試用員工已變更，請重新選擇。',true);void reload(true);return;
 }
 app.data=current;wfSwitchTrialEmployee(code);void reload(true);
});
document.addEventListener('click',e=>{
 if(!wfIsEmployeeTrial())return;
 const receipt=e.target.closest('#appContent [data-wf-trial-review-receipt]');
 if(receipt){
  try{wfOpenTrialReviewReceipt(receipt);}
  catch(error){banner(error.message,true);}
  return;
 }
 const overtimeEvidence=e.target.closest('#appContent [data-wf-overtime-evidence]');
 if(overtimeEvidence){
  try{wfOpenTrialOvertimeEvidence(overtimeEvidence.dataset.wfOvertimeEvidence);}
  catch(error){banner(error.message,true);}
  return;
 }
 const openPlan=e.target.closest('#appContent [data-wf-trial-report-plan-day]');
 if(openPlan){wfTrialOpenReportPlan(openPlan.dataset.wfTrialReportPlanDay);return;}
 const jumpPlan=e.target.closest('#overlay [data-wf-trial-report-plan-jump]');
 if(jumpPlan){wfTrialOpenReportPlan(jumpPlan.dataset.wfTrialReportPlanJump,true);return;}
 const cover=e.target.closest('[data-wf-new-cover],[data-wf-cover-respond]');
 if(cover&&app.tab==='schedule'&&cover.closest('#appContent')){
  if(cover.hasAttribute('data-wf-new-cover')){try{wfShowTrialCover();}catch(error){banner(error.message,true);}}
  else{
   const accepted=cover.dataset.wfCoverRespond==='yes';
   if(confirm(accepted?'同意代班？主管核准前，班表不會更新。':'確定拒絕代班邀請？'))
    void action('trial_cover_respond',{id:cover.dataset.id,accepted}).catch(error=>banner(error.message,true));
  }
  return;
 }
 const download=e.target.closest('[data-wf-trial-roster-week]');
 if(download){wfDownloadTrialOwnWeek(download);return;}
 const button=e.target.closest('[data-wf-trial-review-view]');
 if(button&&app.tab==='approvals'&&manager()&&!app.busy){
  const key=button.dataset.wfTrialReviewView;
  if(!Object.hasOwn(wfTrialReviewViewNames,key))return;
  wfTrialReviewView=key;render();
  $('appContent').querySelector('[data-wf-trial-review-view="'+key+'"]')?.focus({preventScroll:true});
 }
});
document.addEventListener('click',e=>{
 if(!wfIsEmployeeTrial())return;
 const tab=e.target.closest('[data-employee-trial-tab]');if(!tab)return;
 const target=tab.dataset.employeeTrialTab,availability=tab.dataset.wfTrialAvailabilityLink;
 if(target==='schedule')wfSelectEmployeeSchedule('mine');
 setTab(target);
 if((availability==='own'&&target==='schedule')||(availability==='review'&&target==='approvals')){
  const section=$('appContent').querySelector('[data-wf-trial-availability-panel="'+availability+'"]');
  if(section){section.focus({preventScroll:true});section.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});}
 }
});
// Keep read-only schedule tabs available without offering write operations.
const wfOrgPermissionRender=render;
render=function(){wfOrgPermissionRender();if(app.tab==='schedule'&&app.mode==='real'&&role()==='manager'&&!wfCanEditSchedule()){document.querySelectorAll('[data-action="newShift"],[data-action="newTemplate"],[data-action="copyWeek"],[data-action="newRequirement"],[data-action="cancelShift"],[data-action="publishShift"],[data-extra="moveShift"],[data-extra="autoPreview"],[data-extra="autoCommit"],[data-extra="batchPublishDrafts"]').forEach(b=>b.remove());document.querySelectorAll('.shift-card[draggable]').forEach(x=>x.removeAttribute('draggable'));}};
// Direct desktop/mobile employee links are parsed without LINE SDK or QR requirements.
if(wfEmployeeMode){wfMiniOpenRequestedTab();if(!wfEmployeeTrial&&!app.token&&!sessionStorage.getItem('wm_org_pending_invite')&&!location.hash.includes('invite='))showAuth();}

/* Separate admin entry and explicit authentication. */
if(wfWebExplicit){
 const requested=wfWebQuery.get('tab');
 if(wfWebTrial&&requested&&Object.prototype.hasOwnProperty.call(TABS,requested))setTab(requested);
 if(!app.token&&!wfWebDeepLink&&['login','register'].includes(wfWebView)){
  showAuth();if(wfWebView==='register')authTab(true);
 }
}

document.addEventListener('change',e=>{
 if(!wfAdminMode||app.mode!=='demo'||app.tab!=='schedule'||!['wfTrialAvailabilityDay','wfTrialAvailabilityMember'].includes(e.target.id))return;
 const control=e.target.id,key=control==='wfTrialAvailabilityDay'?'day':'member',value=e.target.value;
 if(key==='day'&&value&&!wfValidWeeklyDate(value))return;
 wfTrialStaffAvailabilityFilter={...wfTrialStaffAvailabilityCriteria(),[key]:value};
 render();$(control)?.focus({preventScroll:true});
});
document.addEventListener('click',e=>{
 if(!wfAdminMode||app.mode!=='demo'||app.tab!=='schedule'||!e.target.closest('[data-wf-trial-availability-clear]'))return;
 wfTrialStaffAvailabilityFilter=null;
 render();$('wfTrialAvailabilityDay')?.focus({preventScroll:true});
});

// Single adapter for the public trial and the signed-in employee report. It never returns a login token.
// Freshly authorize by native workspace identity whenever a read, export or local trial entry is requested.
function wfCompContext(){
 if(app.tab!=='reports'||!app.data||!['real','demo'].includes(app.mode))return null;
 const trial=app.mode==='demo',tenant=app.tenantId,people=(app.data.members||[]).filter(m=>m.tenant_id===tenant&&m.id&&m.employee_code);
 const actor=trial?(wfAdminMode?people.find(m=>m.role==='owner'):wfTrialActor(app.data)):wfMyMember();
 if(!actor||actor.tenant_id!==tenant||actor.status!=='active'||(!trial&&(!app.token||actor.user_id!==app.user?.id)))return null;
 const admin=wfAdminMode&&['owner','hr'].includes(actor.role);
 const list=(admin?people:people.filter(m=>m.id===actor.id)).map(m=>({id:m.id,code:m.employee_code,name:m.display_name,active:m.status==='active'}));
 if(!list.length||new Set(list.map(m=>m.id)).size!==list.length||new Set(list.map(m=>m.code)).size!==list.length)return null;
 return {scope:[wfWorkspaceScope(),actor.id,actor.role,wfAdminMode,today()].join('|'),tenant,trial,admin,person:actor.id,date:today(),people:list};
}
function wfCompCheck(scope,id){
 const c=wfCompContext();if(!c||c.scope!==scope||id&&!c.people.some(x=>x.id===id))throw Error('企業、月份或員工已變動，請重新讀取補休帳本。');return c;
}
function wfTrialCompSources(d,c,id){
 if(!c.admin||!c.trial)return [];
 const person=d.members.find(m=>m.tenant_id===c.tenant&&m.id===id&&m.status==='active');if(!person)return [];
 const credits=(d.compTimeLedger||[]).filter(x=>x.tenant_id===c.tenant&&x.member_id===id&&x.entry_type==='accrual');
 return d.requests.filter(r=>r.tenant_id===c.tenant&&r.member_id===id&&r.kind==='overtime'&&r.status==='approved').flatMap(request=>{
  const proof=wfTrialOvertimeEvidence(d,{request,applicant:person,tenant:c.tenant});
  if(proof.kind!=='compared'||proof.overlap<=0)return [];
  // A single actual span cannot fund two overlapping approved requests through this flow.
  const used=credits.filter(x=>x.source_request_id===request.id);
  if(used.some(x=>x.source_from!==request.starts_at||x.source_until!==request.ends_at||!Number.isFinite(Number(x.hours))||Number(x.hours)<=0))return [];
  const remaining=Math.floor(proof.overlap)-Math.round(used.reduce((n,x)=>n+Number(x.hours)*60,0));
  const overlap=credits.some(x=>x.source_request_id!==request.id&&
     x.source_from&&x.source_until&&Date.parse(x.source_from)<Date.parse(request.ends_at)&&Date.parse(request.starts_at)<Date.parse(x.source_until));
  return overlap||remaining<30?[]:[{id:request.id,from:request.starts_at,to:request.ends_at,minutes:remaining,observed:Math.floor(proof.overlap)}];
 });
}
async function wfLoadCompAccount(scope,id){
 const c=wfCompCheck(scope,id),check=()=>wfCompCheck(scope,id);
 if(c.trial){const d=wfTrialRead();return {records:(d.compTimeLedger||[]).filter(x=>x.tenant_id===c.tenant&&x.member_id===id),sources:wfTrialCompSources(d,c,id)};}
 const verify=async()=>{
  check();const rows=await query('wm_members',new URLSearchParams({select:'id,tenant_id,user_id,role,status',tenant_id:'eq.'+c.tenant,user_id:'eq.'+app.user.id,status:'eq.active',limit:'2'}).toString());
  check();if(rows.length!==1||rows[0].id!==c.person||rows[0].tenant_id!==c.tenant||rows[0].user_id!==app.user.id||rows[0].role!==role()||rows[0].status!=='active')throw Error('目前企業身分尚未核對，未讀取補休。');
 };
 await verify();const records=await wfReadTenantKeyset('wm_comp_time_ledger',{select:'id,tenant_id,member_id,entry_type,hours,source_request_id,effective_date,expires_on,created_at',
  member_id:'eq.'+id},c.tenant,check,'該員工補休帳本');
 await verify();if(records.some(r=>r.member_id!==id))throw Error('補休來源不符，未顯示或匯出。');
 return {records,sources:[]};
}
async function wfSaveCompTrial(scope,id,input){
 const {compTimeAccount}=await import('./prd-modules.mjs'),c=wfCompCheck(scope,id);
 if(!c.trial||!c.admin||!c.people.find(p=>p.id===id)?.active)throw Error('只有企業公開試用可在此登錄。');
 const d=wfTrialRead(),records=d.compTimeLedger||[],account=compTimeAccount(records.filter(x=>x.tenant_id===c.tenant&&x.member_id===id),c.tenant,id,c.date);
 const h=Number(input.hours),kind=input.kind,note=String(input.note||'').trim();
 if(!Number.isFinite(h)||h<=0||h>24||!Number.isInteger(h*2)||!['accrual','usage','payout_transfer'].includes(kind)||!note||note.length>120)throw Error('請填寫原因，時數須為 0.5 至 24 小時（每 0.5 小時）。');
 let source=null;
 if(kind==='accrual'){
  source=wfTrialCompSources(d,c,id).find(r=>r.id===input.source);
  if(!source||!input.confirmed||h*60>source.minutes)throw Error('請核對本人核准且有原卡的加班、確認補休選擇，並勿超過實際時數。');
 }else if(account.available===null||h>account.available)throw Error('這位員工的已確認補休餘額不足，未登錄。');
 const item={id:crypto.randomUUID(),tenant_id:c.tenant,member_id:id,entry_type:kind,hours:h,effective_date:c.date,
  created_by:c.person,created_at:new Date().toISOString(),note,...(source?{source_request_id:source.id,source_from:source.from,source_until:source.to}:{})};
 d.compTimeLedger=[...records,item];wfTrialPersist(d);
 let saved;try{saved=JSON.parse(localStorage.getItem(wfTrialKey));}catch{}
 if(!saved||saved.tenant?.id!==c.tenant||!(saved.compTimeLedger||[]).some(x=>x.id===item.id&&x.member_id===id))throw Error('瀏覽器未能確認保存，請重讀此帳本，不要直接重送。');
 return item.id;
}
document.addEventListener('wm-comp-account-source',event=>{
 if(typeof event.detail?.receive==='function')event.detail.receive({context:wfCompContext,load:wfLoadCompAccount,record:wfSaveCompTrial});
});
