import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeMiniLocation,waitForMiniStartup,runRequiredChecks} from './workforce-mini-live-diagnostics.mjs';

const target='https://lab-google.github.io/Work/mini/?line_env=developing&liff.state=private';

test('navigation records disclose neither query, credentials nor unknown paths',()=>{
 const retired=safeMiniLocation('https://hub-google.github.io/Work/mini/?token=secret#private',target);
 assert.deepEqual(retired,{origin:'https://hub-google.github.io',path:'/Work/mini/',kind:'retired-origin'});
 const unknown=safeMiniLocation('https://login:pass@sensitive.test/private/abc?secret=123',target);
 assert.deepEqual(unknown,{origin:'other HTTP origin',path:'other path',kind:'unexpected-origin'});
 assert.equal(safeMiniLocation(target,target).kind,'canonical');
});

test('external LINE redirect differs from canonical startup timeout',async()=>{
 const observations=[];
 await assert.rejects(waitForMiniStartup({
  url:()=> 'https://hub-google.github.io/Work/mini/?token=secret',
  waitForFunction:async()=>true,
 },target,x=>observations.push(x)),/retired-origin/);
 await assert.rejects(waitForMiniStartup({
  url:()=>target,waitForFunction:async()=>{throw Error('private');},
 },target,x=>observations.push(x)), error=>/startup timeout on canonical page/.test(error.message)&&!/private/.test(error.message));
 assert.deepEqual(observations.map(x=>x.kind),['retired-origin','canonical']);
});

test('terminal SDK error remains a failure',async()=>{
 await assert.rejects(waitForMiniStartup({
  url:()=>target,waitForFunction:async()=>true,
  locator:()=>({getAttribute:async()=> 'error'}),
 },target,()=>{}),/terminal state: error/);
});

test('Developing failure does not skip Review, Published or admin; required gate stays red',async()=>{
 const observed=[];
 const check=(name,passes=true)=>async()=>{observed.push(name);if(!passes)throw Error('raw secret');};
 await assert.rejects(runRequiredChecks([
  ['Developing',check('Developing',false)],['Review',check('Review')],
  ['Published',check('Published')],['admin',check('admin',false)],
 ]),/^Error: Required browser checks failed: Developing, admin$/);
 assert.deepEqual(observed,['Developing','Review','Published','admin']);
});
