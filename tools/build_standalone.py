"""Build standalone.html: the whole site in ONE file (CSS, scripts, data and photo inlined).

Useful for sharing by email or opening from anywhere, e.g. straight out of a ZIP.
Run from the repo folder after R/export_for_website.R:
    python3 tools/build_standalone.py
"""
import base64
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


html = read("index.html")

# Inline the stylesheet, with the header photo embedded as a data URI.
css = read("css/style.css")
photo = base64.b64encode((ROOT / "assets/img/hero.jpg").read_bytes()).decode("ascii")
css = css.replace('url("../assets/img/hero.jpg")', f'url("data:image/jpeg;base64,{photo}")')
html = html.replace('<link rel="stylesheet" href="css/style.css">', f"<style>\n{css}\n</style>")


# Inline every local script. "</script" inside a script would end the tag early, so escape it.
def inline(match):
    code = read(match.group(1)).replace("</script", "<\\/script")
    return f"<script>\n{code}\n</script>"


html = re.sub(r'<script src="([^"]+)"></script>', inline, html)

# Image tags pointing at local files (e.g. figures added later) are embedded too.
def inline_img(match):
    path = ROOT / match.group(1)
    if not path.exists():
        return match.group(0)
    mime = "image/png" if path.suffix == ".png" else "image/svg+xml" if path.suffix == ".svg" else "image/jpeg"
    return f'src="data:{mime};base64,{base64.b64encode(path.read_bytes()).decode("ascii")}"'


html = re.sub(r'src="(assets/[^"]+)"', inline_img, html)

out = ROOT / "standalone.html"
out.write_text(html, encoding="utf-8")
print(f"Wrote {out.name} ({out.stat().st_size / 1e6:.1f} MB)")
