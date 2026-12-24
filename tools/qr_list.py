"""A4 se dvěma QR kódy k vystřižení. python qr_list.py https://adresa  -> .tmp/qr-kody.pdf + .png (obsahuje přístupový klíč!)"""
import base64, io, re, sys
from pathlib import Path
import qrcode
from playwright.sync_api import sync_playwright
R = Path(__file__).resolve().parent.parent
url = sys.argv[1].rstrip("/") + "/#k=" + re.search(r"^PRISTUP=(.+)$", (R / ".env").read_text(encoding="utf-8"), re.M)[1].strip()
q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_Q, border=4, box_size=20); q.add_data(url); q.make()
b = io.BytesIO(); q.make_image().save(b, "PNG"); src = "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
karta = lambda kde: f"""<section><h1>Jídelní lístek</h1><img src="{src}"><ol><li>Namiř na kód foťák v mobilu.</li><li>Klepni na odkaz.</li><li>Vyfoť papírek, nebo jídla řekni nahlas.</li></ol><small>{kde}. Jen pro personál.</small></section>"""
html = f"""<!doctype html><meta charset=utf-8><style>@page{{size:A4;margin:0}}*{{margin:0;box-sizing:border-box}}body{{width:210mm;height:296mm;overflow:hidden;padding-top:1mm;font-family:Arial,sans-serif;color:#111;background:#fff}}
section{{width:170mm;height:130mm;margin:12mm auto 0;border:.4mm dashed #888;padding:7mm 8mm;display:grid;grid-template:auto 1fr auto/82mm 1fr;column-gap:7mm;align-items:center}}
h1{{grid-column:1/-1;font-size:30pt;color:#a80c0c;text-align:center}}img{{width:82mm;height:82mm}}ol{{padding-left:7mm;font-size:17pt;font-weight:bold;line-height:1.3}}li+li{{margin-top:5mm}}li::marker{{color:#a80c0c}}small{{grid-column:1/-1;text-align:center;font-size:11pt;color:#444}}</style>{karta("Kuchyně, lednice")}{karta("Sklad, u počítače")}"""
with sync_playwright() as p:
    br = p.chromium.launch(); g = br.new_page(viewport={"width": 794, "height": 1123}, device_scale_factor=3); g.set_content(html)
    g.pdf(path=str(R / ".tmp/qr-kody.pdf"), prefer_css_page_size=True, print_background=True); g.screenshot(path=str(R / ".tmp/qr-kody.png")); br.close()
