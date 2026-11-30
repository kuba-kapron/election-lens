// Poland's presidential elections (2020 and 2025, two rounds each): the map by voivodeship, powiat or gmina,
// colored by who led (Winner) or how strongly (Margin or Share, see shading); the panel, hover
// box, legend and lists.
import { state } from "../state.js";
import { attr, fmtInt, pct, points, stepOf } from "../format.js";
import { othersRow, panelCands, raceRow, scaleLegend, scaleRows } from "../components.js";
import { badgeMarks } from "../map.js";
import { headline, partyTag, personCell, personRow } from "./components.js";
import { colorOf, colors, rampOf } from "./colors.js";
import { LEVELS, LEVEL_OF_TYPE, TYPE_OF_LEVEL, depth, results } from "./data.js";
import { WARSAW, hintFor, parentName, placeName, shortName, sortName, surname } from "./names.js";
import { layer, listPlaces, shownPlaces, targetOf } from "./map.js";

export const BINS = [0.05, 0.15, 0.3, 0.5];  // lead over the runner-up, as in the US Margin map
export const SHARE_BINS = [0.3, 0.4, 0.5, 0.6];  // the winner's share of the vote
// the election in view (state.year; 2020 or 2025)
export const year = () => (String(state.year) in results.elections ? String(state.year) : "2025");
const election = () => results.elections[year()];
// "June 1", from a round's date
const monthDay = iso => new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
// the round in view: state.round is its index (null = the deciding one, round 2)
export const roundIndex = () => (state.round ?? election().rounds.length - 1);
export const round = () => election().rounds[roundIndex()];
// How the second coloring shades a place, the same across the map (decided November 30, 2026):
// by the lead over the runner-up where two candidates took nearly every vote ("margin"), else by
// the winner's share of the vote ("share": round 1, the top two had 61%). The top two's national
// share decides; SHADE_BY sets a round by hand where that rule picks wrong
export const TWO_SIDES = 0.9;
const SHADE_BY = {};  // round index -> "margin" | "share"
export function shading(i = roundIndex()) {
  if (SHADE_BY[i]) return SHADE_BY[i];
  const v = election().rounds[i].national, [a, b = 0] = v.slice(3).sort((x, y) => y - x);
  return (a + b) / v[2] >= TWO_SIDES ? "margin" : "share";
}
// a place's row in the round: [eligible voters, valid ballots, valid votes, votes per candidate]
export function row(sel, rd = round()) {
  return sel.type === "nation" ? rd.national : rd[LEVEL_OF_TYPE[sel.type]]?.[sel.id];
}
export const cand = (i, rd = round()) => election().candidates[rd.cands[i]];
// order of the round's candidates by votes here, and the leader's lead as a share of valid votes
export function lead(v) {
  if (!v || !v[2]) return null;
  const order = v.slice(3).map((x, i) => i).sort((a, b) => v[3 + b] - v[3 + a]);
  return { order, lead: order[0], m: (v[3 + order[0]] - v[3 + order[1]]) / v[2] };
}
// the two who went to round 2 (both rounds' lists and the spectrum use them), left to right as
// on the political spectrum (decided November 14, 2026, as the US puts Democrats on the left):
// Trzaskowski on the left, Nawrocki on the right
const LEFT_TO_RIGHT = ["Trzaskowski", "Nawrocki", "Duda"];  // Duda: round 2 of 2020
const pairIds = () => [...election().rounds[1].cands]
  .sort((a, b) => LEFT_TO_RIGHT.indexOf(surname(election().candidates[a])) - LEFT_TO_RIGHT.indexOf(surname(election().candidates[b])));
export const finalists = () => pairIds().map(c => election().candidates[c]);
// signed margin between the two finalists here: + for the one on the left (Trzaskowski)
export function spectrumMargin(v, rd = round()) {
  const [a, b] = pairIds().map(c => rd.cands.indexOf(c));
  return v && v[2] ? (v[3 + a] - v[3 + b]) / v[2] : null;
}

export function fill(sel) {
  const l = lead(row(sel));
  if (!l) return colors.nodata;
  const c = cand(l.lead), v = row(sel);
  if (state.cmap !== "margin") return colorOf(c);
  return shading() === "share" ? rampOf(c)[stepOf(v[3 + l.lead] / v[2], SHARE_BINS)] : rampOf(c)[stepOf(l.m, BINS)];
}
// "N+12.3" in the leader's color
export function leanSpan(v) {
  const l = lead(v);
  if (!l) return "";
  const c = cand(l.lead);
  return `<span class="mg" style="color:${colorOf(c)}">${surname(c)[0]}+${points(l.m * 100)}</span>`;
}

export const presidentView = {
  districts: false,
  shift: false,
  target: f => targetOf(f.properties.id),
  drawShapes() {
    for (const l of LEVELS) layer(l).attr("fill", f => fill({ type: TYPE_OF_LEVEL[l], id: f.properties.id }));
  },
  // the hover box: the place, the top two (with their parties) and their shares, the lead
  tip(f, target) {
    const v = row(target), l = lead(v);
    if (!l) return `<strong>${placeName(target)}</strong><span class="tip-note">No results</span>`;
    const rows = l.order.slice(0, 2).map(i => {
      const c = cand(i), share = v[3 + i] / v[2], w = i === l.lead ? " is-winner" : "";
      return `<span class="tip-name${w}">${surname(c)}${partyTag(c)}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${colorOf(c)}"></span></span>`;
    }).join("");
    const deeper = depth(target) < depth(state.sel) + 1 || target.type === "gmina" ? "" : hintFor(target);
    return `<strong>${placeName(target)}</strong><span class="tip-rows">${rows}</span>${leanSpan(v)}${deeper}`;
  },
  // the panel: everyone with at least 2% (and the top two), then Others, or every candidate
  // (panelCands); turnout in the grey line
  panel() {
    const s = state.sel, rd = round(), v = row(s), n = roundIndex() + 1;
    const where = s.type === "nation" ? "Whole country, abroad and ships included" : parentName(s);
    let html = headline(s, `${year()} · Round ${n}${where ? ` · ${where}` : ""}`);
    if (!v) return html + `<p class="empty">No results for this place.</p>`;
    const l = lead(v), total = v[2];
    const { shown, more } = panelCands(l.order, v.slice(3), total);
    const rest = total - shown.reduce((a, i) => a + v[3 + i], 0);
    // the whole country: the winner (✓) after the last round, those who advanced (→) after round 1
    const final = n === election().rounds.length && s.type === "nation";
    const next = s.type === "nation" && !final ? election().rounds[n].cands : [];
    const mark = (i, k) => (next.includes(rd.cands[i]) ? "second round" : final && k === 0);
    const rowsHtml = shown.map((i, k) => personRow(cand(i), v[3 + i], total, mark(i, k), k === 0 ? v[3 + l.order[0]] - v[3 + l.order[1]] : 0)).join("")
      + (rest > 0 ? othersRow(rest, total) : "") + more;
    const facts = [`${fmtInt(total)} valid votes`, `turnout ${pct(v[1] / v[0])}`];
    html += `<div class="cand">${rowsHtml}</div><p class="note">${facts.join(" · ")}</p>`;
    if (s.type === "nation" && n === 1) html += `<p class="note">No one won more than half the votes: the top two went to round 2 on ${monthDay(election().rounds[1].date)}.</p>`;
    if (s.type === "nation") html += `<p class="note">Abroad: ${fmtInt(rd.abroad[2])} valid votes; ships: ${fmtInt(rd.ships[2])}. They count in the national result only.</p>`;
    return html;
  },
  // the year ribbon: the winner of each year's deciding round
  yearResult(y) {
    const e = results.elections[y], rd = e.rounds[e.rounds.length - 1], v = rd.national, l = lead(v), c = e.candidates[rd.cands[l.lead]];
    return { party: c.name, text: `${y}: ${c.name} won round 2, ${pct(v[3 + l.lead] / v[2])}` };
  },
  roundRaces: () => [],
  // the round buttons' hover text: "June 28: 11 candidates", "July 12: the top two"
  rounds: () => election().rounds.map((rd, i) => `${monthDay(rd.date)}: ${i ? "the top two" : `${rd.cands.length} candidates`}`),
  redrawOnSelect: true,
  headline: () => [`How Poland voted, <span class="nowrap">${year()} presidential election</span>`,
    "Both rounds, from the whole country down to every gmina. Click a voivodeship to see its powiats, and a powiat to see its gminas.",
    `Poland, ${year()} presidential election · Election Lens`],
  // the legend: who came first where (Winner: the names, the election is over); the lead in
  // points: the two finalists on one diverging scale, anyone else who came first somewhere on a
  // scale of their own; or the winner's share: one row per candidate who came first somewhere
  // (scaleRows). All: the finalists left to right, then the others by votes
  legend() {
    const leaders = [...new Set(shownPlaces().map(sel => lead(row(sel))?.lead).filter(i => i != null))]
      .sort((a, b) => round().national[3 + b] - round().national[3 + a]).map(i => cand(i));
    const pair = finalists().filter(c => leaders.includes(c)), rest = leaders.filter(c => !pair.includes(c));
    const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${colorOf(c)}"/></svg>`;
    if (state.cmap !== "margin") return [...pair, ...rest].map(c => `<span class="key" title="Most votes">${box(c)}${surname(c)}</span>`).join("");
    const side = c => ({ label: surname(c), ramp: rampOf(c) });
    if (shading() === "share") return scaleRows([...pair, ...rest].map(side), SHARE_BINS) + `<span>The winner's share of the vote, %</span>`;
    return (pair.length === 2 ? scaleLegend(pair.map(side), BINS) : pair.map(c => scaleLegend([side(c)], BINS)).join(""))
      + rest.map(c => scaleLegend([side(c)], BINS)).join("") + `<span>Lead over the runner-up, in points</span>`;
  },
  // the races card: the places at the map's level inside the selection (or one level below it);
  // no "Powiat", "G." for Gmina, long names cut with "…", the full name and the places
  // above it on hover
  list(sel) {
    const here = listPlaces(sel);
    if (!here.length) return null;
    const items = here.sort((a, b) => sortName(a).localeCompare(sortName(b), "pl")).map(k => {
      const v = row(k), l = lead(v);
      if (!l) return null;
      const name = placeName(k), up = parentName(k);
      const what = `<span title="${attr(up ? `${name}, ${up}` : name)}">${shortName(k)}</span>`;
      return { m: spectrumMargin(v), html: raceRow(`data-go="${k.type}:${k.id}"`, what, personCell(cand(l.lead)), "", leanSpan(v)) };
    }).filter(Boolean);
    const kind = here.some(p => p.type === "gmina") ? "Gminas" : here[0].type === "powiat" ? "Powiats" : "Voivodeships";
    const title = sel.type === "nation" ? kind : sel.id === WARSAW ? "Districts in Warsaw" : `${kind} in ${placeName(sel)}`;
    return { title, items, cls: "places wide" };
  },
  // race lists: Trzaskowski's best places first, or Nawrocki's
  spectrum: () => finalists().map(c => `${surname(c)}'s best first`),
  mapSeats: () => false,
  seatsLabel: "",
  // one election so far: no History card yet
  history: () => ({ title: "", pts: [] }),
  badges: () => badgeMarks([]),
};
