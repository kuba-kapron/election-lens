#!/usr/bin/env bash
# Builds web/data/pl/geo-<year>.json: Poland's map for elections held under that year's borders.
#
#   ./pipeline/pl/build_geo.sh 2025      # needs ./pipeline/pl/fetch_prg.sh 2025 first
#   ./pipeline/pl/build_geo.sh 2020      # needs 2020's gmina layer and 2025's package (below)
#   ./pipeline/pl/build_geo.sh 2023      # the same for 2023 (the Sejm and Senate election)
#   ./pipeline/pl/build_geo.sh 2019      # the same for 2019 (the Sejm and Senate election)
#
# Layers in the output TopoJSON (ids are PKW's TERYT codes, so results join without a table):
#   gminas        the 2,478 gminas outside Warsaw (6 digits: voivodeship, powiat, gmina) and
#                 Warsaw's 18 districts (146502-146519), which PKW reports in place of the city
#   powiats       dissolved from gminas (4 digits)
#   voivodeships  dissolved from gminas (2 digits)
# Source: Państwowy Rejestr Granic (GUGiK). The internal sea waters (the Szczecin and Vistula
# lagoons, Puck Bay, the inner Gulf of Gdańsk) belong to coastal gminas in PRG; they are cut out
# here (PRG's own polygon of them, from its special borders), so the map shows land only. Where the
# two sets of lines do not quite meet they leave slivers (one is 13.6 km long and 44 m wide, along
# the sea's closing line off Gdańsk): parts under 2,000 m² or under 60 m wide on average are
# dropped; islands and the spits stay (Jastarnia, the narrowest, averages 440 m), also the three
# artificial islands of dredged sand (two in the Szczecin Lagoon from the Świnoujście–Szczecin
# channel, 2022; Aestian Island in the Vistula Lagoon), even on the 2020 map, where they were still
# being built: the sea polygon is today's (kept as they are, November 30, 2026: too small to matter). Inland
# lakes stay part of their gminas. Projected to Poland's national grid (PUWG 1992,
# EPSG:2180) and simplified; powiats and voivodeships come from the simplified gminas, so their
# borders line up exactly. Needs mapshaper.
#
# 2023 (December 11, 2026): the same with 2023's gmina layer (63 MB read out of the 394 MB zip:
# pipeline/common/zip_members.py ... PRG_jednostki_administracyjne_2023.zip data/raw/pl/prg/2023
# A03_Granice_gmin.); legal borders as of January 1, 2023, the Sejm and Senate election's.
# 2019 (December 18, 2026): the same with 2019's gmina layer (85 MB read out of the zip:
# pipeline/common/zip_members.py ... PRG_jednostki_administracyjne_2019.zip data/raw/pl/prg/2019
# Gminy.); made September 25, 2019, the borders of the October 13, 2019 election.
# 2020: only the gmina layer of PRG's 2020 package is used, read out of the 393 MB zip on the
# server (63 MB: pipeline/common/zip_members.py ... PRG_jednostki_administracyjne_2020.zip
# data/raw/pl/prg/2020 Gminy.). It has no registry units, so Warsaw's districts come from 2025's
# package (unchanged since 2002), cut to 2020's outline of Warsaw (0.06 ha off 2025's).
set -euo pipefail
cd "$(dirname "$0")/../.."

YEAR=${1:?usage: build_geo.sh <year>}
SRC=data/raw/pl/prg/$YEAR/PRG_jednostki_administracyjne_$YEAR
GMINAS=$SRC/A03_Granice_gmin.shp
DISTRICTS=data/raw/pl/prg/2025/PRG_jednostki_administracyjne_2025/A05_Granice_jednostek_ewidnecyjnych.shp
[ "$YEAR" = 2020 ] && GMINAS=data/raw/pl/prg/2020/Gminy.shp
[ "$YEAR" = 2019 ] && GMINAS=data/raw/pl/prg/2019/Gminy.shp
[ "$YEAR" = 2023 ] && GMINAS=data/raw/pl/prg/2023/A03_Granice_gmin.shp
SEA=data/raw/pl/prg/special/W03_Morskie_wody_wewnetrzne.shp
OUT=web/data/pl/geo-$YEAR.json
TMP=$(mktemp -d)
mkdir -p web/data/pl

# the gminas, without Warsaw as a whole, and without the internal sea waters
mapshaper "$GMINAS" \
  -filter "JPT_KOD_JE.slice(0, 6) !== '146501'" \
  -erase "$SEA" \
  -each "id = JPT_KOD_JE.slice(0, 6)" \
  -filter-fields id \
  -o "$TMP/gminas.shp"
# Warsaw's districts (registry units 146502_8 ... 146519_8), cut to the year's outline of Warsaw
mapshaper "$GMINAS" -filter "JPT_KOD_JE.slice(0, 6) === '146501'" -o "$TMP/warsaw-outline.shp"
mapshaper "$DISTRICTS" \
  -filter "/^1465(0[2-9]|1[0-9])_8$/.test(JPT_KOD_JE)" \
  -clip "$TMP/warsaw-outline.shp" \
  -each "id = JPT_KOD_JE.slice(0, 6)" \
  -filter-fields id \
  -o "$TMP/warsaw.shp"

mapshaper -i "$TMP/gminas.shp" "$TMP/warsaw.shp" combine-files \
  -merge-layers name=gminas \
  -proj EPSG:2180 \
  -explode \
  -filter "this.area > 2000 && 2 * this.area / this.perimeter > 60" \
  -dissolve id \
  -simplify 4% keep-shapes \
  -clean \
  -each "pw = id.slice(0, 4), wj = id.slice(0, 2)" \
  -dissolve pw name=powiats + \
  -dissolve wj name=voivodeships target=gminas + \
  -each "id = pw" target=powiats \
  -each "id = wj" target=voivodeships \
  -filter-fields id target='*' \
  -o "$OUT" format=topojson quantization=100000 target='*'

rm -rf "$TMP"
echo "Wrote $OUT ($(du -h "$OUT" | cut -f1))"
