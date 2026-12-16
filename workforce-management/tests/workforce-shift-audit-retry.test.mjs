import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('async function wfOpenShiftAudit'),src.indexOf('function calendarRows'));
test('shift audit retries once in-place and discards late results after scope changes',async()=>{
 let scope='A',reads=0,dispatch,reply;
 const body={isConnected:true},retry={hidden:true,setAttribute(){},removeAttribute(){},addEventListener(k,f){dispatch=f;}};
 const document={activeElement:retry};
 body.focus=()=>{document.activeElement=body;};
 const c=vm.createContext({document,openModal(){},wfCurrentAuditShift:()=>true,wfWorkspaceScope:()=>scope,wfUserError:e=>e.message,
 $:id=>id==='wfShiftAuditBody'?body:retry,wfReadShiftAudit:()=>++reads===1?Promise.reject(Error('暫時失敗')):new Promise(r=>reply=r)});
 await vm.runInContext(fn+'\nwfOpenShiftAudit("shift")',c);
 assert.equal(body.textContent,'暫時失敗');assert.equal(retry.hidden,false);
 const p=dispatch();await dispatch();assert.equal(reads,2);reply([]);await p;
 assert.match(body.innerHTML,/沒有已記錄/);assert.equal(retry.hidden,true);assert.equal(document.activeElement,body);
 const fresh=vm.runInContext('wfOpenShiftAudit("shift")',c);body.innerHTML='新畫面';scope='B';reply([]);await fresh;
 assert.equal(body.innerHTML,'新畫面');
});
