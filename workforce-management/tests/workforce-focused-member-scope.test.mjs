import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const select=vm.runInNewContext(s.slice(s.indexOf('function wfSelectMember('),s.indexOf('function getSelected()'))+';wfSelectMember');
const members=[
 {id:'self',tenant_id:'one',user_id:'actor',role:'employee'},
 {id:'peer',tenant_id:'one',user_id:'peer-user',role:'employee'},
 {id:'foreign',tenant_id:'two',role:'employee'}
];
test('former managers cannot restore a stale coworker focus as an employee',()=>{
 assert.equal(select(members,'peer','real','one','actor'),'self');
 assert.equal(select(members,'foreign','real','one','actor'),'self');
 assert.equal(select(members,'peer','real','one','unknown'),'');
});
test('authorized manager keeps only a selection in the same tenant',()=>{
 const manager=[{...members[0],role:'hr'},...members.slice(1)];
 assert.equal(select(manager,'peer','real','one','actor'),'peer');
 assert.equal(select(manager,'foreign','real','one','actor'),'peer');
 assert.equal(select(members,'peer','demo',null,null),'peer');
});
