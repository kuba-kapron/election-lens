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
import csv
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ELECTIONS = {"2023": {"date": "2023-10-15"}}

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


def read(path):
    with open(path, encoding="utf-8-sig") as f:
        rows = list(csv.reader(f, delimiter=";"))
    return rows[0], rows[1:]


def num(v):
    v = v.strip()
    return None if v in ("", "-") else int(v)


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
    _, crows = read(raw / "kandydaci_senat_utf8.csv")
    cands, by_district = [], defaultdict(list)
    for r in crows:
        d, pos, full, committee, party = r[0], int(r[1]), r[2], r[3], r[9]
        code = COMMITTEES.get(committee, (None,))[0]
        if code is None and "PAKT SENACKI" in committee:
            code = "pakt"  # a voters' committee of the pact ("KWW Wadim Tyszkiewicz – Pakt Senacki")
        pact = "pact" if code in PACT_PARTIES or code == "pakt" else "backed" if PACT_BACKED.get(d) == full else None
        cands.append({"name": proper(full), "full": full, "district": d, "ballot": pos, "committee": code, "pact": pact,
                      "committee_name": committee if code in (None, "pakt") else None,
                      "party": party.split(": ", 1)[1] if party.startswith("członek") else None,
                      "votes": int(r[11]), "won": r[13] == "Tak"})
        by_district[d].append(len(cands) - 1)
    for d in by_district:
        by_district[d].sort(key=lambda i: cands[i]["ballot"])

    # every station's count, and its votes per candidate (matched to the candidates by name)
    head, prow = read(raw / "protokoly_po_obwodach_senat_utf8.csv")
    col = {h: i for i, h in enumerate(head)}
    count = {}
    for r in prow:
        key = (r[col["TERYT Gminy"]].zfill(6) if r[col["TERYT Gminy"]] else "", r[col["Nr komisji"]], r[col["Nr okręgu"]])
        count[key] = [num(r[col["Liczba wyborców uprawnionych do głosowania"]]), num(r[col["Liczba kart ważnych"]]),
                      num(r[col["Liczba głosów ważnych oddanych łącznie na wszystkich kandydatów"]])]
    split = defaultdict(set)
    for (g, _, d) in count:
        if g:
            split[g].add(d)
    split = {g for g, ds in split.items() if len(ds) > 1}
    units, districts, summed, blank = {}, {}, defaultdict(int), defaultdict(int)
    for f in sorted((raw / "wyniki_gl_na_kandydatow_po_obwodach_senat_csv").glob("okreg_*_utf8.csv")):
        d = re.search(r"okreg_(\d+)", f.name).group(1)
        head, rows = read(f)
        order = by_district[d]
        idx = []
        for h in head[8:]:
            w = words(h.split(" - ")[0])
            hit = [i for i in order if words(cands[i]["full"]) == w]
            assert len(hit) == 1, (d, h)
            idx.append(order.index(hit[0]))
        drow = districts.setdefault(d, [0] * (3 + len(order)))
        for r in rows:
            g = r[2].zfill(6) if r[2] else ""
            c = count[(g, r[0], d)]
            votes = [num(v) for v in r[8:]]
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
            assert blank[c["district"]] and 0 < gap < 0.001 * c["votes"], (c["full"], c["votes"], summed[i])
            print(f"district {c['district']}: {c['name']} {gap} votes short in the stations ({blank[c['district']]} stations without figures): official total used")
            j = by_district[c["district"]].index(i)
            districts[c["district"]][3 + j] = c["votes"]
    for d, order in by_district.items():
        districts[d][2] = sum(districts[d][3:])
        win = max(order, key=lambda i: cands[i]["votes"])
        assert [i for i in order if cands[i]["won"]] == [win], d
    assert len(districts) == 100 and sum(c["won"] for c in cands) == 100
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
    committees = {code: {"abbr": a, "en": en, "pl": pl} for code, a, en, pl in COMMITTEES.values()}
    committees["pakt"] = {"abbr": "Pact", "en": "Senate Pact (independent)", "pl": "Pakt Senacki (niezależny)"}
    return {"date": ELECTIONS[year]["date"], "committees": committees, "candidates": cands,
            "districts": {d: {"cands": by_district[d], "row": districts[d]} for d in sorted(districts, key=int)},
            "units": units, "national": national}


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
