// Poland's Senate (December 11, 2026): 100 districts, one seat each, most votes wins. The map by
// district (Winner | Margin), or by gmina; a selected district opens into its gminas (and, in
// Wrocław, Łódź and Kraków, the city's part in it). The panel: the seats for the whole country, a
// district's candidates; the Races card lists the districts, or a district's gminas.
import { state } from "../state.js";
import { attr, fmtInt, pct, points, stepOf, keepTogether } from "../format.js";
import { othersRow, panelCands, raceRow, scaleRows, sidesBar, whoCell, fitName } from "../components.js";
import { badgeMarks } from "../map.js";
import { personRow } from "./components.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { partyLogos, senate } from "./data.js";
import { WARSAW, committeeShort, partyTile, placeName as gminaName } from "./names.js";
import { senDistrictOf, senLayer, senShown, senTarget } from "./map.js";
import { BINS } from "./president.js";
import { flagBox } from "../components.js";
import { site } from "../site.js";

export const SENATE_YEARS = [2023];
const election = () => senate.elections[String(state.year)] ?? senate.elections["2023"];
const cmapS = () => (state.cmap === "margin" ? "margin" : "winner");
// committees left to right as on the political spectrum (the seats bar, the legend)
const SPECTRUM = ["lewica", "ko", "td", "pakt", null, "bs", "pis", "konf"];
const spectrumIndex = code => SPECTRUM.indexOf(SPECTRUM.includes(code) ? code : null);

// a candidate as the shared rows want it: the name, and the committee as a party tag ("(KO)",
// the full name on hover); a voters' committee or minor party has no tag, its name on hover
export function candOf(i) {
  const c = election().candidates[i], k = election().committees[c.committee];
  return { ...c, party: k ? { abbr: committeeShort(c.committee, k), en: k.en, pl: k.pl } : null, color: committeeColor(c.committee), noPhoto: true };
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
// who led here, by how much (share of valid votes) and in what order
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
export const senParentName = sel => (sel.type === "unit" ? `${districtLabel(senDistrictOf(sel))}, Senate` : sel.type === "district" ? `Around ${districtPlaces(sel.id).join(", ")}` : "");

function fill(sel) {
  const l = leadOf(sel);
  if (!l) return colors.nodata;
  const code = election().candidates[l.lead].committee;
  return cmapS() === "margin" ? committeeRamp(code)[stepOf(l.m, BINS)] : committeeColor(code);
}
const leanSpan = l => {
  if (!l) return "";
  const c = candOf(l.lead);
  return `<span class="mg" style="color:${c.color}">${c.party?.abbr ?? "Ind."}+${points(l.m * 100)}</span>`;
};
const partyTitle = p => (site.lang === "pl" ? p.pl : p.en);
const tag = c => (c.party ? ` <span class="party-tag" title="${attr(partyTitle(c.party))}">(${c.party.abbr})</span>`
  : c.committee_name ? ` <span class="party-tag" title="${attr(c.committee_name)}">(other)</span>` : "");

export const senateView = {
  target: f => senTarget(f),
  redrawOnSelect: true,
  drawShapes() {
    senLayer("units").attr("fill", f => fill({ type: "unit", id: f.properties.id }));
    senLayer("districts").attr("fill", f => fill({ type: "district", id: f.properties.id }));
  },
  tip(f, target) {
    const l = leadOf(target), name = senPlaceName(target);
    const where = target.type === "district" ? `<span class="tip-note">${senParentName(target)}</span>` : "";
    if (!l) return `<strong>${name}</strong>${where}<span class="tip-note">No results</span>`;
    const rows = l.order.slice(0, 2).map((k, j) => {
      const c = candOf(l.cands[k]), share = l.v[3 + k] / l.v[2], w = j === 0 ? " is-winner" : "";
      return `<span class="tip-name${w}">${c.name.split(" ").slice(1).join(" ")}${tag(c)}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${c.color}"></span></span>`;
    }).join("");
    const hint = target.type === "district" && senDistrictOf(state.sel) !== target.id ? `<span class="hint">Click to see its gminas</span>` : "";
    return `<strong>${name}</strong>${where}<span class="tip-rows">${rows}</span>${leanSpan(l)}${hint}`;
  },
  panel() {
    const s = state.sel, e = election();
    const head = (where) => `<p class="kicker"><span>Senate</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${senPlaceName(s)}</h2><p class="where">${keepTogether(where)}</p>`;
    if (s.type === "nation") {
      // the Senate Pact's seats (its parties', its independents', and the one it backed informally)
      // against PiS; anyone else in the middle
      const won = e.candidates.filter(c => c.won), count = f => won.filter(f).length;
      const part = (code, label, title, f) => ({ label, title, seats: count(f), color: committeeColor(code),
        logo: partyLogos[code] ? `/img/parties/pl/${partyLogos[code]}` : null, logoFull: code === "lewica",  // Lewica's is a colored square
        tile: code && e.committees[code] ? partyTile(code, e.committees[code], committeeColor(code), " small") : null });  // no logo: its abbreviation
      const left = { label: "Senate Pact", initials: "SP", color: committeeColor("ko"),
        logo: partyLogos["senate-pact"] ? `/img/parties/pl/${partyLogos["senate-pact"]}` : null, title: "Pakt Senacki: the opposition's joint candidates (KO, Third Way, the Left and independents)", parts: [
        part("ko", "KO", e.committees.ko.en, c => c.pact === "pact" && c.committee === "ko"),
        part("td", "TD", e.committees.td.en, c => c.pact === "pact" && c.committee === "td"),
        part("lewica", committeeShort("lewica", e.committees.lewica), e.committees.lewica.en, c => c.pact === "pact" && c.committee === "lewica"),
        part("pakt", "Independents", "Independents who ran as the pact's candidates", c => c.pact === "pact" && c.committee === "pakt"),
        part(null, "Backed", "Independents the pact backed informally by not standing against them", c => c.pact === "backed"),
      ] };
      const right = { label: "PiS", title: e.committees.pis.en, initials: "PiS", color: committeeColor("pis"),
        logo: partyLogos.pis ? `/img/parties/pl/${partyLogos.pis}` : null, parts: [part("pis", "PiS", e.committees.pis.en, c => c.committee === "pis")] };
      const middle = [part(null, "Others", "Others", c => !c.pact && c.committee !== "pis")];
      const n = e.national;
      return head(`${state.year} · ${new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })} · 100 districts, one seat each`)
        + sidesBar(left, right, middle, 100, 51, "51 seats for a majority")
        + `<p class="note">${fmtInt(n[2])} valid votes · turnout ${pct(n[1] / n[0])}</p>`
        + `<p class="note">The candidate with the most votes in each district wins its seat. Votes abroad and on ships count in district 44 (central Warsaw).</p>`;
    }
    const l = leadOf(s);
    const where = s.type === "district" ? `${state.year} · ${senParentName(s)}` : `${state.year} · ${senParentName(s)}`;
    let html = head(where);
    if (!l) return html + `<p class="empty">No results for this place.</p>`;
    const v = l.v, total = v[2];
    const { shown, more } = panelCands(l.order, v.slice(3), total);
    const rest = total - shown.reduce((a, k) => a + v[3 + k], 0);
    const rowsHtml = shown.map((k, j) => {
      const c = candOf(l.cands[k]);
      return personRow({ ...c, name: c.name }, v[3 + k], total, s.type === "district" && j === 0, j === 0 ? v[3 + l.order[0]] - v[3 + l.order[1]] : 0, c.color);
    }).join("") + (rest > 0 ? othersRow(rest, total) : "") + more;
    const facts = [`${fmtInt(total)} valid votes`, `turnout ${pct(v[1] / v[0])}`];
    html += `<div class="cand">${rowsHtml}</div><p class="note">${facts.join(" · ")}</p>`;
    // the Senate Pact in this district
    if (s.type === "district") {
      const ds = l.cands.map(i => election().candidates[i]), p = ds.find(c => c.pact === "pact"), b = ds.find(c => c.pact === "backed");
      html += p ? `<p class="note">${p.name} was the Senate Pact's candidate, the opposition's one candidate here (KO, Third Way and the Left).</p>`
        : b ? `<p class="note">The Senate Pact did not stand here: it backed ${b.name} informally.</p>`
        : `<p class="note">The Senate Pact had no candidate here.</p>`;
    }
    if (s.type === "district" && s.id === "44") html += `<p class="note">With the votes cast abroad and on ships.</p>`;
    if (s.type === "unit" && s.id.length > 6) html += `<p class="note">${unitName(s.id).split(" (")[0]} is split between two Senate districts: this is its part in district ${s.id.slice(7)}.</p>`;
    return html;
  },
  yearResult(y) {
    const e = senate.elections[String(y)], seats = {};
    for (const c of e.candidates) if (c.won) seats[c.committee ?? "other"] = (seats[c.committee ?? "other"] || 0) + 1;
    const top = Object.keys(seats).sort((a, b) => seats[b] - seats[a])[0];
    return { party: top, color: committeeColor(top === "other" ? null : top), text: `${y}: ${Object.entries(seats).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${committeeShort(k, e.committees[k]) ?? "Others"} ${n}`).join(", ")}` };
  },
  roundRaces: () => [],
  headline: () => [`How Poland voted, <span class="nowrap">${state.year} Senate election</span>`,
    "All 100 Senate districts, down to every gmina. Click a district to see its gminas.",
    `Poland, ${state.year} Senate election · Election Lens`],
  // Winner: the committees whose candidates came first on screen; Margin: their lead, one row each
  legend() {
    const codes = [...new Set(senShown().map(s => leadOf(s)).filter(Boolean).map(l => election().candidates[l.lead].committee ?? null))]
      .sort((a, b) => (a === null) - (b === null) || spectrumIndex(a) - spectrumIndex(b));  // Others last
    const name = k => (k === "pakt" ? "Pact independents" : committeeShort(k, election().committees[k]) ?? "Others");
    const title = k => election().committees[k]?.en ?? "Voters' committees and smaller parties";
    const note = state.level === "gminas" || senDistrictOf(state.sel)
      ? `<span class="legend-note">Wrocław, Łódź and Kraków are split between two districts each. In Łódź, two small areas on the city's edge (polling areas 72 and 119) are drawn approximately, from the addresses on their streets.</span>` : "";
    if (cmapS() === "margin") return scaleRows(codes.map(k => ({ label: name(k), ramp: committeeRamp(k) })), BINS) + `<span>Lead over the runner-up, in points</span>` + note;
    const box = c => `<svg class="sw" viewBox="0 0 26 10" aria-hidden="true"><rect width="26" height="10" fill="${c}"/></svg>`;
    return codes.map(k => `<span class="key" title="${attr(title(k))}">${box(committeeColor(k))}${name(k)}</span>`).join("") + note;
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
      // the spectrum order: the winner's committee's place on it, then the lead
      return { m: l.m * (spectrumIndex(c.committee) < 3 ? 1 : -1), html: raceRow(`data-go="${k.type}:${k.id}"`, what, whoCell(fitName(c)), "", leanSpan(l)) };
    }).filter(Boolean);
    return { title: sel.type === "nation" ? "Senate districts" : `Gminas in ${districtLabel(sel.id)}`, items, cls: "places wide", first: sel.type === "nation" ? "1st–" : undefined };
  },
  spectrum: () => ["Left and KO first", "PiS and Konfederacja first"],
  mapSeats: () => false,
  seatsLabel: "",
  history: () => "",
  badges: () => badgeMarks([]),
};
