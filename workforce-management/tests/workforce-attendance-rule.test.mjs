import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('attendance rules distinguish blank from intentional zero before a write',()=>{
 const parser=app.match(/function wfAttendanceRulePayload\(data\)\{[\s\S]*?\n\}/)?.[0];
 const logic=app.match(/else if\(name==='attendance_rule'\)\{\s*const values=wfAttendanceRulePayload[\s\S]*?\n   \}/)?.[0];
 assert.ok(parser&&logic);
 const submit=new Function(parser+';return async (data,tenant_id,rpc)=>{const name="attendance_rule";let result;if(false){} '+logic+';return result}')();
 const calls=[],data={grace_minutes:'0',anomaly_sla_hours:'48',quiet_from:'22:00:00',quiet_until:'08:00'};
 const rpc=async (...a)=>{calls.push(a);return {saved:true}};
 return (async()=>{
 for(const delta of [{grace_minutes:''},{grace_minutes:'1.5'},{anomaly_sla_hours:0},{quiet_from:'24:00'}])
  await assert.rejects(submit({...data,...delta},'qa',rpc));
 assert.equal(calls.length,0);
 await assert.rejects(submit(data,'qa',async()=>({saved:false})),/重新查詢/);
 assert.deepEqual(await submit(data,'qa',rpc),{saved:true});
 assert.deepEqual(calls,[['wm_save_attendance_rule',{p_tenant:'qa',p_grace:0,p_sla:48,p_quiet_from:'22:00',p_quiet_until:'08:00'}]]);
 })();
});
