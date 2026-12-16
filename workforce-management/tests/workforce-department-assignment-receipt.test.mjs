import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const check=new Function(source.slice(source.indexOf('function wfMemberDepartmentReceipt('),source.indexOf("const wfChooseDepartment="))+'return wfMemberDepartmentReceipt')();
test('member department update requires the exact employee and tenant receipt',()=>{
 const row={id:'m',tenant_id:'t',department_id:'d'};
 assert.equal(check([row],'t','m','d'),true);
 for(const bad of [null,[],[row,row],[{...row,id:'other'}],[{...row,tenant_id:'other'}],[{...row,department_id:null}],[{id:'m',tenant_id:'t'}]])
  assert.equal(check(bad,'t','m','d'),false);
 assert.equal(check([{...row,department_id:null}],'t','m',null),true);
 assert.equal(check([{id:'m',tenant_id:'t'}],'t','m',null),false);
});
