#!/usr/bin/env python3
"""Refresh sitemap lastmod dates and push changed URLs to IndexNow.

Why this exists: the sitemap is the only lever Google honours for recrawling
(the Indexing API is limited to job and livestream pages, and Google does not
use IndexNow), so a lastmod that actually tracks each page's last change is what
prompts Googlebot to come back. IndexNow covers Bing, Yandex and the AI search
engines that read Bing, which Google ignores but which cost nothing to notify.

The sitemap is hand-curated: selective lastmod, per-URL priority and changefreq,
and many entries that live in other repos. So this script only rewrites the
lastmod value. It never adds, removes or reorders a <url>, and it leaves
priority and changefreq exactly as they were. A loc is dated from:
  1. the git commit date of its file, when that file lives in this repo, else
  2. the latest commit date of the mapped external repo via the GitHub API, else
  3. whatever lastmod it already had (so a transient network failure changes
     nothing rather than wiping dates).

Run from the repo root. Network calls are best-effort and wrapped, so the script
still rewrites local dates and writes valid XML when run offline.
"""

import json
import os
import re
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITEMAP = os.path.join(REPO, "sitemap.xml")
HOST = "saleemyousaf.co.uk"
BASE = "https://" + HOST
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"

# Pages whose files are not in this repo but which we still want dated. Maps the
# URL path to the repo whose last commit stands in for the page's last change.
EXTERNAL = {
    "/depth/": "saleem-yousaf/depth",
    "/foundry/": "saleem-yousaf/foundry",
    "/foundry/attack-paths.html": "saleem-yousaf/foundry",
    "/agentic-soc-lab/": "saleem-yousaf/agentic-soc-lab",
    "/agentic-soc-lab/guide/": "saleem-yousaf/agentic-soc-lab",
}


def git_date(path):
    """Committer date (YYYY-MM-DD) of the last commit to touch path, or None.

    Needs full history in the checkout. A shallow clone reports the clone commit
    for every file, which is why the workflow sets fetch-depth: 0.
    """
    try:
        out = subprocess.run(
            ["git", "-C", REPO, "log", "-1", "--format=%cs", "--", path],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        return out or None
    except Exception:
        return None


_repo_cache = {}


def repo_date(full_name):
    """Latest push date (YYYY-MM-DD) of an external repo via the GitHub API."""
    if full_name in _repo_cache:
        return _repo_cache[full_name]
    date = None
    try:
        req = urllib.request.Request(
            "https://api.github.com/repos/" + full_name,
            headers={"Accept": "application/vnd.github+json",
                     "User-Agent": "sitemap-updater"},
        )
        token = os.environ.get("GITHUB_TOKEN")
        if token:
            req.add_header("Authorization", "Bearer " + token)
        with urllib.request.urlopen(req, timeout=20) as r:
            date = (json.load(r).get("pushed_at") or "")[:10] or None
    except Exception as e:
        print("note: could not read", full_name, "->", e, file=sys.stderr)
    _repo_cache[full_name] = date
    return date


def local_path(loc):
    """Map a loc to the file that serves it in this repo, or None."""
    path = loc[len(BASE):] if loc.startswith(BASE) else loc
    path = path.split("#")[0].split("?")[0]
    rel = path.lstrip("/")
    if path.endswith("/") or rel == "":
        rel = rel + "index.html"
    full = os.path.join(REPO, rel)
    return full if os.path.isfile(full) else None


def new_lastmod(loc, current):
    f = local_path(loc)
    if f:
        return git_date(os.path.relpath(f, REPO)) or current
    path = loc[len(BASE):] if loc.startswith(BASE) else loc
    if path in EXTERNAL:
        return repo_date(EXTERNAL[path]) or current
    return current


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def main():
    tree = ET.parse(SITEMAP)
    root = tree.getroot()
    changed = []        # (loc, old, new) for URLs whose date moved
    entries = []        # rebuilt, in original order, nothing added or dropped

    for url in root.findall("{%s}url" % NS):
        def txt(tag):
            el = url.find("{%s}%s" % (NS, tag))
            return el.text.strip() if el is not None and el.text else None
        loc = txt("loc")
        old = txt("lastmod")
        new = new_lastmod(loc, old)
        if new != old:
            changed.append((loc, old, new))
        entries.append({"loc": loc, "lastmod": new,
                        "changefreq": txt("changefreq"), "priority": txt("priority")})

    # Re-emit in the existing two-space style and tag order, so the only diff is
    # the dates that genuinely moved.
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="%s">' % NS]
    for e in entries:
        lines.append("  <url>")
        lines.append("    <loc>%s</loc>" % esc(e["loc"]))
        if e["lastmod"]:
            lines.append("    <lastmod>%s</lastmod>" % e["lastmod"])
        if e["changefreq"]:
            lines.append("    <changefreq>%s</changefreq>" % e["changefreq"])
        if e["priority"]:
            lines.append("    <priority>%s</priority>" % e["priority"])
        lines.append("  </url>")
    lines.append("</urlset>")
    out = "\n".join(lines) + "\n"
    with open(SITEMAP, "w", encoding="utf-8") as fh:
        fh.write(out)

    for loc, old, new in changed:
        print("lastmod %s: %s -> %s" % (loc, old, new))
    print("%d url(s) changed" % len(changed))

    ping([loc for loc, _, _ in changed])
    return 0


def ping(urls):
    """Notify IndexNow of the changed URLs. Best-effort, never fatal."""
    if not urls:
        print("nothing to submit to IndexNow")
        return
    key = None
    for name in os.listdir(REPO):
        if re.fullmatch(r"[0-9a-f]{32}\.txt", name):
            key = name[:-4]
            break
    if not key:
        print("note: no IndexNow key file found, skipping submit", file=sys.stderr)
        return
    body = json.dumps({
        "host": HOST,
        "key": key,
        "keyLocation": "%s/%s.txt" % (BASE, key),
        "urlList": urls,
    }).encode()
    try:
        req = urllib.request.Request(
            "https://api.indexnow.org/indexnow",
            data=body,
            headers={"Content-Type": "application/json; charset=utf-8",
                     "User-Agent": "sitemap-updater"},
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            print("IndexNow submitted %d url(s), HTTP %d" % (len(urls), r.status))
    except Exception as e:
        # A 200 or 202 means accepted; anything else (including being offline)
        # is logged and ignored so a deploy is never blocked by IndexNow.
        print("note: IndexNow submit failed ->", e, file=sys.stderr)


if __name__ == "__main__":
    raise SystemExit(main())
