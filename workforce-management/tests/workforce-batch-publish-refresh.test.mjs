import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const code=s.slice(s.indexOf('function wfOpenBatchPublishDrafts(){'),s.indexOf('// HR-SCH-04:'));
function fixture({writeError=false,partial=false,refreshError=false,retry=false,switchScope=false}={}){
 const r={scope:'A',writes:0,refreshes:0,notices:[]};
 const checkbox={checked:true,value:'one'}, submit={isConnected:true,disabled:false};
 const nodes={wfBatchDraftList:{querySelectorAll:()=>[checkbox],addEventListener(){}},wfBatchDraftSubmit:submit,wfBatchDraftCount:{},appContent:{querySelector:()=>retry}};
 vm.runInNewContext(code+';wfOpenBatchPublishDrafts();',{
  app:{},wfBatchDraftBusy:false,WF_BATCH_DRAFT_LIMIT:40,wfBatchViewKey:()=>r.scope,wfWorkspaceScope:()=>r.scope,
  wfBatchDrafts:()=>[{id:'one',member_id:'one',starts_at:'time'}], person:()=>({display_name:'測試員工'}),personLabel:()=>'',branch:()=>null,esc:String,taiStamp:String,
  $:id=>nodes[id],openModal(){},closeModal(){submit.isConnected=false},
  wfPublishSelectedDrafts:async()=>{r.writes++;if(writeError)throw Error('發布不明');return {published:new Set(['one']),unconfirmed:partial?[{name:'測試員工',starts_at:'time'}]:[]}},
  reload:async()=>{r.refreshes++;if(switchScope)r.scope='B';if(refreshError)throw Error('讀取失敗')},
  banner:(...args)=>r.notices.push(args)
 });
 r.run=()=>submit.onclick();return r;
}
for(const options of [{refreshError:true},{retry:true},{partial:true,refreshError:true}]){
 test('confirmed batch then refresh failure '+JSON.stringify(options),async()=>{
  const r=fixture(options);await r.run();assert.equal(r.writes,1);assert.equal(r.refreshes,1);
  assert.match(r.notices[0][0],/確認發布 1 筆/);assert.match(r.notices[0][0],/不要直接重送/);
  if(options.partial)assert.match(r.notices[0][0],/未確認 1 筆/);
 });
}
test('failed write and failed read do not claim confirmation',async()=>{
 const r=fixture({writeError:true,refreshError:true});await r.run();
 assert.equal(r.refreshes,1);assert.match(r.notices[0][0],/^發布不明/);
});
test('banners cannot cross workspace changes during refresh',async()=>{
 const r=fixture({switchScope:true});await r.run();assert.deepEqual(r.notices,[]);
});
