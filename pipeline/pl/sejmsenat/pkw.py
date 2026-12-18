"""PKW's Sejm and Senate files, read the same way for every election (December 18, 2026).

PKW names its files and columns a little differently from one election to the next; this module
gives the builds one shape:

  table(raw, name)   the rows of one file as dicts, by the 2023 column names
                     (file: <name>_utf8.csv in 2023, <name>.csv in 2019)

Differences handled (2019 -> 2023):
  - column names: "Kod TERYT" (stations) -> "TERYT Gminy", "Okręg" / "Numer okręgu" -> "Nr okręgu",
    "Numer listy" / "Nr listy (po nadaniu)" -> "Nr listy", "Nazwa" (list) -> "Nazwa Komitetu",
    "Numer okręgu do Sejmu" / "do Senatu" -> "Okręg Sejm" / "Okręg Senat", "Numer" (a station's
    results) -> "Nr komisji"
  - a committee's column carries its registration number: "KOMITET WYBORCZY PRAWICA -
    ZPOW-601-20/19" -> "KOMITET WYBORCZY PRAWICA"
  - candidates: "Nazwisko" and "Imiona" -> "Nazwisko i imiona" ("Stanisław Adam ŻUK", as 2023)
  - votes abroad and on ships: TERYT 1499xx and 1498xx in 2019, none in 2023: gmina() gives ""
"""
import csv
import re

ALIASES = {
    "Kod TERYT": "TERYT Gminy", "TERYT gminy": "TERYT Gminy",
    "Okręg": "Nr okręgu", "Numer okręgu": "Nr okręgu",
    "Numer listy": "Nr listy", "Nr listy (po nadaniu)": "Nr listy",
    "Nazwa": "Nazwa Komitetu",
    "Numer okręgu do Sejmu": "Okręg Sejm", "Numer okręgu do Senatu": "Okręg Senat",
}
REG = re.compile(r" - ZPOW-\d+-\d+/\d+$")


def path(raw, name):
    for p in (raw / f"{name}_utf8.csv", raw / f"{name}.csv"):
        if p.exists():
            return p
    raise FileNotFoundError(raw / name)


def table(raw, name, station_numbers=False):
    """rows as dicts; station_numbers: a results file, whose "Numer" is the station's number"""
    with open(path(raw, name), encoding="utf-8-sig") as f:
        rows = list(csv.reader(f, delimiter=";"))
    head = [REG.sub("", h) for h in rows[0]]
    head = [ALIASES.get(h, h) if ALIASES.get(h, h) not in head else h for h in head]
    if station_numbers:
        head = ["Nr komisji" if h == "Numer" else h for h in head]
    out = []
    for r in rows[1:]:
        d = dict(zip(head, r))
        if "Nazwisko" in d and "Imiona" in d:
            d["Nazwisko i imiona"] = f"{d['Imiona']} {d['Nazwisko']}"
        out.append(d)
    return head, out


def gmina(teryt):
    """a station's gmina (6 digits), or "" for the votes abroad and on ships"""
    t = (teryt or "").strip()
    return "" if not t or t.startswith(("1499", "1498")) else t.zfill(6)


def num(v):
    v = (v or "").strip()
    return None if v in ("", "-") else int(v)
