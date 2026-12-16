import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=runInNewContext(source.match(/function wfShiftTemplateReceipt\([\s\S]*?\n\}/)[0]+';wfShiftTemplateReceipt');
const input={name:'夜班',starts_local:'22:00',ends_local:'06:00',break_minutes:0};
const row={...input,id:'test-template',tenant_id:'company-a',starts_local:'22:00:00',ends_local:'06:00:00'};
test('SCH-06 confirms the exact overnight template from PostgREST',()=>{
 assert.equal(fn([row],'company-a',input),true);
 for(const response of [null,[],[row,row],[{...row,id:' '}],[{...row,tenant_id:'other'}],[{...row,name:'其他'}],[{...row,ends_local:'06:00:01'}],[{...row,break_minutes:1}]])
  assert.equal(fn(response,'company-a',input),false);
 assert.match(source,/if\(!wfShiftTemplateReceipt\(result,tenant_id,templateConfig.values\)\)\s+throw Error/);
});
