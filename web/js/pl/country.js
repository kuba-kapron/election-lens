// Poland for the shared page (see web/js/country.js for what each part does): the 2020 and 2025
// presidential elections, both rounds, by voivodeship, powiat and gmina (Warsaw by district).
// Loading this module loads Poland's data (pl/data.js).
import { site } from "../site.js";
import { state } from "../state.js";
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
import { drawPicker, pickerChange, pickerClick, pickerOpen, setPicker } from "./groups.js";
import { drawArrows, drawSelection, listPlaces, parentOf, plLayers, zoomTarget } from "./map.js";

// the map tools Poland adds (the US ones are hidden): Round 1 | Round 2, Winner | Margin | Shift,
// Combine (groups.js), and the level as a menu (changed less often; decided December 3, 2026).
// Arrows sit in the Shift legend, next to what they change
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
    Combine
  </button>
  <label class="pl-level">Map by
    <select id="pl-level">
      <option value="voivodeships">Voivodeships</option>
      <option value="powiats">Powiats</option>
      <option value="gminas">Gminas</option>
    </select>
  </label>`;
const SOURCES = `<p data-pl>Results: National Electoral Commission (PKW), <a href="https://prezydent20200628.pkw.gov.pl/prezydent20200628/pl/dane_w_arkuszach">2020</a> and <a href="https://prezydent2025.pkw.gov.pl/prezydent2025/pl/dane_w_arkuszach">2025</a>, every polling station's count, summed here; national totals are PKW's official ones. Votes cast abroad and on ships count in the national result only.</p>
  <p data-pl>Borders: <a href="https://www.geoportal.gov.pl/pl/dane/panstwowy-rejestr-granic-prg/">Państwowy Rejestr Granic</a> (GUGiK), each election on that year's borders.</p>`;

export default {
  name: "Poland",
  flag: "/img/flags/pl.svg",
  W, H, path,
  view: () => presidentView,
  years: () => [2020, 2025],
  // another year: its map first (borders moved between elections); a place it does not have
  // (Szczawa in 2020) gives way to the place above it
  async setYear(y) {
    state.year = y;
    await useMap(y);
    while (state.sel.type !== "nation" && !shapeById.has(state.sel.id)) state.sel = parentOf(state.sel);
    render({ toggles: true, headline: true, years: true, map: true, panel: true, hash: true });
  },
  async start() {
    await readHash();
    initPlaces();
    // the map tools, the race buttons (President only) and the footer's sources
    document.querySelector(".map-tools").insertAdjacentHTML("afterbegin", TOOLS);
    document.querySelectorAll("[data-pl-round]").forEach(b => b.addEventListener("click", () => {
      state.round = +b.dataset.plRound === 1 ? null : 0;
      render({ toggles: true, map: true, panel: true, hash: true });
    }));
    document.querySelectorAll("[data-pl-color]").forEach(b => b.addEventListener("click", () => {
      state.cmap = b.dataset.plColor;
      render({ toggles: true, map: true, hash: true });
    }));
    // Arrows (Shift only): a toggle in the legend
    document.getElementById("legend").addEventListener("click", e => {
      if (!e.target.closest("[data-legend-arrows]")) return;
      state.arrows = !state.arrows;
      render({ toggles: true, map: true, hash: true });
    });
    // Combine (groups.js): the panel over the map and the line under the tools
    document.querySelector(".map-tools").insertAdjacentHTML("afterend", `<div class="pl-groups-line" id="pl-groups-line" hidden></div>`);
    document.querySelector(".map-box").insertAdjacentHTML("beforeend", `<div class="pl-groups" id="pl-groups" role="dialog" aria-label="Candidates" hidden></div>`);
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
      render({ toggles: true, map: true, panel: true, hash: true });  // the Races card follows the level
    });
    document.querySelectorAll(".colophon p:not([data-t])").forEach(p => { p.hidden = true; });
    document.querySelector(".colophon").insertAdjacentHTML("afterbegin", SOURCES);
    window.addEventListener("hashchange", async () => {
      await readHash();
      render({ toggles: true, headline: true, years: true, map: true });
      select(state.sel, true);
    });
  },
  yearFill: r => colorOf({ name: r.party }),
  mapLayers: plLayers,
  // city names keep their screen size while zooming, shift arrows grow a little
  onZoom: k => { gPlaces.style("--inv", placeScale() / k); gArrows.style("--inv", arrowScale(k)); sizeStripes(k); },
  onResize: () => sizeStripes(),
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
    region: sel => sel.id.slice(0, 2),
    label: c => CITY_EN[c.name] ?? c.name,
  },
  drawSelection,
  zoomTarget,
  hoverShape: t => (t.type === "nation" ? null : shapeById.get(t.id)),
  // "Poland › Masovian › Warsaw › Mokotów"
  crumbs(sel) {
    const parts = [];
    for (let p = sel; p.type !== "nation"; p = parentOf(p)) parts.unshift([p, placeName(p)]);
    return [[{ type: "nation" }, `${flagBox()}Poland`], ...parts];
  },
  hasList: sel => listPlaces(sel).length > 0,
  parentOf,
  // History bars: up (+) in the left finalist's color, down in the right one's
  barFill: m => colorOf(finalists()[m >= 0 ? 0 : 1]),
  // the footer credits the photos on screen
  afterCards: () => drawPhotoCredits(photos),
  finder: {
    label: "Find a place",
    stacked: true,  // "Powiat chrzanowski" under "Gmina Babice": too long to share a line
    listLabel: "Places",
    none: q => `No place matches “${q}”`,
    items: () => LEVELS.flatMap(l => shapes[l].map(f => {
      const id = f.properties.id, sel = { type: TYPE_OF_LEVEL[l], id };
      // the place above it tells same-named gminas apart
      return { id, name: placeName(sel), abbr: l === "voivodeships" ? "voivodeship" : placeName(parentOf(sel)) };
    })),
    pick: id => ({ type: typeOfId(id), id }),
    current: () => (state.sel.type === "nation" ? "" : placeName(state.sel)),
  },
  syncToggles() {
    // the US tools stay hidden; Poland's show the round, the coloring and the level
    for (const el of [document.querySelector("[data-mode]").parentElement,
      document.getElementById("level-toggle"), document.getElementById("cmap-toggle"), document.getElementById("round-toggle")]) el.hidden = true;
    document.querySelectorAll("[data-office]").forEach(b => {
      b.hidden = b.dataset.office !== "president";
      b.setAttribute("aria-checked", String(b.dataset.office === "president"));
    });
    const on = (sel, val) => document.querySelectorAll(sel).forEach(b => b.setAttribute("aria-checked", String(val(b))));
    on("[data-pl-round]", b => +b.dataset.plRound === roundIndex());
    // each round's date and field on hover: "June 28: 11 candidates"
    const rounds = presidentView.rounds();
    document.querySelectorAll("[data-pl-round]").forEach(b => { b.title = rounds[+b.dataset.plRound]; });
    on("[data-pl-color]", b => b.dataset.plColor === cmap());
    document.querySelector('[data-pl-color="shift"]').hidden = !hasShift();  // round 2 of 2025: 2020 before it
    document.getElementById("arrows").hidden = true;  // Poland's is in the Shift legend
    // the second coloring: Margin where two candidates took nearly every vote, else Share
    const share = shading() === "share", second = document.querySelector('[data-pl-color="margin"]');
    second.textContent = t(share ? "share" : "margin");
    second.title = share ? "Who got the most votes, and what share of them" : "Who led and by how much";
    document.getElementById("pl-level").value = state.level;
    drawPicker();
  },
  writeHash,
  readColors,
};
