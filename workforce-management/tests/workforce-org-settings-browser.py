"""Exercise organization settings in the built admin trial; block all external network traffic."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
ORIGIN = "https://workmonster-fixture.invalid"
EVIDENCE = os.getenv("WM_EVIDENCE_DIR")


def check(browser, width):
    ctx = browser.new_context(viewport={"width": width, "height": 900}, service_workers="block")

    def route(request_route):
        url = urlparse(request_route.request.url)
        if url.netloc != "workmonster-fixture.invalid":
            return request_route.abort()
        path = (DIST / (url.path.lstrip("/") + ("index.html" if url.path.endswith("/") else ""))).resolve()
        if DIST not in path.parents or not path.is_file():
            return request_route.fulfill(status=404)
        request_route.fulfill(body=path.read_bytes(), content_type=mimetypes.guess_type(path)[0] or "application/octet-stream")

    with ctx:
        ctx.route("**/*", route)
        page = ctx.new_page()
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def go(tab):
            if width < 761:
                page.locator("#menuToggle").click()
            page.locator(f'#nav [data-tab="{tab}"]').click()

        page.goto(ORIGIN + "/admin/?view=trial")
        expect(page.locator("#connectionLabel")).to_have_text("資料已同步")
        go("org")
        summary = page.get_by_text("組織權限及進階管理", exact=True)
        legacy_summary = page.get_by_text("舊版班表範圍（新規則啟用後不適用）", exact=True)
        level = page.locator("#wfOrgLevel0")
        legacy = page.locator("#wfOrgScheduleScope")
        expect(level).to_be_hidden()
        summary.click()
        expect(level).to_be_visible()
        expect(legacy).to_be_hidden()
        level.fill("測試新層級")
        legacy_summary.click()
        legacy.select_option("1")
        page.get_by_role("button", name="儲存組織層級").click()
        expect(page.locator("#toast")).to_contain_text("操作已完成")
        expect(level).to_be_visible(timeout=1200)
        expect(level).to_have_value("測試新層級")
        expect(legacy).to_be_visible()
        expect(legacy).to_have_value("1")
        if EVIDENCE:
            level.scroll_into_view_if_needed()
            page.screenshot(path=str(Path(EVIDENCE) / f"work-org-settings-{width}.png"), animations="disabled")
        page.locator('[data-org="manageMode"][data-id="tree"]').click()
        expect(level).to_be_visible()
        expect(legacy).to_be_visible()
        summary.click()
        page.locator('[data-org="manageMode"][data-id="table"]').click()
        expect(level).to_be_hidden()
        summary.click()
        expect(legacy).to_be_visible()
        go("locations")
        go("org")
        expect(level).to_be_hidden()
        page.reload()
        expect(page.locator("#connectionLabel")).to_have_text("資料已同步")
        go("org")
        expect(level).to_be_hidden()
        summary.click()
        expect(level).to_have_value("測試新層級")
        expect(legacy).to_be_hidden()
        assert not errors, errors
        print(f"PASS {width}px: save/redraw keeps editor open; explicit close and navigation/reload reset respected")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("WM_CHROME") or None, args=["--no-sandbox"])
        for width in (1366, 390):
            check(browser, width)
        browser.close()
