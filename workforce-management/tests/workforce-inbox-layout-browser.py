"""Employee inbox UI regression. Build via node cf-pages-build.mjs, then run locally.
WM_PHASE=live expects the old mobile defect; deployed checks the public MAIN trial.
Trial writes are browser-local. All external calls except read-only MAIN assets are blocked.
"""
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
from pathlib import Path
import os,mimetypes
phase=os.environ.get('WM_PHASE','after')
assert phase in ('live','after','deployed')
root=Path(__file__).resolve().parents[1]/'dist'
evidence=Path(os.environ.get('WM_EVIDENCE_DIR','inbox-proof'));evidence.mkdir(parents=True,exist_ok=True)
def tour(context,w,url):
 def go(p,tab):
  if p.locator('#menuToggle').is_visible() and not p.locator('.sidebar.open').count():p.locator('#menuToggle').click()
  option=p.locator(f'#nav [data-tab="{tab}"]')
  group=option.locator('xpath=ancestor::details[1]')
  if group.count() and group.get_attribute('open') is None:group.locator('summary').click()
  option.click()
 def sync(p):p.wait_for_function("()=>document.getElementById('connectionLabel')?.textContent==='資料已同步'")
 def open_page(path):
  p=context.new_page();p.set_default_timeout(12000)
  resp=p.goto(url+path,wait_until='domcontentloaded',timeout=42000);assert resp.status==200
  sync(p);return p
 hr=open_page('/admin/?view=trial');go(hr,'schedule');assert hr.get_by_text('班型範本',exact=True).count()
 emp=open_page('/employee/?view=trial')
 emp.locator('#wfTrialRole').select_option('W011')
 def notice(t):return emp.locator('#appContent tbody tr').filter(has=emp.get_by_text(t,exact=True))
 def ready():emp.wait_for_function("()=>document.querySelectorAll('#toast .toast').length===0")
 def shot(key):ready();emp.screenshot(path=str(evidence/f'inbox-{phase}-{key}-{w}.png'))
 def target(r):return r.get_by_role('button',name='標記已讀')
 def exists(t):return notice(t).count()==1
 title='本週班表已發布';other='歡迎使用工作怪獸'
 go(emp,'inbox');assert exists(title) and exists(other);emp.get_by_role('button',name='查詢未讀').click()
 row=notice(title);btn=target(row);ready();assert btn.count()==1
 box=btn.bounding_box();sw=emp.locator('#appContent .table-wrap').evaluate("x=>[x.scrollWidth,x.clientWidth,x.scrollLeft]");assert sw[2]==0
 if phase=='live' and w==390:assert box['x']>w and sw[0]>sw[1]
 else:
  assert 0<=box['x']<box['x']+box['width']<=w and sw[0]<=sw[1]+1
  if w==390:assert box['height']>=44
 shot('unread');btn.click();assert not exists(title) and exists(other)
 emp.get_by_role('button',name='最近通知').click();assert exists(title) and notice(title).get_by_text('已讀',exact=True).count()==1 and not target(notice(title)).count() and target(notice(other)).count()==1
 shot('read')
 go(emp,'overview');emp.locator('#wfTrialRole').select_option('W002');go(emp,'inbox');emp.get_by_role('button',name='查詢未讀').click();assert exists(title) and exists(other) and target(notice(title)).count()==1
 go(emp,'overview');emp.locator('#wfTrialRole').select_option('W011');go(emp,'inbox');emp.get_by_role('button',name='查詢未讀').click()
 assert not exists(title) and exists(other);target(notice(other)).click();emp.get_by_text('目前沒有資料',exact=True).wait_for()
 emp.get_by_role('button',name='最近通知').click();assert emp.locator('#appContent tbody tr').count()==2 and emp.locator('[data-action="readNotice"]').count()==0
 print(phase,w,'x=',round(box['x'],1),'button height',round(box['height'],1),'table scroll:',sw,'scoped employee W011 2→1→0; W002 retained 2; recent 2 marked read',flush=True)
with sync_playwright() as p:
 use_live=phase in ('live','deployed')
 proxy=urlparse(os.environ.get('https_proxy',''))
 args={}
 if os.getenv('WM_CHROME'):args['executable_path']=os.environ['WM_CHROME']
 if use_live and proxy.hostname and proxy.port:args['proxy']={'server':proxy.scheme+'://'+proxy.hostname+':'+str(proxy.port)}
 browser=p.chromium.launch(**args)
 for w,h in [(390,844),(1366,768)]:
  c=browser.new_context(viewport={'width':w,'height':h},service_workers='block',ignore_https_errors=True,timezone_id='Asia/Taipei',is_mobile=w==390)
  def route(r):
   u=urlparse(r.request.url)
   if use_live:
    if r.request.method=='GET' and u.hostname=='lab-google.github.io' and u.path.startswith('/Work/'):return r.continue_()
   elif u.hostname=='workmonster-fixture.invalid' and r.request.method=='GET':
    target=root/(u.path.lstrip('/')+('index.html' if u.path.endswith('/') else ''))
    if target.is_file():return r.fulfill(body=target.read_bytes(),content_type=mimetypes.guess_type(str(target))[0] or 'application/octet-stream')
   return r.abort()
  c.route('**/*',route)
  tour(c,w,'https://lab-google.github.io/Work' if use_live else 'https://workmonster-fixture.invalid')
  c.close()
 browser.close()
