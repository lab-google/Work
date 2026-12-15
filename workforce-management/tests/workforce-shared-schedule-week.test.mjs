import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const week=new Function(extract('function dayAdd(','\n')+extract('function wfValidWeeklyDate(','\n')+
 extract('const WF_SHARED_WEEK_MIN=','function wfEmployeeScheduleWeek(')+'return wfSharedWeekFromDate')();

test('shared schedule rejects blank, invalid days and out-of-range request weeks',()=>{
 for(const value of ['', '2026-02-30','1999-12-31','2000-01-01','2000-01-02','2151-01-01','2026-3-1'])
  assert.equal(week(value),null,value);
});

test('shared schedule normalizes valid dates to the same Taipei calendar Monday',()=>{
 for(const [selected,monday] of [['2000-01-03','2000-01-03'],['2000-01-09','2000-01-03'],
  ['2026-01-01','2025-12-29'],['2026-12-19','2026-12-14'],['2150-12-31','2150-12-28']])
  assert.equal(week(selected),monday,selected);
});
