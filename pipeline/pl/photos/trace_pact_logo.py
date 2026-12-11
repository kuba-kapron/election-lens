"""The Senate Pact's logo as an SVG -> web/img/parties/pl/pakt.svg (Pillow, potrace).

    uv run -m pipeline.pl.photos.trace_pact_logo

The logo exists only as English Wikipedia's 202 x 184 pixel PNG ("Logo_of_the_Senate_Pact_2023.png",
non-free, used there under US fair use; used here at the owner's decision, December 11, 2026, for
the pact's camp on the Senate results page; downloaded by fetch_party_logos.sh to
web/img/parties/pl/pakt.png). Traced one color at a time: the picture is enlarged SCALE times,
each pixel given to the nearest of its four colors (white, blue, red, yellow; transparent
background), each color's mask traced by potrace into smooth outlines, and the layers stacked:
white (the flag's upper half), blue, red, yellow. Each
layer's color is the median of its pixels in the original.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from statistics import median

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "web/img/parties/pl/pakt.png"
OUT = ROOT / "web/img/parties/pl/pakt.svg"
SCALE = 8
# rough colors to sort the pixels by; the layers get their measured colors
ROUGH = {"white": (255, 255, 255), "blue": (20, 75, 145), "red": (208, 30, 42), "yellow": (240, 200, 40)}
ORDER = ["white", "blue", "red", "yellow"]


def nearest(rgb):
    return min(ROUGH, key=lambda k: sum((a - b) ** 2 for a, b in zip(rgb, ROUGH[k])))


def main():
    if not shutil.which("potrace"):
        sys.exit("needs potrace (brew install potrace)")
    small = Image.open(SRC).convert("RGBA")
    # each layer's color: the median of the original's opaque pixels nearest to it
    seen = {k: [] for k in ROUGH}
    for r, g, b, a in small.get_flattened_data():
        if a > 200:
            seen[nearest((r, g, b))].append((r, g, b))
    color = {k: "#%02x%02x%02x" % tuple(int(median(c[i] for c in v)) for i in range(3)) for k, v in seen.items() if v}
    big = small.resize((small.width * SCALE, small.height * SCALE), Image.LANCZOS)
    px = big.load()
    masks = {k: Image.new("1", big.size, 1) for k in ROUGH}  # potrace traces black (0)
    mp = {k: m.load() for k, m in masks.items()}
    for y in range(big.height):
        for x in range(big.width):
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            mp[nearest((r, g, b))][x, y] = 0
    tmp = Path(tempfile.mkdtemp())
    layers = []
    for k in ORDER:
        if k not in color:
            continue
        masks[k].save(tmp / f"{k}.pbm")
        subprocess.run(["potrace", "-s", "-t", "20", "-a", "1.0", "-O", "0.4", "-o", tmp / f"{k}.svg", tmp / f"{k}.pbm"], check=True)
        svg = (tmp / f"{k}.svg").read_text()
        g = re.search(r"<g transform=\"([^\"]+)\"[^>]*>(.*?)</g>", svg, re.S)
        paths = " ".join(re.findall(r'd="([^"]+)"', g.group(2)))
        layers.append(f'<path transform="{g.group(1)}" fill="{color[k]}" d="{" ".join(paths.split())}"/>')
    shutil.rmtree(tmp)
    # potrace works in points (72 per inch at 72 dpi: one per pixel); the view box is the enlarged picture
    w, h = big.size
    OUT.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">\n'
                   f'<!-- The Senate Pact 2023 logo (non-free; English Wikipedia: Logo_of_the_Senate_Pact_2023.png), traced -->\n'
                   + "\n".join(layers) + "\n</svg>\n")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB), colors {color}")


if __name__ == "__main__":
    main()
