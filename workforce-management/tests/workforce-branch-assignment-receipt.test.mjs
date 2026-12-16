import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const confirm=runInNewContext(src.match(/async function wfConfirmBranchAssignment\([\s\S]*?\n\}/)[0]+';wfConfirmBranchAssignment',{URLSearchParams});
const id='12345678-1234-1234-1234-123456789abc';
const data={member_id:'m',branch_id:'b',active_from:'2026-12-16',active_until:''};
const row={...data,active_until:null,tenant_id:'t',id};
test('ORG-13 confirms one exact assignment including an open-ended date',async()=>{
 const result=await confirm(async(name,p)=>{
  assert.equal(name,'wm_assign_branch'); assert.equal(p.p_until,null);
  return {id};
 },async(table,qs)=>{
  assert.equal(table,'wm_member_branches');
  const q=new URLSearchParams(qs);assert.equal(q.get('tenant_id'),'eq.t');assert.equal(q.get('id'),'eq.'+id);
  return [row];
 },'t',data,()=>false);
 assert.equal(result.id,id);
 for(const rows of [null,[],[row,row],[{...row,member_id:'wrong'}],[{...row,branch_id:'wrong'}],[{...row,tenant_id:'wrong'}],[{...row,active_until:'2026-12-16'}]])
  await assert.rejects(confirm(async()=>({id}),async()=>rows,'t',data,()=>false),/不要直接重送/);
});
test('ORG-13 never queries from a new workspace or after an invalid receipt',async()=>{
 for(const kind of ['invalid-id','changed','timeout']){
  let stale=false,n=0;
  await assert.rejects(confirm(async()=>{
   if(kind==='changed')stale=true;
   if(kind==='timeout')throw Error('disconnected');
   return {id:kind==='invalid-id'?'invalid':id};
  },async()=>{n++;return [row]},'t',data,()=>stale),/不要直接重送/);
  assert.equal(n,0);
 }
});
