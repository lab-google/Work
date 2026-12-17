import importlib.util,json,os,sys,mimetypes
from urllib.parse import urlparse
from datetime import datetime
from pathlib import Path
root=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('workfixture',root/'workforce-management/tests/workforce-isolated-browser.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
old=os.getenv('REPRO')=='old'
class Fixture(m.Fixture):
 def __init__(self):
    super().__init__()
 def _route(self,r):
    path=urlparse(r.request.url)
    if path.hostname=='workmonster-fixture.invalid' and path.path.startswith('/mini/'):
     name=path.path[len('/mini/'):] or 'index.html'
     src=root/'workforce-management/dist/mini'/name
     if old and name in ['app.js','mini.css']:
      return r.fulfill(body=(Path(os.environ['WM_BASELINE'])/('base.js' if name=='app.js' else 'base.css')).read_bytes(),content_type=mimetypes.guess_type(name)[0])
     if src.is_file() and root in src.resolve().parents:
      return r.fulfill(body=src.read_bytes(),content_type=mimetypes.guess_type(str(src))[0] or 'application/octet-stream')
     return r.fulfill(status=404,body='not found')
    if r.request.method=='POST':
     if path.path.endswith('/rpc/wm_line_config'):
      return r.fulfill(headers=self.headers,json={'miniEnvironments':{'developing':{'configured':True,'liffId':'100-fixture'}}})
     if path.path.endswith('/rpc/wm_employee_schedule'):
      return r.fulfill(headers=self.headers,json={'label':'隔離測試組織','scope':0,'rows':[
       dict(member_id=m.uid(701),name='林店員',department='營運部',branch='週末門市測試（隔離資料）',starts_at='2033-01-02T22:00:00+08:00',ends_at='2033-01-03T06:00:00+08:00'),
       dict(member_id=m.uid(702),name='王店員',department='值班部',branch='平日門市測試（隔離資料）',starts_at='2032-12-29T09:00:00+08:00',ends_at='2032-12-29T17:00:00+08:00')]})
     if path.path.endswith('/rpc/wm_org_review_access'):
      return r.fulfill(headers=self.headers,json=[])
    return super()._route(r)
with m.sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['WM_CHROME'],args=['--no-sandbox'])
 for width in [390,1366]:
  f=Fixture()
  ctx=browser.new_context(viewport={'width':width,'height':900},timezone_id='America/Los_Angeles',service_workers='block')
  ctx.route('**/*',f.route)
  ctx.add_init_script("sessionStorage.setItem('wm_auth',"+json.dumps(json.dumps({'token':'wm-fixture-employee','user':{'id':m.MEMBERS['employee']['user_id'],'email':'employee@fixture.invalid'}}))+");")
  ctx.add_init_script('window.liff={init:async()=>{},isInClient:()=>true,isLoggedIn:()=>true};')
  page=ctx.new_page();page.set_default_timeout(6000)
  page.clock.set_fixed_time(datetime.fromisoformat('2032-12-31T00:15:00+00:00'))
  page.on('pageerror',lambda e:f.errors.append(('pageerror',str(e))))
  page.goto(m.ORIGIN+'/mini/?line_env=developing')
  page.wait_for_function("document.querySelector('#connectionLabel')?.textContent.includes('資料已同步')")
  m.go(page,'schedule')
  if not old:
   page.locator('[data-wf-employee-schedule="org"]').press('Space')
  else:
   page.locator('[data-wf-employee-schedule="org"]').click()
  row=page.get_by_text('林店員',exact=False).first
  row.wait_for()
  if not old:
   focus=lambda: page.evaluate("document.activeElement.dataset.wfEmployeeSchedule")
   assert focus()=='org', (width,'organization view after receipt',focus())
   page.keyboard.press('Shift+Tab')
   assert focus()=='mine', (width,'previous tab',focus())
   page.keyboard.press('Enter')
   assert focus()=='mine', (width,'own schedule view',focus())
   page.keyboard.press('Tab')
   assert focus()=='org', (width,'next tab',focus())
   page.keyboard.press('Space')
   row.wait_for()
   assert focus()=='org', (width,'organization view after repeat receipt',focus())
  wrap=page.locator('#appContent .table-wrap').first
  sunday=page.get_by_text('週末門市測試（隔離資料）')
  assert '01-03 06:00' in sunday.locator('..').inner_text()
  if not old:
   assert wrap.get_attribute('role')=='region'
   assert row.get_attribute('scope')=='row'
   wrap.focus()
   assert wrap.evaluate('(el) => document.activeElement===el')
   if width==390:
    page.keyboard.press('ArrowRight')
    page.wait_for_function("document.querySelector('.wf-shared-week-table').scrollLeft>0")
  if width==390:
   assert wrap.evaluate('(el)=>el.scrollWidth>el.clientWidth')
   x0=wrap.evaluate('(el)=>el.getBoundingClientRect().left')
   wrap.evaluate('(el)=>el.scrollLeft=el.scrollWidth')
   x1=row.evaluate('(el)=>el.getBoundingClientRect().left')
   assert (abs(x0-x1)<3)==(not old),(width,x0,x1)
   if not old: assert row.evaluate('(el)=>el.getBoundingClientRect().width')>=100
   assert sunday.evaluate('(el)=>{const a=el.getBoundingClientRect();return a.right<=window.innerWidth&&a.left>0;}')
  page.screenshot(path=str(Path(sys.argv[1]+'-'+str(width)+'.png').resolve()))
  assert not f.errors and not f.writes,(f.errors,f.writes)
  print(width,'baseline' if old else 'candidate',flush=True)
  ctx.close()
 browser.close()
