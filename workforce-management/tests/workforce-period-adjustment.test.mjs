import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const {payload,confirm}=vm.runInNewContext(s.slice(s.indexOf('function wfPeriodAdjustmentPayload('),s.indexOf('const baseAction=action;'))+';({payload:wfPeriodAdjustmentPayload,confirm:wfAssertPeriodAdjustmentReceipt})');
test('month correction validates existing SQL constraints before either mode',()=>{
 for(const value of ['0','-0','',0,'1e1','1.5','43201','-43201'])assert.throws(()=>payload({minutes_delta:value,reason:'測試單'}),/整數分鐘/);
 for(const value of ['43200','-43200',' -5 '])assert.equal(payload({minutes_delta:value,reason:'　測試單　'}).minutes_delta,Number(value));
 for(const reason of [' ','兩字','單'.repeat(501)])assert.throws(()=>payload({minutes_delta:'1',reason}),/3 至 500/);
 assert.equal(payload({minutes_delta:'-1',reason:'　測試單　'}).reason,'測試單');
});
test('closure receipt must identify the same saved correction',()=>{
 const id='42cfdede-3cbd-4b18-b42d-55bcaa123e22';
 for(const r of [null,{closure_id:'wrong',adjustment_id:id},{closure_id:'a'},{closure_id:'a',adjustment_id:'00000000-0000-0000-0000-000000000000'}])assert.throws(()=>confirm(r,'a'),/原月份/);
 assert.doesNotThrow(()=>confirm({closure_id:'a',adjustment_id:id},'a'));
});
