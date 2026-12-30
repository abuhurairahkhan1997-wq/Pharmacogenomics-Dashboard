#!/usr/bin/env python3
"""Open the dashboard in a real browser and use it like a visitor.

    pip install playwright
    playwright install chromium
    python tests/browser_test.py              (tests index.html on this computer)
    python tests/browser_test.py <web address> (tests the published site)
"""
import csv
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else (Path(__file__).resolve().parent.parent / "index.html").as_uri()
results = []


def check(name, passed, detail=""):
    results.append(bool(passed))
    print("PASS" if passed else "FAIL", name, "" if passed else f"-> {detail}")


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    problems, requests = [], []
    page.on("console", lambda m: problems.append(m.text) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: problems.append(str(e)))
    page.on("requestfailed", lambda r: problems.append("failed: " + r.url))
    page.on("response", lambda r: problems.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page.on("request", lambda r: requests.append(r.url))
    page.goto(URL)

    def kpis():
        return [page.inner_text(f"#k-{k}") for k in ("pairs", "drugs", "genes", "change", "three")]

    def bars(chart):
        return [r.inner_text().replace("\n", " ") for r in page.locator(f"#{chart} .bar").all()]

    def go(name):
        page.click(f"nav a[href='#{name}']")
        page.wait_for_selector(f"#v-{name}", state="visible", timeout=2000)

    start = ["255", "203", "32", "213", "41"]
    check("Opening figures", kpis() == start, kpis())
    check("Coverage chart adds up to every pair", sum(int(b.split()[-1]) for b in bars("c-coverage")) == 255, bars("c-coverage"))
    check("Gene chart shows ten genes, CYP2D6 first", len(bars("c-genes")) == 10 and bars("c-genes")[0] == "CYP2D6 65", bars("c-genes"))
    opening = {c: bars(c) for c in ("c-coverage", "c-genes", "c-changes", "c-strength", "c-agree")}

    page.select_option("#f-gene", "CYP2C19")
    check("Gene filter changes the figures", kpis()[0] == "24" and kpis()[2] == "1", kpis())
    check("Gene filter changes the charts", len(bars("c-genes")) == 1, bars("c-genes"))
    page.select_option("#f-org", "DPWG")
    check("Two filters work together", int(kpis()[0]) < 24, kpis())
    shared = page.url
    page.click("#reset")
    check("Reset brings back every figure and chart", kpis() == start and {c: bars(c) for c in opening} == opening, kpis())
    other = browser.new_page()
    other.goto(shared)
    check("A shared address opens with the same filters", other.input_value("#f-gene") == "CYP2C19" and other.input_value("#f-org") == "DPWG", shared)
    other.goto(URL + "#pairs?gene=NOTAGENE&org=%3Cb%3E")
    other.wait_for_timeout(200)
    check("A wrong address falls back to no filter", other.inner_text("#status") == "Showing 255 of 255 pairs.", other.inner_text("#status"))
    other.close()

    page.fill("#f-search", "zzzz")
    check("No matches: a clear message, and charts hidden", "No pairs match" in page.inner_text("#status") and not page.locator("#c-genes").is_visible())
    page.click("#reset")
    check("Charts come back after an empty result", page.locator("#c-genes").is_visible())
    page.select_option("#f-change", "none")
    go("pairs")
    shown = page.locator("#t-pairs tbody tr").all_inner_texts()
    check("'No change flagged' filter lists only those rows", shown and all("No change flagged" in s for s in shown), shown[:2])
    go("overview")
    page.click("#reset")
    page.select_option("#f-strength", "Strong")
    check("Strength filter: 64 pairs", kpis()[0] == "64", kpis())
    page.click("#reset")

    page.locator("#c-genes button").first.click()
    check("Selecting a gene bar opens its medicines", page.locator("#v-pairs").is_visible() and page.inner_text("#status") == "Showing 65 of 255 pairs.", page.inner_text("#status"))
    check("The table starts with 25 rows", page.locator("#t-pairs tbody tr").count() == 25)
    page.click("#more")
    check("'Show all' shows every row", page.locator("#t-pairs tbody tr").count() == 65)
    page.select_option("#sort", "drug")
    names = page.locator("#t-pairs .open").all_inner_texts()
    check("Sort by medicine", names == sorted(names, key=str.lower), names[:5])

    with page.expect_download() as wait:
        page.click("#export")
    rows = list(csv.reader(open(wait.value.path(), encoding="utf-8-sig")))
    check("CSV download has the same rows as the table", len(rows) == 66 and [r[1] for r in rows[1:]] == names, len(rows))

    page.click("#reset")
    page.fill("#f-search", "codeine")
    page.get_by_role("button", name="codeine and CYP2D6: read the guidance", exact=True).click()
    check("Guidance window opens", page.locator("#detail").evaluate("d => d.open"))
    everything = page.locator("#d-body .rule").count()
    page.select_option("#d-label", "Ultrarapid Metabolizer")
    text = page.inner_text("#d-body")
    check("Genetic result filter in the window", 0 < page.locator("#d-body .rule").count() < everything and "Avoid codeine" in text, everything)
    check("Window links to the source", page.locator("#d-body a").first.get_attribute("href").startswith("https://www.clinpgx.org/"))
    page.keyboard.press("Escape")
    check("Escape closes the window", not page.locator("#detail").evaluate("d => d.open"))
    page.locator("#t-pairs .open").first.focus()
    page.keyboard.press("Enter")
    check("Keyboard opens the window", page.locator("#detail").evaluate("d => d.open"))
    page.click("#d-close")

    go("results")
    check("Genetic result page opens, without the filters", page.locator("#v-results").is_visible() and not page.locator("#filters").is_visible())
    page.select_option("#r-gene", "CYP2D6")
    page.select_option("#r-label", "Poor Metabolizer")
    check("Genetic result page: 64 medicines for CYP2D6 Poor Metabolizer", "64 medicines" in page.inner_text("#r-answer") and page.locator("#t-results tbody tr").count() == 64, page.inner_text("#r-answer"))
    page.locator("#t-results .open").first.click()
    check("It opens guidance for that result", page.input_value("#d-label") == "Poor Metabolizer")
    page.click("#d-close")
    broken = page.evaluate("""() => { const g = document.getElementById('r-gene'), l = document.getElementById('r-label'), bad = [];
        for (const a of g.options) { g.value = a.value; g.dispatchEvent(new Event('change'));
          for (const b of l.options) { l.value = b.value; l.dispatchEvent(new Event('change'));
            if (!document.querySelectorAll('#t-results tbody tr').length) bad.push(a.value + ' ' + b.value); } } return bad; }""")
    check("Every gene and result on that page has at least one medicine", not broken, broken)

    go("about")
    check("About page opens", page.locator("#v-about").is_visible() and "3,861" in page.inner_text("#v-about"))
    page.go_back()
    page.wait_for_timeout(100)
    check("The browser's Back button works", page.locator("#v-results").is_visible())

    go("pairs")
    page.click("#reset")
    page.click("#more")
    errors_before = len(problems)
    opened = page.evaluate("""() => { let n = 0; for (const b of document.querySelectorAll('#t-pairs .open')) { b.click();
        if (document.querySelectorAll('#d-body section').length) n += 1; document.getElementById('detail').close(); } return n; }""")
    check("The guidance window opens for all 255 pairs", opened == 255 and len(problems) == errors_before, opened)

    before = page.evaluate("getComputedStyle(document.body).backgroundColor")
    page.click("#theme")
    check("Dark mode changes the colours", page.evaluate("getComputedStyle(document.body).backgroundColor") != before)
    page.reload()
    check("Dark mode is remembered", page.inner_text("#theme") == "Light mode")
    page.click("#theme")

    for width in (1280, 768, 390, 320):
        page.set_viewport_size({"width": width, "height": 800})
        wide = []
        for name in ("overview", "pairs", "results", "about"):
            go(name)
            if page.evaluate("document.documentElement.scrollWidth > window.innerWidth"):
                wide.append(name)
            cut = page.evaluate("[...document.querySelectorAll('.bar .track, .bar .name')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)")
            wide += cut
        check(f"Nothing is cut off or needs sideways scrolling at {width} pixels", not wide, wide[:5])

    base = URL.rsplit("/", 1)[0]
    check("Nothing is loaded from other websites", all(r.startswith((base, "data:", "blob:")) for r in requests), requests)
    check("The education-only warning is always visible", page.locator(".warning").is_visible())
    check("No errors or warnings in the browser", not problems, problems[:3])
    browser.close()

print(f"\n{sum(results)} passed, {len(results) - sum(results)} failed")
sys.exit(0 if all(results) else 1)
