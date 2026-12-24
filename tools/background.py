"""Draws the printed page background, section headings and app icons into site/. Run from the project folder.
Change the texts in tools/background.html and the review link below, then run it again."""
import io
from pathlib import Path
import qrcode, qrcode.image.svg
from PIL import Image
from playwright.sync_api import sync_playwright

REVIEW_URL = "https://example.com/review"  # placeholder: put your own review page here
OUT = Path("site")
q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0)
q.add_data(REVIEW_URL)
svg = q.make_image(image_factory=qrcode.image.svg.SvgPathImage).to_string(encoding="unicode")

def save(png, path):
    Image.open(io.BytesIO(png)).convert("RGB").quantize(256, dither=Image.Dither.NONE).save(path, optimize=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    g = b.new_page(viewport={"width": 1000, "height": 1300}, device_scale_factor=2.287)
    g.goto(Path("tools/background.html").resolve().as_uri(), wait_until="networkidle")
    g.evaluate("(s) => { document.getElementById('kod').innerHTML = s; return document.fonts.ready.then(() => {}); }", svg)
    assert g.evaluate("document.fonts.check('60px Playball', 'ěí') && document.fonts.check('12px \"Source Sans 3\"', 'ě')")
    save(g.locator("#a4").screenshot(), OUT / "pozadi_ciste.png")
    for n in ("polevky", "hlavni", "minutky", "prilohy"):
        save(g.locator(f"#n_{n}").screenshot(), OUT / f"n_{n}.png")
    ikona = Image.open(io.BytesIO(g.locator("#ikona").screenshot())).convert("RGB")
    for v in (192, 512):
        ikona.resize((v, v), Image.LANCZOS).save(OUT / f"ikona-{v}.png", optimize=True)
    ikona.save(OUT / "ikona.ico", sizes=[(s, s) for s in (16, 32, 48, 256)])
    b.close()
