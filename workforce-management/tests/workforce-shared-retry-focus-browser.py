"""Chromium focus regression for shared-schedule retry with an isolated renderer."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
baseline = os.getenv("WM_OLD")
code = Path(baseline or root / "app.js").read_text()
render = code[code.index("function wfRenderSharedSchedule(){"):code.index("const wfBeforeEmployeeSchedule=")]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["WM_CHROME"], args=["--no-sandbox"])
    for width in (390, 1366):
        page = browser.new_page(viewport={"width": width, "height": 720})
        page.route("**/*", lambda r: r.abort())
        page.set_content("<main><h1>隔離測試：組織班表</h1><p id=pageDescription></p><div id=appContent></div></main>")
        page.add_style_tag(path=root/"style.css")
        page.evaluate("""() => {
            const app={data:{},token:'synthetic',tenantId:'fixture'};
            const wfSharedScheduleKey=()=> 'same';
            const wfSharedScheduleActive=()=>true;
            const wfEmployeeScheduleView=()=> 'org',wfEmployeeScheduleWeek=()=> '2026-12-14',
                wfIsEmployeeTrial=()=>false,wfEmployeeScheduleTabs=()=>'',heading=()=>{};
            const WF_SHARED_WEEK_MIN='2026-01-01',WF_SHARED_WEEK_MAX='2027-12-31';
            const $=id=>document.getElementById(id),esc=String,dayAdd=d=>d,wfSharedWeekFromDate=d=>d;
            const panel=(t,h)=>'<section class=panel><h2>'+t+'</h2>'+h+'</section>';
            let wfSharedScheduleResult={key:'same',snapshot:app.data,error:true}, finish;
            const call=()=>new Promise(resolve=>{finish=resolve;});
            const wfSharedScheduleReceipt=()=>true,wfSharedScheduleTable=()=>'',render=()=>wfRenderSharedSchedule();
        """+render+"""
            $('appContent').addEventListener('click',e=>{
              if(e.target.closest('[data-wf-shared-retry]')){wfSharedScheduleResult=null;render();}
            });
            window.finishFixture=()=>finish({label:'隔離資料',rows:[]});
            render();
        }""")
        page.get_by_role("button", name="重新查詢").press("Enter")
        assert page.get_by_role("status").inner_text()=="正在讀取班表…"
        assert page.evaluate("document.activeElement.id")==("" if baseline else "wfSharedWeek")
        page.evaluate("finishFixture()")
        page.get_by_text("這週沒有可查看的已發布班次。").wait_for()
        assert page.evaluate("document.activeElement.id")==("" if baseline else "wfSharedWeek")
        prefix=os.getenv("WM_SHOT")
        if prefix:
            page.screenshot(path=prefix+str(width)+".png")
        print(width,"baseline" if baseline else "candidate","PASS")
        page.close()
    browser.close()
