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
are in PKW's district table, which is used for district 19 (the gap must stay under 0.1%), so the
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
import csv
import json
from collections import defaultdict
from pathlib import Path

from .build_senate import COMMITTEES, proper

ROOT = Path(__file__).resolve().parents[3]
ELECTIONS = {"2023": {"date": "2023-10-15"}}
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


def read(path):
    with open(path, encoding="utf-8-sig") as f:
        rows = list(csv.reader(f, delimiter=";"))
    return rows[0], rows[1:]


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
    head, rows = read(raw / "wyniki_gl_na_listy_po_obwodach_sejm_utf8.csv")
    col = {h: i for i, h in enumerate(head)}
    first = col[VALID] + 1
    names = head[first:]  # every committee, in the national list order
    codes = []
    for n in names:
        code = SEJM_COMMITTEES.get(n, (None,))[0]
        assert code, n  # a committee not named above
        codes.append(code)
    committees = {}
    for n, code in zip(names, codes):
        known = SEJM_COMMITTEES.get(n)
        committees[code] = {"abbr": known[1], "en": known[2], "pl": known[3], "name": n, "coalition": n.startswith("KOALICYJNY"),
                            "minority": code in MINORITY}
    width = 3 + len(names)
    levels = {k: defaultdict(lambda: [0] * width) for k in ("gminas", "powiats", "voivodeships", "districts")}
    missing, gmina_district = defaultdict(list), {}
    for r in rows:
        if not r[col[ELIGIBLE]].strip():  # a station without figures (in PKW's district total only)
            missing[r[col["Nr okręgu"]]].append(r[1].split(",")[0])
            continue
        row = [num(r[col[ELIGIBLE]]), num(r[col[BALLOTS]]), num(r[col[VALID]])] + [num(v) for v in r[first:]]
        assert sum(row[3:]) == row[2], r[:3]
        d = r[col["Nr okręgu"]]
        add = [levels["districts"][d]]
        g = r[col["TERYT Gminy"]].zfill(6) if r[col["TERYT Gminy"]] else ""
        if g:
            assert gmina_district.setdefault(g, d) == d, g  # whole gminas
            add += [levels["gminas"][g], levels["powiats"][g[:4]], levels["voivodeships"][g[:2]]]
        for target in add:
            target[:] = [a + b for a, b in zip(target, row)]

    # PKW's gmina and district tables, list by list
    for name, key, level in (("wyniki_gl_na_listy_po_gminach_sejm", "TERYT Gminy", "gminas"),
                             ("wyniki_gl_na_listy_po_okregach_sejm", "Nr okręgu", "districts")):
        h, trows = read(raw / f"{name}_utf8.csv")
        c = {x: i for i, x in enumerate(h)}
        seen = set()
        for r in trows:
            k = r[c[key]].zfill(6) if level == "gminas" else r[c[key]]
            if level == "gminas" and not r[c[key]]:
                continue  # abroad, in the district table
            want = [num(r[c[ELIGIBLE]]), num(r[c[BALLOTS]]), num(r[c[VALID]])] + [num(r[c[n]]) for n in names]
            have = levels[level][k]
            if level == "districts" and missing[k] and have != want:
                assert all(0 <= w - h <= 0.001 * w for h, w in zip(have, want)), (k, have, want)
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
    _, lrows = read(raw / "wykaz_list_sejm_utf8.csv")
    seats, pkw_won, pkw_in = defaultdict(int), {}, defaultdict(set)
    for r in lrows:
        d, name, in_share, won = r[0], r[2], r[6] == "Tak", int(r[7])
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
    _, orows = read(raw / "okregi_sejm_utf8.csv")
    seat_town = {r[0]: r[6] for r in orows}
    for d, (now, before) in SEAT_BEFORE_2019.items():
        assert seat_town[d] == now, (d, seat_town[d])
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
    _, crows = read(raw / "kandydaci_sejm_utf8.csv")
    by_list = defaultdict(list)
    for r in crows:
        d, full, committee, party, support, votes, won = r[0], r[3], r[4], r[10], r[11], int(r[12]), r[15] == "Tak"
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
            backed = support.split(": ", 1)[1] if support else None
            districts[d]["elected"].append({"name": proper(full), "full": full, "list": li, "votes": votes,
                                            "party": p, "backed": backed})
    for d in districts.values():
        d["elected"].sort(key=lambda e: (e["list"], -e["votes"]))
    assert sum(len(d["elected"]) for d in districts.values()) == SEATS

    # every gmina on the map
    geo = json.loads((ROOT / f"web/data/pl/geo-{year}.json").read_text())
    ids = {g["properties"]["id"] for g in geo["objects"]["gminas"]["geometries"]}
    assert set(levels["gminas"]) == ids, set(levels["gminas"]) ^ ids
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
