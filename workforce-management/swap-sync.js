/* Workforce swap dialog: refresh selectable shifts whenever opened.
   The app can have newly-published shifts while the current UI still carries
   older state. Always use the same Supabase tenant and the logged-in identity.
   Never bypass the existing server-side swap/consent/review validations. */
const SWAP_UI_SELECTOR='#overlay form[data-form="swap_create"]';
const swapFormCache=new WeakMap();
const taiwanDateTime=new Intl.DateTimeFormat('zh-TW',{
 timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',hour12:false
});
async function freshPublishedShifts(){
 if(!window.wfSwapContext)throw Error('換班功能尚未載入，請重新整理');
 return window.wfSwapContext.snapshot();
}
function swapLabel(shift,members){
 const member=members.find(m=>m.id===shift.member_id);
 const start=taiwanDateTime.format(new Date(shift.starts_at));
 const end=taiwanDateTime.format(new Date(shift.ends_at));
 return (member?.display_name||'員工')+' · '+start+'—'+end;
}
function fillSwapSelect(select,shifts,members,preferred){
 select.replaceChildren(...shifts.map(s=>new Option(swapLabel(s,members),s.id)));
 if(preferred&&shifts.some(x=>x.id===preferred))select.value=preferred;
}
function swapPairAvailable(cache,first,other){
 return !!first&&!!other&&first.member_id!==other.member_id&&(!cache.canExchange||cache.canExchange(first,other));
}
function rebuildSwapTargets(form,cache){
 const from=form.querySelector('[name="source_shift_id"]');
 const to=form.querySelector('[name="target_shift_id"]');
 if(!from||!to)return;
 const selected=cache.shifts.find(x=>x.id===from.value);
 const old=to.value;
 const candidates=cache.shifts.filter(x=>selected&&x.member_id!==selected.member_id);
 const targets=candidates.filter(x=>swapPairAvailable(cache,selected,x))
  .sort((a,b)=>{
   const diffA=Math.abs(Date.parse(a.starts_at)-Date.parse(selected.starts_at));
   const diffB=Math.abs(Date.parse(b.starts_at)-Date.parse(selected.starts_at));
   return Number(b.branch_id===selected.branch_id)-Number(a.branch_id===selected.branch_id)
    ||diffA-diffB;
  });
 fillSwapSelect(to,targets,cache.members,old);
 to.disabled=targets.length===0;
 const button=form.querySelector('button[type="submit"]');
 if(button)button.disabled=targets.length===0;
 const notice=form.querySelector('[data-swap-sync-status]');
 if(notice)notice.textContent=targets.length
  ?'已同步最新班表；請確認雙方班次後送出。'
  :candidates.length?'雙方現有班表與選項時間衝突，請改選自己的班次。':'目前沒有另一位員工可交換的已發布班次。';
 const hint=form.querySelector('[data-swap-conflict-hint]');
 if(hint)hint.textContent=targets.length<candidates.length?'已排除會與任一方現有班表重疊的班次。':'';
}
async function syncSwapForm(){
 const form=document.querySelector(SWAP_UI_SELECTOR);
 if(!form)return;
 const from=form.querySelector('[name="source_shift_id"]');
 const to=form.querySelector('[name="target_shift_id"]');
 const submit=form.querySelector('button[type="submit"]');
 if(!from||!to)return;
 const sourceBefore=from.value;
 from.disabled=true;to.disabled=true;if(submit)submit.disabled=true;
 const notice=document.createElement('p');
 notice.dataset.swapSyncStatus='';
 notice.className='muted';
 notice.setAttribute('role','status');
 notice.textContent='正在更新最新可交換班次…';
 (to.closest('.field')||to.parentElement).appendChild(notice);
 try{
  const fresh=await freshPublishedShifts();
  if(!form.isConnected)return;
  const source=fresh.isDemo?fresh.shifts.filter(s=>!fresh.sourceMemberId||s.member_id===fresh.sourceMemberId):
   fresh.shifts.filter(s=>fresh.members.some(m=>m.id===s.member_id&&m.user_id===fresh.userId));
  if(!source.length)throw new Error('目前沒有自己可交換的已發布班次');
  if(fresh.canExchange){
   const hint=document.createElement('p');hint.dataset.swapConflictHint='';hint.className='muted';
   (to.closest('.field')||to.parentElement).appendChild(hint);
  }
  swapFormCache.set(form,{...fresh,checkedAt:Date.now()});
  fillSwapSelect(from,source,fresh.members,sourceBefore);
  from.disabled=false;
  rebuildSwapTargets(form,fresh);
 }catch(error){
  if(!form.isConnected)return;
  // Fail closed: options generated from stale or unauthorized data must never submit.
  swapFormCache.delete(form);
  from.disabled=true;to.disabled=true;if(submit)submit.disabled=true;
  notice.textContent=(error instanceof Error?error.message:'同步班表失敗')+
   '。尚未同步最新班表，請關閉表單後重新開啟。';
 }
}
// The original app handles the newSwap click first; this listener refreshes the
// already-open form without depending on app module internals.
document.addEventListener('click',event=>{
 if(event.target.closest('[data-extra="newSwap"]'))queueMicrotask(()=>{void syncSwapForm();});
});
document.addEventListener('change',event=>{
 if(!event.target.matches(SWAP_UI_SELECTOR+' [name="source_shift_id"]'))return;
 const form=event.target.closest(SWAP_UI_SELECTOR),cached=form&&swapFormCache.get(form);
 if(cached)rebuildSwapTargets(form,cached);
});


// The server remains authoritative. Capture submission before the app's normal
// form handler so unsynced/stale swaps cannot be submitted via Enter or a crafted DOM.
function workforceSwapCanSubmit(form,cache,now=Date.now()){
 if(!cache||!Number.isFinite(cache.checkedAt)||now-cache.checkedAt>120000)return false;
 const from=form.querySelector('[name="source_shift_id"]');
 const to=form.querySelector('[name="target_shift_id"]');
 if(!from?.value||!to?.value||from.value===to.value)return false;
 const first=cache.shifts.find(s=>s.id===from.value&&s.status==='published');
 const other=cache.shifts.find(s=>s.id===to.value&&s.status==='published');
 if(!swapPairAvailable(cache,first,other))return false;
 return !!(cache.isDemo?(!cache.sourceMemberId||first.member_id===cache.sourceMemberId):cache.members.some(m=>m.id===first.member_id&&m.user_id===cache.userId));
}
document.addEventListener('submit',event=>{
 const form=event.target?.closest(SWAP_UI_SELECTOR);
 if(!form)return;
 const cache=swapFormCache.get(form);if(cache?.scope===window.wfSwapContext?.scope()&&workforceSwapCanSubmit(form,cache))return;
 event.preventDefault();
 event.stopImmediatePropagation();
 const status=form.querySelector('[data-swap-sync-status]');
 if(status)status.textContent='目前班表未同步或已過期，請關閉換班表單重新開啟。';
},true);
