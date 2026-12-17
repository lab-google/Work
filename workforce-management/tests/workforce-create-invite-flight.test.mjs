import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('const wfInviteCreateFlights'),src.indexOf('const wfInviteAcceptFlights'));
test('owner invite creation issues one credential and never displays a late foreign-scope receipt',async()=>{
 for(const variant of ['same','switched','invalid']){
  let resolve,scope='tenant-a',writes=0,modals=0;
  const c=vm.createContext({app:{mode:'real',tenantId:scope,token:'test'},role:()=> 'owner',wfWorkspaceScope:()=>scope,
  call:async(url,method,payload)=>{assert.equal(payload.p_tenant,'tenant-a');assert.equal(payload.p_member,'mock-user');writes++;return new Promise(r=>resolve=r);},
  wfEmployeeEntry:()=> 'synthetic link',openModal:()=>modals++,esc:String});
  vm.runInContext(fn,c);
  const first=c.showInvite('mock-user');await c.showInvite('mock-user');
  assert.equal(writes,1);
  if(variant==='switched')scope='tenant-b';
  resolve(variant==='invalid'?null:'a'.repeat(48));
  if(variant==='invalid')await assert.rejects(first,/無法確認邀請/);else await first;
  assert.equal(modals,variant==='same'?1:0);
 }
});
