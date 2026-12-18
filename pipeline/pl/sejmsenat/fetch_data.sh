#!/usr/bin/env bash
# Downloads the official results of a parliamentary election (Sejm and Senate) from the National
# Electoral Commission (PKW) into data/raw/pl/sejmsenat/<year>/ (not committed):
#   ./pipeline/pl/sejmsenat/fetch_data.sh 2023   (default)
#
# 2023 (October 15): https://sejmsenat2023.pkw.gov.pl/sejmsenat2023/pl/dane_w_arkuszach (the page
# lists its files with JavaScript; they are data/csv/<name>_csv.zip, last updated February 23, 2024)
#   okregi_sejm, okregi_senat                    the 41 Sejm and 100 Senate districts: what each holds
#   wykaz_list_sejm                              the lists in each Sejm district
#   kandydaci_sejm, kandydaci_senat              the candidates
#   wyniki_gl_na_listy_po_obwodach_sejm          every polling station's votes per list
#   wyniki_gl_na_kandydatow_po_obwodach_sejm     every polling station's votes per Sejm candidate
#   wyniki_gl_na_kandydatow_po_obwodach_senat    every polling station's votes per Senate candidate
#   protokoly_po_obwodach_sejm, _senat           every polling station's count (voters, ballots, ...)
#   obwody_glosowania                            the polling stations
#   wyniki_gl_na_listy_po_gminach_sejm, wyniki_gl_na_listy_po_okregach_sejm,
#   wyniki_gl_na_kandydatow_po_gminach_senat     PKW's own totals, to check our sums against
# About 13 MB in all.
#
# 2019 (October 13): https://sejmsenat2019.pkw.gov.pl/sejmsenat2019/pl/dane_w_arkuszach, the same
# kinds of files (data/csv/<name>_csv.zip), about 13 MB; no separate count files (protokoly): each
# polling station's count is in its results file, and candidates' results are "kand", not
# "kandydatow"
set -euo pipefail
cd "$(dirname "$0")/../../.."

YEAR=${1:-2023}
DIR=data/raw/pl/sejmsenat/$YEAR
UA="ElectionLens/0.1 (election results map, hobby project)"
get() {  # url, file: one request at a time, slowly; kept once downloaded
  if [ ! -f "$2" ]; then
    curl -sSfL -A "$UA" -o "$2" "$1"
    sleep 3
  fi
  unzip -o -q "$2" -d "$(dirname "$2")"
}
case $YEAR in
  2023)
    BASE=https://sejmsenat2023.pkw.gov.pl/sejmsenat2023/data/csv
    mkdir -p "$DIR"
    for f in okregi_sejm okregi_senat wykaz_list_sejm kandydaci_sejm kandydaci_senat \
             wyniki_gl_na_listy_po_obwodach_sejm wyniki_gl_na_kandydatow_po_obwodach_sejm \
             wyniki_gl_na_kandydatow_po_obwodach_senat protokoly_po_obwodach_sejm protokoly_po_obwodach_senat \
             obwody_glosowania wyniki_gl_na_listy_po_gminach_sejm wyniki_gl_na_listy_po_okregach_sejm \
             wyniki_gl_na_kandydatow_po_gminach_senat; do
      get "$BASE/${f}_csv.zip" "$DIR/$f.zip"
    done ;;
  2019)
    BASE=https://sejmsenat2019.pkw.gov.pl/sejmsenat2019/data/csv
    mkdir -p "$DIR"
    for f in okregi_sejm okregi_senat wykaz_list_sejm kandydaci_sejm kandydaci_senat obwody_glosowania \
             wyniki_gl_na_listy_po_obwodach_sejm wyniki_gl_na_kand_po_obwodach_sejm wyniki_gl_na_kand_po_obwodach_senat \
             wyniki_gl_na_listy_po_gminach_sejm wyniki_gl_na_listy_po_okregach_sejm wyniki_gl_na_kand_po_gminach_senat; do
      get "$BASE/${f}_csv.zip" "$DIR/$f.zip"
    done ;;
  *) echo "no PKW files known for $YEAR"; exit 1 ;;
esac
echo "PKW files ready in $DIR"
