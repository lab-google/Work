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

const requestReceiptCode=extract('const wfUnconfirmedRequestForms=', 'async function action(');
const runReceipt=(state={scope:'A'},query=async()=>[])=>new Function('state','query',requestReceiptCode+
 'const wfWorkspaceScope=()=>state.scope;const wfPunchUuid=s=>typeof s==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);return wfSendOwnRequest;')(state,query);
const id='12000000-0000-4000-8000-000000000001';
const data={kind:'leave',member_id:'member',leave_kind:'annual',starts_at:'2026-12-31T23:55+08:00',ends_at:'2027-01-01T00:05+08:00'};
const good={id,status:'pending',tenant_id:'tenant',member_id:'member',kind:'leave',leave_kind:'annual',starts_at:'2026-12-31T15:55:00Z',ends_at:'2026-12-31T16:05:00Z'};
const build=()=>{const notice={hidden:true,textContent:''};return {notice,querySelector:()=>notice};};
test('standard request confirms only the submitted pending row and exact Taipei instants',async()=>{
 for(const receipt of [good,[good],{...good,kind:'correction',leave_kind:null}]){
  const form=build(),d={...data,kind:(Array.isArray(receipt)?receipt[0]:receipt).kind};
  assert.equal(await runReceipt()(form,d,'tenant','A',async()=>receipt),receipt);
  assert.equal(form.notice.hidden,true);
 }
 for(const bad of [null,[],[good,good],{...good,tenant_id:'old'},{...good,member_id:'other'},{...good,status:'approved'},{...good,id:'x'},{...good,kind:'correction'},{...good,leave_kind:'sick'},{...good,ends_at:good.starts_at}]){
  const form=build(),send=runReceipt();let calls=0;
  await assert.rejects(send(form,data,'tenant','A',async()=>{calls++;return bad;}),e=>e.code==='request_unconfirmed');
  await assert.rejects(send(form,data,'tenant','A',async()=>{calls++;return good;}),e=>e.code==='request_unconfirmed');
  assert.equal(calls,1);
  assert.equal(form.notice.hidden,false);
  assert.match(form.notice.textContent,/先到申請紀錄/);
 }
});
test('overtime confirms the same pending request, worker, company and actual time interval',async()=>{
 const overtime={...data,kind:'overtime',overtime_timing:'retroactive'};
 const receipt={id,status:'pending',overtime_timing:'retroactive'};
 const row={...good,kind:'overtime',overtime_timing:'retroactive'};
 let reads=0;
 const confirmed=runReceipt(undefined,async(table,filter)=>{
  const params=new URLSearchParams(filter);
  assert.equal(table,'wm_requests');
  assert.equal(params.get('id'),'eq.'+id);
  assert.equal(params.get('tenant_id'),'eq.tenant');
  assert.equal(params.get('member_id'),'eq.member');
  reads++;
  return [row];
 });
 assert.equal(await confirmed(build(),overtime,'tenant','A',async()=>receipt),receipt);
 assert.equal(reads,1);
 for(const bad of [[],[row,row],[{...row,tenant_id:'other'}],[{...row,member_id:'other'}],
  [{...row,kind:'leave'}],[{...row,ends_at:row.starts_at}],[{...row,overtime_timing:'advance'}],null]){
  const form=build();let writes=0;
  const attempt=runReceipt(undefined,async()=>{if(bad===null)throw TypeError('read failed');return bad;});
  const post=async()=>{writes++;return receipt;};
  await assert.rejects(attempt(form,overtime,'tenant','A',post),/無法確認/);
  await assert.rejects(attempt(form,overtime,'tenant','A',post),/尚未確認/);
  assert.equal(writes,1);
  assert.equal(form.notice.hidden,false);
 }
 const state={scope:'A'};
 const changed=runReceipt(state,async()=>{state.scope='B';return [row];});
 assert.equal(await changed(build(),overtime,'tenant','A',async()=>receipt),null);
 await assert.rejects(runReceipt(undefined,async()=>{throw Error('should not read');})(
  build(),overtime,'tenant','A',async()=>({...receipt,overtime_timing:'advance'})),/無法確認/);
});
test('only definitive rejection permits retry; disconnect/timeout/5xx do not',async()=>{
 const send=runReceipt(),form=build(),err=status=>Object.assign(Error('server'),{httpStatus:status});
 await assert.rejects(send(form,data,'tenant','A',async()=>{throw err(403);}),/server/);
 assert.equal(await send(form,data,'tenant','A',async()=>good),good);
 for(const e of [new TypeError('network'),err(408),err(502)]){
  const other=build();
  await assert.rejects(send(other,data,'tenant','A',async()=>{throw e;}),/無法確認/);
  assert.equal(other.notice.hidden,false);
 }
});
test('late receipt cannot show successful submission after workspace changes',async()=>{
 const state={scope:'A'},form=build(),send=runReceipt(state);
 assert.equal(await send(form,data,'tenant','A',async()=>{state.scope='B';return good;}),null);
 assert.equal(form.notice.hidden,true);
});
test('public action dispatch forwards the originating modal to the base request handler',async()=>{
 const declaration=app.indexOf('action=async function(name,data,submitForm=null){');
 const boundary=app.indexOf('if(app.busy)',declaration);
 const dispatch=new Function('extraNames','baseAction','let action;'+app.slice(declaration,boundary)+'}; return action;')(
  new Set(),(name,payload,form)=>({name,payload,form}));
 const form=build();
 assert.deepEqual(await dispatch('request',data,form),{name:'request',payload:data,form});
});
