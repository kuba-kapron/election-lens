"""Poland's Sejm election results -> web/data/pl/sejm.json (stdlib only).

    uv run -m pipeline.pl.sejmsenat.build_sejm

From PKW's files (pipeline/pl/sejmsenat/fetch_data.sh): every polling station's votes per list
(wyniki_gl_na_listy_po_obwodach_sejm, with the station's count: voters, ballots, valid votes),
summed to each gmina (Warsaw: its 18 districts), powiat, voivodeship, Sejm district and the
country; the lists in each district and their seats (wykaz_list_sejm); the candidates, their
votes and who was elected (kandydaci_sejm). 460 seats in 41 districts, shared out in each district
among the lists past the threshold by the D'Hondt method.

Sejm districts are made of whole gminas (checked), so the gmina is the map's lowest level as for
the president. District 19 is the city of Warsaw; the votes abroad and on ships (424 stations
without a gmina) count there and in the country only. Two military
stations abroad (At Tiri, Lebanon; Al Asad, Iraq) have no figures in the station file: their votes
are in PKW's district table, which is used for district 19 (the gap must stay under 0.5%; 2019: six stations), so the
country's totals are PKW's.

Checks (the build stops when one fails):
  - every gmina's sum equals PKW's gmina table (wyniki_gl_na_listy_po_gminach_sejm), every
    district's PKW's district table (wyniki_gl_na_listy_po_okregach_sejm), list by list
  - the threshold (Electoral Code art. 196: 5% of the national valid votes for a party's or
    voters' committee, 8% for a coalition committee; art. 197: a national minority's committee
    may be exempt) gives the lists PKW lets into the share-out ("Udział w podziale mandatów")
  - D'Hondt (art. 232) on those lists gives PKW's seats in every district; 460 in all
  - the elected candidates ("Czy przyznano mandat") match each list's seats, and are the list's
    candidates with the most votes (art. 233), ties aside
  - every gmina is on the year's map (web/data/pl/geo-<year>.json)

Output, per year: {"date", "lists": [code, ...] (the national list order: list numbers 1, 2, ...;
the German Minority last), "committees": {code: {abbr, en, pl, coalition, minority}},
"national": row, "voivodeships", "powiats", "gminas": {id: row}, "districts": {"1": {"seats",
"seat" (the town of its electoral commission), "row", "stood" (the lists on its ballot), "won": [seats per list], "elected": [{name, full, list, votes, party, backed}]}}, "gminaDistrict": {gmina: district},
"passed": [codes of the lists in the share-out], "threshold":
{code: share of the national valid votes}}. A row is [eligible voters, valid ballots, valid
votes, votes per list...] as for the president, every row the same length (a list not standing
somewhere has 0 there).
"""
import json
from collections import defaultdict
from pathlib import Path

from .build_senate import COMMITTEES, COMMITTEES_2019, proper
from .pkw import gmina, table

ROOT = Path(__file__).resolve().parents[3]
ELECTIONS = {"2019": {"date": "2019-10-13"}, "2023": {"date": "2023-10-15"}}
# The Sejm adds the German Minority's committee (exempt from the threshold) and five minor ones to
# the Senate's list. English names as English Wikipedia's "2023 Polish parliamentary election" (its
# Sejm table, read December 12, 2026; its totals match these files: German Minority 25,778 votes,
# 0.12%), which gives these no abbreviation: the English name stands in for one (None). MN and
# PJJ, the abbreviations of their Polish names, are used at the owner's decision (December 12, 2026)
SEJM_COMMITTEES = dict(COMMITTEES)
SEJM_COMMITTEES["KOMITET WYBORCZY WYBORCÓW MNIEJSZOŚĆ NIEMIECKA"] = ("mn", "MN", "German Minority", "Mniejszość Niemiecka")
SEJM_COMMITTEES["KOMITET WYBORCZY POLSKA JEST JEDNA"] = ("pjj", "PJJ", "There is One Poland", "Polska Jest Jedna")
SEJM_COMMITTEES["KOMITET WYBORCZY WYBORCÓW RUCHU DOBROBYTU I POKOJU"] = ("rdp", None, "Prosperity and Peace Movement", "Ruch Dobrobytu i Pokoju")
SEJM_COMMITTEES["KOMITET WYBORCZY NORMALNY KRAJ"] = ("nk", None, "Normal Country", "Normalny Kraj")
SEJM_COMMITTEES["KOMITET WYBORCZY ANTYPARTIA"] = ("antypartia", None, "Anti-party", "Antypartia")
SEJM_COMMITTEES["KOMITET WYBORCZY RUCH NAPRAWY POLSKI"] = ("rnp", None, "Repair Poland Movement", "Ruch Naprawy Polski")
# 2019 (December 18, 2026): English names as English Wikipedia's "2019 Polish parliamentary
# election" (its Sejm table, read December 18, 2026: Law and Justice 8,051,935 votes, valid
# 18,470,710, turnout 61.74%; the build's sums must match); the Senate's committees plus the minor
# Sejm ones. The Left ran on the Democratic Left Alliance's (SLD) committee ("de jure carrying the
# SLD name"), the Polish Coalition on the Polish People's Party's (PSL): coded as the Left and as
# the Polish Coalition ("KP", the page's infobox), the names they campaigned under
SEJM_COMMITTEES_2019 = dict(COMMITTEES_2019)
SEJM_COMMITTEES_2019["KOMITET WYBORCZY WYBORCÓW MNIEJSZOŚĆ NIEMIECKA"] = ("mn", "MN", "German Minority", "Mniejszość Niemiecka")
SEJM_COMMITTEES_2019["KOMITET WYBORCZY SKUTECZNI PIOTRA LIROYA-MARCA"] = ("skuteczni", None, "Effective", "Skuteczni Piotra Liroya-Marca")
SEJM_COMMITTEES_2019["KOMITET WYBORCZY AKCJA ZAWIEDZIONYCH EMERYTÓW RENCISTÓW"] = ("azer", None, "Action of Disappointed Retirees and Pensioners", "Akcja Zawiedzionych Emerytów Rencistów")
SEJM_COMMITTEES_2019["KOMITET WYBORCZY PRAWICA"] = ("prawica", None, "Right Wing of the Republic", "Prawica")
BY_YEAR = {"2019": SEJM_COMMITTEES_2019, "2023": SEJM_COMMITTEES}
CHECK = {"2019": {"pis": 8051935, "valid": 18470710}}  # English Wikipedia's figures, above
MINORITY = {"mn"}
SEATS = 460
# Four districts whose commission sits outside them since 2019 are named by their seat before it
# (decided December 12, 2026, by the owner: three "Katowice" districts, Katowice in one, told
# readers little). Two sources: Polish Wikipedia's "Okręgi wyborcze do Sejmu Rzeczypospolitej
# Polskiej" (its table) and each district's article (29, 30, 32: "Gliwice (2011–2019)", "Rybnik
# (2011–2019)", "Sosnowiec (2011–2019)"; 12: the table only). District: (PKW's seat now, the name)
SEAT_BEFORE_2019 = {"12": ("Kraków", "Chrzanów"), "29": ("Katowice", "Gliwice"),
                    "30": ("Bielsko-Biała", "Rybnik"), "32": ("Katowice", "Sosnowiec")}
THRESHOLD, COALITION_THRESHOLD = 0.05, 0.08

ELIGIBLE = "Liczba wyborców uprawnionych do głosowania"
BALLOTS = "Liczba kart ważnych"
VALID = "Liczba głosów ważnych oddanych łącznie na wszystkie listy kandydatów"


def num(v):
    v = v.strip()
    return 0 if v in ("", "-") else int(v)


def dhondt(votes, seats):
    """seats for each list by D'Hondt; a tie for the last seat is reported (PKW: the list with more votes)"""
    won = [0] * len(votes)
    for _ in range(seats):
        best = max(range(len(votes)), key=lambda i: (votes[i] / (won[i] + 1), votes[i]))
        won[best] += 1
    return won


def build(year):
    raw = ROOT / f"data/raw/pl/sejmsenat/{year}"
    known_names = BY_YEAR[year]
    head, rows = table(raw, "wyniki_gl_na_listy_po_obwodach_sejm", station_numbers=True)
    # every committee, in the national list order (2023's file has them so; 2019's by name: the
    # list numbers in wykaz_list_sejm)
    _, lrows = table(raw, "wykaz_list_sejm")
    number = {r["Nazwa Komitetu"]: int(r["Nr listy"]) for r in lrows}
    names = sorted(head[head.index(VALID) + 1:], key=lambda n: number[n])
    codes = []
    for n in names:
        code = known_names.get(n, (None,))[0]
        assert code, n  # a committee not named above
        codes.append(code)
    committees = {}
    for n, code in zip(names, codes):
        known = known_names.get(n)
        committees[code] = {"abbr": known[1], "en": known[2], "pl": known[3], "name": n, "coalition": n.startswith("KOALICYJNY"),
                            "minority": code in MINORITY}
    width = 3 + len(names)
    levels = {k: defaultdict(lambda: [0] * width) for k in ("gminas", "powiats", "voivodeships", "districts")}
    missing, gmina_district = defaultdict(list), {}
    for r in rows:
        if r[ELIGIBLE].strip() in ("", "-"):  # a station without figures (in PKW's district total only)
            missing[r["Nr okręgu"]].append(r.get("Siedziba", r.get("Siedziba komisji", "")).split(",")[0])
            continue
        row = [num(r[ELIGIBLE]), num(r[BALLOTS]), num(r[VALID])] + [num(r[n]) for n in names]
        assert sum(row[3:]) == row[2], r.get("Nr komisji")
        d = r["Nr okręgu"]
        add = [levels["districts"][d]]
        g = gmina(r["TERYT Gminy"])
        if g:
            assert gmina_district.setdefault(g, d) == d, g  # whole gminas
            add += [levels["gminas"][g], levels["powiats"][g[:4]], levels["voivodeships"][g[:2]]]
        for target in add:
            target[:] = [a + b for a, b in zip(target, row)]

    # PKW's gmina and district tables, list by list
    for name, key, level in (("wyniki_gl_na_listy_po_gminach_sejm", "TERYT Gminy", "gminas"),
                             ("wyniki_gl_na_listy_po_okregach_sejm", "Nr okręgu", "districts")):
        _, trows = table(raw, name)
        seen = set()
        for r in trows:
            k = gmina(r[key]) if level == "gminas" else r[key]
            if level == "gminas" and not k:
                continue  # abroad, in the district table
            want = [num(r[ELIGIBLE]), num(r[BALLOTS]), num(r[VALID])] + [num(r[n]) for n in names]
            have = levels[level][k]
            if level == "districts" and missing[k] and have != want:
                # 2023: two stations (under 0.1% of any figure); 2019: more abroad (up to 0.13%): under 0.5%
                assert all(0 <= w - h <= 0.005 * w for h, w in zip(have, want)), (k, have, want)
                print(f"district {k}: {len(missing[k])} stations without figures ({', '.join(missing[k])}): PKW's district total used")
                have[:] = want
            assert have == want, (level, k, have, want)
            seen.add(k)
        assert seen == set(levels[level]), (level, set(levels[level]) ^ seen)

    national = [sum(r[i] for r in levels["districts"].values()) for i in range(width)]

    # the threshold, then D'Hondt in every district, against PKW's seats
    share = {code: national[3 + i] / national[2] for i, code in enumerate(codes)}
    passed = {code for code in codes if code in MINORITY or
              share[code] >= (COALITION_THRESHOLD if committees[code]["coalition"] else THRESHOLD)}
    seats, pkw_won, pkw_in = defaultdict(int), {}, defaultdict(set)
    for r in lrows:
        d, name, in_share, won = r["Nr okręgu"], r["Nazwa Komitetu"], r["Udział w podziale mandatów"] == "Tak", int(r["Liczba mandatów"])
        code = codes[names.index(name)]
        seats[d] += won
        pkw_won[(d, code)] = won
        if in_share:
            pkw_in[d].add(code)
    assert sum(seats.values()) == SEATS and len(seats) == 41
    for d in levels["districts"]:
        stood = {code for (dd, code) in pkw_won if dd == d}
        assert pkw_in[d] == passed & stood, (d, pkw_in[d], passed & stood)
    # each district's name: the town of its electoral commission ("Siedziba OKW"), as PKW and the
    # press name them ("okręg nr 7 Chełm"); two districts can share one (19 and 20: Warszawa)
    _, orows = table(raw, "okregi_sejm")
    seat_town = {r["Nr okręgu"]: r["Siedziba OKW"] for r in orows}
    for d, (now, before) in SEAT_BEFORE_2019.items():
        assert seat_town[d] in (now, before), (d, seat_town[d])  # 2019: already the town's own
        seat_town[d] = before
    assert set(seat_town) == set(levels["districts"]) and all(seat_town.values())
    districts = {}
    for d in sorted(levels["districts"], key=int):
        row = levels["districts"][d]
        votes = [row[3 + i] if codes[i] in passed else 0 for i in range(len(codes))]
        won = dhondt(votes, seats[d])
        assert won == [pkw_won.get((d, code), 0) for code in codes], (d, won)
        stood = sorted(codes.index(code) for (dd, code) in pkw_won if dd == d)  # the lists on its ballot
        districts[d] = {"seats": seats[d], "seat": seat_town[d], "row": row, "won": won, "stood": stood, "elected": []}

    # the elected: each list's most voted candidates
    _, crows = table(raw, "kandydaci_sejm")
    by_list = defaultdict(list)
    for r in crows:
        d, full, committee, party, support = r["Nr okręgu"], r["Nazwisko i imiona"], r["Nazwa komitetu"], r["Przynależność do partii"], r["Poparcie"]
        votes, won = int(r["Liczba głosów"]), r["Czy przyznano mandat"] == "Tak"
        li = names.index(committee)
        by_list[(d, li)].append((votes, won, full, party, support))
    for (d, li), cands in by_list.items():
        cands.sort(key=lambda c: -c[0])
        n = districts[d]["won"][li]
        elected = [c for c in cands if c[1]]
        assert len(elected) == n, (d, codes[li], len(elected), n)
        if n:
            assert min(c[0] for c in elected) >= max((c[0] for c in cands if not c[1]), default=0), (d, codes[li])
        for votes, _, full, party, support in elected:
            p = party.split(": ", 1)[1] if party.startswith("członek") else None
            backed = support.split(": ", 1)[-1] if support else None  # 2019: the party's name alone
            districts[d]["elected"].append({"name": proper(full), "full": full, "list": li, "votes": votes,
                                            "party": p, "backed": backed})
    for d in districts.values():
        d["elected"].sort(key=lambda e: (e["list"], -e["votes"]))
    assert sum(len(d["elected"]) for d in districts.values()) == SEATS

    # every gmina on the map
    geo = json.loads((ROOT / f"web/data/pl/geo-{year}.json").read_text())
    ids = {g["properties"]["id"] for g in geo["objects"]["gminas"]["geometries"]}
    assert set(levels["gminas"]) == ids, set(levels["gminas"]) ^ ids
    for code, want in CHECK.get(year, {}).items():
        have = national[2] if code == "valid" else national[3 + codes.index(code)]
        assert have == want, (year, code, have, want)
    return {"date": ELECTIONS[year]["date"], "lists": codes, "committees": committees, "national": national,
            "voivodeships": dict(levels["voivodeships"]), "powiats": dict(levels["powiats"]),
            "gminas": dict(levels["gminas"]), "districts": districts, "gminaDistrict": gmina_district,
            "threshold": {code: round(share[code], 6) for code in codes}, "passed": sorted(passed, key=codes.index)}


def main():
    out = ROOT / "web/data/pl/sejm.json"
    data = {"elections": {y: build(y) for y in ELECTIONS}}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    for y, e in data["elections"].items():
        seats = defaultdict(int)
        for d in e["districts"].values():
            for code, n in zip(e["lists"], d["won"]):
                seats[code] += n
        n = e["national"]
        shares = {c: f"{n[3 + i] / n[2]:.2%}" for i, c in enumerate(e["lists"])}
        print(f"{y}: seats {dict(sorted(((k, v) for k, v in seats.items() if v), key=lambda x: -x[1]))}, turnout {n[1] / n[0]:.2%}")
        print(f"  shares {shares}")
    print(f"Wrote {out.relative_to(ROOT)} ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
