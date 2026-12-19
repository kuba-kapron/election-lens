// Poland's presidential elections (2020 and 2025, two rounds each): the map by voivodeship, powiat or gmina,
// colored by who led (Winner) or how strongly (Margin or Share, see shading); the panel, hover
// box, legend and lists.
import { state } from "../state.js";
import { attr, fmtInt, pct, points, stepOf } from "../format.js";
import { othersRow, panelCands, raceRow, scaleLegend, scaleRows } from "../components.js";
import { badgeMarks, stripes } from "../map.js";
import { legendArrows } from "../legend.js";
import { groupRow, headline, partyTag, personCell, personRow } from "./components.js";
import { colorOf, colors, rampOf } from "./colors.js";
import { LEVELS, LEVEL_OF_TYPE, TYPE_OF_LEVEL, depth, results } from "./data.js";
import { WARSAW, hintFor, parentName, placeName, shortName, sortName, surname } from "./names.js";
import { layer, listPlaces, shownPlaces, targetsOf } from "./map.js";
import { custom, gBins, gLean, gListM, gNotes, gShading, gSpectrum, gTipRows, groupFill, uLead, unitCell, units } from "./groups.js";

export const BINS = [0.05, 0.15, 0.3, 0.5];  // lead over the runner-up, as in the US Margin map
export const SHARE_BINS = [0.3, 0.4, 0.5, 0.6];  // the winner's share of the vote
// the election in view (state.year; 2020 or 2025)
export const year = () => (String(state.year) in results.elections ? String(state.year) : "2025");
export const election = () => results.elections[year()];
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
  if (i === roundIndex() && custom()) return gShading() === "margin" ? "margin" : "share";  // Combine (groups.js)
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
const pairOf = e => [...e.rounds[1].cands]
  .sort((a, b) => LEFT_TO_RIGHT.indexOf(surname(e.candidates[a])) - LEFT_TO_RIGHT.indexOf(surname(e.candidates[b])));
const pairIds = () => pairOf(election());
export const finalists = (e = election()) => pairOf(e).map(c => e.candidates[c]);
// signed margin between the two finalists here: + for the one on the left (Trzaskowski)
export function spectrumMargin(v, rd = round(), e = election()) {
  const [a, b] = pairOf(e).map(c => rd.cands.indexOf(c));
  return v && v[2] ? (v[3 + a] - v[3 + b]) / v[2] : null;
}

// Shift (decided November 30, 2026): round 2 against the previous election's round 2, the change
// in the finalists' margin (+ toward Trzaskowski, on the left), on the map of the later year.
// Gminas split off since are joined to the gmina they came from, on both sides
export const SHIFT_BINS = [0.02, 0.05, 0.1, 0.2];  // as the US Shift map
const PREV = { 2025: "2020" };
// split off on January 1, 2025 (Dz.U. 2024 poz. 1453, 1454): Szczawa from Kamienica, Grabówka from Supraśl
const JOINED = { "120713": "120705", "200216": "200209" };
export const hasShift = () => roundIndex() === 1 && PREV[year()] != null;
// the coloring in view: Shift only where there is one (else Margin), so a link keeps working
export const cmap = () => (state.cmap === "shift" && !hasShift() ? "margin" : state.cmap);
// Combine (groups.js) colors the map, except Shift (always the two finalists)
const grouped = () => custom() && cmap() !== "shift";
// a place's round-2 row in an election, a split-off gmina joined to the one it came from
function joinedRow(e, sel) {
  const rd = e.rounds[1];
  if (sel.type === "nation") return rd.national;
  const lv = rd[LEVEL_OF_TYPE[sel.type]], id = sel.type === "gmina" ? JOINED[sel.id] ?? sel.id : sel.id;
  const child = sel.type === "gmina" && Object.keys(JOINED).find(k => JOINED[k] === id);
  const v = lv[id], w = child && lv[child];
  return v && w ? v.map((x, i) => x + w[i]) : v;
}
export const joinedWith = sel => (sel.type !== "gmina" ? null : JOINED[sel.id] ?? Object.keys(JOINED).find(k => JOINED[k] === sel.id) ?? null);
// the margins before and now, and the shift: + toward Trzaskowski; null without both
export function shiftOf(sel) {
  const p = PREV[year()];
  if (!p) return null;
  const now = election(), before = results.elections[p];
  const m1 = spectrumMargin(joinedRow(now, sel), now.rounds[1], now), m0 = spectrumMargin(joinedRow(before, sel), before.rounds[1], before);
  return m1 == null || m0 == null ? null : { before: m0, now: m1, shift: m1 - m0, prev: p };
}
// Flips (decided December 1, 2026, as on the US Winner map): in round 2, a place won by the other
// side than in the previous election's round 2, by side, not by person (Duda in 2020 and Nawrocki
// in 2025 were both backed by PiS: Duda to Nawrocki is a hold). A gmina split off since is compared
// with the gmina it was part of. Returns the previous winner, or null (no flip, or nothing to compare)
export function flipOf(sel) {
  const p = PREV[year()];
  if (roundIndex() !== 1 || !p) return null;
  const before = results.elections[p], m0 = spectrumMargin(joinedRow(before, sel), before.rounds[1], before);
  const m1 = spectrumMargin(row(sel), round());
  if (!m0 || !m1 || (m0 > 0) === (m1 > 0)) return null;
  return { prev: p, was: finalists(before)[m0 > 0 ? 0 : 1] };
}
// the legend note on comparing with the previous election's borders (Shift and flips)
const BORDERS_NOTE = "Szczawa is compared with Kamienica and Grabówka with Supraśl: they were split off in 2025. A few other gminas changed borders between the two elections (most of all Kleszczów and Bełchatów, Redzikowo and Słupsk), so there the two years cover slightly different areas.";
// "T+3.1" for a signed finalists' margin in an election
const pairLabel = (m, e) => { const [a, b] = finalists(e); return `${surname(m >= 0 ? a : b)[0]}+${points(Math.abs(m) * 100)}`; };

export function fill(sel) {
  const l = lead(row(sel));
  if (!l) return colors.nodata;
  if (grouped()) return groupFill(sel, cmap() !== "margin");
  const c = cand(l.lead), v = row(sel);
  if (cmap() === "shift") {
    const s = shiftOf(sel), [a, b] = finalists();
    return !s ? colors.nodata : s.shift >= 0 ? rampOf(a)[stepOf(s.shift, SHIFT_BINS)] : rampOf(b)[stepOf(-s.shift, SHIFT_BINS)];
  }
  if (cmap() !== "margin") return flipOf(sel) ? `url(#flip-pl-${finalists().indexOf(c)})` : colorOf(c);
  return shading() === "share" ? rampOf(c)[stepOf(v[3 + l.lead] / v[2], SHARE_BINS)] : rampOf(c)[stepOf(l.m, BINS)];
}
// "N+12.3" in the leader's color
export function leanSpan(v) {
  if (grouped()) return gLean(v);
  const l = lead(v);
  if (!l) return "";
  const c = cand(l.lead);
  return `<span class="mg" style="color:${colorOf(c)}">${surname(c)[0]}+${points(l.m * 100)}</span>`;
}

// the legend with candidate groups (groups.js): one unit, its share on its own scale; Winner, the
// units that lead somewhere; Share, one row each; Margin, two units on one diverging scale (the
// first on the left), more each on its own. The steps are fitted to the units' results
function groupLegend() {
  const us = units();
  if (!us.length) return `<span>Every candidate is off: set one or more to Alone or a group under Candidates</span>`;
  const notes = gNotes().map(n => `<span class="legend-note">${n}</span>`).join("");
  const side = u => ({ label: u.label, ramp: u.ramp }), kind = gShading();
  if (kind === "single") return scaleLegend([side(us[0])], gBins("share")) + `<span>Share of the vote, %</span>` + notes;
  const ls = shownPlaces().map(sel => uLead(row(sel))).filter(Boolean);
  const leaders = us.filter((u, i) => ls.some(l => !l.tie && !l.none && l.lead === i));
  const grey = ls.some(l => l.tie || l.none);
  if (cmap() !== "margin") {
    const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${c}"/></svg>`;
    return leaders.map(u => `<span class="key" title="Most votes">${box(u.color)}${u.label}</span>`).join("")
      + (grey ? `<span class="key">${box(colors.other)}Tied or no votes</span>` : "") + notes;
  }
  if (kind === "share") return scaleRows(leaders.map(side), gBins("share")) + `<span>The leader's share of the vote, %</span>` + notes;
  const bins = gBins("margin");
  return (us.length === 2 ? scaleLegend(us.map(side), bins) : leaders.map(u => scaleLegend([side(u)], bins)).join(""))
    + `<span>Lead over the next, in points</span>` + notes;
}

export const presidentView = {
  districts: false,
  shift: false,
  weight: null,  // one national vote: a place's result is a share of it
  targets: f => targetsOf(f.properties.id),
  drawShapes() {
    // flip stripes in this theme's colors of the two finalists (left, right)
    finalists().forEach((c, i) => stripes(`flip-pl-${i}`, rampOf(c)[0], colorOf(c)));
    for (const l of LEVELS) layer(l).attr("fill", f => fill({ type: TYPE_OF_LEVEL[l], id: f.properties.id }));
  },
  // the hover box: the place, the top two (with their parties) and their shares, the lead
  tip(f, target) {
    const v = row(target), l = lead(v);
    if (!l) return `<strong>${placeName(target)}</strong><span class="tip-note">No results</span>`;
    const deep = depth(target) < depth(state.sel) + 1 || target.type === "gmina" ? "" : hintFor(target);
    if (grouped()) return `<strong>${placeName(target)}</strong>${units().length ? `<span class="tip-rows">${gTipRows(v)}</span>${leanSpan(v)}` : `<span class="tip-note">Every candidate is off</span>`}${deep}`;
    const rows = l.order.slice(0, 2).map(i => {
      const c = cand(i), share = v[3 + i] / v[2], w = i === l.lead ? " is-winner" : "";
      return `<span class="tip-name${w}">${surname(c)}${partyTag(c)}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${colorOf(c)}"></span></span>`;
    }).join("");
    const deeper = depth(target) < depth(state.sel) + 1 || target.type === "gmina" ? "" : hintFor(target);
    if (cmap() === "shift") {
      // the shift, then the margins before and now (as the US hover box)
      const s = shiftOf(target), e0 = results.elections[s?.prev], [a, b] = finalists(), j = joinedWith(target);
      const line = !s ? `<span class="tip-note">No earlier result to compare</span>`
        : `<span class="tip-shift mg" style="color:${colorOf(s.shift >= 0 ? a : b)}">${surname(s.shift >= 0 ? a : b)[0]} +${points(Math.abs(s.shift) * 100)}</span>
          <span class="tip-note">${s.prev} ${pairLabel(s.before, e0)} → ${year()} ${pairLabel(s.now, election())}${j ? ` · with ${placeName({ type: "gmina", id: j })}` : ""}</span>`;
      return `<strong>${placeName(target)}</strong>${line}${deeper}`;
    }
    const fl = flipOf(target);
    const flipped = fl ? `<span class="tip-note">Flipped: ${surname(fl.was)} won here in ${fl.prev}</span>` : "";
    return `<strong>${placeName(target)}</strong><span class="tip-rows">${rows}</span>${leanSpan(v)}${flipped}${deeper}`;
  },
  // the panel: everyone with at least 2% (and the top two), then Others, or every candidate
  // (panelCands); turnout in the grey line
  panel() {
    const s = state.sel, rd = round(), v = row(s), n = roundIndex() + 1;
    const where = s.type === "nation" ? "Whole country, abroad and ships included" : parentName(s);
    // the round's date at the country level, as every country's grey line (December 19, 2026)
    let html = headline(s, `${year()} · Round ${n}${s.type === "nation" ? ` · ${monthDay(rd.date)}` : ""}${where ? ` · ${where}` : ""}`);
    if (!v) return html + `<p class="empty">No results for this place.</p>`;
    const l = lead(v), total = v[2];
    // the whole country: the winner (✓) after the last round, those who advanced (→) after round 1
    const final = n === election().rounds.length && s.type === "nation";
    const next = s.type === "nation" && !final ? election().rounds[n].cands : [];
    const mark = (i, k) => (next.includes(rd.cands[i]) ? "second round" : final && k === 0);
    let rowsHtml;
    if (grouped()) {
      // with groups (decided December 19, 2026, as the Sejm's and Senate's coalitions): the groups
      // instead of their candidates, the candidates left alone, by votes; those switched off in Others
      const us = units(), sums = us.map(u => u.members.reduce((a, i) => a + v[3 + i], 0));
      const ks = us.map((u, k) => k).filter(k => sums[k] > 0).sort((a, b) => sums[b] - sums[a]);
      const { shown, more } = panelCands(ks, sums, total, { keep: (k, rank) => !!us[k].group || rank < 2 || sums[k] / total >= 0.02, count: rd.cands.length });
      const rest = total - shown.reduce((a, k) => a + sums[k], 0);
      rowsHtml = shown.map((k, j) => {
        const u = us[k], adv = u.members.find(i => next.includes(rd.cands[i]));
        const m = adv != null ? "second round" : final && j === 0;
        if (!u.group) return personRow(cand(u.members[0]), sums[k], total, m, 0, u.color);
        const ms = [...u.members].sort((a, b) => v[3 + b] - v[3 + a]);
        return groupRow(ms.map(i => cand(i)), ms.map(i => v[3 + i] / total), u.label, sums[k], total, u.color, m);
      }).join("") + (rest > 0 ? othersRow(rest, total) : "") + more;
    } else {
      const { shown, more } = panelCands(l.order, v.slice(3), total);
      const rest = total - shown.reduce((a, i) => a + v[3 + i], 0);
      rowsHtml = shown.map((i, k) => personRow(cand(i), v[3 + i], total, mark(i, k), k === 0 ? v[3 + l.order[0]] - v[3 + l.order[1]] : 0)).join("")
        + (rest > 0 ? othersRow(rest, total) : "") + more;
    }
    const facts = [`${fmtInt(total)} valid votes`, `turnout ${pct(v[1] / v[0])}`];
    const sh = hasShift() && shiftOf(s);
    if (sh) facts.push(`Shift: ${points(Math.abs(sh.shift) * 100)} points toward ${surname(finalists()[sh.shift >= 0 ? 0 : 1])} since ${sh.prev}${joinedWith(s) ? ` (with ${placeName({ type: "gmina", id: joinedWith(s) })})` : ""}`);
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
    if (grouped()) return groupLegend();
    const leaders = [...new Set(shownPlaces().map(sel => lead(row(sel))?.lead).filter(i => i != null))]
      .sort((a, b) => round().national[3 + b] - round().national[3 + a]).map(i => cand(i));
    const pair = finalists().filter(c => leaders.includes(c)), rest = leaders.filter(c => !pair.includes(c));
    const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${colorOf(c)}"/></svg>`;
    if (cmap() === "shift") {
      const [a, b] = finalists(), [a0, b0] = finalists(results.elections[PREV[year()]]);
      return scaleLegend([{ label: `Toward ${surname(a)}`, ramp: rampOf(a) }, { label: `Toward ${surname(b)}`, ramp: rampOf(b) }], SHIFT_BINS)
        + `<span>Change in the margin since ${PREV[year()]} (${surname(a0)} against ${surname(b0)}), in points</span>`
        + legendArrows(`Show the shift as arrows: left toward ${surname(a)}, right toward ${surname(b)}`)
        + `<span class="legend-note">${BORDERS_NOTE}</span>`;
    }
    if (cmap() !== "margin") {
      // Winner: the names, then the flips on the map, if any ("Flipped to Trzaskowski since 2020")
      const keys = [...pair, ...rest].map(c => `<span class="key" title="Most votes">${box(c)}${surname(c)}</span>`);
      const flips = new Set(shownPlaces().filter(flipOf).map(sel => cand(lead(row(sel)).lead)));
      const stripe = i => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="url(#flip-pl-${i}-key)"/></svg>`;
      finalists().forEach((c, i) => flips.has(c) && keys.push(`<span class="key">${stripe(i)}Flipped to ${surname(c)} since ${PREV[year()]}</span>`));
      return keys.join("") + (flips.size ? `<span class="legend-note">${BORDERS_NOTE}</span>` : "");
    }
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
      if (grouped()) {
        const g = uLead(v), who = !g || g.tie || g.none ? "" : unitCell(units()[g.lead]);
        return { m: gListM(v), html: raceRow(`data-go="${k.type}:${k.id}"`, what, who, "", leanSpan(v)) };
      }
      return { m: spectrumMargin(v), html: raceRow(`data-go="${k.type}:${k.id}"`, what, personCell(cand(l.lead)), "", leanSpan(v)) };
    }).filter(Boolean);
    const kind = here.some(p => p.type === "gmina") ? "Gminas" : here[0].type === "powiat" ? "Powiats" : "Voivodeships";
    const title = sel.type === "nation" ? kind : sel.id === WARSAW ? "Districts in Warsaw" : `${kind} in ${placeName(sel)}`;
    return { title, items, cls: "places wide" };
  },
  // race lists: Trzaskowski's best places first, or Nawrocki's
  spectrum: () => (grouped() ? gSpectrum() : finalists().map(c => `${surname(c)}'s best first`)),
  mapSeats: () => false,
  seatsLabel: "",
  // History: the round in view at this place in every election, the winner and lead in the rows,
  // the bars the finalists' margin (up for Trzaskowski, down for the PiS-backed candidate). Each
  // year on its own borders: a gmina split off later (Szczawa) has its later years only
  history() {
    const s = state.sel, n = roundIndex() + 1, ys = Object.keys(results.elections).sort();
    const title = `${s.type === "nation" ? "Poland" : placeName(s)}, round ${n}, ${ys[0]}–${ys[ys.length - 1]}`;
    const pts = [];
    for (const y of ys) {
      const e = results.elections[y], rd = e.rounds[roundIndex()], v = row(s, rd), l = lead(v);
      if (!l) continue;
      const c = e.candidates[rd.cands[l.lead]], m = spectrumMargin(v, rd, e);
      pts.push({ y: +y, who: personCell(c), lean: `<span class="mg" style="color:${colorOf(c)}">${surname(c)[0]}+${points(l.m * 100)}</span>`,
        m, text: pairLabel(m, e) });
    }
    // a split: the newer gmina was part of the older one before 2025; the older one was larger
    const j = joinedWith(s), other = j && placeName({ type: "gmina", id: j });
    const note = !j ? "" : JOINED[s.id] ? `Part of ${other} until 2025.` : `Larger before 2025, when ${other} was split off.`;
    return { title, pts, note };
  },
  badges: () => badgeMarks([]),
};
