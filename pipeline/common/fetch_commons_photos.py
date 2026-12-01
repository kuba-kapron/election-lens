"""Download the candidate photos the owner approved from a review sheet made by a country's
find_commons_photos.py (pipeline/us/photos/, pipeline/pl/photos/; all 14 US photos were approved
on November 3, 2026).

    uv run -m pipeline.common.fetch_commons_photos                 # US: every photo marked "needs your approval"
    uv run -m pipeline.common.fetch_commons_photos nc-cooper       # only these keys
    uv run -m pipeline.common.fetch_commons_photos --country pl    # Poland
    uv run -m pipeline.common.fetch_commons_photos --country pl braun=7   # one of a person's numbered choices

A person with numbered choices (their article's photo was not free) is downloaded only when one
choice is named. Saves each photo (Commons' 960-pixel version) to photos/people/<key>.jpg
(Poland: photos/people/pl/) (not committed) and its credit (author, license, Commons page) to
credits.json there. Then run pipeline/common/build_commons_photos.py, which shrinks them into
web/img/people/ for the page.
"""

import json
import sys
import time
from pathlib import Path

from pipeline.common import fetch as F

ROOT = Path(__file__).resolve().parents[2]


def main():
    args = sys.argv[1:]
    country = ""
    if "--country" in args:
        i = args.index("--country")
        country = args[i + 1] if args[i + 1] != "us" else ""
        del args[i:i + 2]
    src = ROOT / "data" / "raw" / "people" / country / "candidates.json"
    out = ROOT / "photos" / "people" / country
    choice = dict(a.split("=") for a in args if "=" in a)
    wanted = {a.split("=")[0] for a in args}
    found = json.loads(src.read_text())
    out.mkdir(parents=True, exist_ok=True)
    credits_path = out / "credits.json"
    credits = json.loads(credits_path.read_text()) if credits_path.exists() else {}
    for r in found:
        if not r["status"].startswith("free") or (wanted and r["key"] not in wanted):
            continue
        if choice.get(r["key"]) != (str(r["alt"]) if "alt" in r else None):
            continue  # a named choice replaces the article's photo; other choices are not used
        credit = {"name": r["name"], "author": r["author"], "license": r["license"], "page": r["page"]}
        if r["license"].lower() == "european parliament" and r.get("source"):
            credit["source"] = r["source"]  # the EP's terms ask for the complete item's URL: link there
        photo = out / f"{r['key']}.jpg"
        if not photo.exists():
            time.sleep(5)  # Wikimedia's image server limits scripts: go slowly
            try:
                data = F.fetch(r["thumb"].replace("&amp;", "&"), min_interval=24 * 3600)
            except F.Refused as e:
                print(f"  {r['key']:16} not downloaded: {e}. Run again later for the rest.")
                break
            photo.write_bytes(data)
            print(f"  {r['key']:16} {len(data) // 1024:4} KB  {r['license']}, {r['author']}")
        credits[r["key"]] = credit
        credits_path.write_text(json.dumps(credits, indent=2, ensure_ascii=False) + "\n")  # saved as we go
    print(f"{len(credits)} photos with credits in {credits_path.relative_to(ROOT)}; now run pipeline/common/build_commons_photos.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
