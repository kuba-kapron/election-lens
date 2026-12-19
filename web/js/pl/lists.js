// What every race of lists draws the same way (December 17, 2026; until then the Sejm's own, in
// sejm.js): the Sejm (lists sharing out a district's seats) and the Senate (committees, one seat a
// district). The race in view (coalitions.js race()) gives its election, normalized: lists (codes,
// by national votes), committees, national row [eligible voters, valid ballots, valid votes, votes
// per list], districts { row, won (seats per list), stood (lists on the ballot), seats }, and its
// spectrum, seats and majority. With coalitions on, units (coalitions.js) stand in for the lists.
import { attr, fmtInt, keepTogether, pct, points } from "../format.js";
import { candRowHtml, othersRow, panelCands, scaleLegend, scaleRows, shareBar, sidesBar } from "../components.js";
import { site } from "../site.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { partyLogos } from "./data.js";
import { committeeFull, committeeShort, partyTile } from "./names.js";
import { fitBins } from "./groups.js";
import { hasGroups, race, unitOfList, unitSums, units } from "./coalitions.js";

export const election = () => race().election();
// lists left to right as on the political spectrum (the seats bar, the legend); minor ones in the
// middle (null in the race's spectrum)
export const spectrumIndex = c => { const s = race().spectrum, code = c?.split("~")[0] ?? c; return s.indexOf(s.includes(code) ? code : null); };  // a member: its list's
// a list's national votes: inside a coalition its lists go by these, most first (decided December 13, 2026)
export const natVotes = i => -election().national[3 + i];
// a unit's place on the spectrum: its largest list's
export const unitSpectrum = u => spectrumIndex(election().lists[u.lead]);
export const U = k => units()[k];
const logoOf = code => (partyLogos[code] ? `/img/parties/pl/${partyLogos[code]}` : null);

// a list: its code, short label (the abbreviation, else the name: English Wikipedia's on /en/),
// full name (hover), color and logo; a list without a color of its own is grey
export function listOf(i) {
  const e = election(), code = e.lists[i], k = e.committees[code], name = site.lang === "pl" ? k.pl : k.en;
  return { i, code, k, label: committeeShort(code, k) ?? name, full: committeeFull(code, k), title: name, color: committeeColor(code), ramp: committeeRamp(code),
    logo: logoOf(k.logo ?? code), passed: e.passed?.includes(code), coalition: k.coalition, minority: k.minority, share: e.threshold?.[code] };
}
// the lists here by votes (the panel's rows)
export const listOrder = v => v.slice(3).map((_, i) => i).filter(i => v[3 + i] > 0).sort((a, b) => v[3 + b] - v[3 + a]);
// the units here (each list alone, or coalitions) by votes, the leader, its share of every valid
// vote and its lead over the next (null with one unit); a tie; null without votes. v: a place's row
export function leadFrom(v) {
  if (!v || !v[2]) return null;
  const u = unitSums(v.slice(3)), order = u.map((_, k) => k).filter(k => u[k] > 0).sort((a, b) => u[b] - u[a]);
  if (!order.length) return null;
  const [a, b] = order;
  return { v, u, order, lead: a, share: u[a] / v[2], m: units().length < 2 ? null : (u[a] - (u[b] ?? 0)) / v[2], tie: b != null && u[a] === u[b] };
}
// the unit (a list, or a coalition) with the most seats in a district (more votes breaks a tie); -1
// when every list with seats there is off
export function seatLeader(d) {
  const e = election().districts[d], seats = unitSums(e.won), votes = unitSums(e.row.slice(3));
  const k = seats.map((n, i) => i).sort((a, b) => seats[b] - seats[a] || votes[b] - votes[a])[0];
  return k != null && seats[k] ? k : -1;
}
// one unit left on the map: its share, on steps fitted to its results in the smallest places
// (race().smallRows(): the Sejm's gminas, the Senate's gminas and city parts), as Combine
export const single = () => units().length === 1;
let binsFor = null;
export function shareBins() {
  if (binsFor?.us !== units()) binsFor = { us: units(), bins: fitBins(race().smallRows().map(v => (v[2] ? unitSums(v.slice(3))[0] / v[2] : null))) };
  return binsFor.bins;
}
export const nationWon = () => {
  const e = election(), won = e.lists.map(() => 0);
  for (const d of Object.values(e.districts)) d.won.forEach((n, i) => { won[i] += n; });
  return won;
};

// a unit's name before its lead: "KO+12.3"; a coalition only its color and "+3.1" (its name is
// next to it in the list and the hover box). named: always a short name, where the row does not name
// the unit (the Senate's Races card names the winner: "Pact+6.9", "Ind.+35.9"; decided December 17, 2026)
const short = (u, named) => (named ? u.lean : u.group ? "" : u.label);
export const leanSpan = (l, named = false) => {
  if (!l) return "";
  if (l.tie) return `<span class="mg">Tied</span>`;
  const u = U(l.lead);
  return `<span class="mg" style="color:${u.color}">${l.m == null ? `${u.label} ${pct(l.share)}` : `${short(u, named)}+${points(l.m * 100)}`}</span>`;
};
export const logoPic = c => (c.logo ? `<span class="avatar list-logo${c.code === "lewica" ? " full" : ""}" aria-hidden="true"><img src="${c.logo}" alt=""></span>`
  : partyTile(c.code, c.k, c.color, " avatar"));
// lists with seats, most seats first; a tie by votes there (decided December 12, 2026): row is the
// place's row (district or country)
export const bySeats = (won, row) => won.map((n, i) => i).filter(i => won[i]).sort((a, b) => won[b] - won[a] || row[3 + b] - row[3 + a]);
// seats as a bar, the lists left to right (a district's, or the country's with the majority mark);
// with coalitions, in their colors, coalition by coalition (a list switched off grey)
export function seatsBar(won, total, need) {
  const us = units(), byUnit = hasGroups();
  // with two coalitions or more: the leftmost coalition at the left end, the rightmost at the right,
  // every other block between them by the spectrum (decided December 13, 2026)
  const gs = us.filter(u => u.group).sort((a, b) => unitSpectrum(a) - unitSpectrum(b)), ends = gs.length > 1 ? [gs[0], gs[gs.length - 1]] : [];
  const place = (u, i) => (u === ends[0] ? -1 : u === ends[1] ? 999 : u ? unitSpectrum(u) : spectrumIndex(listOf(i).code));
  const key = i => { const k = unitOfList(i), u = k < 0 ? null : us[k]; return byUnit ? [place(u, i), k, u ? natVotes(i) : 0] : [0, 0, spectrumIndex(listOf(i).code)]; };
  const order = won.map((n, i) => i).filter(i => won[i]).sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
  const paint = i => (!byUnit ? listOf(i).color : unitOfList(i) < 0 ? colors.other : us[unitOfList(i)].color);
  const seg = i => { const c = listOf(i); return `<span style="width:${(won[i] / total) * 100}%;background:${paint(i)}" title="${attr(`${c.label}: ${won[i]}`)}"></span>`; };
  return `<div class="bar ev-bar stacked sides-bar"${need ? ` style="--need:0.5"` : ""}>${order.map(seg).join("")}${need ? `<i class="need" title="${need} seats for a majority"></i>` : ""}</div>`;
}
const majorityLine = () => `<p class="tug-need">${race().majority} seats for a majority</p>`;
// the seats per list as tiles in three columns, lined up (decided December 13, 2026): logo, the count
// in the list's color (as the US totals), name
export const seatTiles = (won, row) => `<div class="seat-tiles">${bySeats(won, row).map(i => {
  const c = listOf(i);
  return `<span class="seat-tile" title="${attr(c.title)}">${logoPic(c)}<span><b style="color:${c.color}">${won[i]}</b><span>${c.label}</span></span></span>`;
}).join("")}</div>`;
// the country's seats: tiles and the bar with the majority mark, or by coalition (coalitionSeats)
export const nationSeats = won => (hasGroups() ? coalitionSeats(won)
  : seatTiles(won, election().national) + seatsBar(won, race().seats, race().majority) + majorityLine());
// one list's row: logo | name | share, the bar, then votes (and seats, where there are seats; under
// the threshold, where the race has one)
function listRow(i, v, won, nation) {
  const c = listOf(i), votes = v[3 + i], share = votes / v[2];
  const seats = won ? ` · <b>${won[i]} ${won[i] === 1 ? "seat" : "seats"}</b>` : "";
  const out = nation && c.passed === false ? ` · under the ${c.coalition ? "8% threshold for coalitions" : "5% threshold"}` : "";
  return candRowHtml({ pic: logoPic(c), label: c.full, big: pct(share), winner: !!(won && won[i]),
    bar: shareBar(share, c.color), small: `${fmtInt(votes)} votes${seats}${out}` });
}

// "KO 5 · PiS 5 · TD 2", or by coalition: "KO + TD + Left 8 · PiS + Konf. 6"
export function seatsLine(won, row) {
  const seats = unitSums(won);
  // by list where there are no coalitions, or none of the blocks on the map won a seat here
  if (!hasGroups() || !seats.some(Boolean)) return bySeats(won, row).map(i => `${listOf(i).label} ${won[i]}`).join(" · ");
  const votes = unitSums(row.slice(3)), us = units();
  const off = won.reduce((a, n, i) => a + (unitOfList(i) < 0 ? n : 0), 0);
  return [...us.map((u, k) => k).filter(k => seats[k]).sort((a, b) => seats[b] - seats[a] || votes[b] - votes[a]).map(k => `${us[k].label} ${seats[k]}`),
    ...(off ? [`off ${off}`] : [])].join(" · ");
}
// the country's seats by coalition (sidesBar, as the US totals): two coalitions holding every seat
// face each other (the one further left on the spectrum on the left); one coalition alone faces
// everyone else (named by its list where that is one list: the Senate Pact against PiS); three
// blocks or more: tiles, as for the lists
function coalitionSeats(won) {
  const us = units(), groups = us.filter(u => u.group).sort((a, b) => unitSpectrum(a) - unitSpectrum(b));
  const total = race().seats, need = race().majority, needText = `${need} seats for a majority`;
  // a coalition as one block in its color, its count in its color, no list of its lists' seats under
  // the bar (decided December 13, 2026: the coalitions are the point here; each list's own seats are a
  // click away, without them)
  const part = (i, color) => { const c = listOf(i); return { label: c.label, title: c.title, seats: won[i], color: color ?? c.color, logo: c.logo, logoFull: c.code === "lewica" }; };
  const camp = u => ({ label: u.label, title: u.title ?? `${u.label}: the lists' seats added up`, avatarHtml: unitPic(u, 26), color: u.color, numColor: u.color, noList: true,
    parts: [{ label: u.label, title: u.label, seats: u.members.reduce((a, i) => a + won[i], 0), color: u.color }] });
  const [a, b] = groups;
  const inCamp = i => a.members.includes(i) || (b && b.members.includes(i));
  const rest = won.map((n, i) => i).filter(i => won[i] && !inCamp(i)).sort((x, y) => spectrumIndex(listOf(x).code) - spectrumIndex(listOf(y).code));
  // three blocks or more with seats (two coalitions and a list outside them, or three coalitions):
  // no two sides to set against each other, so the layout of every list, by block (decided
  // December 13, 2026): tiles with each block's count, the bar with the majority mark (the outermost
  // coalitions at its ends, everything else between them: seatsBar)
  if (b && (rest.length || groups.length > 2)) return unitTiles(won, election().national) + seatsBar(won, total, need) + majorityLine();
  if (b) return sidesBar(camp(a), camp(b), [], total, need, needText);
  // one coalition against everyone else: the coalition on its side of the spectrum (a right-wing one
  // on the right), everyone else on the other; their lists in the bar by the spectrum (the furthest
  // out at the end); their logos over their count. A single list there is itself (the Senate's PiS)
  const onRight = unitSpectrum(a) > race().spectrum.indexOf(null);
  const bar = onRight ? rest : [...rest].reverse();  // a right camp's parts run from the right edge inwards
  const one = rest.length === 1 ? listOf(rest[0]) : null;
  // no list of their seats under the bar (decided December 13, 2026, by the owner: the sum is above it,
  // each list's seats in the Votes list below); their logos over the count, their colors in the bar
  const others = { label: one ? one.label : "Everyone else", title: one ? one.title : "Every other list's seats", color: one ? one.color : colors.other,
    numColor: one ? one.color : undefined, avatarHtml: one ? logoPic(one) : logoStack(rest, 26), noList: true,
    parts: bar.map(i => part(i)), listParts: [...rest].sort((x, y) => natVotes(x) - natVotes(y)).map(i => part(i)) };
  return onRight ? sidesBar(others, camp(a), [], total, need, needText) : sidesBar(camp(a), others, [], total, need, needText);
}
// a coalition's picture: its own logo (the Senate Pact's), else its lists' logos (or abbreviation
// tiles) side by side, by national votes (decided December 13, 2026); width: room for `room` logos,
// so the rows line up
export function unitPic(u, size) {
  if (u.logo && partyLogos[u.logo]) return `<span class="avatar list-logo" aria-hidden="true"><img src="${logoOf(u.logo)}" alt=""></span>`;  // as a list's logo
  return u.group ? logoStack(u.members, size) : logoPic(listOf(u.members[0]));
}
// a coalition's lists for its picture, smallest first: members taken out of one list (independents,
// coalitions.js) once, as their list's tile
function picLists(members) {
  const by = new Map();
  for (const i of members) { const b = listOf(i).code.split("~")[0], x = by.get(b); by.set(b, x ? { i: natVotes(i) > natVotes(x.i) ? i : x.i, v: x.v + natVotes(i) } : { i, v: natVotes(i) }); }
  return [...by.values()].sort((a, b) => a.v - b.v).map(x => x.i);
}
export function logoStack(members, size, room = picLists(members).length) {
  const items = picLists(members).map(i => {
    const c = listOf(i);
    return c.logo ? `<span class="ls-item${c.code === "lewica" ? " full" : ""}"><img src="${c.logo}" alt=""></span>` : partyTile(c.code, c.k, c.color, " ls-item");
  }).join("");
  return `<span class="logo-stack" style="--s:${size}px;--room:${room}" aria-hidden="true">${items}</span>`;
}
// a coalition's picture in a list's place (36px): its own logo, else its lists' logos in a small grid,
// two a row (decided December 13, 2026: every row's name and bar start at one line, without blank space)
export function logoGrid(u) {
  if (u.logo && partyLogos[u.logo]) return `<span class="avatar list-logo" aria-hidden="true"><img src="${logoOf(u.logo)}" alt=""></span>`;
  const ls = picLists(u.members);
  const items = ls.slice(0, 4).map(i => {
    const c = listOf(i);
    return c.logo ? `<span class="lg-item${c.code === "lewica" ? " full" : ""}"><img src="${c.logo}" alt=""></span>` : partyTile(c.code, c.k, c.color, " lg-item");
  }).join("");
  return `<span class="logo-grid n${Math.min(ls.length, 4)}" aria-hidden="true">${items}</span>`;
}
// a coalition's votes, as a list's row: its picture, the total and its share
function coalitionRow(u, v, won) {
  const votes = u.members.reduce((a, i) => a + v[3 + i], 0), share = votes / v[2], seats = won ? u.members.reduce((a, i) => a + won[i], 0) : 0;
  return candRowHtml({ pic: logoGrid(u), label: u.title ? `<span title="${attr(u.title)}">${u.label}</span>` : u.label, winner: !!seats,  // bold with seats, as a list's row
    big: pct(share), bar: shareBar(share, u.color), small: `${fmtInt(votes)} votes${won ? ` · <b>${seats} ${seats === 1 ? "seat" : "seats"}</b>` : ""}` });
}

// The votes: the panel's shared rule (decided December 17, 2026, for every race: panelCands), every
// list with 2% or more of the votes here, any list with a seat here, and always the top two; the rest
// in Others, with "All 12 lists". With coalitions (decided December 13, 2026) the coalitions instead
// of their lists, in one list with the lists left alone, by votes; lists switched off go to Others
export function votesRows(v, won, nation) {
  const order = listOrder(v), noun = race().noun ?? "lists";
  const keepList = (i, rank) => rank < 2 || v[3 + i] / v[2] >= 0.02 || !!(won && won[i]);
  // "All 22 committees": members taken out of a list (independents one by one) are not counted again
  const count = order.filter(i => !listOf(i).code.includes("~")).length;
  if (!hasGroups()) {
    const { shown, more } = panelCands(order, v.slice(3), v[2], { keep: keepList, noun, count });
    const rest = v[2] - shown.reduce((a, i) => a + v[3 + i], 0);
    return shown.map(i => listRow(i, v, won, nation)).join("") + (rest ? othersRow(rest, v[2]) : "") + more;
  }
  const us = units(), sums = unitSums(v.slice(3));
  const ks = us.map((u, k) => k).filter(k => sums[k] > 0).sort((a, b) => sums[b] - sums[a]);
  const seatsOf = k => (won ? us[k].members.reduce((a, i) => a + won[i], 0) : 0);
  // by block: coalitions always, single lists by the same rule; lists switched off are in Others
  const { shown, more } = panelCands(ks, sums, v[2], { keep: (k, rank) => !!us[k].group || rank < 2 || sums[k] / v[2] >= 0.02 || !!seatsOf(k), noun, count });
  const rest = v[2] - shown.reduce((a, k) => a + sums[k], 0);
  return shown.map(k => (us[k].group ? coalitionRow(us[k], v, won) : listRow(us[k].members[0], v, won, nation))).join("") + (rest ? othersRow(rest, v[2]) : "") + more;
}
// a district's (or the country's) seats as tiles, by coalition: a coalition's picture, its count in
// its color, its name
export function unitTiles(won, row) {
  const us = units(), seats = unitSums(won), votes = unitSums(row.slice(3));
  return `<div class="seat-tiles units">${us.map((u, k) => k).filter(k => seats[k]).sort((a, b) => seats[b] - seats[a] || votes[b] - votes[a]).map(k => {
    const u = us[k], pic = u.group ? unitPic(u, 22) : logoPic(listOf(u.members[0]));
    return `<span class="seat-tile${u.group ? " group" : ""}" title="${attr(u.title ?? u.label)}">${pic}<span><b style="color:${u.color}">${seats[k]}</b><span>${u.label}</span></span></span>`;
  }).join("")}</div>`;
}
// the hover box's rows: the top three units here
export function tipRows(l) {
  return l.order.slice(0, 3).map((k, j) => {
    const u = U(k), share = l.u[k] / l.v[2], w = j === 0 && !l.tie ? " is-winner" : "";
    return `<span class="tip-name${w}">${u.label}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${u.color}"></span></span>`;
  }).join("");
}
// nothing to show in a place: the lists on the map were not on the ballot there (PJJ in Krosno; why,
// the data does not say: not standing, or not registered), or got no votes. stood(i): on the ballot there
export function emptyWhy(v, stood) {
  const all = units().flatMap(u => u.members), off = all.filter(i => !stood(i));
  return !v || !v[2] ? "No results" : off.length && off.length === all.length
    ? `${off.map(i => listOf(i).label).join(", ")} ${off.length > 1 ? "were" : "was"} not on the ballot here` : `No votes for these ${race().noun ?? "lists"} here`;
}
// the legend's notes: coalitions only added up (none for an alliance that stood as one, the Senate
// Pact), and a named coalition's note (its asterisk)
export function coalitionNotes() {
  const us = units();
  return (us.some(u => u.group && !u.real) ? `<span class="legend-note">${race().addedNote}</span>` : "")
    + us.filter(u => u.note).map(u => `<span class="legend-note">* ${keepTogether(u.note)}</span>`).join("");
}
// Winner and Margin legends: ls, the leads of the places on screen. Two leading: left to right as
// on the spectrum; more: by their national votes (decided December 13, 2026). Margin with two
// leading: one diverging scale, as the president's and the US maps; more: a row each
export function unitsLegend(ls, margin, bins) {
  const us = units(), grey = ls.some(l => l.tie);
  const natl = unitSums(election().national.slice(3)), ids = [...new Set(ls.filter(l => !l.tie).map(l => l.lead))];
  const leads = ids.sort((a, b) => (ids.length === 2 ? unitSpectrum(us[a]) - unitSpectrum(us[b]) : natl[b] - natl[a])).map(U);
  const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${c}"/></svg>`;
  if (single()) return scaleLegend([{ label: us[0].label, ramp: us[0].ramp }], shareBins()) + `<span>Share of the vote, %</span>`;
  const side = u => ({ label: u.label, ramp: u.ramp });
  if (margin) return (leads.length === 2 ? scaleLegend(leads.map(side), bins) : scaleRows(leads.map(side), bins)) + (grey ? `<span class="legend-side"><span>Lead over the next, in points</span><span class="key">${box(colors.other)}Tied</span></span>` : `<span>Lead over the next, in points</span>`);
  return leads.map(u => `<span class="key">${box(u.color)}${u.label}</span>`).join("") + (grey ? `<span class="key">${box(colors.other)}Tied</span>` : "");
}
