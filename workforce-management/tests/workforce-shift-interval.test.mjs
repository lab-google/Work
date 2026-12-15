import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const block=app.slice(app.indexOf('function wfShiftInterval('),app.indexOf("async function demo(action='snapshot'"));
const {wfShiftInterval,wfValidateTrialShift}=new Function(block+';return {wfShiftInterval,wfValidateTrialShift};')();
const at=(time)=>'2027-01-20T'+time+':00+08:00';
const slot=(start,end,x={})=>({member_id:'staff-1',branch_id:'branch-1',starts_at:at(start),ends_at:at(end),status:'draft',...x});
const current=slot('09:00','14:00',{id:'existing'});
test('manual shift validation rejects invalid durations and permits cross-midnight shifts within 24 hours',()=>{
 assert.throws(()=>wfShiftInterval(slot('10:00','10:00')),/24 小時/);
 assert.throws(()=>wfShiftInterval(slot('11:00','10:00')),/24 小時/);
 assert.throws(()=>wfShiftInterval({...current,starts_at:'unknown'}),/24 小時/);
 assert.throws(()=>wfShiftInterval({...current,ends_at:'2027-01-21T09:01:00+08:00'}),/24 小時/);
 assert.doesNotThrow(()=>wfShiftInterval({...current,ends_at:'2027-01-21T09:00:00+08:00'}));
});
test('trial is half-open and detects the same staff member crossing branches while excluding self and cancellations',()=>{
 assert.throws(()=>wfValidateTrialShift([current],slot('10:00','11:00',{branch_id:'branch-2'})),/重疊/);
 assert.throws(()=>wfValidateTrialShift([current],slot('10:00','11:00',{id:'other',status:'published'})),/重疊/);
 assert.doesNotThrow(()=>wfValidateTrialShift([current],slot('10:00','11:00',{id:'existing'})));
 assert.doesNotThrow(()=>wfValidateTrialShift([current],slot('14:00','15:00')));
 assert.doesNotThrow(()=>wfValidateTrialShift([current],slot('10:00','11:00',{member_id:'staff-2'})));
 assert.doesNotThrow(()=>wfValidateTrialShift([{...current,status:'cancelled'}],slot('10:00','11:00')));
 assert.doesNotThrow(()=>wfValidateTrialShift([current],slot('10:00','11:00',{status:'cancelled'})));
});
