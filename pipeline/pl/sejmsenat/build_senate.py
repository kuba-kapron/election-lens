"""Poland's Senate election results -> web/data/pl/senate.json (stdlib only).

    uv run -m pipeline.pl.sejmsenat.build_senate

From PKW's files (pipeline/pl/sejmsenat/fetch_data.sh): every polling station's count
(protokoly_po_obwodach_senat: voters, ballots, valid votes) and its votes per candidate
(wyniki_gl_na_kandydatow_po_obwodach_senat, one file per district), summed to each gmina and
each district; the candidates and their official totals (kandydaci_senat). 100 districts, one
seat each, most votes wins.

Units, the map's lowest level: gminas (Warsaw: its 18 districts), except the three cities split
between two districts (Wrocław, Łódź, Kraków), which are two units each, "026401-7" (see
build_districts.py). Votes abroad and on ships count in district 44 (central Warsaw) only.

Checks (the build stops when one fails):
  - every station's district has its candidates; every candidate's summed votes equal PKW's
    official total, except where PKW lists stations without figures (district 44: two stations
    abroad), where the gap must stay under 0.1% and the official total is used for the district
  - exactly one winner per district, the one with the most votes; 100 seats
  - every unit is on the year's map (web/data/pl/districts-<year>.json and geo-<year>.json)

Output, per year: {"date", "committees": {code: {...}}, "candidates": [{name, full, district,
committee, party, votes, won}], "districts": {"1": {"cands": [candidate indices, ballot order],
"row": [...]}}, "units": {"020101": {"d": "1", "row": [...]}}, "national": [...]}.
A row is [eligible voters, valid ballots, valid votes, votes per district candidate...] (the
same as the president's, so turnout and shares work the same way); "national" sums the first
three only (the candidates differ by district).
"""
import json
import re
from collections import defaultdict
from pathlib import Path

from .pkw import gmina, num, table

ROOT = Path(__file__).resolve().parents[3]
ELECTIONS = {"2019": {"date": "2019-10-13"}, "2023": {"date": "2023-10-15"}}

# The committees with a party behind them, by PKW's name: a short code, the abbreviation and
# English name used on English Wikipedia's article on the 2023 election, and the Polish name.
# Every other committee is a voters' committee or a minor party: its own name, no abbreviation
COMMITTEES = {
    "KOMITET WYBORCZY PRAWO I SPRAWIEDLIWOŚĆ": ("pis", "PiS", "Law and Justice", "Prawo i Sprawiedliwość"),
    "KOALICYJNY KOMITET WYBORCZY KOALICJA OBYWATELSKA PO .N IPL ZIELONI": ("ko", "KO", "Civic Coalition", "Koalicja Obywatelska"),
    "KOALICYJNY KOMITET WYBORCZY TRZECIA DROGA POLSKA 2050 SZYMONA HOŁOWNI - POLSKIE STRONNICTWO LUDOWE": ("td", "TD", "Third Way", "Trzecia Droga"),
    "KOMITET WYBORCZY NOWA LEWICA": ("lewica", "Lewica", "The Left", "Lewica"),
    "KOMITET WYBORCZY KONFEDERACJA WOLNOŚĆ I NIEPODLEGŁOŚĆ": ("konf", "Konf.", "Confederation Liberty and Independence", "Konfederacja Wolność i Niepodległość"),
    "KOMITET WYBORCZY BEZPARTYJNI SAMORZĄDOWCY": ("bs", "BS", "Nonpartisan Local Government Activists", "Bezpartyjni Samorządowcy"),
}
# 2019 (December 18, 2026): English names as English Wikipedia's "2019 Polish parliamentary election"
# (Sejm and Senate tables); abbreviations as on the 2023 page, KP (Polish Coalition) from the 2019
# page's infobox. The Left ran on the SLD's committee and the Polish Coalition on the PSL's (the
# page's notes 10 and 7): coded "lewica" and "kp". BS ran as "Koalicja Bezpartyjni i Samorządowcy"
COMMITTEES_2019 = {
    "KOMITET WYBORCZY PRAWO I SPRAWIEDLIWOŚĆ": ("pis", "PiS", "Law and Justice", "Prawo i Sprawiedliwość"),
    "KOALICYJNY KOMITET WYBORCZY KOALICJA OBYWATELSKA PO .N IPL ZIELONI": ("ko", "KO", "Civic Coalition", "Koalicja Obywatelska"),
    "KOMITET WYBORCZY SOJUSZ LEWICY DEMOKRATYCZNEJ": ("lewica", "Lewica", "The Left", "Lewica"),
    "KOMITET WYBORCZY POLSKIE STRONNICTWO LUDOWE": ("kp", "KP", "Polish Coalition", "Koalicja Polska"),
    "KOMITET WYBORCZY KONFEDERACJA WOLNOŚĆ I NIEPODLEGŁOŚĆ": ("konf", "Konf.", "Confederation Liberty and Independence", "Konfederacja Wolność i Niepodległość"),
    "KOMITET WYBORCZY WYBORCÓW KOALICJA BEZPARTYJNI I SAMORZĄDOWCY": ("bs", "BS", "Nonpartisan Local Government Activists", "Bezpartyjni Samorządowcy"),
}
# The minor committees, each its own (December 18, 2026, the owner: not "other parties"): every
# party's committee, and the voters' committees English Wikipedia names in its Senate table (the
# rest of the voters' committees are independents, one candidate each). English names as those
# tables ("2019 ..." and "2023 Polish parliamentary election", Senate party breakdown), each matched
# by its national votes, which the build checks; MN and PJJ as on the Sejm page (the owner's
# decision, December 12, 2026). PKW's name: (code, abbreviation, English, Polish, votes)
MINOR = {
    "2019": {
        "KOMITET WYBORCZY POLSKA LEWICA": ("polska-lewica", None, "Polish Left", "Polska Lewica", 94988),
        "KOMITET WYBORCZY WYBORCÓW PRZYWRÓCIĆ PRAWO": ("przywrocic-prawo", None, "Restore the Law", "Przywrócić Prawo", 92006),
        "KOMITET WYBORCZY WYBORCÓW RUCHU „OBYWATELE RP”": ("obywatele-rp", None, "Movement \"Citizens RP\"", "Ruch „Obywatele RP”", 85720),
        "KOMITET WYBORCZY ŚLONZOKI RAZEM": ("slonzoki-razem", None, "Silesians Together", "Ślonzoki Razem", 50071),
        "KOMITET WYBORCZY WYBORCÓW MNIEJSZOŚĆ NIEMIECKA": ("mn", "MN", "German Minority", "Mniejszość Niemiecka", 49138),
        "KOMITET WYBORCZY WYBORCÓW KUKIZ15 DO SENATU": ("kukiz15", None, "Kukiz'15 to the Senate", "Kukiz'15 do Senatu", 46210),
        "KOMITET WYBORCZY WYBORCÓW LISTA MIROSŁAWA PIOTROWSKIEGO DO SENATU": ("piotrowski", None, "Mirosław Piotrowski to the Senate", "Lista Mirosława Piotrowskiego do Senatu", 33967),
        "KOMITET WYBORCZY WYBORCÓW RAZEM PODHALE SPISZ ORAWA": ("podhale", None, "Together Podhale Spisz Orawa", "Razem Podhale Spisz Orawa", 26273),
        "KOMITET WYBORCZY PRAWICA": ("prawica", None, "Right Wing of the Republic", "Prawica", 21943),
        "KOMITET WYBORCZY JEDNOŚĆ NARODU": ("jednosc-narodu", None, "Unity of the Nation", "Jedność Narodu", 18327),
        "KOMITET WYBORCZY NARODOWEGO ODRODZENIA POLSKI": ("nop", None, "National Rebirth of Poland", "Narodowe Odrodzenie Polski", 13859),
        "KOMITET WYBORCZY NORMALNY KRAJ": ("nk", None, "Normal Country", "Normalny Kraj", 13687),
        "KOMITET WYBORCZY SAMOOBRONA": ("samoobrona", None, "Self-Defence", "Samoobrona", 13510),
        "KOMITET WYBORCZY STRONNICTWO PRACY": ("stronnictwo-pracy", None, "Labour Party", "Stronnictwo Pracy", 11532),
        "KOMITET WYBORCZY ZWIĄZKU SŁOWIAŃSKIEGO": ("zwiazek-slowianski", None, "Slavic Union", "Związek Słowiański", 8469),
    },
    "2023": {
        "KOMITET WYBORCZY NOWA DEMOKRACJA - TAK": ("nowa-demokracja", None, "New Democracy - Yes", "Nowa Demokracja – Tak", 95691),
        "KOMITET WYBORCZY WYBORCÓW MIROSŁAWA PIASECKIEGO KANDYDATA NA SENATORA RZECZYPOSPOLITEJ POLSKIEJ": ("piasecki", None, "Mirosław Piasecki Candidate for Senator RP", "Mirosław Piasecki Kandydat na Senatora RP", 58102),
        "KOMITET WYBORCZY POLSKA JEST JEDNA": ("pjj", "PJJ", "There is One Poland", "Polska Jest Jedna", 55418),
        "KOMITET WYBORCZY ZJEDNOCZENIE CHRZEŚCIJAŃSKICH RODZIN": ("zchr", None, "Union of Christian Families", "Zjednoczenie Chrześcijańskich Rodzin", 51206),
        "KOMITET WYBORCZY ŚLONZOKI RAZEM": ("slonzoki-razem", None, "Silesians Together", "Ślonzoki Razem", 50274),
        "KOMITET WYBORCZY WOLNI I SOLIDARNI": ("wolni-i-solidarni", None, "Free and Solidary", "Wolni i Solidarni", 42956),
        "KOMITET WYBORCZY WYBORCÓW POROZUMIENIE OBYWATELSKIE": ("porozumienie-obywatelskie", None, "Civic Agreement", "Porozumienie Obywatelskie", 41592),
        "KOMITET WYBORCZY POLSKA 2050": ("polska-2050", None, "Polska 2050", "Polska 2050", 30763),
        "KOMITET WYBORCZY WYBORCÓW MNIEJSZOŚĆ NIEMIECKA": ("mn", "MN", "German Minority", "Mniejszość Niemiecka", 29390),
        "KOMITET WYBORCZY POLSKIEJ PARTII PIRATÓW": ("piraci", None, "Polish Pirate Party", "Polska Partia Piratów", 27286),
        "KOMITET WYBORCZY ZWIĄZKU SŁOWIAŃSKIEGO": ("zwiazek-slowianski", None, "Slavic Union", "Związek Słowiański", 25802),
        "KOMITET WYBORCZY WYBORCÓW RUCHU DOBROBYTU I POKOJU": ("rdp", None, "Prosperity and Peace Movement", "Ruch Dobrobytu i Pokoju", 20672),
        "KOMITET WYBORCZY RUCH NAPRAWY POLSKI": ("rnp", None, "Repair Poland Movement", "Ruch Naprawy Polski", 15236),
        "KOMITET WYBORCZY ZJEDNOCZENI": ("zjednoczeni", None, "United", "Zjednoczeni", 13422),
        "KOMITET WYBORCZY WOLNOŚCIOWCY": ("wolnosciowcy", None, "Wolnościowcy", "Wolnościowcy", 4053),
        "KOMITET WYBORCZY NORMALNY KRAJ": ("nk", None, "Normal Country", "Normalny Kraj", 2177),
    },
}
# Changed by hand (the owner, December 19, 2026: keep the general rules, decide a case by hand where it
# is reasonable): minor committees whose candidates count as independents. Each with its reason
AS_INDEPENDENTS = {
    "2023": {
        # a voters' committee in one man's name, two candidates (Piasecki, 92; Kobylarz, 66), neither in
        # a party (PKW's list): two independents under one banner, not a group like the others
        "KOMITET WYBORCZY WYBORCÓW MIROSŁAWA PIASECKIEGO KANDYDATA NA SENATORA RZECZYPOSPOLITEJ POLSKIEJ",
    },
}
BY_YEAR = {"2019": COMMITTEES_2019, "2023": COMMITTEES}
# English Wikipedia's 2019 Senate table (read December 18, 2026): seats by committee
CHECK_SEATS = {"2019": {"pis": 48, "ko": 43, "kp": 3, "lewica": 2, None: 4}}


# Pakt Senacki 2023 (decided December 11, 2026): the opposition's joint candidates, one per
# district. Not in PKW's files; from two sources: Polish Wikipedia's "Pakt senacki" (its 2023 table,
# district by district: 49 KO, 28 TD, 14 Lewica, 5 voters' committees named "Pakt Senacki", none
# in 18, 39 and 47) and English Wikipedia's "Senate Pact 2023" ("in each electoral district ...
# the constituent parties backed one common candidate"; 66 seats). The rule below rebuilds the
# table from PKW's committees, and the build checks it against those counts. In 18 and 39 the pact
# backed an independent informally by not standing against him (both sources): Józef Zając
# (won; the 66 seats count him) and Jan Maria Jackowski (lost). In 47 its candidate was not
# registered; "part of the opposition" backed Zbigniew Widelski (BS): not counted (Polish
# Wikipedia only). Shown as "pact" (a member) or "backed" (informally)
PACT_PARTIES = {"ko", "td", "lewica"}
PACT_BACKED = {"18": "Józef ZAJĄC", "39": "Jan Maria JACKOWSKI"}
PACT_COUNTS = {"ko": 49, "td": 28, "lewica": 14, "pakt": 5}
PACT_SEATS = 66

# Pakt Senacki 2019 (December 18, 2026): KO, the Polish Coalition (PSL's committee) and the Left
# (SLD's) not standing against each other. Polish Wikipedia's "Pakt senacki" (its 2019 table,
# district by district), English Wikipedia's "Senate Pact 2023" ("The first informal Senate pact was
# concluded before the parliamentary elections in 2019") and OKO.press's "Kto wygra Senat?"
# (September 24, 2019). Every KO, KP and Left candidate is the pact's, except where two of them stood
# (28: SLD and PSL; 34: KO and PSL; both sources, and PKW's list), so 72 KO, 14 KP and 6 Left (the
# table's counts); none in 37 (both). Its own independents, on their own committees, where two
# sources name them: Tyszkiewicz (22) and Dębniak (82) (the table; OKO.press: the remaining places
# of the agreed candidates), Gawłowski (100) (the table; OKO.press: KO did not stand against him),
# Bagieński (29) (the table; Dziennik Łódzki, "Wybory parlamentarne 2019. Kolejni kandydaci opozycji
# do Senatu z Łódzkiego": the opposition's candidate, as an independent; checked by the owner,
# December 19, 2026). The table also lists Masłowski (56), with no second source (czytajrzeszow.pl,
# August 28, 2019: his side hoped KO, the Left and PSL would not stand, "no official agreement"):
# left out (he lost: no seat changes). Seats: 50, the table's count for the pact's
# candidates (English Wikipedia's 51 adds Krzysztof Kwiatkowski, 24, who ran against the pact's
# Left candidate)
PACT_2019_PARTIES = {"ko", "kp", "lewica"}
PACT_2019_OWN = {"22": "Wadim TYSZKIEWICZ", "29": "Artur Jan BAGIEŃSKI", "82": "Marzena Magdalena DĘBNIAK",
                 "100": "Stanisław GAWŁOWSKI"}
PACT_2019_SINGLE_SOURCE = {"56": "Maciej Przemysław MASŁOWSKI"}  # not in the pact here
PACT_2019_COUNTS = {"ko": 72, "kp": 14, "lewica": 6, "pakt": 4}
PACT_2019_SEATS = 50


VALID = "Liczba głosów ważnych oddanych łącznie na wszystkich kandydatów"
COUNT = ["Liczba wyborców uprawnionych do głosowania", "Liczba kart ważnych", VALID]


def words(name):
    return frozenset(re.sub(r"[^\w ]", " ", name.lower()).split())


def proper(name):
    """"Kamil Sebastian BARCZYK" -> "Kamil Barczyk" (first given name and surname, as on the page)"""
    parts = name.split()
    sur = [p for p in parts if p.isupper() and len(p) > 1]
    given = [p for p in parts if p not in sur]
    cap = lambda w: "-".join(x[:1] + x[1:].lower() for x in w.split("-"))
    return " ".join(given[:1] + [cap(s) for s in sur])


def build(year):
    raw = ROOT / f"data/raw/pl/sejmsenat/{year}"
    known = BY_YEAR[year]
    has_pact = year in ("2019", "2023")
    _, crows = table(raw, "kandydaci_senat")
    cands, by_district = [], defaultdict(list)
    for r in crows:
        d, pos, full, committee, party = r["Nr okręgu"], int(r["Pozycja na liście"]), r["Nazwisko i imiona"], r["Nazwa komitetu"], r["Przynależność do partii"]
        code = known.get(committee, (None,))[0] or MINOR[year].get(committee, (None,))[0]
        if committee in AS_INDEPENDENTS.get(year, ()):
            code = None  # independents, by hand (its votes are still checked against English Wikipedia's)
        if year == "2023" and code is None and "PAKT SENACKI" in committee:
            code = "pakt"  # a voters' committee of the pact ("KWW Wadim Tyszkiewicz – Pakt Senacki")
        if year == "2019" and code is None and PACT_2019_OWN.get(d) == full:
            code = "pakt"  # the pact's independent on their own committee
        if year == "2023":
            pact = "pact" if code in PACT_PARTIES or code == "pakt" else "backed" if PACT_BACKED.get(d) == full else None
        else:
            pact = "pact" if code in PACT_2019_PARTIES or code == "pakt" else None  # two of them: undone below
        cands.append({"name": proper(full), "full": full, "district": d, "ballot": pos, "committee": code, "pact": pact,
                      "committee_name": committee if code in (None, "pakt") or committee in MINOR[year] else None,
                      "party": party.split(": ", 1)[1] if party.startswith("członek") else None,
                      "votes": int(r["Liczba głosów"]), "won": r["Czy przyznano mandat"] == "Tak"})
        by_district[d].append(len(cands) - 1)
    for d in by_district:
        by_district[d].sort(key=lambda i: cands[i]["ballot"])
        # 2019: where two of the pact's parties stood, neither was its candidate (28, 34)
        mine = [i for i in by_district[d] if cands[i]["pact"] == "pact"]
        if year == "2019" and len(mine) > 1:
            for i in mine:
                cands[i]["pact"] = None

    # every station's votes per candidate (matched to the candidates by name), and its count: in
    # its own row (2019), or in PKW's count file (2023, protokoly_po_obwodach_senat)
    files = {}
    for f in (raw / "wyniki_gl_na_kandydatow_po_obwodach_senat_csv").glob("okreg_*_utf8.csv"):
        files[re.search(r"okreg_(\d+)", f.name).group(1)] = f
    for f in raw.glob("wyniki_gl_na_kand_po_obwodach_senat_okr_*.csv"):
        files[re.search(r"okr_(\d+)", f.name).group(1)] = f
    count = {}
    if (raw / "protokoly_po_obwodach_senat_utf8.csv").exists():
        for r in table(raw, "protokoly_po_obwodach_senat")[1]:
            count[(gmina(r["TERYT Gminy"]), r["Nr komisji"], r["Nr okręgu"])] = [num(r[k]) for k in COUNT]
    stations = {}
    for d, f in files.items():
        head, rows = table(f.parent, f.name.removesuffix(".csv").removesuffix("_utf8"), station_numbers=True)
        stations[d] = (head, rows)
        for r in rows:
            if COUNT[0] in r:
                count[(gmina(r["TERYT Gminy"]), r["Nr komisji"], d)] = [num(r[k]) for k in COUNT]
    split = defaultdict(set)
    for (g, _, d) in count:
        if g:
            split[g].add(d)
    split = {g for g, ds in split.items() if len(ds) > 1}
    units, districts, summed, blank = {}, {}, defaultdict(int), defaultdict(int)
    for d in sorted(stations, key=int):
        head, rows = stations[d]
        order = by_district[d]
        # the candidates' columns: after the count (2019), or after the station's place (2023)
        cand_cols = head[head.index(VALID) + 1:] if VALID in head else head[8:]
        idx = []
        for h in cand_cols:
            w = words(h.split(" - ")[0])
            hit = [i for i in order if words(cands[i]["full"]) == w]
            assert len(hit) == 1, (d, h)
            idx.append(order.index(hit[0]))
        drow = districts.setdefault(d, [0] * (3 + len(order)))
        for r in rows:
            g = gmina(r["TERYT Gminy"])
            c = count[(g, r["Nr komisji"], d)]
            votes = [num(r[h]) for h in cand_cols]
            if None in votes or None in c:
                blank[d] += 1
                continue
            row = [0] * (3 + len(order))
            row[:3] = c
            for j, v in zip(idx, votes):
                row[3 + j] = v
                summed[order[j]] += v
            drow[:] = [a + b for a, b in zip(drow, row)]
            if g:  # abroad and ships: the district's total only
                u = f"{g}-{d}" if g in split else g
                urow = units.setdefault(u, {"d": d, "row": [0] * len(row)})["row"]
                urow[:] = [a + b for a, b in zip(urow, row)]
    # the summed votes against PKW's official totals
    for i, c in enumerate(cands):
        gap = c["votes"] - summed[i]
        if gap:
            # stations abroad without figures: in 2023 two (under 0.1% of a candidate's votes), in
            # 2019 six in district 44 (up to 0.31%, Marek Rudnicki): under 0.5%
            assert blank[c["district"]] and 0 < gap < 0.005 * c["votes"], (c["full"], c["votes"], summed[i])
            print(f"district {c['district']}: {c['name']} {gap} votes short in the stations ({blank[c['district']]} stations without figures): official total used")
            j = by_district[c["district"]].index(i)
            districts[c["district"]][3 + j] = c["votes"]
    for d, order in by_district.items():
        districts[d][2] = sum(districts[d][3:])
        win = max(order, key=lambda i: cands[i]["votes"])
        assert [i for i in order if cands[i]["won"]] == [win], d
    assert len(districts) == 100 and sum(c["won"] for c in cands) == 100
    # every party's committee is named (the rest are voters' committees: independents), and each minor
    # committee's national votes are English Wikipedia's
    for c in cands:
        assert c["committee"] or c["committee_name"].startswith("KOMITET WYBORCZY WYBORCÓW"), c["committee_name"]
    for name, (code, *_, votes) in MINOR[year].items():
        got = sum(c["votes"] for c in cands if c.get("committee_name") == name)
        assert got == votes, (year, name, got, votes)
    if year in CHECK_SEATS:
        seats = defaultdict(int)
        for c in cands:
            seats[c["committee"]] += c["won"]
        seats[None] += seats.pop("pakt", 0)  # Wikipedia's independents include the pact's own
        assert {k: v for k, v in seats.items() if v} == CHECK_SEATS[year], dict(seats)
    if year == "2023":
        check_pact(cands, districts)
    if year == "2019":
        counts = defaultdict(int)
        for c in cands:
            if c["pact"] == "pact":
                counts[c["committee"]] += 1
        assert dict(counts) == PACT_2019_COUNTS, dict(counts)
        assert {d for d in districts if not any(cands[i]["pact"] for i in by_district[d])} == {"28", "34", "37", "56"}
        assert sum(1 for c in cands if c["won"] and c["pact"]) == PACT_2019_SEATS
    # every unit on the map
    geo = json.loads((ROOT / f"web/data/pl/geo-{year}.json").read_text())
    parts = json.loads((ROOT / f"web/data/pl/districts-{year}.json").read_text())
    ids = {g["properties"]["id"] for g in geo["objects"]["gminas"]["geometries"]} - {p[:6] for p in split}
    ids |= {g["properties"]["id"] for g in parts["objects"]["parts"]["geometries"]}
    assert set(units) == ids, (set(units) ^ ids)
    for c in cands:
        if c["committee_name"] is None:
            del c["committee_name"]
        del c["ballot"]
    national = [sum(r[k] for r in districts.values()) for k in range(3)]
    committees = {code: {"abbr": a, "en": en, "pl": pl} for code, a, en, pl in known.values()}
    committees.update({code: {"abbr": a, "en": en, "pl": pl} for name, (code, a, en, pl, _) in MINOR[year].items()
                       if name not in AS_INDEPENDENTS.get(year, ())})
    if has_pact:
        committees["pakt"] = {"abbr": "Pact", "en": "Senate Pact (independent)", "pl": "Pakt Senacki (niezależny)"}
    pact_note = {"2019": "KO, the Polish Coalition and the Left", "2023": "KO, Third Way and the Left"}[year]
    return {"date": ELECTIONS[year]["date"], "committees": committees, "candidates": cands, "pactParties": pact_note,
            "districts": {d: {"cands": by_district[d], "row": districts[d]} for d in sorted(districts, key=int)},
            "units": units, "national": national}


def check_pact(cands, districts):
    # the pact: one member per district except 18, 39, 47 (and 36: no pact candidate either),
    # the counts of the Polish Wikipedia table, the 66 seats of both sources
    per = defaultdict(int)
    for c in cands:
        per[c["district"]] += c["pact"] == "pact"
    assert {d for d in districts if per[d] != 1} == {"18", "36", "39", "47"} and max(per.values()) == 1, per
    counts = defaultdict(int)
    for c in cands:
        if c["pact"] == "pact":
            counts[c["committee"]] += 1
    assert dict(counts) == PACT_COUNTS, dict(counts)
    assert sum(1 for c in cands if c["pact"] == "backed") == 2
    assert sum(1 for c in cands if c["won"] and c["pact"]) == PACT_SEATS


def main():
    out = ROOT / "web/data/pl/senate.json"
    data = {"elections": {y: build(y) for y in ELECTIONS}}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    for y, e in data["elections"].items():
        seats = defaultdict(int)
        for c in e["candidates"]:
            if c["won"]:
                seats[c["committee"] or "other"] += 1
        n = e["national"]
        print(f"{y}: {len(e['units'])} units, seats {dict(sorted(seats.items(), key=lambda x: -x[1]))}, turnout {n[1] / n[0]:.2%}")
    print(f"Wrote {out.relative_to(ROOT)} ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
