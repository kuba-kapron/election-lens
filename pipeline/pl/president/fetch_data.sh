#!/usr/bin/env bash
# Downloads the official results of a presidential election from the National Electoral
# Commission (PKW) into data/raw/pl/president/<year>/ (not committed):
#   ./pipeline/pl/president/fetch_data.sh 2025   (default)
#   ./pipeline/pl/president/fetch_data.sh 2020
#
# 2025 (rounds on May 18 and June 1): https://prezydent2025.pkw.gov.pl/prezydent2025/pl/dane_w_arkuszach
#   protokoly_po_obwodach*   every polling station's count (32,143 per round): the results
#   obwody_glosowania*       the polling stations: address, type, border description
#   wyniki_*_po_gminach*     PKW's own totals by gmina, to check our sums against
#   kandydaci*               the candidates
# The file names carry the time of PKW's last update (1758650309 = September 23, 2025); if PKW
# publishes a newer version, take the names from the page above. About 5 MB in all.
#
# 2020 (rounds on June 28 and July 12): https://prezydent20200628.pkw.gov.pl/prezydent20200628/pl/dane_w_arkuszach
# (the page lists its files with JavaScript; they are data/1/csv/ and data/2/csv/<name>_csv.zip)
#   wyniki_gl_na_kand_po_obwodach   every polling station's count: the results
#   obwody_glosowania               the polling stations
#   wyniki_gl_na_kand_po_gminach    PKW's own totals by gmina, to check our sums against
#   kandydaci                       the candidates
# Each round in its own folder, 1/ and 2/. About 12 MB in all.
set -euo pipefail
cd "$(dirname "$0")/../../.."

YEAR=${1:-2025}
DIR=data/raw/pl/president/$YEAR
UA="ElectionLens/0.1 (election results map, hobby project)"
get() {  # url, file: one request at a time, slowly; kept once downloaded
  if [ ! -f "$2" ]; then
    curl -sSfL -A "$UA" -o "$2" "$1"
    sleep 3
  fi
  unzip -o -q "$2" -d "$(dirname "$2")"
}
case $YEAR in
  2025)
    BASE=https://prezydent2025.pkw.gov.pl/prezydent2025/data/csv
    VERSION=1758650309
    mkdir -p "$DIR"
    for f in protokoly_po_obwodach protokoly_po_obwodach_w_drugiej_turze \
             obwody_glosowania obwody_glosowania_w_drugiej_turze \
             wyniki_gl_na_kandydatow_po_gminach wyniki_gl_na_kandydatow_po_gminach_w_drugiej_turze \
             kandydaci kandydaci_w_drugiej_turze; do
      get "$BASE/${f}_csv.$VERSION.zip" "$DIR/$f.zip"
    done ;;
  2020)
    BASE=https://prezydent20200628.pkw.gov.pl/prezydent20200628/data
    for r in 1 2; do
      mkdir -p "$DIR/$r"
      for f in wyniki_gl_na_kand_po_obwodach obwody_glosowania wyniki_gl_na_kand_po_gminach kandydaci; do
        get "$BASE/$r/csv/${f}_csv.zip" "$DIR/$r/$f.zip"
      done
    done ;;
  *) echo "no PKW files known for $YEAR"; exit 1 ;;
esac
echo "PKW files ready in $DIR"
