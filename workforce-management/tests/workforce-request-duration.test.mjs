import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const check=new Function(extract('function tzIso(','\n')+
 extract('function wfRequestDurationError(','function wfOvertimeTimingError(')+
 'return (kind,start,end)=>wfRequestDurationError(kind,(Date.parse(tzIso(end))-Date.parse(tzIso(start)))/60000);')();
test('leave and correction accept exact 31 days across New Year and reject one minute over',()=>{
 for(const kind of ['leave','correction']){
  assert.equal(check(kind,'2026-12-15T23:00','2027-01-15T23:00'),'');
  assert.match(check(kind,'2026-12-15T23:00','2027-01-15T23:01'),/31 天/);
  assert.match(check(kind,'2026-12-15T23:00','2026-12-15T23:00'),/晚於/);
  assert.equal(check(kind,'2026-12-31T23:55','2027-01-01T00:05'),'');
 }
});
test('overtime keeps its existing 24-hour hard limit',()=>{
 assert.equal(check('overtime','2026-12-31T23:55','2027-01-01T23:55'),'');
 assert.match(check('overtime','2026-12-31T23:55','2027-01-01T23:56'),/24 小時/);
});
