import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const chunk=s.slice(s.indexOf('const wfInviteAcceptFlights'),s.indexOf('const originalNoTenant'));
const id='42cfdede-3cbd-4b18-b42d-55bcaa123e22';
const receipt={tenant_id:id,member_id:'40cfdede-3cbd-4b18-b42d-55bcaa123e22',name:'不是企業名稱'};
function fixture(){
 let done;
 const flight=new Promise(resolve=>{done=resolve});
 const location={hash:'#invite='+'a'.repeat(48),pathname:'/',search:''}, app={token:'fixture',tenantId:'before'};
 const r={location,app,done,calls:0,notices:[],retry:false,fail:false};
 const c=vm.createContext({location,app,URLSearchParams,history:{replaceState:()=>{location.hash=''}},
  call:()=>{r.calls++;return flight},$:()=>({querySelector:()=>r.retry}),reload:async()=>{if(r.fail)throw Error('offline')},
  banner:(...args)=>r.notices.push(args)});
 r.run=vm.runInContext("let wfWorkspaceGeneration=0;const wfWorkspaceScope=()=>app.tenantId+'|'+wfWorkspaceGeneration;"+chunk+';acceptPendingInvite',c);
 return r;
}
test('accept once and do not claim an employee name is the company',async()=>{
 const r=fixture(),pending=r.run();await r.run();r.done(receipt);await pending;
 assert.equal(r.calls,1);assert.equal(r.app.tenantId,id);assert.equal(r.location.hash,'');assert.deepEqual(r.notices,[['已接受員工邀請',false]]);
});
test('a newer link still visible after the old request returns',async()=>{
 const r=fixture(),pending=r.run();r.location.hash='#invite='+'b'.repeat(48);r.done(receipt);await pending;
 assert.equal(r.app.tenantId,'before');assert.equal(r.location.hash,'#invite='+'b'.repeat(48));assert.deepEqual(r.notices,[]);
});
test('a malformed success reply cannot select or clear an invite',async()=>{
 const r=fixture(),pending=r.run();r.done({tenant_id:id});
 await assert.rejects(pending,/確認邀請結果/);assert.equal(r.app.tenantId,'before');assert.match(r.location.hash,/^#invite=/);
});
test('loaded membership but failed refresh directs the user to reload',async()=>{
 for(const field of ['fail','retry']){
  const r=fixture(),pending=r.run();r[field]=true;r.done(receipt);await pending;
  assert.equal(r.app.tenantId,id);assert.match(r.notices[0][0],/^已接受邀請/);assert.equal(r.notices[0][1],true);
 }
});
