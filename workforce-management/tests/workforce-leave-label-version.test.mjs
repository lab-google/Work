import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const text=src.slice(src.indexOf('const oldLeaveKind=kind;'),src.indexOf('kind=function(v){return wfLeaveRecordLabel({leave_kind:v});};')+'kind=function(v){return wfLeaveRecordLabel({leave_kind:v});};'.length);
test('leave labels are bound to policy version, Taiwan start day and tenant',()=>{
 const mk=(id,label,effective_from,tenant_id='t')=>({id,leave_kind:'annual',label,effective_from,tenant_id});
 const app={mode:'real',tenantId:'t',data:{leavePolicies:[mk('old','舊特休','2026-01-01'),mk('new','新特休','2027-01-01'),mk('other','別公司','2026-12-16','x')]}};
 const c=vm.createContext({app,kind:v=>v==='annual'?'特休':v,today:()=> '2026-12-17',wfValidWeeklyDate:s=>/^\d{4}-\d{2}-\d{2}$/.test(s),
 taiDay:s=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s))});
 vm.runInContext(text,c);
 assert.equal(c.kind('annual'),'舊特休');
 for(const [starts_at,leave_policy_id,want] of [
 ['2026-12-31T15:59:59Z',null,'舊特休'],['2026-12-31T16:00:00Z',null,'新特休'],
 ['2027-01-02T00:00:00Z','old','舊特休'],['2026-12-17T00:00:00Z','other','特休']
 ])assert.equal(c.wfLeaveRecordLabel({leave_kind:'annual',starts_at,leave_policy_id}),want);
});
