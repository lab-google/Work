"""Isolated Chromium regression for paging already authorized support entries."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
old=os.getenv("WM_OLD")
source=Path(old or root/"app.js").read_text()
component=source[source.index("const beforeCrossShopEmployees=employees;"):source.index("const wfBranchSupportDateError=")]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["WM_CHROME"],args=["--no-sandbox"])
    for width in (390,1366):
        page=browser.new_page(viewport={"width":width,"height":830})
        page.route("**/*",lambda r:r.abort())
        page.set_content('<main id="appContent"></main>')
        page.add_style_tag(path=root/"style.css")
        page.evaluate("""() => {
            const $=id=>document.getElementById(id),esc=String;
            const app={tab:'employees',tenantId:'A',data:{memberBranches:Array.from(
                {length:102},(_,i)=>({member_id:i+1,branch_id:1,active_from:'2026-12-16'}))}};
            const wfWorkspaceScope=()=>app.tenantId,manager=()=>true;
            const personLabel=i=>'隔離員工 '+i,branch=()=>({name:'測試門市'});
            const tr=cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
            const table=(head,rows)=>'<div class=table-wrap><table class=data-table><thead>'+tr(head)+'</thead><tbody>'+rows.join('')+'</tbody></table></div>';
            const panel=(title,body)=>'<section class=panel><h2>'+title+'</h2>'+body+'</section>';
            let employees=()=>$('appContent').replaceChildren();
            const render=()=>employees();
        """+component+"""
            window.changeScope=()=>{app.tenantId='B';render();};
            render();
        }""")
        assert page.locator("tbody tr").count()==100
        next_button=page.get_by_role("button",name="下一頁授權")
        if old:
            assert not next_button.count()
        else:
            next_button.press("Enter")
            assert page.locator("tbody tr").count()==2
            assert page.get_by_text("隔離員工 101",exact=True).count()==1
            assert next_button.is_disabled()
            if os.getenv("WM_SHOT"):page.screenshot(path=os.environ["WM_SHOT"]+str(width)+".png")
            page.get_by_role("button",name="上一頁授權").press("Enter")
            assert page.locator("tbody tr").count()==100
            next_button.press("Enter")
            page.evaluate("changeScope()")
            assert page.locator("tbody tr").count()==100
        print(width,"baseline" if old else "candidate","PASS")
        page.close()
