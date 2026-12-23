// Poland's Sejm (December 12, 2026): 460 seats in 41 districts, shared out in each district among
// the lists past the threshold (D'Hondt). Votes exist at every level, seats only by district. The
// map: Winner | Share by district, voivodeship, powiat or gmina; a selected district opens into its
// gminas. The panel: the seats for the country, a district's seats and elected MPs, a place's votes.
import { state } from "../state.js";
import { attr, fmtInt, keepTogether, pct, stepOf } from "../format.js";
import { flagBox, raceRow, whoCell } from "../components.js";
import { badgeMarks } from "../map.js";
import { site } from "../site.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { LEVELS, LEVEL_OF_TYPE, TYPE_OF_LEVEL, depth, partyLogos, sej, sejm } from "./data.js";
import { CITY_EN, WARSAW, committeeFull, committeeShort, hintFor, parentName, partyTile, placeName, shortName, sortName } from "./names.js";
import { soleDistrict, setSeatsOf, layer, sejKids, sejLeaf, sejLayer, sejParent, sejShown, sejTargets } from "./map.js";
import { BINS } from "./president.js";
import { RACES, SEJM_NAMED, SEJM_PRESETS, hasGroups, unitOfList, unitSums, units } from "./coalitions.js";
import { changesLegend, changesOn, seatChange, seatChangeNote, codeIn, compareHistory, flipAt, flipFill, flipKeys, flipNote, flipPatterns, shiftFact, shiftFill, shiftLegend, shiftOn, shiftTip } from "./compare.js";
import { U, bySeats, coalitionNotes, emptyWhy, leadFrom, leanSpan, listOf, logoPic, nationSeats, nationWon, natVotes, seatLeader, seatTiles, seatsBar, seatsLine, shareBins, single, spectrumIndex, tipRows, unitSpectrum, unitTiles, unitsLegend, votesRows } from "./lists.js";

export const SEJM_YEARS = [2019, 2023];
export const MAJORITY = 231;
const election = () => sejm.elections[String(state.year)] ?? sejm.elections["2023"];
// Winner | Margin (decided December 12, 2026, by the owner: Margin, though no two lists dominate,
// which would give Share by the site's rule; the default with the map by district)
// Winner by district shows the seats (decided December 12, 2026: in districts with many seats the
// list that came first says little): one dot per seat (map.js), each district lightly tinted by the
// list with the most seats there. Below the districts there are no seats: Winner is the list first
// Shift (December 20, 2026): 2023 against 2019 (compare.js); in 2019, Margin
const cmapS = () => (shiftOn() ? "shift" : state.cmap === "margin" || state.cmap === "shift" ? "margin" : state.level === "districts" ? "seats" : "winner");
// the seat dots: by unit left to right, each unit's lists left to right; a list switched off grey
// With "Since 2019" on (compare.js), a block's seats gained since 2019 are rings, the last of its dots
setSeatsOf(() => (cmapS() !== "seats" ? null : Object.entries(election().districts).map(([id, d]) => {
  const us = units(), key = i => { const k = unitOfList(i); return k < 0 ? [99, spectrumIndex(listOf(i).code)] : [unitSpectrum(us[k]), natVotes(i), k]; };
  const dots = d.won.map((n, i) => i).filter(i => d.won[i]).sort((a, b) => d3.ascending(key(a)[0], key(b)[0]) || d3.ascending(key(a)[2], key(b)[2]) || d3.ascending(key(a)[1], key(b)[1]))
    .flatMap(i => Array(d.won[i]).fill(null).map(() => ({ k: unitOfList(i), c: unitOfList(i) < 0 ? colors.other : us[unitOfList(i)].color })));
  const left = changesOn() ? seatChange({ type: "district", id })?.gained.slice() : null;
  if (left) for (let j = dots.length - 1; j >= 0; j--) if (dots[j].k >= 0 && left[dots[j].k] > 0) { dots[j].gained = true; left[dots[j].k]--; }
  return { id, dots };
})));
const byDistrict = () => state.level === "districts";
// lists left to right as on the political spectrum (the seats bar, the legend); minor ones in the middle
const SPECTRUM = ["lewica", "ko", "td", "kp", null, "bs", "mn", "pis", "konf"];
// the Sejm as a race of lists (coalitions.js, lists.js)
RACES.sejm = {
  election, spectrum: SPECTRUM, seats: 460, majority: MAJORITY, noun: "lists", named: SEJM_NAMED, presets: SEJM_PRESETS, preset: null,
  smallRows: () => Object.values(election().gminas),
  // comparing elections (compare.js): with every list alone, Shift compares the democratic
  // opposition with the right (the owner, December 20, 2026)
  years: SEJM_YEARS, rowOf: sel => rowOf(sel), committeesOf: y => sejm.elections[y].committees,
  shiftSides: () => SEJM_PRESETS.find(p => p.id === "k15").sets,
  // a place's votes in election y for sets of lists of the election in view (each list as it stood then)
  votesIn(y, sel, sets) {
    const e = sejm.elections[y], row = sel.type === "nation" ? e.national : sel.type === "district" ? e.districts[sel.id]?.row : e[LEVEL_OF_TYPE[sel.type]]?.[sel.id];
    if (!row || !row[2]) return null;
    const at = c => { const k = codeIn(c, y); return k ? e.lists.indexOf(k) : -1; };
    const sum = vals => sets.map(cs => cs.reduce((a, c) => { const i = at(c); return a + (i >= 0 ? vals[i] : 0); }, 0));
    // a district's seats too
    return { valid: row[2], v: sum(row.slice(3)), seats: sel.type === "district" ? sum(e.districts[sel.id].won) : null };
  },
  addedNote: "A coalition's votes and seats are its lists' added up: not a new count of seats, which would need to know how their voters would vote for a joint list.",
};

// a place's row: [eligible voters, valid ballots, valid votes, votes per list (the national order)]
export function rowOf(sel) {
  const e = election();
  if (sel.type === "nation") return e.national;
  if (sel.type === "district") return e.districts[sel.id]?.row;
  return e[LEVEL_OF_TYPE[sel.type]]?.[sel.id];
}
export const leadOf = sel => leadFrom(rowOf(sel));
// whether a list was on the ballot in a place: a district's own ballot; a gmina's district's; a powiat
// or voivodeship, any of its districts' (the country: anywhere)
const districtsIn = {};
export function stoodIn(sel, i) {
  const e = election();
  if (sel.type === "nation") return true;
  if (sel.type === "district") return e.districts[sel.id].stood.includes(i);
  if (sel.type === "gmina") return e.districts[e.gminaDistrict[sel.id]]?.stood.includes(i) ?? false;
  const k = `${state.year}|${sel.id}`;
  districtsIn[k] ??= [...new Set(Object.entries(e.gminaDistrict).filter(([g]) => g.startsWith(sel.id)).map(([, d]) => d))];
  return districtsIn[k].some(d => e.districts[d].stood.includes(i));
}
export const districtLabel = d => `District ${d}`;
// a district's largest places by voters: "Kraków, Gmina Zabierzów"
const biggest = {};
export function districtPlaces(d, n = 3) {
  const k = `${state.year}|${d}`;
  if (!biggest[k]) {
    const e = election();
    biggest[k] = Object.entries(e.gminaDistrict).filter(([, x]) => x === d).sort((a, b) => e.gminas[b[0]][0] - e.gminas[a[0]][0])
      .slice(0, 3).map(([id]) => placeName({ type: "gmina", id }).replace(/^Gmina /, ""));
  }
  return biggest[k].slice(0, n);
}
export { sejParent };
// a district's name: the town of its electoral commission, as PKW and the press name it (decided
// December 12, 2026): "7. Chełm"; in English a city with an English name translated ("Warsaw").
// Four districts whose commission sits outside them go by their seat before 2019 (Chrzanów,
// Gliwice, Rybnik, Sosnowiec: build_sejm.py). A town with more than one district gets I, II in the
// districts' order, as English Wikipedia names them: 19 Warsaw I (the city), 20 Warsaw II (around it)
const ROMAN = ["I", "II", "III", "IV", "V"];
export function districtName(d) {
  const ds = election().districts, town = ds[d].seat, same = Object.keys(ds).filter(k => ds[k].seat === town).sort((a, b) => a - b);
  const name = CITY_EN[town] ?? town;
  return same.length > 1 ? `${name} ${ROMAN[same.indexOf(d)]}` : name;
}
export const sejPlaceName = sel => (sel.type === "district" ? `${districtLabel(sel.id)}, ${districtName(sel.id)}` : placeName(sel));
export function sejParentName(sel) {
  // district 19 is the city of Warsaw (its 18 districts), with the votes abroad and on ships
  if (sel.type === "district") {
    if (sel.id === "19") return "The city of Warsaw, abroad and ships";
    const v = soleDistrict(Object.entries(sej.gminaDistrict).find(([, d]) => d === sel.id)[0].slice(0, 2)) === sel.id
      ? Object.entries(sej.gminaDistrict).find(([, d]) => d === sel.id)[0].slice(0, 2) : null;
    return v ? `All of ${placeName({ type: "voivodeship", id: v })}` : `Around ${districtPlaces(sel.id).join(", ")}`;  // a voivodeship that is one district
  }
  // the places above it: "Powiat krakowski, District 13, Kraków II, Lesser Poland"
  const up = [];
  for (let p = sejParent(sel); p.type !== "nation"; p = sejParent(p)) up.push(sejPlaceName(p));
  return up.join(" · ");
}

function fill(sel) {
  const l = leadOf(sel);
  if (!l) return colors.nodata;
  if (cmapS() === "shift") return shiftFill(sel);
  if (cmapS() === "seats") {
    const k = sel.type === "district" ? seatLeader(sel.id) : l.lead;
    if (k < 0) return colors.ramp.other[0];
    // "Since 2019" on: a district where another block had the most seats then, its tint striped
    const was = sel.type === "district" && changesOn() ? seatChange(sel)?.was : -1;
    return was >= 0 && was !== k ? `url(#flip-t-${k})` : U(k).ramp[0];
  }
  if (l.tie) return colors.other;
  const u = U(l.lead);
  if (single()) return u.ramp[stepOf(l.share, shareBins())];
  if (cmapS() === "margin") return u.ramp[stepOf(l.m, BINS)];
  return flipAt(sel, l.lead) ? flipFill(l.lead) : u.color;  // Winner below the districts: flips striped
}
const head = (sel, where) => `<p class="kicker"><span>Sejm</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${sejPlaceName(sel)}</h2><p class="where">${keepTogether(where)}</p>`;
const monthDay = iso => new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
export const sejmView = {
  weight: "split",  // a district's seats, shared out among the lists
  targets: f => sejTargets(f),
  redrawOnSelect: true,
  drawShapes() {
    flipPatterns();
    for (const l of LEVELS) layer(l).attr("fill", f => fill({ type: TYPE_OF_LEVEL[l], id: f.properties.id }));
    sejLayer().attr("fill", f => fill({ type: "district", id: f.properties.id }));
  },
  tip(f, target) {
    // a voivodeship that is one district, hovered as a voivodeship: its name, the district under it
    const asVoiv = target.type === "district" && f.properties.id.length === 2 && !sej.isDistrict.has(f);
    const l = leadOf(target), name = asVoiv ? placeName({ type: "voivodeship", id: f.properties.id }) : sejPlaceName(target);
    const where = target.type === "district" ? `<span class="tip-note">${asVoiv ? `${sejPlaceName(target)}: the whole voivodeship` : sejParentName(target)}</span>` : "";
    if (!l) return `<strong>${name}</strong>${where}<span class="tip-note">${emptyWhy(rowOf(target), i => stoodIn(target, i))}</span>`;
    const rows = tipRows(l);
    let extra = "";
    if (target.type === "district") {
      const d = election().districts[target.id];
      extra = `<span class="tip-note">${d.seats} seats: ${seatsLine(d.won, d.row)}</span>${seatChangeNote(target)}`;
    }
    // what a click opens: the place's districts, powiats or gminas (not one already open)
    const open = (() => { for (let p = state.sel; p.type !== "nation"; p = sejParent(p)) if (p.type === target.type && p.id === target.id) return true; return false; })();
    const kids = !open && !sejLeaf(target) ? sejKids(target) : [];
    const hint = kids.length ? `<span class="hint">Click to see its ${{ district: "districts", powiat: "powiats", gmina: "gminas" }[kids[0].type]}</span>` : "";
    if (cmapS() === "shift") return `<strong>${name}</strong>${where}${shiftTip(target)}${hint}`;
    const flip = cmapS() === "winner" && !l.tie ? flipNote(flipAt(target, l.lead)) : "";
    // one block on the map: its share is already in its row
    return `<strong>${name}</strong>${where}<span class="tip-rows">${rows}</span>${single() ? "" : leanSpan(l)}${extra}${flip}${hint}`;
  },
  panel() {
    const s = state.sel, e = election(), v0 = rowOf(s);
    const l = v0 && v0[2] ? { v: v0 } : null;
    if (s.type === "nation") {
      const won = nationWon(), v = e.national;
      return head(s, `${state.year} · ${monthDay(e.date)} · 460 seats in 41 districts`)
        + nationSeats(won)
        + `<h3 class="sub">Votes</h3><div class="cand">${votesRows(v, won, true)}</div>`
        + `<p class="note">${[`${fmtInt(v[2])} valid votes`, `turnout ${pct(v[1] / v[0])}`, shiftFact(s)].filter(Boolean).join(" · ")}</p>`
        + `<p class="note">Each district's seats are shared out among the lists with 5% of the national vote (8% for a coalition of parties; a national minority's list is exempt), in proportion to their votes there (D'Hondt). Votes abroad and on ships count in district 19 (Warsaw).</p>`;
    }
    const where = [state.year, sejParentName(s)].filter(Boolean).join(" · ");
    if (!l) return head(s, where) + `<p class="empty">No results for this place.</p>`;
    const v = l.v;
    if (s.type === "district") {
      const d = e.districts[s.id];
      return head(s, `${where} · ${d.seats} seats`) + (hasGroups() ? unitTiles(d.won, d.row) : seatTiles(d.won, d.row)) + seatsBar(d.won, d.seats)
        + `<h3 class="sub">Votes</h3><div class="cand">${votesRows(v, d.won)}</div>`
        + `<p class="note">${[`${fmtInt(v[2])} valid votes`, `turnout ${pct(v[1] / v[0])}`, shiftFact(s)].filter(Boolean).join(" · ")}</p>`
        + (s.id === "19" ? `<p class="note">The city of Warsaw, with the votes cast abroad and on ships.</p>` : "");
    }
    // a voivodeship, powiat or gmina: votes only (seats are shared out by district)
    return head(s, where) + `<div class="cand">${votesRows(v, null)}</div>`
      + `<p class="note">${[`${fmtInt(v[2])} valid votes`, `turnout ${pct(v[1] / v[0])}`, shiftFact(s)].filter(Boolean).join(" · ")}</p>`
      + (s.type === "gmina" ? `<p class="note">Part of ${districtLabel(sej.gminaDistrict[s.id])}, where the seats are shared out.</p>` : "");
  },
  yearResult(y) {
    const e = sejm.elections[String(y)], won = e.lists.map(() => 0);
    for (const d of Object.values(e.districts)) d.won.forEach((n, i) => { won[i] += n; });
    const order = bySeats(won, e.national);
    const label = i => committeeShort(e.lists[i], e.committees[e.lists[i]]) ?? e.committees[e.lists[i]].en;
    return { party: e.lists[order[0]], color: committeeColor(e.lists[order[0]]), text: `${y}: ${order.map(i => `${label(i)} ${won[i]}`).join(", ")}` };
  },
  // the elected MPs of the district in view (decided December 12, 2026): a card of their own under
  // the map and panel, above the gminas; list by list (most seats first), each MP by personal votes
  elected() {
    const s = state.sel;
    if (s.type !== "district") return "";
    const d = election().districts[s.id];
    const lists = bySeats(d.won, d.row);
    return `<div class="races-head"><h3>Elected in ${sejPlaceName(s)}</h3><span class="races-sub">${d.seats} seats</span></div>
      <div class="mps">${lists.map(i => {
        const c = listOf(i), people = d.elected.filter(p => p.list === i);
        return `<section><h4 title="${attr(c.title)}">${logoPic(c)}<span>${c.label}</span><b>${d.won[i]}</b></h4><ol>${people.map(p =>
          `<li><span>${p.name}</span><span class="mps-votes">${fmtInt(p.votes)}</span></li>`).join("")}</ol></section>`;
      }).join("")}</div>
      <p class="note">Each list's seats go to its candidates with the most votes; personal votes in the district.</p>`;
  },
  roundRaces: () => [],
  headline: () => [`How Poland voted, <span class="nowrap">${state.year} Sejm election</span>`,
    "Every list's votes from the whole country down to every gmina, and the seats in each of the 41 districts. Click a district to see its seats and who was elected.",
    `Poland, ${state.year} Sejm election · Election Lens`],
  // Winner: the lists that came first on screen; Margin: their lead, one row each
  legend() {
    const us = units(), note = coalitionNotes();
    if (!us.length) return `<span>Every list is off: tick one or more under Coalitions</span>`;
    if (cmapS() === "seats") {
      const won = nationWon(), seats = unitSums(won), dot = c => `<svg class="sw dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="${c}"/></svg>`;
      const off = won.some((n, i) => n && unitOfList(i) < 0);
      return us.map((u, k) => k).filter(k => seats[k]).sort((a, b) => unitSpectrum(us[a]) - unitSpectrum(us[b]))
        .map(k => `<span class="key">${dot(us[k].color)}${us[k].label}</span>`).join("") + (off ? `<span class="key">${dot(colors.other)}Lists switched off</span>` : "")
        + `<span>One dot per seat; each district lightly tinted by the ${hasGroups() ? "coalition or list" : "list"} with the most seats there</span>` + changesLegend() + note;
    }
    if (cmapS() === "shift") return shiftLegend() + note;
    const flips = cmapS() === "winner" ? flipKeys(sejShown().map(p => [p, leadOf(p)?.tie ? -1 : leadOf(p)?.lead])) : "";
    return unitsLegend(sejShown().map(s => leadOf(s)).filter(Boolean), cmapS() === "margin", BINS) + flips + note;
  },
  // the Races card: by district, the 41 districts (their seats as a small bar) or a district's
  // gminas; else the places at the map's level, as for the president
  list(sel) {
    const e = election();
    // the place's children on the map (one step down, or the map's level), as the map opens them
    if (sel.type !== "nation" && sejLeaf(sel)) return null;
    const places = sejKids(sel), type = places[0]?.type;
    if (!places.length) return null;
    if (type === "district") places.sort((a, b) => a.id - b.id);
    else places.sort((a, b) => sortName(a).localeCompare(sortName(b), "pl"));
    const kind = { voivodeship: "Voivodeships", district: "Sejm districts", powiat: "Powiats", gmina: "Gminas" }[type];
    const title = sel.type === "nation" ? kind : sel.type === "powiat" && sel.id === WARSAW ? "Districts in Warsaw" : `${kind} in ${sejPlaceName(sel)}`;
    const items = places.map(k => {
      const l = leadOf(k);
      if (!l) return null;
      const c = U(l.lead);
      const what = k.type === "district" ? `<span title="${attr(sejParentName(k))}">${k.id}. ${districtName(k.id)}</span>`
        : `<span title="${attr(`${placeName(k)}${sejParentName(k) ? `, ${sejParentName(k)}` : ""}`)}">${shortName(k)}</span>`;
      const seats = k.type === "district" ? `<span class="mini-seats" title="${attr(bySeats(e.districts[k.id].won, e.districts[k.id].row).map(i => `${listOf(i).label} ${e.districts[k.id].won[i]}`).join(" · "))}">${seatsBar(e.districts[k.id].won, e.districts[k.id].seats)}</span>` : "";
      // the spectrum order: the leader's place on it, then the lead
      return { m: (l.m ?? l.share) * (unitSpectrum(c) < 3 ? 1 : -1), html: raceRow(`data-go="${k.type}:${k.id}"`, what, l.tie ? "" : whoCell(c.forms ? `<span class="fit" data-forms="${attr(c.forms.join("|"))}">${c.label}</span>` : c.label), seats, leanSpan(l)) };
    }).filter(Boolean);
    // the 41 districts: their seat bars in a column of their own (the shared list lines them up)
    return { title, items, cls: "places wide", first: type === "district" ? "1st–" : undefined };
  },
  spectrum: () => ["Left and KO first", "PiS and Konfederacja first"],
  mapSeats: () => false,
  seatsLabel: "",
  history: () => compareHistory(state.sel, state.sel.type === "nation" ? "Poland" : sejPlaceName(state.sel)),
  badges: () => badgeMarks([]),
};
