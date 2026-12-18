import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

// Record only public, known assets and coarse UI states; never dump page text,
// URLs with query strings, storage, headers, account data or raw console errors.
export async function openFreshAdminTrial(page, base, out) {
 const target=new URL('admin/?view=trial',base),known=new Map(
  [['admin/','document'],['admin/app.js','app.js'],['admin/swap-sync.js','swap-sync.js']]
   .map(([path,label])=>[new URL(path,base).pathname,label]));
 const assets=[],errors=[];
 const keep=(list,item)=>{if(list.length<20)list.push(item);};
 const labelFor=url=>{try{const parsed=new URL(url);return parsed.origin===target.origin?known.get(parsed.pathname):undefined;}catch{return undefined;}};
 const onResponse=response=>{const asset=labelFor(response.url());if(asset)keep(assets,{asset,status:response.status()});};
 const onFailed=request=>{const asset=labelFor(request.url()),code=/^(?:net::)?(ERR_[A-Z0-9_]+)$/.exec(request.failure()?.errorText||'')?.[1];if(asset)keep(assets,{asset,failed:code||'request_failed'});};
 const onPageError=error=>{const name=['ReferenceError','TypeError','SyntaxError','RangeError','SecurityError'].includes(error.name)?error.name:'other';keep(errors,{source:'pageerror',kind:name});};
 const onConsole=message=>{
  if(message.type()!=='error')return;
  const value=message.text();
  const kind=/dynamically imported module|importing a module script/i.test(value)?'dynamic_import':/javascript module|module script/i.test(value)?'module_load':/ReferenceError|TypeError|SyntaxError|RangeError|SecurityError/.exec(value)?.[0];
  if(kind)keep(errors,{source:'console',kind});
 };
 for(const [event,handler] of [['response',onResponse],['requestfailed',onFailed],['pageerror',onPageError],['console',onConsole]])page.on(event,handler);
 let stage='navigation',httpStatus=null;
 try{
  const response=await page.goto(target.href);
  httpStatus=response?.status()??null;
  stage='trial-sync';
  await page.waitForFunction(()=>document.querySelector('#connectionLabel')?.textContent==='資料已同步');
 }catch{
  const ui=await page.evaluate(()=>{
   const marker=document.querySelector('#connectionLabel')?.textContent?.trim();
   const shell=document.querySelector('#appContent');
   const knownMarker={'正在載入':'loading','資料更新中':'syncing','暫時無法載入資料':'sync-error','尚未登入':'signed-out','資料已同步':'synced'};
   return {
    trial:new URL(location.href).searchParams.get('view')==='trial',
    marker:knownMarker[marker]||(marker?'other':'absent'),
    trialPill:!!document.querySelector('#modePill.demo-pill'),
    bootError:shell?.textContent?.trim()==='管理後台載入失敗，請重新整理。',
    workspace:!!shell?.querySelector('.cards'),
   };
  }).catch(()=>null);
  const diagnostic={stage,httpStatus,assets,errors,ui};
  await writeFile(new URL('fresh-admin-trial-startup.json',out),JSON.stringify(diagnostic,null,2));
  throw new Error('新試用視窗未完成啟動：'+JSON.stringify(diagnostic));
 }finally{
  for(const [event,handler] of [['response',onResponse],['requestfailed',onFailed],['pageerror',onPageError],['console',onConsole]])page.off(event,handler);
 }
}

// Verify the active public workspace, not the first matching DOM node. A closed
// trial roster contains the calendar before any visible HR settings panel.
export async function waitForReadyPublicAdminTab(page, id) {
 assert.equal(new URL(page.url()).searchParams.get('view'),'trial');
 await page.waitForFunction(tab=>
  document.querySelector('#nav button.active')?.dataset.tab===tab&&
  document.querySelector('#modePill')?.classList.contains('demo-pill')&&
  document.querySelector('#connectionLabel')?.textContent==='資料已同步',id);
 if(id==='schedule'){
  const roster=page.locator('#appContent > details[data-wf-trial-roster]');
  const summary=roster.locator(':scope > summary');
  await summary.waitFor({state:'visible'});
  if(!await roster.evaluate(node=>node.open))await summary.click();
  await roster.locator('#weekPicker').waitFor({state:'visible'});
 }
 await page.locator('#appContent :is(.panel,.org-surface,.cards):visible').first().waitFor({state:'visible'});
 assert.equal(await page.getByText('請登入具備設定權限的企業帳號後使用此功能。',{exact:true}).count(),0);
}
