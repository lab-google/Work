import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const chunk=app.slice(app.indexOf('function wfScheduleRuleConfig('),app.indexOf('function wfStaffingRequirementConfig('));
const parse=vm.runInNewContext(chunk+'\nwfScheduleRuleConfig');
const valid={effective_from:'2024-02-29',min_rest_minutes:'0',max_shift_minutes:'1440',max_week_minutes:'10080'};
test('schedule rule validates exact UI forms and retains explicit zero',()=>{
 assert.equal(parse(valid).min_rest_minutes,0);
 assert.equal(parse(valid).max_shift_minutes,1440);
 for(const value of ['',null,'1.5','1e2','-1','10081'])assert.throws(()=>parse({...valid,max_week_minutes:value}));
 for(const value of ['0000-02-29','2026-02-29'])assert.throws(()=>parse({...valid,effective_from:value}));
});
test('schedule rule needs explicit confirmed result for the same effective date',async()=>{
 const a=app.indexOf("   else if(name==='schedule_rules'){"),b=app.indexOf("   else if(name==='attendance_rule')",a);
 const block=app.slice(a,b).replace("else if(name==='schedule_rules')","if(true)");
 const save=vm.runInNewContext('(async (data,tenant_id,rpc)=>{let result;'+block+';return result})');
 for(const receipt of [null,{saved:false,effective_from:valid.effective_from},{saved:true,effective_from:'2024-03-01'}])await assert.rejects(save(parse(valid),'tenant',async()=>receipt));
 assert.equal((await save(parse(valid),'tenant',async()=>({saved:true,effective_from:valid.effective_from}))).saved,true);
});
