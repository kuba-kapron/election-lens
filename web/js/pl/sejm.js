// Poland's Sejm (December 12, 2026): 460 seats in 41 districts, shared out in each district among
// the lists past the threshold (D'Hondt). Votes exist at every level, seats only by district. The
// map: Winner | Share by district, voivodeship, powiat or gmina; a selected district opens into its
// gminas. The panel: the seats for the country, a district's seats and elected MPs, a place's votes.
import { state } from "../state.js";
import { attr, fmtInt, pct, points, stepOf } from "../format.js";
import { candRowHtml, flagBox, raceRow, scaleRows, shareBar, whoCell } from "../components.js";
import { badgeMarks } from "../map.js";
import { site } from "../site.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { LEVELS, LEVEL_OF_TYPE, TYPE_OF_LEVEL, depth, partyLogos, sej, sejm } from "./data.js";
import { CITY_EN, WARSAW, committeeFull, committeeShort, hintFor, parentName, partyTile, placeName, shortName, sortName } from "./names.js";
import { setSeatsOf, layer, listPlaces, parentOf, sejDistrictOf, sejLayer, sejShown, sejTarget, shownPlaces, targetOf } from "./map.js";
import { BINS } from "./president.js";

export const SEJM_YEARS = [2023];
export const MAJORITY = 231;
const election = () => sejm.elections[String(state.year)] ?? sejm.elections["2023"];
// Winner | Margin (decided December 12, 2026, by the owner: Margin, though no two lists dominate,
// which would give Share by the site's rule; the default with the map by district)
// Winner by district shows the seats (decided December 12, 2026: in districts with many seats the
// list that came first says little): one dot per seat (map.js), each district lightly tinted by the
// list with the most seats there. Below the districts there are no seats: Winner is the list first
const cmapS = () => (state.cmap === "margin" ? "margin" : state.level === "districts" ? "seats" : "winner");
// the list with the most seats in a district (more votes breaks a tie)
const seatLeader = d => { const e = election().districts[d]; return e.won.map((n, i) => i).sort((a, b) => e.won[b] - e.won[a] || e.row[3 + b] - e.row[3 + a])[0]; };
setSeatsOf(() => (cmapS() !== "seats" ? null : Object.entries(election().districts).map(([id, d]) => ({
  id, dots: d.won.map((n, i) => i).filter(i => d.won[i]).sort((a, b) => spectrumIndex(listOf(a).code) - spectrumIndex(listOf(b).code))
    .flatMap(i => Array(d.won[i]).fill(listOf(i).color)),
}))));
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
// the lists here by votes, the leader and its lead
export function leadOf(sel) {
  const v = rowOf(sel);
  if (!v || !v[2]) return null;
  const order = v.slice(3).map((_, i) => i).filter(i => v[3 + i] > 0).sort((a, b) => v[3 + b] - v[3 + a]);
  return { v, order, lead: order[0], m: (v[3 + order[0]] - (v[3 + order[1]] ?? 0)) / v[2] };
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
// the places above one: by district, a gmina's district; else the president's
export const sejParent = sel => (byDistrict() ? (sel.type === "gmina" ? { type: "district", id: sej.gminaDistrict[sel.id] } : { type: "nation" }) : parentOf(sel));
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
  if (sel.type === "district") return sel.id === "19" ? "The city of Warsaw, abroad and ships" : `Around ${districtPlaces(sel.id).join(", ")}`;
  if (byDistrict() && sel.type === "gmina") return `${districtLabel(sej.gminaDistrict[sel.id])}, Sejm`;
  return parentName(sel);
}

function fill(sel) {
  const l = leadOf(sel);
  if (!l) return colors.nodata;
  if (cmapS() === "seats") return listOf(sel.type === "district" ? seatLeader(sel.id) : l.lead).ramp[0];
  const c = listOf(l.lead);
  return cmapS() === "margin" ? c.ramp[stepOf(l.m, BINS)] : c.color;
}
const leanSpan = l => {
  if (!l) return "";
  const c = listOf(l.lead);
  return `<span class="mg" style="color:${c.color}">${c.label}+${points(l.m * 100)}</span>`;
};
const logoPic = c => (c.logo ? `<span class="avatar list-logo${c.code === "lewica" ? " full" : ""}" aria-hidden="true"><img src="${c.logo}" alt=""></span>`
  : partyTile(c.code, c.k, c.color, " avatar"));
// lists with seats, most seats first; a tie by votes there (decided December 12, 2026): row is the
// place's row (district or country)
const bySeats = (won, row) => won.map((n, i) => i).filter(i => won[i]).sort((a, b) => won[b] - won[a] || row[3 + b] - row[3 + a]);
// seats as a bar, the lists left to right (a district's, or the country's with the majority mark)
function seatsBar(won, total, need) {
  const order = won.map((n, i) => i).filter(i => won[i]).sort((a, b) => spectrumIndex(listOf(a).code) - spectrumIndex(listOf(b).code));
  const seg = i => { const c = listOf(i); return `<span style="width:${(won[i] / total) * 100}%;background:${c.color}" title="${attr(`${c.label}: ${won[i]}`)}"></span>`; };
  return `<div class="bar ev-bar stacked sides-bar"${need ? ` style="--need:${need / total}"` : ""}>${order.map(seg).join("")}${need ? `<i class="need" title="${need} seats for a majority"></i>` : ""}</div>`;
}
// the seats per list as tiles: logo, big count, name
const seatTiles = (won, row) => `<div class="seat-tiles">${bySeats(won, row).map(i => {
  const c = listOf(i);
  return `<span class="seat-tile" title="${attr(c.title)}">${logoPic(c)}<span><b>${won[i]}</b><span>${c.label}</span></span></span>`;
}).join("")}</div>`;
// one list's row: logo | name | share, the bar, then votes (and seats, where there are seats)
function listRow(i, v, won, nation) {
  const c = listOf(i), votes = v[3 + i], share = votes / v[2];
  const seats = won ? ` · <b>${won[i]} ${won[i] === 1 ? "seat" : "seats"}</b>` : "";
  const out = nation && !c.passed ? ` · under the ${c.coalition ? "8% threshold for coalitions" : "5% threshold"}` : "";
  return candRowHtml({ pic: logoPic(c), label: c.full, big: pct(share), winner: !!(won && won[i]),
    bar: shareBar(share, c.color), small: `${fmtInt(votes)} votes${seats}${out}` });
}
const head = (sel, where) => `<p class="kicker"><span>Sejm</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${sejPlaceName(sel)}</h2><p class="where">${where}</p>`;
const monthDay = iso => new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
const nationWon = () => {
  const e = election(), won = e.lists.map(() => 0);
  for (const d of Object.values(e.districts)) d.won.forEach((n, i) => { won[i] += n; });
  return won;
};

export const sejmView = {
  target: f => (byDistrict() ? sejTarget(f) : targetOf(f.properties.id)),
  redrawOnSelect: true,
  drawShapes() {
    for (const l of LEVELS) layer(l).attr("fill", f => fill({ type: TYPE_OF_LEVEL[l], id: f.properties.id }));
    sejLayer().attr("fill", f => fill({ type: "district", id: f.properties.id }));
  },
  tip(f, target) {
    const l = leadOf(target), name = sejPlaceName(target);
    const where = target.type === "district" ? `<span class="tip-note">${sejParentName(target)}</span>` : "";
    if (!l) return `<strong>${name}</strong>${where}<span class="tip-note">No results</span>`;
    const rows = l.order.slice(0, 3).map((i, j) => {
      const c = listOf(i), share = l.v[3 + i] / l.v[2], w = j === 0 ? " is-winner" : "";
      return `<span class="tip-name${w}">${c.label}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${c.color}"></span></span>`;
    }).join("");
    let extra = "";
    if (target.type === "district") {
      const d = election().districts[target.id], won = bySeats(d.won, d.row).map(i => [d.won[i], i]);
      extra = `<span class="tip-note">${d.seats} seats: ${won.map(([n, i]) => `${listOf(i).label} ${n}`).join(" · ")}</span>`;
    }
    const hint = target.type === "district" ? (sejDistrictOf(state.sel) !== target.id ? `<span class="hint">Click to see its gminas</span>` : "")
      : depth(target) < depth(state.sel) + 1 || target.type === "gmina" ? "" : hintFor(target);
    return `<strong>${name}</strong>${where}<span class="tip-rows">${rows}</span>${leanSpan(l)}${extra}${hint}`;
  },
  panel() {
    const s = state.sel, e = election(), l = leadOf(s);
    if (s.type === "nation") {
      const won = nationWon(), v = e.national;
      const order = l.order.filter(i => listOf(i).passed || v[3 + i] / v[2] >= 0.01);
      const rest = l.order.filter(i => !order.includes(i)).reduce((a, i) => a + v[3 + i], 0);
      return head(s, `${state.year} · ${monthDay(e.date)} · 460 seats in 41 districts`)
        + seatTiles(won, v) + seatsBar(won, 460, MAJORITY) + `<p class="tug-need">${MAJORITY} seats for a majority</p>`
        + `<h3 class="sub">Votes</h3><div class="cand">${order.map(i => listRow(i, v, won, true)).join("")}${rest ? candRowHtml({ pic: `<span class="avatar empty" aria-hidden="true"></span>`, label: "Others", big: pct(rest / v[2]), bar: shareBar(rest / v[2], "var(--muted)"), small: `${fmtInt(rest)} votes` }) : ""}</div>`
        + `<p class="note">${fmtInt(v[2])} valid votes · turnout ${pct(v[1] / v[0])}</p>`
        + `<p class="note">Each district's seats are shared out among the lists with 5% of the national vote (8% for a coalition of parties; a national minority's list is exempt), in proportion to their votes there (D'Hondt). Votes abroad and on ships count in district 19 (Warsaw).</p>`;
    }
    const where = `${state.year} · ${sejParentName(s)}`;
    if (!l) return head(s, where) + `<p class="empty">No results for this place.</p>`;
    const v = l.v;
    if (s.type === "district") {
      const d = e.districts[s.id];
      const order = l.order.filter(i => d.won[i] || v[3 + i] / v[2] >= 0.01);
      const rest = l.order.filter(i => !order.includes(i)).reduce((a, i) => a + v[3 + i], 0);
      return head(s, `${where} · ${d.seats} seats`) + seatTiles(d.won, d.row) + seatsBar(d.won, d.seats)
        + `<h3 class="sub">Votes</h3><div class="cand">${order.map(i => listRow(i, v, d.won)).join("")}${rest ? candRowHtml({ pic: `<span class="avatar empty" aria-hidden="true"></span>`, label: "Others", big: pct(rest / v[2]), bar: shareBar(rest / v[2], "var(--muted)"), small: `${fmtInt(rest)} votes` }) : ""}</div>`
        + `<p class="note">${fmtInt(v[2])} valid votes · turnout ${pct(v[1] / v[0])}</p>`
        + (s.id === "19" ? `<p class="note">The city of Warsaw, with the votes cast abroad and on ships.</p>` : "");
    }
    // a voivodeship, powiat or gmina: votes only (seats are shared out by district)
    const order = l.order.filter((i, k) => k < 2 || v[3 + i] / v[2] >= 0.01);
    const rest = l.order.filter(i => !order.includes(i)).reduce((a, i) => a + v[3 + i], 0);
    return head(s, where) + `<div class="cand">${order.map(i => listRow(i, v)).join("")}${rest ? candRowHtml({ pic: `<span class="avatar empty" aria-hidden="true"></span>`, label: "Others", big: pct(rest / v[2]), bar: shareBar(rest / v[2], "var(--muted)"), small: `${fmtInt(rest)} votes` }) : ""}</div>`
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
    const shownNow = byDistrict() ? sejShown() : shownPlaces();
    const leads = [...new Set(shownNow.map(s => leadOf(s)?.lead).filter(i => i != null))]
      .sort((a, b) => spectrumIndex(listOf(a).code) - spectrumIndex(listOf(b).code)).map(listOf);
    if (cmapS() === "seats") {
      const won = nationWon(), dot = c => `<svg class="sw dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="${c}"/></svg>`;
      return won.map((n, i) => i).filter(i => won[i]).sort((a, b) => spectrumIndex(listOf(a).code) - spectrumIndex(listOf(b).code))
        .map(i => `<span class="key" title="${attr(listOf(i).title)}">${dot(listOf(i).color)}${listOf(i).label}</span>`).join("")
        + `<span>One dot per seat; each district lightly tinted by the list with the most seats there</span>`;
    }
    if (cmapS() === "margin") return scaleRows(leads.map(c => ({ label: c.label, ramp: c.ramp })), BINS) + `<span>Lead over the next list, in points</span>`;
    const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${c}"/></svg>`;
    return leads.map(c => `<span class="key" title="${attr(c.title)}">${box(c.color)}${c.label}</span>`).join("");
  },
  // the Races card: by district, the 41 districts (their seats as a small bar) or a district's
  // gminas; else the places at the map's level, as for the president
  list(sel) {
    const e = election();
    let places, title;
    if (byDistrict()) {
      if (sel.type === "gmina") return null;
      places = sel.type === "nation" ? Object.keys(e.districts).map(id => ({ type: "district", id }))
        : Object.keys(e.gminaDistrict).filter(g => e.gminaDistrict[g] === sel.id).map(id => ({ type: "gmina", id }))
          .sort((a, b) => sortName(a).localeCompare(sortName(b), "pl"));
      title = sel.type === "nation" ? "Sejm districts" : `Gminas in ${sejPlaceName(sel)}`;
    } else {
      places = listPlaces(sel).sort((a, b) => sortName(a).localeCompare(sortName(b), "pl"));
      if (!places.length) return null;
      const kind = places.some(p => p.type === "gmina") ? "Gminas" : places[0].type === "powiat" ? "Powiats" : "Voivodeships";
      title = sel.type === "nation" ? kind : sel.id === WARSAW ? "Districts in Warsaw" : `${kind} in ${placeName(sel)}`;
    }
    const items = places.map(k => {
      const l = leadOf(k);
      if (!l) return null;
      const c = listOf(l.lead);
      const what = k.type === "district" ? `<span title="${attr(sejParentName(k))}">${k.id}. ${districtName(k.id)}</span>`
        : `<span title="${attr(`${placeName(k)}${parentName(k) ? `, ${parentName(k)}` : ""}`)}">${shortName(k)}</span>`;
      const seats = k.type === "district" ? `<span class="mini-seats" title="${attr(bySeats(e.districts[k.id].won, e.districts[k.id].row).map(i => `${listOf(i).label} ${e.districts[k.id].won[i]}`).join(" · "))}">${seatsBar(e.districts[k.id].won, e.districts[k.id].seats)}</span>` : "";
      // the spectrum order: the leader's place on it, then the lead
      return { m: l.m * (spectrumIndex(c.code) < 3 ? 1 : -1), html: raceRow(`data-go="${k.type}:${k.id}"`, what, whoCell(c.label), seats, leanSpan(l)) };
    }).filter(Boolean);
    return { title, items, cls: "places wide", first: byDistrict() && sel.type === "nation" ? "1st–" : undefined };
  },
  spectrum: () => ["Left and KO first", "PiS and Konfederacja first"],
  mapSeats: () => false,
  seatsLabel: "",
  history: () => "",
  badges: () => badgeMarks([]),
};
