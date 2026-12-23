// Comparing the elections of a race of lists (December 20, 2026; the Sejm and the Senate, 2023 against
// 2019): Shift, flips and the History card, for any race in coalitions.js RACES. Decided with the owner:
// - Shift, two sides (as the president's map compares the finalists): the change in the margin between
//   the two largest blocks on the map where a coalition is set (the Senate Pact against PiS); with
//   every list alone, the race's own two camps (race().shiftSides: the Sejm's democratic opposition
//   against the right). Or one list, picked in the legend's Compare menu: the change in its share.
// - A list is compared with the same list in the other election; Third Way with the Polish Coalition
//   (PREDECESSOR). A race compares its own alliances itself (the Senate Pact of 2023 with that of 2019:
//   race().votesIn).
// - Flips: a place whose first block (by votes; a Senate district by its seat) was another one in the
//   earlier election, the blocks being those on the map now; striped on the Winner map.
// - History: the place in each election, its first block and lead in the rows; the bars, the two
//   sides' margin (or the one list's share).
// Every gmina, powiat and district keeps its code in both elections (checked in the data); a few
// gminas' borders moved between them (BORDERS_NOTE).
import { state } from "../state.js";
import { pct, points, possessive, stepOf } from "../format.js";
import { scaleLegend, whoCell } from "../components.js";
import { legendArrows } from "../legend.js";
import { stripes } from "../map.js";
import { site } from "../site.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { committeeShort } from "./names.js";
import { race, units, unitSums } from "./coalitions.js";
import { spectrumIndex } from "./lists.js";
import { SHIFT_BINS } from "./president.js";

// Third Way (2023: KOALICYJNY KOMITET WYBORCZY TRZECIA DROGA POLSKA 2050 SZYMONA HOŁOWNI - POLSKIE
// STRONNICTWO LUDOWE) is compared with the Polish Coalition (2019: KOMITET WYBORCZY POLSKIE
// STRONNICTWO LUDOWE): PSL's committee in both, PKW's committee names; English Wikipedia's "Third Way
// (Poland)": an alliance of Poland 2050 and the Polish People's Party (PSL). The owner's decision,
// December 20, 2026
export const PREDECESSOR = { td: "kp" };
const PREDECESSOR_NOTE = "PSL ran on both lists";
// measured on the map's borders (geo-2019 and geo-2023 from PRG): 19 gminas changed by more than 100 ha
export const BORDERS_NOTE = "Each election is on its own borders. A few gminas changed borders between the two (most of all Kleszczów and Bełchatów, and Słupsk and Gmina Słupsk), so there the two years cover slightly different areas.";

// the election before the one in view ("2019"), or null
export const prevYear = () => { const ys = race()?.years ?? [], i = ys.indexOf(state.year); return i > 0 ? String(ys[i - 1]) : null; };
export const hasListShift = () => !!prevYear();
export const shiftOn = () => state.cmap === "shift" && hasListShift();
const label = (code, ks) => committeeShort(code, ks[code]) ?? (site.lang === "pl" ? ks[code].pl : ks[code].en);
// a list of the election in view as it stood in another one (y): itself, its predecessor or its
// successor; null where it did not stand (a member taken out of a list: no one)
export function codeIn(code, y) {
  if (code.includes("~")) return null;
  const ks = race().committeesOf(y);
  if (ks[code]) return code;
  const back = PREDECESSOR[code], fwd = Object.keys(PREDECESSOR).find(k => PREDECESSOR[k] === code);
  return back && ks[back] ? back : fwd && ks[fwd] ? fwd : null;
}

// The two sides (or the one list) compared, left to right as on the spectrum: { one, sides: [{ idx
// (list indices), codes, label, lean, color, ramp }] }
let cache = {};
function side(idx, u) {
  const e = race().election(), nat = i => e.national[3 + i], by = [...idx].sort((a, b) => nat(b) - nat(a)), codes = by.map(i => e.lists[i]);
  if (u) return { idx: by, codes, label: u.label, lean: u.lean, color: u.color, ramp: u.ramp, lead: u.lead };
  const named = (race().named ?? []).find(n => n.lists.length === codes.length && codes.every(c => n.lists.includes(c)));
  const names = codes.map(c => label(c, e.committees));
  return { idx: by, codes, label: named?.name ?? names.join(" + "), lean: named?.lean ?? names.join("+"), color: committeeColor(codes[0]), ramp: committeeRamp(codes[0]), lead: by[0] };
}
function twoSides() {
  const e = race().election(), us = units(), sums = unitSums(e.national.slice(3));
  let sides;
  if (us.some(u => u.group) && us.length > 1) sides = us.map((u, k) => k).sort((a, b) => sums[b] - sums[a]).slice(0, 2).map(k => side(us[k].members, us[k]));
  // the race's camps as their lists stood in the election in view (2019: the Polish Coalition for Third Way)
  else sides = race().shiftSides().map(cs => cs.map(c => e.lists.indexOf(codeIn(c, String(state.year)) ?? c)).filter(i => i >= 0)).filter(x => x.length).map(idx => side(idx));
  return sides.sort((a, b) => spectrumIndex(e.lists[a.lead]) - spectrumIndex(e.lists[b.lead]));
}
// the lists the Compare menu offers: those that stood in the earlier election too, with 2% of the
// national vote or a seat (the panel's rule), by votes
function menuLists() {
  const e = race().election(), y = prevYear(), won = e.lists.map(() => 0);
  for (const d of Object.values(e.districts)) d.won.forEach((n, i) => { won[i] += n; });
  return e.lists.map((c, i) => i).filter(i => !e.lists[i].includes("~") && codeIn(e.lists[i], y) && (won[i] || e.national[3 + i] / e.national[2] >= 0.02))
    .sort((a, b) => e.national[3 + b] - e.national[3 + a]);
}
export function shiftSides() {
  const e = race().election(), us = units(), key = `${state.office}|${state.year}|${state.compare ?? ""}`;
  if (cache.key === key && cache.us === us && cache.e === e) return cache.s;
  const i = state.compare ? e.lists.indexOf(state.compare) : -1;
  const s = i >= 0 && menuLists().includes(i) ? { one: true, sides: [side([i])] } : { one: false, sides: twoSides() };
  cache = { key, us, e, s };
  return s;
}
// in running text a name starting "The" takes a small t ("Toward the right", "vs the right")
const mid = l => l.replace(/^The /, "the ");
const valueOf = (x, S) => (S.one ? x.v[0] / x.valid : (x.v[0] - x.v[1]) / x.valid);
const votesNow = (sel, sets) => { const r = race().rowOf(sel); return r && r[2] ? { valid: r[2], v: sets.map(idx => idx.reduce((a, i) => a + r[3 + i], 0)) } : null; };
// a place's votes for the lists in view (sets of list indices) in election y, each list as it stood then
// Remembered per election in view (its lists), other election, sets and place (December 21, 2026: the
// map asks for every gmina's earlier votes on each drawing, for its flips)
const memo = new WeakMap();
function votesIn(y, sel, sets) {
  if (y === String(state.year)) return votesNow(sel, sets);
  const e = race().election(), key = `${y}|${sets.map(idx => idx.join("+")).join(",")}`, place = `${sel.type}:${sel.id ?? ""}`;
  if (!memo.has(e)) memo.set(e, new Map());
  const byKey = memo.get(e);
  if (!byKey.has(key)) byKey.set(key, new Map());
  const m = byKey.get(key);
  if (!m.has(place)) m.set(place, race().votesIn(y, sel, sets.map(idx => idx.map(i => e.lists[i]))));
  return m.get(place);
}
// the margin (or the one list's share) before and now, and the shift; null without both
export function shiftAt(sel) {
  const y = prevYear(), S = shiftSides();
  if (!y || (!S.one && S.sides.length < 2)) return null;
  const sets = S.sides.map(s => s.idx), now = votesNow(sel, sets), before = votesIn(y, sel, sets);
  if (!now || !before?.valid) return null;
  // one list not on the ballot here in either election: nothing to compare
  if (S.one && (!now.v[0] || !before.v[0])) return null;
  if (!S.one && (!(now.v[0] + now.v[1]) || !(before.v[0] + before.v[1]))) return null;
  const a = valueOf(before, S), b = valueOf(now, S);
  return { before: a, now: b, shift: b - a, prev: y, S };
}
// the color of a value: + the first side (the list's gains), - the second (its losses in grey)
const rampFor = (m, S) => (m >= 0 ? S.sides[0].ramp : S.one ? colors.ramp.other : S.sides[1].ramp);
const colorFor = (m, S) => (m >= 0 ? S.sides[0].color : S.one ? colors.other : S.sides[1].color);
export const shiftFill = sel => { const s = shiftAt(sel); return s ? rampFor(s.shift, s.S)[stepOf(Math.abs(s.shift), SHIFT_BINS)] : colors.nodata; };
// "Pact+6.9" for a margin, "30.7%" for a share
const valueText = (m, S) => (S.one ? pct(m) : `${(m >= 0 ? S.sides[0] : S.sides[1]).lean}+${points(Math.abs(m) * 100)}`);
const shiftText = s => (s.S.one ? `${s.S.sides[0].label} ${s.shift >= 0 ? "+" : "−"}${points(Math.abs(s.shift) * 100)}` : `${(s.shift >= 0 ? s.S.sides[0] : s.S.sides[1]).lean} +${points(Math.abs(s.shift) * 100)}`);
// the hover box: the shift, then the two elections (as the president's)
export function shiftTip(sel) {
  const s = shiftAt(sel);
  if (!s) return `<span class="tip-note">No earlier result to compare</span>`;
  return `<span class="tip-shift mg" style="color:${colorFor(s.shift, s.S)}">${shiftText(s)}</span>
    <span class="tip-note">${s.prev} ${valueText(s.before, s.S)} → ${state.year} ${valueText(s.now, s.S)}</span>`;
}
// the panel's grey line
export function shiftFact(sel) {
  const s = shiftOn() && shiftAt(sel);
  if (!s) return "";
  const [a, b] = s.S.sides;
  return s.S.one ? `${possessive(a.label)} share: ${s.shift >= 0 ? "+" : "−"}${points(Math.abs(s.shift) * 100)} points since ${s.prev}`
    : `Shift: ${points(Math.abs(s.shift) * 100)} points toward ${mid((s.shift >= 0 ? a : b).label)} since ${s.prev}`;
}
// the notes on what is compared with what: Third Way with the Polish Coalition, the race's own (the
// Senate Pact with the earlier pact), the borders
function compareNotes(S) {
  const y = prevYear(), e = race().election(), codes = S.sides.flatMap(s => s.codes), notes = [];
  for (const [now, then] of Object.entries(PREDECESSOR)) {
    if (codes.includes(now) && codeIn(now, y) === then) notes.push(`${label(now, e.committees)} is compared with the ${race().committeesOf(y)[then].en} in ${y}: ${PREDECESSOR_NOTE}.`);
  }
  notes.push(...(race().compareNotes?.(S.sides.map(s => s.codes), y) ?? []));
  return notes.map(n => `<span class="legend-note">${n}</span>`).join("") + `<span class="legend-note">${BORDERS_NOTE}</span>`;
}
// the Compare menu: the two sides, or one list's share
function compareMenu(S) {
  const e = race().election(), two = twoSides();
  const opts = [["", two.length > 1 ? `${two[0].label} vs ${mid(two[1].label)}` : "Two sides"], ...menuLists().map(i => [e.lists[i], `${possessive(label(e.lists[i], e.committees))} share`])];
  const cur = S.one ? S.sides[0].codes[0] : "";
  return `<label class="legend-compare">Compare <select data-compare>${opts.map(([v, l]) => `<option value="${v}"${v === cur ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
}
export function shiftLegend() {
  const S = shiftSides(), y = prevYear(), [a, b] = S.sides;
  if (!a || (!S.one && !b)) return `<span>No two sides to compare</span>`;
  const scale = S.one
    ? scaleLegend([{ label: `${a.label} lost`, ramp: colors.ramp.other }, { label: `${a.label} gained`, ramp: a.ramp }], SHIFT_BINS)
      + `<span>Change in ${possessive(a.label)} share of the vote since ${y}, in points</span>`
    : scaleLegend([{ label: `Toward ${mid(a.label)}`, ramp: a.ramp }, { label: `Toward ${mid(b.label)}`, ramp: b.ramp }], SHIFT_BINS)
      + `<span>Change in the margin since ${y} (${a.label} against ${mid(b.label)}), in points</span>`;
  const arrows = S.one ? `Show the change as arrows: right where ${a.label} gained, left where it lost` : `Show the shift as arrows: left toward ${mid(a.label)}, right toward ${mid(b.label)}`;
  return compareMenu(S) + scale + legendArrows(arrows) + compareNotes(S);
}
// the arrows: { v (the shift), color, left }
export function arrowOf(sel) {
  const s = shiftAt(sel);
  return s ? { v: s.shift, color: colorFor(s.shift, s.S), left: s.S.one ? s.shift < 0 : s.shift > 0 } : null;
}

// Flips: the unit first here now (an index in units(); a Senate district: the seat's), against the one
// first in the earlier election; null for no flip or nothing to compare
export function flipAt(sel, now, seat = false) {
  const y = prevYear();
  if (!y || now == null || now < 0) return null;
  const us = units(), p = votesIn(y, sel, us.map(u => u.members));
  if (!p?.valid) return null;
  let k = seat && p.won != null ? p.won : -1;
  if (!seat || p.won == null) {
    const top = Math.max(...p.v);
    k = top > 0 && p.v.filter(x => x === top).length === 1 ? p.v.indexOf(top) : -1;
  }
  return k < 0 || k === now ? null : { prev: y, was: k };
}
// a unit's name in another election: a list as it stood then ("KP" for Third Way in 2019)
export function unitNameIn(u, y) {
  if (u.group || y === String(state.year)) return u.label;
  const c = codeIn(u.code, y);
  return c ? label(c, race().committeesOf(y)) : u.label;
}
// flip stripes: full colors (Winner), and light ones for the Sejm's district tints under the seat dots
export const flipPatterns = () => {
  units().forEach((u, k) => { stripes(`flip-u-${k}`, u.ramp[0], u.color); stripes(`flip-t-${k}`, u.ramp[0], u.ramp[1]); });
  stripes("flip-t-n", colors.ramp.other[0], colors.ramp.other[2]);  // the legend's key: in grey, for any block
};
export const flipFill = k => `url(#flip-u-${k})`;
export const flipNote = f => (f ? `<span class="tip-note">Flipped: ${unitNameIn(units()[f.was], f.prev)} came first here in ${f.prev}</span>` : "");
// the Winner legend's flip keys: "Flipped to KO since 2019"
export function flipKeys(nowOf) {
  const y = prevYear();
  if (!y) return "";
  const us = units(), flips = new Set(nowOf.filter(([sel, k, seat]) => flipAt(sel, k, seat)).map(([, k]) => k));
  const stripe = k => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="url(#flip-u-${k}-key)"/></svg>`;
  return [...flips].map(k => `<span class="key">${stripe(k)}Flipped to ${us[k].label} since ${y}</span>`).join("") + (flips.size ? `<span class="legend-note">${BORDERS_NOTE}</span>` : "");
}

// A Sejm district's seats against the earlier election, by the blocks on the map now (December 20,
// 2026, the owner: flips on the seat map too, behind the legend's "Since 2019" toggle): the block with
// the most seats then (its tint striped where another one has the most now), each block's change and
// its seats gained (rings, the last of its dots). Net: each election shares a district's seats out anew
export function seatChange(sel) {
  const y = prevYear();
  if (!y) return null;
  const us = units(), p = votesIn(y, sel, us.map(u => u.members));
  if (!p?.seats) return null;
  const now = unitSums(race().election().districts[sel.id].won);
  const top = p.seats.map((_, k) => k).sort((a, b) => p.seats[b] - p.seats[a] || p.v[b] - p.v[a])[0];
  return { prev: y, was: p.seats[top] ? top : -1, change: now.map((n, k) => n - p.seats[k]), gained: now.map((n, k) => Math.max(0, n - p.seats[k])) };
}
// the toggle is on, and there is an earlier election
export const changesOn = () => !!state.changes && hasListShift();
// "Since 2019: KO +2, TD +1, PiS −3" (the blocks whose seats changed, most gained first)
export function seatChangeNote(sel) {
  const c = seatChange(sel);
  if (!c) return "";
  const us = units(), ks = c.change.map((_, k) => k).filter(k => c.change[k]).sort((a, b) => c.change[b] - c.change[a]);
  return `<span class="tip-note">Since ${c.prev}: ${ks.length ? ks.map(k => `${us[k].label} ${c.change[k] > 0 ? "+" : "−"}${Math.abs(c.change[k])}`).join(", ") : "no change"}</span>`;
}
// the seat map legend's toggle and, when on, its keys
const CHANGES_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="8" r="3" fill="currentColor"/><circle cx="11.5" cy="8" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
export function changesLegend() {
  const y = prevYear();
  if (!y) return "";
  const btn = `<button type="button" class="chip legend-arrows" data-legend-changes aria-pressed="${changesOn()}" title="Show the seats each block gained since ${y}, and the districts where another block had the most seats">${CHANGES_ICON}Since ${y}</button>`;
  if (!changesOn()) return btn;
  const ring = `<svg class="sw dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
  const stripe = `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="url(#flip-t-n-key)"/></svg>`;
  return btn + `<span class="key">${ring}Seat gained since ${y}</span><span class="key">${stripe}Another block had the most seats in ${y}</span>`
    + `<span class="legend-note">Gained: more seats than in ${y} in that district (each election shares a district's seats out anew), the blocks being those on the map now.</span>`;
}

// History: the place in every election, oldest first. Rows: the first block then (a Senate district:
// its winner, race().historyWho) and its lead; bars: the two sides' margin, or the one list's share
export function compareHistory(sel, place) {
  const ys = race().years.map(String), S = shiftSides(), us = units();
  if (!S.one && S.sides.length < 2) return "";
  const pts = [];
  for (const y of ys) {
    const all = votesIn(y, sel, us.map(u => u.members)), two = votesIn(y, sel, S.sides.map(s => s.idx));
    if (!all?.valid) continue;
    const order = all.v.map((_, k) => k).filter(k => all.v[k] > 0).sort((a, b) => all.v[b] - all.v[a]);
    if (!order.length) continue;
    const [k, k2] = order, u = us[k], lead = (all.v[k] - (all.v[k2] ?? 0)) / all.valid;
    const m = two && (S.one ? two.v[0] : two.v[0] + two.v[1]) ? valueOf(two, S) : null;
    pts.push({ y: +y, who: race().historyWho?.(y, sel) ?? whoCell(unitNameIn(u, y)),
      lean: `<span class="mg" style="color:${u.color}">+${points(lead * 100)}</span>`, m, text: m == null ? "n/a" : valueText(m, S) });
  }
  const what = S.one ? `${possessive(S.sides[0].label)} share` : `${S.sides[0].label} against ${mid(S.sides[1].label)}`;
  return { title: `${place}, ${ys[0]}–${ys[ys.length - 1]}`, pts, note: `Bars: ${what}, as on the Shift map.` };
}
export const barFill = m => colorFor(m, shiftSides());
