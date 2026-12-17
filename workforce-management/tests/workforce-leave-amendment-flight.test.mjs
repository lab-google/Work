import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const i=source.indexOf('const wfLeaveAmendFlights=');
const code=source.slice(i,source.indexOf('},true);',i)+8);
const ID='11111111-1111-4111-8111-111111111111',ORIGINAL='22222222-2222-4222-8222-222222222222';
const approved={id:ID,status:'approved',required_steps:1,completed_steps:1};
function fixture({isRequest=false,choice='true'}={}){
 let listener,resolve,reject;
 const flight=new Promise((a,b)=>{resolve=a;reject=b});
 const form={dataset:{form:isRequest?'wf_leave_amend_request':'wf_leave_amend_review'},button:{disabled:false},querySelector(){return this.button}};
 const status={calls:0,closed:0,messages:[],visible:form,scope:'A',retry:false,refreshFails:false};
 vm.runInNewContext(code,{
  $:id=>id==='overlay'?{addEventListener:(type,callback)=>listener=callback,contains:f=>status.visible===f}:{querySelector:()=>status.retry},
  app:{mode:'real',token:'fixture'},FormData:class{entries(){return isRequest?[['p_request',ORIGINAL]]:[['p_amendment',ID],['p_approved',choice]]}},
  wfAssertOwnLeaveChange:()=>({}),wfLeaveAmendPayload:v=>v,wfWorkspaceScope:()=>status.scope,call:()=>{status.calls++;return flight},closeModal:()=>{status.closed++;status.visible=null},
  reload:async()=>{if(status.refreshFails)throw Error('stale')},banner:(message,error)=>status.messages.push([message,error])
 });
 const submit=()=>listener({target:form,preventDefault(){},stopImmediatePropagation(){}});
 return {status,form,submit,resolve,reject};
}
test('overlapping submissions write once and a newer dialog stays open',async()=>{
 const f=fixture(), first=f.submit();
 await f.submit();
 assert.equal(f.status.calls,1);
 f.status.visible={};f.resolve(approved);await first;assert.equal(f.status.closed,0);
});
test('failed writes allow retry in same form only',async()=>{
 const f=fixture(), pending=f.submit();f.reject(Error('write failed'));await pending;
 assert.equal(f.form.button.disabled,false);assert.equal(f.status.messages[0][0],'write failed');
});
for(const kind of ['refreshFails','retry'])test(kind+' after confirmed write does not offer resubmit',async()=>{
 const f=fixture();f.status[kind]=true;const p=f.submit();f.resolve(approved);await p;
 assert.equal(f.status.closed,1);assert.match(f.status.messages[0][0],/^已保存/);assert.equal(f.form.button.disabled,true);
});
test('tenant switches drop stale responses',async()=>{
 const f=fixture(),p=f.submit();f.status.scope='B';f.resolve(approved);await p;
 assert.deepEqual(f.status.messages,[]);assert.equal(f.status.closed,0);
});

test('missing or mismatched approval receipt does not close the form or permit resubmission',async()=>{
 for(const reply of [null,{...approved,id:ORIGINAL},{...approved,status:'rejected'},{...approved,completed_steps:0}]){
  const f=fixture(),p=f.submit();f.resolve(reply);await p;
  assert.equal(f.status.closed,0);assert.equal(f.form.button.disabled,true);
  assert.match(f.status.messages[0][0],/無法確認/);assert.equal(f.status.messages[0][1],true);
  await f.submit();assert.equal(f.status.calls,1);
 }
});
test('receipt wording distinguishes requested, approval stage, approved and rejected',async()=>{
 for(const [opts,reply,expected] of [
  [{isRequest:true},{id:ID,request_id:ORIGINAL,required_steps:2,status:'pending'},/等待簽核/],
  [{},{id:ID,required_steps:3,completed_steps:2,status:'pending'},/待後續簽核/],
  [{},approved,/已完成核准/],
  [{choice:'false'},{id:ID,required_steps:1,completed_steps:0,status:'rejected'},/保留原核准期間/],
 ]){
  const f=fixture(opts),p=f.submit();f.resolve(reply);await p;
  assert.equal(f.status.closed,1);assert.match(f.status.messages[0][0],expected);
  assert.equal(f.status.messages[0][1],false);
 }
});
test('a new amendment must name the original leave request',async()=>{
 const f=fixture({isRequest:true}),p=f.submit();
 f.resolve({id:ID,request_id:ID,required_steps:2,status:'pending'});await p;
 assert.equal(f.status.closed,0);assert.match(f.status.messages[0][0],/無法確認/);
});
