"""Shrink the approved Wikimedia Commons photos of every country into the page's portraits.

    uv run -m pipeline.common.build_commons_photos

The photos and their credits come from pipeline/common/fetch_commons_photos.py: photos/people/
for the US (<state>-<last name>.jpg), photos/people/<country>/ for the others (pl/holownia.jpg),
each folder with its credits.json. Each photo is cropped to a square, resized to 128 x 128
pixels and saved in web/img/people/ (web/img/people/pl/ ...), and the credits are listed in
people.json there for the page's footer. A photo with its face measured (FACE below) is cropped
by the portrait rules, the others by the usual square; BRIGHTNESS lightens a dark one (the
original is not changed). pipeline/us/photos/build_photos.py runs this too, after the US-only portraits.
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
# Portrait rules (decided with the owner, December 1, 2026), the same for every portrait with its
# face measured below: the head (top of the hair to the chin, at the jaw for a beard) fills HEAD of
# the circle's height, the eyes sit EYES of the way down, the middle between the eyes is centered.
# Where that square would run past the photo's edge it slides back inside (the face a little off
# center, or the hair touching the top; nothing is cut and every head keeps its size). A photo
# tighter than that square, or a square under MIN_PIXELS of the original, is unsuitable: the build
# says so, uses the largest square the photo allows for now, and another photo should be chosen
HEAD, EYES, MIN_PIXELS = 0.75, 0.42, 2 * SIZE
# measured on the 960-pixel originals by eye with a 5% grid (December 1, 2026): the top of the
# hair and the chin as shares of the photo's height, the middle between the eyes as shares of its
# width and height
FACE = {
    "pl/bartoszewicz": (0.030, 0.480, 0.490, 0.305), "pl/biedron": (0.047, 0.660, 0.510, 0.405),
    "pl/biejat": (0.035, 0.470, 0.520, 0.290), "pl/bosak": (0.077, 0.390, 0.540, 0.247),
    "pl/braun": (0.050, 0.660, 0.520, 0.430), "pl/duda": (0.023, 0.545, 0.470, 0.317),
    "pl/holownia": (0.070, 0.600, 0.490, 0.377), "pl/jakubiak": (0.072, 0.487, 0.500, 0.310),
    "pl/kosiniak-kamysz": (0.094, 0.506, 0.500, 0.297), "pl/maciak": (0.032, 0.690, 0.415, 0.409),
    "pl/mentzen": (0.160, 0.604, 0.445, 0.380), "pl/nawrocki": (0.063, 0.598, 0.484, 0.351),
    "pl/piotrowski": (0.050, 0.648, 0.508, 0.410), "pl/senyszyn": (0.026, 0.458, 0.530, 0.300),
    "pl/stanowski": (0.030, 0.450, 0.540, 0.232), "pl/tanajno": (0.232, 0.550, 0.640, 0.410),
    "pl/trzaskowski": (0.135, 0.605, 0.535, 0.380), "pl/witkowski": (0.032, 0.425, 0.453, 0.250),
    "pl/woch": (0.006, 0.483, 0.404, 0.264), "pl/zandberg": (0.051, 0.630, 0.466, 0.367),
    "pl/zoltek": (0.060, 0.655, 0.667, 0.358),
}
# tighter than the rules but accepted by the owner (December 1, 2026): the head a little larger
TIGHT_OK = {"pl/biedron", "pl/braun", "pl/maciak", "pl/piotrowski", "pl/zandberg", "pl/zoltek"}
BRIGHTNESS = {"pl/maciak": 1.3}  # too dark (looked at by the owner, November 14, 2026)


def square(im: Image.Image) -> Image.Image:
    """Crop to a square. Tall pictures keep their upper part, where the face usually is."""
    w, h = im.size
    if h > w:
        top = int((h - w) * 0.1)
        return im.crop((0, top, w, top + w))
    left = (w - h) // 2
    return im.crop((left, 0, left + h, h))


def adjusted(im: Image.Image, key: str) -> Image.Image:
    """The photo's square by the portrait rules (FACE), or the usual one; then its brightness."""
    f = FACE.get(key)
    if f:
        w, h = im.size
        top, chin, ex, ey = f
        side = (chin - top) * h / HEAD
        if side > min(w, h):
            if key not in TIGHT_OK:
                print(f"  {key}: the photo is tighter than the rules allow (head {(chin - top) * h / min(w, h):.0%} of the circle): choose another photo")
            side = min(w, h)
        if side < MIN_PIXELS:
            print(f"  {key}: only {side:.0f} pixels across: download a larger version or choose another photo")
        x0 = min(max(ex * w - side / 2, 0), w - side)  # slid back inside the photo
        y0 = min(max(ey * h - EYES * side, 0), h - side)
        im = im.crop((round(x0), round(y0), round(x0 + side), round(y0 + side)))
    else:
        im = square(im)
    return ImageEnhance.Brightness(im).enhance(BRIGHTNESS[key]) if key in BRIGHTNESS else im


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
