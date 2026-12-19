#!/usr/bin/env bash
# Downloads the Polish party logos the owner approved (December 11, 2026) from Wikimedia Commons
# into web/img/parties/pl/, unchanged, with their list in web/img/parties/pl/parties.json
# (credits and licenses: web/img/parties/pl/README.md):
#   ./pipeline/pl/photos/fetch_party_logos.sh
#
# Each file page was read for its license: the four from Commons are public domain as simple text
# logos ("PD-textlogo"; KO's page also lists CC BY-SA 4.0, so it is credited to its author too).
# PiS: on English Wikipedia only, tagged public domain (citing a Polish court ruling, II SAB/Wa
# 714/15) though also flagged for review as possibly non-free; used at the owner's decision
# (December 11, 2026). The Senate Pact's logo (English Wikipedia only, non-free, fair use): used at
# the owner's decision (December 11, 2026) for the pact's camp, traced to an SVG
# (pipeline/pl/photos/trace_pact_logo.py, needs potrace). Konfederacja's (English Wikipedia only,
# non-free, fair use; no free version on Commons or Polish Wikipedia): used at the owner's decision
# (December 12, 2026), unchanged. The Polish Coalition's (2019's list; English Wikipedia only,
# non-free, fair use; uploaded December 2021, so possibly its later logo): used at the owner's
# decision (December 18, 2026).
# One file every few seconds, from Commons' image server (robots.txt allows it).
#
# Every logo is shown in a square tile (decided December 11, 2026): KO's is its heart, cut from the
# logo (only the SVG's view box changes: ko-icon.svg); Lewica's its square version, redrawn as an
# SVG from its wordmark (pipeline/pl/photos/lewica_icon.py: lewica-icon.svg); Trzecia Droga's,
# PiS's and BS's fit the square as they are (TD's "#" alone was an unofficial mark: the full logo);
# Konfederacja's its crowned eagle, the official logo without the name under it (konf-icon.svg,
# decided December 12, 2026: the eagle alone is the party's widely known mark).
set -euo pipefail
cd "$(dirname "$0")/../../.."

OUT=web/img/parties/pl
UA="ElectionLens/0.1 (election results map, hobby project)"
mkdir -p "$OUT"
# committee code, Commons file name
LOGOS="ko Logo_Koalicja_Obywatelska_2023.svg
td Trzecia_Droga_logo2.svg
lewica Lewica_01.svg
bs Nonpartisan_Local_Government_Activists_Logo.png
pis en:Logo_of_the_Law_and_Justice.svg
pakt en:Logo_of_the_Senate_Pact_2023.png
konf en:Logo_of_the_Confederation_Liberty_and_Independence.svg
kp en:Polish_Coalition_logo.svg"
echo "{" > "$OUT/parties.json.part"
first=1
while read -r code name; do
  wiki=commons
  case $name in en:*) wiki=en; name=${name#en:} ;; esac  # a file on English Wikipedia only
  hash=$(printf '%s' "$name" | md5 -q)
  ext=${name##*.}
  file="$OUT/$code.$ext"
  if [ ! -f "$file" ]; then
    curl -sSfL -A "$UA" -o "$file" "https://upload.wikimedia.org/wikipedia/$wiki/${hash:0:1}/${hash:0:2}/$name"
    sleep 4
  fi
  show="$code.$ext"
  box=""
  case $code in
    ko) box="0 -23 381 381" ;;  # the heart, the first 381 x 335 of the 1250 x 335 logo
    konf) box="0 0 51.680305 41.5" ;;  # the crowned eagle, without the name under it (its top 41.5 of 53.4)
  esac
  if [ -n "$box" ]; then
    show="$code-icon.svg"
    # the new view box; the size dropped from the <svg> tag only (up to its first ">")
    sed -E "s/viewBox=\"[^\"]*\"/viewBox=\"$box\"/; /<svg/,/>/s/ (width|height)=\"[0-9.]+\"//g" "$file" > "$OUT/$show"
  fi
  [ "$code" = lewica ] && show="lewica-icon.svg"  # written by lewica_icon.py, below
  [ "$code" = pakt ] && { show="pakt.svg"; code="senate-pact"; }  # the camp's logo, traced below
  [ $first = 1 ] || echo "," >> "$OUT/parties.json.part"
  printf '  "%s": "%s"' "$code" "$show" >> "$OUT/parties.json.part"
  first=0
  echo "$code: $file ($(du -k "$file" | cut -f1) KB)"
done <<< "$LOGOS"
printf '\n}\n' >> "$OUT/parties.json.part"
mv "$OUT/parties.json.part" "$OUT/parties.json"
rm -f "$OUT/td-icon.svg"
uv run -m pipeline.pl.photos.lewica_icon
uv run -m pipeline.pl.photos.trace_pact_logo
