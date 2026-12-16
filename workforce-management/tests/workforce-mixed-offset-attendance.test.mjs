import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('function attendanceRows('),src.indexOf('function wfInspectAttendanceEvents('));
const taiDay=at=>new Date(Date.parse(at)+8*3600000).toISOString().slice(0,10);
const rows=vm.runInNewContext(code+';attendanceRows',{person:()=>({employee_code:'fixture'}),taiDay,taiStamp:String});
function minutes(day,events){
 const a=rows(events.map(([kind,punched_at])=>({member_id:'fixture',kind,punched_at})),day,day);
 assert.equal(a.length,1);assert.equal(a[0].incomplete,false);return a[0].workMinutes;
}
test('mixed UTC and Taipei offsets pair in chronological order',()=>{
 assert.equal(minutes('2099-01-01',[['IN','2099-01-01T09:00:00+08:00'],['OUT','2099-01-01T08:00:00Z']]),420);
});
test('mixed-offset breaks are subtracted from paired shift length',()=>{
 assert.equal(minutes('2099-01-02',[['BREAK_END','2099-01-02T04:00:00+03:00'],['OUT','2099-01-02T10:00:00+08:00'],
 ['IN','2099-01-02T08:00:00+08:00'],['BREAK_START','2099-01-02T00:30:00Z']]),90);
});
