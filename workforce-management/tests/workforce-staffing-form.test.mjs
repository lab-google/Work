import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const config=runInNewContext(source.match(/function wfStaffingRequirementConfig\([\s\S]*?\n\}/)[0]+';wfStaffingRequirementConfig');
const overnight={branch_id:'branch',weekday:'0',starts_local:'22:00',ends_local:'06:00',needed:'2'};
test('SCH-10 explicitly supports Sunday, overnight and existing 24-hour windows',()=>{
 assert.equal(JSON.stringify(config(overnight)),JSON.stringify({...overnight,weekday:0,needed:2}));
 assert.equal(config({...overnight,ends_local:'22:00',needed:'100'}).ends_local,'22:00');
 assert.match(source,/name==='requirement'\?wfStaffingRequirementConfig\(data\)/);
 assert.match(source,/insert\('wm_staffing_requirements',staffingConfig\)/);
});
test('SCH-10 rejects incomplete or malformed inputs rather than coercing them',()=>{
 for(const fields of [{weekday:''},{weekday:'7'},{weekday:null},{starts_local:''},{ends_local:'24:00'},{needed:''},{needed:'2.5'},{needed:'0'},{needed:'101'},{branch_id:''}])
  assert.throws(()=>config({...overnight,...fields}));
});
