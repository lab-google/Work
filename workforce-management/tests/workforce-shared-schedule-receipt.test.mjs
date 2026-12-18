import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const valid=new Function(extract('function dayAdd(','\n')+extract('function wfSharedScheduleReceipt(','function wfRenderSharedSchedule(')+'return wfSharedScheduleReceipt')();
const week='2026-12-14', scope=0, label='核准班表', row={member_id:'employee',name:'店員',
 starts_at:'2026-12-13T23:00:00+08:00',ends_at:'2026-12-14T06:00:00+08:00'};
test('shared schedule accepts legitimate empty and overnight at week opening',()=>{
 assert.ok(valid({label,scope,rows:[]},week,"org"));
 assert.ok(valid({label,scope,rows:[row]},week,"org"));
});
test('shared schedule rejects foreign-week, inconsistent and partial receipts',()=>{
 for(const bad of [null,{label,scope,rows:[null]},{label,scope,rows:[{...row,ends_at:'2026-12-14T00:00:00+08:00'}]},
  {label,scope,rows:[{...row,starts_at:'2026-12-21T00:00:00+08:00',ends_at:'2026-12-21T01:00:00+08:00'}]},
  {label,scope,rows:[{...row,ends_at:'2026-12-13T22:00:00+08:00'}]},{label,scope,rows:[{...row,member_id:null}]},
  {label:'',scope,rows:[]},{label,scope,rows:{}}
 ])assert.equal(valid(bad,week,"org"),false);
});

test('shared week rerender restores only the week control actually focused',()=>{
 const run=new Function('document','$','app','heading','esc','panel','dayAdd','wfWorkspaceScope','wfEmployeeScheduleView',
  'wfEmployeeScheduleWeek','wfSharedScheduleKey','wfIsEmployeeTrial','wfSharedScheduleResult',
  'wfTrialSharedSchedule','wfEmployeeScheduleTabs','wfSharedWeekFromDate','WF_SHARED_WEEK_MIN','WF_SHARED_WEEK_MAX',
  extract('function wfRenderSharedSchedule(){','const wfBeforeEmployeeSchedule')+'return wfRenderSharedSchedule()');
 for(const kind of ['step','disabled','date','other']){
  const called=[],step={disabled:kind==='disabled',focus:()=>called.push('step')};
  const date={focus:()=>called.push('date')};
  const active={matches:()=>kind==='step'||kind==='disabled',id:kind==='date'?'wfSharedWeek':'',
   dataset:{wfSharedWeek:'1'}};
  const nodes={appContent:{contains:()=>kind!=='other',querySelector:()=>step},wfSharedWeek:date,pageDescription:{}};
  run({activeElement:active},id=>nodes[id],{data:{}},()=>{},String,()=>'',()=>week,()=>'',()=> 'org',
   ()=>week,()=> 'key',()=>true,null,()=>({label,scope,rows:[]}),()=>'',()=>week,'2000-01-03','2150-12-31');
  assert.deepEqual(called,kind==='other'?[]:[kind==='step'?'step':'date']);
 }
});

test('same-week wrong-view responses never enter my schedule, even if structurally complete',()=>{
 assert.equal(valid({label,scope,rows:[row]},week,'mine','employee'),false);
 assert.equal(valid({label,scope:-2,rows:[row]},week,'mine','another employee'),false);
 assert.equal(valid({label,scope:-2,rows:[row]},week,'mine',null),false);
 assert.equal(valid({label,scope:-2,rows:[row]},week,'org'),false);
 assert.equal(valid({label,rows:[]},week,'org'),false);
 assert.equal(valid({label,scope:'0',rows:[]},week,'org'),false);
 assert.equal(valid({label,scope:-2,rows:[row]},week,'mine','employee'),true);
 assert.equal(valid({label,scope:-2,rows:[]},week,'mine','employee'),true);
 assert.equal(valid({label,scope:-1,rows:[row]},week,'org'),true);
});

test('shared schedule rejects timestamps that depend on browser timezone or roll into a different calendar day',()=>{
 for(const invalid of ['2026-12-14T09:00:00','2026-12-14','2026-12-13T24:00:00+08:00'])
  assert.equal(valid({label,scope,rows:[{...row,starts_at:invalid,ends_at:'2026-12-14T12:00:00+08:00'}]},week,'org'),false,invalid);
 assert.equal(valid({label,scope,rows:[{...row,starts_at:'2026-12-14T01:00:00.123456Z',ends_at:'2026-12-14T12:00:00+08:00'}]},week,'org'),true);
});
