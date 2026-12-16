"""Actual availability form renderer on isolated desktop/mobile fixtures."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

code=Path(os.environ.get("WM_BASELINE", Path(__file__).resolve().parents[1]/"app.js")).read_text()
start=code.index("function wfAvailabilitySelf(") if "function wfAvailabilitySelf(" in code else code.index("function showAvailability(")
renderer=code[start:code.index("function wfShiftTemplateConfig(")]
harness="""const current={id:'active',tenant_id:'A',user_id:'me',status:'active',display_name:'本企業在職員工'};
const retired={...current,id:'retired',status:'inactive',display_name:'舊離職資料'};
const other={...current,id:'foreign',tenant_id:'B',display_name:'另一企業'};
const app={mode:'real',tab:'schedule',tenantId:'A',user:{id:'me'},data:{members:[retired,other,current]}};
const wfScheduleMonthFocus=()=>'',wfValidWeeklyDate=()=>false,today=()=>'2026-12-16',esc=String;
const input=(name,kind,value)=>'<input type="'+kind+'" name="'+name+'" value="'+value+'">';
const selectField=(name,opts)=>'<select name="'+name+'">'+opts+'</select>';
const showExtraForm=(title,_,fields,submit)=>{document.body.innerHTML='<section><h2>'+title+'</h2>'+fields.map(f=>'<label>'+f.label+f.html+'</label>').join('')+'<button>'+submit+'</button></section>'};
"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["WM_CHROME"],args=["--no-sandbox"])
    for width in (390,1366):
        page=browser.new_page(viewport={"width":width,"height":900})
        page.set_content("""<style>body{font:16px sans-serif;padding:16px;background:#edf2f7}section{background:white;padding:20px;border-radius:10px;max-width:430px}label{display:grid;margin:10px 0}input,select,button{font:inherit;padding:8px}</style>""")
        page.evaluate("()=>{"+harness+renderer+"; window.openAvailability=showAvailability; window.availabilityFixture=app; showAvailability();}")
        assert page.locator("[name='member_id']").input_value()==("retired" if "WM_BASELINE" in os.environ else "active")
        if "WM_SHOT" in os.environ: page.screenshot(path=os.environ["WM_SHOT"]+str(width)+".png")
        if "WM_BASELINE" not in os.environ:
            error=page.evaluate("""()=>{const a=window.availabilityFixture;
               a.data.members.push({...a.data.members.at(-1),id:'duplicate'});
               try{window.openAvailability();}catch(e){return e.message}return '';}""")
            assert "沒有可確認" in error
        print(width,"PASS")
        page.close()
    browser.close()
