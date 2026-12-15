import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=new Function(app.slice(app.indexOf('function wfAvailabilityReceipt('),app.indexOf('const baseAction=action;'))+';return wfAvailabilityReceipt')();
const payload={member_id:'member-a',starts_at:'2027-01-20T22:00:00+08:00',ends_at:'2027-01-21T06:00:00+08:00',available:false};
const row={...payload,tenant_id:'tenant-a',id:'ffffffff-1111-4222-8333-444444444444',status:'pending'};
test('availability receipt is one scoped pending row; permits equivalent serialized timestamps',()=>{
 assert.equal(fn([{...row,starts_at:'2027-01-20T14:00:00Z',ends_at:'2027-01-20T22:00:00Z'}],'tenant-a',payload),true);
 for(const bad of [[],null,row,[row,row],[{...row,tenant_id:'tenant-b'}],[{...row,member_id:'other'}],[{...row,id:'no-id'}],[{...row,status:'approved'}],[{...row,starts_at:'2027-01-20T22:00:00Z'}],[{...row,available:true}]])
  assert.equal(fn(bad,'tenant-a',payload),false);
});

test('transport ambiguity cannot unlock duplicate submit; late receipts cannot affect replacement form or workspace',async()=>{
 const block=app.slice(app.indexOf('const extraNames=new Set'),app.indexOf('function showExtraForm('));
 for(const scenario of ['network','replacement','workspace']){
  let identity='A',release,close=0,saved=0,reload=0;
  const node={isConnected:true},overlay={querySelector:()=>active};
  let active=node;
  const state={mode:'real',token:'mock',tenantId:'tenant-a'};
  const api=new Function('app','action','wfWorkspaceScope','call','$','closeModal','banner','reload',
    block+';return action;')(state,()=>{},()=>identity,()=>new Promise((resolve,reject)=>{release={resolve,reject};}),
    ()=>overlay,()=>{close++;},msg=>{if(msg==='已儲存')saved++;},()=>{reload++;});
  const sent=api('availability',payload,node);
  if(scenario==='network'){
   release.reject(new TypeError('failed after dispatch'));
   await assert.rejects(sent,err=>err.code==='availability_unconfirmed');
  }else{
   if(scenario==='workspace')identity='B';else active={isConnected:true};
   release.resolve([row]);
   await sent;
  }
  assert.equal(close,0);assert.equal(saved,0);assert.equal(reload,scenario==='workspace'?1:0);
 }
});
