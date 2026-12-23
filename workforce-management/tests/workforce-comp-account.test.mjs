import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {compTimeAccount,buildPayrollHandoffExport} from '../prd-modules.mjs';
import {createDefaultExtState,renderAdminReportsPanel} from '../prd-ui.mjs';
const t='T',day='2027-01-20',row=(id,member_id,entry_type,hours,opts={})=>({id,tenant_id:t,member_id,entry_type,hours,effective_date:'2027-01-18',...opts});
const account=(id,rows,asOf=day)=>compTimeAccount(rows,t,id,asOf);
test('two actual people keep distinct credited/debited time and future events are excluded',()=>{
 const a=[row('1','A','accrual',2),row('2','A','usage',1,{effective_date:'2027-01-21'})],b=[row('3','B','accrual',1.5),row('4','B','usage',1)];
 assert.equal(account('A',a).available,2);assert.equal(account('B',b).available,.5);assert.equal(account('C',[]).available,0);assert.equal(account('A',a,'2027-01-21').available,1);
 assert.equal(a.length,2);assert.equal(b.length,2);
});
test('unscoped, duplicate and ill-formed dates never become balances',()=>{
 const a=row('1','A','accrual',2);for(const items of [[a,a],[{...a,tenant_id:'B'}],[{...a,member_id:'B'}],[{...a,effective_date:'2027-02-30'}],[{...a,hours:'no'}],[{...a,expires_on:'2027-01-01'}]])assert.throws(()=>account('A',items));
 assert.throws(()=>account('A',[],'2027-02-30'));
});
test('unassignable expired lots or unreconciled debits keep full ledger with unavailable balance',()=>{
 const a=row('1','A','accrual',2,{expires_on:'2027-01-19'}),u=row('2','A','usage',1);assert.equal(account('A',[a]).available,0);assert.equal(account('A',[a,u]).available,null);assert.equal(account('A',[u]).available,null);assert.equal(account('A',[a,u]).rows.length,2);
});
test('administrative handoff distinguishes missing fields from known zero; no automatic 160 hours',()=>{
 const s=buildPayrollHandoffExport({tenantId:'T',periodLabel:day,rows:[{employee_code:'A',comp_time_available_hours:.5,unpaired_punch_days:0},{employee_code:'B',comp_time_available_hours:null}]}).csv;
 const [h,a,b]=s.split('\r\n');assert.ok(h.includes('regular_hours_estimate'));assert.match(a,/"A","","","","","","0.50","0",/);assert.match(b,/"B","","","","","","","",/);
});
test('fresh trial contains no anonymous four-hour opening account',()=>assert.deepEqual(createDefaultExtState().compTimeLedger,[]));
const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const body=src.slice(src.indexOf('function wfCompContext(){'),src.indexOf("document.addEventListener('wm-comp-account-source'"));
const person=(id,role)=>({id,tenant_id:t,role,user_id:'U'+id,employee_code:id,display_name:id,status:'active'});
const people=[person('HR','hr'),person('A','employee'),person('B','employee')];
const ids=Array.from({length:252},(_,i)=>(i+1).toString(16).padStart(8,'0')+'-0000-4000-8000-000000000001');
function formal(actor,admin,query){
 const app={tab:'reports',mode:'real',data:{members:people},tenantId:t,token:'local-fixture',user:{id:actor.user_id}};
 const scope=vm.createContext({app,wfAdminMode:admin,wfMyMember:()=>actor,role:()=>actor.role,wfWorkspaceScope:()=>app.tenantId,today:()=>day,URLSearchParams,query});
 const k=src.slice(src.indexOf('async function wfReadTenantKeyset('),src.indexOf('async function wfRunStaffingCoverage('));vm.runInContext(k+body,scope);
 return scope;
}
test('signed-in HR reads one employee with actual keyset paging; note and payroll fields never requested',async()=>{
 let memberships=0;const parts=[];const hr=people[0], instance=formal(hr,true,async(table,q)=>{
  const p=new URLSearchParams(q);assert.equal(p.get('tenant_id'),'eq.T');
  if(table==='wm_members'){memberships++;assert.equal(p.get('user_id'),'eq.UHR');return [hr];}
  assert.equal(table,'wm_comp_time_ledger');assert.equal(p.get('member_id'),'eq.A');assert.equal(p.get('order'),'id.asc');assert.ok(!p.get('select').includes('note'));
  const cursor=p.get('id')?.slice(3)??'';const block=ids.filter(x=>x>cursor).slice(0,Number(p.get('limit')));parts.push(block.length);return block.map(id=>row(id,'A','accrual',.5));
 });
 const c=instance.wfCompContext(),r=await instance.wfLoadCompAccount(c.scope,'A');assert.equal(account('A',r.records).available,126);assert.deepEqual(parts,[250,2,0]);assert.equal(memberships,2);
});
test('employee only sees self, stale membership yields no account and personal page is read-only',async()=>{
 const self=people[1];let checks=0;const f=formal(self,false,async(table)=>table==='wm_members'?(++checks===1?[self]:[]):[]);
 const c=f.wfCompContext();assert.deepEqual(Array.from(c.people,p=>p.id),['A']);await assert.rejects(f.wfLoadCompAccount(c.scope,'A'),/身分/);
 const html=renderAdminReportsPanel({ctx:c,selected:'A',curr:c.people[0],account:account('A',[])});assert.match(html,/僅供查閱/);assert.ok(!html.includes('data-prd-form="add_comp_time"'));assert.ok(!html.includes('export-all'));
});
test('approved request is capped by actual paired attendance minus previous credit; overlapping source is not counted twice',()=>{
 const who=people[1];const req=(id,start,end)=>({id,tenant_id:t,member_id:'A',kind:'overtime',status:'approved',starts_at:'2027-01-18T'+start+':00+08:00',ends_at:'2027-01-18T'+end+':00+08:00'});
 const one=req('Q','18:00','20:00'),two=req('OVERLAP','19:00','20:30'),three=req('NOPUNCH','21:00','22:00');
 const d={members:[who],requests:[one,two,three],compTimeLedger:[row('1','A','accrual',.5,{source_request_id:'Q',source_from:one.starts_at,source_until:one.ends_at})]};
 const f=vm.createContext({wfTrialOvertimeEvidence:(d,{request})=>({kind:request.id==='NOPUNCH'?'missing':'compared',overlap:120})});vm.runInContext(body,f);
 const r=f.wfTrialCompSources(d,{admin:true,trial:true,tenant:t},'A');assert.deepEqual(Array.from(r,x=>[x.id,x.minutes]),[['Q',90]]);
});
