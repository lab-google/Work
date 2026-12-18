"""Build Work Pages, then run this read-only-origin UI test with Playwright Python.
WM_PHASE=deployed verifies the public GitHub Pages trial. Trial writes are local.
"""
from datetime import datetime,timedelta
import os,mimetypes
from urllib.parse import urlparse
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
phase=os.getenv('WM_PHASE','after')
assert phase in ('after','deployed')
source=Path(__file__).resolve().parents[1]/'dist'
output=Path(os.getenv('WM_EVIDENCE_DIR','schedule-spacing-proof'));output.mkdir(parents=True,exist_ok=True)
stamp='示範驗測：班表公開入口'
def open_page(c,url):
 p=c.new_page();p.set_default_timeout(12000)
 r=p.goto(url,wait_until='domcontentloaded',timeout=45000);assert r.status==200
 return p
def sync(p):p.wait_for_function("()=>document.querySelector('#connectionLabel')?.textContent==='資料已同步'")
def navigate(p,key,w):
 if w<=760:p.locator('#menuToggle').click()
 item=p.locator(f'#nav button[data-tab="{key}"]')
 group=item.locator('xpath=ancestor::details[1]')
 if group.count() and group.get_attribute('open') is None:group.locator('summary').click()
 item.click()
 p.wait_for_function("k=>document.querySelector('#nav button.active')?.dataset.tab===k&&!!document.querySelector('#appContent')?.children.length",arg=key)
 if w<=760:p.wait_for_function("()=>!document.querySelector('.sidebar').classList.contains('open')&&document.querySelector('.sidebar').getBoundingClientRect().right<=1")
 p.evaluate('window.scrollTo(0,0)')
def info(p):
 return p.evaluate("""()=>{
 const main=document.querySelector('.workspace main'),heading=document.querySelector('#pageTitle'),actions=document.querySelector('#pageActions'),body=document.querySelector('#appContent'),first=body.firstElementChild,s=first.querySelector(':scope > summary');
 const rect=n=>n.getBoundingClientRect(),style=n=>getComputedStyle(n);
 return {headingHeight:rect(heading).height,description:style(document.querySelector('#pageDescription')).display,crumb:style(document.querySelector('.crumb')).display,actionsEmpty:actions.children.length===0&&actions.textContent.trim()==='',actionsHeight:rect(actions).height,contentOffset:rect(body).top-rect(main).top,firstOffset:rect(first).top-rect(main).top,visualGap:s?rect(s).top-rect(main).top:null,paddingTop:style(main).paddingTop,firstMargin:style(first).marginTop,roster:!first.hasAttribute('data-wf-trial-roster')?null:{class:first.className,open:first.open}};
 }""")
def snap(p,label,w):
 p.screenshot(path=str(output/f'schedule-spacing-{phase}-{label}-{w}.png'),animations='disabled')
def db(p):return p.evaluate("()=>JSON.parse(localStorage.getItem('wm_work_trial_v4'))")
def tour(c,w,url):
 p=open_page(c,url+'/');p.locator('#wmPublic a[href="./admin/?view=trial"]').first.click();sync(p)
 assert p.url==url+'/admin/?view=trial'
 navigate(p,'schedule',w);p.mouse.move(w-4,p.viewport_size['height']-4)
 meta=info(p);assert meta['headingHeight']<=1 and meta['description']=='none' and meta['actionsEmpty'] and meta['actionsHeight']==0
 assert meta['crumb']==('flex' if w<=760 else 'none');assert meta['roster']['open'] is False
 assert meta['firstMargin']=='0px' and meta['contentOffset']==meta['firstOffset']==(12 if w<=760 else 20)
 assert meta['visualGap']==meta['contentOffset']<=26
 snap(p,'collapsed',w)
 admin=p.locator('[data-wf-trial-roster]');admin.locator(':scope > summary').click()
 assert admin.evaluate('node=>node.open')
 date=datetime.now(ZoneInfo('Asia/Taipei')).date()+timedelta(days=8)
 date+=timedelta(days=(5-date.weekday())%7);day=date.isoformat()
 worker=next(x for x in db(p)['members'] if x['employee_code']=='W003')
 admin.locator('#weekPicker').fill(day);assert admin.evaluate('node=>node.open')
 admin.locator('[data-action="newShift"]').click()
 form=p.locator('form[data-form="shift"]')
 form.locator('[name="member_id"]').select_option(worker['id']);form.locator('[name="branch_id"]').select_option(worker['branch_id'])
 form.locator('[name="starts_at"]').fill(f'{day}T11:10');form.locator('[name="ends_at"]').fill(f'{day}T13:20')
 form.locator('[name="notes"]').fill(stamp)
 form.get_by_role('button',name='儲存草稿',exact=True).click()
 form.wait_for(state='hidden');sync(p)
 shift=next(x for x in db(p)['shifts'] if x['notes']==stamp)
 row=admin.locator(f'#wfScheduleDetails tr:has([data-id="{shift["id"]}"])')
 row.get_by_text('草稿',exact=True).wait_for()
 assert admin.evaluate('x=>x.open')
 admin.locator(':scope > summary').click();p.evaluate('window.scrollTo(0,0)')
 assert admin.evaluate('x=>!x.open') and admin.locator('[data-action="newShift"]').is_hidden()
 assert p.get_by_text('班型範本',exact=True).is_visible()
 navigate(p,'org',w)
 secondary=p.locator('#appContent details.wf-org-settings').first
 assert secondary.count()==1 and secondary.evaluate("x=>!!x.previousElementSibling&&getComputedStyle(x).marginTop==='14px'")
 print(phase,w,meta['contentOffset'],'px; draft available; secondary disclosure retains 14px',flush=True)
with sync_playwright() as pw:
 online=phase in ('live','deployed')
 proxy=urlparse(os.getenv('https_proxy',''))
 args={}
 if os.getenv('WM_CHROME'):args['executable_path']=os.environ['WM_CHROME']
 if online and proxy.hostname and proxy.port:args['proxy']={'server':f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
 b=pw.chromium.launch(**args)
 for w,h in [(1440,900),(390,844)]:
  c=b.new_context(viewport={'width':w,'height':h},service_workers='block',timezone_id='Asia/Taipei',is_mobile=w==390,ignore_https_errors=True)
  def route(r):
   u=urlparse(r.request.url)
   if online:
    if r.request.method=='GET' and u.hostname=='lab-google.github.io' and u.path.startswith('/Work/'):return r.continue_()
   elif r.request.method=='GET' and u.hostname=='workmonster-fixture.invalid':
    target=source/(u.path.lstrip('/')+('index.html' if u.path.endswith('/') else ''))
    if target.is_file():return r.fulfill(body=target.read_bytes(),content_type=mimetypes.guess_type(str(target))[0] or 'application/octet-stream')
   return r.abort()
  c.route('**/*',route)
  tour(c,w,'https://lab-google.github.io/Work' if online else 'https://workmonster-fixture.invalid')
  c.close()
 b.close()
