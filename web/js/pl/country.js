// Poland for the shared page (see web/js/country.js for what each part does): the 2020 and 2025
// presidential elections, both rounds, by voivodeship, powiat and gmina (Warsaw by district); the
// 2023 Senate election by district and gmina (senate.js, December 11, 2026).
// Loading this module loads Poland's data (pl/data.js).
import { site } from "../site.js";
import { state } from "../state.js";
import { RUNNING_TEXT, keepTogetherIn } from "../format.js";
import { t } from "../texts.js";
import { drawPhotoCredits, flagBox } from "../components.js";
import { arrowScale, gArrows, gPlaces, sizeStripes } from "../map.js";
import { render, select } from "../actions.js";
import { drawPlaces, initPlaces, placeScale } from "../places.js";
import { cmap, finalists, hasShift, presidentView, roundIndex, shading, year } from "./president.js";
import { colorOf, colors, readColors } from "./colors.js";
import { H, LEVELS, TYPE_OF_LEVEL, W, path, photos, projection, shapeById, shapes, typeOfId, useMap } from "./data.js";
import { CITY_EN, placeName } from "./names.js";
import { readHash, writeHash } from "./hash.js";
import * as combine from "./groups.js";
import * as coalitions from "./coalitions.js";
import { drawArrows, drawSelection, gSeats, seatScale, listPlaces, parentOf, plLayers, senDistrictOf, senShape, zoomTarget } from "./map.js";
import { SENATE_YEARS, placesLine, senPlaceName, senateView, unitName } from "./senate.js";
import { refreshFinder } from "../finder.js";
import { sen, useSenate, sej, useSejm } from "./data.js";
import { SEJM_YEARS, districtName as sejDistrictName, sejParent, sejPlaceName, sejmView } from "./sejm.js";
import { hasGminas, sejFit, sejLeaf, sejShape } from "./map.js";
import { barFill as listBarFill, hasListShift, shiftOn } from "./compare.js";

const senateOn = () => state.office === "senate";
const sejmOn = () => state.office === "sejm";
const YEARS = { president: [2020, 2025], sejm: SEJM_YEARS, senate: SENATE_YEARS };
const LEVEL_MENU = {
  president: [["voivodeships", "Voivodeships"], ["powiats", "Powiats"], ["gminas", "Gminas"]],
  sejm: [["districts", "Districts"], ["voivodeships", "Voivodeships"], ["powiats", "Powiats"], ["gminas", "Gminas"]],
  senate: [["districts", "Districts"], ["gminas", "Gminas"]],
};
// a Kraków-like gmina (its own powiat, the only gmina in it) is that powiat in the Sejm's places too
const sejmFit = sel => (sel.type === "gmina" && !hasGminas(sel.id.slice(0, 4)) ? { type: "powiat", id: sel.id.slice(0, 4) } : sel);
// the Senate's places: a district, its gmina (or a split city's part); and the place above one
const senParent = sel => (sel.type === "unit" ? { type: "district", id: senDistrictOf(sel) } : { type: "nation" });
// President | Senate: another office opens at the whole country, in its nearest year (decided
// November 10, 2026 for the US: the nearest earlier year, else the latest)
async function setOffice(o) {
  if (o === state.office) return;
  combine.setPicker(false);
  coalitions.setPicker(false);
  const ys = YEARS[o];
  state.office = o;
  state.year = [...ys].reverse().find(y => y <= state.year) ?? ys[ys.length - 1];
  state.sel = { type: "nation" };
  state.level = o === "president" ? "gminas" : "districts";
  // the Sejm opens by district on Winner: its seats as dots (decided December 13, 2026)
  state.cmap = o === "sejm" ? "winner" : state.cmap;
  state.compare = null;
  if (o === "senate") await useSenate(state.year);
  else if (o === "sejm") await useSejm(state.year);
  else await useMap(state.year);
  refreshFinder();
  render({ toggles: true, headline: true, years: true, map: true });
  select({ type: "nation" }, true);
}

// the map tools Poland adds (the US ones are hidden): Round 1 | Round 2, Winner | Margin | Shift,
// Combine (groups.js), and the level as a menu (changed less often; decided December 3, 2026).
// Arrows sit in the Shift legend, next to what they change (legendArrows in web/js/legend.js)
const TOOLS = `
  <div class="mode" role="radiogroup" aria-label="Round" id="pl-round">
    <button type="button" role="radio" data-pl-round="0">Round 1</button>
    <button type="button" role="radio" data-pl-round="1">Round 2</button>
  </div>
  <div class="mode" role="radiogroup" aria-label="Color the map by" id="pl-color">
    <button type="button" role="radio" data-pl-color="winner" title="Who got the most votes">Winner</button>
    <button type="button" role="radio" data-pl-color="margin" title="Who led and by how much">Margin</button>
    <button type="button" role="radio" data-pl-color="shift" title="How far the margin moved since the previous election" hidden>Shift</button>
  </div>
  <button type="button" id="pl-cands" class="chip" aria-pressed="false" aria-expanded="false" aria-controls="pl-groups" title="Choose which candidates the map shows, and add some together">
    <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.5" cy="5.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="11" cy="6.5" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1.5 13.5c.6-2.4 2-3.5 4-3.5s3.4 1.1 4 3.5M10 10.2c.4-.1.7-.2 1-.2 1.6 0 2.7.9 3.2 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    <span class="pl-cands-label">Combine</span>
  </button>
  <label class="map-level">Map by
    <select id="pl-level">
      <option value="voivodeships">Voivodeships</option>
      <option value="powiats">Powiats</option>
      <option value="gminas">Gminas</option>
    </select>
  </label>`;
const SOURCES = `<p data-pl data-pl-sen hidden>Senate results: National Electoral Commission (PKW), <a href="https://sejmsenat2019.pkw.gov.pl/sejmsenat2019/pl/dane_w_arkuszach">2019</a> and <a href="https://sejmsenat2023.pkw.gov.pl/sejmsenat2023/pl/dane_w_arkuszach">2023</a>, every polling station's count, summed here. Districts drawn from gmina borders; where a district takes part of a city: Wrocław's osiedla (<a href="https://geoportal.wroclaw.pl/en/resources">Źródło: System Informacji Przestrzennej Wrocławia</a>), Kraków's dzielnice (<a href="https://msip.krakow.pl/dataset/1483">Źródło: MSIP Kraków</a>) and, in Łódź, the address points of the national register (PRG, GUGiK). Party logos from Wikimedia Commons, public domain: <a href="https://commons.wikimedia.org/wiki/File:Logo_Koalicja_Obywatelska_2023.svg">KO</a>, <a href="https://commons.wikimedia.org/wiki/File:Trzecia_Droga_logo2.svg">Third Way</a>, <a href="https://commons.wikimedia.org/wiki/File:Lewica_01.svg">the Left</a>, <a href="https://commons.wikimedia.org/wiki/File:Nonpartisan_Local_Government_Activists_Logo.png">Nonpartisan Local Government Activists</a>; <a href="https://en.wikipedia.org/wiki/File:Logo_of_the_Law_and_Justice.svg">PiS</a> from English Wikipedia, marked public domain; the <a href="https://en.wikipedia.org/wiki/File:Logo_of_the_Senate_Pact_2023.png">Senate Pact's</a> (copyrighted, used to identify the coalition) redrawn from English Wikipedia's.</p>
  <p data-pl data-pl-sejm hidden>Sejm results: National Electoral Commission (PKW), <a href="https://sejmsenat2019.pkw.gov.pl/sejmsenat2019/pl/dane_w_arkuszach">2019</a> and <a href="https://sejmsenat2023.pkw.gov.pl/sejmsenat2023/pl/dane_w_arkuszach">2023</a>, every polling station's count, summed here; checked against PKW's gmina and district tables, its seats and its elected MPs. Districts drawn from gmina borders. Party logos as on the Senate page; <a href="https://en.wikipedia.org/wiki/File:Logo_of_the_Confederation_Liberty_and_Independence.svg">Konfederacja's</a> and the <a href="https://en.wikipedia.org/wiki/File:Polish_Coalition_logo.svg">Polish Coalition's</a> (copyrighted, used to identify the parties) from English Wikipedia.</p>
  <p data-pl data-pl-pres>Results: National Electoral Commission (PKW), <a href="https://prezydent20200628.pkw.gov.pl/prezydent20200628/pl/dane_w_arkuszach">2020</a> and <a href="https://prezydent2025.pkw.gov.pl/prezydent2025/pl/dane_w_arkuszach">2025</a>, every polling station's count, summed here; national totals are PKW's official ones. Votes cast abroad and on ships count in the national result only.</p>
  <p data-pl>Borders: <a href="https://www.geoportal.gov.pl/pl/dane/panstwowy-rejestr-granic-prg/">Państwowy Rejestr Granic</a> (GUGiK), each election on that year's borders.</p>`;

export default {
  name: "Poland",
  flag: "/img/flags/pl.svg",
  W, H, path,
  view: () => (senateOn() ? senateView : sejmOn() ? sejmView : presidentView),
  years: () => YEARS[state.office] ?? YEARS.president,
  // another year: its map first (borders moved between elections); a place it does not have
  // (Szczawa in 2020) gives way to the place above it
  async setYear(y) {
    state.year = y;
    if (senateOn()) {
      await useSenate(y);
      while (state.sel.type !== "nation" && !senShape(state.sel)) state.sel = senParent(state.sel);
      refreshFinder();
      return render({ toggles: true, headline: true, years: true, map: true, panel: true, hash: true });
    }
    if (sejmOn()) {
      await useSejm(y);
      while (state.sel.type !== "nation" && !sejShape(state.sel)) state.sel = sejParent(state.sel);
      refreshFinder();
      return render({ toggles: true, headline: true, years: true, map: true, panel: true, hash: true });
    }
    await useMap(y);
    while (state.sel.type !== "nation" && !shapeById.has(state.sel.id)) state.sel = parentOf(state.sel);
    render({ toggles: true, headline: true, years: true, map: true, panel: true, hash: true });
  },
  async start() {
    await readHash();
    initPlaces();
    if (senateOn()) await useSenate(state.year);
    if (sejmOn()) await useSejm(state.year);
    // the Sejm's race button, between President and Senate (the buttons are the US page's)
    document.querySelector('[data-office="senate"]').insertAdjacentHTML("beforebegin", `<button type="button" role="radio" aria-checked="false" data-office="sejm">Sejm</button>`);
    // the map tools, the race buttons (President | Senate) and the footer's sources
    document.querySelector(".map-tools").insertAdjacentHTML("afterbegin", TOOLS);
    document.querySelectorAll("[data-office]").forEach(b => b.addEventListener("click", () => setOffice(b.dataset.office)));
    document.querySelectorAll("[data-pl-round]").forEach(b => b.addEventListener("click", () => {
      state.round = +b.dataset.plRound === 1 ? null : 0;
      render({ toggles: true, map: true, panel: true, hash: true });
    }));
    document.querySelectorAll("[data-pl-color]").forEach(b => b.addEventListener("click", () => {
      state.cmap = b.dataset.plColor;
      render({ toggles: true, map: true, hash: true, panel: sejmOn() || senateOn() });  // the Sejm's and Senate's panels name the shift
    }));
    // the Sejm's seat map: "Since 2019" (compare.js), the seats gained and where the most seats changed
    document.getElementById("legend").addEventListener("click", e => {
      if (!e.target.closest("[data-legend-changes]")) return;
      state.changes = !state.changes;
      render({ toggles: true, map: true, hash: true });
    });
    // the Sejm's and Senate's Shift: the legend's Compare menu (two sides, or one list's share)
    document.getElementById("legend").addEventListener("change", e => {
      if (!e.target.matches("[data-compare]")) return;
      state.compare = e.target.value || null;
      render({ toggles: true, map: true, panel: true, hash: true });
    });
    // the Sejm: a district's elected MPs, a card under the map and panel, above the races card
    document.getElementById("races").insertAdjacentHTML("beforebegin", `<section class="races" id="pl-elected" aria-label="Elected" hidden></section>`);
    // Combine (groups.js): the panel over the map and the line under the tools
    document.querySelector(".map-tools").insertAdjacentHTML("afterend", `<div class="pl-groups-line" id="pl-groups-line" hidden></div>`);
    document.querySelector(".map-box").insertAdjacentHTML("beforeend", `<div class="pl-groups" id="pl-groups" role="dialog" aria-label="Candidates" hidden></div>`);
    // the president's Combine (groups.js) or the Sejm's and Senate's Coalitions (coalitions.js): one panel and button
    const picker = () => (sejmOn() || senateOn() ? coalitions : combine);
    const drawPicker = () => picker().drawPicker(), pickerOpen = () => picker().pickerOpen(), setPicker = v => picker().setPicker(v);
    const pickerClick = e => picker().pickerClick(e), pickerChange = e => picker().pickerChange(e);
    document.getElementById("pl-cands").addEventListener("click", () => { setPicker(!pickerOpen()); drawPicker(); });
    for (const id of ["pl-groups", "pl-groups-line"]) {
      document.getElementById(id).addEventListener("click", e => {
        const changed = pickerClick(e);
        if (changed) render({ toggles: true, map: true, panel: true, hash: true });
        else if (changed === false) drawPicker();
      });
      document.getElementById(id).addEventListener("change", e => { if (pickerChange(e)) render({ toggles: true, map: true, panel: true, hash: true }); });
    }
    document.addEventListener("keydown", e => { if (e.key === "Escape" && pickerOpen()) { setPicker(false); drawPicker(); } });
    // a click anywhere outside the panel closes it (the click still does what it does there);
    // the Combine button and the line's Edit open and close it themselves
    document.addEventListener("pointerdown", e => {
      if (pickerOpen() && !e.target.closest("#pl-groups, #pl-cands, [data-pg-open]")) { setPicker(false); drawPicker(); }
    });
    document.getElementById("pl-level").addEventListener("change", e => {
      state.level = e.target.value;
      if (sejmOn()) {
        // every level has every place now (voivodeship › district › powiat › gmina): the selection stays
      }
      render({ toggles: true, map: true, panel: true, hash: true });  // the Races card follows the level
    });
    document.querySelectorAll(".colophon p:not([data-t])").forEach(p => { p.hidden = true; });
    document.querySelector(".colophon").insertAdjacentHTML("afterbegin", SOURCES);
    window.addEventListener("hashchange", async () => {
      await readHash();
      refreshFinder();
      render({ toggles: true, headline: true, years: true, map: true });
      select(state.sel, true);
    });
  },
  yearFill: r => r.color ?? colorOf({ name: r.party }),
  mapLayers: plLayers,
  // city names keep their screen size while zooming, shift arrows grow a little
  onZoom: k => { gPlaces.style("--inv", placeScale() / k); gSeats.style("--inv", seatScale(k)); gArrows.style("--inv", arrowScale(k)); sizeStripes(k); },
  onResize: () => { sizeStripes(); drawArrows(); },  // the seat dots are placed for the map's size
  drawArrows,
  onZoomEnd: drawPlaces,
  // town names: every town in the register of geographic names (pipeline/pl/build_places.sh),
  // sized by residents; Warsaw with a star, voivodeship capitals with a ring (always named); English names
  // where a city has one (Warsaw)
  places: {
    load: () => d3.json(`${site.data}/places.json`).then(d => d.map(([name, region, pop, x, y, cap]) => ({ name, region, pop, cap, p: projection([x, y]) }))),
    tier: pop => (pop >= 4e5 ? 0 : pop >= 1e5 ? 1 : 2),
    minPop: k => (k < 1.5 ? 3e5 : k < 3 ? 8e4 : k < 6 ? 2e4 : 0),
    max: k => (k < 1.5 ? 20 : 24),
    // every voivodeship capital is named on the whole-country map, as on Polish maps
    always: c => c.cap > 0,
    region: sel => (sejmOn() && sel.type === "district" ? Object.keys(sej.gminaDistrict).find(g => sej.gminaDistrict[g] === sel.id).slice(0, 2)
      : sel.type === "district" ? Object.keys(sen.unitDistrict).find(u => sen.unitDistrict[u] === sel.id).slice(0, 2)
      : sel.id.slice(0, 2)),
    label: c => CITY_EN[c.name] ?? c.name,
  },
  drawSelection,
  zoomTarget: sel => (sejmOn() ? (sel.type === "nation" ? [null] : [sejShape(sel), { voivodeship: 0.85, district: 0.75, powiat: 0.6, gmina: 0.35 }[sel.type]]) : !senateOn() ? zoomTarget(sel) : sel.type === "nation" ? [null] : [senShape(sel), sel.type === "district" ? 0.85 : 0.35]),
  hoverShape: t => (t.type === "nation" ? null : senateOn() ? senShape(t) : sejmOn() ? sejShape(t) : shapeById.get(t.id)),
  // the Sejm: a Kraków-like gmina picked in Find a place opens as its powiat
  beforeSelect(sel) {
    if (sejmOn() && sel.type === "gmina" && sejmFit(sel) !== sel) Object.assign(sel, sejmFit(sel));
    if (sejmOn() && sejFit(sel) !== sel) Object.assign(sel, sejFit(sel));  // a voivodeship that is one district: the district
  },
  // "Poland › Masovian › Warsaw › Mokotów"
  crumbs(sel) {
    const parts = [];
    if (senateOn()) for (let p = sel; p.type !== "nation"; p = senParent(p)) parts.unshift([p, senPlaceName(p)]);
    // a voivodeship that is one district keeps its name in the crumbs: "Holy Cross · District 33, Kielce"
    else if (sejmOn()) for (let p = sel; p.type !== "nation"; p = sejParent(p)) {
      const v = p.type === "district" && sejParent(p).type === "nation" ? Object.keys(sej.gminaDistrict).find(g => sej.gminaDistrict[g] === p.id).slice(0, 2) : null;
      parts.unshift([p, v ? `${placeName({ type: "voivodeship", id: v })} · ${sejPlaceName(p)}` : sejPlaceName(p)]);
    }
    else for (let p = sel; p.type !== "nation"; p = parentOf(p)) parts.unshift([p, placeName(p)]);
    return [[{ type: "nation" }, `${flagBox()}Poland`], ...parts];
  },
  hasList: sel => (senateOn() ? sel.type !== "unit" : sejmOn() ? sel.type === "nation" || !sejLeaf(sel) : listPlaces(sel).length > 0),
  parentOf: sel => (senateOn() ? senParent(sel) : sejmOn() ? sejParent(sel) : parentOf(sel)),
  // History bars: up (+) in the left finalist's color, down in the right one's
  barFill: m => (sejmOn() || senateOn() ? listBarFill(m) : colorOf(finalists()[m >= 0 ? 0 : 1])),
  // the footer credits the photos on screen
  afterCards: () => {
    const el = document.getElementById("pl-elected");
    el.innerHTML = sejmOn() ? sejmView.elected() : "";
    keepTogetherIn(el, RUNNING_TEXT);
    el.hidden = !el.innerHTML;
    drawPhotoCredits(photos);
  },
  finder: {
    label: "Find a place",
    stacked: true,  // "Powiat chrzanowski" under "Gmina Babice": too long to share a line
    listLabel: "Places",
    none: q => `No place matches “${q}”`,
    // the Senate: its districts ("District 7", around Wrocław) and its gminas (with their district)
    items: () => (senateOn() ? [
      ...sen.districts.map(f => ({ id: `d${f.properties.id}`, name: `District ${f.properties.id}`, abbr: placesLine(f.properties.id, 2).replace(/^Around /, "") })),
      ...sen.units.map(f => ({ id: f.properties.id, name: unitName(f.properties.id), abbr: `District ${sen.unitDistrict[f.properties.id]}` })),
    ] : [...(sejmOn() ? sej.districts.map(f => ({ id: `d${f.properties.id}`, name: `District ${f.properties.id}`, abbr: `Sejm · ${sejDistrictName(f.properties.id)}` })) : []),
      ...LEVELS.flatMap(l => shapes[l].map(f => {
      const id = f.properties.id, sel = { type: TYPE_OF_LEVEL[l], id };
      // the place above it tells same-named gminas apart
      return { id, name: placeName(sel), abbr: l === "voivodeships" ? "voivodeship" : placeName(parentOf(sel)) };
    }))]),
    pick: id => (senateOn() ? (id[0] === "d" ? { type: "district", id: id.slice(1) } : { type: "unit", id })
      : id[0] === "d" ? { type: "district", id: id.slice(1) } : { type: typeOfId(id), id }),
    current: () => (state.sel.type === "nation" ? "" : senateOn() ? senPlaceName(state.sel) : sejmOn() ? sejPlaceName(state.sel) : placeName(state.sel)),
  },
  syncToggles() {
    // the US tools stay hidden; Poland's show the round, the coloring and the level
    for (const el of [document.querySelector("[data-mode]").parentElement,
      document.getElementById("level-menu-box"), document.getElementById("cmap-toggle"), document.getElementById("round-toggle")]) el.hidden = true;
    document.querySelectorAll("[data-office]").forEach(b => {
      b.hidden = !["president", "sejm", "senate"].includes(b.dataset.office);
      b.setAttribute("aria-checked", String(b.dataset.office === state.office));
    });
    // the Senate: Winner | Margin and Districts | Gminas only
    const senateMode = senateOn();
    document.querySelectorAll("[data-pl-sen]").forEach(p => { p.hidden = !senateMode; });
    document.querySelectorAll("[data-pl-sejm]").forEach(p => { p.hidden = !sejmOn(); });
    document.querySelectorAll("[data-pl-pres]").forEach(p => { p.hidden = state.office !== "president"; });
    document.getElementById("pl-round").hidden = state.office !== "president";
    const cands = document.getElementById("pl-cands"), lists = sejmOn() || senateMode;
    cands.querySelector(".pl-cands-label").textContent = lists ? "Coalitions" : "Combine";
    cands.title = sejmOn() ? "Choose which lists the map shows, and add lists up into coalitions"
      : senateMode ? "Choose which committees the map shows, and add them up into coalitions" : "Choose which candidates the map shows, and add some together";
    document.getElementById("pl-groups").setAttribute("aria-label", lists ? "Coalitions" : "Candidates");
    const levelMenu = document.getElementById("pl-level");
    const levels = LEVEL_MENU[state.office] ?? LEVEL_MENU.president;
    if ([...levelMenu.options].map(o => o.value).join() !== levels.map(l => l[0]).join()) levelMenu.innerHTML = levels.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    if (senateMode || sejmOn()) {
      const now = shiftOn() ? "shift" : state.cmap === "margin" || state.cmap === "shift" ? "margin" : "winner";
      document.querySelectorAll("[data-pl-color]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.plColor === now)));
      document.querySelector('[data-pl-color="shift"]').hidden = !hasListShift();
      // the Sejm by district: Winner shows each district's seats
      const w = document.querySelector('[data-pl-color="winner"]');
      w.title = sejmOn() && state.level === "districts" ? "Each district's seats, one dot per seat" : "Who got the most votes";
      const m = document.querySelector('[data-pl-color="margin"]');
      m.textContent = t("margin");
      m.title = "Who led and by how much";
      levelMenu.value = state.level;
      return coalitions.drawPicker();
    }
    const on = (sel, val) => document.querySelectorAll(sel).forEach(b => b.setAttribute("aria-checked", String(val(b))));
    on("[data-pl-round]", b => +b.dataset.plRound === roundIndex());
    // each round's date and field on hover: "June 28: 11 candidates"
    const rounds = presidentView.rounds();
    document.querySelectorAll("[data-pl-round]").forEach(b => { b.title = rounds[+b.dataset.plRound]; });
    on("[data-pl-color]", b => b.dataset.plColor === cmap());
    document.querySelector('[data-pl-color="shift"]').hidden = !hasShift();
    document.querySelector('[data-pl-color="winner"]').title = "Who got the most votes";  // round 2 of 2025: 2020 before it
    // the second coloring: Margin where two candidates took nearly every vote, else Share
    const share = shading() === "share", second = document.querySelector('[data-pl-color="margin"]');
    second.textContent = t(share ? "share" : "margin");
    second.title = share ? "Who got the most votes, and what share of them" : "Who led and by how much";
    document.getElementById("pl-level").value = state.level;
    combine.drawPicker();
  },
  writeHash,
  readColors,
};
