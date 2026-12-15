// Poland's Sejm (December 12, 2026): 460 seats in 41 districts, shared out in each district among
// the lists past the threshold (D'Hondt). Votes exist at every level, seats only by district. The
// map: Winner | Share by district, voivodeship, powiat or gmina; a selected district opens into its
// gminas. The panel: the seats for the country, a district's seats and elected MPs, a place's votes.
import { state } from "../state.js";
import { attr, fmtInt, keepTogether, pct, points, stepOf } from "../format.js";
import { candRowHtml, flagBox, othersRow, panelCands, raceRow, scaleLegend, scaleRows, shareBar, sidesBar, whoCell } from "../components.js";
import { badgeMarks } from "../map.js";
import { site } from "../site.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { LEVELS, LEVEL_OF_TYPE, TYPE_OF_LEVEL, depth, partyLogos, sej, sejm } from "./data.js";
import { CITY_EN, WARSAW, committeeFull, committeeShort, hintFor, parentName, partyTile, placeName, shortName, sortName } from "./names.js";
import { soleDistrict, setSeatsOf, layer, sejKids, sejLeaf, sejLayer, sejParent, sejShown, sejTarget } from "./map.js";
import { BINS } from "./president.js";
import { fitBins } from "./groups.js";
import { custom, hasGroups, unitOfList, unitSums, units } from "./coalitions.js";

export const SEJM_YEARS = [2023];
export const MAJORITY = 231;
const election = () => sejm.elections[String(state.year)] ?? sejm.elections["2023"];
// Winner | Margin (decided December 12, 2026, by the owner: Margin, though no two lists dominate,
// which would give Share by the site's rule; the default with the map by district)
// Winner by district shows the seats (decided December 12, 2026: in districts with many seats the
// list that came first says little): one dot per seat (map.js), each district lightly tinted by the
// list with the most seats there. Below the districts there are no seats: Winner is the list first
const cmapS = () => (state.cmap === "margin" ? "margin" : state.level === "districts" ? "seats" : "winner");
// the unit (a list, or a coalition: coalitions.js) with the most seats in a district (more votes
// breaks a tie); -1 when every list with seats there is off
function seatLeader(d) {
  const e = election().districts[d], seats = unitSums(e.won), votes = unitSums(e.row.slice(3));
  const k = seats.map((n, i) => i).sort((a, b) => seats[b] - seats[a] || votes[b] - votes[a])[0];
  return k != null && seats[k] ? k : -1;
}
// a list's national votes: inside a coalition its lists go by these, most first (decided December 13, 2026)
const natVotes = i => -election().national[3 + i];
// a unit's place on the spectrum: its largest list's
const unitSpectrum = u => spectrumIndex(election().lists[u.lead]);
// the seat dots: by unit left to right, each unit's lists left to right; a list switched off grey
setSeatsOf(() => (cmapS() !== "seats" ? null : Object.entries(election().districts).map(([id, d]) => {
  const us = units(), key = i => { const k = unitOfList(i); return k < 0 ? [99, spectrumIndex(listOf(i).code)] : [unitSpectrum(us[k]), natVotes(i), k]; };
  return { id, dots: d.won.map((n, i) => i).filter(i => d.won[i]).sort((a, b) => d3.ascending(key(a)[0], key(b)[0]) || d3.ascending(key(a)[2], key(b)[2]) || d3.ascending(key(a)[1], key(b)[1]))
    .flatMap(i => Array(d.won[i]).fill(unitOfList(i) < 0 ? colors.other : us[unitOfList(i)].color)) };
})));
const byDistrict = () => state.level === "districts";
// lists left to right as on the political spectrum (the seats bar, the legend); minor ones in the middle
const SPECTRUM = ["lewica", "ko", "td", null, "bs", "mn", "pis", "konf"];
const spectrumIndex = code => SPECTRUM.indexOf(SPECTRUM.includes(code) ? code : null);

// a list: its code, short label (the abbreviation, else the name: English Wikipedia's on /en/),
// full name (hover), color and logo; a list without a color of its own is grey
export function listOf(i) {
  const e = election(), code = e.lists[i], k = e.committees[code], name = site.lang === "pl" ? k.pl : k.en;
  return { i, code, k, label: committeeShort(code, k) ?? name, full: committeeFull(code, k), title: name, color: committeeColor(code), ramp: committeeRamp(code),
    logo: partyLogos[code] ? `/img/parties/pl/${partyLogos[code]}` : null,
    passed: e.passed.includes(code), coalition: k.coalition, minority: k.minority, share: e.threshold[code] };
}
// a place's row: [eligible voters, valid ballots, valid votes, votes per list (the national order)]
export function rowOf(sel) {
  const e = election();
  if (sel.type === "nation") return e.national;
  if (sel.type === "district") return e.districts[sel.id]?.row;
  return e[LEVEL_OF_TYPE[sel.type]]?.[sel.id];
}
// the lists here by votes (the panel's rows)
const listOrder = v => v.slice(3).map((_, i) => i).filter(i => v[3 + i] > 0).sort((a, b) => v[3 + b] - v[3 + a]);
// the units here (each list alone, or coalitions: coalitions.js) by votes, the leader, its share of
// every valid vote and its lead over the next (null with one unit); a tie; null without votes
export function leadOf(sel) {
  const v = rowOf(sel);
  if (!v || !v[2]) return null;
  const u = unitSums(v.slice(3)), order = u.map((_, k) => k).filter(k => u[k] > 0).sort((a, b) => u[b] - u[a]);
  if (!order.length) return null;
  const [a, b] = order;
  return { v, u, order, lead: a, share: u[a] / v[2], m: units().length < 2 ? null : (u[a] - (u[b] ?? 0)) / v[2], tie: b != null && u[a] === u[b] };
}
const U = k => units()[k];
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
// one unit left on the map: its share, on steps fitted to its results in the gminas (as Combine)
const single = () => units().length === 1;
let binsFor = null;
function shareBins() {
  if (binsFor?.us !== units()) binsFor = { us: units(), bins: fitBins(Object.values(election().gminas).map(v => (v[2] ? unitSums(v.slice(3))[0] / v[2] : null))) };
  return binsFor.bins;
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
  if (cmapS() === "seats") {
    const k = sel.type === "district" ? seatLeader(sel.id) : l.lead;
    return k < 0 ? colors.ramp.other[0] : U(k).ramp[0];
  }
  if (l.tie) return colors.other;
  const u = U(l.lead);
  if (single()) return u.ramp[stepOf(l.share, shareBins())];
  return cmapS() === "margin" ? u.ramp[stepOf(l.m, BINS)] : u.color;
}
// a unit's name before its lead: "KO+12.3"; a coalition only its color and "+3.1" (its name is
// next to it in the list and the hover box)
const short = u => (u.group ? "" : u.label);
const leanSpan = l => {
  if (!l) return "";
  if (l.tie) return `<span class="mg">Tied</span>`;
  const u = U(l.lead);
  return `<span class="mg" style="color:${u.color}">${l.m == null ? `${u.label} ${pct(l.share)}` : `${short(u)}+${points(l.m * 100)}`}</span>`;
};
const logoPic = c => (c.logo ? `<span class="avatar list-logo${c.code === "lewica" ? " full" : ""}" aria-hidden="true"><img src="${c.logo}" alt=""></span>`
  : partyTile(c.code, c.k, c.color, " avatar"));
// lists with seats, most seats first; a tie by votes there (decided December 12, 2026): row is the
// place's row (district or country)
const bySeats = (won, row) => won.map((n, i) => i).filter(i => won[i]).sort((a, b) => won[b] - won[a] || row[3 + b] - row[3 + a]);
// seats as a bar, the lists left to right (a district's, or the country's with the majority mark);
// with coalitions, in their colors, coalition by coalition (a list switched off grey)
function seatsBar(won, total, need) {
  const us = units(), byUnit = hasGroups();
  // with two coalitions or more: the leftmost coalition at the left end, the rightmost at the right,
  // every other block between them by the spectrum (decided December 13, 2026)
  const gs = us.filter(u => u.group).sort((a, b) => unitSpectrum(a) - unitSpectrum(b)), ends = gs.length > 1 ? [gs[0], gs[gs.length - 1]] : [];
  const place = (u, i) => (u === ends[0] ? -1 : u === ends[1] ? 999 : u ? unitSpectrum(u) : spectrumIndex(listOf(i).code));
  const key = i => { const k = unitOfList(i), u = k < 0 ? null : us[k]; return byUnit ? [place(u, i), k, u ? natVotes(i) : 0] : [0, 0, spectrumIndex(listOf(i).code)]; };
  const order = won.map((n, i) => i).filter(i => won[i]).sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
  const paint = i => (!byUnit ? listOf(i).color : unitOfList(i) < 0 ? colors.other : us[unitOfList(i)].color);
  const seg = i => { const c = listOf(i); return `<span style="width:${(won[i] / total) * 100}%;background:${paint(i)}" title="${attr(`${c.label}: ${won[i]}`)}"></span>`; };
  return `<div class="bar ev-bar stacked sides-bar"${need ? ` style="--need:${need / total}"` : ""}>${order.map(seg).join("")}${need ? `<i class="need" title="${need} seats for a majority"></i>` : ""}</div>`;
}
// the seats per list as tiles in three columns, lined up (decided December 13, 2026): logo, the count
// in the list's color (as the US totals), name
const seatTiles = (won, row) => `<div class="seat-tiles">${bySeats(won, row).map(i => {
  const c = listOf(i);
  return `<span class="seat-tile" title="${attr(c.title)}">${logoPic(c)}<span><b style="color:${c.color}">${won[i]}</b><span>${c.label}</span></span></span>`;
}).join("")}</div>`;
// one list's row: logo | name | share, the bar, then votes (and seats, where there are seats)
function listRow(i, v, won, nation) {
  const c = listOf(i), votes = v[3 + i], share = votes / v[2];
  const seats = won ? ` · <b>${won[i]} ${won[i] === 1 ? "seat" : "seats"}</b>` : "";
  const out = nation && !c.passed ? ` · under the ${c.coalition ? "8% threshold for coalitions" : "5% threshold"}` : "";
  return candRowHtml({ pic: logoPic(c), label: c.full, big: pct(share), winner: !!(won && won[i]),
    bar: shareBar(share, c.color), small: `${fmtInt(votes)} votes${seats}${out}` });
}
const head = (sel, where) => `<p class="kicker"><span>Sejm</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${sejPlaceName(sel)}</h2><p class="where">${keepTogether(where)}</p>`;
const monthDay = iso => new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
const nationWon = () => {
  const e = election(), won = e.lists.map(() => 0);
  for (const d of Object.values(e.districts)) d.won.forEach((n, i) => { won[i] += n; });
  return won;
};

// "KO 5 · PiS 5 · TD 2", or by coalition: "KO + TD + Left 8 · PiS + Konf. 6"
function seatsLine(won, row) {
  const seats = unitSums(won);
  // by list where there are no coalitions, or none of the blocks on the map won a seat here
  if (!hasGroups() || !seats.some(Boolean)) return bySeats(won, row).map(i => `${listOf(i).label} ${won[i]}`).join(" · ");
  const votes = unitSums(row.slice(3)), us = units();
  const off = won.reduce((a, n, i) => a + (unitOfList(i) < 0 ? n : 0), 0);
  return [...us.map((u, k) => k).filter(k => seats[k]).sort((a, b) => seats[b] - seats[a] || votes[b] - votes[a]).map(k => `${us[k].label} ${seats[k]}`),
    ...(off ? [`off ${off}`] : [])].join(" · ");
}
// the country's seats by coalition (sidesBar, as the Senate's camps): two coalitions holding every
// seat face each other (the one further left on the spectrum on the left); one coalition alone faces
// everyone else; three blocks or more: tiles, as for the lists
function coalitionSeats(won) {
  const us = units(), groups = us.filter(u => u.group).sort((a, b) => unitSpectrum(a) - unitSpectrum(b));
  // a coalition as one block in its color, its count in its color, no list of its lists' seats under
  // the bar (decided December 13, 2026: the coalitions are the point here; each list's own seats are a
  // click away, without them)
  const part = (i, color) => { const c = listOf(i); return { label: c.label, title: c.title, seats: won[i], color: color ?? c.color, logo: c.logo, logoFull: c.code === "lewica" }; };
  const camp = u => ({ label: u.label, title: u.title ?? `${u.label}: the lists' seats added up`, avatarHtml: logoStack(u.members, 26), color: u.color, numColor: u.color, noList: true,
    parts: [{ label: u.label, title: u.label, seats: u.members.reduce((a, i) => a + won[i], 0), color: u.color }] });
  const [a, b] = groups;
  const inCamp = i => a.members.includes(i) || (b && b.members.includes(i));
  const rest = won.map((n, i) => i).filter(i => won[i] && !inCamp(i)).sort((x, y) => spectrumIndex(listOf(x).code) - spectrumIndex(listOf(y).code));
  // three blocks or more with seats (two coalitions and a list outside them, or three coalitions):
  // no two sides to set against each other, so the layout of every list, by block (decided
  // December 13, 2026): tiles with each block's count, the bar with the majority mark (the outermost
  // coalitions at its ends, everything else between them: seatsBar)
  if (b && (rest.length || groups.length > 2)) return unitTiles(won, election().national) + seatsBar(won, 460, MAJORITY) + `<p class="tug-need">${MAJORITY} seats for a majority</p>`;
  if (b) return sidesBar(camp(a), camp(b), [], 460, MAJORITY, `${MAJORITY} seats for a majority`);
  // one coalition against everyone else: the coalition on its side of the spectrum (a right-wing one
  // on the right), everyone else on the other; their lists in the bar by the spectrum (the furthest
  // out at the end), in the list under it by votes; their logos over their count
  const onRight = unitSpectrum(a) > SPECTRUM.indexOf(null);
  const bar = onRight ? rest : [...rest].reverse();  // a right camp's parts run from the right edge inwards
  // no list of their seats under the bar (decided December 13, 2026, by the owner: the sum is above it,
  // each list's seats in the Votes list below); their logos over the count, their colors in the bar
  const others = { label: "Everyone else", title: "Every other list's seats", color: colors.other, avatarHtml: logoStack(rest, 26), noList: true,
    parts: bar.map(i => part(i)), listParts: [...rest].sort((x, y) => natVotes(x) - natVotes(y)).map(i => part(i)) };
  return (onRight ? sidesBar(others, camp(a), [], 460, MAJORITY, `${MAJORITY} seats for a majority`) : sidesBar(camp(a), others, [], 460, MAJORITY, `${MAJORITY} seats for a majority`));
}
// a coalition's picture: its lists' logos (or abbreviation tiles) side by side, by national votes (decided December 13, 2026); width: room for `room` logos, so the rows line up
function logoStack(members, size, room = members.length) {
  const items = [...members].sort((a, b) => natVotes(a) - natVotes(b)).map(i => {
    const c = listOf(i);
    return c.logo ? `<span class="ls-item${c.code === "lewica" ? " full" : ""}"><img src="${c.logo}" alt=""></span>` : partyTile(c.code, c.k, c.color, " ls-item");
  }).join("");
  return `<span class="logo-stack" style="--s:${size}px;--room:${room}" aria-hidden="true">${items}</span>`;
}
// a coalition's picture in a list's place (36px): its lists' logos in a small grid, two a row
// (decided December 13, 2026: every row's name and bar start at one line, without blank space)
function logoGrid(members) {
  const items = [...members].sort((a, b) => natVotes(a) - natVotes(b)).slice(0, 4).map(i => {
    const c = listOf(i);
    return c.logo ? `<span class="lg-item${c.code === "lewica" ? " full" : ""}"><img src="${c.logo}" alt=""></span>` : partyTile(c.code, c.k, c.color, " lg-item");
  }).join("");
  return `<span class="logo-grid n${Math.min(members.length, 4)}" aria-hidden="true">${items}</span>`;
}
// a coalition's votes, as a list's row: its lists' logos, the total and its share
function coalitionRow(u, v, won) {
  const votes = u.members.reduce((a, i) => a + v[3 + i], 0), share = votes / v[2], seats = won ? u.members.reduce((a, i) => a + won[i], 0) : 0;
  return candRowHtml({ pic: logoGrid(u.members), label: u.title ? `<span title="${attr(u.title)}">${u.label}</span>` : u.label, winner: !!seats,  // bold with seats, as a list's row
    big: pct(share), bar: shareBar(share, u.color), small: `${fmtInt(votes)} votes${won ? ` · <b>${seats} seats</b>` : ""}` });
}

// The votes: every list (those with 1% and more, or seats, and always the top two), then Others. With
// coalitions (decided December 13, 2026) the coalitions instead of their lists, in one list with
// the lists left alone, by votes; lists switched off go to Others. keep(i, rank): a list shown alone
// The national lists (on the ballot in every district) and any list with seats here; the others in
// Others, with "All 12 lists" (decided December 13, 2026): the shared panelCands, with the Sejm's rule;
// a smaller list with more votes here than a national one is shown too
const isNational = i => Object.values(election().districts).every(d => d.stood.includes(i));
function votesRows(v, won) {
  // a smaller list shows too where it beat a national one here (the German Minority in Opole Silesia)
  const order = listOrder(v), floor = Math.min(...order.filter(isNational).map(i => v[3 + i]));
  const keepList = i => isNational(i) || !!(won && won[i]) || v[3 + i] > floor;
  const nation = rowOf(state.sel) === election().national;
  if (!hasGroups()) {
    const { shown, more } = panelCands(order, v.slice(3), v[2], { keep: keepList, noun: "lists" });
    const rest = v[2] - shown.reduce((a, i) => a + v[3 + i], 0);
    return shown.map(i => listRow(i, v, won, nation)).join("") + (rest ? othersRow(rest, v[2]) : "") + more;
  }
  const us = units(), sums = unitSums(v.slice(3));
  const ks = us.map((u, k) => k).filter(k => sums[k] > 0).sort((a, b) => sums[b] - sums[a]);
  // by block: coalitions always, single lists by the same rule; lists switched off are in Others
  const { shown, more } = panelCands(ks, sums, v[2], { keep: k => !!us[k].group || keepList(us[k].members[0]), noun: "lists", count: order.length });
  const rest = v[2] - shown.reduce((a, k) => a + sums[k], 0);
  return shown.map(k => (us[k].group ? coalitionRow(us[k], v, won) : listRow(us[k].members[0], v, won, nation))).join("") + (rest ? othersRow(rest, v[2]) : "") + more;
}
// a district's seats as tiles, by coalition: a coalition's logos, its count in its color, its name
function unitTiles(won, row) {
  const us = units(), seats = unitSums(won), votes = unitSums(row.slice(3));
  return `<div class="seat-tiles units">${us.map((u, k) => k).filter(k => seats[k]).sort((a, b) => seats[b] - seats[a] || votes[b] - votes[a]).map(k => {
    const u = us[k], pic = u.group ? logoStack(u.members, 22) : logoPic(listOf(u.members[0]));
    return `<span class="seat-tile${u.group ? " group" : ""}" title="${attr(u.title ?? u.label)}">${pic}<span><b style="color:${u.color}">${seats[k]}</b><span>${u.label}</span></span></span>`;
  }).join("")}</div>`;
}

export const sejmView = {
  target: f => sejTarget(f),
  redrawOnSelect: true,
  drawShapes() {
    for (const l of LEVELS) layer(l).attr("fill", f => fill({ type: TYPE_OF_LEVEL[l], id: f.properties.id }));
    sejLayer().attr("fill", f => fill({ type: "district", id: f.properties.id }));
  },
  tip(f, target) {
    // a voivodeship that is one district, hovered as a voivodeship: its name, the district under it
    const asVoiv = target.type === "district" && f.properties.id.length === 2 && !sej.isDistrict.has(f);
    const l = leadOf(target), name = asVoiv ? placeName({ type: "voivodeship", id: f.properties.id }) : sejPlaceName(target);
    const where = target.type === "district" ? `<span class="tip-note">${asVoiv ? `${sejPlaceName(target)}: the whole voivodeship` : sejParentName(target)}</span>` : "";
    if (!l) {
      // nothing to show here: the lists on the map were not on the ballot (PJJ in Krosno; why, the data
      // does not say: not standing, or not registered), or got no votes
      const v = rowOf(target), off = units().flatMap(u => u.members).filter(i => !stoodIn(target, i));
      const why = !v || !v[2] ? "No results" : off.length && off.length === units().flatMap(u => u.members).length
        ? `${off.map(i => listOf(i).label).join(", ")} ${off.length > 1 ? "were" : "was"} not on the ballot here` : "No votes for these lists here";
      return `<strong>${name}</strong>${where}<span class="tip-note">${why}</span>`;
    }
    const rows = l.order.slice(0, 3).map((k, j) => {
      const u = U(k), share = l.u[k] / l.v[2], w = j === 0 && !l.tie ? " is-winner" : "";
      return `<span class="tip-name${w}">${u.label}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${u.color}"></span></span>`;
    }).join("");
    let extra = "";
    if (target.type === "district") {
      const d = election().districts[target.id];
      extra = `<span class="tip-note">${d.seats} seats: ${seatsLine(d.won, d.row)}</span>`;
    }
    // what a click opens: the place's districts, powiats or gminas (not one already open)
    const open = (() => { for (let p = state.sel; p.type !== "nation"; p = sejParent(p)) if (p.type === target.type && p.id === target.id) return true; return false; })();
    const kids = !open && !sejLeaf(target) ? sejKids(target) : [];
    const hint = kids.length ? `<span class="hint">Click to see its ${{ district: "districts", powiat: "powiats", gmina: "gminas" }[kids[0].type]}</span>` : "";
    // one block on the map: its share is already in its row
    return `<strong>${name}</strong>${where}<span class="tip-rows">${rows}</span>${single() ? "" : leanSpan(l)}${extra}${hint}`;
  },
  panel() {
    const s = state.sel, e = election(), v0 = rowOf(s);
    const l = v0 && v0[2] ? { v: v0, order: listOrder(v0) } : null;
    if (s.type === "nation") {
      const won = nationWon(), v = e.national;
      return head(s, `${state.year} · ${monthDay(e.date)} · 460 seats in 41 districts`)
        + (hasGroups() ? coalitionSeats(won) : seatTiles(won, v) + seatsBar(won, 460, MAJORITY) + `<p class="tug-need">${MAJORITY} seats for a majority</p>`)
        + `<h3 class="sub">Votes</h3><div class="cand">${votesRows(v, won)}</div>`
        + `<p class="note">${fmtInt(v[2])} valid votes · turnout ${pct(v[1] / v[0])}</p>`
        + `<p class="note">Each district's seats are shared out among the lists with 5% of the national vote (8% for a coalition of parties; a national minority's list is exempt), in proportion to their votes there (D'Hondt). Votes abroad and on ships count in district 19 (Warsaw).</p>`;
    }
    const where = [state.year, sejParentName(s)].filter(Boolean).join(" · ");
    if (!l) return head(s, where) + `<p class="empty">No results for this place.</p>`;
    const v = l.v;
    if (s.type === "district") {
      const d = e.districts[s.id];
      return head(s, `${where} · ${d.seats} seats`) + (hasGroups() ? unitTiles(d.won, d.row) : seatTiles(d.won, d.row)) + seatsBar(d.won, d.seats)
        + `<h3 class="sub">Votes</h3><div class="cand">${votesRows(v, d.won)}</div>`
        + `<p class="note">${fmtInt(v[2])} valid votes · turnout ${pct(v[1] / v[0])}</p>`
        + (s.id === "19" ? `<p class="note">The city of Warsaw, with the votes cast abroad and on ships.</p>` : "");
    }
    // a voivodeship, powiat or gmina: votes only (seats are shared out by district)
    return head(s, where) + `<div class="cand">${votesRows(v, null)}</div>`
      + `<p class="note">${fmtInt(v[2])} valid votes · turnout ${pct(v[1] / v[0])}</p>`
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
    const shownNow = sejShown(), us = units();
    const note = (hasGroups() ? `<span class="legend-note">A coalition's votes and seats are its lists' added up: not a new count of seats, which would need to know how their voters would vote for a joint list.</span>` : "")
      + units().filter(u => u.note).map(u => `<span class="legend-note">* ${keepTogether(u.note)}</span>`).join("");
    if (!us.length) return `<span>Every list is off: tick one or more under Coalitions</span>`;
    const ls = shownNow.map(s => leadOf(s)).filter(Boolean), grey = ls.some(l => l.tie);
    // two leading: left to right as on the spectrum; more: by their national votes (decided December 13, 2026)
    const natl = unitSums(election().national.slice(3)), ids = [...new Set(ls.filter(l => !l.tie).map(l => l.lead))];
    const leads = ids.sort((a, b) => (ids.length === 2 ? unitSpectrum(us[a]) - unitSpectrum(us[b]) : natl[b] - natl[a])).map(U);
    const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${c}"/></svg>`;
    if (cmapS() === "seats") {
      const won = nationWon(), seats = unitSums(won), dot = c => `<svg class="sw dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="${c}"/></svg>`;
      const off = won.some((n, i) => n && unitOfList(i) < 0);
      return us.map((u, k) => k).filter(k => seats[k]).sort((a, b) => unitSpectrum(us[a]) - unitSpectrum(us[b]))
        .map(k => `<span class="key">${dot(us[k].color)}${us[k].label}</span>`).join("") + (off ? `<span class="key">${dot(colors.other)}Lists switched off</span>` : "")
        + `<span>One dot per seat; each district lightly tinted by the ${hasGroups() ? "coalition or list" : "list"} with the most seats there</span>` + note;
    }
    if (single()) return scaleLegend([{ label: us[0].label, ramp: us[0].ramp }], shareBins()) + `<span>Share of the vote, %</span>` + note;
    const tied = grey ? `<span class="key">${box(colors.other)}Tied</span>` : "";
    // two leading on screen (KO and PiS; two coalitions): one diverging scale, left to right as on
    // the spectrum, as the president's and the US maps; more: a row each
    const side = u => ({ label: u.label, ramp: u.ramp });
    if (cmapS() === "margin") return (leads.length === 2 ? scaleLegend(leads.map(side), BINS) : scaleRows(leads.map(side), BINS)) + (grey ? `<span class="legend-side"><span>Lead over the next, in points</span><span class="key">${box(colors.other)}Tied</span></span>` : `<span>Lead over the next, in points</span>`) + note;
    return leads.map(u => `<span class="key">${box(u.color)}${u.label}</span>`).join("") + tied + note;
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
    // the 41 districts: their seat bars in a column of their own, every column a fixed width so the
    // bars line up (decided December 13, 2026); the leader's column narrow (an abbreviation), wider
    // with coalitions (their names)
    const seatList = type === "district";
    return { title, items, cls: `places wide${seatList ? ` seat-list${hasGroups() ? " units" : ""}` : ""}`, first: seatList ? "1st–" : undefined };
  },
  spectrum: () => ["Left and KO first", "PiS and Konfederacja first"],
  mapSeats: () => false,
  seatsLabel: "",
  history: () => "",
  badges: () => badgeMarks([]),
};
