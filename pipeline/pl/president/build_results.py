"""Build web/data/pl/president.json: Poland's presidential elections (2020, 2025), both rounds, by
gmina (Warsaw by district), powiat, voivodeship and the whole country.

    ./pipeline/pl/president/fetch_data.sh 2025       # PKW's files -> data/raw/pl/president/2025/
    ./pipeline/pl/president/fetch_data.sh 2020       #             -> data/raw/pl/president/2020/
    uv run -m pipeline.pl.president.build_results

Source: the National Electoral Commission (PKW), every polling station's count, summed here to
each level. The national totals are PKW's official ones (kandydaci: each candidate's votes).
Polling stations abroad and on ships count in the national total only; they have no place on
the map. 2025: three stations abroad (Polish military bases in Irbil and Baghdad, Iraq, and At
Tiri, Lebanon) have no figures in the station files; their votes are in PKW's national totals,
so those are a little higher than the sum of the stations (checked below); 2020 has four such
stations (Iraq, Lebanon, Kosovo). 2020's postal votes (the pandemic) are in each station's count. Each year's files are
laid out a little differently: ELECTIONS says where everything is.

Output (stdlib only):
  {"elections": {"2025": {"rounds": [{"date", "cands": [i, ...], "national": row,
                                      "voivodeships": {id: row}, "powiats": {...}, "gminas": {...},
                                      "abroad": row, "ships": row}, ...],
                          "candidates": [{"name", "full", "ballot", "committee", "party"}]}},
   (party: {"abbr", "pl", "en", "backed"} or null: the party the candidate is a member of, as
   declared to PKW, else the party that backed them, backed: true; see PARTIES and BACKED)
   "names": {"voivodeships": {id: name}, "powiats": {...}, "gminas": {...}}}
  row = [eligible voters, valid ballots, valid votes, votes for each of the round's candidates]
  ids are TERYT codes as in web/data/pl/geo-2025.json: voivodeship 2 digits, powiat 4, gmina 6.
  Names are 2025's (built first); 2020's gminas all still exist. Two were split off since, on
  January 1, 2025 (Council of Ministers' regulations of October 1, 2024, Dz.U. 2024 poz. 1453 and
  1454): Szczawa from Kamienica, Grabówka from Supraśl, so in 2020 their votes are in those gminas.
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "raw" / "pl" / "president"
OUT = ROOT / "web" / "data" / "pl" / "president.json"

# each election's files (from fetch_data.sh): per round, the candidates, the stations' counts and
# PKW's own gmina table ({r}: the round's file name part), and the columns that hold the gmina code
ELECTIONS = {
    "2025": {"rounds": [("", "2025-05-18"), ("_w_drugiej_turze", "2025-06-01")],
             "cands": "kandydaci{r}", "stations": "protokoly_po_obwodach{r}", "table": "wyniki_gl_na_kandydatow_po_gminach{r}",
             "station_gmina": "Teryt Gminy", "table_gmina": "TERYT Gminy",
             # the three stations whose figures are missing; their votes stay in the national totals
             "missing": {"Irbil", "At Tiri", "Bagdad"}},
    "2020": {"rounds": [("1/", "2020-06-28"), ("2/", "2020-07-12")],
             "cands": "{r}kandydaci", "stations": "{r}wyniki_gl_na_kand_po_obwodach", "table": "{r}wyniki_gl_na_kand_po_gminach",
             "station_gmina": "Kod TERYT", "table_gmina": "Kod TERYT",
             # four military stations abroad, "-" in every column; their votes are in the national totals
             "missing": {"At-Taji", "Al Asad", "At Tiri", "Novo Selo"}},
}
# columns of the station files, by how they start (the full headers are long sentences)
ELIGIBLE = "Liczba wyborców uprawnionych do głosowania"
BALLOTS = "Liczba kart ważnych"
VALID = "Liczba głosów ważnych oddanych łącznie"
# at most this share of a candidate's votes may be outside the stations' sum (those stations)
MISSING_MAX = 0.0001
MEMBER = "członek partii politycznej: "  # PKW's membership column; else "nie należy do partii politycznej"
# every party a candidate belongs to or was backed by: PKW's name -> (abbreviation, English name),
# both from English Wikipedia (decided November 30, 2026: Polish abbreviations, names translated,
# as Wikipedia does). Names as the candidates ran: PO became Civic Coalition (KO) and FdR Free
# Republicans (WR) in October 2025; Wiosna merged into New Left in 2021
PARTIES = {
    "Platforma Obywatelska RP": ("PO", "Civic Platform"),                          # en.wikipedia.org/wiki/Civic_Platform
    "Prawo i Sprawiedliwość": ("PiS", "Law and Justice"),                           # en.wikipedia.org/wiki/Law_and_Justice
    "Nowa Lewica": ("NL", "New Left"),                                              # en.wikipedia.org/wiki/New_Left_(Poland)
    "Konfederacja Wolność i Niepodległość": ("KWiN", "Confederation Liberty and Independence"),  # en.wikipedia.org/wiki/Confederation_Liberty_and_Independence
    "Konfederacja Korony Polskiej": ("KKP", "Confederation of the Polish Crown"),   # en.wikipedia.org/wiki/Confederation_of_the_Polish_Crown
    "Polska 2050 Szymona Hołowni": ("PL2050", "Poland 2050"),                       # en.wikipedia.org/wiki/Poland_2050
    "Razem": ("Razem", "Together Party"),                                           # en.wikipedia.org/wiki/Left_Together
    "Federacja dla Rzeczypospolitej": ("FdR", "Federation for the Republic"),       # en.wikipedia.org/wiki/Federation_for_the_Republic ("formerly")
    "Bezpartyjni Samorządowcy - Łączy nas Polska": ("BS", "Nonpartisan Local Government Activists"),  # en.wikipedia.org/wiki/Nonpartisan_Local_Government_Activists
    "Wiosna Roberta Biedronia": ("Wiosna", "Spring"),                               # en.wikipedia.org/wiki/Spring_(political_party) (no abbreviation given)
    "Polskie Stronnictwo Ludowe": ("PSL", "Polish People's Party"),                 # en.wikipedia.org/wiki/Polish_People%27s_Party
    "Ruch Prawdziwa Europa - Europa Christi": ("RPE", "Real Europe Movement – Europa Christi"),  # en.wikipedia.org/wiki/Real_Europe_Movement
    "Unia Pracy": ("UP", "Labour Union"),                                           # en.wikipedia.org/wiki/Labour_Union_(Poland)
    "Kongres Nowej Prawicy": ("KNP", "Congress of the New Right"),                  # en.wikipedia.org/wiki/Congress_of_the_New_Right
}
# candidates who are not party members (PKW) but ran with a party's backing, which PKW does not
# record, by election: two sources each
BACKED = {"2025": {
    # pis.org.pl/rada-polityczna-prawa-i-sprawiedliwosci/ (the Political Council's unanimous
    # support, November 30, 2024); bankier.pl, from PAP, November 24, 2024: "Karol Nawrocki
    # będzie kandydatem na urząd prezydenta RP, którego poprze Prawo i Sprawiedliwość"
    "Karol Nawrocki": "Prawo i Sprawiedliwość",
    # tvn24.pl, December 15, 2024: chosen by the National Council of Nowa Lewica (she left Razem
    # in October 2024 and joined no party); lewica.org.pl/polityk/magdalena-biejat/: "Kandydatka
    # Lewicy w wyborach prezydenckich"
    "Magdalena Biejat": "Nowa Lewica",
}, "2020": {
    # rp.pl, February 15, 2020 (the convention): "kandydatura Andrzeja Dudy została poparta
    # jednomyślnie" by PiS's Political Council; rmf24.pl, the same day: "Rada Polityczna PiS,
    # która udzieliła poparcia kandydaturze Andrzeja Dudy ... jednomyślnie, przez aklamację"
    "Andrzej Duda": "Prawo i Sprawiedliwość",
}}


def read(year, name):
    with open(RAW / year / f"{name}_utf8.csv", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f, delimiter=";"))


def col(row, start):
    """The one column whose header starts with `start`."""
    keys = [k for k in row if k.startswith(start)]
    assert len(keys) == 1, (start, keys)
    return keys[0]


def party_of(year, name, membership):
    """The candidate's party for the page: membership as declared to PKW, else BACKED, else None."""
    backing = BACKED.get(year, {})
    if membership.startswith(MEMBER):
        assert name not in backing, f"{name} is a party member in {year}: remove them from BACKED"
        party, backed = membership[len(MEMBER):], False
    elif name in backing:
        party, backed = backing[name], True
    else:
        assert membership == "nie należy do partii politycznej", membership
        return None
    assert party in PARTIES, f"add {party!r} to PARTIES"
    abbr, en = PARTIES[party]
    return {"abbr": abbr, "pl": party, "en": en, "backed": backed}


def person(full):
    """'Rafał Kazimierz TRZASKOWSKI' -> 'Rafał Trzaskowski' (first name and surname, as the
    site shows people), plus the surname as PKW writes it in the station files' headers."""
    parts = full.split()
    surname = [p for p in parts if p.isupper() and len(p) > 1]
    first = [p for p in parts if p not in surname]
    return f"{first[0]} {' '.join(s.title() for s in surname)}", " ".join(surname)


def votes_col(row, full):
    """The column of a candidate's votes: their full name, in whichever order the file writes it
    ("TRZASKOWSKI Rafał Kazimierz" in 2025, "Rafał Kazimierz TRZASKOWSKI" in 2020)."""
    keys = [k for k in row if sorted(k.split()) == sorted(full.split())]
    assert len(keys) == 1, (full, keys)
    return keys[0]


def build(year, names):
    """One election: its rounds and candidates. Fills in names (the first year built wins)."""
    e = ELECTIONS[year]
    candidates, rounds = [], []
    index = {}  # PKW's full name -> position in candidates
    for r, date in e["rounds"]:
        official = read(year, e["cands"].format(r=r))
        cands = []
        for k in official:
            full = k["Nazwisko i imiona"] if "Nazwisko i imiona" in k else f"{k['Imiona']} {k['Nazwisko']}"
            name, _ = person(full)
            if full not in index:
                index[full] = len(candidates)
                ballot = k.get("Numer na karcie do głosowania") or k["Pozycja na karcie"]
                candidates.append({"name": name, "full": full, "ballot": int(ballot),
                                   "committee": k["Nazwa komitetu"], "party": party_of(year, name, k["Przynależność do partii"])})
            cands.append(index[full])
        stations = read(year, e["stations"].format(r=r))
        first = stations[0]
        vote_cols = [votes_col(first, candidates[i]["full"]) for i in cands]
        cols = [col(first, ELIGIBLE), col(first, BALLOTS), col(first, VALID)] + vote_cols

        levels = {"voivodeships": {}, "powiats": {}, "gminas": {}}
        abroad, ships = [0] * len(cols), [0] * len(cols)
        empty = []

        def add(row, values):
            for i, v in enumerate(values):
                row[i] += v

        for s in stations:
            if s[cols[-1]].strip() in ("", "-"):
                empty.append(s["Siedziba"])
                continue
            values = [int(s[c]) for c in cols]
            kind = s["Typ obszaru"]
            if kind == "zagranica":
                add(abroad, values)
            elif kind == "statek":
                add(ships, values)
            else:
                g = s[e["station_gmina"]].zfill(6)
                for level, key in (("voivodeships", g[:2]), ("powiats", g[:4]), ("gminas", g)):
                    add(levels[level].setdefault(key, [0] * len(cols)), values)
                names["gminas"].setdefault(g, s["Gmina"])
                names["powiats"].setdefault(g[:4], s["Powiat"])
                names["voivodeships"].setdefault(g[:2], s["Województwo"])

        # the only stations without figures are the known ones (2025: three military ones abroad)
        missing = e["missing"]
        assert len(empty) == len(missing) and all(any(m in x for m in missing) for x in empty), empty
        summed = [sum(r[i] for r in levels["voivodeships"].values()) + abroad[i] + ships[i] for i in range(len(cols))]
        # national: PKW's official votes; valid votes are their sum (every valid vote is for a
        # candidate). Eligible voters and ballots are the stations' sums (2025: without the three
        # military stations, a few hundred people in about 30 million)
        votes = [int(k["Liczba głosów"]) for k in official]
        national = summed[:2] + [sum(votes)] + votes
        for i, k in zip(cands, official):
            got, want = summed[3 + cands.index(i)], int(k["Liczba głosów"])
            assert 0 <= want - got <= MISSING_MAX * want, (candidates[i]["full"], got, want)
        # every gmina's sum matches PKW's own gmina table (where PKW gives one)
        for g in read(year, e["table"].format(r=r)):
            t = g[e["table_gmina"]].strip()
            if not t or t[:4] in ("1498", "1499"):
                continue  # abroad and ships
            row = levels["gminas"][t.zfill(6)]
            pkw = [int(g[votes_col(g, candidates[i]["full"])]) for i in cands]
            assert row[3:] == pkw, (t, row[3:], pkw)
        print(f"{year} round {len(rounds) + 1} ({date}): {len(stations):,} stations, {len(levels['gminas'])} gminas, "
              f"turnout {national[1] / national[0]:.2%}")
        for i, v in sorted(zip(cands, national[3:]), key=lambda x: -x[1]):
            print(f"  {candidates[i]['name']:28} {v:>11,}  {v / national[2]:6.2%}")
        rounds.append({"date": date, "cands": cands, "national": national, **levels, "abroad": abroad, "ships": ships})
    return {"rounds": rounds, "candidates": candidates}


def main():
    names = {"voivodeships": {}, "powiats": {}, "gminas": {}}
    elections = {year: build(year, names) for year in ("2025", "2020")}  # 2025 first: its names
    out = {"elections": dict(sorted(elections.items())),
           "names": {k: dict(sorted(v.items())) for k, v in names.items()}}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
