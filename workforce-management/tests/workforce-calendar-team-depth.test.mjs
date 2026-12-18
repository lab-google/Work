import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const src=process.env.WORK_APP_BASELINE?fs.readFileSync(process.env.WORK_APP_BASELINE,'utf8'):fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const team=src.slice(src.indexOf('async function wfCalendarTeam'),src.indexOf('async function wfReadPeriodCalendarRows'));
const run=depth=>vm.runInNewContext(team+"; wfCalendarTeam('A','0',()=>{})",{
 URLSearchParams,query:async()=>[{id:'0'}],
 wfReadTenantKeyset:async(_,q)=>{
  const parent=Number(q.get('reports_to').slice(4,-1));
  return parent<depth?[{id:String(parent+1),tenant_id:'A',status:'active',reports_to:String(parent)}]:[];
 }
});
test('the final permitted layer can be shown when it really is the end',async()=>assert.equal((await run(63)).length,64));
test('additional descendants prevent publishing a partial calendar roster',async()=>assert.rejects(run(64),/管理名冊超過/));
