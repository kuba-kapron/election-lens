// Poland's Senate (December 11, 2026): 100 districts, one seat each, most votes wins. The map by
// district (Winner | Margin), or by gmina; a selected district opens into its gminas (and, in
// Wrocław, Łódź and Kraków, the city's part in it). The panel: the seats for the whole country, a
// district's candidates; the Races card lists the districts, or a district's gminas.
// Since December 17, 2026 a race of lists as the Sejm (coalitions.js, lists.js): each committee a
// "list" (its candidates' votes added up), Coalitions to add them up, the Senate Pact on when the
// page opens (an alliance that stood as one: one joint candidate a district)
import { state } from "../state.js";
import { WIN_MARK, attr, fmtInt, pct, stepOf, keepTogether } from "../format.js";
import { candRowHtml, othersRow, panelCands, raceRow, shareBar, whoCell, fitName } from "../components.js";
import { badgeMarks } from "../map.js";
import { personRow } from "./components.js";
import { colors, committeeColor } from "./colors.js";
import { senate } from "./data.js";
import { WARSAW, committeeShort, placeName as gminaName } from "./names.js";
import { senDistrictOf, senLayer, senShown, senTargets } from "./map.js";
import { BINS } from "./president.js";
import { flagBox } from "../components.js";
import { site } from "../site.js";
import { RACES, apart, unitOfList, units } from "./coalitions.js";
import { codeIn, compareHistory, flipAt, flipFill, flipKeys, flipNote, flipPatterns, shiftFact, shiftFill, shiftLegend, shiftOn, shiftTip } from "./compare.js";
import { U, coalitionNotes, emptyWhy, leadFrom, leanSpan, logoGrid, nationSeats, nationWon, seatLeader, shareBins, single, unitSpectrum, unitsLegend, votesRows } from "./lists.js";

export const SENATE_YEARS = [2019, 2023];
const election = () => senate.elections[String(state.year)] ?? senate.elections["2023"];
// Shift (December 20, 2026): 2023 against 2019 (compare.js); in 2019, Margin
const cmapS = () => (shiftOn() ? "shift" : state.cmap === "margin" || state.cmap === "shift" ? "margin" : "winner");
// committees left to right as on the political spectrum (the seats bar, the legend); independents
// in the middle with the minor committees (null)
const SPECTRUM = ["lewica", "ko", "td", "kp", null, "bs", "pis", "konf"];

// The Senate as lists (December 17, 2026): each candidate's committee is a list; every independent
// (a voters' committee, "KOMITET WYBORCZY WYBORCÓW ...") one list, "Independents" (December 18, 2026),
// the pact's own and those it backed too (December 19, 2026, the owner: they are not a party; the
// pact puts them in its coalition one by one, and its district notes say whose they were)
const independent = c => (!c.committee || c.committee === "pakt") && (c.committee_name ?? "").startsWith("KOMITET WYBORCZY WYBORCÓW");
const ownList = c => (independent(c) ? "ind" : c.committee ?? "other");
// Independents one by one (December 19, 2026): the list's candidates are its members (coalitions.js);
// one taken apart is a list of its own, "ind~86-staron"
const MEMBER_LISTS = new Set(["ind"]);
const ascii = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase().replace(/[^a-z]+/g, "-");
const lastName = c => c.name.split(" ").slice(1).join(" ");
const memberCode = c => `${ownList(c)}~${c.district}-${ascii(lastName(c))}`;
const listCode = c => (MEMBER_LISTS.has(ownList(c)) && apart().includes(memberCode(c)) ? memberCode(c) : ownList(c));
function senateMembers() {
  const out = {};
  for (const c of election().candidates) {
    if (MEMBER_LISTS.has(ownList(c))) (out[ownList(c)] ??= []).push({ code: memberCode(c), name: c.name, short: lastName(c), note: `District ${c.district}`, won: c.won, votes: c.votes });
  }
  // a list of one has nothing to split; winners first, then by district (the owner, December 19, 2026)
  return Object.fromEntries(Object.entries(out).filter(([, m]) => m.length > 1).map(([k, m]) => [k, m.sort((a, b) => b.won - a.won || a.note.localeCompare(b.note, "en", { numeric: true }))]));
}
const EXTRA = {
  ind: { abbr: "Ind.", en: "Independents", pl: "Niezależni" },
  other: { abbr: null, en: "Other parties", pl: "Pozostałe partie", lean: "Other" },
};
const withExtra = {};  // a year's committees with Independents and Other parties
const asLists = new WeakMap();  // per election, then per set of members apart
function listElection() {
  const e = election(), key = apart().join(",");
  if (!asLists.has(e)) asLists.set(e, new Map());
  if (asLists.get(e).has(key)) return asLists.get(e).get(key);
  // every list, even one whose members are all apart (its row in the picker stays)
  const total = {}, people = {};
  for (const c of e.candidates) {
    total[ownList(c)] ??= 0;
    total[listCode(c)] = (total[listCode(c)] ?? 0) + c.votes;
    // a member apart: its name stands for its list ("Staroń"; the full name on hover)
    // and its picture is its list's ("Ind.", the pact's logo)
    if (listCode(c) !== ownList(c)) {
      people[listCode(c)] = { abbr: lastName(c), tile: EXTRA[ownList(c)].abbr, en: c.name, pl: c.name, lean: lastName(c) };
    }
  }
  const lists = Object.keys(total).sort((a, b) => total[b] - total[a]), at = Object.fromEntries(lists.map((k, i) => [k, i]));
  // a place's row by list: [eligible voters, valid ballots, valid votes, votes per list]
  const byList = (row, cands) => {
    const out = [row[0], row[1], row[2], ...lists.map(() => 0)];
    cands.forEach((ci, j) => { out[3 + at[listCode(e.candidates[ci])]] += row[3 + j]; });
    return out;
  };
  const districts = Object.fromEntries(Object.entries(e.districts).map(([d, x]) => {
    const won = lists.map(() => 0), winner = x.cands.find(ci => e.candidates[ci].won);
    if (winner != null) won[at[listCode(e.candidates[winner])]] = 1;
    return [d, { row: byList(x.row, x.cands), won, stood: [...new Set(x.cands.map(ci => at[listCode(e.candidates[ci])]))], seats: 1 }];
  }));
  const out = {
    // the pact's logo ("Pakt Senacki '23") for 2023's only
    date: e.date, lists, committees: { ...e.committees, ...EXTRA, ...people }, districts,
    national: [...e.national, ...lists.map(k => total[k])],
    units: Object.fromEntries(Object.entries(e.units).map(([id, u]) => [id, { d: u.d, row: byList(u.row, e.districts[u.d].cands) }])),
  };
  asLists.get(e).set(key, out);
  return out;
}
// the Senate Pact (build_senate.py, two sources each): 2023, KO, Third Way and the Left's candidates,
// its own independents and the two it backed informally (counted in its 66 seats by both sources);
// 2019, KO, the Polish Coalition and the Left's and four independents (50 seats). Its parties are
// those of its candidates in the year's data; its independents are in it one by one (taken out of
// Independents: coalitions.js members)
const hasPact = () => election().candidates.some(c => c.pact);
const pactLists = () => [...new Set(election().candidates.filter(c => c.pact && !independent(c)).map(ownList))];
const pactMembers = () => election().candidates.filter(c => c.pact && independent(c)).map(memberCode);
const pactAll = () => [...pactLists(), ...pactMembers()];
const pactLogo = () => (state.year === 2023 ? "senate-pact" : null);
RACES.senate = {
  election: listElection, members: senateMembers, memberNoun: { ind: "independents" }, spectrum: SPECTRUM, seats: 100, majority: 51, noun: "committees",
  get named() {
    return hasPact() ? [{ lists: pactAll(), name: "Senate Pact", lean: "Pact", logo: pactLogo(), real: true,
      title: `Pakt Senacki: the opposition's joint candidates, one a district (${election().pactParties} and independents)` }] : [];
  },
  get presets() { return hasPact() ? [{ id: "pact", label: "Senate Pact", title: "The pact's parties and independents as one", sets: [pactAll()] }] : []; },
  preset: () => (hasPact() ? "pact" : null),
  smallRows: () => Object.values(listElection().units).map(u => u.row),
  addedNote: "A coalition's votes and seats are its committees' added up: what each won on its own, not what one joint candidate would have won.",
  // comparing elections (compare.js): with every committee alone, Shift compares the pact's parties
  // with PiS
  years: SENATE_YEARS, rowOf: sel => listRowOf(sel), committeesOf: y => (withExtra[y] ??= { ...senate.elections[y].committees, ...EXTRA }),
  shiftSides: () => [pactLists(), ["pis"]],
  // a place's votes in election y for sets of lists of the election in view: each candidate then by
  // their committee as it stood then; the earlier pact's candidates with a set that has the whole pact
  // of the election in view (its parties and independents: the Senate Pact compared with the earlier one)
  votesIn(y, sel, sets) {
    const e = senate.elections[y], pact = hasPact() ? pactAll() : [];
    const withPact = sets.findIndex(cs => pact.length && pact.every(c => cs.includes(c)));
    const setOf = c => (c.pact && withPact >= 0 ? withPact : sets.findIndex(cs => cs.some(x => codeIn(x, y) === ownList(c))));
    const v = sets.map(() => 0);
    if (sel.type === "nation") {
      for (const c of e.candidates) { const k = setOf(c); if (k >= 0) v[k] += c.votes; }
      return { valid: e.national[2], v };
    }
    const d = senDistrictOf(sel), x = e.districts[d], row = sel.type === "district" ? x?.row : e.units[sel.id]?.row;
    if (!row || !row[2]) return null;
    x.cands.forEach((ci, j) => { const k = setOf(e.candidates[ci]); if (k >= 0) v[k] += row[3 + j]; });
    const w = x.cands.find(ci => e.candidates[ci].won);
    return { valid: row[2], v, won: sel.type === "district" && w != null ? setOf(e.candidates[w]) : null };
  },
  // what Shift compares with what: the pact with the earlier one; independents taken one by one with no one
  compareNotes(sets, y) {
    const pact = hasPact() ? pactAll() : [], e0 = senate.elections[y], out = [];
    if (pact.length && sets.some(cs => pact.every(c => cs.includes(c)))) out.push(`The Senate Pact is compared with the pact of ${y} (${e0.pactParties} and independents).`);
    if (sets.some(cs => cs.some(c => c.includes("~")) && !pact.every(c => cs.includes(c)))) out.push(`Independents taken out one by one are compared with no one in ${y}.`);
    return out;
  },
  // History: a district's winner in each election
  historyWho(y, sel) {
    if (sel.type !== "district") return null;
    const e = senate.elections[y], ci = e.districts[sel.id]?.cands.find(i => e.candidates[i].won);
    if (ci == null) return null;
    const c = e.candidates[ci], ks = { ...e.committees, ...EXTRA }, own = ownList(c);
    return whoCell(c.name, `(${committeeShort(own, ks[own]) ?? (site.lang === "pl" ? ks[own].pl : ks[own].en)})`);
  },
};
// a place's row by list, and its lead by unit (a committee, or a coalition)
function listRowOf(sel) {
  const e = listElection();
  if (sel.type === "nation") return e.national;
  if (sel.type === "district") return e.districts[sel.id]?.row;
  return e.units[sel.id]?.row;
}
const unitLead = sel => leadFrom(listRowOf(sel));
// whether a committee was on the ballot in a place (its district's ballot)
const stoodIn = (sel, i) => { const d = senDistrictOf(sel); return d ? listElection().districts[d].stood.includes(i) : true; };

// a candidate as the shared rows want it: the name, and the committee as a party tag ("(KO)",
// the full name on hover); a voters' committee or minor party has no tag, its name on hover
export function candOf(i) {
  const c = election().candidates[i], k = independent(c) ? null : listElection().committees[c.committee];
  // a minor committee without an abbreviation by its name: "(Polish Left)" (December 18, 2026)
  return { ...c, party: k ? { abbr: committeeShort(c.committee, k) ?? (site.lang === "pl" ? k.pl : k.en), en: k.en, pl: k.pl } : null, color: committeeColor(ownList(c)), noPhoto: true };
}
// a place's row: [eligible voters, valid ballots, valid votes, votes per candidate of its district]
// and those candidates (indices), for a district or a gmina (unit)
export function rowOf(sel) {
  const e = election();
  if (sel.type === "nation") return { row: e.national, cands: [] };
  const d = senDistrictOf(sel);
  if (!d) return null;
  return { row: sel.type === "district" ? e.districts[d].row : e.units[sel.id]?.row, cands: e.districts[d].cands };
}
// which candidate led here, by how much (share of valid votes) and in what order
export function leadOf(sel) {
  const r = rowOf(sel);
  if (!r || !r.row || !r.row[2] || !r.cands.length) return null;
  const v = r.row, order = r.cands.map((_, i) => i).sort((a, b) => v[3 + b] - v[3 + a]);
  return { v, order, cands: r.cands, lead: r.cands[order[0]], m: (v[3 + order[0]] - (v[3 + order[1]] ?? 0)) / v[2] };
}
export const districtLabel = d => `District ${d}`;
// a gmina, or a city's part in a district: "Wrocław (part in district 7)"
export function unitName(id) {
  if (id.length > 6) return `${gminaName({ type: "gmina", id: id.slice(0, 6) })} (part in district ${id.slice(7)})`;
  return gminaName({ type: "gmina", id });
}
export const senPlaceName = sel => (sel.type === "nation" ? "Poland" : sel.type === "district" ? districtLabel(sel.id) : unitName(sel.id));
// a district's largest places by voters: "Bolesławiec, Zgorzelec, Lubań"
const biggest = {};
export function districtPlaces(d, n = 3) {
  const k = `${state.year}|${d}`;
  if (!biggest[k]) {
    const e = election();
    biggest[k] = Object.entries(e.units).filter(([, u]) => u.d === d).sort((a, b) => b[1].row[0] - a[1].row[0])
      .slice(0, 3).map(([id]) => (id.length > 6 ? gminaName({ type: "gmina", id: id.slice(0, 6) })
        // Warsaw's districts by the city's name too: "Warsaw-Mokotów" (decided December 12, 2026)
        : id.startsWith(WARSAW) ? `${gminaName({ type: "powiat", id: WARSAW })}-${gminaName({ type: "gmina", id })}`
        : gminaName({ type: "gmina", id }).replace(/^Gmina /, "")));
  }
  return biggest[k].slice(0, n);
}
// a district's places in a line: "Around Bolesławiec, Zgorzelec, Lubań"; inside Warsaw (districts 42
// to 45) the city once, then its districts (December 17, 2026: "Warsaw-" three times was too long):
// "Warsaw: Mokotów, Ursynów, Wilanów"
export function placesLine(d, n = 3) {
  const ps = districtPlaces(d, n), city = `${gminaName({ type: "powiat", id: WARSAW })}-`;
  return ps.every(p => p.startsWith(city)) ? `${city.slice(0, -1)}: ${ps.map(p => p.slice(city.length)).join(", ")}` : `Around ${ps.join(", ")}`;
}
export const senParentName = sel => (sel.type === "unit" ? `${districtLabel(senDistrictOf(sel))}, Senate` : sel.type === "district" ? placesLine(sel.id) : "");

// Winner: a district in the color of the committee (or coalition) that won its seat; a gmina, of the
// one with the most votes there. Margin: the lead of one over the next
function fill(sel) {
  const l = unitLead(sel);
  if (!l) return colors.nodata;
  if (cmapS() === "shift") return shiftFill(sel);
  if (cmapS() === "winner" && sel.type === "district") {
    const k = seatLeader(sel.id);
    return k < 0 ? colors.other : flipAt(sel, k, true) ? flipFill(k) : U(k).color;
  }
  if (l.tie) return colors.other;
  const u = U(l.lead);
  if (single()) return u.ramp[stepOf(l.share, shareBins())];
  if (cmapS() === "margin") return u.ramp[stepOf(l.m, BINS)];
  return flipAt(sel, l.lead) ? flipFill(l.lead) : u.color;
}
// the place's first unit now, for flips: a district's seat, else the most votes
const nowUnit = sel => (sel.type === "district" ? seatLeader(sel.id) : (l => (l && !l.tie ? l.lead : -1))(unitLead(sel)));
const partyTitle = p => (site.lang === "pl" ? p.pl : p.en);
// an independent: "Independent" and the voters' committee's name (one the pact backed informally: so
// noted, December 19, 2026)
const indTitle = c => `Independent: ${c.committee_name}${c.pact === "backed" ? ", backed by the Senate Pact informally" : ""}`;
const tag = c => (c.party ? ` <span class="party-tag" title="${attr(partyTitle(c.party))}">(${c.party.abbr})</span>`
  // an independent as "(Ind.)", the abbreviation as for a party (December 18, 2026)
  : c.committee_name ? (independent(c) ? ` <span class="party-tag" title="${attr(indTitle(c))}">(Ind.)</span>`
    : ` <span class="party-tag" title="${attr(c.committee_name)}">(other)</span>`) : "");
// a candidate's affiliation: their coalition's name where coalitions are on ("(Senate Pact)", as the
// country's results; decided December 17, 2026), the committee on hover (switch coalitions off to
// see it); else the committee
function affil(c) {
  const u = U(unitOfList(listElection().lists.indexOf(listCode(c))));
  if (!u?.group) return tag(c);
  const committee = c.party ? partyTitle(c.party) : independent(c) ? indTitle(c) : c.committee_name;
  return ` <span class="party-tag" title="${attr(committee ?? "")}">(${u.label})</span>`;
}
// The hover box's rows (decided December 17, 2026): the race is between people, so each committee or
// coalition here by its candidate, last name and committee ("Zawiła (KO)"); by its own name where it
// has more than one candidate in the district (a coalition of two who ran, "Other candidates")
function personTipRows(sel, l) {
  // the candidates here, each on their own (independents too: December 18, 2026), a coalition with
  // several candidates here one row; by votes, the top three
  const e = election(), d = senDistrictOf(sel), cands = e.districts[d].cands, lists = listElection().lists;
  const v = sel.type === "district" ? e.districts[d].row : e.units[sel.id].row, us = units();
  const byUnit = {};
  cands.forEach((ci, k) => { const u = unitOfList(lists.indexOf(listCode(e.candidates[ci]))); if (u >= 0) (byUnit[u] ??= []).push(k); });
  const rows = [];
  for (const [u, ks] of Object.entries(byUnit)) {
    if (us[u].group && ks.length > 1) rows.push({ u: us[u], ks, votes: ks.reduce((a, k) => a + v[3 + k], 0) });
    else ks.forEach(k => rows.push({ u: us[u], ks: [k], votes: v[3 + k] }));
  }
  rows.sort((a, b) => b.votes - a.votes);
  return rows.slice(0, 3).map((x, j) => {
    const share = x.votes / v[2], w = j === 0 && !l.tie ? " is-winner" : "";
    const who = x.ks.length === 1 ? (() => { const c = candOf(cands[x.ks[0]]); return `${c.last ?? c.name.split(" ").slice(1).join(" ")}${affil(c)}`; })() : x.u.label;
    return `<span class="tip-name${w}">${who}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${x.u.color}"></span></span>`;
  }).join("");
}

export const senateView = {
  weight: "seat",
  targets: f => senTargets(f),
  redrawOnSelect: true,
  drawShapes() {
    flipPatterns();
    senLayer("units").attr("fill", f => fill({ type: "unit", id: f.properties.id }));
    senLayer("districts").attr("fill", f => fill({ type: "district", id: f.properties.id }));
  },
  tip(f, target) {
    const l = unitLead(target), name = senPlaceName(target);
    const where = target.type === "district" ? `<span class="tip-note">${senParentName(target)}</span>` : "";
    if (!l) return `<strong>${name}</strong>${where}<span class="tip-note">${emptyWhy(listRowOf(target), i => stoodIn(target, i))}</span>`;
    // the candidates here (or coalitions of several), then, with coalitions, a district's seat
    // winner where the first row is not them (a coalition's votes added up came first)
    const winner = target.type === "district" ? election().candidates[leadOf(target).lead] : null;
    const firstIsWinner = winner && U(l.order[0]).members.includes(listElection().lists.indexOf(listCode(winner)));
    const won = winner && !firstIsWinner ? (() => { const c = candOf(leadOf(target).lead); return `<span class="tip-note">Won by ${c.name}${affil(c)}</span>`; })() : "";
    const hint = target.type === "district" && senDistrictOf(state.sel) !== target.id ? `<span class="hint">Click to see its gminas</span>` : "";
    if (cmapS() === "shift") return `<strong>${name}</strong>${where}${shiftTip(target)}${hint}`;
    const flip = cmapS() === "winner" ? flipNote(flipAt(target, nowUnit(target), target.type === "district")) : "";
    return `<strong>${name}</strong>${where}<span class="tip-rows">${personTipRows(target, l)}</span>${single() ? "" : leanSpan(l, true)}${won}${flip}${hint}`;
  },
  panel() {
    const s = state.sel, e = election();
    const head = (where) => `<p class="kicker"><span>Senate</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${senPlaceName(s)}</h2><p class="where">${keepTogether(where)}</p>`;
    if (s.type === "nation") {
      // the seats (by default the Senate Pact's against PiS) and the votes, as the Sejm's (lists.js)
      const n = listElection().national;
      return head(`${state.year} · ${new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })} · 100 districts, one seat each`)
        + nationSeats(nationWon())
        + `<h3 class="sub">Votes</h3><div class="cand">${votesRows(n, nationWon(), true)}</div>`
        + `<p class="note">${[`${fmtInt(n[2])} valid votes`, `turnout ${pct(n[1] / n[0])}`, shiftFact(s)].filter(Boolean).join(" · ")}</p>`
        + `<p class="note">The candidate with the most votes in each district wins its seat. Votes abroad and on ships count in district 44 (central Warsaw).</p>`;
    }
    const l = leadOf(s);
    const where = s.type === "district" ? `${state.year} · ${senParentName(s)}` : `${state.year} · ${senParentName(s)}`;
    let html = head(where);
    if (!l) return html + `<p class="empty">No results for this place.</p>`;
    const v = l.v, total = v[2];
    // the candidates by coalition (decided December 17, 2026): each in their coalition's color, its
    // name in the grey line ("Senate Pact"); a coalition with several candidates here one row, their
    // votes added up and their names under it (as the hover box); committees switched off in Others
    const e2 = election(), lists = listElection().lists, us = units();
    const unitOfCand = k => unitOfList(lists.indexOf(listCode(e2.candidates[l.cands[k]])));
    const byUnit = {};
    l.cands.forEach((ci, k) => { const u = unitOfCand(k); if (u >= 0) (byUnit[u] ??= []).push(k); });
    const entries = [];
    for (const [u, ks] of Object.entries(byUnit)) {
      if (us[u].group && ks.length > 1) entries.push({ u: us[u], ks, votes: ks.reduce((a, k) => a + v[3 + k], 0) });
      else ks.forEach(k => entries.push({ u: us[u], ks: [k], votes: v[3 + k] }));
    }
    entries.sort((a, b) => b.votes - a.votes);
    const winnerK = s.type === "district" ? l.order[0] : -1;
    const { shown, more } = panelCands(entries.map((_, i) => i), entries.map(x => x.votes), total, { count: l.cands.length });
    const rest = total - shown.reduce((a, i) => a + entries[i].votes, 0);
    const ahead = entries.length > 1 ? entries[0].votes - entries[1].votes : 0;
    const rowsHtml = shown.map((i, j) => {
      const x = entries[i], won = x.ks.includes(winnerK);
      if (x.ks.length === 1) {
        const c = candOf(l.cands[x.ks[0]]);
        // a coalition's name, or "(independent)" for a voters' committee's candidate
        const tagHtml = x.u.group ? affil(c) : independent(c) ? tag(c) : undefined;
        return personRow({ ...c, tagHtml }, x.votes, total, won, j === 0 ? ahead : 0, x.u.color);
      }
      const share = x.votes / total, names = x.ks.map(k => { const c = candOf(l.cands[k]); return `${c.name}${tag(c)}`; }).join(", ");
      return candRowHtml({ pic: logoGrid(x.u), label: x.u.label, mark: won ? ` ${WIN_MARK}` : "", winner: won, big: pct(share), bar: shareBar(share, x.u.color),
        small: `${fmtInt(x.votes)} votes${j === 0 && ahead > 0 ? ` · <span class="lead" title="Margin over the runner-up">+${fmtInt(ahead)}</span>` : ""} · ${names}` });
    }).join("") + (rest > 0 ? othersRow(rest, total) : "") + more;
    const facts = [`${fmtInt(total)} valid votes`, `turnout ${pct(v[1] / v[0])}`, shiftFact(s)].filter(Boolean);
    html += `<div class="cand">${rowsHtml}</div><p class="note">${facts.join(" · ")}</p>`;
    // the Senate Pact in this district
    if (s.type === "district" && hasPact()) {
      const ds = l.cands.map(i => election().candidates[i]), p = ds.find(c => c.pact === "pact"), b = ds.find(c => c.pact === "backed");
      // 2019, districts 28 and 34: two of the pact's parties stood (no agreement)
      const twoOfIt = ds.filter(c => !c.pact && c.committee && c.committee !== "pakt" && pactLists().includes(c.committee));
      html += p ? `<p class="note">${p.name} was the Senate Pact's candidate, the opposition's one candidate here (${election().pactParties}).</p>`
        : b ? `<p class="note">The Senate Pact did not stand here: it backed ${b.name} informally.</p>`
        : twoOfIt.length > 1 ? `<p class="note">The Senate Pact's parties did not agree on one candidate here: ${twoOfIt.map(c => `${c.name} (${candOf(election().candidates.indexOf(c)).party?.abbr ?? ""})`).join(" and ")} both stood.</p>`
        : `<p class="note">The Senate Pact had no candidate here.</p>`;
    }
    if (s.type === "district" && s.id === "44") html += `<p class="note">With the votes cast abroad and on ships.</p>`;
    if (s.type === "unit" && s.id.length > 6) html += `<p class="note">${unitName(s.id).split(" (")[0]} is split between two Senate districts: this is its part in district ${s.id.slice(7)}.</p>`;
    return html;
  },
  yearResult(y) {
    const e = senate.elections[String(y)], seats = {};
    // independents as one, "Ind. 4" (the pact's too: December 19, 2026)
    for (const c of e.candidates) if (c.won) seats[ownList(c)] = (seats[ownList(c)] || 0) + 1;
    const top = Object.keys(seats).sort((a, b) => seats[b] - seats[a])[0], ks = { ...e.committees, ...EXTRA };
    return { party: top, color: committeeColor(top === "other" ? null : top), text: `${y}: ${Object.entries(seats).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${committeeShort(k, ks[k]) ?? "Others"} ${n}`).join(", ")}` };
  },
  roundRaces: () => [],
  headline: () => [`How Poland voted, <span class="nowrap">${state.year} Senate election</span>`,
    "All 100 Senate districts, down to every gmina. Click a district to see its gminas.",
    `Poland, ${state.year} Senate election · Election Lens`],
  // Winner: the committees whose candidates came first on screen; Margin: their lead, one row each
  // Winner: the committees (or coalitions) that won the districts on screen, or came first in the
  // gminas; Margin: their lead (lists.js, as the Sejm's)
  legend() {
    if (!units().length) return `<span>Every committee is off: tick one or more under Coalitions</span>`;
    const note = state.level === "gminas" || senDistrictOf(state.sel)
      ? `<span class="legend-note">Wrocław, Łódź and Kraków are split between two districts each. In Łódź, two small areas on the city's edge (polling areas 72 and 119) are drawn approximately, from the addresses on their streets.</span>` : "";
    const ls = senShown().map(p => {
      if (cmapS() === "winner" && p.type === "district") { const k = seatLeader(p.id); return k < 0 ? null : { lead: k, tie: false }; }
      return unitLead(p);
    }).filter(Boolean);
    // 2019: the pact's 50 seats (Polish Wikipedia's count); English Wikipedia's 51 adds Kwiatkowski
    const pact50 = state.year === 2019 && units().some(u => u.real)
      ? `<span class="legend-note">The pact's 50 seats are its own candidates' (Polish Wikipedia's count). English Wikipedia counts 51: with Krzysztof Kwiatkowski (district 24), who ran against the pact's candidate.</span>` : "";
    if (cmapS() === "shift") return shiftLegend() + coalitionNotes() + note;
    const flips = cmapS() === "winner" ? flipKeys(senShown().map(p => [p, nowUnit(p), p.type === "district"])) : "";
    return unitsLegend(ls, cmapS() === "margin", BINS) + flips + coalitionNotes() + pact50 + note;
  },
  // the Races card: the 100 districts, or a district's gminas (by name); no party column: the
  // lead ("KO+11.5") names the committee
  list(sel) {
    const e = election();
    if (sel.type === "unit") return null;
    const places = sel.type === "nation"
      ? Object.keys(e.districts).map(d => ({ type: "district", id: d }))
      : Object.entries(e.units).filter(([, u]) => u.d === sel.id).map(([id]) => ({ type: "unit", id }))
        .sort((a, b) => unitName(a.id).replace(/^Gmina /, "").localeCompare(unitName(b.id).replace(/^Gmina /, ""), "pl"));
    const items = places.map(k => {
      const l = leadOf(k);
      if (!l) return null;
      const c = candOf(l.lead), [a, b] = l.order;
      const what = k.type === "district" ? `<span title="${attr(senParentName(k))}">${k.id}. ${districtPlaces(k.id, 1)[0]}</span>` : `<span>${unitName(k.id).replace(/^Gmina /, "G. ")}</span>`;
      // the spectrum order: the leading committee's (or coalition's) place on it, then the lead
      const ul = unitLead(k);
      return { m: (ul?.m ?? ul?.share ?? 0) * (ul && unitSpectrum(U(ul.lead)) < SPECTRUM.indexOf(null) ? 1 : -1), html: raceRow(`data-go="${k.type}:${k.id}"`, what, whoCell(fitName(c)), "", leanSpan(ul, true)) };
    }).filter(Boolean);
    return { title: sel.type === "nation" ? "Senate districts" : `Gminas in ${districtLabel(sel.id)}`, items, cls: "places wide", first: sel.type === "nation" ? "1st–" : undefined };
  },
  spectrum: () => ["Left and KO first", "PiS and Konfederacja first"],
  mapSeats: () => false,
  seatsLabel: "",
  history: () => compareHistory(state.sel, senPlaceName(state.sel)),
  badges: () => badgeMarks([]),
};
