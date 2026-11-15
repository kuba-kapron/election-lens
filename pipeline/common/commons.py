"""Wikipedia and Wikimedia Commons, for candidate photos (any country): an article's infobox
photo, that file's license and author on Commons, and the review sheet the owner approves from.

Wikimedia's robots.txt closes its data APIs (/w/, /api/) to scripts, and its public search
API rate-limits anonymous scripts, so this reads only ordinary pages robots.txt allows:
articles at their plain address and Commons file pages, through the polite fetcher
(pipeline/common/fetch.py), one request a second.

Accepted: public domain, CC0, CC BY and CC BY-SA, and the European Parliament's own photos
(official portraits of MEPs; decided November 14, 2026, from the EP's legal notice at
https://www.europarl.europa.eu/legal-notice/: reuse is allowed, commercial or not, with the
source acknowledged, "© European Union, [year] – Source: European Parliament"; a partial
reproduction such as a crop must also cite the URL of the complete item: the footer links to
the photo's page on the EP's site, read from the Commons page's "Source"). Files that live on a Wikipedia only (usually non-free) are
rejected.
"""

import html
import json
import re
import time
import urllib.parse

from pipeline.common import fetch as F

FREE = re.compile(r"^(public domain|pd\b|cc0|cc[- ]by(-sa)?[- ][0-9.]+|cc[- ]by(-sa)?$|european parliament$)", re.I)


def get(url):
    time.sleep(1)  # one request a second
    return F.fetch(url, min_interval=24 * 3600).decode("utf-8", "replace")


def article(title, lang="en"):
    """HTML of a Wikipedia article in that language, or None if there is no such page."""
    try:
        return get(f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")))
    except (F.Refused, OSError):
        return None


def infobox_file(page):
    """(file name, hosted on Commons?) of the infobox photo, or (None, None). Works for any
    language: the file link is /wiki/<namespace>:<name> (File:, Plik:, ...)."""
    i = page.find('class="infobox')
    if i < 0:
        return None, None
    box = page[i:i + 20000]
    m = re.search(r'href="(?:https://[a-z]+\.wikipedia\.org)?/wiki/(?:File|Plik):([^"]+)"', box)
    if not m:
        return None, None
    img = re.search(r'<img [^>]*src="([^"]+)"', box[m.start():])
    on_commons = bool(img and "/wikipedia/commons/" in img.group(1))
    return urllib.parse.unquote(html.unescape(m.group(1))), on_commons  # "&amp;" in a name is "&"


def commons_info(file):
    """License, author and thumbnail of a Commons file, or None if it is not on Commons."""
    url = "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(file)
    try:
        page = get(url)
    except Exception:
        return None
    page = page.replace("&#95;", "_")  # Commons escapes underscores in its markup
    if "commons.wikimedia.org" not in page or "licensetpl" not in page and "fileinfotpl" not in page:
        return None
    lic = re.findall(r'<span class="licensetpl_short"[^>]*>(.*?)</span>', page, re.S)
    lic = [html.unescape(re.sub(r"<[^>]+>", "", x)).strip() for x in lic]
    aut = re.search(r'id="fileinfotpl_aut".*?<td[^>]*>(.*?)</td>', page, re.S)
    author = html.unescape(re.sub(r"<[^>]+>", "", aut.group(1))).strip() if aut else ""
    author = " ".join(author.split())[:120]
    thumb = re.search(r'<meta property="og:image" content="([^"]+)"', page)
    # where the uploader got it (a link, when it came from another website)
    src = re.search(r'id="fileinfotpl_src".*?<td[^>]*>(.*?)</td>', page, re.S)
    link = re.search(r'href="(https?://[^"]+)"', src.group(1)) if src else None
    return {"page": url, "licenses": lic, "author": author, "thumb": thumb.group(1) if thumb else None,
            "source": html.unescape(link.group(1)) if link else None}


def photo_of(rec, page):
    """Fill in rec's file, license, author and status from an article's infobox photo."""
    file, on_commons = infobox_file(page)
    if not file:
        rec["status"] = "article has no infobox photo"
        return rec
    rec["file"] = file
    if not on_commons:
        rec["status"] = "photo is on Wikipedia only (usually non-free): skipped"
        return rec
    info = commons_info(file)
    if not info:
        rec["status"] = "photo is not on Commons (usually non-free): skipped"
        return rec
    rec.update(info)
    ok = next((x for x in info["licenses"] if FREE.match(x)), None)
    rec["license"] = ok or ", ".join(info["licenses"]) or "unknown"
    rec["status"] = "free license: needs your approval" if ok else "license not free: skipped"
    return rec


def _files_in(category):
    """(file names, subcategory names) on a Commons category page."""
    try:
        page = get("https://commons.wikimedia.org/wiki/" + urllib.parse.quote(category.replace(" ", "_")))
    except Exception:
        return [], []
    files = {urllib.parse.unquote(html.unescape(m)) for m in re.findall(r'href="/wiki/File:([^"#?]+)"', page)}
    subs = {urllib.parse.unquote(html.unescape(m)) for m in re.findall(r'href="/wiki/(Category:[^"#?]+)"', page)}
    return sorted(f for f in files if re.search(r"\.(jpe?g|png)$", f, re.I) and "signature" not in f.lower()), subs


def category_files(name, years=8, more=90):
    """The photos in the person's Commons category ("Category:Grzegorz Braun"), for when the
    article's photo is not free: first the category's own files, then those in its yearly
    subcategories ("Grzegorz Braun in 2025"), newest first, for the last few years, only files
    named after the person (group photos are usually named after the event) and at most `more`
    of them. Signatures left out."""
    cat = "Category:" + name.replace(" ", "_")
    files, subs = _files_in(cat)
    extra, last = [], name.split()[-1].lower()
    yearly = sorted((c for c in subs if re.fullmatch(re.escape(cat) + r"_in_(\d{4})", c)), reverse=True)
    if not yearly and f"{cat}_by_year" in subs:
        yearly = sorted((c for c in _files_in(f"{cat}_by_year")[1] if re.fullmatch(re.escape(cat) + r"_in_(\d{4})", c)), reverse=True)
    for c in yearly[:years]:
        extra += [f for f in _files_in(c)[0] if last in f.lower() and f not in files and f not in extra]
    return files + extra[:more]


def alternatives(rec, limit=110):
    """Rows for the free photos in the person's Commons category, one per photo, numbered: the
    owner picks one ("braun=3" for pipeline/common/fetch_commons_photos.py)."""
    rows = []
    for file in category_files(rec["name"])[:limit]:
        if file == rec.get("file"):
            continue
        info = commons_info(file)
        if not info:
            continue
        ok = next((x for x in info["licenses"] if FREE.match(x)), None)
        if ok:
            rows.append({**{k: rec[k] for k in ("key", "name", "article", "description") if k in rec}, "file": file, **info,
                         "license": ok, "alt": len(rows) + 1,
                         "status": f"free license, from the Commons category: needs your approval ({rec['key']}={len(rows) + 1})"})
    return rows


def write_review(found, out, where):
    """candidates.json and review.html in out; where(rec) is the grey text after the name."""
    out.mkdir(parents=True, exist_ok=True)
    (out / "candidates.json").write_text(json.dumps(found, indent=2, ensure_ascii=False) + "\n")
    rows = []
    for r in found:
        img = f'<img src="{html.escape(r["thumb"])}" alt="">' if r.get("thumb") and r["status"].startswith("free") else ""
        rows.append(f"""<tr class="{'ok' if r['status'].startswith('free') else 'no'}"><td>{img}</td>
          <td><b>{html.escape(r['name'])}</b>{f" — choice {r['alt']}" if r.get('alt') else ""} ({html.escape(where(r))})<br><small>{html.escape(r.get('description', ''))}</small></td>
          <td>{html.escape(r['status'])}</td><td>{html.escape(r.get('license', ''))}</td><td>{html.escape(r.get('author', ''))}</td>
          <td>{f'<a href="{html.escape(r["page"])}">Commons page</a>' if r.get('page') else ''}</td></tr>""")
    (out / "review.html").write_text(f"""<!doctype html><meta charset="utf-8"><title>Photo review</title>
<style>body{{font:14px system-ui;margin:24px}} td{{border-top:1px solid #ccc;padding:8px;vertical-align:top}}
img{{width:110px;height:110px;object-fit:cover;object-position:top;border-radius:50%}} tr.no{{color:#888}}</style>
<h1>Candidate photos from Wikimedia Commons</h1>
<p>Check that each photo shows the right person. Only rows marked "needs your approval" can be used.</p>
<table>{''.join(rows)}</table>""")
    print(f"\nReview sheet: {out / 'review.html'}")
