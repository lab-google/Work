import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const i=source.indexOf('const wfLeaveAmendFlights=');
const code=source.slice(i,source.indexOf('},true);',i)+8);
function fixture(){
 let listener,resolve,reject;
 const flight=new Promise((a,b)=>{resolve=a;reject=b});
 const form={dataset:{form:'wf_leave_amend_review'},button:{disabled:false},querySelector(){return this.button}};
 const status={calls:0,closed:0,messages:[],visible:form,scope:'A',retry:false,refreshFails:false};
 vm.runInNewContext(code,{
  $:id=>id==='overlay'?{addEventListener:(type,callback)=>listener=callback,contains:f=>status.visible===f}:{querySelector:()=>status.retry},
  app:{mode:'real',token:'fixture'},FormData:class{entries(){return [['p_amendment','case'],['p_approved','true']]}},
  wfWorkspaceScope:()=>status.scope,call:()=>{status.calls++;return flight},closeModal:()=>{status.closed++;status.visible=null},
  reload:async()=>{if(status.refreshFails)throw Error('stale')},banner:(message,error)=>status.messages.push([message,error])
 });
 const submit=()=>listener({target:form,preventDefault(){},stopImmediatePropagation(){}});
 return {status,form,submit,resolve,reject};
}
test('overlapping submissions write once and a newer dialog stays open',async()=>{
 const f=fixture(), first=f.submit();
 await f.submit();
 assert.equal(f.status.calls,1);
 f.status.visible={};f.resolve();await first;assert.equal(f.status.closed,0);
});
test('failed writes allow retry in same form only',async()=>{
 const f=fixture(), pending=f.submit();f.reject(Error('write failed'));await pending;
 assert.equal(f.form.button.disabled,false);assert.equal(f.status.messages[0][0],'write failed');
});
for(const kind of ['refreshFails','retry'])test(kind+' after confirmed write does not offer resubmit',async()=>{
 const f=fixture();f.status[kind]=true;const p=f.submit();f.resolve();await p;
 assert.equal(f.status.closed,1);assert.match(f.status.messages[0][0],/^已保存/);assert.equal(f.form.button.disabled,true);
});
test('tenant switches drop stale responses',async()=>{
 const f=fixture(),p=f.submit();f.status.scope='B';f.resolve();await p;
 assert.deepEqual(f.status.messages,[]);assert.equal(f.status.closed,0);
});
