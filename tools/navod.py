"""Udělá návod A4: .tmp/navod.png a .tmp/navod.pdf. Spusť ve složce projektu."""
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={"width": 794, "height": 1123}, device_scale_factor=2.2)
    g.goto(Path("tools/navod.html").resolve().as_uri())
    print("vyska", g.evaluate("[document.documentElement.scrollHeight, document.documentElement.scrollWidth]"))
    g.screenshot(path=".tmp/navod.png"); g.pdf(path=".tmp/navod.pdf", format="A4", print_background=True); b.close()
