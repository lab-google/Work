"""Chromium test of the real daily calendar renderer with an isolated dataset."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
baseline = os.getenv("WM_OLD")
app = Path(baseline or root / "app.js").read_text()
schedule = app[app.index("function schedule(){"):app.index("// A selected month day")]
card = app[app.index("function dateCard("):app.index("$('appContent').addEventListener('change',e=>{",app.index("function dateCard("))]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["WM_CHROME"], args=["--no-sandbox"])
    for width in (390,1366):
        page = browser.new_page(viewport={"width":width,"height":900})
        errors=[]
        page.on("pageerror",lambda err: errors.append(str(err)))
        page.route("**/*", lambda r: r.fulfill(
            content_type="text/html", body="<html lang=zh-Hant><main id=appContent></main>")
            if r.request.url=="https://fixture.invalid/" else r.abort())
        page.goto("https://fixture.invalid/")
        page.add_style_tag(path=root/"style.css")
        page.evaluate("() => {" + """
            const app={date:'2026-12-16',scheduleView:'day'};
            const wfPeriodCalendarContext=()=>null,wfScheduleMonthFocus=()=>'',dayAdd=()=>app.date;
            const who=(_,i)=>'隔離測試員工 '+i;
            const calendarRows=()=>Array.from({length:52},(_,i)=>({
                id:i,member_id:i+1, branch_id:1,status:'published',starts_at:'2026-12-16T09:00',
                ends_at:'2026-12-16T18:00'}));
            const heading=()=>{}, wfCanEditSchedule=()=>true, today=()=>app.date;
            const esc=String, taiDay=x=>x.slice(0,10), taiStamp=x=>x.replace('T',' ');
            const branch=()=>({name:'測試門市'}), personLabel=i=>who(null,i);
            const status=()=> '已發布',rowButtons=()=>'',wfScheduleCardTime=()=> '09:00–18:00';
            const $=id=>document.getElementById(id), panel=(title,body)=>'<section class=panel><h2>'+title+'</h2>'+body+'</section>';
            const tr=cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
            const table=(head,rows)=>'<table class=data-table><thead>'+tr(head)+'</thead><tbody>'+rows.join('')+'</tbody></table>';
        """ + schedule + card + "\nschedule();}")
        assert page.locator(".shift-card").count()==50
        assert page.locator("#wfScheduleDetails tbody tr").count()==52
        link=page.get_by_role("link",name="查看其餘 2 筆班次")
        if baseline:
            assert not link.count() and page.get_by_text("另 2 筆",exact=True).count()==1
        else:
            link.press("Enter")
            assert page.evaluate("location.hash")== "#wfScheduleDetails"
            assert page.locator("#wfScheduleDetails").evaluate("(el)=>document.activeElement===el")
            assert page.get_by_role("cell",name="隔離測試員工 52",exact=True).count()==1
            prefix=os.getenv("WM_SHOT")
            if prefix:
                page.screenshot(path=prefix+str(width)+".png")
        assert not errors,errors
        print(width,"baseline" if baseline else "candidate","PASS")
        page.close()
    browser.close()
