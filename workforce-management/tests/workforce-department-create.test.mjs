import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const {wfDepartmentConfig:config,wfDepartmentReceipt:receipt}=new Function(source.slice(source.indexOf('function wfDepartmentConfig('),source.indexOf('function showDepartment(){'))+'return {wfDepartmentConfig,wfDepartmentReceipt}')();
test('department creation trims names and verifies current branch before writing',()=>{
 const branches=[{id:'a',tenant_id:'t'},{id:'b',tenant_id:'other'}];
 assert.deepEqual(config({name:'  營運  ',branch_id:'a'},branches,'t'),{name:'營運',branch_id:'a'});
 for(const d of [{name:' ',branch_id:'a'},{name:'x'.repeat(81),branch_id:'a'},{name:'營運',branch_id:'b'},{name:'營運',branch_id:''}])
  assert.throws(()=>config(d,branches,'t'));
});
test('successful department creation requires one exact receipt',()=>{
 const expected={name:'營運',branch_id:'a'},good={id:'returned',tenant_id:'t',...expected};
 assert.equal(receipt([good],'t',expected),true);
 for(const result of [null,[],[good,good],[{...good,id:''}],[{...good,tenant_id:'other'}],[{...good,branch_id:'b'}],[{...good,name:'其他'}]])
  assert.equal(receipt(result,'t',expected),false);
});
