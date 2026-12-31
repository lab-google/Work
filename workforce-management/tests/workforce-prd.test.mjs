import './workforce-attendance-scope.test.mjs';
import './workforce-request-duration.test.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const migration=name=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');

test('Latest Work GPS migration rejects spoofable accuracy and preserves punch idempotency',()=>{
 const sql=migration('20261117151000_workforce_gps_accuracy_guard.sql');
 assert.match(sql,/p_accuracy > 100/);
 assert.match(sql,/least\(p_accuracy,30\)/);
 assert.match(sql,/v_row\.member_id is distinct from p_member/);
 assert.match(src,/gpsRequired/);
 assert.match(src,/payload\.accuracy>100/);
 assert.match(src,/補卡申請/);
});

test('Workforce client remains syntactically valid and contains only publishable key',()=>{
 assert.doesNotThrow(()=>new vm.Script(src));
 assert.match(src,/sb_publishable_/);
 assert.doesNotMatch(src,/sb_secret_[A-Za-z0-9]|service_role\s*[:=]\s*['"]/);
});
test('public demo is local while authenticated server routes remain available',()=>{
 for(const marker of ['const DEMO_ID=','wfTrialSeed','wfTrialPersist','wm_clock','wm_submit_request','wm_decide_request',
  'function schedule()','function punch()','function employees()','function reports()'])assert.ok(src.includes(marker),marker);
});
test('extended HR PRD UI is wired to real server actions',()=>{
 for(const marker of ['wm_create_invite','wm_accept_invite','wm_import_employees','wm_copy_week',
  'wm_insert_draft_schedule','wm_create_swap','wm_consent_swap','wm_review_swap',
  'wm_month_report','wm_close_month','wm_adjust_closed_month','wm_withdraw_request',
  'TABS.inbox','TABS.periods','newDepartment','newAvailability','newRequirement','newTemplate',
  'csvRows','proposeWorkforceWeek','newAdjustment'])assert.ok(src.includes(marker),marker);
});
test('auto schedule makes fair, nonoverlapping Monday suggestions',()=>{
 const start=src.indexOf('function wfAutoWeekWindows(');
 const end=src.indexOf('const wfAutoMaxRows=',start);
 assert.ok(start>0&&end>start);
 const ca=src.indexOf('function wfPublishedCoverageSlices('),cb=src.indexOf('async function wfReadTenantKeyset(',ca);
 const body=src.slice(ca,cb)+src.slice(start,end);
 const dayAdd=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
 const taiDay=s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));
 const data={date:'2026-11-09',data:{
  members:[{id:'one',branch_id:'branch',employee_code:'001',status:'active'},
   {id:'two',branch_id:'branch',employee_code:'002',status:'active'}],
  requirements:[{branch_id:'branch',weekday:1,starts_local:'09:00:00',ends_local:'17:00:00',needed:2}],
  shifts:[],requests:[],availability:[]}};
 const result=new Function('app','dayAdd','taiDay',body+';return proposeWorkforceWeek();')(data,dayAdd,taiDay);
 assert.equal(result.suggestions.length,2);
 assert.equal(result.gaps.length,0);
 assert.notEqual(result.suggestions[0].member_id,result.suggestions[1].member_id);
 assert.equal(result.suggestions[0].starts_at,'2026-11-09T01:00:00.000Z');
});
// Run the shipped planner with the same unique-person interval calculation as the coverage report.
function relayPlan(spec){
 const a=src.indexOf('function wfAutoWeekWindows('),b=src.indexOf('const wfAutoMaxRows=',a);
 const x=src.indexOf('function wfPublishedCoverageSlices('),y=src.indexOf('async function wfReadTenantKeyset(',x);
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const stamp=(d,t)=>d+'T'+t+':00+08:00',day='2026-11-09';
 const side=(v)=>stamp(v[0]==='+'?dayAdd(day,1):day,v.replace(/^\+/, ''));
 const rows=(xs)=>xs.map(([member_id,s,e,status='published',branch_id='branch'])=>({member_id,branch_id,status,starts_at:side(s),ends_at:side(e)}));
 const data={mode:'real',date:day,data:{members:['A','B','C','D'].map(id=>({id,branch_id:'branch',status:'active',employee_code:id})),
  requirements:[{branch_id:'branch',weekday:1,starts_local:spec.start||'09:00',ends_local:spec.end||'17:00',needed:spec.needed||1}],
  shifts:rows(spec.shifts),requests:rows(spec.leaves||[]).map(r=>({...r,kind:'leave'})),availability:[]}};
 return new Function('app','dayAdd','taiDay',src.slice(x,y)+src.slice(a,b)+';return proposeWorkforceWeek();')(data,dayAdd,iso=>new Date(Date.parse(iso)+28800000).toISOString().slice(0,10)).suggestions.length;
}
for(const [what,expected,spec] of [
 ['two employees hand over without a gap',0,{shifts:[['A','09:00','13:00'],['B','13:00','17:00']]}],
 ['one minute without coverage still needs a person',1,{shifts:[['A','09:00','12:59'],['B','13:00','17:00']]}],
 ['one person with two simultaneous rows is not two workers',1,{needed:2,shifts:[['A','09:00','17:00'],['A','09:00','17:00','draft']]}],
 ['approved leave removes only the covered employee for its duration',1,{shifts:[['A','09:00','17:00']],leaves:[['A','11:00','12:00','approved']]}],
 ['a cancelled shift and another branch do not fill the relay',1,{shifts:[['A','09:00','13:00'],['B','13:00','17:00','cancelled'],['C','13:00','17:00','published','other']]}],
 ['the handover can cross Taiwan midnight',0,{start:'22:00',end:'06:00',shifts:[['A','22:00','+00:00'],['B','+00:00','+06:00','draft']]}],
])test('automatic staffing coverage: '+what,()=>assert.equal(relayPlan(spec),expected));
test('CSV parser supports Chinese headers, quoted commas and branch lookup',()=>{
 const start=src.indexOf('const WF_EMPLOYMENT_TYPES='),end=src.indexOf('function downloadCsv(){',start);
 assert.ok(start>0&&end>start);
 const fn=new Function('app',src.slice(start,end)+';return csvRows;')({
  mode:'demo',data:{branches:[{id:'b1',name:'台北,中山店'}]}});
 const {rows,issues}=fn('員工編號,姓名,分店,角色,聘僱類型\nCSV003,"王,小明","台北,中山店",員工,兼職\n');
 assert.equal(issues.length,0);
 assert.equal(rows.length,1);
 assert.equal(rows[0].name,'王,小明');
 assert.equal(rows[0].branch_id,'b1');
 assert.equal(rows[0].employment_type,'part_time');
});
test('all critical database RPCs and tenant RLS guards are versioned',()=>{
 const base=migration('20261104_workforce_prd_departments_invitations_inbox.sql');
 const swap=migration('20261104_workforce_prd_shift_swap_approval.sql');
 const monthly=migration('20261104_workforce_prd_monthly_reports_corrections.sql');
 const gps=migration('20261104_workforce_prd_gps_punch_guard.sql');
 const importSql=migration('20261104_workforce_prd_bulk_employee_import.sql');
 for(const fragment of ['wm_create_invite','wm_accept_invite','wm_notifications',
  'wm_departments','wm_staffing_requirements','wm_private.is_owner'])assert.ok(base.includes(fragment),fragment);
 for(const fragment of ['wm_create_swap','wm_consent_swap','wm_review_swap','wm_shift_revisions','target_accepted_at'])assert.ok(swap.includes(fragment),fragment);
 for(const fragment of ['wm_month_report','wm_close_month','wm_adjust_closed_month','wm_attendance_adjustments'])assert.ok(monthly.includes(fragment),fragment);
 for(const fragment of ['wm_punch_validate','v_branch.gps_required','same']){if(fragment!=='same')assert.ok(gps.includes(fragment),fragment);}
 assert.match(importSql,/on conflict\(tenant_id,employee_code\) do nothing/);
 assert.match(swap,/private\.can_manage|wm_private\.can_manage/);
});


test('HR-LVE policy version and reserved balances cannot be approved without required stages',()=>{
 const policy=migration('20261104_workforce_prd_leave_policy_versions.sql');
 const ledger=migration('20261104_workforce_prd_leave_pending_ledger.sql');
 const stages=migration('20261104_workforce_prd_request_approval_stages.sql');
 const decision=migration('20261104_workforce_prd_approval_policy_balances.sql');
 const demo=migration('20261104_workforce_prd_demo_leave_api.sql');
 for(const term of ['wm_leave_policies','effective_from','yearly_basis','balance_required',
 'approval_levels','wm_save_leave_policy','wm_grant_leave_hours'])assert.ok(policy.includes(term),term);
 for(const term of ['wm_private.leave_balance_core','pending_hours','remaining_hours',
 'wm_leave_request_guard','wm_leave_balances'])assert.ok(ledger.includes(term),term);
 for(const term of ['wm_request_approval_steps','wm_review_request_step','wm_leave_final_approval_guard',
 'wm_request_step_status','leave_policy_id','不同主管'])assert.ok(stages.includes(term),term);
 assert.match(decision,/wm_private\.leave_balance_core/);
 assert.match(demo,/98d3505c-cbe6-46ed-a95a-13672e6d98f4/);
 assert.match(src,/case 'leave_policy':/);
 assert.match(src,/case 'leave_grant':/);
 assert.doesNotMatch(src,/\/rpc\/wm_demo_leave_api/);
 assert.match(src,/wm_save_leave_policy/);
 assert.match(src,/wm_review_request_step/);
 assert.match(src,/showLeavePolicyForm/);
 assert.match(src,/showLeaveGrantForm/);
 assert.match(src,/pending_hours/);
});
test('HR-ORG sensitive wage columns are isolated from ordinary employee REST reads',()=>{
 const sql=migration('20261104_workforce_prd_private_wages.sql');
 assert.match(sql,/REVOKE SELECT ON TABLE public\.wm_members FROM authenticated/);
 assert.match(sql,/GRANT SELECT \(id,tenant_id,branch_id,user_id/);
 assert.doesNotMatch(sql,/GRANT SELECT \([^)]*hourly_rate/);
 assert.match(sql,/wm_staff_wages/);
 assert.match(src,/wm_staff_wages/);
 assert.match(src,/x\.tenant_id===app\.tenantId&&x\.user_id===app\.user\?\.id/);
});
function leavePolicyFormFixture(){
 const app={mode:'real',token:'synthetic',tenantId:'test-tenant',data:{leavePolicies:[]}};
 let scope='test-tenant|user-a|0';
 const fields={starts_at:{value:'2026-12-05T23:59'},ends_at:{value:'2026-12-06T03:00'},
  leave_kind:{value:'annual',innerHTML:''},reason:{value:'synthetic note'}};
 const status={textContent:''},form={elements:fields,querySelector:()=>status};
 const env=vm.createContext({app,esc:String,wfWorkspaceScope:()=>scope});
 const part=(start,end)=>{
  const a=src.indexOf(start),b=src.indexOf(end,a+start.length);assert.ok(a>0&&b>a);return src.slice(a,b);
 };
 vm.runInContext(part('function taiDay(','function status(')+
  part('const wfBuiltinLeaveChoices=',"function showRequest("),env);
 env.fixtureForm=form;
 vm.runInContext('wfRequestFormScopes.set(fixtureForm,wfWorkspaceScope());',env);
 const policy=(kind,day,label,is_active,tenant=app.tenantId)=>({tenant_id:tenant,leave_kind:kind,effective_from:day,label,is_active});
 return {env,app,fields,form,status,policy,changeScope:()=>{scope='test-tenant|user-b|1';}};
}
test('leave form uses the latest effective version at the selected Taipei start day, preserving still-valid content',()=>{
 const f=leavePolicyFormFixture();
 f.app.data.leavePolicies=[
  f.policy('annual','2026-12-01','舊特休',true),f.policy('annual','2026-12-06','新特休',true),
  f.policy('retired','2026-12-06','已停用假別',false),f.policy('retired','2026-12-01','舊排休',true),
  f.policy('new_kind','2026-12-06','新假別',true)
 ];
 f.env.wfRefreshLeavePolicyChoices(f.form);assert.match(f.fields.leave_kind.innerHTML,/舊特休.*舊排休/);
 f.fields.starts_at.value='2026-12-06T00:00';f.env.wfRefreshLeavePolicyChoices(f.form);
 const html=f.fields.leave_kind.innerHTML;
 assert.match(html,/新特休.*新假別/);assert.doesNotMatch(html,/舊特休|舊排休/);
 assert.equal(f.fields.leave_kind.value,'annual');
 assert.equal(f.fields.ends_at.value,'2026-12-06T03:00');assert.equal(f.fields.reason.value,'synthetic note');
 assert.match(f.status.textContent,/2026-12-06/);
 f.env.wfCheckLeavePolicyChoice(f.form,f.fields.starts_at.value,'new_kind');
 assert.throws(()=>f.env.wfCheckLeavePolicyChoice(f.form,f.fields.starts_at.value,'retired'),/選擇有效假別/);
 // The preloaded default still uses today's Taipei date; the period lookup explicitly uses its selected date.
 assert.match(src,/const balanceOn=today\(\);[\s\S]*?p_on:balanceOn[\s\S]*?data\.leaveBalanceOn=balanceOn/);
 assert.match(src,/rpc\/wm_leave_balances','POST',\s*\{p_tenant:tenant,p_member:id,p_on:on\}/);
});
test('a disappearing selection is cleared rather than silently replaced, and missing history has precise legacy defaults',()=>{
 const f=leavePolicyFormFixture();
 assert.deepEqual(Array.from(f.env.wfLeavePolicyOptions('2026-12-06'),x=>x[0]),['annual','sick','personal','other']);
 f.app.data.leavePolicies=[f.policy('annual','2026-12-06','停用特休',false),f.policy('custom','2026-12-07','明日新別',true)];
 f.fields.starts_at.value='2026-12-06T09:00';
 f.env.wfRefreshLeavePolicyChoices(f.form);assert.equal(f.fields.leave_kind.value,'');
 assert.doesNotMatch(f.fields.leave_kind.innerHTML,/value="annual"|明日新別/);
 assert.match(f.fields.leave_kind.innerHTML,/value="sick"/);
 f.app.data.leavePolicies=['annual','sick','personal','other'].map(k=>f.policy(k,'2026-12-06','停用',false));
 f.env.wfRefreshLeavePolicyChoices(f.form);assert.match(f.fields.leave_kind.innerHTML,/沒有可選假別/);
});
test('malformed dates, wrong-tenant data and stale signed form scope fail closed',()=>{
 const f=leavePolicyFormFixture();
 for(const v of ['', '2026-02-30T09:00','2026-12-01T24:00','2026-12-01 09:00'])
  assert.equal(f.env.wfLeaveStartDay(v),'');
 f.app.data.leavePolicies=[f.policy('annual','2026-12-01','foreign',true,'other-tenant')];
 assert.equal(f.env.wfLeavePolicyOptions('2026-12-06').length,0);
 f.app.data.leavePolicies=[];
 f.changeScope();f.env.wfRefreshLeavePolicyChoices(f.form);
 assert.equal(f.fields.leave_kind.value,'');assert.match(f.status.textContent,/登入已變更/);
 assert.throws(()=>f.env.wfCheckLeavePolicyChoice(f.form,'2026-12-06T09:00','annual'),/登入已變更/);
});


test('HR-ATT-05 missing punch, late and early cases are tenant-scoped and immutable',()=>{
 const sql=migration('20261104_workforce_prd_attendance_anomalies.sql');
 for(const term of ['wm_attendance_anomalies','wm_private.scan_attendance_core',
  "missing_in","missing_out","late","early","wm_demo_attendance_api",
  "status='approved'","UNIQUE(tenant_id,shift_id,kind)"])assert.ok(sql.includes(term),term);
 assert.match(sql,/wm_private\.member_visible\(tenant_id,member_id\)/);
 assert.match(src,/TABS\.anomalies/);
 assert.match(src,/wfTrialSave/);
 assert.doesNotMatch(src,/\/rpc\/wm_demo_attendance_api/);
 assert.match(src,/wm_resolve_attendance_anomaly/);
 assert.match(src,/renderAttendanceCases/);
});

test('HR-LVE-07 private evidence requires per-request authorization, verified storage object and approval gate',()=>{
 const sql=migration('20261104_workforce_prd_private_evidence_bucket.sql');
 const guards=migration('20261104_workforce_prd_evidence_approval_guard.sql');
 for(const term of ['wm-private-evidence','5242880','image/jpeg','image/png','application/pdf',
   'wm_request_documents','wm_private.can_access_evidence','wm_request_evidence_storage_download',
   'wm_request_evidence_storage_upload','wm_request_evidence_guard'])assert.ok(sql.includes(term),term);
 assert.match(sql,/FOR INSERT TO authenticated/);
 assert.match(sql,/FOR SELECT TO authenticated/);
 assert.match(sql,/r.status='pending'/);
 assert.match(sql,/wm_private\.can_manage\(r\.tenant_id\)/);
 assert.match(guards,/JOIN storage\.objects o/);
 assert.match(guards,/此假別需要上傳證明附件後才能核准/);
 assert.match(src,/wm_request_documents/);
 assert.match(src,/\/storage\/v1\/object\/wm-private-evidence\//);
 assert.match(src,/\/storage\/v1\/object\/authenticated\/wm-private-evidence\//);
 assert.match(src,/app\.mode!=='real'/);
});

test('all employee app enhancements preserve the same static Github Pages app and backend',()=>{
 assert.match(src,/const API='https:\/\/unapiwajmgqqtdkixaab\.supabase\.co'/);
 assert.match(src,/const DEMO_ID='98d3505c-cbe6-46ed-a95a-13672e6d98f4'/);
 const open=src.match(/function openModal\(/g)||[];
 assert.equal(open.length,1);
 assert.doesNotThrow(()=>new vm.Script(src));
});



test('HR-SCH-05 tenant-defined hour/rest and cross-store permissions protect real shifts',()=>{
 const limits=migration('20261105_workforce_company_schedule_rules.sql');
 const assignment=migration('20261105_workforce_cross_branch_assignments.sql');
 const demo=migration('20261105_workforce_demo_company_schedule_rules.sql');
 for(const marker of ['wm_schedule_rules','min_rest_minutes','max_shift_minutes',
  'max_week_minutes','guard_shift_overlap'])assert.ok(limits.includes(marker),marker);
 for(const marker of ['wm_member_branches','wm_assign_branch','cross_branch_assigned',
  '員工未獲授權跨店'])assert.ok(assignment.includes(marker),marker);
 assert.match(demo,/98d3505c-cbe6-46ed-a95a-13672e6d98f4/);
 assert.match(src,/showScheduleRulesForm/);
 assert.match(src,/showBranchSupportForm/);
});
test('Attendance has one direct punch flow, retaining historical source labels',()=>{
 assert.match(src,/function punch\(/);
 assert.match(src,/function clockPunch\(/);
 assert.match(src,/function wfPunchCoordinates\(/);
 assert.doesNotMatch(src,/TABS\.qr|wm_issue_qr|wm_clock_qr|data-qr-action|qr_setting'/);
 assert.match(src,/掃描門市 QR 碼/);
});
test('HR-RPT personal attendance report excludes breaks across Taiwan midnight',()=>{
 const start=src.indexOf('function attendanceRows(');
 const end=src.indexOf('async function runAttendanceDetail(',start);
 assert.ok(start>0&&end>start);
 const taiDay=s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));
 const taiStamp=s=>String(s);
 const person=id=>id==='u1'?{employee_code:'EM001',display_name:'虛構員工',
  branch_id:'b1',department_id:'d1'}:null;
 const parse=new Function('taiDay','taiStamp','person',
  src.slice(start,end)+';return attendanceRows;')(taiDay,taiStamp,person);
 const punch=(kind,at)=>({member_id:'u1',kind,punched_at:at});
 const out=parse([
  punch('IN','2026-11-04T23:00:00+08:00'),
  punch('BREAK_START','2026-11-05T00:00:00+08:00'),
  punch('BREAK_END','2026-11-05T00:30:00+08:00'),
  punch('OUT','2026-11-05T01:30:00+08:00')
 ],'2026-11-04','2026-11-05');
 assert.equal(out.length,1);
 assert.equal(out[0].day,'2026-11-04');
 assert.equal(out[0].workMinutes,120);
 assert.equal(out[0].incomplete,false);
});


test('HR sidebar remains usable with expanded PRD sections on desktop and mobile',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 const html=readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
 assert.match(css,/\.sidebar nav\{[^}]*overflow-y:auto/);
 assert.match(css,/\.sidebar \.sidebar-foot\{[^}]*flex:0 0 auto/);
 assert.match(css,/@media \(max-width:760px\)\{[^}]*100dvh/);
 assert.doesNotMatch(src,/organizeWorkforceMenu|nav\.dataset\.wfGrouped=|nav\.appendChild\(/);
 for(const [entry,tabs] of [
  ['admin',['overview','locations','org','employees','schedule','requests','settings','anomalies','reports','periods','backup','line']],
  ['employee',['overview','schedule','punch','requests','approvals','inbox','reports','anomalies','line']],
  ['mini',['overview','schedule','punch','requests','approvals','inbox','reports','anomalies','line']]
 ]){
  const page=readFileSync(new URL('../'+entry+'/index.html',import.meta.url),'utf8');
  assert.match(page,/<nav id="nav"/);
  assert.match(page,/<details class="wf-menu-group"/);
  assert.match(page,/class="wf-menu-children"/);
  assert.doesNotMatch(page,/員工與分店/);
  assert.deepEqual([...page.matchAll(/data-tab="([^"]+)"/g)].map(m=>m[1]),tabs);
 }
});

test('real Auth onboarding uses safe minimal-response inserts without exposing private wage columns',()=>{
 const sql=migration('20261105101037_workforce_tenant_creator_bootstrap_read.sql');
 assert.match(sql,/created_by = \(SELECT auth\.uid\(\)\)/);
 assert.match(sql,/is_demo = false/);
 assert.match(src,/\['\/rest\/v1\/wm_tenants','\/rest\/v1\/wm_members'\]\.includes\(url\)/);
 assert.match(src,/return=minimal/);
 assert.match(src,/newTenantId=crypto\.randomUUID\(\)/);
});

test('evidence RLS invokes only a granted, identity-checked private predicate',()=>{
 const sql=migration('20261105102630_workforce_evidence_rls_authenticated_execute.sql');
 assert.match(sql,/GRANT EXECUTE ON FUNCTION wm_private\.can_access_evidence\(text, boolean\)/);
 assert.match(sql,/TO authenticated/);
 assert.doesNotMatch(sql,/TO anon\b|TO PUBLIC\b/i);
});


test('HR-LVE approved leave cancellation and lifecycle have audited RPCs',()=>{
 const sql=migration('20261111_workforce_leave_cancel_lifecycle.sql');
 for(const m of ['wm_leave_cancellations','wm_request_leave_cancellation','wm_decide_leave_cancellation',
  'wm_list_leave_cancellations','wm_set_employment_status','wm_request_actions',
  'wm_private.can_approve_member','wm_period_closures',
  'ENABLE ROW LEVEL SECURITY','REVOKE ALL ON TABLE public.wm_leave_cancellations'])assert.ok(sql.includes(m),m);
 assert.match(sql,/m\.user_id=v_actor/);
 assert.match(sql,/m\.role='owner'/);
 assert.match(sql,/r\.status<>'approved'/);
 assert.match(src,/data-wf-lifecycle="requestCancel"/);
 assert.match(src,/data-wf-lifecycle="decideCancel"/);
 assert.match(src,/data-wf-lifecycle="employment"/);
 assert.match(src,/wm_list_leave_cancellations/);
});
test('HR-LVE correction subtype persists independently from display text',()=>{
 const sql=migration('20261111_workforce_structured_correction_type.sql');
 for(const key of ['correction_type','漏上班卡','漏下班卡','上下班皆漏卡',
  '出勤時間更正','未分類','wm_request_correction_type'])assert.ok(sql.includes(key),key);
 assert.match(src,/function wfRequestTypeLabel\(row\)[\s\S]*?row\.correction_type/);
});
test('weekly hours reuse break-aware session engine, including midnight shifts',()=>{
 const begin=src.indexOf('function attendanceRows('),end=src.indexOf('async function runAttendanceDetail()',begin);
 assert.ok(begin>0&&end>begin);
 const taiDay=s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));
 const taiStamp=s=>new Date(s).toISOString();
 const fn=new Function('person','taiDay','taiStamp',src.slice(begin,end)+';return attendanceRows;')(
  id=>({id,employee_code:'E01',display_name:'Test Staff',branch_id:'B',department_id:'D'}),taiDay,taiStamp);
 const punches=[
  {member_id:'M',kind:'IN',punched_at:'2026-11-11T14:00:00Z'},
  {member_id:'M',kind:'BREAK_START',punched_at:'2026-11-11T16:00:00Z'},
  {member_id:'M',kind:'BREAK_END',punched_at:'2026-11-11T16:30:00Z'},
  {member_id:'M',kind:'OUT',punched_at:'2026-11-11T22:00:00Z'}
 ];
 const rows=fn(punches,'2026-11-11','2026-11-17');
 assert.equal(rows.length,1);
 assert.equal(rows[0].day,'2026-11-11');
 assert.equal(rows[0].workMinutes,450); // 8 hours elapsed less 30 minutes break
 assert.equal(rows[0].incomplete,false);
 const unpaired=fn(punches.slice(0,3),'2026-11-11','2026-11-17');
 assert.equal(unpaired[0].incomplete,true);
 assert.equal(unpaired[0].workMinutes,0);
 assert.match(src,/wfRunAttendanceQuery\(\{from,to,check\}\)/);
 assert.match(src,/d\.comparisonStatus==='原始打卡不完整'/);
});


test('HR-SCH employee availability requires manager review and tenant cutoff',()=>{
 const sql=migration('20261111_workforce_availability_review_cutoff.sql');
 for(const symbol of ['wm_availability_policies','wm_review_availability',
  'wm_withdraw_availability','wm_get_availability_policy',
  'wm_set_availability_policy','wm_availability_submit_guard',
  'wm_private.can_approve_member','wm_private.guard_availability_submission'])
  assert.ok(sql.includes(symbol),symbol);
 assert.match(sql,/NEW\.status:='pending'/);
 assert.match(sql,/wm_private\.my_role\(p_tenant\) NOT IN \('owner','hr'\)/);
 assert.match(sql,/REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER/);
 assert.match(src,/data-wf-availability="review"/);
 assert.match(src,/data-wf-availability="withdraw"/);
 assert.match(src,/const pendingBlackout=/);
 assert.match(src,/wm_get_availability_policy/);
});


test('HR-LVE-03 retains the original approved leave until date amendment final approval',()=>{
 const sql=migration('20261111_workforce_approved_leave_amendment.sql');
 for(const v of ['wm_leave_amendments','wm_leave_amendment_steps',
  'wm_request_leave_amendment','wm_review_leave_amendment','wm_list_leave_amendments',
  'wm_private.can_approve_member','wm_private.leave_balance_core',
  'wm_period_closures','wm_request_actions','wm_audit',
  'approved','rejected','pending'])assert.ok(sql.includes(v),v);
 assert.match(sql,/original_starts_at timestamptz NOT NULL/);
 assert.match(sql,/proposed_starts_at timestamptz NOT NULL/);
 assert.match(sql,/UNIQUE\(amendment_id,reviewer_id\)/);
 assert.match(sql,/status='pending'/);
 assert.match(sql,/IF v_steps\+1<v_required THEN/);
 assert.match(sql,/UPDATE public\.wm_requests\s+SET starts_at=a\.proposed_starts_at/);
 assert.match(sql,/other\.id<>r\.id/);
 assert.match(sql,/REVOKE ALL ON public\.wm_leave_amendments FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(src,/wm_list_leave_amendments/);
 assert.match(src,/data-wf-leave-amend="submit"/);
 assert.match(src,/data-wf-leave-amend="review"/);
 assert.match(src,/wf_leave_amend_request/);
 assert.match(src,/wf_leave_amend_review/);
});


test('HR-LVE-05 labels overtime advance/retroactive without altering attendance',()=>{
 const sql=migration('20261111_workforce_overtime_advance_retroactive.sql');
 for(const symbol of ['overtime_timing','advance','retroactive',
 'wm_submit_overtime_request','wm_period_closures','wm_submit_request',
 'wm_private.autofill_workforce_overtime_timing','wm_audit',
 'REVOKE ALL ON FUNCTION public.wm_submit_overtime_request'])
 assert.ok(sql.includes(symbol),symbol);
 assert.match(sql,/p_end>p_start\+interval '24 hours'/);
 assert.match(sql,/p_timing='advance' AND p_start<=clock_timestamp\(\)/);
 assert.match(sql,/p_timing='retroactive' AND p_end>clock_timestamp\(\)/);
 assert.doesNotMatch(sql,/UPDATE public\.wm_punches|DELETE FROM public\.wm_punches/i);
 assert.match(src,/name:'overtime_timing',label:'加班申請時點'/);
 assert.match(src,/wfSendOwnRequest\(form,data,tenant_id,scope,\(\)=>data.kind==='overtime'/);
 assert.match(src,/wm_submit_overtime_request/);
});


test('HR-ATT-10 / HR-RPT-05 export audits identity and reports exact source counts',()=>{
 const sql=migration('20261111_workforce_attendance_history_export.sql');
 for(const marker of ['wm_prepare_attendance_export','wm_private.member_visible',
  'wm_punches','wm_requests','wm_request_actions','wm_attendance_adjustments',
  'wm_audit','attendance_history_export_requested','p_from','p_to','p_member',
  'REVOKE ALL ON FUNCTION public.wm_prepare_attendance_export'])
  assert.ok(sql.includes(marker),marker);
 assert.match(sql,/IF v_actor IS NULL/);
 assert.match(sql,/m\.tenant_id=p_tenant/);
 assert.match(sql,/wm_private\.member_visible\(p_tenant,p_member\)/);
 assert.match(sql,/p_to>\(p_from\+interval '5 years'\)::date/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.wm_prepare_attendance_export/);
 assert.doesNotMatch(sql,/UPDATE public\.wm_punches|DELETE FROM public\.wm_punches/i);
 for(const marker of ['wfHistoryExportForm','wfExportAttendanceHistory',
  'wm_prepare_attendance_export','wm_request_actions','wm_attendance_adjustments',
  'wfHistoryPages','reportCell','下載完整出勤歷程 CSV'])assert.ok(src.includes(marker),marker);
});
test('HR-RPT-05 range validation uses Taipei date boundaries and rejects over-five-year spans',()=>{
 const start=src.indexOf('function wfHistoryRange(from,to){');
 const end=src.indexOf('async function wfHistoryPages(',start);
 assert.ok(start>0&&end>start);
 const dayAdd=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const validate=src.split('\n').find(line=>line.startsWith('function wfValidWeeklyDate('));
 assert.ok(validate);
 const fn=new Function('dayAdd',validate+'\n'+src.slice(start,end)+';return wfHistoryRange;')(dayAdd);
 const good=fn('2026-11-11','2031-11-11');
 assert.equal(good.begin,'2026-11-10T16:00:00.000Z');
 assert.equal(good.end,'2031-11-11T16:00:00.000Z');
 assert.throws(()=>fn('2026-11-11','2031-11-12'),/五年/);
 assert.throws(()=>fn('2026-11-12','2026-11-11'),/不正確/);
 assert.throws(()=>fn('bad date','2026-11-11'),/不正確/);
});
test('HR-ATT-10 / HR-RPT-05 audited CSV export rejects incomplete pages and duplicate records',async()=>{
 const start=src.indexOf('async function wfHistoryPages(');
 const end=src.indexOf('async function wfExportAttendanceHistory(',start);
 assert.ok(start>0&&end>start);
 let callCount=0;
 const good=new Function('query',src.slice(start,end)+';return wfHistoryPages;')(
  async()=>{callCount++;return [{id:'r1'},{id:'r2'}];});
 assert.equal((await good('wm_punches','id','tenant_id=eq.test',2)).length,2);
 assert.equal(callCount,1);
 const missing=new Function('query',src.slice(start,end)+';return wfHistoryPages;')(
  async()=>[{id:'r1'}]);
 await assert.rejects(missing('wm_punches','id','tenant_id=eq.test',2),/缺少資料/);
 const duplicate=new Function('query',src.slice(start,end)+';return wfHistoryPages;')(
  async()=>[{id:'r1'},{id:'r1'}]);
 await assert.rejects(duplicate('wm_punches','id','tenant_id=eq.test',2),/分頁重複/);
 const failCount=new Function('query',src.slice(start,end)+';return wfHistoryPages;')(
  async()=>{throw Error('No network should be used');});
 await assert.rejects(failCount('wm_requests','id','tenant_id=eq.test',NaN),/格式錯誤/);
 assert.deepEqual(await good('wm_punches','id','tenant_id=eq.test',0),[]);
});

test('Customer-facing copy omits internal platform names and specification IDs',()=>{
 for(const text of ['目前連線狀態','Supabase PostgreSQL','GitHub Pages（靜態網頁）','localStorage 的假資料','HR-LVE-03｜','HR-RPT-05｜','RLS 授權','假別代碼（英文小寫、底線）','異常識別碼','員工識別碼']){
  assert.ok(!src.includes(text),'Internal wording visible: '+text);
 }
 assert.match(src,/esc\(wfPunchSourceLabel\(x\.source\)\)/);
 assert.match(src,/admin_demo:'試用版打卡'/);
 assert.match(src,/門市定位打卡設定/);
 for(const file of ['../index.html','../admin/index.html','../mini/index.html']){
  const html=readFileSync(new URL(file,import.meta.url),'utf8');
  assert.ok(!html.includes('正在連線資料庫'));
  assert.ok(!html.includes('系統資訊'));
 }
});


test('local trial uses durable isolated data and default attendance settings can be saved',async()=>{
 const store=new Map();let serial=0;const fakeStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const start=src.indexOf("const wfTrialKey="),end=src.indexOf("async function query(",start);
 const context=vm.createContext({wfIsEmployeeTrial:()=>context.employeeTrial===true,kind:x=>x,localStorage:fakeStorage,structuredClone,crypto:{randomUUID:()=>String(++serial)},banner:()=>{},render:()=>{},closeModal:()=>{},DEMO_ID:'demo-test',today:()=> '2026-12-08',dayAdd:(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);},taiDay:s=>s.slice(0,10)});
 const orgStart=src.indexOf('function wfOrgSnapshotLocal('),orgEnd=src.indexOf('function wfOrgPayload(',orgStart);
 const actorStart=src.indexOf('function wfTrialActor('),actorEnd=src.indexOf('function wfTrialReviewQueue(',actorStart);
 const chainStart=src.indexOf('function wfOrgChain('),chainEnd=src.indexOf('function wfOrgMaxDepth(',chainStart);
 const validDate=src.split('\n').find(line=>line.startsWith('function wfValidWeeklyDate('));
 assert.ok(validDate);
 vm.runInContext(validDate+src.slice(start,end)+src.slice(orgStart,orgEnd)+src.slice(actorStart,actorEnd)+src.slice(chainStart,chainEnd)+
  "\nconst app={trialEmployeeCode:'W002',data:null};app.data=wfTrialRead();function branch(id){return app.data.branches.find(b=>b.id===id)}"+
  "function approveReviewed(id){const d=wfTrialRead(),r=d.requests.find(x=>x.id===id),snapshot=wfTrialLeaveApprovalSnapshot(d,r,wfTrialActor(d));return demo('decide',{id,status:'approved',trialLeaveReview:{snapshot,acknowledged:true}})}",context);
 const seed=await vm.runInContext("demo()",context);assert.equal(seed.members.length,12);assert.equal(seed.departments.length,6);assert.equal(seed.departments.filter(u=>!u.parent_department_id).length,2);for(const u of seed.departments){assert.equal(seed.members.filter(m=>m.role==='manager'&&m.org_managed_unit_ids?.includes(u.id)).length,1);}assert.equal(seed.branches.length,2);assert.ok(seed.branches[0].gps_required);assert.ok(seed.punches.length>0);
 vm.runInContext("wfTrialSave('attendance_rule',{grace_minutes:'5',anomaly_sla_hours:'48',quiet_from:'22:00:00',quiet_until:'08:00:00'});wfTrialMemory=null",context);
 const saved=await vm.runInContext("demo()",context);assert.equal(saved.attendanceRules.quiet_from,'22:00');assert.equal(saved.attendanceRules.grace_minutes,5);
 vm.runInContext("wfTrialSave('attendance_rule',{grace_minutes:'7',anomaly_sla_hours:'48',quiet_from:'22:00',quiet_until:'08:00'});wfTrialMemory=null",context);
 assert.equal((await vm.runInContext("demo()",context)).attendanceRules.grace_minutes,7);
 const branch=seed.branches[0].id;context.branchId=branch;
 await vm.runInContext("demo('department',{name:'本機測試部門',branch_id:branchId})",context);
 await vm.runInContext("demo('leave_grant',{member_id:app.data.members[2].id,leave_kind:'annual',year:'2026',hours:'96'})",context);
 vm.runInContext("wfTrialMemory=null",context);
 const reloaded=await vm.runInContext("demo()",context);assert.ok(reloaded.departments.some(d=>d.name==='本機測試部門'));assert.equal(reloaded.leaveBalances[seed.members[2].id].find(p=>p.label==='特別休假').granted_hours,96);
 // Exercise the actual local action implementation as a middle manager and superior.
 context.employeeTrial=true;
 const byCode=code=>seed.members.find(m=>m.employee_code===code),mid=byCode('W002'),upper=byCode('W006'),staff=byCode('W003'),external=byCode('W005');
 assert.equal(mid.reports_to,upper.id);assert.equal(staff.reports_to,mid.id);
 const own=seed.requests.find(r=>r.member_id===mid.id),under=seed.requests.find(r=>r.member_id===staff.id),other=seed.requests.find(r=>r.member_id===external.id);
 context.ownId=own.id;context.underId=under.id;context.otherId=other.id;context.midId=mid.id;
 await assert.rejects(vm.runInContext("demo('decide',{id:ownId,status:'approved'})",context),/沒有審核權限/);
 await assert.rejects(vm.runInContext("demo('decide',{id:otherId,status:'approved'})",context),/沒有審核權限/);
 await assert.rejects(vm.runInContext("demo('decide',{id:underId,status:'approved'})",context),/班表或假單已變更/);
 await vm.runInContext("approveReviewed(underId)",context);
 assert.equal((await vm.runInContext("demo()",context)).requests.find(r=>r.id===under.id).status,'approved');
 await vm.runInContext("demo('request',{member_id:midId,kind:'leave',leave_kind:'personal',starts_at:'2026-12-10T01:00:00Z',ends_at:'2026-12-10T03:00:00Z',reason:'中階簽核測試'})",context);
 const sent=(await vm.runInContext("demo()",context)).requests.find(r=>r.reason==='中階簽核測試');assert.equal(sent.reviewer_member_id,upper.id);context.sentId=sent.id;
 await assert.rejects(vm.runInContext("demo('decide',{id:sentId,status:'approved'})",context),/沒有審核權限/);
 vm.runInContext("app.trialEmployeeCode='W006'",context);
 await vm.runInContext("approveReviewed(sentId)",context);
 const reviewed=await vm.runInContext("demo()",context);assert.equal(reviewed.requests.find(r=>r.id===sent.id).status,'approved');assert.ok(reviewed.notifications.some(n=>n.recipient_member_id===mid.id&&n.title==='申請審核結果'));
 // Both sides must consent, and the manager must be authorized for both.
 const swapData=await vm.runInContext("demo()",context),recipient=byCode('W011'),future=new Date(Date.now()+30*86400000).toISOString(),finish=new Date(Date.parse(future)+3600000).toISOString();
 const sourceShift={id:'test-swap-source',member_id:staff.id,branch_id:staff.branch_id,status:'published',starts_at:future,ends_at:finish},targetShift={...sourceShift,id:'test-swap-target',member_id:recipient.id};
 swapData.shifts.push(sourceShift,targetShift);context.swapData=swapData;
 vm.runInContext("wfTrialPersist(swapData);app.trialEmployeeCode='W003'",context);
 await vm.runInContext("demo('swap_create',{source_shift_id:'test-swap-source',target_shift_id:'test-swap-target',reason:'雙向換班測試'})",context);
 const swap=(await vm.runInContext("demo()",context)).requests.find(r=>r.reason==='雙向換班測試');context.swapId=swap.id;
 await assert.rejects(vm.runInContext("demo('swap_accept',{id:swapId,accepted:true})",context),/只有被交換員工/);
 vm.runInContext("app.trialEmployeeCode='W002'",context);
 await assert.rejects(vm.runInContext("demo('swap_review',{id:swapId,approved:true})",context),/尚未同意/);
 vm.runInContext("app.trialEmployeeCode='W011'",context);
 await vm.runInContext("demo('swap_accept',{id:swapId,accepted:true})",context);
 vm.runInContext("app.trialEmployeeCode='W002'",context);
 await vm.runInContext("demo('swap_review',{id:swapId,approved:true})",context);
 const swapped=await vm.runInContext("demo()",context);assert.equal(swapped.requests.find(r=>r.id===swap.id).status,'approved');assert.equal(swapped.shifts.find(s=>s.id===sourceShift.id).member_id,recipient.id);assert.equal(swapped.shifts.find(s=>s.id===targetShift.id).member_id,staff.id);
 assert.ok(swapped.notifications.some(n=>n.recipient_member_id===recipient.id&&n.title==='換班審核結果'));
 vm.runInContext("app.trialEmployeeCode='W006'",context);
 const stale=await vm.runInContext("demo()",context);context.stale=stale;
 await assert.rejects(vm.runInContext("demo('request',{member_id:app.data.members.find(m=>m.employee_code==='W006').id,kind:'leave',leave_kind:'personal',starts_at:'2026-12-10T01:00:00Z',ends_at:'2026-12-10T03:00:00Z',reason:'不可送給沒有試用審核入口的負責人'})",context),/沒有此類申請的審核權限/);
 vm.runInContext("app.trialEmployeeCode='W003'",context);
 await vm.runInContext("demo('request',{member_id:app.data.members.find(m=>m.employee_code==='W003').id,kind:'leave',leave_kind:'personal',starts_at:'2026-12-10T04:00:00Z',ends_at:'2026-12-10T05:00:00Z',reason:'跨分頁更新'})",context);
 assert.throws(()=>vm.runInContext("wfTrialPersist(stale)",context),/其他分頁已更新/);
 assert.doesNotMatch(src,/\/rpc\/wm_demo_/);
});


test('Organization import and history support multiple affiliations without modifying the input snapshot',()=>{
 const a=src.indexOf('function wfOrgReviewKinds('),b=src.indexOf('function wfOrgPayload(',a);
 const c=src.indexOf('function wfOrgChain('),d=src.indexOf('function wfOrgScopeOptions(',c);
 const helpers=new Function('app','structuredClone',src.slice(c,d)+src.slice(a,b)+';return {merge:wfOrgTrialMerge,snapshot:wfOrgSnapshotLocal,capture:wfOrgTrialCapture};')({},structuredClone);
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const data={tenant:{id:id(1)},branches:[{id:id(2)},{id:id(3)}],departments:[{id:id(4),name:'一',branch_id:id(2),cross_location:true},{id:id(5),name:'二',branch_id:id(3),cross_location:true}],members:[{id:id(6),role:'employee',status:'active',display_name:'測試員工',branch_id:id(2),department_id:id(4)}],attendanceRules:{org_level_names:['任意層級'],org_schedule_level:0}};
 const before=JSON.stringify(data);
 helpers.capture(data);
 const payload={format:'work-org-v1',tenant_id:id(1),units:[{id:id(5),name:'二改名',branch_id:id(3),cross_location:true}],members:[{id:id(6),org_secondary_unit_ids:[id(5)]}]};
 const merged=helpers.merge(data,payload).data;
 assert.equal(JSON.stringify({...data,orgHistory:undefined}),before);
 assert.deepEqual(merged.members[0].org_secondary_unit_ids,[id(5)]);
 assert.equal(merged.departments[1].name,'二改名');
 assert.equal(merged.orgHistory[0].snapshot.units[1].name,'二');
 assert.throws(()=>helpers.merge(data,{...payload,tenant_id:id(99)}),/企業不符/);
 assert.throws(()=>helpers.merge(data,{...payload,units:[{id:id(4),name:'循環',branch_id:id(2),parent_department_id:id(4)}]}),/循環/);
 helpers.capture(merged);assert.equal(merged.orgHistory.length,2);
});
test('Advanced organization controls and restricted server RPCs are connected',()=>{
 for(const name of ['wm_org_review_access','wm_org_save_delegation','wm_org_revoke_delegation','wm_org_snapshot','wm_org_import','wm_org_plan_change','wm_org_cancel_plan','wm_org_set_member_v2','wm_org_invite_v2','wm_org_pending_availability'])assert.ok(src.includes(name),name);
 const migrationText=migration('20261208062120_workforce_matrix_review_delegation.sql');
 assert.match(migrationText,/org_secondary_unit_ids/);
 assert.match(migrationText,/can_approve_kind/);
 assert.match(migrationText,/g\.revoked_at is null/);
 const history=migration('20261208062303_workforce_org_history_effective_import.sql');
 assert.match(history,/preview rollback/);
 assert.match(history,/enable row level security/);
 assert.match(history,/wm-org-effective-date/);
});


test('Schedule editing is separately authorized from review and delegated approval',()=>{
 const sql=migration('20261208065606_workforce_org_schedule_write_permission.sql');
 assert.match(sql,/org_schedule_write_enabled boolean not null default true/);
 assert.match(sql,/before insert or update or delete on public\.wm_shifts/);
 assert.match(sql,/wm_private\.can_edit_schedule\(old\.tenant_id,old\.member_id\)/);
 assert.match(sql,/wm_private\.can_approve_kind\(r\.tenant_id,r\.target_member_id,'swap'\)/);
 const a=src.indexOf('function wfCanEditSchedule()'),b=src.indexOf('function wfCanReview(',a);
 const helper=(role,allowed)=>new Function('manager','role','wfMyMember',src.slice(a,b)+';return wfCanEditSchedule();')(()=>['manager','hr','owner'].includes(role),()=>role,()=>({org_schedule_write_enabled:allowed}));
 assert.equal(helper('manager',false),false);assert.equal(helper('manager',true),true);assert.equal(helper('owner',false),true);assert.equal(helper('employee',true),false);
});


test('work locations have one dedicated admin navigation page and preserve edit permissions',()=>{
 const html=readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
 assert.match(html,/組織與人員<\/summary><div class="wf-menu-children"><button type="button" data-tab="locations">[^]*?地點管理<\/button><button type="button" data-tab="org"/);
 assert.doesNotMatch(src,/class="btn wf-manage-address"/);
 assert.match(src,/if\(wfOrgCanEdit\(\)\)setup\.push\('locations'\)/);
 assert.match(src,/if\(app\.data&&app\.tab==='locations'\)wfOrgAddressList\(\)/);
 assert.match(src,/function wfOrgAddressList\(\)\{[^]*?data-org="addressEdit"[^]*?新增地點/);
});

test('clearing any calendar view does not invalidate its date or discard scheduling suggestions',()=>{
 const from=src.indexOf(" if(e.target.id==='weekPicker')");
 const to=src.indexOf(" if(e.target.id==='reportDate')",from);
 assert.ok(from>=0&&to>from);
 const helper=name=>src.split('\n').find(line=>line.startsWith('function '+name+'('));
 const script=new vm.Script([helper('dayAdd'),helper('wfValidWeeklyDate'),
  'function onCalendarChange(e){'+src.slice(from,to)+'}'].join('\n'));
 for(const view of ['day','week','month']){
  const suggestions={rows:[]},work={draft:true},messages=[],dates=[];
  const app={date:'2026-12-15',scheduleView:view,autoSuggestions:suggestions};
  const context=vm.createContext({app,wfAutoWork:work,banner:(...args)=>messages.push(args),render:()=>dates.push(app.date)});
  script.runInContext(context);
  for(const value of ['', '2026-02-30']){
   const input={id:'weekPicker',value};
   context.onCalendarChange({target:input});
   assert.equal(input.value,'2026-12-15');
   assert.equal(app.date,'2026-12-15');
   assert.equal(app.autoSuggestions,suggestions);
   assert.equal(context.wfAutoWork,work);
  }
  assert.deepEqual(dates,[]);
  assert.deepEqual(messages,[['請選擇有效的班表日期',true],['請選擇有效的班表日期',true]]);
  context.onCalendarChange({target:{id:'weekPicker',value:'2026-12-20'}});
  assert.deepEqual(dates,['2026-12-20']);
  assert.equal(app.autoSuggestions,null);
  assert.equal(context.wfAutoWork,null);
 }
});

test('employee trial schedule names the Taipei finish date only when it crosses midnight',()=>{
 const from=src.indexOf(' const shiftRows=',src.indexOf('function wfEmployeeTrialRender()'));
 const to=src.indexOf(' const punchRows=',from);
 assert.ok(from>0&&to>from);
 const helpers=src.split('\n').filter(line=>line.startsWith('function taiDay(')||line.startsWith('function taiTime('));
 const ctx=vm.createContext({esc:x=>x,tr:x=>x,branch:()=>({name:'測試據點'}),status:x=>x});
 const rows=new vm.Script(helpers.join('\n')+'\n'+src.slice(from,to)+'\nshiftRows;').runInContext(ctx);
 const create=(start,end)=>({starts_at:start,ends_at:end,status:'published'});
 const pairs=[
  [create('2026-12-29T22:00:00+08:00','2026-12-30T06:00:00+08:00'),'22:00–06:00（2026-12-30）'],
  [create('2026-12-31T22:00:00+08:00','2027-01-01T06:00:00+08:00'),'22:00–06:00（2027-01-01）'],
  [create('2027-01-01T01:00:00Z','2027-01-01T09:00:00Z'),'09:00–17:00'],
 ];
 for(const [shift,expected] of pairs)assert.equal(rows([shift])[0][2],expected);
 assert.match(rows([pairs[0][0]],'2026-12-30')[0][0],/^2026-12-29.*上週延續/);
 assert.equal(rows([pairs[0][0]],'2026-12-29')[0][0],'2026-12-29');
 assert.equal(rows([pairs[2][0]],'2027-01-01')[0][0],'2027-01-01');

});

test('trial overtime uses Taipei periods and the same timing boundaries as server',()=>{
 const from=src.indexOf('function wfOvertimeTimingError(');
 const to=src.indexOf('function updateRequestDuration()',from);
 assert.ok(from>0&&to>from);
 const fn=new vm.Script(src.slice(from,to)+';wfOvertimeTimingError').runInNewContext();
 const window={startIso:'2026-12-15T22:00:00+08:00',endIso:'2026-12-16T02:00:00+08:00'};
 const start=Date.parse(window.startIso),end=Date.parse(window.endIso);
 assert.equal(fn(window,'advance',start-1),'');
 assert.match(fn(window,'advance',start),/開始時間須在送件時間之後/);
 assert.match(fn(window,'retroactive',end-1),/已結束/);
 assert.equal(fn(window,'retroactive',end),'');
 assert.match(fn(window,'unknown',end),/請選擇/);
 assert.match(src,/if\(overtime&&app.mode==='demo'\)\{\s*const error=wfOvertimeTimingError\(overtime,f.overtime_timing\)/);
});

test('employee leave cancellation and amendment share a scoped pending check',()=>{
 const from=src.indexOf('function wfHasPendingLeaveChange(');
 const to=src.indexOf('const wfPriorLeaveCancelRequests=',from);
 const future=new Date(Date.now()+3600000).toISOString(),later=new Date(Date.now()+7200000).toISOString();
 const member={id:'member-1',user_id:'user-1',tenant_id:'tenant-1'};
 const request={id:'leave-1',member_id:member.id,kind:'leave',status:'approved',starts_at:future,ends_at:later};
 const app={user:{id:member.user_id},tenantId:member.tenant_id,data:{members:[member],requests:[request]}};
 const ctx=vm.createContext({app});
 new vm.Script(src.slice(from,to)).runInContext(ctx);
 for(const series of ['leaveAmendments','leaveCancellations']){
  for(const mode of ['cancel','amend']){
   assert.equal(ctx.wfAssertOwnLeaveChange(request.id,mode),request);
   app.data[series]=[{request_id:request.id,member_id:member.id,status:'pending'}];
   assert.throws(()=>ctx.wfAssertOwnLeaveChange(request.id,mode),/已有待審/);
   app.data[series][0].status='rejected';
   assert.equal(ctx.wfAssertOwnLeaveChange(request.id,mode),request);
   app.data[series]=[{request_id:'another',member_id:member.id,status:'pending'},{request_id:request.id,member_id:'another',status:'pending'}];
   assert.equal(ctx.wfAssertOwnLeaveChange(request.id,mode),request);
   app.data[series]=[];
  }
 }
 const asOf=Date.parse(future);
 assert.equal(ctx.wfEligibleOwnLeaveChange(request,member.id,'amend',asOf),false);
 assert.equal(ctx.wfEligibleOwnLeaveChange(request,member.id,'cancel',asOf),true);
 assert.equal(ctx.wfEligibleOwnLeaveChange(request,member.id,'cancel',Date.parse(later)),false);
 app.tenantId='other';
 assert.throws(()=>ctx.wfAssertOwnLeaveChange(request.id,'amend'),/本人/);
 assert.match(src,/wfAssertOwnLeaveChange\(fields.p_request,'cancel'\);[^]*?receipt=await call\('\/rest\/v1\/rpc\/wm_request_leave_cancellation'/);
 assert.match(src,/wfAssertOwnLeaveChange\(values.p_request,'amend'\);[^]*?await call\('\/rest\/v1\/rpc\/wm_request_leave_amendment'/);
});

test('latest confirmed punch lookup can retry once in place without invoking clock submission',async()=>{
 const from=src.indexOf('let wfLatestPunchState=null;'),to=src.indexOf('function wfBreakPunchEnabled()',from);
 assert.ok(from>=0&&to>from);
 const node={innerHTML:''},member={tenant_id:'tenant-1',user_id:'acct-1',status:'active',id:'emp-1',branch_id:'branch-1'};
 const app={mode:'real',token:'isolated',user:{id:'acct-1'},tenantId:'tenant-1',tab:'punch',data:{members:[member]}};
 const calls=[];let returnSecond;
 const nav={onLine:true};
 const ctx=vm.createContext({app,navigator:nav,$:()=>node,esc:String,taiStamp:String,URLSearchParams,setTimeout,clearTimeout,wfWorkspaceScope:()=>app.tenantId,
  query:(name,param)=>{calls.push([name,new URLSearchParams(param)]);return calls.length===1?Promise.reject(Error('isolated fail')):new Promise(resolve=>{returnSecond=resolve;});}});
 new vm.Script(src.slice(from,to)).runInContext(ctx);
 await ctx.wfRefreshLatestPunch();
 assert.match(node.innerHTML,/retryLatestPunch/);
 assert.equal(calls.length,1);
 nav.onLine=false;ctx.wfRetryLatestPunch();assert.equal(calls.length,1);
 nav.onLine=true;const old=app.data;app.data={...old};ctx.wfRetryLatestPunch();assert.equal(calls.length,1);app.data=old;
 ctx.wfRetryLatestPunch();
 assert.match(node.innerHTML,/正在查詢/);
 ctx.wfRetryLatestPunch();assert.equal(calls.length,2);
 for(const [resource,params] of calls){
  assert.equal(resource,'wm_punches');assert.equal(params.get('tenant_id'),'eq.tenant-1');assert.equal(params.get('member_id'),'eq.emp-1');
 }
 returnSecond([{id:'raw-1',tenant_id:'tenant-1',member_id:'emp-1',kind:'OUT',punched_at:'2026-12-15T12:00:00Z'}]);
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(node.innerHTML,/已打下班卡/);assert.doesNotMatch(node.innerHTML,/retryLatestPunch/);
 assert.match(src,/else if\(a==='retryLatestPunch'\)wfRetryLatestPunch\(\)/);
});

test('verified request history uses the same scoped filters for swap rows and category counts',()=>{
 const from=src.indexOf('const wfHistoryKinds='),to=src.indexOf('const wfHistoryPageSize=',from);
 const functionStart=src.indexOf('function wfRequestHistoryParams('),functionEnd=src.indexOf('function wfRequestHistoryOrder(',functionStart);
 const dayAdd=src.split('\n').find(line=>line.startsWith('function dayAdd('));
 const context=vm.createContext({URLSearchParams,app:{tenantId:'tenant-a'}});
 const out=new vm.Script(src.slice(from,to)+dayAdd+'\n'+src.slice(functionStart,functionEnd)+'\n({wfHistoryKinds,wfRequestHistoryParams})').runInContext(context);
 assert.deepEqual(Array.from(out.wfHistoryKinds,([key])=>key),['all','leave','overtime','correction','swap']);
 for(const [key] of out.wfHistoryKinds){
  const q=out.wfRequestHistoryParams({from:'2026-12-01',to:'2026-12-15',type:key},'employee-a');
  assert.equal(q.get('tenant_id'),'eq.tenant-a');
  assert.equal(q.get('member_id'),'eq.employee-a');
  assert.deepEqual(q.getAll('created_at'),['gte.2026-11-30T16:00:00.000Z','lt.2026-12-15T16:00:00.000Z']);
  assert.equal(q.get('kind'),key==='all'?null:'eq.'+key);
 }
 assert.match(src,/wfHistoryKinds.map\(count\)/);
 assert.match(src,/wfConcreteHistoryKinds.reduce\(\(sum,key\)=>sum\+counts\[key\],0\)>counts.all/);
});

test('attendance export date controls are separate from request history and keep original submit names',()=>{
 const start=src.indexOf('<form id="wfHistoryExportForm"');
 const end=src.indexOf('</form>',start);
 const formSource=src.slice(start,end);
 assert.match(formSource,/<label for="wfAttendanceExportFrom">[^<]*<\/label><input id="wfAttendanceExportFrom" name="from"/);
 assert.match(formSource,/<label for="wfAttendanceExportTo">[^<]*<\/label><input id="wfAttendanceExportTo" name="to"/);
 assert.doesNotMatch(formSource,/wfHistoryFrom|wfHistoryTo/);
 const at=src.indexOf(" if(app.tab==='requests'&&(e.target.id==='wfHistoryFrom'");
 const next=src.indexOf(" if(e.target.id==='punchMember')",at);
 const fn=new vm.Script('function changeDate(e){'+src.slice(at,next)+'};changeDate;').runInNewContext({app:{tab:'reports'},wfChangeHistoryCriteria(){throw Error('wrong domain');},render(){throw Error('unexpected rerender');}});
 fn({target:{id:'wfAttendanceExportFrom',value:'2026-12-01'}});
 fn({target:{id:'wfAttendanceExportTo',value:'2026-12-15'}});
});

test('attendance export cannot duplicate after report rerender or consume a stale selection',async()=>{
 const start=src.indexOf("const WF_HISTORY_EXPORT_LABEL=");
 const helpers=src.slice(start,src.indexOf('reports=function(){',start));
 const handlerStart=src.lastIndexOf("$('appContent').addEventListener('submit'",src.indexOf("if(form?.id!=='wfHistoryExportForm')"));
 const handlerEnd=src.indexOf('/* HR-OPS:',handlerStart);
 let scope='tenant-a:employee-1:0',handler,form;
 const app={tab:'reports'}, requests=[],notices=[];
 const makeForm=(member_id)=>({id:'wfHistoryExportForm',isConnected:true,values:{member_id,from:'2026-12-01',to:'2026-12-15'},
  button:{disabled:false},elements:{namedItem(key){return {value:form.values[key]};}},
  querySelector(){return this.button;}});
 const submit=()=>handler({target:form,preventDefault(){}});
 const ctx=vm.createContext({app,wfWorkspaceScope:()=>scope,$:id=>id==='wfHistoryExportForm'?form:
  {addEventListener(_,fn){handler=fn;}},FormData:function(f){this.entries=()=>Object.entries(f.values);},banner:m=>notices.push(m),
  wfExportAttendanceHistory:(_from,_to,_member,valid)=>new Promise(resolve=>requests.push(()=>{assert.equal(typeof valid,'function');resolve(valid());}))});
 new vm.Script(helpers+src.slice(handlerStart,handlerEnd)).runInContext(ctx);
 form=makeForm('employee-1');
 const first=submit();
 form.isConnected=false;form=makeForm('employee-1');
 await submit();assert.equal(requests.length,1);
 requests[0]();await first;assert.equal(form.button.disabled,false);assert.equal(notices.length,1);
 const second=submit();assert.equal(requests.length,2);
 form.values.from='2026-12-02';requests[1]();await second;
 assert.equal(form.button.disabled,false);assert.equal(notices.length,1);
 const old=submit();scope='tenant-b:employee-2:1';form=makeForm('employee-2');const next=submit();
 assert.equal(requests.length,4);
 requests[2]();await old;assert.equal(form.button.disabled,true);assert.equal(notices.length,1);
 requests[3]();await next;assert.equal(form.button.disabled,false);assert.equal(notices.length,2);
 assert.match(src,/scope!==wfWorkspaceScope\(\)\|\|!stillCurrent\(\)/);
});

test('trial marks a notification read once and retains the active unread view after reload',async()=>{
 const start=src.indexOf('async function wfMarkInboxRead(');
 const end=src.indexOf('function showInbox()',start);
 for(const kind of ['same-view','switch-tab','switch-user','choose-recent','already-recent','reject']){
  const trial={mode:'demo',tab:'inbox',data:{}},calls=[];
  const view={data:trial.data},state={page:kind==='already-recent'?null:view,scope:'employee-a:inbox'};
  const ctx=vm.createContext({app:trial,wfIsEmployeeTrial:()=>trial.mode==='demo',
   wfInboxRows:()=>[{id:'n1',read_at:null}],wfUnreadPage:()=>state.page?.data===trial.data?state.page:null,
   wfInboxScope:()=>state.scope+':'+trial.tab,wfLoadUnreadInbox:async()=>calls.push('unread'),
   action:async(name,{id})=>{
    calls.push(name+':'+id);trial.data={};
    if(kind==='switch-tab')trial.tab='schedule';
    if(kind==='switch-user')state.scope='employee-b:inbox';
    if(kind==='choose-recent')ctx.wfUnreadInbox=null;
    if(kind==='reject')throw Error('isolated failure');
   },wfUnreadInbox:state.page});
  new vm.Script(src.slice(start,end)).runInContext(ctx);
  const result=ctx.wfMarkInboxRead('n1');
  if(kind==='reject')await assert.rejects(result,/isolated failure/);else await result;
  assert.deepEqual(calls,kind==='same-view'?['notify_read:n1','unread']:['notify_read:n1']);
 }
});

test('employee trial personal schedule shortcut selects mine without resetting other shortcuts',()=>{
 const start=src.indexOf('let wfEmployeeScheduleChoice=null,wfSharedScheduleResult=null;');
 const end=src.indexOf('function wfEmployeeScheduleTabs()',start);
 const selector=src.indexOf("const tab=e.target.closest('[data-employee-trial-tab]')");
 const listener=src.lastIndexOf("document.addEventListener('click'",selector);
 const listenerEnd=src.indexOf('// Keep read-only schedule tabs',selector);
 const routes=[]; let click;
 const ctx=vm.createContext({wfWorkspaceScope:()=> 'trial-scope',wfIsEmployeeTrial:()=>true,setTab:t=>routes.push(t),
  document:{addEventListener:(_,fn)=>{click=fn;}}});
 new vm.Script(src.slice(start,end)+src.slice(listener,listenerEnd)).runInContext(ctx);
 const go=t=>click({target:{closest:()=>({dataset:{employeeTrialTab:t}})}});
 ctx.wfSelectEmployeeSchedule('org');go('punch');assert.equal(ctx.wfEmployeeScheduleView(),'org');
 ctx.wfSelectEmployeeSchedule('org');go('schedule');assert.equal(ctx.wfEmployeeScheduleView(),'mine');
 assert.deepEqual(routes,['punch','schedule']);
});

test('clearing the month field preserves the current monthly calculation',()=>{
 const at=src.indexOf('function wfResetMonthPreview()'),end=src.indexOf('function wfMonthPreviewState()',at);
 const preview={rows:[{minutes:60}]}, run={kind:'ok'}, app={monthSelected:'2026-12',monthPreview:preview,monthPreviewRun:run};
 const picker={value:''},messages=[];let renders=0;
 const ctx=vm.createContext({app,$:()=>picker,render:()=>renders++,banner:m=>messages.push(m)});
 new vm.Script(src.slice(at,end)).runInContext(ctx);
 for(const bad of ['','2026-00','2026-13','2151-01',null]){
  ctx.wfSelectPeriodMonth(bad);assert.equal(picker.value,'2026-12');
  assert.equal(app.monthPreview,preview);assert.equal(app.monthPreviewRun,run);
 }
 assert.equal(renders,0);assert.equal(messages.length,5);
 ctx.wfSelectPeriodMonth('2026-12');assert.equal(renders,0);
 ctx.wfSelectPeriodMonth('2026-11');assert.equal(renders,1);assert.equal(app.monthPreview,null);
});

test('paired attendance reports count selected-day punches without dropping overnight pair input',()=>{
 const expr=src.split('\n').find(line=>line.trim().startsWith('const inRawRange=r=>'));
 const count=src.match(/rows,eventCount:([^,]+),generation/)[1];
 const startMs=Date.parse('2026-12-15T00:00:00+08:00'),endMs=Date.parse('2026-12-16T00:00:00+08:00');
 const entries=[{punched_at:'2026-12-14T15:59:59Z'},{punched_at:'2026-12-14T16:00:00Z'},
  {punched_at:'2026-12-15T14:00:00Z'},{punched_at:'2026-12-15T22:00:00Z'},{punched_at:'malformed'}];
 const fn=new vm.Script('(entries,isLeave,startMs,endMs)=>{'+expr+';return '+count+';}').runInNewContext();
 assert.equal(fn(entries,false,startMs,endMs),2);
 assert.equal(fn(entries,true,startMs,endMs),5);
 assert.match(src,/attendanceRows\(entries,from,to,id=>permitted.get\(id\)\)/);
});

test('address lookup preserves edits made while the same form lookup is pending',async()=>{
 const start=src.indexOf('async function wfLookupLocation('),end=src.indexOf('function wfOrgDeleteModal(',start);
 const body=src.slice(start,end).replace("import('./address-lookup.mjs')","loadTestAdapter()");
 const markerStart=src.indexOf('function wfLocationDraftEdited('),markerEnd=src.indexOf('async function wfSyncLocationMap(',markerStart);
 for(const mode of ['untouched','manual','round-trip','closed','other-workspace','failed']){
  const addr={value:'隔離門牌'},lng={value:'121.25'},lat={value:'24.85'},hint={},ok={};
  const inputs={address:addr,longitude:lng,latitude:lat};
  const form={dataset:{form:'wf_org_address'},isConnected:true,elements:{namedItem:k=>inputs[k]},
   querySelector:s=>s==='#wfLocationLookupStatus'?hint:ok};
  const button={disabled:false,closest:()=>form};let resolve,reject,scope='A',maps=0;
  const ctx=vm.createContext({wfOrgCanEdit:()=>true,wfWorkspaceScope:()=>scope,
   wfSyncLocationMap:()=>{maps++;},loadTestAdapter:async()=>({lookupWorkAddress:()=>new Promise((r,j)=>{resolve=r;reject=j;})})});
  new vm.Script(src.slice(markerStart,markerEnd)+body).runInContext(ctx);
  const task=ctx.wfLookupLocation(button);await new Promise(setImmediate);
  assert.equal(button.disabled,true);
  if(mode==='manual'||mode==='failed')ctx.wfLocationSetPoint(form,[24.91,121.41]);
  if(mode==='round-trip'){ctx.wfLocationSetPoint(form,[24.91,121.41]);ctx.wfLocationSetPoint(form,[24.85,121.25]);}
  if(mode==='closed')form.isConnected=false;
  if(mode==='other-workspace')scope='B';
  if(mode==='failed')reject(Error('test only'));else resolve({status:'matched',longitude:121.5,latitude:25.1});
  await task;
  assert.equal(maps,mode==='untouched'?1:0);
  assert.equal(Number(lng.value),mode==='untouched'?121.5:mode==='manual'||mode==='failed'?121.41:121.25);
  if(mode==='manual'||mode==='failed'||mode==='round-trip')assert.match(hint.textContent,/保留目前位置/);
  if(form.isConnected)assert.equal(button.disabled,false);
 }
});

test('availability defaults follow the displayed schedule date, not a stale or invalid date',()=>{
 const at=src.indexOf('function showAvailability()'),end=src.indexOf('function wfShiftTemplateConfig(',at);
 const dateAt=src.indexOf('function wfValidWeeklyDate('),dateEnd=src.indexOf('\n',dateAt);
 const app={tab:'schedule',date:'2026-12-23',mode:'demo'};
 const dates={today:'2026-12-16',focus:''};let values;
 function dayAdd(s,n){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
 const field={value:'',addEventListener(){}};
 const form={elements:{starts_at:field,ends_at:field},querySelector:()=>({})};
 const ctx=vm.createContext({app,dayAdd,wfIsEmployeeTrial:()=>false,today:()=>dates.today,wfScheduleMonthFocus:()=>dates.focus,
  memberFilter:()=>'',getSelected:()=>null,selectField:()=>'',input:(_,__,val)=>{values.push(val);return val;},
  $:()=>({querySelector:()=>form}),tzIso:s=>s,wfAvailabilityWindow:()=>({summary:'試算'}),
  showExtraForm:(_,name)=>{assert.equal(name,'availability');}});
 new vm.Script(src.slice(dateAt,dateEnd)+'\n'+src.slice(at,end)).runInContext(ctx);
 const check=(d)=>{values=[];ctx.showAvailability();assert.deepEqual(Array.from(values),[d+'T09:00',d+'T18:00']);};
 check('2026-12-23');dates.focus='2026-12-28';check('2026-12-28');
 app.tab='requests';check(dates.today);app.tab='schedule';dates.focus='';app.date='2026-02-30';check(dates.today);
});

test('availability rejects impossible intervals before trial or signed write but accepts an explicit overnight interval',async()=>{
 const self=src.slice(src.indexOf('function wfAvailabilitySelf('),src.indexOf('function showAvailability('));
 const start=src.indexOf('const extraNames=new Set'),end=src.indexOf('function showExtraForm(',start);
 for(const mode of ['real','demo']){
  const writes=[];
  const ctx=vm.createContext({app:{mode,token:'fixture',tenantId:'qa',user:{id:'account'},data:{members:[{id:'qa-user',user_id:'account',tenant_id:'qa',status:'active'}]}},action:()=>{throw Error('wrong action');},
   wfWorkspaceScope:()=> 'qa',taiDay:s=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,10),demo:(name,data)=>writes.push([name,data]),call:(url,method,data)=>{writes.push([url,method,data]);return [{...data,id:'ffffffff-1111-4222-8333-444444444444',status:'pending'}];},
   reload:()=>{},banner:()=>{},closeModal:()=>{}});
  new vm.Script(self+src.slice(start,end)).runInContext(ctx);
  const submit=(ends_at)=>ctx.action('availability',{member_id:'qa-user',starts_at:'2026-12-23T14:00:00.000Z',ends_at,available:true});
  for(const bad of [undefined,'invalid','2026-12-23T13:59:00.000Z','2026-12-23T14:00:00.000Z']){
   await assert.rejects(submit(bad),bad===undefined||bad==='invalid'?/完整的開始與結束/:/結束時間必須晚於開始/);
  }
  if(mode==='real'){
   await assert.rejects(ctx.action('availability',{member_id:'old-member'}),/在職身分已變更/);
   ctx.app.data.members[0].status='inactive';
   await assert.rejects(submit('2026-12-23T19:00:00.000Z'),/在職身分已變更/);
   ctx.app.data.members[0].status='active';
  }
  assert.equal(writes.length,0);
  await submit('2026-12-23T19:00:00.000Z');
  assert.equal(writes.length,1);
  assert.equal(writes[0][0],mode==='demo'?'availability':'/rest/v1/wm_availability');
 }
});

test('trial admin anomaly periods match Taipei shift starts, not expected punch or end time',()=>{
 const a=src.indexOf('function wfAttendanceCaseDates('),b=src.indexOf('function wfAttendanceCaseKey(',a);
 const c=src.indexOf('function wfTrialAttendanceCasePeriod('),d=src.indexOf('async function wfLoadAttendanceCases(',c);
 const cases=[{id:'overnight',shift_id:'s1',member_id:'m',tenant_id:'qa',expected_at:'2026-12-17T06:00:00+08:00'},
  {id:'midnight',shift_id:'s2',member_id:'m',tenant_id:'qa'},
  {id:'other-member',shift_id:'s1',member_id:'other',tenant_id:'qa'},
  {id:'other-tenant',shift_id:'s1',member_id:'m',tenant_id:'other'}];
 const app={mode:'demo',anomalyFrom:'2026-12-16',anomalyThrough:'2026-12-16',
  data:{attendanceCases:cases,shifts:[{id:'s1',member_id:'m',tenant_id:'qa',starts_at:'2026-12-16T22:00:00+08:00'},
   {id:'s2',member_id:'m',tenant_id:'qa',starts_at:'2026-12-17T00:00:00+08:00'}]}};
 let trial=false;const signed=[{id:'server-authoritative'}];
 const dayAdd=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const ctx=vm.createContext({app,manager:()=>true,wfIsEmployeeTrial:()=>trial,dayAdd,wfAttendanceResult:()=>({rows:signed})});
 new vm.Script(src.slice(a,b)+src.slice(c,d)).runInContext(ctx);
 const ids=()=>Array.from(ctx.wfAttendanceCaseItems(),r=>r.id);
 assert.deepEqual(ids(),['overnight']);
 app.anomalyFrom=app.anomalyThrough='2026-12-17';assert.deepEqual(ids(),['midnight']);
 app.anomalyFrom='2026-12-18';assert.deepEqual(ids(),[]);
 trial=true;assert.equal(ctx.wfAttendanceCaseItems(),cases);
 app.mode='real';assert.equal(ctx.wfAttendanceCaseItems(),signed);
});

test('copying a week uses the focused calendar day and names both weeks before submission',async()=>{
 const a=src.indexOf("else if(a==='copyWeek')"),b=src.indexOf("else if(a==='openInbox')",a);
 const calls=[],messages=[],app={date:'2026-12-03'};
 let accept=false,focus='2026-12-22';
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
 const ctx=vm.createContext({app,dayAdd,wfScheduleMonthFocus:()=>focus,wfValidWeeklyDate:d=>Boolean(d),
  confirm:m=>{messages.push(m);return accept;},action:(n,body)=>calls.push([n,body.week_start])});
 const run=new vm.Script("(async(a)=>{if(false){} "+src.slice(a,b)+"})").runInContext(ctx);
 await run('copyWeek');assert.equal(calls.length,0);
 assert.match(messages[0],/2026-12-21～2026-12-27.*2026-12-28～2027-01-03/);
 accept=true;await run('copyWeek');
 focus='';await run('copyWeek');
 assert.deepEqual(calls,[['copy_week','2026-12-21T00:00:00+08:00'],['copy_week','2026-11-30T00:00:00+08:00']]);
});

test('trial week copy plans from receiving-date eligibility and preserves collision-free overnight drafts',()=>{
 const intervals=src.slice(src.indexOf('function wfShiftInterval('),src.indexOf('function wfTrialNewShiftInstruction'));
 const planner=src.slice(src.indexOf('function wfTrialAdminShiftEligible'),src.indexOf('function wfCanTrialCopyWeek'));
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
 const ctx=vm.createContext({dayAdd,wfValidWeeklyDate:d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d),
  taiDay:t=>new Date(Date.parse(t)+8*36e5).toISOString().slice(0,10),wfTrialMatchingShiftTemplate:()=>null});
 new vm.Script(intervals+planner).runInContext(ctx);
 const row=(x)=>({tenant_id:'trial',member_id:'m',branch_id:'home',status:'published',...x});
 const t=(d,local)=>d+'T'+local+':00+08:00';
 const sample={tenant:{id:'trial',is_demo:true},members:[{id:'m',tenant_id:'trial',branch_id:'home',status:'active'}],
  branches:[{id:'home',tenant_id:'trial'},{id:'remote',tenant_id:'trial'}],
  memberBranches:[row({branch_id:'remote',active_from:'2027-02-05',active_until:'2027-02-06'})],
  shifts:[
   row({id:'overlap',starts_at:t('2027-02-04','09:00'),ends_at:t('2027-02-04','10:00')}),
   row({id:'night',starts_at:t('2027-02-05','22:05'),ends_at:t('2027-02-06','06:15'),notes:'private admin note',trial_employee_instruction:{text:'do not carry'}}),
   row({id:'expired',branch_id:'remote',starts_at:t('2027-02-06','10:17'),ends_at:t('2027-02-06','11:47')}),
   row({id:'adjacent',starts_at:t('2027-02-13','06:15'),ends_at:t('2027-02-13','07:00')}),
   row({id:'existing',starts_at:t('2027-02-11','09:00'),ends_at:t('2027-02-11','10:00')}),
   row({id:'canceled',status:'cancelled',starts_at:t('2027-02-05','08:00'),ends_at:t('2027-02-05','09:00')}),
   row({id:'other-tenant',tenant_id:'other',starts_at:t('2027-02-05','08:00'),ends_at:t('2027-02-05','09:00')})
  ]};
 const original=JSON.stringify(sample);
 const plan=ctx.wfTrialCopyWeekPlan(sample,'2027-02-05');
 assert.equal(plan.dates.monday,'2027-02-01');assert.equal(plan.dates.next,'2027-02-08');
 assert.equal(plan.drafts.length,1);
 assert.equal(plan.drafts[0].starts_at,'2027-02-12T14:05:00.000Z');
 assert.equal(plan.drafts[0].ends_at,'2027-02-12T22:15:00.000Z');
 assert.equal(plan.drafts[0].status,'draft');assert.equal(plan.drafts[0].notes,'');
 assert.equal(plan.drafts[0].trial_employee_instruction,undefined);
 assert.match(plan.rows.find(x=>x.id==='overlap').reason,/重疊班別/);
 assert.match(plan.rows.find(x=>x.id==='expired').reason,/支援授權/);
 assert.equal(JSON.stringify(sample),original);
 sample.memberBranches[0].active_until='2027-02-13';
 assert.equal(ctx.wfTrialCopyWeekPlan(sample,'2027-02-05').drafts.length,2);
 sample.shifts.push(row({id:'new-conflict',status:'draft',starts_at:t('2027-02-12','22:06'),ends_at:t('2027-02-12','23:30')}));
 assert.equal(ctx.wfTrialCopyWeekPlan(sample,'2027-02-05').drafts.length,1);
 assert.notEqual(ctx.wfTrialCopyWeekPlan(sample,'2027-02-05').signature,plan.signature);
});

test('admin week copy guard refuses formal, employee, an authenticated or expired demo state',()=>{
 const gate=src.slice(src.indexOf('function wfCanTrialCopyWeek'),src.indexOf('function wfShowTrialCopyWeek'));
 const app={mode:'demo',tenantId:'demo',tab:'schedule',token:null,user:null};
 const location={search:'?view=trial'};
 let canEdit=true;
 const ctx=vm.createContext({app,location,wfAdminMode:true,wfWebDeepLink:false,DEMO_ID:'demo',URLSearchParams,wfCanEditSchedule:()=>canEdit});
 new vm.Script(gate).runInContext(ctx);
 assert.equal(ctx.wfCanTrialCopyWeek(),true);
 app.token='fixture-signed-in';assert.equal(ctx.wfCanTrialCopyWeek(),false);app.token=null;
 app.user={id:'fixture-user'};assert.equal(ctx.wfCanTrialCopyWeek(),false);app.user=null;
 app.mode='real';assert.equal(ctx.wfCanTrialCopyWeek(),false);app.mode='demo';
 app.tenantId='other';assert.equal(ctx.wfCanTrialCopyWeek(),false);app.tenantId='demo';
 ctx.wfAdminMode=false;assert.equal(ctx.wfCanTrialCopyWeek(),false);ctx.wfAdminMode=true;
 ctx.wfWebDeepLink=true;assert.equal(ctx.wfCanTrialCopyWeek(),false);ctx.wfWebDeepLink=false;
 location.search='?view=workspace';assert.equal(ctx.wfCanTrialCopyWeek(),false);location.search='?view=trial';
 canEdit=false;assert.equal(ctx.wfCanTrialCopyWeek(),false);
});

test('trial approved leave amendment only changes a future original after a scoped review and one ledger recheck',()=>{
 const take=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)+from.length));
 const tenant='trial',at=Date.parse('2026-12-20T08:00:00+08:00');
 const stamp=(day,clock)=>day+'T'+clock+':00+08:00';
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
 const taiDay=value=>new Date(Date.parse(value)+8*36e5).toISOString().slice(0,10);
 const actor={id:'employee',tenant_id:tenant,reports_to:'boss',status:'active'};
 const manager={id:'boss',tenant_id:tenant,status:'active',role:'manager'};
 const peer={id:'peer',tenant_id:tenant,status:'active',role:'manager'};
 const request={id:'original',tenant_id:tenant,member_id:actor.id,kind:'leave',leave_kind:'annual',status:'approved',
  starts_at:stamp('2026-12-29','10:30'),ends_at:stamp('2026-12-29','12:00'),decided_at:new Date(at).toISOString(),decided_by:manager.id};
 const original={...request};
 const data={tenant:{id:tenant,is_demo:true},members:[actor,manager,peer],requests:[request],leaveAmendments:[],
  leaveCancellations:[],closures:[],leavePolicies:[{id:'policy',tenant_id:tenant,leave_kind:'annual',label:'annual',
   yearly_basis:'calendar',approval_levels:1,balance_required:true,carryover_hours:0.5,effective_from:'2026-01-01',is_active:true}],
  entitlements:[{tenant_id:tenant,member_id:actor.id,year:2026,leave_kind:'annual',hours:1.5}]};
 const add=(key,value)=>data[key].push({id:'amend-'+data[key].length,tenant_id:tenant,...value});
 const ctx=vm.createContext({dayAdd,taiDay,tzIso:l=>l+':00+08:00',
  wfValidWeeklyDate:d=>dayAdd(d,0)===d,
  wfTrialReviewScope:(data,member,kind,who)=>member.id!==who.id&&who.role==='manager'&&who.id===member.reports_to&&kind==='leave_amendment'});
 new vm.Script(take('function wfTrialLeavePolicies','function wfTrialMonth')+
  take('function wfEligibleOwnLeaveChange','function wfAssertOwnLeaveChange')+
  take('function wfLeaveAmendPayload','function wfShowLeaveAmendment')+
  take('function wfTrialPeriodIsClosed','function wfTrialLeaveCancelSnapshot')+
  take('function wfTrialLeaveStamp','function wfTrialLeaveApprovalSnapshot')+
  take('function wfPublishedCoverageSlices','async function wfReadTenantKeyset')+
  take('function wfTrialLeaveAmendmentReviewer','function wfTrialOwnLeaveChangeControls')).runInContext(ctx);
 const scope=(who,id,what)=>ctx.wfTrialLeaveAmendmentScope(data,who,id,what,at);
 const submit=()=>ctx.wfTrialApplyLeaveAmendment(data,actor,{id:request.id,decision:'submit',proof:scope(actor,request.id,'submit').proof,
  start:'2026-12-29T11:00',end:'2026-12-29T13:00',note:'試用改期'},new Date(at).toISOString(),add);
 assert.equal(scope(peer,request.id,'submit'),null);
 data.leavePolicies[0].approval_levels=2;assert.equal(scope(actor,request.id,'submit'),null);data.leavePolicies[0].approval_levels=1;
 data.leaveCancellations.push({id:'cancel',tenant_id:tenant,member_id:actor.id,request_id:request.id,status:'pending'});
 assert.equal(scope(actor,request.id,'submit'),null);data.leaveCancellations.pop();
 data.leavePolicies.push({...data.leavePolicies[0],id:'new-policy-version',effective_from:'2026-12-30'});
 const crossPolicy={id:request.id,decision:'submit',proof:scope(actor,request.id,'submit').proof,
  start:'2026-12-30T11:00',end:'2026-12-30T13:00',note:'不同版本不能自動准假'};
 assert.throws(()=>ctx.wfTrialApplyLeaveAmendment(data,actor,crossPolicy,new Date(at).toISOString(),add),/假別版本/);
 data.leavePolicies.pop();
 submit();const row=data.leaveAmendments[0];
 assert.equal(row.status,'pending');assert.deepEqual(request,original);
 assert.equal(scope(actor,request.id,'submit'),null);
 assert.equal(scope(actor,row.id,'approved'),null);
 assert.equal(scope(peer,row.id,'approved'),null);
 const open=scope(manager,row.id,'approved');
 const approve={id:row.id,decision:'approved',proof:open.proof,note:'',
  rosterReview:{impact:ctx.wfTrialLeaveAmendmentRosterImpact(data,open),acknowledged:false}};
 const reject={id:row.id,decision:'rejected',proof:scope(manager,row.id,'rejected').proof,note:'舊駁回視窗'};
 const act=()=>ctx.wfTrialApplyLeaveAmendment(data,manager,approve,new Date(at).toISOString(),add);
 data.requests.push({...request,id:'late',status:'pending',starts_at:stamp('2026-12-29','12:15'),ends_at:stamp('2026-12-29','12:30')});
 assert.throws(act,/重疊/);assert.deepEqual(request,original);assert.equal(row.status,'pending');
 data.requests.pop();
 data.closures.push({tenant_id:tenant,year:2026,month:12});
 assert.throws(act,/沒有異動/);data.closures.pop();
 const correctCarry=data.leavePolicies[0].carryover_hours;
 data.leavePolicies[0].carryover_hours=0;
 assert.throws(act,/沒有異動/);
 data.leavePolicies[0].carryover_hours=correctCarry;
 data.entitlements[0].hours=1.25;
 assert.throws(act,/可用/);assert.deepEqual(request,original);
 data.entitlements[0].hours=1.5;
 act();
 assert.equal(row.status,'approved');assert.equal(request.id,original.id);assert.equal(request.decided_at,original.decided_at);
 assert.equal(row.original_starts_at,original.starts_at);assert.equal(request.starts_at,row.proposed_starts_at);
 assert.equal(request.trial_leave_version,1);assert.equal(row.approved_version,1);
 const balance=ctx.wfTrialLeaveBalance(data,actor,data.leavePolicies[0],'2026-12-29');
 assert.equal(balance.approved_hours,2);assert.equal(balance.pending_hours,0);assert.equal(balance.remaining_hours,0);
 assert.throws(act,/沒有異動/);
 assert.throws(()=>ctx.wfTrialApplyLeaveAmendment(data,manager,reject,new Date(at).toISOString(),add),/沒有異動/);
});

test('Schedule cards show the actual Taiwan end date for overnight and cross-year shifts',()=>{
 const start=src.indexOf('function wfScheduleCardTime(');
 const end=src.indexOf('function dateCard(',start);
 assert.ok(start>=0&&end>start);
 const timeZone='Asia/Taipei';
 const taiDay=x=>new Intl.DateTimeFormat('en-CA',{timeZone}).format(new Date(x));
 const taiTime=x=>new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(x));
 const card=new Function('taiDay','taiTime','esc',src.slice(start,end)+';return wfScheduleCardTime')(taiDay,taiTime,String);
 assert.equal(card({starts_at:'2032-12-31T01:00:00Z',ends_at:'2032-12-31T09:00:00Z'}),'<span>09:00–17:00</span>');
 assert.match(card({starts_at:'2032-12-30T14:00:00Z',ends_at:'2032-12-30T22:00:00Z'}),/22:00–06:00.*結束日：2032-12-31/);
 assert.match(card({starts_at:'2032-12-31T14:00:00Z',ends_at:'2032-12-31T22:00:00Z'}),/22:00–06:00.*結束日：2033-01-01/);
 assert.match(src.slice(end,src.indexOf("$('appContent').addEventListener",end)),/wfScheduleCardTime\(x\)/);
});

import "./workforce-shared-schedule-receipt.test.mjs";

test('leave, overtime and correction drafts share the same pre-submit workspace guard',()=>{
 const f=leavePolicyFormFixture();
 for(const kind of ['leave','overtime','correction']){
  f.form.dataset={form:'request',requestKind:kind};
  assert.doesNotThrow(()=>f.env.wfCheckRequestFormScope(f.form));
 }
 f.changeScope();
 for(const kind of ['leave','overtime','correction']){
  f.form.dataset={form:'request',requestKind:kind};
  assert.throws(()=>f.env.wfCheckRequestFormScope(f.form),/請重新開啟申請/);
 }
 assert.match(src,/if\(form.dataset.form==='request'\)\{\s*wfCheckRequestFormScope\(form\);/);
 assert.match(src,/querySelector\('form\[data-form="request"\]'\)[\s\S]*?wfRequestFormScopes.set\(form,wfWorkspaceScope\(\)\)/);
});

test('calendar redraw keeps keyboard focus only within its own date navigation toolbar',()=>{
 const start=src.indexOf('function schedule(){');
 const end=src.indexOf('// A selected month day filters display only',start);
 assert.ok(start>=0&&end>start);
 let restored=[],controls={activeElement:null},content={ownerDocument:controls,querySelector:s=>({focus:o=>restored.push([s,o.preventScroll])})};
 const ctx=vm.createContext({document:controls,$:()=>content,app:{date:'2026-12-16'},wfPeriodCalendarContext:()=>null,
  calendarRows:()=>[],wfScheduleMonthFocus:()=>'',dayAdd:()=> '2026-12-16',heading:()=>{},wfCanEditSchedule:()=>false,
  dateCard:()=>'',esc:x=>x,panel:()=>'',table:()=>'',tr:x=>x});
 vm.runInContext(src.slice(start,end),ctx);
 for(const [control,selector] of [[{id:'weekPicker'},'#weekPicker'],[{dataset:{action:'nextWeek'}},'[data-action="nextWeek"]'],
   [{dataset:{action:'todayWeek'}},'[data-action="todayWeek"]']]){
  controls.activeElement={...control,closest:()=>true};ctx.schedule();assert.deepEqual(restored.pop(),[selector,true]);
 }
 controls.activeElement={dataset:{action:'nextWeek'},closest:()=>false};ctx.schedule();
 controls.activeElement={dataset:{action:'unrelated'},closest:()=>true};ctx.schedule();
 assert.deepEqual(restored,[]);assert.match(content.innerHTML,/<label for="weekPicker">/);
});

test('leave amendment rejects unchanged or invalid periods locally without sending a request',async()=>{
 const helper=src.slice(src.indexOf('function wfLeaveAmendPayload('),src.indexOf('function wfShowLeaveAmendment('));
 const start=src.indexOf('const wfLeaveAmendFlights=new WeakSet();');
 const listener=src.slice(start,src.indexOf('\n},true);',start)+9);
 assert.ok(start>=0);
 const listeners=[],notices=[],calls=[];
 const original={starts_at:'2099-05-01T01:00:00Z',ends_at:'2099-05-01T04:00:00Z'};
 const context=vm.createContext({
  $:()=>({addEventListener:(_,fn)=>listeners.push(fn),contains:()=>true,querySelector:()=>null}),wfWorkspaceScope:()=> 'qa',app:{mode:'real',token:'qa'},
  FormData:class {constructor(form){this.form=form;} entries(){return Object.entries(this.form.values);}},
  tzIso:value=>new Date(value+':00+08:00').toISOString(),
  wfValidWeeklyDate:day=>Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day,
  wfAssertOwnLeaveChange:()=>original,
  call:async(...args)=>calls.push(args),banner:(...args)=>notices.push(args),closeModal(){},reload:async()=>{},
 });
 vm.runInContext(helper+listener,context);
 const button={disabled:false},form={dataset:{form:'wf_leave_amend_request'},querySelector:()=>button};
 const valid={p_request:'QA',p_start:'2099-05-02T09:00',p_end:'2099-05-02T12:00',p_reason:'  行程有變  '};
 for(const [override,message] of [
  [{p_start:'2099-05-01T09:00',p_end:'2099-05-01T12:00'},/新舊請假期間相同/],
  [{p_start:'2099-02-31T09:00'},/起訖不正確/],
  [{p_end:'2099-06-03T12:00'},/不得超過 31 天/],
  [{p_start:'2001-05-02T09:00',p_end:'2001-05-02T12:00'},/晚於現在/],
  [{p_reason:'   '},/3 至 500 字/],
 ]){
  form.values={...valid,...override};
  await listeners[0]({target:form,preventDefault(){},stopImmediatePropagation(){}});
  assert.equal(button.disabled,false);
  assert.match(notices.at(-1)[0],message);
 }
 assert.equal(calls.length,0);
 form.values=valid;
 await listeners[0]({target:form,preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(calls.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0][2])),{
  p_request:'QA',p_start:'2099-05-02T01:00:00.000Z',p_end:'2099-05-02T04:00:00.000Z',p_reason:'行程有變',
 });
});

test('location save confirmation requires the returned row to match branch, tenant and saved values',()=>{
 const srcPart=src.slice(src.indexOf('function wfLocationSaveReceipt('),src.indexOf('function wfOrgAddressEdit('));
 const verify=vm.runInNewContext(srcPart+';wfLocationSaveReceipt');
 const tenant='tenantA',id='11111111-1111-4111-8111-111111111111';
 const values={name:'測試據點',address:null,gps_required:true,radius_m:120,latitude:25.033,longitude:121.565};
 const actual={tenant_id:tenant,id,...values};
 assert.equal(verify([actual],tenant,id,values),true);
 assert.equal(verify([actual],tenant,'',values),true);
 for(const invalid of [null,[],[null],[actual,actual],[{...actual,tenant_id:'other'}],[{...actual,id:'22222222-2222-4222-8222-222222222222'}],[{...actual,latitude:25.032}],[{...actual,address:''}]]){
  assert.equal(verify(invalid,tenant,id,values),false);
 }
 assert.match(src,/const receipt=id\?await call[\s\S]+if\(!wfLocationSaveReceipt\(receipt,tenant,id,values\)\)[\s\S]+地點已儲存/);
});

test('historical org rejects impossible Taipei date-times without UTC normalization',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=app.indexOf(" if(type==='wf_org_history'){");
 const dateCode=app.slice(app.indexOf("  try{",start)+6,app.indexOf('   let snapshot;',start));
 const functions=app.split('\n').filter(x=>x.startsWith('function dayAdd(')||x.startsWith('function wfValidWeeklyDate(')).join('\n');
 const testAt=new Function('f',functions+'\n'+dateCode+'\nreturn iso;');
 for(const at of ['2026-02-30T10:00','2025-02-29T08:00','2026-04-31T09:00','2026-01-01T24:00','','2026-01-01T00:00:00'])
  assert.throws(()=>testAt({at}),/有效時間/);
 assert.equal(testAt({at:'2024-02-29T00:00'}),'2024-02-28T16:00:59.000Z');
});

test('location restore keeps the saved address and coordinates together without dropping other edits',()=>{
 const a=src.indexOf('function wfLocationDraftEdited('),b=src.indexOf('async function wfSyncLocationMap(',a);
 const ctx=vm.createContext({});
 new vm.Script(src.slice(a,b)).runInContext(ctx);
 const inputs={address:{value:'原地點'},latitude:{value:'25.033976007'},longitude:{value:'121.564530008'},
  radius_m:{value:'145'},gps_required:{value:'true'},name:{value:'保留新名稱'}};
 const reset={disabled:false},status={};
 const form={elements:{namedItem:k=>inputs[k]},querySelector:s=>s==='#wfLocationReset'?reset:status};
 form.wfLocationBaseline=ctx.wfLocationDraftPosition(form);
 ctx.wfLocationResetAvailability(form);assert.equal(reset.disabled,true);
 inputs.address.value='新地址'; inputs.latitude.value=inputs.longitude.value='';
 ctx.wfLocationResetAvailability(form);assert.equal(reset.disabled,false);
 // A new lookup or manual edit must not replace the location captured at open.
 ctx.wfLocationSetPoint(form,[24.9,121.2]);assert.equal(reset.disabled,false);
 const generation=form.wfLocationDraftVersion;
 ctx.wfRestoreLocationPosition(form);
 assert.equal(form.wfLocationDraftVersion,generation+1);
 assert.equal(reset.disabled,true);
 assert.deepEqual([inputs.address.value,inputs.latitude.value,inputs.longitude.value],['原地點','25.033976007','121.564530008']);
 assert.deepEqual([inputs.radius_m.value,inputs.gps_required.value,inputs.name.value],['145','true','保留新名稱']);
 assert.match(status.textContent,/已恢復原始地址與座標/);
 assert.equal((src.match(/wfLocationBaseline=wfLocationDraftPosition\(form\)/g)||[]).length,1);
});

test('availability interval rejects incomplete, reversed and zero-length windows, then previews exact Taiwan duration',()=>{
 const helper=src.slice(src.indexOf('function wfAvailabilityWindow('),src.indexOf('function wfTrialAvailabilityCutoff('));
 const taiDay=src.split(String.fromCharCode(10)).find(line=>line.startsWith('function taiDay('));
 const fn=new vm.Script([taiDay,helper,'wfAvailabilityWindow'].join(String.fromCharCode(10))).runInNewContext();
 const start='2026-12-25T14:00:00.000Z';
 assert.match(fn(start,'2026-12-24T22:00Z').error,/結束日期改為隔天/);
 assert.match(fn(start,start).error,/晚於開始/);
 assert.match(fn('',start).error,/完整/);
 assert.match(fn(start,'非日期').error,/完整/);
 assert.equal(fn(start,'2026-12-25T22:00Z').summary,'台灣時間：跨日，共 8 小時');
 assert.equal(fn(start,'2026-12-25T15:30Z').summary,'台灣時間：同日，共 1 小時 30 分鐘');
 assert.equal(fn(start,'2026-12-25T14:01Z').minutes,1);
 assert.match(src,/wfAvailabilityWindow\(data.starts_at,data.ends_at\)/);
});

test('employee trial submission observes configured cutoff, including exact boundary and invalid policies',()=>{
 const a=src.indexOf('function wfTrialAvailabilityCutoff('),b=src.indexOf('function showAvailability(',a);
 const fn=new vm.Script(src.slice(a,b)+';wfTrialAvailabilityCutoff').runInNewContext();
 const now=Date.parse('2026-12-18T08:00:00+08:00'),plus=n=>new Date(now+n*3600000).toISOString();
 assert.match(fn({cutoff_hours:48},plus(47.99),now).error,/48 小時/);
 assert.match(fn({cutoff_hours:48},plus(48),now).error,/48 小時/);
 assert.equal(fn({cutoff_hours:48},plus(48.01),now).error,null);
 assert.match(fn({cutoff_hours:0},plus(0),now).error,/0 小時/);
 assert.equal(fn({cutoff_hours:0},plus(0.01),now).error,null);
 assert.match(fn({cutoff_hours:337},plus(1000),now).error,/無法確認/);
 assert.match(fn({cutoff_hours:24},'malformed',now).error,/有效的開始時間/);
 assert.match(src,/if\(wfIsEmployeeTrial\(\)\)\{\s*if\(data.member_id!==wfTrialActor\(d\)\?\.id\)[\s\S]*?wfTrialAvailabilityCutoff\(d.availabilityPolicy,data.starts_at\)/);
});

test('trial HR preview uses actual legacy roster scope without enabling unsaved rules',()=>{
 const a=src.indexOf('function wfTrialScheduleVisibility('),b=src.indexOf('function wfTrialSharedSchedule(',a);
 const o=src.indexOf('function wfOrgChain('),p=src.indexOf('function wfOrgMaxDepth(',o);
 const r=src.indexOf('function wfVisibilityMemberIds('),s=src.indexOf('let wfVisibilityState=',r);
 const ctx=vm.createContext({});
 new vm.Script(src.slice(o,p)+src.slice(r,s)+src.slice(a,b)).runInContext(ctx);
 const dept=(id,parent_department_id)=>({id,parent_department_id});
 const member=(id,department_id,extra={})=>({id,department_id,status:'active',role:'employee',...extra});
 const actor=member('a','unit'),manager=member('m','unit',{role:'manager',org_managed_unit_ids:['unit']});
 const demo={attendanceRules:{org_schedule_level:0,org_schedule_scope:0},departments:[dept('root',null),dept('unit','root'),dept('sub','unit'),dept('other','root')],
  members:[actor,manager,member('peer','unit'),member('subordinate','sub'),member('outsider','other'),member('inactive','unit',{status:'inactive'})]};
 const ids=(who,view='org')=>[...ctx.wfTrialScheduleVisibility(demo,who,view).ids].sort();
 const company=['a','m','outsider','peer','subordinate'];
 assert.deepEqual(ids(actor),['a','m','peer','subordinate']);
 assert.deepEqual(ids(actor,'mine'),['a']);
 demo.attendanceRules.org_schedule_level=-1;
 assert.deepEqual(ids(actor),company);
 demo.attendanceRules.org_schedule_level=-2;
 assert.deepEqual(ids(actor),['a']);
 assert.deepEqual(ids(manager),['a','m','peer','subordinate']);
 demo.scheduleVisibility={enabled:true,rules:[{actor_member:'a',effect:'allow',scopes:['company']},
  {actor_member:'a',effect:'deny',scopes:['company'],target_member:'outsider'}]};
 assert.deepEqual(ids(actor),['a','m','peer','subordinate']);
 assert.deepEqual(ids(actor,'mine'),['a']);
 assert.match(src,/const \{ids\}=wfTrialScheduleVisibility\(app.data,actor\);/);
 assert.match(src,/\{scope,label,ids\}=wfTrialScheduleVisibility\(data,wfTrialEmployee\(\),view\)/);
 assert.match(src,/!state.config.enabled&&app.mode!=='demo'/);
});

test('trial schedule shows only personal cross-store grants and labels Taiwan inclusive dates',()=>{
 const a=src.indexOf('function wfTrialOwnBranchSupport('),b=src.indexOf('function wfTrialOwnBranchSupportPanel(',a);
 const valid=date=>typeof date==='string'&&/^2026-12-(?:0[1-9]|[12][0-9]|3[01])$/.test(date);
 const ctx=vm.createContext({wfValidWeeklyDate:valid});
 const own=new vm.Script(src.slice(a,b)+';wfTrialOwnBranchSupport').runInContext(ctx);
 const member={id:'own',tenant_id:'company',branch_id:'home',status:'active'};
 const row=(from,until,extra={})=>({member_id:'own',tenant_id:'company',branch_id:'east',active_from:from,active_until:until,...extra});
 const data={tenant:{id:'company'},branches:[{id:'home',tenant_id:'company',name:'總店'},{id:'east',tenant_id:'company',name:'東店'},
  {id:'foreign',tenant_id:'elsewhere',name:'其他企業'}],memberBranches:[
  row('2026-12-20',null),row('2026-12-10','2026-12-12'),row('2026-12-08','2026-12-11'),
  row('2026-12-10',null,{member_id:'other'}),row('2026-12-10',null,{tenant_id:'elsewhere'}),
  row('2026-12-10',null,{branch_id:'foreign'}),row('2026-12-10',null,{branch_id:'home'}),
  row('2026-12-21','2026-12-20'),row('broken',null),row('2026-12-18',0)
 ]};
 assert.deepEqual(Array.from(own(data,member,'2026-12-12'),x=>[x.name,x.from,x.until,x.state]),[
  ['東店','2026-12-10','2026-12-12','active'],
  ['東店','2026-12-20',null,'upcoming'],
  ['東店','2026-12-08','2026-12-11','ended']
 ]);
 assert.deepEqual(Array.from(own(data,{...member,status:'inactive'},'2026-12-12')),[]);
 assert.deepEqual(Array.from(own(data,{...member,tenant_id:'other'},'2026-12-12')),[]);
 assert.match(src,/不是已排定的班次；實際工作時間請等主管發布班次/);
 assert.match(src,/wfTrialOwnBranchSupportPanel\(app.data,me,date\)/);
 assert.doesNotMatch(src,/wfTrialOwnBranchSupportPanel\(app.data,me,today\(\)\)/);
});

test('trial draft branch preview matches the actual eligibility check without touching draft or roster',()=>{
 const a=src.indexOf('function wfTrialAdminShiftEligible('),b=src.indexOf('function wfTrialAdminShiftTransition(',a);
 const ctx=vm.createContext({wfValidWeeklyDate:day=>['2026-12-28','2026-12-29','2026-12-30'].includes(day),
  tzIso:local=>new Date(local+':00+08:00').toISOString(),
  taiDay:value=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,10)});
 new vm.Script(src.slice(a,b)).runInContext(ctx);
 const data={tenant:{id:'T'},members:[
  {tenant_id:'T',id:'own',branch_id:'home',status:'active'},
  {tenant_id:'T',id:'another',branch_id:'home',status:'active'},
  {tenant_id:'foreign',id:'foreign-member',branch_id:'home',status:'active'}],
  branches:[{tenant_id:'T',id:'home'},{tenant_id:'T',id:'east'},{tenant_id:'foreign',id:'foreign-branch'}],
  memberBranches:[{tenant_id:'T',member_id:'own',branch_id:'east',active_from:'2026-12-29',active_until:'2026-12-29'},
  {tenant_id:'foreign',member_id:'another',branch_id:'east',active_from:'2026-12-29'}]};
 const original=structuredClone(data);
 for(const day of ['2026-12-28','2026-12-29','2026-12-30']){
  const shift={member_id:'own',branch_id:'east',starts_at:day+'T22:01'};
  const actual=ctx.wfTrialShiftBranchPreview(data,shift);
  assert.equal(actual.eligible,day==='2026-12-29');
  assert.ok(actual.reason.includes(day));
  for(const [member_id,branch_id] of [['another','east'],['foreign-member','home'],['own','foreign-branch']])
   assert.equal(ctx.wfTrialShiftBranchPreview(data,{...shift,member_id,branch_id}).eligible,false);
  assert.equal(ctx.wfTrialShiftBranchPreview(data,{...shift,branch_id:'home'}).eligible,true);
  assert.equal(ctx.wfTrialShiftBranchPreview(data,{...shift,starts_at:day+'T24:05'}).eligible,false);
 }
 assert.deepEqual(data,original);
});

test('trial HR can publish only a reviewed valid draft and cancel without destroying its identity',()=>{
 const a=src.indexOf('function wfTrialAdminShiftEligible('),b=src.indexOf('// Mirror the recent same-kind punch guard',a);
 const ctx=vm.createContext({taiDay:value=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,10)});
 new vm.Script(src.slice(a,b)).runInContext(ctx);
 const shift={id:'X',tenant_id:'T',member_id:'a',branch_id:'secondary',starts_at:'2026-12-21T22:00:00+08:00',status:'draft',updated_at:'2026-12-18T01:00:00Z'};
 const change={status:'published',expected_status:'draft',expected_updated_at:'2026-12-18T01:00:00Z'};
 const staff={id:'a',tenant_id:'T',branch_id:'home',status:'active'};
 const data={tenant:{id:'T'},members:[staff],branches:[{id:'home',tenant_id:'T'},{id:'secondary',tenant_id:'T'}],memberBranches:[]};
 assert.throws(()=>ctx.wfTrialAdminShiftTransition(data,shift,change),/沒有這間門市/);
 data.memberBranches=[{tenant_id:'T',member_id:'a',branch_id:'secondary',active_from:'2026-12-21',active_until:'2026-12-21'}];
 assert.doesNotThrow(()=>ctx.wfTrialAdminShiftTransition(data,shift,change));
 assert.throws(()=>ctx.wfTrialAdminShiftTransition(data,{...shift,updated_at:'2026-12-18T02:00:00Z'},change),/已變更/);
 assert.throws(()=>ctx.wfTrialAdminShiftTransition(data,{...shift,tenant_id:'elsewhere'},change),/已變更/);
 assert.throws(()=>ctx.wfTrialAdminShiftTransition(data,{...shift,updated_at:undefined},{...change,expected_updated_at:undefined}),/已變更/);
 const published={...shift,status:'published',updated_at:'2026-12-18T03:00:00Z'};
 assert.throws(()=>ctx.wfTrialAdminShiftTransition(data,published,{...change,expected_status:'published',expected_updated_at:'2026-12-18T03:00:00Z'}),/已變更/);
 staff.status='inactive';
 assert.doesNotThrow(()=>ctx.wfTrialAdminShiftTransition(data,published,{status:'cancelled',expected_status:'published',expected_updated_at:'2026-12-18T03:00:00Z'}));
 assert.equal(published.id,'X');
 assert.match(src,/app.mode==='demo'&&app.tab==='schedule'\?wfTrialRosterSection\(main\):null/);
 assert.match(src,/試用排班請先儲存草稿/);
});

test('trial attendance closure rechecks the persisted employee explanation rather than the open form',async()=>{
 const a=src.indexOf('function wfTrialAttendanceSnapshot('),b=src.indexOf('async function wfSubmitTrialAttendanceResolution(',a);
 const i=src.indexOf("async function demo(action='snapshot'"),j=src.indexOf('async function query(',i);
 const row={id:'case-a',tenant_id:'T',member_id:'member-a',shift_id:'shift-a',status:'open',kind:'late',
  expected_at:'2026-12-18T01:00:00Z',observed_at:'2026-12-18T01:15:00Z',
  employee_note:'原先說明',employee_noted_at:'2026-12-18T02:00:00Z'};
 const raw={tenant:{id:'T'},attendanceCases:[row],punches:[{id:'unchanged'}]};
 let stored=structuredClone(raw),persisted=0,employee=false;
 const ctx=vm.createContext({DEMO_ID:'T',crypto:globalThis.crypto,
  wfTrialRead:()=>structuredClone(stored),wfTrialBalances:()=>{},
  wfTrialPersist:d=>{stored=d;persisted++;},wfIsEmployeeTrial:()=>employee,manager:()=>true});
 new vm.Script(src.slice(a,b)+src.slice(i,j)).runInContext(ctx);
 const submitted=ctx.wfTrialAttendanceSnapshot(row),request={id:row.id,note:'已查閱並核對',reviewed:submitted};
 stored.attendanceCases[0].employee_note='更新後的說明';
 stored.attendanceCases[0].employee_noted_at='2026-12-18T02:01:00Z';
 const updated=await ctx.demo('attendance_resolve',request);
 assert.equal(updated.reviewChanged.employee_note,'更新後的說明');
 assert.equal(stored.attendanceCases[0].status,'open');assert.equal(persisted,0);
 const nowReviewed=ctx.wfTrialAttendanceSnapshot(updated.reviewChanged);
 for(const version of [null,{...nowReviewed,tenant:'OTHER'},{...nowReviewed,member:'OTHER'},
  {...nowReviewed,shift:'OTHER'}]){
  await assert.rejects(ctx.demo('attendance_resolve',{...request,reviewed:version}),/異常案件已變更/);
 }
 assert.equal(ctx.wfTrialAttendanceResolutionVersion('T',updated.reviewChanged,{...nowReviewed,notedAt:submitted.notedAt}),'changed');
 employee=true;
 await assert.rejects(ctx.demo('attendance_resolve',{...request,reviewed:nowReviewed}),/管理者/);
 employee=false;
 assert.equal(persisted,0);
 await ctx.demo('attendance_resolve',{...request,reviewed:nowReviewed});
 assert.equal(persisted,1);assert.equal(stored.attendanceCases[0].status,'resolved');
 assert.equal(stored.attendanceCases[0].employee_note,'更新後的說明');
 assert.deepEqual(stored.punches,raw.punches);
 await assert.rejects(ctx.demo('attendance_resolve',{...request,reviewed:nowReviewed}),/異常案件已變更或結案/);
 assert.equal(persisted,1);
});

test('employee trial creates requests and notifications only when the assigned manager can review the exact request type',async()=>{
 const a=src.indexOf('function wfTrialRoutedRequestKind('),b=src.indexOf('const wfTrialApplicantFields=',a);
 const i=src.indexOf("async function demo(action='snapshot'"),j=src.indexOf('async function query(',i);
 const member={id:'a',tenant_id:'T',status:'active',role:'employee',reports_to:'m',department_id:'unit'};
 const reviewer={id:'m',tenant_id:'T',status:'active',role:'manager',org_review_enabled:true,org_review_kinds:['leave']};
 const base={tenant:{id:'T'},members:[member,reviewer],departments:[{id:'unit'}],requests:[],notifications:[]};
 let saved=structuredClone(base),writes=0;
 const ctx=vm.createContext({app:{trialEmployeeCode:'W003'},DEMO_ID:'T',crypto:globalThis.crypto,
  wfTrialRead:()=>structuredClone(saved),wfTrialBalances:()=>{},
  wfTrialPersist:d=>{saved=d;writes++;},wfIsEmployeeTrial:()=>true,wfTrialActor:d=>d.members[0],
  wfOrgChain:(id,units)=>units.filter(x=>x.id===id),kind:k=>k==='overtime'?'加班':k});
 new vm.Script(src.slice(a,b)+src.slice(i,j)).runInContext(ctx);
 assert.equal(ctx.wfTrialRequestReviewer(base,member,'leave')?.id,'m');
 for(const type of ['correction','overtime','swap','unsupported'])assert.equal(ctx.wfTrialRequestReviewer(base,member,type),null);
 for(const attributes of [
  {tenant_id:'another-workspace'},{role:'hr'},{role:'owner'},{status:'inactive'},
  {org_review_enabled:false},{org_managed_unit_ids:['elsewhere']},{id:'unrelated'}
 ]){
  assert.equal(ctx.wfTrialRequestReviewer({...base,members:[member,{...reviewer,...attributes}]},member,'leave'),null);
 }
 const data={member_id:'a',kind:'overtime',reason:'整理資料'};
 await assert.rejects(ctx.demo('request',data),err=>err.code==='trial_request_reviewer_unavailable');
 assert.equal(writes,0);assert.equal(saved.requests.length,0);assert.equal(saved.notifications.length,0);
 saved.members[1].org_review_kinds.push('overtime');
 await ctx.demo('request',data);
 assert.equal(writes,1);assert.equal(saved.requests.length,1);assert.equal(saved.notifications.length,1);
 assert.equal(saved.requests[0].reviewer_member_id,'m');
 assert.equal(saved.notifications[0].recipient_member_id,'m');
 saved.members[1].org_review_enabled=false;
 assert.equal(ctx.wfTrialRequestReviewer(saved,saved.members[0],'overtime',saved.requests[0].reviewer_member_id),null);
 assert.equal(saved.requests[0].status,'pending');
 assert.equal(saved.requests[0].reviewer_member_id,'m');
});

test('scheduled organization rows name the submitted target, suppress foreign details and keep exact references',()=>{
 const a=src.indexOf('function wfOrgPlanLabel('),b=src.indexOf('function wfOrgAdvancedPanel(',a);
 const ctx=vm.createContext({});new vm.Script(src.slice(a,b)).runInContext(ctx);
 const d={tenant:{id:'T'},departments:[{id:'P',name:'總處'}],members:[{id:'m',display_name:'小美'}]};
 const plan=(id,units,members=[])=>({id,payload:{format:'work-org-v1',tenant_id:'T',units,members}});
 const A=plan('a',[{id:'a',name:'總店',parent_department_id:null}]),B=plan('b',[{id:'b',name:'門市',parent_department_id:'P'}]);
 assert.equal(ctx.wfOrgPlanLabel(A,d),'總店（預定上級：無（獨立體系））');
 assert.equal(ctx.wfOrgPlanLabel(B,d),'門市（預定上級：總處）');
 assert.equal(ctx.wfOrgPlanLabel(plan('c',[],[{id:'m'}]),d),'人員：小美');
 assert.equal(ctx.wfOrgPlanLabel({...B,payload:{...B.payload,tenant_id:'X'}},d),'未提供對象明細');
 assert.equal(ctx.wfOrgPlanLabel({id:'only',units:1,members:0},d),'未提供對象明細');
 assert.notEqual(ctx.wfOrgPlanReference(A),ctx.wfOrgPlanReference(B));
});

test('employee trial one-way cover needs exact eligible scope and both approvals before one shift changes',()=>{
 const section=(from,to)=>{const a=src.indexOf(from),b=src.indexOf(to,a+from.length);assert.ok(a>0&&b>a);return src.slice(a,b);};
 const {state,offer,run,slots}=new Function('DEMO_ID','taiDay',
  section('function wfTrialSwapSlot(','function wfTrialSwapPair(')+
  section('function wfTrialCoverState(','function wfAttendanceRulePayload(')+
  section('function wfTrialAdminShiftEligible(','function wfTrialAdminShiftTransition(')+
  section('function wfTrialCanReview(','const wfTrialApplicantFields=')+
  ';return {state:wfTrialCoverState,offer:wfTrialCoverOffer,run:wfTrialApplyCover,slots:wfTrialCoverSlots};'
 )('demo',x=>new Date(Date.parse(x)+8*3600000).toISOString().slice(0,10));
 const tenant_id='demo',member=(id,role='employee',reports_to='m',branch_id='A')=>({id,role,reports_to,branch_id,tenant_id,status:'active'});
 const from=member('f'),to=member('t'),supervisor=member('m','manager',null),other=member('x','employee','m2'),out=member('m2','manager',null);
 const starts_at=new Date(Date.now()+2*86400000).toISOString(),ends_at=new Date(Date.parse(starts_at)+3600000).toISOString();
 const entry={id:'source',tenant_id,member_id:'f',branch_id:'A',status:'published',starts_at,ends_at,updated_at:starts_at};
 const sibling={...entry,id:'other-shift',member_id:'t',starts_at:ends_at,ends_at:new Date(Date.parse(ends_at)+3600000).toISOString()};
 const d={tenant:{id:tenant_id},branches:[{id:'A',tenant_id},{id:'B',tenant_id}],members:[from,to,supervisor,other,out],shifts:[entry,sibling],requests:[],notifications:[]};
 const now=new Date().toISOString(),find=(k,id)=>d[k].find(x=>x.id===id);
 const add=(k,x)=>{const row={id:k+'-'+d[k].length,tenant_id,...x};d[k].push(row);return row;};
 const exec=(name,input,actor)=>run(d,'trial_cover_'+name,input,actor,now,find,add);
 const payload={source_shift_id:entry.id,target_member_id:to.id,offered_version:entry.updated_at,reason:'only one shift'};
 assert.deepEqual(slots(d,from).map(x=>x.members.map(y=>y.id)),[['t']]);
 assert.equal(offer(d,entry,from,other),null,'same organization but wrong manager');
 to.branch_id='B';assert.equal(offer(d,entry,from,to),null,'unauthorized location');to.branch_id='A';
 to.tenant_id='other';assert.equal(offer(d,entry,from,to),null,'wrong tenant');to.tenant_id='demo';
 supervisor.org_review_kinds=['leave'];assert.equal(offer(d,entry,from,to),null,'no existing shift review right');supervisor.org_review_kinds=['swap'];
 assert.throws(()=>exec('create',payload,null),/僅在公開員工/);
 assert.throws(()=>exec('create',{...payload,offered_version:now},from),/班次已變更/);
 exec('create',payload,from);
 const original=d.requests[0],yes={id:original.id,accepted:true};
 assert.equal(original.target_shift_id,undefined);
 assert.equal(entry.member_id,from.id);
 assert.throws(()=>exec('create',payload,from),/已有待處理/);
 assert.throws(()=>exec('review',yes,supervisor),/尚未同意/);
 assert.throws(()=>exec('respond',yes,other),/本人或指定主管/);
 exec('respond',yes,to);assert.equal(entry.member_id,from.id);
 assert.throws(()=>exec('review',yes,out),/本人或指定主管/);
 entry.updated_at=now;assert.equal(state(d,original),null);
 assert.throws(()=>exec('review',yes,supervisor),/班次、權限／時段已變更/);entry.updated_at=starts_at;
 sibling.starts_at=starts_at;assert.throws(()=>exec('review',yes,supervisor),/時段已變更/);sibling.starts_at=ends_at;
 d.requests.push({kind:'leave',status:'approved',tenant_id,member_id:to.id,starts_at,ends_at});
 assert.throws(()=>exec('review',yes,supervisor),/時段已變更/);d.requests.pop();
 assert.equal(entry.member_id,from.id);assert.equal(original.status,'pending');
 exec('review',yes,supervisor);
 assert.equal(entry.member_id,to.id);assert.equal(sibling.member_id,to.id);assert.equal(original.status,'approved');
 assert.throws(()=>exec('review',yes,supervisor),/待處理/);
 assert.deepEqual(d.notifications.slice(-2).map(n=>n.recipient_member_id),[from.id,to.id]);
});

test('trial leave rejects another pending or approved overlap before double-reserving, even across kinds or midnight',()=>{
 const a=src.indexOf('function wfTrialOverlappingLeave('),b=src.indexOf('function wfTrialMonth(',a);
 assert.ok(a>0&&b>a);
 const {overlap,verify}=new Function('taiDay','wfTrialLeavePolicies','wfTrialLeaveBalance',
  src.slice(a,b)+';return {overlap:wfTrialOverlappingLeave,verify:wfTrialCheckLeaveQuota};'
 )(
  stamp=>new Date(Date.parse(stamp)+8*3600000).toISOString().slice(0,10),
  ()=>[{leave_kind:'annual',balance_required:true},{leave_kind:'other',balance_required:false}],
  ()=>({available:80,ends_before:'2027-01-01'})
 );
 const tenant_id='T',member={id:'M',tenant_id},d={tenant:{id:tenant_id},requests:[]};
 const first={id:'first',tenant_id,kind:'leave',leave_kind:'annual',member_id:member.id,status:'pending',
  starts_at:'2026-12-20T22:30+08:00',ends_at:'2026-12-21T00:30+08:00'};
 const second={...first,id:'second',leave_kind:'other',starts_at:'2026-12-20T15:30:00Z',ends_at:'2026-12-20T17:30:00Z'};
 const adjacent={...second,starts_at:'2026-12-21T00:30+08:00'};
 const expected=state=>error=>error.code==='trial_leave_overlap'&&error.message.includes(state)&&error.message.includes('台灣');
 d.requests=[first];
 assert.throws(()=>verify(d,member,second),expected('待審'));
 assert.doesNotThrow(()=>verify(d,member,adjacent));
 assert.doesNotThrow(()=>verify(d,member,first,true),'a pending application is excluded from its own approval check');
 const beforeApproval=JSON.stringify(d);
 d.requests.push(second);
 const two=JSON.stringify(d);
 assert.throws(()=>verify(d,member,first,true),expected('核准前'));
 assert.equal(JSON.stringify(d),two,'checking the old duplicate cannot mutate either request');
 d.requests.pop();
 assert.equal(JSON.stringify(d),beforeApproval);
 for(const changed of [{status:'rejected'},{status:'withdrawn'},{status:'cancelled'},{kind:'overtime'},
                      {tenant_id:'U'},{member_id:'OTHER'},{ends_at:first.starts_at}]){
  d.requests=[{...first,...changed}];
  assert.equal(overlap(d,member,second),null);
  assert.doesNotThrow(()=>verify(d,member,second));
 }
 d.requests=[{...first,status:'approved'}];
 assert.throws(()=>verify(d,member,second),expected('已核准'));
 assert.doesNotThrow(()=>verify(d,{id:'N',tenant_id},second));
});

test('trial breaks reconcile only the published snapshot and valid punch pairs without changing reported work',()=>{
 const chunk=(x,y)=>{const a=src.indexOf(x),b=src.indexOf(y,a+x.length);assert.ok(a>0&&b>a);return src.slice(a,b);};
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const taiDay=s=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,10);
 const tzIso=s=>new Date(s+':00+08:00').toISOString();
 const {snapshot,compare,scan}=new Function('dayAdd','taiDay','tzIso','taiStamp',
  chunk('function wfShiftTemplateWallRange(','const baseShiftForm=showShift;')+
  chunk('function attendanceRows(','async function wfReadCompletePunchReport(')+
  ';return {snapshot:wfTrialShiftTemplateSnapshot,compare:wfCompareReportRows,scan:wfInspectAttendanceEvents};')(dayAdd,taiDay,tzIso,String);
 const day='2026-12-19',local=clock=>day+'T'+clock+':00+08:00';
 const start=local('15:00'),end=local('17:00');
 const t={id:'a',name:'未改變的範本',tenant_id:'T',starts_local:'15:00',ends_local:'17:00',break_minutes:30};
 const shift={member_id:'W',starts_at:start,ends_at:end,status:'published'};
 const snap=snapshot({tenant:{id:'T'},templates:[t]},'a',shift);
 assert.equal(snap.break_minutes,30);t.break_minutes=55;assert.equal(snap.break_minutes,30);
 const published={...shift,trial_template:snap},people=new Map([['W',{employee_code:'W',display_name:'員工試用'}]]);
 const event=(key,at,id)=>({id,kind:key,member_id:'W',punched_at:local(at)});
 const punches=[event('IN','15:00','1'),event('BREAK_START','15:30','2'),event('BREAK_END','15:45','3'),event('OUT','17:00','4')];
 const [row]=compare(punches,[published],day,day,people,true),[ordinary]=compare(punches,[published],day,day,people);
 assert.equal(row.plannedBreak,30);assert.equal(row.recordedBreak,15);
 assert.equal(row.observedMinutes,105);assert.equal(row.plannedMinutes,120);assert.equal(row.deltaMinutes,-15);
 for(const [field,value] of Object.entries(ordinary))assert.equal(row[field],value,field);
 assert.equal(Object.hasOwn(ordinary,'plannedBreak'),false);assert.equal(Object.hasOwn(ordinary,'recordedBreak'),false);
 assert.equal(compare(punches,[shift],day,day,people,true)[0].plannedBreak,null);
 const zero={...shift,trial_template:{...snap,break_minutes:0}};
 assert.equal(compare(punches,[zero],day,day,people,true)[0].plannedBreak,0);
 const broken=compare(punches.filter(x=>x.kind!=='BREAK_END'),[published],day,day,people,true)[0];
 assert.equal(broken.recordedBreak,null);assert.equal(broken.breakIncomplete,true);
 assert.equal(broken.observedMinutes,null);assert.equal(broken.plannedBreak,30);
 const none=compare(punches.filter(x=>!x.kind.startsWith('BREAK')), [published],day,day,people,true)[0];
 assert.equal(none.recordedBreak,null);assert.equal(none.breakIncomplete,false);assert.equal(none.observedMinutes,120);
 assert.equal(compare(punches,[{...published,ends_at:local('17:10')}],day,day,people,true)[0].plannedBreak,null);
 assert.equal(compare(punches,[published,{...published}],day,day,people,true)[0].plannedBreak,null);
 assert.equal(scan(punches).problems.length,0);
});

test('trial correction preserves the source shift location and expected time, never the present home branch',()=>{
 const a=src.indexOf('function wfTrialAnomalyOrigin('),b=src.indexOf('function wfTrialCorrectionDateHint(',a);
 assert.ok(a>0&&b>a);
 const {origin,receipt,label}=new Function('wfMissingPunchTypes',src.slice(a,b)+
  ';return {origin:wfTrialAnomalyOrigin,receipt:wfTrialCorrectionOrigin,label:wfTrialAnomalyBranchLabel};')({missing_in:'漏上班卡',missing_out:'漏下班卡'});
 const tenant_id='T',member_id='M',id='case',expected_at='2026-12-19T14:30:00+08:00';
 const row={id,tenant_id,member_id,expected_at,shift_id:'shift',created_at:'2026-12-19T17:00:00+08:00',kind:'missing_in'};
 const shift={id:row.shift_id,tenant_id,member_id,branch_id:'B',status:'published',starts_at:expected_at,
  ends_at:'2026-12-19T16:00:00+08:00',updated_at:'2026-12-19T13:40:00+08:00'};
 const data={tenant:{id:tenant_id},members:[{id:member_id,branch_id:'A',tenant_id}],
  shifts:[shift],attendanceCases:[row],branches:[{id:'A',name:'台北總店',tenant_id},{id:'B',name:'信義分店',tenant_id}]};
 const ref=origin(data,row), request={kind:'correction',tenant_id,member_id,trial_anomaly_id:id,
  starts_at:'2026-12-19T14:37:00+08:00',trial_anomaly_origin:ref};
 assert.equal(label(data,ref),'信義分店');
 assert.equal(ref.expected_at,expected_at);
 assert.notEqual(request.starts_at,ref.expected_at);
 assert.equal(label(data,{...ref,tenant_id:'X'}),'無法確認原班次門市');
 for(const invalid of [{tenant_id:'X'},{member_id:'N'},{status:'cancelled'},{starts_at:shift.ends_at},{updated_at:'2026-12-19T18:00:00+08:00'}]){
  const changed={...data,shifts:[{...shift,...invalid}]};
  assert.equal(label(changed,origin(changed,row)),'無法確認原班次門市');
  assert.equal(label(changed,receipt(changed,request)),'信義分店','the receipt remains the submitted evidence');
 }
 const oldRequest={...request,trial_anomaly_origin:null};
 assert.equal(label(data,receipt(data,oldRequest)),'信義分店');
 assert.equal(label({...data,shifts:[]},receipt({...data,shifts:[]},oldRequest)),'無法確認原班次門市');
 assert.equal(receipt(data,{...request,member_id:'N'}),null);
 assert.equal(receipt(data,{...request,tenant_id:'OTHER'}),null);
 assert.equal(receipt(data,{...oldRequest,trial_anomaly_id:undefined}),null);
 assert.match(src,/trial_anomaly_origin:ignoredOrigin/);
 assert.match(src,/\.\.\.\(origin\?\{trial_anomaly_origin:origin\}:\{\}\)/);
});

test('employee trial report opens only own exact published intervals and refuses stale day or workspace',()=>{
 const a=src.indexOf('function wfTrialReportPlanSlots('),b=src.indexOf('function wfTrialOpenReportPlan(',a);
 assert.ok(a>0&&b>a);
 const day='2026-12-12',tenant_id='T',member={id:'M',tenant_id,status:'active'},peer={id:'N',tenant_id,status:'active'};
 const base={id:'P',member_id:member.id,tenant_id,status:'published',branch_id:'B',
  starts_at:'2026-12-12T22:10:00+08:00',ends_at:'2026-12-13T02:10:00+08:00',notes:'never shown'};
 const app={tab:'reports',tenantId:tenant_id,busy:false};
 let actor=member, data={tenant:{id:tenant_id},branches:[{id:'B',name:'信義分店',tenant_id}],shifts:[]},detail=null;
 let inputs={mode:'compare',from:day,to:day},ownTrial=true;
 const {slots,read}=new Function('app','wfSharedWeekFromDate','taiDay','wfTrialEmployee',
  'wfIsEmployeeTrial','wfCurrentAttendanceDetail','wfReportDetailCriteria','wfTrialRead','wfTrialActor',src.slice(a,b)+
  ';return {slots:wfTrialReportPlanSlots,read:wfTrialReadReportPlan};')(
  app,d=>d===day?'2026-12-07':null,
  t=>new Date(Date.parse(t)+8*3600000).toISOString().slice(0,10),
  ()=>actor,()=>ownTrial,()=>detail,()=>inputs,()=>data,()=>actor
 );
 const foreign={...base,id:'F',member_id:peer.id},wrongTenant={...base,id:'T',tenant_id:'X'};
 const draft={...base,id:'D',status:'draft'},cancelled={...base,id:'C',status:'cancelled'};
 const previous={...base,id:'PREV',starts_at:'2026-12-11T22:10:00+08:00',ends_at:'2026-12-12T02:10:00+08:00'};
 data.shifts=[base,foreign,wrongTenant,draft,cancelled,previous];
 const exact=slots(data,member,day);
 assert.deepEqual(exact,[{id:base.id,branch:base.branch_id,site:'信義分店',start:base.starts_at,end:base.ends_at}]);
 assert.deepEqual(slots(data,member,'2026-12-13'),[]);
 detail={mode:'compare',criteriaKey:JSON.stringify(inputs),trialReportPlan:{member:member.id,days:{[day]:exact}}};
 assert.deepEqual(read(day),exact);
 actor=peer;assert.equal(read(day),null);actor=member;
 ownTrial=false;assert.equal(read(day),null);ownTrial=true;
 app.tenantId='X';assert.equal(read(day),null);app.tenantId=tenant_id;
 inputs={...inputs,from:'2026-12-11'};assert.equal(read(day),null);
 inputs={...inputs,from:day};app.tab='schedule';assert.equal(read(day),null);app.tab='reports';
 data.shifts=[{...base,status:'cancelled'},foreign,wrongTenant];assert.equal(read(day),null);
 data.shifts=[{...base,ends_at:'2026-12-13T02:40:00+08:00'}];assert.equal(read(day),null);
});

test('trial published cancellation only expires related unfinished handoffs and releases surviving reservations',()=>{
 const a=src.indexOf('function wfTrialHandoffReferences('),b=src.indexOf('function wfTrialApplyCover(',a);
 assert.ok(a>0&&b>a);
 const {current,resolve,reserved}=new Function(src.slice(a,b)+
  ';return {current:wfTrialHandoffView,resolve:wfTrialResolveCancelledHandoffs,reserved:wfTrialShiftIsReserved};')();
 const tenant_id='T',created_at='2026-12-19T04:00:00Z',end='2026-12-20T04:00:00Z';
 const own={id:'ours',tenant_id,member_id:'A',status:'published'};
 const cancelled={id:'theirs',tenant_id,member_id:'B',status:'cancelled',trial_cancelled_published_at:end};
 const swap={id:'S',tenant_id,kind:'swap',status:'pending',created_at,member_id:'A',target_member_id:'B',
  reviewer_member_id:'manager',source_shift_id:own.id,target_shift_id:cancelled.id,target_accepted_at:created_at};
 const cover={...swap,id:'C',kind:'cover',member_id:'B',target_member_id:'A',source_shift_id:cancelled.id,target_shift_id:undefined};
 const other={...swap,id:'O',source_shift_id:'unrelated',target_shift_id:'other'};
 const approved={...swap,id:'P',status:'approved',decision_note:'preserve approved'};
 const wrongCompany={...swap,id:'F',tenant_id:'FOREIGN'};
 const wrongMember={...swap,id:'M',source_shift_id:'different',target_member_id:'X'};
 const data={tenant:{id:tenant_id},requests:[swap,cover,other,approved,wrongCompany,wrongMember],shifts:[own,cancelled]};
 assert.equal(reserved(data,own.id),false,'the unaffected shift is no longer reserved by legacy pending data');
 assert.equal(current(data,swap).status,'expired');
 assert.equal(swap.status,'pending','reading a legacy record does not silently write it');
 assert.equal(current(data,cover).status,'expired');
 assert.equal(current(data,wrongCompany),wrongCompany);
 assert.equal(current(data,wrongMember),wrongMember);
 for(const change of [{status:'published'},{trial_cancelled_published_at:undefined},{trial_cancelled_published_at:'2026-01-01T09:00:00Z'}]){
  const changed={...data,shifts:[own,{...cancelled,...change}]};
  assert.equal(current(changed,swap),swap);
 }
 const before=JSON.stringify([own,cancelled,other,approved,wrongCompany,wrongMember]);
 resolve(data,cancelled);assert.equal(swap.status,'expired');assert.equal(cover.status,'expired');
 assert.equal(swap.target_accepted_at,created_at);assert.equal(swap.reviewer_member_id,'manager');
 assert.match(swap.decision_note,/換班對象的原班次已取消/);assert.match(cover.decision_note,/申請人的原班次已取消/);
 assert.equal(swap.trial_handoff_cancelled_shift_id,cancelled.id);assert.equal(swap.trial_handoff_expired_at,'2026-12-20T04:00:00.000Z');
 assert.equal(JSON.stringify([own,cancelled,other,approved,wrongCompany,wrongMember]),before);
 const after=JSON.stringify(data);resolve(data,cancelled);assert.equal(JSON.stringify(data),after);
});

function trialOverlapReportFixture(){
 const a=src.indexOf('function attendanceRows('),b=src.indexOf('async function wfReadCompletePunchReport(',a);
 const ctx=vm.createContext({taiDay:stamp=>new Date(Date.parse(stamp)+8*3600000).toISOString().slice(0,10),
  taiStamp:String,wfTrialPlannedBreakMinutes:()=>null,wfValidWeeklyDate:day=>['2026-12-29','2026-12-30'].includes(day)});
 new vm.Script(src.slice(a,b)).runInContext(ctx);
 const day='2026-12-29',next='2026-12-30',tenant='trial-tenant';
 const clock=(d,t)=>d+'T'+t+':00+08:00';
 const people=new Map([['own',{id:'own',tenant_id:tenant,employee_code:'W005',display_name:'試用成員'}]]);
 const request=(d,a,b,extra={})=>({member_id:'own',tenant_id:tenant,kind:'leave',status:'approved',
  starts_at:clock(d,a),ends_at:clock(d,b),reason:'不要出現在報表',...extra});
 const punch=(d,t,kind,extra={})=>({id:kind+t,tenant_id:tenant,member_id:'own',kind,punched_at:clock(d,t),...extra});
 const compare=(events,requests,from=day,to=day)=>{
  const byMember=ctx.wfTrialApprovedLeaveForComparison({tenant:{id:tenant},requests},tenant,people);
  return ctx.wfCompareReportRows(events,[],from,to,people,false,{tenant,byMember});
 };
 const preview=(row)=>Array.from(row?.trialLeaveOverlap||[],({start,end})=>[start,end]);
 return {day,next,clock,request,punch,compare,preview};
}
test('trial report flags only worked segments overlapping approved, scoped leave, not breaks, adjacency or pending',()=>{
 const {day,clock,request,punch,compare,preview}=trialOverlapReportFixture(), ms=t=>Date.parse(clock(day,t));
 const events=[punch(day,'14:00','IN'),punch(day,'15:00','BREAK_START'),punch(day,'15:15','BREAK_END'),punch(day,'16:20','OUT')];
 const ordinary=compare(events,[request(day,'14:30','15:30'),request(day,'15:03','15:10'),
  request(day,'16:20','16:30'),request(day,'15:45','16:00',{status:'pending'}),
  request(day,'15:45','16:00',{status:'rejected'}),request(day,'15:45','16:00',{member_id:'other'}),
  request(day,'15:45','16:00',{tenant_id:'elsewhere'}),request(day,'15:45','16:00',{kind:'correction'}),
  request(day,'15:45','16:00',{starts_at:'2026-12-29'}),request(day,'16:00','15:45')])[0];
 assert.deepEqual(preview(ordinary),[[ms('14:30'),ms('15:00')],[ms('15:15'),ms('15:30')]]);
 assert.equal(ordinary.observedMinutes,125);
 assert.equal(ordinary.plannedMinutes,null);
 assert.doesNotMatch(JSON.stringify(ordinary),/不要出現在報表/);
});
test('trial overlap survives Taipei midnight attribution but never treats an incomplete session as work',()=>{
 const {day,next,clock,request,punch,compare,preview}=trialOverlapReportFixture();
 const leave=[request(next,'00:05','00:30')];
 const [normal]=compare([punch(day,'23:55','IN'),punch(next,'01:15','OUT')],leave);
 assert.equal(normal.day,day);
 assert.deepEqual(preview(normal),[[Date.parse(clock(next,'00:05')),Date.parse(clock(next,'00:30'))]]);
 const [incomplete]=compare([punch(day,'23:55','IN'),punch(next,'00:03','BREAK_START'),punch(next,'01:15','OUT')],leave);
 assert.equal(incomplete.comparisonStatus,'原始打卡不完整');
 assert.deepEqual(preview(incomplete),[]);
 const [different]=compare([punch(day,'23:55','IN',{tenant_id:'foreign'}),punch(next,'01:15','OUT')],leave);
 assert.deepEqual(preview(different),[]);
});

test('trial cover notice routes only the exact current authorized role and original shift',()=>{
 const a=src.indexOf('function wfTrialCoverNoticeTarget('),b=src.indexOf('async function wfOpenTrialCoverNotice(',a);
 assert.ok(a>0&&b>a);
 const target=new Function('wfTrialCanReview','wfTrialReviewScope','wfTrialHandoffView',
  src.slice(a,b)+'\nreturn wfTrialCoverNoticeTarget;')(
   (d,r,m)=>m.role==='manager'&&r.reviewer_member_id===m.id&&m.org_review_enabled!==false,
   (d,member,kind,m)=>!!member&&member.reports_to===m.id&&kind==='swap',(_,row)=>row
 );
 const tenant_id='d',active={tenant_id,status:'active'};
 const [applicant,recipient,supervisor,stranger]=['applicant','recipient','reviewer','stranger'].map(id=>({...active,id,role:id==='reviewer'?'manager':'employee',reports_to:'reviewer'}));
 const req={...active,id:'morning',member_id:applicant.id,target_member_id:recipient.id,
  reviewer_member_id:supervisor.id,kind:'cover',status:'pending',cover_offer:{branch_id:'X'},
  starts_at:'2027-01-20T08:00:00+08:00',ends_at:'2027-01-20T09:00:00+08:00'};
 const second={...req,id:'afternoon',starts_at:'2027-01-20T15:00:00+08:00',ends_at:'2027-01-20T16:00:00+08:00'};
 const data={tenant:{id:tenant_id,is_demo:true},members:[applicant,recipient,supervisor,stranger],
  branches:[{id:'X',tenant_id,name:'試用店'}],requests:[req,second]};
 const notice=(m,id='afternoon',view='offer')=>({tenant_id,recipient_member_id:m.id,trial_cover_request_id:id,trial_cover_view:view,read_at:null});
 const reference=notice(recipient);
 assert.equal(target(data,recipient,reference).request,second);
 assert.deepEqual(target(data,recipient,reference),{view:'offer',request:second,site:'試用店',tab:'schedule'});
 assert.equal(target(data,applicant,notice(applicant,'afternoon','own')).request,second);
 assert.equal(target(data,supervisor,notice(supervisor,'afternoon','review')).tab,'approvals');
 assert.equal(target(data,stranger,notice(stranger)),null,'a different recipient cannot infer the original');
 assert.equal(target(data,applicant,reference),null);
 assert.equal(target(data,{...recipient,status:'inactive'},reference),null);
 assert.equal(target(data,{...recipient,tenant_id:'other'},reference),null);
 assert.equal(target({...data,tenant:{id:tenant_id,is_demo:false}},recipient,reference),null);
 assert.equal(target(data,recipient,{...reference,trial_cover_request_id:null}),null,'legacy notices must not pick a similar shift');
 const targetChanged={...recipient,reports_to:'another'};
 assert.equal(target({...data,members:[applicant,targetChanged,supervisor]},supervisor,notice(supervisor,'afternoon','review')),null);
 assert.equal(target(data,{...supervisor,org_review_enabled:false},notice(supervisor,'afternoon','review')),null);
 second.status='approved';assert.equal(target(data,supervisor,notice(supervisor,'afternoon','review')).request.status,'approved');
 assert.equal(reference.read_at,null);
 assert.equal(target({...data,requests:[req,second,{...second}]},recipient,reference),null);
});

test('trial correction receipt is versioned separately and report admits only the same authorized approved case',()=>{
 const slice=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>0&&j>i);return src.slice(i,j);};
 const core=slice('const wfTrialCorrectionTypes=','// Only a request started from this exact trial case');
 const compare=slice('function wfTrialCorrectionAuditRows(','function wfTrialCorrectionAuditPanel(');
 const {write,report}=new Function('wfTrialCanReview','wfTrialCorrectionOrigin',core+compare+
  ';return {write:wfTrialApprovedCorrectionVersion,report:wfTrialCorrectionAuditRows};')(
   (_,r,m)=>m.role==='manager'&&r.reviewer_member_id===m.id&&r.member_id!==m.id,(_,r)=>r.trial_anomaly_origin);
 const tenant='T',tenant_id=tenant,member={id:'W',tenant_id,status:'active',display_name:'本人'},
  authorized={id:'A',tenant_id,status:'active',role:'manager',display_name:'主管'};
 const start='2026-12-21T23:15:00+08:00',end='2026-12-22T01:15:00+08:00',now='2026-12-23T00:00:00Z';
 const r={id:'rq',kind:'correction',tenant_id,member_id:'W',reviewer_member_id:'A',status:'pending',
  starts_at:start,ends_at:end,trial_anomaly_id:'anomaly',trial_anomaly_origin:{case_id:'anomaly',branch_id:'X'},
  reason:'【漏下班卡】personal details not for the report'};
 const data={tenant:{id:tenant,is_demo:true},members:[member,authorized],branches:[{id:'X',tenant_id,name:'工作地點'}],
  requests:[r],punches:[{id:'raw-punch',punched_at:start}],corrections:[]};
 const asBlueprint=JSON.stringify(data);
 assert.throws(()=>write(data,r,{...authorized,tenant_id:'else'},now),/未建立/);
 assert.throws(()=>write(data,{...r,member_id:'A'},authorized,now),/未建立/);
 assert.throws(()=>write(data,{...r,reason:'bad'},authorized,now),/未建立/);
 const v=write(data,r,authorized,now);assert.deepEqual([v.version,v.approved_by,v.original_case_id,v.scheduled_branch_id],[1,'A','anomaly','X']);
 assert.equal(JSON.stringify(data),asBlueprint,'the version constructor must not edit a punch or request');
 data.corrections.push({id:'version',tenant_id,...v});
 assert.throws(()=>write(data,r,authorized,now),/未建立/,'prevent a duplicate version');
 const own=new Map([[member.id,member]]),day=Date.parse('2026-12-22T00:00:00+08:00');
 const show=(d=data,allow=own,left=day,right=day+86400000,site='')=>report(d,tenant,allow,left,right,site);
 assert.deepEqual(show(),[],'receipt without completed decision is not evidence');
 Object.assign(r,{status:'approved',decided_at:now,decided_by:authorized.id});
 assert.deepEqual(show().map(x=>[x.requestId,x.version,x.from,x.to,x.reviewer,x.site]),[['rq',1,start,end,'主管','工作地點']]);
 assert.ok(!JSON.stringify(show()).includes('personal details'));
 assert.deepEqual(show(data,new Map()),[]);
 assert.deepEqual(show(data,own,day,day+86400000,'unrelated'),[]);
 assert.deepEqual(show(data,own,Date.parse(end),Date.parse(end)+86400000),[],'touching midnight or query boundary alone is not overlap');
 const corrupted=structuredClone(data);corrupted.corrections[0].approved_by='W';
 assert.deepEqual(show(corrupted),[]);
 assert.deepEqual(show({...data,requests:[r,{...r}]}),[]);
 assert.deepEqual(show({...data,corrections:[...data.corrections,{...data.corrections[0]}]}),[]);
 assert.deepEqual(data.punches,[{id:'raw-punch',punched_at:start}]);
});

test('public trial work instructions are not management notes and are limited to the original published assignee',()=>{
 const i=src.indexOf('function wfTrialNewShiftInstruction('),j=src.indexOf('function wfTrialAdminShiftInstruction(',i);
 assert.ok(i>0&&j>i);
 const {save,read}=new Function(src.slice(i,j)+';return {save:wfTrialNewShiftInstruction,read:wfTrialOwnShiftInstruction}')();
 const data={tenant:{id:'demo',is_demo:true}},member={id:'A',tenant_id:'demo',status:'active'};
 const other={...member,id:'B'},text='集合後領取 <展示牌>，晚班交還';
 const detail=save(' '+text+' ','A');
 const shift={tenant_id:'demo',member_id:'A',status:'published',trial_employee_instruction:detail,notes:'management'};
 assert.deepEqual(detail,{member_id:'A',text});
 assert.equal(read(data,member,shift),text);
 assert.equal(read(data,member,{...shift,trial_employee_instruction:null}),'','legacy management notes never become employee instructions');
 for(const row of [{...shift,status:'draft'},{...shift,status:'cancelled'},{...shift,tenant_id:'other'},{...shift,member_id:'B'}])
  assert.equal(read(data,member,row),'');
 assert.equal(read(data,other,{...shift,member_id:'B'}),'','covering another person does not inherit the instruction');
 assert.equal(read(data,{...member,status:'inactive'},shift),'');
 assert.equal(read({tenant:{id:'demo',is_demo:false}},member,shift),'');
 assert.equal(save('  ','A'),null);
 assert.throws(()=>save('例'.repeat(161),'A'),/160 字/);
 assert.throws(()=>save(text,''),/確認員工/);
});

test('browser trial approved leave cancellation only affects one exact original after scoped decision',()=>{
 const code=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>0&&j>i);return src.slice(i,j);};
 const {snapshot,apply,closed}=new Function('wfTrialReviewScope',
  code('function wfHasPendingLeaveChange(','function wfAssertOwnLeaveChange(')+
  code('function wfTrialLeaveCancelReviewer(','function wfTrialOwnLeaveCancelControl(')+
  ';return {snapshot:wfTrialLeaveCancelSnapshot,apply:wfTrialLeaveCancelApply,closed:wfTrialPeriodIsClosed};')(
   (_,member,kind,m)=>m.role==='manager'&&kind==='leave_cancellation'&&m.id===member.reports_to&&m.id!==member.id&&m.enabled!==false);
 const tenant_id='T',now='2026-12-20T01:40:00Z',stamp=Date.parse(now);
 const member=(id,role,reports_to=null)=>({id,role,reports_to,tenant_id,status:'active'});
 const employee=member('E','employee','M'),manager=member('M','manager'),other=member('S','manager');
 const leave=(id,day)=>({id,kind:'leave',status:'approved',tenant_id,member_id:'E',leave_kind:'annual',
  starts_at:day+'T23:00:00+08:00',ends_at:day+'T23:50:00+08:00',decided_at:'2026-12-19T02:00:00Z',decided_by:'M'});
 const a=leave('a','2026-12-22'),b=leave('b','2026-12-23');
 const data={tenant:{id:tenant_id,is_demo:true},members:[employee,manager,other],requests:[a,b],
  leaveAmendments:[],leaveCancellations:[],closures:[],shifts:[{id:'original-published'}]};
 const add=(table,row)=>{const saved={id:'cancel-'+row.request_id,tenant_id,...row};data[table].push(saved);return saved;};
 const go=(actor,id,decision,preview=snapshot(data,actor,id,decision,stamp),note='test note')=>
  apply(data,actor,{id,decision,snapshot:preview,note},now,add);
 assert.equal(snapshot(data,manager,a.id,'submit',stamp),null);
 assert.equal(snapshot({...data,tenant:{is_demo:false,id:'T'}},employee,a.id,'submit',stamp),null);
 assert.equal(snapshot(data,employee,a.id,'submit',Date.parse(a.ends_at)),null,'ending instant does not allow cancellation');
 go(employee,a.id,'submit');go(employee,b.id,'submit');
 assert.equal(a.status,'approved');assert.equal(b.status,'approved');
 assert.equal(snapshot(data,employee,a.id,'submit',stamp),null);
 for(const who of [employee,other,{...manager,tenant_id:'F'},{...manager,enabled:false}])
  assert.equal(snapshot(data,who,'cancel-a','approved',stamp),null);
 const stale=snapshot(data,manager,'cancel-a','approved',stamp);
 a.ends_at='2026-12-22T23:55:00+08:00';
 assert.throws(()=>go(manager,'cancel-a','approved',stale),/沒有更動/);
 a.ends_at='2026-12-22T23:50:00+08:00';
 data.closures.push({tenant_id,year:2026,month:12});
 assert.throws(()=>go(manager,'cancel-a','approved',stale),/沒有更動/);
 assert.equal(closed(data,{starts_at:'2027-01-01T00:00:00+08:00',ends_at:'2027-01-01T01:00:00+08:00'}),false);
 data.closures=[];
 go(manager,'cancel-b','rejected');assert.equal(b.status,'approved');
 go(manager,'cancel-a','approved',stale,'');
 assert.deepEqual([a.status,b.status,a.trial_cancelled_by_request],['cancelled','approved','cancel-a']);
 assert.equal(a.decided_at,'2026-12-19T02:00:00Z');assert.equal(a.decided_by,'M');
 assert.throws(()=>go(manager,'cancel-a','approved',stale),/沒有更動/);
 assert.deepEqual(data.shifts,[{id:'original-published'}]);
});

test('public trial draft move retains exact duration and draft version, staff, branch and month boundaries',()=>{
 const code=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>0&&j>i);return src.slice(i,j);};
 const deps=code('function wfShiftInterval(','function wfValidateTrialShift(')+
  code('function wfTrialAdminShiftEligible(','// The preview uses the same trial check')+
  code('function wfTrialPeriodIsClosed(','function wfTrialLeaveCancelSnapshot(')+
  code('const wfShiftMoveFields=','function wfShiftMoveSource(');
 const verify=new Function('taiDay',deps+';return wfTrialVerifyDraftShiftMove;')(
  value=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,10)
 );
 const tenant_id='T',member_id='S',branch_id='support';
 const seed={id:'draft',tenant_id,member_id,branch_id,status:'draft',
  starts_at:'2027-01-20T22:10:00+08:00',ends_at:'2027-01-21T01:10:00+08:00',updated_at:'2026-12-20T10:10:00+08:00'};
 const next={...seed,starts_at:'2027-01-22T22:10:00+08:00',ends_at:'2027-01-23T01:10:00+08:00'};
 const version=['draft','T','S','support','draft',seed.starts_at,seed.ends_at,seed.updated_at];
 const data={tenant:{id:tenant_id,is_demo:true},members:[{id:member_id,tenant_id,status:'active',branch_id:'home'}],
  branches:[{id:'home',tenant_id},{id:branch_id,tenant_id}],memberBranches:[{tenant_id,member_id,branch_id,
    active_from:'2027-01-20',active_until:'2027-01-22'}],closures:[]};
 assert.doesNotThrow(()=>verify(data,seed,next,version));
 assert.throws(()=>verify(data,{...seed,status:'published'},next,version),/已發布/);
 assert.throws(()=>verify(data,{...seed,starts_at:'2027-01-20T22:11:00+08:00'},next,version),/未改期/);
 assert.throws(()=>verify(data,{...seed,tenant_id:'foreign'},next,version),/未改期/);
 assert.throws(()=>verify(data,seed,{...next,ends_at:'2027-01-23T01:11:00+08:00'},version),/保留原班次長度/);
 assert.throws(()=>verify({...data,memberBranches:[{...data.memberBranches[0],active_until:'2027-01-21'}]},seed,next,version),/跨店支援授權/);
 assert.throws(()=>verify({...data,closures:[{tenant_id,year:2027,month:1}]},seed,next,version),/已月結/);
});

test('trial punctuality scan needs one scoped completed raw pair, respects strict grace and preserves historical cases',()=>{
 const start=src.indexOf('function wfTrialPunctualityPlan('),end=src.indexOf('function wfCanTrialPunctualityScan(',start);
 const a=src.indexOf('function wfAttendanceRulePayload('),b=src.indexOf('function wfTrialSave(',a);
 const ctx=vm.createContext({wfAttendanceCaseDates:(from,to)=>({begin:from+'T00:00:00+08:00',end:new Date(Date.parse(to+'T00:00:00+08:00')+864e5).toISOString()})});
 vm.runInContext(src.slice(a,b)+src.slice(start,end),ctx);
 const tenant='test',branch='source-branch',otherBranch='other-branch',m='m',d1='2026-12-29',d2='2026-12-30';
 const stamp=(d,c)=>d+'T'+c+':00+08:00';
 const tracked={id:'night',tenant_id:tenant,member_id:m,branch_id:branch,status:'published',starts_at:stamp(d1,'22:00'),ends_at:stamp(d2,'06:00')};
 const pin={id:'in',tenant_id:tenant,member_id:m,branch_id:branch,kind:'IN',punched_at:stamp(d1,'22:12')};
 const pout={id:'out',tenant_id:tenant,member_id:m,branch_id:branch,kind:'OUT',punched_at:stamp(d2,'05:49')};
 const data={tenant:{id:tenant,is_demo:true},attendanceRules:{grace_minutes:10,anomaly_sla_hours:12,quiet_from:'22:00',quiet_until:'08:00'},
  branches:[{id:branch,tenant_id:tenant},{id:otherBranch,tenant_id:tenant}],
  members:[{id:m,tenant_id:tenant,status:'active'}],shifts:[tracked],punches:[pin,pout],requests:[],attendanceCases:[]};
 const plan=(d=d1,at=stamp(d2,'06:01'))=>ctx.wfTrialPunctualityPlan(data,d,d,at);
 const original=JSON.stringify(data);
 const valid=plan();
 assert.equal(valid.reviewed,1);assert.equal(valid.rows.length,2);
 assert.deepEqual(Array.from(valid.rows,x=>[x.kind,x.deviation_minutes,x.trial_scan_branch_id,x.trial_scan_event_id]),
  [['late',12,branch,'in'],['early',11,branch,'out']]);
 assert.ok(valid.rows.every(x=>x.due_at==='2026-12-30T10:01:00.000Z'));
 assert.equal(JSON.stringify(data),original);
 assert.equal(plan(d2).rows.length,0);
 assert.equal(plan(d1,stamp(d2,'05:59')).rows.length,0);
 data.attendanceCases.push({id:'resolved',tenant_id:tenant,member_id:m,shift_id:'night',kind:'late',status:'resolved',employee_note:'preserve'});
 assert.deepEqual(Array.from(plan().rows,x=>x.kind),['early']);
 assert.equal(data.attendanceCases[0].employee_note,'preserve');
 data.attendanceCases.length=0;
 pout.branch_id=otherBranch;assert.equal(plan().rows.length,0);pout.branch_id=branch;
 data.punches.push({...pin,id:'duplicate-looking'});assert.equal(plan().rows.length,0);data.punches.pop();
 data.punches.push({...pin,tenant_id:'foreign'});assert.equal(plan().rows.length,2);data.punches.pop();
 data.shifts.push({...tracked,id:'other-shift',starts_at:stamp(d2,'05:40'),ends_at:stamp(d2,'07:00')});assert.equal(plan().rows.length,0);data.shifts.pop();
 data.requests.push({tenant_id:tenant,member_id:m,kind:'leave',status:'approved',starts_at:stamp(d2,'01:00'),ends_at:stamp(d2,'02:00')});
 assert.equal(plan().rows.length,0);data.requests.pop();
 pin.punched_at=stamp(d1,'22:10');pout.punched_at=stamp(d2,'05:50');
 assert.equal(plan().rows.length,0);
 assert.equal(plan().reviewed,1);
 data.punches.pop();assert.equal(plan().reviewed,0);
 data.tenant.is_demo=false;assert.throws(()=>plan(),/試用掃描範圍/);
});

test('trial weekly hours preserve valid same-day sessions, keep incompleteness and respect Taiwan start dates',()=>{
 const a=src.indexOf('function attendanceRows('),b=src.indexOf('// This diagnostic uses only approved, visible trial requests.',a);
 const taiDay=s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(new Date(s));
 const pair=new Function('taiDay','taiStamp',src.slice(a,b)+';return wfTrialWeeklyPairedRows;')(taiDay,String);
 const members=new Map(['a','b','c','d'].map(id=>[id,{employee_code:id}]));
 let serial=0;
 const event=(member_id,kind,iso)=>({id:String(++serial),member_id,kind,punched_at:iso+'+08:00'});
 const day='2026-12-21',next='2026-12-22';
 const fixtures=[
  event('a','IN',day+'T08:50:00'),event('a','BREAK_START',day+'T09:20:00'),
  event('a','BREAK_END',day+'T09:35:00'),event('a','OUT',day+'T10:20:00'),event('a','IN',day+'T14:00:00'),
  event('b','OUT',day+'T10:04:00'),
  event('c','IN',day+'T23:30:00'),event('c','OUT',next+'T00:30:00'),
  event('d','IN',day+'T08:00:00'),event('d','BREAK_START',day+'T08:40:00'),event('d','OUT',day+'T10:00:00')
 ];
 const selected=pair(fixtures,day,day,members),observed=code=>selected.filter(r=>r.code===code&&r.observedMinutes!==null).map(r=>r.observedMinutes),
  flagged=code=>selected.some(r=>r.code===code&&r.comparisonStatus==='原始打卡不完整');
 assert.deepEqual(observed('a'),[75]);assert.equal(flagged('a'),true);
 assert.deepEqual(observed('b'),[]);assert.equal(flagged('b'),true);
 assert.deepEqual(observed('c'),[60]);assert.equal(flagged('c'),false);
 assert.deepEqual(observed('d'),[]);assert.equal(flagged('d'),true);
 assert.ok(!pair(fixtures,next,next,members).some(r=>r.code==='c'));
 assert.ok(!pair(fixtures,day,day,new Map()).length);
 assert.match(src,/weekly&&mode==='demo'\?wfTrialWeeklyPairedRows/);
});

test('trial grants cover New Year requests without replacing existing hours',()=>{
 const ensure=vm.runInNewContext(src.slice(src.indexOf('function wfTrialEnsureYears('),src.indexOf('function wfTrialRead('))+';wfTrialEnsureYears',{
  DEMO_ID:'demo',crypto,dayAdd:(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
 });
 const data={members:[{id:'m',employee_code:'W003'}],entitlements:[{member_id:'m',year:2026,leave_kind:'personal',hours:0}]};
 assert.equal(ensure(data,'2026-12-31'),true);
 assert.equal(data.entitlements.find(g=>g.year===2027&&g.leave_kind==='personal').hours,112);
 assert.equal(ensure(data,'2026-12-31'),false);
 assert.equal(data.entitlements[0].hours,0);
 assert.equal(data.entitlements.length,6);
});

test('returning trial rolls dates forward without changing the original application or adding duplicates',()=>{
 const refresh=vm.runInNewContext(src.slice(src.indexOf('function wfTrialRefreshExamples('),src.indexOf('function wfTrialRead('))+';wfTrialRefreshExamples',{
  DEMO_ID:'demo',crypto,dayAdd:(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
 });
 const oldRequest={id:'edited',status:'approved',member_id:'m',kind:'leave',starts_at:'2026-11-01T01:00:00.000Z'};
 const data={members:[{id:'m',status:'active',employee_code:'W003',branch_id:'b',reports_to:'manager'}],
  branches:[{id:'b'}],requests:[oldRequest],availability:[],shifts:[],punches:[],trialExamplesThrough:'2026-11-09'};
 const now=Date.parse('2026-12-31T12:00:00+08:00');
 assert.equal(refresh(data,'2026-12-31',now),true);
 assert.ok(data.shifts.some(s=>s.starts_at.startsWith('2027-01-01')));
 assert.ok(data.punches.some(p=>p.punched_at.startsWith('2026-12-30')));
 assert.ok(data.requests.some(r=>r.status==='pending'&&r.starts_at.startsWith('2027-01-02')));
 assert.equal(data.requests[0],oldRequest);
 assert.equal(refresh(data,'2026-12-31',now),false);
 assert.equal(data.requests.length,2);
});

test('workspace loads old pending requests past both the history cap and the first page',async()=>{
 const loadWorkspace=vm.runInNewContext(src.slice(src.indexOf('async function wfLoadWorkspaceRequests('),src.indexOf('async function reload('))+';wfLoadWorkspaceRequests');
 const make=(id,created_at='2026-12-31')=>({id,created_at});
 const pending=Array.from({length:250},(_,i)=>make(String(i+101)));
 const old=make('950','2025-01-01');
 const rows=await loadWorkspace('tenant_id=eq.example',()=>{},async(table,q)=>{
  assert.equal(table,'wm_requests');
  if(q.includes('limit=300'))return [make('101'),make('999')];
  if(q.includes('id=gt.350'))return [old];
  return pending;
 });
 assert.equal(rows.length,252);
 assert.equal(rows.at(-1),old);
});
