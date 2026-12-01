#!/usr/bin/env python3
"""Write one sitemap.xml for the assembled kejunying.com site.

The site is a Hugo build copied over room-site/ (see scripts/assemble-site.sh).
Hugo's own sitemap lists the Hugo pages. This script keeps those entries and adds
every room-site text page that Hugo did not build, skipping:
  - redirect pages (meta refresh) and pages marked noindex;
  - phone/, room/ and text/ (aliases, room shells and the old text edition);
  - media/ and the room runtime and asset folders, as the room's own sitemap does;
  - 404.html.

Usage:
  python3 merge_sitemap.py <hugo build dir> <assembled site dir> <output xml> [--base URL]

--base is the site URL used for the added pages. By default it is taken from
Hugo's sitemap (its home page entry), so local previews and production agree.
"""
import argparse
import os
import re
import sys
import xml.etree.ElementTree as ET

NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
# The same folders the room's own sitemap skips (kejunying-room/tools/dist-r34/sitemap.py).
SKIP_PREFIXES = (
    "phone/", "room/", "text/", "media/",
    "bench-360/", "content/", "assets/", "browser-assets/", "vendor/", "room-icons/",
    "js/", "css/", "images/", "cv/pdf2htmlEX/",
)
REDIRECT_OR_NOINDEX = re.compile(
    r"http-equiv\s*=\s*[\"']?refresh|<meta[^>]+name\s*=\s*[\"']?robots[\"']?[^>]*noindex",
    re.I,
)


def read_hugo_sitemap(path):
    """Return [(loc, lastmod or None)] in Hugo's order."""
    try:
        root = ET.parse(path).getroot()
    except (OSError, ET.ParseError) as exc:
        sys.exit(f"merge_sitemap: cannot read Hugo sitemap {path}: {exc}")
    entries = []
    for url in root.iter(f"{{{NS}}}url"):
        loc = url.findtext(f"{{{NS}}}loc")
        if not loc:
            continue
        entries.append((loc.strip(), (url.findtext(f"{{{NS}}}lastmod") or "").strip() or None))
    if not entries:
        sys.exit(f"merge_sitemap: Hugo sitemap {path} has no <url> entries")
    return entries


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("hugo")
    ap.add_argument("site")
    ap.add_argument("out")
    ap.add_argument("--base", help="site URL for the added pages, e.g. https://kejunying.com/")
    args = ap.parse_args()

    entries = read_hugo_sitemap(os.path.join(args.hugo, "sitemap.xml"))
    base = args.base or min((loc for loc, _ in entries), key=len)
    if not base.endswith("/"):
        base += "/"
    known = {loc for loc, _ in entries}

    added = []
    for dirpath, dirnames, files in os.walk(args.site):
        dirnames.sort()
        if "index.html" not in files:
            continue
        rel = os.path.relpath(dirpath, args.site).replace(os.sep, "/")
        rel = "" if rel == "." else rel + "/"
        if rel.startswith(SKIP_PREFIXES):
            continue
        # Pages Hugo built are listed (or deliberately left out) by Hugo's sitemap.
        if os.path.exists(os.path.join(args.hugo, rel, "index.html")):
            continue
        url = base + rel
        if url in known:
            continue
        try:
            with open(os.path.join(dirpath, "index.html"), encoding="utf-8", errors="ignore") as fh:
                head = fh.read(8000)
        except OSError as exc:
            sys.exit(f"merge_sitemap: cannot read {dirpath}/index.html: {exc}")
        if REDIRECT_OR_NOINDEX.search(head):
            continue
        known.add(url)
        added.append(url)

    ET.register_namespace("", NS)
    urlset = ET.Element(f"{{{NS}}}urlset")
    for loc, lastmod in entries + [(u, None) for u in sorted(added)]:
        url = ET.SubElement(urlset, f"{{{NS}}}url")
        ET.SubElement(url, f"{{{NS}}}loc").text = loc
        if lastmod:
            ET.SubElement(url, f"{{{NS}}}lastmod").text = lastmod
    try:
        ET.ElementTree(urlset).write(args.out, encoding="utf-8", xml_declaration=True)
    except OSError as exc:
        sys.exit(f"merge_sitemap: cannot write {args.out}: {exc}")
    print(f"sitemap: {len(entries)} Hugo URLs + {len(added)} room-site pages -> {args.out}")


if __name__ == "__main__":
    main()
