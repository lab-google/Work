import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const code=app.slice(app.indexOf('const wfUnconfirmedWithdrawals='),app.indexOf('function wfHistoricWithdrawal('));
const create=()=>new Function(code+';return wfWithdrawRequestReceipt;')();
test('withdrawal accepts only expected withdrawn id; ambiguity blocks re-sending the same request',async()=>{
 for(const bad of [null,{id:'other',status:'withdrawn'},{id:'own',status:'pending'}]){
  const verify=create();let calls=0;
  await assert.rejects(verify('own','A',async()=>{calls++;return bad}),/無法確認撤回/);
  await assert.rejects(verify('own','A',async()=>{calls++;}),/不要直接重送/);
  assert.equal(calls,1);
  assert.deepEqual(await verify('other','A',async()=>({id:'other',status:'withdrawn'})),{id:'other',status:'withdrawn'});
 }
});
test('transport uncertainty blocks retry but an explicit rejection does not',async()=>{
 const verify=create();
 await assert.rejects(verify('a','A',async()=>{throw new TypeError('network')}),/無法確認撤回/);
 await assert.rejects(verify('a','A',async()=>({id:'a',status:'withdrawn'})),/不要直接重送/);
 await assert.rejects(verify('b','A',async()=>{throw Object.assign(Error('拒絕'),{httpStatus:403})}),/拒絕/);
 assert.equal((await verify('b','A',async()=>({id:'b',status:'withdrawn'}))).status,'withdrawn');
});
