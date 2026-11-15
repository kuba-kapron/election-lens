"""Shrink the approved Wikimedia Commons photos of every country into the page's portraits.

    uv run -m pipeline.common.build_commons_photos

The photos and their credits come from pipeline/common/fetch_commons_photos.py: photos/people/
for the US (<state>-<last name>.jpg), photos/people/<country>/ for the others (pl/holownia.jpg),
each folder with its credits.json. Each photo is cropped to a square, resized to 128 x 128
pixels and saved in web/img/people/ (web/img/people/pl/ ...), and the credits are listed in
people.json there for the page's footer. Where the usual square misses the face, or a photo is
too dark, ADJUST below gives that photo its own square and brightness (the original is not
changed). pipeline/us/photos/build_photos.py runs this too, after the US-only portraits.
"""

import json
import sys
from pathlib import Path

from PIL import Image, ImageEnhance, ImageOps

ROOT = Path(__file__).resolve().parents[2]
PEOPLE_SRC = ROOT / "photos" / "people"
PEOPLE_OUT = ROOT / "web" / "img" / "people"
SIZE = 128  # pixels; the portrait is shown at 36 px, so this is sharp on high-density screens
COUNTRIES = ["pl"]  # countries with Commons photos in photos/people/<code>/ (the US is the folder itself)
# Commons photos whose usual square misses (looked at by the owner, November 14, 2026): the
# square's center as shares of the picture's width and height, its side as a share of the width,
# and a brightness factor
ADJUST = {
    "pl/trzaskowski": {"center": (0.50, 0.42), "side": 0.95},  # the usual square cut the top of the head
    "pl/mentzen": {"center": (0.52, 0.40), "side": 0.80},      # a half-length photo: closer, face higher
    "pl/woch": {"center": (0.50, 0.32), "side": 0.60},         # a half-length photo: closer
    "pl/maciak": {"center": (0.50, 0.38), "side": 0.85, "brightness": 1.3},  # too dark
    "pl/stanowski": {"center": (0.54, 0.31), "side": 0.75},    # closer, past the microphones
}


def square(im: Image.Image) -> Image.Image:
    """Crop to a square. Tall pictures keep their upper part, where the face usually is."""
    w, h = im.size
    if h > w:
        top = int((h - w) * 0.1)
        return im.crop((0, top, w, top + w))
    left = (w - h) // 2
    return im.crop((left, 0, left + h, h))


def adjusted(im: Image.Image, key: str) -> Image.Image:
    """The photo's square: its own (ADJUST) or the usual one."""
    a = ADJUST.get(key)
    if not a:
        return square(im)
    w, h = im.size
    s = a["side"] * w
    x0 = min(max(a["center"][0] * w - s / 2, 0), w - s)
    y0 = min(max(a["center"][1] * h - s / 2, 0), h - s)
    im = im.crop((int(x0), int(y0), int(x0 + s), int(y0 + s)))
    return ImageEnhance.Brightness(im).enhance(a["brightness"]) if "brightness" in a else im


def people_photos(country: str = "") -> None:
    """Shrink approved Commons photos from photos/people/ (or a country's folder in it) and list
    them with their credits."""
    src_dir, out_dir = PEOPLE_SRC / country, PEOPLE_OUT / country
    out_dir.mkdir(parents=True, exist_ok=True)
    credits_path = src_dir / "credits.json"
    credits = json.loads(credits_path.read_text()) if credits_path.exists() else {}
    listed = {}
    for key, credit in sorted(credits.items()):
        src = src_dir / f"{key}.jpg"
        if not src.exists():
            continue
        with Image.open(src) as im:
            im = adjusted(ImageOps.exif_transpose(im).convert("RGB"), f"{country}/{key}" if country else key)
            im.resize((SIZE, SIZE), Image.LANCZOS).save(out_dir / src.name, "JPEG", quality=85, optimize=True, progressive=True)
        listed[key] = credit
    (out_dir / "people.json").write_text(json.dumps(listed, indent=2, ensure_ascii=False) + "\n")
    print(f"{len(listed)} Commons photos with credits listed in {(out_dir / 'people.json').relative_to(ROOT)}")


def main() -> int:
    """Every country's Commons photos: the US, then the others."""
    for c in ["", *COUNTRIES]:
        people_photos(c)
    return 0


if __name__ == "__main__":
    sys.exit(main())
