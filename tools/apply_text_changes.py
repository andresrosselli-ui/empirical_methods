"""Apply a text-changes file saved with the site's "Edit text" button (js/editor.js) to index.html.

Usage, from the repository folder:
    python3 tools/apply_text_changes.py website-text-changes-2026-12-09.json
    python3 tools/build_standalone.py          # then rebuild the single-file version

Each change replaces the old text (as HTML) with the new one. Spaces and line breaks in index.html
do not have to match exactly. Changes whose old text cannot be found (e.g. because the text was
already changed) are listed and skipped.
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
if len(sys.argv) != 2:
    sys.exit(__doc__)
changes = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))["changes"]
page_file = ROOT / "index.html"
page = page_file.read_text(encoding="utf-8")

done, missing = 0, []
for c in changes:
    # match the old HTML with any amount of whitespace between words and tags
    parts = [re.escape(p) for p in c["oldHtml"].split()]
    pattern = re.compile(r"\s+".join(parts))
    m = pattern.search(page)
    if not m:
        missing.append(c)
        continue
    page = page[:m.start()] + c["newHtml"] + page[m.end():]
    done += 1

page_file.write_text(page, encoding="utf-8")
print(f"Applied {done} of {len(changes)} changes to index.html.")
for c in missing:
    print(f"NOT FOUND ({c['where']}): {c['old'][:90]}")
if done:
    print("Now rebuild the single-file version: python3 tools/build_standalone.py")
