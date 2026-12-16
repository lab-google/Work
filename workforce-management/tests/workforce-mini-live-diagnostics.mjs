const states=new Set(['external','error','timeout','ready']);

export function safeMiniLocation(raw,target){
 const expected=new URL(target);
 try{
  const url=new URL(raw);
  if(!['http:','https:'].includes(url.protocol))return {origin:'unavailable',path:'unavailable',kind:'unavailable'};
  const canonical=url.origin===expected.origin;
  const retired=url.origin==='https://hub-google.github.io';
  return {origin:canonical||retired?url.origin:'other HTTP origin',
   path:/^\/Work\/mini(?:\/index\.html|\/)?$/.test(url.pathname)?url.pathname:'other path',
   kind:canonical&&url.pathname===expected.pathname?'canonical':retired?'retired-origin':canonical?'unexpected-path':'unexpected-origin'};
 }catch{return {origin:'unavailable',path:'unavailable',kind:'unavailable'};}
}

export async function waitForMiniStartup(page,target,observe){
 try{
  await page.waitForFunction(({origin,path})=>location.origin!==origin||location.pathname!==path||
   ['external','error','timeout','ready'].includes(document.querySelector('#wfMiniBanner')?.dataset.startupState),
   {origin:new URL(target).origin,path:new URL(target).pathname},{timeout:30000});
 }catch{
  const location=safeMiniLocation(page.url(),target);
  observe(location);
  throw Error(location.kind==='canonical'?'LINE MINI startup timeout on canonical page: '+JSON.stringify(location):
   'LINE MINI navigation did not reach canonical page: '+JSON.stringify(location));
 }
 const location=safeMiniLocation(page.url(),target);
 observe(location);
 if(location.kind!=='canonical')throw Error('LINE MINI unexpected main-frame destination: '+JSON.stringify(location));
 const state=await page.locator('#wfMiniBanner').getAttribute('data-startup-state');
 if(state!=='external')throw Error('LINE MINI terminal state: '+(states.has(state)?state:'unknown'));
}

export async function runRequiredChecks(groups){
 const failed=[];
 for(const [name,check] of groups){
  try{await check();}catch{failed.push(name);}
 }
 if(failed.length)throw Error('Required browser checks failed: '+failed.join(', '));
}
