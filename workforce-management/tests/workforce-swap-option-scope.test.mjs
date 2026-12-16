import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function wfSwapOptions(){'),source.indexOf('function showSwapDialog(){'));
function fixture(mode,selected,actor){
 const member=(id,status='active',tenant_id='one')=>({id,status,tenant_id});
 const shift=(id,member_id,status='published',starts_at='2200-01-02',tenant_id='one')=>({id,member_id,status,starts_at,tenant_id});
 const members=[member('A'),member('B'),member('C'),member('inactive','inactive'),member('foreign','active','two')];
 const shifts=[shift('a','A'),shift('b','B'),shift('c','C'),shift('d','A','draft'),shift('old','B','published','2000-01-01'),shift('i','inactive'),shift('f','foreign','published','2200-01-02','two')];
 const scope={app:{mode,tenantId:'one',data:{members,shifts:mode==='demo'?shifts.filter(s=>s.id!=='f'):shifts}},getSelected:()=>selected,wfIsEmployeeTrial:()=>mode==='demo'&&selected!==null,wfAvailabilitySelf:()=>actor?{id:actor}:null};
 return vm.runInNewContext(code+';wfSwapOptions()',scope);
}
const ids=rows=>Array.from(rows,r=>r.id);
test('changing source reoffers prior coworker and excludes the new source employee',()=>{
 const q=fixture('demo',null,null);
 assert.deepEqual(ids(q.sources),['a','b','c']);
 assert.deepEqual(ids(q.targets('a')),['b','c']);
 assert.deepEqual(ids(q.targets('b')),['a','c']);
 assert.deepEqual(ids(q.targets('missing')),[]);
});
test('employee trial and signed-in role cannot originate another employee shift',()=>{
 const demo=fixture('demo','B',null),real=fixture('real',null,'B');
 for(const q of [demo,real]){
  assert.deepEqual(ids(q.sources),['b']);
  assert.deepEqual(ids(q.targets('b')),['a','c']);
  assert.deepEqual(ids(q.targets('a')),[]);
 }
 assert.deepEqual(ids(fixture('real',null,null).sources),[]);
});
