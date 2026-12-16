import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=runInNewContext(src.match(/async function wfCloseAttendanceCase\([\s\S]*?\n\}/)[0]+';wfCloseAttendanceCase');
test('ATT-13 only confirms the matching closed case',async()=>{
 const result={id:'case-a',status:'resolved'};
 assert.strictEqual(await fn(async (name,data)=>{
  assert.equal(name,'wm_resolve_attendance_anomaly');
  assert.equal(data.p_id,'case-a');
  assert.equal(data.p_note,'請假紀錄已核對');
  return result;
 },'case-a','請假紀錄已核對'),result);
 for(const response of [null,false,{},[result],{...result,id:'case-b'},{...result,status:'open'}])
  await assert.rejects(fn(async()=>response,'case-a','x'),/原案件，不要直接重送/);
 assert.match(src,/result=await wfCloseAttendanceCase\(rpc,data.id,data.note\);/);
});
test('ATT-13 does not retransmit when the closure result is unknown',async()=>{
 for(const status of [undefined,408,503,403]){
  let n=0;
  const error=Object.assign(new Error('拒絕結案'),{httpStatus:status});
  await assert.rejects(fn(async()=>{n++;throw error},'case-a','x'),status===403?/拒絕結案/:/不要直接重送/);
  assert.equal(n,1);
 }
});
