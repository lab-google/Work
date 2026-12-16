import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('copy week distinguishes confirmed zero from a malformed receipt',()=>{
 const source=app.match(/function wfCopyWeekMessage\(result\)\{[\s\S]*?\n\}/)?.[0];
 assert.ok(source);
 const message=new Function(source+';return wfCopyWeekMessage')();
 assert.match(message({created:0,as_draft:true}),/未新增/);
 assert.match(message({created:3,as_draft:true}),/3 筆班次/);
 for(const invalid of [null,{}, {created:'3',as_draft:true},{created:-1,as_draft:true},{created:3,as_draft:false}])
  assert.throws(()=>message(invalid),/先檢查下週草稿/);
});
