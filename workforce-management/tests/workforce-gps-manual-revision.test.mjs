import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const s=readFileSync(new URL('../app.js',import.meta.url),'utf8');const start=s.indexOf(" const toggle=$('gps_required')",s.indexOf('function showGpsSettings'));
const js=s.slice(start,s.indexOf('let wfPeriodFormScope',start)).trim().slice(0,-1);
test('late GPS callback keeps manual coordinates and never fills another company form',()=>{
 for(const type of ['normal','manual','switched']){
  let onSuccess,scope='a';
  const names=['gps_required','latitude','longitude','radius_m','wfGpsSettingsHint','wfGpsLocate','wfGpsLocateStatus'];
  const nodes=Object.fromEntries(names.map(name=>[name,{name,value:'',setCustomValidity(){},listeners:{},closest(){return {isConnected:true}},
  addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);}}]));
  const ctx=vm.createContext({$:id=>nodes[id],wfWorkspaceScope:()=>scope,wfBranchGpsConfig:()=>({}),
   navigator:{geolocation:{getCurrentPosition(fn){onSuccess=fn;}}}});
  vm.runInContext(js,ctx);
  nodes.wfGpsLocate.listeners.click[0]();
  if(type==='manual'){nodes.latitude.value='22';for(const f of nodes.latitude.listeners.input)f();}
  if(type==='switched')scope='b';
  onSuccess({coords:{latitude:24,longitude:121,accuracy:18}});
  assert.equal(nodes.latitude.value,type==='manual'?'22':type==='normal'?'24':'');
  if(type==='manual'){assert.equal(nodes.wfGpsLocate.disabled,false);assert.match(nodes.wfGpsLocateStatus.textContent,/保留/);}
 }
});
