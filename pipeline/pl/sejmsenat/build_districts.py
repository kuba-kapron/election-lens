"""Poland's Sejm and Senate districts for one election -> web/data/pl/districts-<year>.json.

    uv run -m pipeline.pl.sejmsenat.build_districts 2023

Needs web/data/pl/geo-<year>.json (pipeline/pl/build_geo.sh <year>), PKW's files
(pipeline/pl/sejmsenat/fetch_data.sh <year>) and the city files below. Needs mapshaper.

Layers (TopoJSON, Poland's national grid like geo-<year>.json, so they overlay it):
  sejm     the 41 Sejm districts (id "1".."41"): whole powiats and cities, so dissolved from gminas
  senate   the 100 Senate districts (id "1".."100")
  parts    the three cities split between two Senate districts, as their two pieces
           ("026401-7": the part of Wrocław in district 7), for the map's gmina level

Which district each gmina is in: PKW's list of polling stations (each with its gmina and its Sejm
and Senate district). Three gminas have stations in two Senate districts; their pieces come from:
  Wrocław  the city's osiedla (geoportal.wroclaw.pl, "brak ograniczeń": no restrictions), each
           district's osiedla as PKW lists them (okregi_senat)
  Kraków   the city's dzielnice (MSIP Kraków open data, msip.krakow.pl/dataset/1483), likewise
  Łódź     no osiedla published; PKW describes each polling area by the city's former district
           (delegatura, in PRG's registry units) and streets. District 23 is Bałuty, Polesie and
           Śródmieście and district 24 Górna and Widzew, except two polling areas (checked:
           every other permanent area follows that): Bałuty no. 72 is in district 24 and Górna
           no. 119 in district 23. Their outlines are approximate: every spot of their former
           district nearer to one of their addresses (PRG address points on the streets and house
           numbers PKW lists for them) than to any other address there, smoothed. Noted on the page.
Each piece is cut out of the city's outline in geo-<year>.json (the city's own files differ from
PRG's outline by a few meters), so the two pieces fill the city exactly and meet its neighbors.
"""
import csv
import json
import re
import subprocess
import sys
import shutil
import tempfile
from collections import defaultdict
from pathlib import Path

from .pkw import table

ROOT = Path(__file__).resolve().parents[3]
# where a piece's edge and a city's outline nearly meet they leave crumbs (Łódź: up to 0.1 km²):
# pieces of a piece under 0.2 km² are dropped, and the gaps this leaves go to the neighbor
SLIVERS = ["-filter-islands", "min-area=200000"]
CITY_SPLITS = {"026401": "Wrocław", "106101": "Łódź", "126101": "Kraków"}


def ms(*args):
    r = subprocess.run(["mapshaper", *map(str, args), "-quiet"], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"mapshaper failed: {r.stderr}")


def read_csv(raw, name):
    """a PKW file's rows, by 2023's column names (pkw.py)"""
    return table(raw, name)[1]


def senate_lists(raw):
    """district -> the names after "Warszawa:", "Wrocław:" ... in PKW's border description"""
    out = {}
    for r in read_csv(raw, "okregi_senat"):
        d, text = r["Nr okręgu"], r["Opis granic"]
        m = re.search(r"miasta na prawach powiatu (\w+): ([^;]*)", text)
        if m:
            out[d] = (m.group(1), [n.strip() for n in m.group(2).split(",") if n.strip()])
    return out


norm = lambda s: re.sub(r"\s*-\s*", "-", re.sub(r"\s+", " ", s.strip().rstrip(".").strip())).lower()
# Wrocław's osiedla as PKW named them in 2019, by the names in the city's map files (December 18,
# 2026): a misspelling ("Kużniki"), "Pd" for "Płd.", another word order, a name without its "Płn.",
# and "Wojszyce-Ołtaszyn", the map files' two osiedla Wojszyce and Ołtaszyn
OSIEDLA_2019 = {"kużniki": ["kuźniki"], "gądów-popowice pd": ["gądów-popowice płd"],
                "swojczyce-strachocin-wojnów": ["strachocin-swojczyce-wojnów"],
                "pilczyce-kozanów-popowice": ["pilczyce-kozanów-popowice płn"],
                "wojszyce-ołtaszyn": ["wojszyce", "ołtaszyn"]}
osiedla = lambda s: OSIEDLA_2019.get(norm(s), [norm(s)])


# Łódź's two polling areas: the streets and house numbers PKW lists ("Okólna: nieparzyste od 33
# do 171, parzyste od 66 do 154A, Moskule, ...")
def parse_streets(desc):
    body = desc.split(":", 1)[1]
    items = []
    for tok in [t.strip() for t in body.split(",")]:
        if items and re.match(r"(nieparzyste|parzyste|\d)", tok):
            items[-1][1].append(tok)
        elif ":" in tok:
            name, rule = tok.split(":", 1)
            items.append([name.strip(), [rule.strip()]])
        else:
            items.append([tok, []])
    return items


def number_ok(num, rules):
    if not rules:
        return True
    m = re.match(r"(\d+)", num or "")
    if not m:
        return False
    n = int(m.group(1))
    for rule in rules:
        parity = 1 if rule.startswith("nieparzyste") else 0 if rule.startswith("parzyste") else None
        if parity is not None and n % 2 != parity:
            continue
        if "wszystkie" in rule:
            return True
        r = re.search(r"od (\d+)\w* do (\d+|końca)", rule)
        if r and int(r.group(1)) <= n and (r.group(2) == "końca" or n <= int(r.group(2))):
            return True
        if not r and re.search(r"\b%d\b" % n, rule):
            return True
    return False


CELL_M = 25


def nearest_cells(pts):
    """the lower-left corners of the CELL_M grid cells whose nearest point is marked (points:
    [(x, y, marked)]), searched in buckets of 250 m"""
    B = 250
    buckets = defaultdict(list)
    for x, y, m in pts:
        buckets[(int(x // B), int(y // B))].append((x, y, m))
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    marked = [p for p in pts if p[2]]
    # only cells near the marked points can be theirs: the marked points' box, widened by 1 km
    x0, x1 = min(p[0] for p in marked) - 1000, max(p[0] for p in marked) + 1000
    y0, y1 = min(p[1] for p in marked) - 1000, max(p[1] for p in marked) + 1000
    out = []
    x = x0 - x0 % CELL_M
    while x < x1:
        y = y0 - y0 % CELL_M
        while y < y1:
            cx, cy, best, r = x + CELL_M / 2, y + CELL_M / 2, None, 0
            bx, by = int(cx // B), int(cy // B)
            while best is None or r * B < (best[0] ** 0.5) + B:
                for i in range(bx - r, bx + r + 1):
                    for j in range(by - r, by + r + 1):
                        if max(abs(i - bx), abs(j - by)) != r:
                            continue
                        for px, py, m in buckets.get((i, j), ()):
                            d = (px - cx) ** 2 + (py - cy) ** 2
                            if best is None or d < best[0]:
                                best = (d, m)
                r += 1
                if r > 40:
                    break
            if best and best[1]:
                out.append((x, y))
            y += CELL_M
        x += CELL_M
    return out


street_key = lambda s: re.sub(r"\(.*?\)", "", s).lower().replace("ks.", "księdza").split()[-1]


def main(year):
    raw = ROOT / f"data/raw/pl/sejmsenat/{year}"
    cities = ROOT / "data/raw/pl/cities"
    geo = ROOT / f"web/data/pl/geo-{year}.json"
    out = ROOT / f"web/data/pl/districts-{year}.json"
    stations = read_csv(raw, "obwody_glosowania")
    sejm, senate = {}, defaultdict(set)
    for s in stations:
        g = s["TERYT Gminy"]
        if g:
            sejm[g] = s["Okręg Sejm"]
            senate[g].add(s["Okręg Senat"])
    split = {g: sorted(d, key=int) for g, d in senate.items() if len(d) > 1}
    assert set(split) == set(CITY_SPLITS), f"gminas in two Senate districts: {split}"
    lists = senate_lists(raw)
    tmp = Path(tempfile.mkdtemp())

    # each split city: the polygon of its first district's piece (in EPSG:2180), from the city files
    first = {}
    # Wrocław: osiedla by name
    wro = [lists[d] for d in split["026401"]][0][1]
    names = ",".join(json.dumps(n) for n in sorted({o for n in wro for o in osiedla(n)}))
    ms(cities / "wroclaw/GraniceOsiedli/GraniceOsiedli.shp", "encoding=utf8", "-proj", "EPSG:2180",
       "-each", f"k = [{names}].indexOf(NAZWAOSIED.trim().replace(/\\.$/, '').trim().replace(/\\s*-\\s*/g, '-').replace(/\\s+/g, ' ').toLowerCase()) >= 0",
       "-filter", "k", "-dissolve", "-o", tmp / "026401.shp")
    first["026401"] = tmp / "026401.shp"
    # Kraków: dzielnice by number
    krk = [lists[d] for d in split["126101"]][0][1]
    nums = ",".join(json.dumps(n.replace("Dzielnica ", "")) for n in krk)
    ms(cities / "krakow/Dzielnice.geojson", "-proj", "from=EPSG:2178", "EPSG:2180",
       "-filter", f"[{nums}].indexOf(nr_dzielni) >= 0", "-dissolve", "-o", tmp / "126101.shp")
    first["126101"] = tmp / "126101.shp"
    check_names(cities, lists, split)
    # Łódź: former districts from PRG's registry units (2025: unchanged since 1990), then the two areas
    a05 = ROOT / "data/raw/pl/prg/2025/PRG_jednostki_administracyjne_2025/A05_Granice_jednostek_ewidnecyjnych.shp"
    ms(a05, "-filter", "/^1061/.test(JPT_KOD_JE)", "-each", "unit = JPT_NAZWA_.split(' - ')[0]",
       "-filter-fields", "unit", "-proj", "EPSG:2180", "-o", tmp / "lodz-units.shp")
    # 2019's polling areas in Łódź list only streets, not the city's former districts: the line
    # between Senate districts 23 and 24 is the law's, the same in 2019 and 2023 (their descriptions
    # match, checked), so 2023's polling areas draw it for both
    lodz_raw, lodz_stations = raw, stations
    if not any(s["TERYT Gminy"] == "106101" and s["Opis granic"].startswith("Łódź-") for s in stations):
        lodz_raw = ROOT / "data/raw/pl/sejmsenat/2023"
        desc = lambda r: {x["Nr okręgu"]: " ".join(x["Opis granic"].split()) for x in read_csv(r, "okregi_senat")}
        assert all(desc(raw)[d] == desc(lodz_raw)[d] for d in ("23", "24")), "Łódź's Senate districts changed"
        lodz_stations = read_csv(lodz_raw, "obwody_glosowania")
    blobs = lodz_areas(lodz_raw, cities, lodz_stations, tmp)
    ms(tmp / "lodz-units.shp", "-filter", "/Bałuty|Polesie|Śródmieście/.test(unit)", "-dissolve",
       "-erase", blobs["72"], "-o", tmp / "lodz-a.shp")
    ms("-i", tmp / "lodz-a.shp", blobs["119"], "combine-files", "-merge-layers", "force",
       "-dissolve", "-o", tmp / "106101.shp")
    first["106101"] = tmp / "106101.shp"
    # and the other piece the same way (cutting the first out of the city leaves nothing in mapshaper
    # 0.7: the merged outline confuses -erase): Górna and Widzew, less no. 119, plus no. 72
    ms(tmp / "lodz-units.shp", "-filter", "/Górna|Widzew/.test(unit)", "-dissolve",
       "-erase", blobs["119"], "-o", tmp / "lodz-b.shp")
    ms("-i", tmp / "lodz-b.shp", blobs["72"], "combine-files", "-merge-layers", "force",
       "-dissolve", "-o", tmp / "106101-second.shp")
    second = {"106101": tmp / "106101-second.shp"}

    # the gminas of the year's map, then each split city as its two pieces
    ms(geo, "-target", "gminas", "-proj", "init=EPSG:2180", "-o", tmp / "gminas.shp")
    pieces = []
    for g in split:
        a, b = split[g]
        ms(tmp / "gminas.shp", "-filter", f"id === '{g}'", "-clip", first[g], *SLIVERS, "-each", f"id = '{g}-{a}'",
           "-filter-fields", "id", "-o", tmp / f"{g}-{a}.shp")
        ms(tmp / "gminas.shp", "-filter", f"id === '{g}'", *(["-clip", second[g]] if g in second else ["-erase", first[g]]),
           *SLIVERS, "-each", f"id = '{g}-{b}'",
           "-filter-fields", "id", "-o", tmp / f"{g}-{b}.shp")
        pieces += [tmp / f"{g}-{a}.shp", tmp / f"{g}-{b}.shp"]
    table = tmp / "districts.csv"
    with open(table, "w") as f:
        f.write("id,sejm,senate\n")
        for g in sejm:
            for d in senate[g]:
                f.write(f"{g if g not in split else g + '-' + d},{sejm[g]},{d}\n")
    ms("-i", tmp / "gminas.shp", *pieces, "combine-files", "-merge-layers", "force", "name=units",
       "-filter", f"[{','.join(json.dumps(g) for g in split)}].indexOf(id) < 0",
       "-join", table, "keys=id,id", "string-fields=id,sejm,senate",
       "-clean", "gap-fill-area=200000",
       "-filter", "id.length > 6", "+", "name=parts",
       "-dissolve", "sejm", "target=units", "+", "name=sejm",
       "-dissolve", "senate", "target=units", "+", "name=senate",
       "-each", "id = sejm", "target=sejm", "-each", "id = senate", "target=senate",
       "-filter-fields", "id", "target=sejm,senate,parts",
       "-o", out, "format=topojson", "quantization=100000", "target=sejm,senate,parts")
    # writing rounds the coordinates, which leaves hairline crumbs where a city piece meets its
    # gmina's outline (a few dozen m² each): removed in a second pass
    ms(out, "-filter-slivers", "min-area=500", "target=*", "-o", out, "format=topojson", "quantization=100000", "target=*", "force")
    got = json.loads(out.read_text())["objects"]
    n = {k: len(v["geometries"]) for k, v in got.items()}
    assert n == {"sejm": 41, "senate": 100, "parts": 6}, n
    shutil.rmtree(tmp)
    print(f"Wrote {out.relative_to(ROOT)} ({out.stat().st_size / 1e6:.1f} MB): {n}")


def check_names(cities, lists, split):
    """every name PKW lists for Wrocław and Kraków has a shape, and every shape is listed"""
    r = subprocess.run(["mapshaper", cities / "wroclaw/GraniceOsiedli/GraniceOsiedli.shp", "encoding=utf8",
                        "-o", "format=json", "-"], capture_output=True, text=True, check=True)
    shapes = {norm(p["NAZWAOSIED"]) for p in json.loads(r.stdout)}
    listed = {o for d in split["026401"] for n in lists[d][1] for o in osiedla(n)}
    assert shapes == listed, ("Wrocław", shapes ^ listed)
    k = json.loads((cities / "krakow/Dzielnice.geojson").read_text())
    shapes = {f["properties"]["nr_dzielni"] for f in k["features"]}
    listed = {n.replace("Dzielnica ", "") for d in split["126101"] for n in lists[d][1]}
    assert shapes == listed, ("Kraków", shapes ^ listed)


def lodz_areas(raw, cities, stations, tmp):
    """the two Łódź polling areas in the other district: approximate outlines from address points"""
    lodz = [s for s in stations if s["TERYT Gminy"] == "106101" and s["Typ obwodu"] == "stały"]
    home = {"23": ("Bałuty", "Polesie", "Śródmieście"), "24": ("Górna", "Widzew")}
    odd = [s for s in lodz if re.match(r"Łódź-(\w+)", s["Opis granic"]).group(1) not in home[s["Okręg Senat"]]]
    assert sorted(s["Numer"] for s in odd) == ["119", "72"], [s["Numer"] for s in odd]
    pts = subprocess.run(["mapshaper", "-i", cities / "lodz/PRG_PunktyAdresowe_1061.shp", tmp / "lodz-units.shp",
                          "combine-files", "-proj", "EPSG:2180",
                          "-join", "target=PRG_PunktyAdresowe_1061", "source=lodz-units", "fields=unit",
                          "-each", "x = this.x, y = this.y", "-filter-fields", "NUMER_PORZ,NAZWA_ULC,unit,x,y",
                          "-o", "target=PRG_PunktyAdresowe_1061", "format=json", "-"],
                         capture_output=True, text=True, check=True)
    points = json.loads(pts.stdout)
    out = {}
    for s in odd:
        unit = "Łódź-" + re.match(r"Łódź-(\w+)", s["Opis granic"]).group(1)
        want = parse_streets(s["Opis granic"])
        inside, missing = set(), []
        for name, rules in want:
            hits = [k for k, p in enumerate(points) if p["unit"] == unit and p["NAZWA_ULC"] and street_key(p["NAZWA_ULC"]) == street_key(name)
                    and number_ok(p["NUMER_PORZ"], rules)]
            if not hits:  # a street with no addresses yet (Bittdorfa, Nad Dobrzynką): nothing to place
                missing.append(name)
                continue
            inside.update(hits)
        # the area: every spot of its former district that is nearer to one of its addresses than
        # to any other address there (cells of CELL_M meters), merged and smoothed
        home_pts = [(p["x"], p["y"], k in inside) for k, p in enumerate(points) if p["unit"] == unit]
        cells = nearest_cells(home_pts)
        blob = tmp / f"lodz-{s['Numer']}-cells.json"
        blob.write_text(json.dumps({"type": "FeatureCollection", "features": [
            {"type": "Feature", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [[[x, y], [x + CELL_M, y], [x + CELL_M, y + CELL_M], [x, y + CELL_M], [x, y]]]}}
            for x, y in cells]}))
        ms("-i", blob, tmp / "lodz-units.shp", "combine-files", "-proj", "EPSG:2180",
           "-dissolve", f"target=lodz-{s['Numer']}-cells",
           "-filter-islands", "min-area=50000", f"target=lodz-{s['Numer']}-cells",
           "-simplify", "dp", "interval=30", f"target=lodz-{s['Numer']}-cells",
           "-filter", f"unit === '{unit}'", "target=lodz-units",
           "-clip", f"target=lodz-{s['Numer']}-cells", "source=lodz-units",
           "-o", f"target=lodz-{s['Numer']}-cells", tmp / f"lodz-{s['Numer']}.shp")
        feats = inside
        out[s["Numer"]] = tmp / f"lodz-{s['Numer']}.shp"
        assert len(missing) <= 2, (s["Numer"], missing)
        print(f"Łódź no. {s['Numer']}: {len(feats)} address points" + (f" (no addresses on {', '.join(missing)})" if missing else ""))
    return out


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "2023")
