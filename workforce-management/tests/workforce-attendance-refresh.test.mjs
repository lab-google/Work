import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('async function wfLoadAttendanceCases'),src.indexOf('function wfOwnOpenAnomaly'));
function fixture({actor="employee",bad=false}={}){
 const app={mode:'real',tab:'anomalies',user:{id:'employee'},token:'qa',tenantId:'test',data:{},anomalyFrom:'a',anomalyThrough:'b'};
 let writes=0,release,c;const notices=[];
 c=vm.createContext({app,URLSearchParams,wfAttendanceCaseKey:()=>app.anomalyFrom,
   wfAttendanceCaseSearch:null,wfAttendanceResult:()=>c.wfAttendanceCaseSearch?.key===app.anomalyFrom?c.wfAttendanceCaseSearch:null,
   render(){},role:()=>actor,manager:()=>actor==='manager',banner:m=>notices.push(m),wfAttendanceCaseDates:()=>({begin:'a',end:'b'}),
   wfVerifyScopedScheduleRole:async()=>({id:'employee'}),wfHistoryPages:async()=>[],
   call:async(url,method,_body,_token,retry)=>{if(method==='POST'){writes++;assert.equal(retry,false);await new Promise(r=>release=r);return bad?null:{from:'a',through:'b',checked_shifts:2,created_anomalies:1};}return 0;}});
 vm.runInContext(fn,c);
 return {app,go:c.wfLoadAttendanceCases,writes:()=>writes,release:()=>release(),notices,result:()=>c.wfAttendanceCaseSearch};
}
test('same-period refresh shares the in-flight read/write round and remains retryable',async()=>{
 const f=fixture();const a=f.go(),b=f.go();await new Promise(setImmediate);
 assert.equal(f.writes(),1);f.release();await Promise.all([a,b]);
 const c=f.go();await new Promise(setImmediate);assert.equal(f.writes(),2);f.release();await c;
});
test('date change while verifying scope never writes for the obsolete lookup',async()=>{
 const f=fixture();const a=f.go();f.app.anomalyFrom='new';await a;assert.equal(f.writes(),0);
});

test('manager scan shows exact counts after one verified refresh; unconfirmed scan is not success',async()=>{
 for(const bad of [false,true]){
  const f=fixture({actor:'manager',bad});
  const pending=f.go(true);await new Promise(setImmediate);
  assert.equal(f.writes(),1);
  f.release();await pending;
  assert.deepEqual(f.notices,bad?[]:['已完成 2 個班別檢查，新增 1 件異常']);
  if(bad)assert.match(f.result().error,/無法確認/);
 }
 const f=fixture();await f.go(true);assert.equal(f.writes(),0);
});
