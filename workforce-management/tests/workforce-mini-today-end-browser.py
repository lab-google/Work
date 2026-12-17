"""Isolated desktop/mobile Chromium: use the real MINI employee overview renderer."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
code=Path(os.environ.get("WM_BASELINE",root/"app.js")).read_text()
overview=code[code.index("  if(app.tab==='overview'&&!manager()){"):].split("  for(const p of main.querySelectorAll",1)[0]
helper=code[code.index("function wfScheduleCardTime("):code.index("function dateCard(")]
fixture="""const app={tab:'overview',tenantId:'fixture',data:{shifts:[
 {tenant_id:'fixture',member_id:'1',branch_id:'門市 A',status:'published',starts_at:'2026-12-16T22:00+08:00',ends_at:'2026-12-17T06:00+08:00'},
 {tenant_id:'fixture',member_id:'1',branch_id:'門市 B',status:'published',starts_at:'2026-12-16T09:00+08:00',ends_at:'2026-12-16T17:00+08:00'},
 {tenant_id:'fixture',member_id:'2',branch_id:'不應顯示',status:'published',starts_at:'2026-12-16T22:00+08:00',ends_at:'2026-12-17T06:00+08:00'}]}};
 const own={id:'1',tenant_id:'fixture',status:'active'},manager=()=>false,today=()=> '2026-12-16',taiDay=t=>t.slice(0,10),taiTime=t=>t.slice(11,16);
 const wfValidWeeklyDate=d=>d==='2026-12-16',dayAdd=()=> '2026-12-17';
 const esc=String,branch=name=>({name}),requestShortcutButtons=()=>'',stat=(k,v)=>'<p>'+k+'：'+v+'</p>';
 const $=key=>document.getElementById(key),main=$('appContent');
 const panel=(h,b)=>'<section class="panel"><h2>'+h+'</h2>'+b+'</section>';
 const tr=cols=>'<tr>'+cols.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
 const table=(cols,rows)=>'<table class="data-table"><thead>'+tr(cols)+'</thead><tbody>'+rows.join('')+'</tbody></table>';"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ["WM_CHROME"],args=["--no-sandbox"])
    for width in (390,1366):
        page=b.new_page(viewport={"width":width,"height":900})
        page.set_content('<main class="app-main"><div id="pageActions"></div><div id="pageDescription"></div><div id="appContent"></div></main>')
        page.add_style_tag(path=root/"style.css")
        page.evaluate("()=>{"+fixture+helper+overview+"}")
        overnight=page.get_by_role("row").filter(has_text="門市 A")
        same=page.get_by_role("row").filter(has_text="門市 B")
        assert overnight.get_by_text("22:00–06:00",exact=True).count()==1
        assert same.get_by_text("09:00–17:00",exact=True).count()==1
        assert not same.get_by_text("結束日",exact=False).count()
        assert not page.get_by_text("不應顯示").count()
        assert bool(overnight.get_by_text("結束日：2026-12-17",exact=True).count())==("WM_BASELINE" not in os.environ)
        if "WM_SHOT" in os.environ:page.screenshot(path=os.environ["WM_SHOT"]+str(width)+".png")
        print(width,"PASS")
        page.close()
    b.close()
