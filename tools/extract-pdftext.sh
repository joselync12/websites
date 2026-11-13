#!/bin/bash
# ============================================
# Assignment 8 — extract per-page text from assignments/*.pdf
# Uses macOS built-in PDFKit via JXA (osascript). No installs needed.
#
# Output: pdf-text/assignments.json
#   { docs: [ { file, name, assignment, subpart, label,
#               pages: [ { page, text } ] } ] }
#
# Re-run whenever you add or replace PDFs in assignments/:
#   ./tools/extract-pdftext.sh
# ============================================
set -euo pipefail
cd "$(dirname "$0")/.."   # repo root

if ! compgen -G "assignments/*.pdf" > /dev/null; then
  echo "ERROR: no PDFs found in assignments/" >&2
  exit 1
fi

# JXA: open one PDF (path in $FILE) and emit one line of JSON.
JXA='
ObjC.import("PDFKit");
const path = $.NSProcessInfo.processInfo.environment.objectForKey("FILE").js;
const name = path.split("/").pop();
const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(path));
const m = name.match(/assignment\s*(\d+)(?:\.(\d+))?/i);
const assignment = m ? m[1] : "";
const subpart = (m && m[2]) ? m[2] : "";
const pages = [];
let chars = 0;
if (doc) {
  const n = doc.pageCount;
  for (let i = 0; i < n; i++) {
    const t = (doc.pageAtIndex(i).string.js || "").replace(/\s+$/, "");
    chars += t.length;
    pages.push({ page: i + 1, text: t });
  }
}
JSON.stringify({
  file: "assignments/" + name,
  name: name,
  assignment: assignment,
  subpart: subpart,
  label: assignment ? ("Assignment " + assignment + (subpart ? "." + subpart : "")) : name,
  chars: chars,
  pages: pages,
  ok: !!doc
});
'

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT

for f in assignments/*.pdf; do
  FILE="$f" osascript -l JavaScript -e "$JXA" >> "$tmp"
done

python3 - "$tmp" <<'PY'
import json, sys, pathlib, datetime

parts = []
with open(sys.argv[1], encoding="utf-8") as fh:
    for line in fh:
        line = line.strip()
        if line:
            parts.append(json.loads(line))

def key(d):
    try:
        num = int(d["assignment"]) if d["assignment"] else 0
    except ValueError:
        num = 0
    # subparts sort after their base: "3" < "3.1" < "3.2"
    return (num, d["subpart"] or "")

docs = sorted(parts, key=key)
bad = [d["name"] for d in docs if not d["ok"] or d["chars"] < 20]

out = {
    "generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "docs": docs,
}
pathlib.Path("pdf-text").mkdir(exist_ok=True)
pathlib.Path("pdf-text/assignments.json").write_text(
    json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8"
)

total_pages = sum(len(d["pages"]) for d in docs)
total_chars = sum(d["chars"] for d in docs)
print(f"OK: {len(docs)} PDFs, {total_pages} pages, {total_chars} chars -> pdf-text/assignments.json")
for d in docs:
    print(f"  {d['label']:<18} pages={len(d['pages']):<2} chars={d['chars']:<6} {d['name']}")
if bad:
    print(f"WARNING - little/no extractable text (scanned image?): {', '.join(bad)}")
    sys.exit(2)
PY
