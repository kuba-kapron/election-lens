"""Find freely licensed photos on Wikimedia Commons for the candidates of a Polish presidential
election, and write a review sheet. Nothing is used until the owner approves it
(pipeline/common/fetch_commons_photos.py --country pl does the download for approved photos).

    uv run -m pipeline.pl.photos.find_commons_photos                  # 2025
    uv run -m pipeline.pl.photos.find_commons_photos --year 2020      # 2020
    uv run -m pipeline.pl.photos.find_commons_photos braun   # only these, with all their free photos
    uv run -m pipeline.pl.photos.find_commons_photos --year 2020,2025 braun biedron   # several years

Candidates who already have an approved photo (photos/people/pl/credits.json) are left out, so a
later year lists only the new faces, unless they are named after the command (to replace a photo).

For each candidate in PKW's list (web/data/pl/president.json): their Polish Wikipedia article
(the plain name, or, when that is a disambiguation page, the entry on it that is about the
candidate), else the English one; the article must link to that year's presidential election. Then the photo from the article's infobox and that file's license and author on
Commons (pipeline/common/commons.py: pages robots.txt allows only, one request a second). When
that photo is not free, every free photo in the person's Commons category is listed, numbered,
for the owner to pick one.

Writes data/raw/people/pl/candidates.json and a review sheet, data/raw/people/pl/review.html.
"""

import html
import json
import re
import sys
import unicodedata
import urllib.parse
from pathlib import Path

from pipeline.common.commons import alternatives, article, photo_of, write_review

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "data" / "raw" / "people" / "pl"
RESULTS = ROOT / "web" / "data" / "pl" / "president.json"
CREDITS = ROOT / "photos" / "people" / "pl" / "credits.json"
YEARS = sys.argv[sys.argv.index("--year") + 1].split(",") if "--year" in sys.argv else ["2025"]
YEAR = YEARS[0]  # the election in about_candidate, set for each year in main


def slug(name):
    """The photo's key: the last name in plain lowercase letters ("Hołownia" -> "holownia")."""
    last = name.split()[-1].replace("ł", "l").replace("Ł", "L")
    return unicodedata.normalize("NFKD", last).encode("ascii", "ignore").decode().lower()


def is_disambiguation(page):
    return 'id="disambig' in page or "class=\"disambig" in page or "Strona ujednoznaczniająca" in page or "may refer to:" in page


def about_candidate(page):
    """Is the article about a candidate in YEAR's presidential election? It must link to the
    election's article (Polish or English Wikipedia), not just mention a president: a namesake
    who worked in the President's Chancellery is not the candidate."""
    return re.search(rf"Wybory_prezydenckie_w_Polsce_w_{YEAR}|{YEAR}_Polish_presidential_election", page) is not None


def lead(page):
    """The article's first sentence or so, for the review sheet."""
    for p in re.findall(r"<p[^>]*>(.*?)</p>", page, re.S):
        t = " ".join(html.unescape(re.sub(r"<[^>]+>", "", p)).split())
        if len(t) > 40:
            return t[:220]
    return ""


def find_article(name):
    """(language, title, html) of the candidate's article, or Nones."""
    for lang, extra in (("pl", ("polityk",)), ("en", ("politician", "Polish politician"))):
        tried = set()
        queue = [name] + [f"{name} ({x})" for x in extra]
        while queue and len(tried) < 8:
            title = queue.pop(0)
            if title in tried:
                continue
            tried.add(title)
            page = article(title, lang)
            if not page:
                continue
            if is_disambiguation(page):
                # the entries on the page that are this name with something in brackets
                # ("Krzysztof Stanowski (dziennikarz)"); links may be relative or absolute
                for m in re.findall(rf'href="(?:https://{lang}\.wikipedia\.org)?/wiki/([^"#?]+)"', page):
                    t = urllib.parse.unquote(html.unescape(m)).replace("_", " ")
                    if t.startswith(f"{name} (") and t not in queue:
                        queue.append(t)
                continue
            if about_candidate(page):
                return lang, title, page
    return None, None, None


def main():
    global YEAR
    have = json.loads(CREDITS.read_text()) if CREDITS.exists() else {}
    # people named after the command: only they, with every free photo of theirs listed
    args = sys.argv[1:]
    named = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or args[i - 1] != "--year")]
    found, seen = [], set()
    for YEAR in YEARS:
        cands = json.loads(RESULTS.read_text())["elections"][YEAR]["candidates"]
        found += candidates(cands, have, named, seen)
    write_review(found, OUT, lambda r: r.get("article", "no article"))
    return 0


def candidates(cands, have, named, seen):
    """Review rows for one election's candidates (each person once across the years)."""
    found = []
    for c in sorted(cands.values() if isinstance(cands, dict) else cands, key=lambda c: c["ballot"]):
        key = slug(c["name"])
        if key in seen or (named and key not in named):
            continue
        seen.add(key)
        if key in have and key not in named:
            print(f"{key:14} has an approved photo already")
            continue
        rec = {"key": key, "name": c["name"], "status": "not found"}
        lang, title, page = find_article(c["name"])
        if title:
            rec.update(article=f"{lang}: {title}", description=lead(page))
            photo_of(rec, page)
        print(f"{key:14} {rec['status']:45} {rec.get('article', '')} | {rec.get('license', '')} | {rec.get('author', '')[:40]}", flush=True)
        found.append(rec)
        # the article's photo is not free (or the owner asked to compare: name the keys after the
        # command): the free ones in the person's Commons category, numbered
        if title and (not rec["status"].startswith("free") or key in named):  # keys named after the command
            for alt in alternatives(rec):
                print(f"{key:14} choice {alt['alt']}: {alt['file'][:50]} | {alt['license']} | {alt['author'][:40]}", flush=True)
                found.append(alt)
    return found


if __name__ == "__main__":
    sys.exit(main())
