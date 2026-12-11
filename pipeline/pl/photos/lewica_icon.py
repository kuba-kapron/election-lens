"""Lewica's square icon -> web/img/parties/pl/lewica-icon.svg (stdlib only).

    uv run -m pipeline.pl.photos.lewica_icon

Lewica's logo is a wordmark only; its square version (Commons: Lewica2019.jpg, CC0, a 400 x 400
picture: the white slanted band with "LEWICA" on a purple-to-red square) is redrawn here as an SVG
from the wordmark's own shapes (Lewica_01.svg, public domain, already in web/img/parties/pl/):
the band with the letters cut out of it, white, over the gradient, so the letters show the
gradient as in the picture. Colors sampled by eye from the picture's corners.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "web/img/parties/pl/lewica.svg"
OUT = ROOT / "web/img/parties/pl/lewica-icon.svg"
PURPLE, RED = "#3d2b8c", "#e5051c"  # the picture's top left and bottom right
W, H = 426.05, 161.04  # the wordmark's view box


def main():
    svg = SRC.read_text()
    band = re.search(r'<path id="SVGID_1_" d="([^"]+)"', svg).group(1)
    band = re.sub(r"\s+", " ", band)
    scale = 320 / W  # the band spans 320 of the picture's 400 pixels
    x, y = (400 - W * scale) / 2, (400 - H * scale) / 2
    OUT.write_text(f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<!-- Lewica's square logo (Lewica2019.jpg, CC0), redrawn from Lewica_01.svg (public domain) -->
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{PURPLE}"/><stop offset="1" stop-color="{RED}"/></linearGradient></defs>
<rect width="400" height="400" fill="url(#g)"/>
<path transform="translate({x:.2f} {y:.2f}) scale({scale:.5f})" fill="#fff" d="{band}"/>
</svg>
""")
    print(f"Wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
