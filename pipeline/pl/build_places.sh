#!/usr/bin/env bash
# City and town names for Poland's map -> web/data/pl/places.json.
#
#   ./pipeline/pl/build_places.sh       # needs data/raw/pl/prng/ (below) and PKW's polling stations
#
# Where: every town (miasto) in the national register of geographic names (Państwowy Rejestr Nazw
# Geograficznych, GUGiK, "free of charge for any use"), its main point, in Poland's grid like the
# map: https://opendata.geoportal.gov.pl/prng/PRNG_MIEJSCOWOSCI_SHP.zip (21 MB) unpacked into
# data/raw/pl/prng/.
# How big (only to choose which names show at which zoom, never shown as a number): residents
# in PKW's register of the 2025 presidential election, summed over the town's polling stations
# (permanent stations whose area PKW marks as town; a city that is a gmina of its own: all of
# them; Warsaw: its 18 districts). A small town whose stations PKW marks as town and villages
# together: the stations whose commission sits in the town (a rough size, enough to rank it).
# Capitals: Warsaw (2), and the seats of the voivodes and voivodeship assemblies (1), from the
# 1998 act that created the voivodeships (Dz.U. 1998 nr 96 poz. 603): two voivodeships
# have both kinds in different cities.
# Each town: [name (Polish), voivodeship code, residents, x, y, capital], largest first.
# Needs: mapshaper.
set -euo pipefail
cd "$(dirname "$0")/../.."

TMP=$(mktemp -d)
mapshaper data/raw/pl/prng/PRNG_MIEJSCOWOSCI_SHP.shp \
  -filter "rodzaj === 'miasto'" \
  -filter-fields nazwaGlown,idGminy \
  -o "$TMP/towns.json" format=geojson

python3 - "$TMP/towns.json" data/raw/pl/president/2025/obwody_glosowania_utf8.csv web/data/pl/places.json <<'EOF'
import csv, json, sys
from collections import defaultdict

# seats of the voivode and of the voivodeship assembly (1998 act)
CAPITALS = {"Wrocław", "Bydgoszcz", "Toruń", "Lublin", "Gorzów Wielkopolski", "Zielona Góra", "Łódź",
            "Kraków", "Opole", "Rzeszów", "Białystok", "Gdańsk", "Katowice", "Kielce", "Olsztyn",
            "Poznań", "Szczecin"}
# residents by gmina: all permanent stations (a city that is its own gmina), and town-area ones
whole, town, seat = defaultdict(int), defaultdict(int), defaultdict(int)
for r in csv.DictReader(open(sys.argv[2], encoding="utf-8-sig"), delimiter=";"):
    if r["Typ obwodu"] != "stały" or not r["TERYT gminy"]:
        continue
    g = r["TERYT gminy"].zfill(6)
    g = "146501" if g.startswith("1465") else g  # Warsaw's districts count for Warsaw
    n = int(r["Mieszkańcy"] or 0)
    whole[g] += n
    if r["Typ obszaru"] in ("miasto", "dzielnica w m.st. Warszawa"):
        town[g] += n
    seat[(g, r["Miejscowość"].strip())] += n

out, seen = [], set()
for f in json.load(open(sys.argv[1]))["features"]:
    p, (x, y) = f["properties"], f["geometry"]["coordinates"]
    name, code = " ".join(p["nazwaGlown"].split()), p["idGminy"]
    g, kind = code[:6], code[6]
    if (name, g) in seen:
        continue
    seen.add((name, g))
    # a town gmina (1) is the town; in an urban-rural gmina (3, 4) the town is its town stations
    pop = whole[g] if kind == "1" else town[g] or seat[(g, name)]
    if not pop:
        print(f"  no residents found: {name} ({code})")
        continue
    cap = 2 if name == "Warszawa" else 1 if name in CAPITALS and kind == "1" else 0
    out.append([name, g[:2], pop, round(x), round(y), cap])
out.sort(key=lambda c: -c[2])
caps = [c[0] for c in out if c[5]]
assert len(caps) == len(CAPITALS) + 1, sorted(set(CAPITALS) - set(caps))
open(sys.argv[3], "w").write(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
print(f"{len(out)} towns -> {sys.argv[3]}; largest: {', '.join(f'{c[0]} {c[2]:,}' for c in out[:6])}")
EOF
rm -rf "$TMP"
