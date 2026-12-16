import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const valid=new Function(extract('function dayAdd(','\n')+extract('function wfSharedScheduleReceipt(','function wfRenderSharedSchedule(')+'return wfSharedScheduleReceipt')();
const week='2026-12-14', label='核准班表', row={member_id:'employee',name:'店員',
 starts_at:'2026-12-13T23:00:00+08:00',ends_at:'2026-12-14T06:00:00+08:00'};
test('shared schedule accepts legitimate empty and overnight at week opening',()=>{
 assert.ok(valid({label,rows:[]},week));
 assert.ok(valid({label,rows:[row]},week));
});
test('shared schedule rejects foreign-week, inconsistent and partial receipts',()=>{
 for(const bad of [null,{label,rows:[null]},{label,rows:[{...row,ends_at:'2026-12-14T00:00:00+08:00'}]},
  {label,rows:[{...row,starts_at:'2026-12-21T00:00:00+08:00',ends_at:'2026-12-21T01:00:00+08:00'}]},
  {label,rows:[{...row,ends_at:'2026-12-13T22:00:00+08:00'}]},{label,rows:[{...row,member_id:null}]},
  {label:'',rows:[]},{label,rows:{}}
 ])assert.equal(valid(bad,week),false);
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
   ()=>week,()=> 'key',()=>true,null,()=>({label,rows:[]}),()=>'',()=>week,'2000-01-03','2150-12-31');
  assert.deepEqual(called,kind==='other'?[]:[kind==='step'?'step':'date']);
 }
});
