import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('async function wfLoadAttendanceCases'),src.indexOf('function wfOwnOpenAnomaly'));
function fixture(){
 const app={mode:'real',tab:'anomalies',user:{id:'employee'},token:'qa',tenantId:'test',data:{},anomalyFrom:'a',anomalyThrough:'b'};
 let writes=0,release,c;
 c=vm.createContext({app,URLSearchParams,wfAttendanceCaseKey:()=>app.anomalyFrom,
   wfAttendanceCaseSearch:null,wfAttendanceResult:()=>c.wfAttendanceCaseSearch?.key===app.anomalyFrom?c.wfAttendanceCaseSearch:null,
   render(){},role:()=>'employee',wfAttendanceCaseDates:()=>({begin:'a',end:'b'}),
   wfVerifyScopedScheduleRole:async()=>({id:'employee'}),wfHistoryPages:async()=>[],
   call:async(url,method)=>{if(method==='POST'){writes++;await new Promise(r=>release=r);}else return 0;}});
 vm.runInContext(fn,c);
 return {app,go:c.wfLoadAttendanceCases,writes:()=>writes,release:()=>release()};
}
test('same-period refresh shares the in-flight read/write round and remains retryable',async()=>{
 const f=fixture();const a=f.go(),b=f.go();await new Promise(setImmediate);
 assert.equal(f.writes(),1);f.release();await Promise.all([a,b]);
 const c=f.go();await new Promise(setImmediate);assert.equal(f.writes(),2);f.release();await c;
});
test('date change while verifying scope never writes for the obsolete lookup',async()=>{
 const f=fixture();const a=f.go();f.app.anomalyFrom='new';await a;assert.equal(f.writes(),0);
});
