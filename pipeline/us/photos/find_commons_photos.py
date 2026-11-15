"""Find freely licensed photos on Wikimedia Commons for tonight's candidates who have no
official congressional portrait, and write a review sheet. Nothing is used until the owner
approves it (pipeline/common/fetch_commons_photos.py does the download for approved photos).

    uv run -m pipeline.us.photos.find_commons_photos

For each candidate: search Wikipedia for their article (must describe them as a politician
or candidate), take the photo from the article's infobox, and read that file's license and
author on its Commons page. Only public domain, CC0, CC BY and CC BY-SA are accepted; files
that live on Wikipedia only (usually non-free) are rejected.

Reading Wikipedia and Commons (politely, pages robots.txt allows only) and the review sheet are
shared with other countries: pipeline/common/commons.py.

Writes data/raw/people/candidates.json and a review sheet, data/raw/people/review.html.
"""

import html
import json
import re
import sys
from pathlib import Path

from pipeline.common.commons import article, photo_of, write_review

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "data" / "raw" / "people"
STATE_NAMES = {s["abbr"]: s["name"] for s in json.loads((ROOT / "web/data/us/results.json").read_text())["states"].values()}


def find_article(name, st):
    """The candidate's English Wikipedia article: (title, short description, html), or Nones.

    Tries the plain name, then "(politician)" forms; the page must not be a disambiguation
    page, must describe a politician or candidate, and must mention the state.
    """
    state = STATE_NAMES[st]
    for title in (name, f"{name} (politician)", f"{name} (American politician)"):
        page = article(title)
        if not page or 'id="disambigbox"' in page or "may refer to:" in page:
            continue
        m = re.search(r'<div class="shortdescription[^"]*"[^>]*>(.*?)</div>', page, re.S)
        desc = html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip() if m else ""
        if state not in page[:200000]:
            continue
        if re.search(r"politician|candidate|senator|governor|attorney|official|legislator|representative|physician|businessman|lawyer|activist", desc, re.I):
            return title, desc, page
    return None, None, None


def main():
    live = {"races": [r for o in ("senate", "governor")  # tonight's Senate and governor candidates
                      for r in json.loads((ROOT / f"web/data/us/live/{o}.json").read_text())["races"].values()]}
    congress = set(json.loads((ROOT / "web/img/congress/congress.json").read_text()))
    OUT.mkdir(parents=True, exist_ok=True)
    fips_to_abbr = {f: s["abbr"] for f, s in json.loads((ROOT / "web/data/us/results.json").read_text())["states"].items()}
    seen, found = set(), []
    for race in live["races"]:
        st = fips_to_abbr[race["st"]]
        for c in race["cands"]:
            key = f"{st.lower()}-{c['last'].lower()}"
            if key in seen or c.get("bio") in congress or c["party"] not in ("D", "R", "I"):
                continue
            seen.add(key)
            rec = {"key": key, "name": c["name"], "state": st, "race": race["id"], "status": "not found"}
            title, desc, page = find_article(c["name"], st)
            if title:
                rec.update(article=title, description=desc)
                photo_of(rec, page)
            print(f"{key:20} {rec['status']:45} {rec.get('article', '')} | {rec.get('license', '')} | {rec.get('author', '')[:40]}", flush=True)
            found.append(rec)
    write_review(found, OUT, lambda r: f"{r['state']}, {r['race']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
