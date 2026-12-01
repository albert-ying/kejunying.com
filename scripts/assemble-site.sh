#!/usr/bin/env bash
# Assemble the kejunying.com GitHub Pages artifact from a Hugo build and room-site/.
#
#   bash scripts/assemble-site.sh <hugo build dir> <room-site dir> <output dir>
#
# The Hugo site is the text site at / ; room-site/ holds the prebuilt 3D room
# (served at /room/) and the room's text pages that Hugo does not build
# (papers/, recent/, news/, talks/talk-*/ and others). Order:
#   1. fail if Hugo writes into a path the room owns;
#   2. copy room-site/ without its build scripts;
#   3. copy the Hugo build over it, so Hugo wins every collision
#      (the room's site.webmanifest is kept: its icons are correctly sized);
#   4. write one sitemap.xml for the merged tree (scripts/merge_sitemap.py);
#   5. smoke checks.
# Used by .github/workflows/hugo.yml; runs the same on macOS and Linux
# (bash, POSIX tools and python3 only).
set -euo pipefail

if [ "$#" -ne 3 ]; then
  echo "usage: $0 <hugo build dir> <room-site dir> <output dir>" >&2
  exit 2
fi
HUGO=$1
ROOM=$2
OUT=$3
HERE=$(cd "$(dirname "$0")" && pwd -P)
SITEMAP_PY=$HERE/merge_sitemap.py

fail() { echo "assemble-site: $*" >&2; exit 1; }

[ -f "$HUGO/index.html" ] || fail "no Hugo build at $HUGO (index.html missing)"
[ -f "$ROOM/room/index.html" ] || fail "no room site at $ROOM (room/index.html missing)"
[ -f "$SITEMAP_PY" ] || fail "missing $SITEMAP_PY"

HUGO_ABS=$(cd "$HUGO" && pwd -P)
ROOM_ABS=$(cd "$ROOM" && pwd -P)

# 1. Hugo must not write into paths the room owns. Hugo's alias page
#    phone/index.html (content/_index.md) is the exception; text/ stays the room's.
reserved='^(bench-360|content|vendor|assets|room|room-icons|browser-assets|papers|news|recent|software|media|lab|credits|rawsci-bench|phone|text)(/|$)|^(text34\.css|grain\.svg)$'
collisions=$(cd "$HUGO_ABS" && find . -type f | sed 's|^\./||' | grep -E "$reserved" | grep -v -x -E 'phone/index\.html' || true)
if [ -n "$collisions" ]; then
  echo "$collisions" >&2
  fail "Hugo output collides with room-owned paths (listed above)"
fi

# The output dir is replaced, so it must be a fresh path or an earlier assembly,
# and it must not overlap either input.
case "$OUT" in ""|"/"|"."|"..") fail "refusing output dir '$OUT'";; esac
if [ -e "$OUT" ] && [ -n "$(ls -A "$OUT")" ] && { [ ! -f "$OUT/index.html" ] || [ ! -f "$OUT/room/index.html" ]; }; then
  fail "$OUT is not empty and does not look like an earlier assembly; remove it yourself"
fi
OUT_ABS=$(python3 -c 'import os, sys; print(os.path.realpath(sys.argv[1]))' "$OUT")
for src in "$HUGO_ABS" "$ROOM_ABS"; do
  case "$src/" in "$OUT_ABS"/*) fail "output dir $OUT contains or equals an input ($src)";; esac
  case "$OUT_ABS/" in "$src"/*) fail "output dir $OUT is inside an input ($src)";; esac
done
rm -rf "$OUT_ABS"
mkdir -p "$OUT_ABS"

# 2. The room first, without the room build's scripts and notes.
cp -R "$ROOM_ABS"/. "$OUT_ABS"/
find "$OUT_ABS" -type f \( -name 'build-dist.py*' -o -name '.DS_Store' \) -exec rm -f {} +
for f in ghpages-redirects.py sitemap.py release.sh preserve.txt netlify.toml _redirects; do
  rm -f "$OUT_ABS/$f"
done
rm -rf "$OUT_ABS/backups"

# 3. Hugo over it. Keep the room's web manifest when the room has one.
room_manifest=""
if [ -f "$OUT_ABS/site.webmanifest" ]; then
  room_manifest=$(mktemp)
  cp "$OUT_ABS/site.webmanifest" "$room_manifest"
fi
cp -R "$HUGO_ABS"/. "$OUT_ABS"/
if [ -n "$room_manifest" ]; then
  cp "$room_manifest" "$OUT_ABS/site.webmanifest"
  rm -f "$room_manifest"
fi
rm -f "$OUT_ABS/.hugo_build.lock"

# 4. One sitemap for the deployed tree.
python3 "$SITEMAP_PY" "$HUGO_ABS" "$OUT_ABS" "$OUT_ABS/sitemap.xml"

# 5. Smoke checks.
room_shell='bench-360/(runtime\.bundle\.js\.gz|interact\.js)'
for f in index.html room/index.html bench-360/runtime.bundle.js.gz blog/index.xml index.xml sitemap.xml robots.txt; do
  [ -s "$OUT_ABS/$f" ] || fail "missing or empty: $f"
done
if grep -q -E "id=\"room-route\"|$room_shell" "$OUT_ABS/index.html"; then
  fail "index.html is a room shell; / must be the Hugo text home"
fi
grep -q -i 'Enter the room' "$OUT_ABS/index.html" || fail "index.html has no \"Enter the room\" link"
grep -q -E "$room_shell" "$OUT_ABS/room/index.html" || fail "room/index.html is not a room shell"
grep -q -i 'http-equiv="\{0,1\}refresh' "$OUT_ABS/phone/index.html" || fail "phone/index.html is not a redirect page (expected Hugo alias from content/_index.md)"
grep -q '<main' "$OUT_ABS/text/index.html" || fail "text/index.html must stay the room's Contents page (the in-room browser loads it)"
# Warnings only: a stale warm list wastes visitors' bytes but does not break the room.
# room/warm.json (written by the room build, build_warm_manifest.mjs) lists the files
# the home page fetches ahead of a visit to /room/. Warn when it is missing, when it
# is not valid JSON, when a listed URL has no file in the artifact, or when a file's
# size differs from the listed size (the list is from an older room release).
if [ -f "$OUT_ABS/room/warm.json" ]; then
  python3 - "$OUT_ABS" <<'PY'
import json, os, sys
from urllib.parse import unquote, urlsplit
site = sys.argv[1]
warn = lambda msg: print(f"::warning title=room/warm.json::{msg}")
try:
    plan = json.load(open(os.path.join(site, "room/warm.json"), encoding="utf-8"))
    tiers = plan["tiers"]
except (ValueError, KeyError, TypeError) as exc:
    warn(f"cannot read the warm list ({exc}); the home page will not warm the room")
    sys.exit(0)
missing, resized, count = [], [], 0
for tier in tiers:
    for entry in tier.get("files", []):
        url, size = entry[0], entry[1]
        count += 1
        path = unquote(urlsplit(url).path).lstrip("/")
        if path == "" or path.endswith("/"):
            path += "index.html"
        full = os.path.join(site, path)
        if not os.path.isfile(full):
            missing.append(f"{tier.get('name')}: {url}")
        elif os.path.getsize(full) != size:
            resized.append(f"{url} ({size} listed, {os.path.getsize(full)} in the artifact)")
for line in missing[:20]:
    warn(f"listed URL missing from the artifact: {line}")
for line in resized[:20]:
    warn(f"listed size differs: {line}")
if missing or resized:
    warn(f"{len(missing)} of {count} warm URLs missing and {len(resized)} with another size; "
         "rebuild the list with build_warm_manifest.mjs in the room stage")
else:
    print(f"assemble-site: room/warm.json lists {count} files, all present with their listed sizes")
PY
else
  echo "::warning title=room/warm.json::missing; the home page will not warm the room"
fi
python3 - "$OUT_ABS" <<'PY'
import sys, xml.etree.ElementTree as ET
site = sys.argv[1]
for rel in ("sitemap.xml", "index.xml", "blog/index.xml"):
    try:
        ET.parse(f"{site}/{rel}")
    except ET.ParseError as exc:
        sys.exit(f"assemble-site: {rel} is not well-formed XML: {exc}")
PY
leaked=$(find "$OUT_ABS" -name 'build-dist.py*' | sed -n '1,5p')
[ -z "$leaked" ] || fail "build scripts in the artifact: $leaked"
# Private CV files are gitignored (content/cv); a working-tree build can still pick them up.
private=""
if [ -d "$OUT_ABS/cv" ]; then
  private=$(find "$OUT_ABS/cv" \( -name '*incoming-ap*' -o -name 'Study_Plan*' -o -name '*security*' \
    -o -name '*no_contact*' -o -name '*research_accomplishments*' -o -name 'Ying_cv_2026-*' \
    -o -name '*cv_cn*' -o -name 'peer-reviewed.bib' -o -name 'latex-nihbiosketch' \) | sed -n '1,5p')
fi
[ -z "$private" ] || fail "private CV files in the artifact (build from a clean checkout): $private"

files=$(find "$OUT_ABS" -type f | wc -l | tr -d ' ')
kb=$(du -sk "$OUT_ABS" | cut -f1)
# GitHub Pages refuses sites over 1 GB.
[ "$kb" -lt 1000000 ] || fail "artifact is ${kb} KB, over the 1 GB Pages limit"
echo "assemble-site: $files files, $((kb / 1024)) MB in $OUT"
