import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const grab=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const ctx=vm.createContext({});
vm.runInContext(grab('function wfOrgChain(','function wfOrgMaxDepth(')+grab('function wfVisibilityMemberIds(','let wfVisibilityState='),ctx);
const units=[{id:'a',parent_department_id:null},{id:'b',parent_department_id:'a'},{id:'c',parent_department_id:'a'},{id:'d',parent_department_id:null}];
const m=(id,role,department_id,job_title,reports_to,extra={})=>({id,role,department_id,job_title,reports_to,status:'active',...extra});
const data={departments:units,members:[m('owner','owner',null,'總經理',null),m('lead','manager','a','處長','owner',{org_managed_unit_ids:['a']}),m('one','employee','b','專員','lead'),m('two','employee','c','專員','lead'),m('three','employee','d','專員',null),m('matrix','employee','d','兼任','lead',{org_secondary_unit_ids:['b']}),m('off','employee','b','專員','lead',{status:'inactive'})]};
const blank={effect:'allow',actor_title:'',actor_unit:'',actor_member:'',target_title:'',target_member:'',scopes:[],target_units:[],include_children:true};
const rule=x=>({...blank,...x});
const ids=(actor,rules)=>Array.from(ctx.wfVisibilityMemberIds(data,data.members.find(m=>m.id===actor),rules)).sort();
test('owner without a unit sees all active employees, manager sees only managed units',()=>{assert.deepEqual(ids('owner',[]),['lead','matrix','one','owner','three','two']);assert.deepEqual(ids('lead',[]),['lead','matrix','one','two']);});
test('position and unit jointly qualify; cross-unit target title filter',()=>{const r=[rule({actor_title:'專員',actor_unit:'b',target_units:['c'],target_title:'專員'})];assert.deepEqual(ids('one',r),['one','two']);assert.deepEqual(ids('three',r),['three']);});
test('deny takes precedence, own schedule remains visible',()=>{const r=[rule({actor_member:'one',scopes:['company']}),rule({actor_member:'one',effect:'deny',scopes:['company'],target_member:'two'}),rule({actor_member:'one',effect:'deny',scopes:['self']})];assert.deepEqual(ids('one',r),['lead','matrix','one','owner','three']);});
test('relative peer scopes do not cross independent roots',()=>{assert.deepEqual(ids('one',[rule({actor_member:'one',scopes:['peers']})]),['one','two']);});
test('primary and secondary memberships both qualify; exact target unit does not include descendants',()=>{assert.deepEqual(ids('three',[rule({actor_member:'three',target_units:['b']})]),['matrix','one','three']);assert.deepEqual(ids('three',[rule({actor_member:'three',target_units:['a'],include_children:false})]),['lead','three']);});
test('report chain and superior selection do not depend on actor unit',()=>{assert.deepEqual(ids('lead',[rule({actor_member:'lead',scopes:['superior']})]),['lead','matrix','one','owner','two']);});

function editor(reply, {confirm=true}={}){
 let listener,release,reject;
 const flight=new Promise((r,j)=>{release=r;reject=j});
 const draft=[rule({actor_member:'one',scopes:['self']})];
 const state={config:{revision:4,rules:[],enabled:true},draft:[],preview:[],busy:false};
 const app={tab:'org',mode:'real',tenantId:'TENANT-A',token:'test'};
 const messages=[],requests=[],frames=[];
 const ctx=vm.createContext({
  app,structuredClone,wfVisibilityState:state,document:{addEventListener:(_,fn)=>listener=fn},
  wfOrgCanEdit:()=>true,wfIsEmployeeTrial:()=>false,wfWorkspaceScope:()=>app.tenantId,
  wfVisibilityReadDraft:()=>draft,wfVisibilityRefresh:()=>frames.push(state.busy),
  $:()=>null,confirm:()=>confirm,render:()=>{},banner:(...args)=>messages.push(args),
  call:async (...args)=>{requests.push(args);return await flight}
 });
 vm.runInContext(grab('function wfVisibilityCanonical','function wfVisibilityReadDraft')+
  grab('function wfVisibilityValidate','function wfOrgScheduleSettings'),ctx);
 const save=()=>listener({target:{closest:()=>({dataset:{wfVis:'save'}})}});
 return {ctx,save,app,messages,requests,state,frames,draft,release:()=>release(reply??null),fail:()=>reject(Error("offline"))};
}
test('visibility editor locks every rule field during save and accepts only the next exact revision',async()=>{
 const ruleSet=[rule({actor_member:'one',scopes:['self']})];
 const f=editor({enabled:true,rules:ruleSet,revision:5});
 const writing=f.save();await f.save();
 assert.deepEqual(f.frames,[true]);
 assert.match(src,/<fieldset[^\n]+state\.busy\?'disabled'/);
 assert.equal(f.requests.length,1);
 assert.equal(f.requests[0][2].p_revision,4);
 f.release();await writing;
 assert.equal(f.state.config.revision,5);
 assert.deepEqual(f.frames,[true,false]);
 assert.deepEqual(f.messages,[['班表可見權限已儲存']]);
});
test('ambiguous visibility save preserves draft and cannot resend without reload',async()=>{
 for(const reply of [null,{enabled:true,revision:5,rules:[]},{enabled:true,revision:6,rules:[rule({actor_member:'one',scopes:['self']})]}]){
  const f=editor(reply);const writing=f.save();f.release();await writing;
  assert.equal(f.state.config.revision,4);
  assert.equal(f.state.draft,f.draft);
  assert.equal(f.state.saveUncertain,true);
  assert.equal(f.messages.length,0);
  await f.save();assert.equal(f.requests.length,1);
 }
});
test('visibility save reply from original workspace cannot update the new screen',async()=>{
 const f=editor({enabled:true,rules:[rule({actor_member:'one',scopes:['self']})],revision:5});
 const writing=f.save();f.app.tenantId='TENANT-B';f.release();await writing;
 assert.equal(f.state.config.revision,4);
 assert.equal(f.messages.length,0);
 assert.deepEqual(f.frames,[true]);
});
test('transport failure locks the original visibility draft without retrying the write',async()=>{
 const f=editor(null);
 const writing=f.save();f.fail();await writing;
 assert.equal(f.requests[0][4],false);
 assert.equal(f.state.saveUncertain,true);
 assert.equal(f.state.draft,f.draft);
 assert.equal(f.state.config.revision,4);
 await f.save();
 assert.equal(f.requests.length,1);
});
test('transport failure after scope change does not surface old write state',async()=>{
 const f=editor(null);
 const writing=f.save();f.app.tenantId='TENANT-B';f.fail();await writing;
 assert.equal(f.state.saveUncertain,undefined);
 assert.equal(f.messages.length,0);
 assert.deepEqual(f.frames,[true]);
});
