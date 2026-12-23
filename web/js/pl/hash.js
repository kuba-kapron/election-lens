// Shareable links for Poland (the Senate and Sejm: #race=senate, #race=sejm, below; their coalitions
// &groups=...&off=... as coalitions.js writes them, groups=none: the Senate without its pact): #year=2020&round=1&color=margin&map=powiats&place=1465 (color: margin,
// share or shift); round 1's candidate groups: &groups=biejat+zandberg,mentzen+braun&off=nawrocki (groups.js)
// Defaults (2025, round 2, Winner, gminas, the whole country) are left out.
import { state } from "../state.js";
import { LEVELS, MAP_OF_YEAR, shapeById, typeOfId, useMap } from "./data.js";
import { hasGminas } from "./map.js";
import { cmap, shading } from "./president.js";
import { groupsParams, readGroups } from "./groups.js";
import { SENATE_YEARS } from "./senate.js";
import { useSenate } from "./data.js";
import { senShape, sejFit, sejShape } from "./map.js";
import { SEJM_YEARS } from "./sejm.js";
import { groupsParams as coalitionParams, readGroups as readCoalitions } from "./coalitions.js";
import { useSejm } from "./data.js";
import { changesOn, hasListShift, shiftOn } from "./compare.js";

// the Sejm's and Senate's coloring: color=margin, or color=shift (2023: against 2019) with its
// arrows and what it compares (compare=ko: one list's share; compare.js)
function listColor(p) {
  if (state.cmap === "margin" || (state.cmap === "shift" && !hasListShift())) p.set("color", "margin");
  if (!shiftOn()) return;
  p.set("color", "shift");
  if (state.arrows) p.set("arrows", "on");
  if (state.compare) p.set("compare", state.compare);
}
const readListColor = p => {
  state.cmap = ["margin", "share"].includes(p.get("color")) ? "margin" : p.get("color") === "shift" ? "shift" : "winner";  // share: an earlier name of Margin
  state.arrows = p.get("arrows") === "on";
  state.compare = p.get("compare") || null;
};
export function writeHash() {
  const p = new URLSearchParams();
  // the Senate: #race=senate&color=margin&map=gminas&place=d7 (a district) or place=020101
  if (state.office === "senate") {
    p.set("race", "senate");
    if (state.year !== SENATE_YEARS[SENATE_YEARS.length - 1]) p.set("year", state.year);
    listColor(p);
    if (state.level === "gminas") p.set("map", "gminas");
    if (state.sel.type !== "nation") p.set("place", state.sel.type === "district" ? `d${state.sel.id}` : state.sel.id);
    history.replaceState(null, "", location.pathname + location.search + "#" + [p.toString(), coalitionParams()].filter(Boolean).join("&"));
    return;
  }
  // the Sejm: #race=sejm&color=margin&map=gminas&place=d13 (a district) or a TERYT code; by
  // default by district, Winner (the seat dots)
  if (state.office === "sejm") {
    p.set("race", "sejm");
    if (state.year !== SEJM_YEARS[SEJM_YEARS.length - 1]) p.set("year", state.year);
    listColor(p);
    if (state.level !== "districts") p.set("map", state.level);
    if (changesOn() && state.cmap === "winner" && state.level === "districts") p.set("changes", "on");
    if (state.sel.type !== "nation") p.set("place", state.sel.type === "district" ? `d${state.sel.id}` : state.sel.id);
    history.replaceState(null, "", location.pathname + location.search + "#" + [p.toString(), coalitionParams()].filter(Boolean).join("&"));
    return;
  }
  if (state.year !== 2025) p.set("year", state.year);
  if (state.round === 0) p.set("round", "1");
  if (cmap() === "margin") p.set("color", shading() === "share" ? "share" : "margin");
  if (cmap() === "shift") p.set("color", "shift");
  if (cmap() === "shift" && state.arrows) p.set("arrows", "on");
  if (state.level !== "gminas") p.set("map", state.level);
  if (state.sel.type !== "nation") p.set("place", state.sel.id);
  // the groups are written as they are: URLSearchParams would spell "+" and "," as %2B and %2C
  const h = [p.toString(), groupsParams()].filter(Boolean).join("&");
  history.replaceState(null, "", location.pathname + location.search + (h ? "#" + h : ""));
}
// async: a place is looked up on the map of the link's year, loaded first
export async function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get("race") === "senate") {
    state.office = "senate";
    state.year = SENATE_YEARS.includes(+p.get("year")) ? +p.get("year") : SENATE_YEARS[SENATE_YEARS.length - 1];
    await useSenate(state.year);
    state.round = null;
    readListColor(p);
    state.level = p.get("map") === "gminas" ? "gminas" : "districts";
    readCoalitions(p);
    const id = p.get("place") ?? "";
    const sel = id[0] === "d" ? { type: "district", id: id.slice(1) } : { type: "unit", id };
    state.sel = id && senShape(sel) ? sel : { type: "nation" };
    return;
  }
  if (p.get("race") === "sejm") {
    state.office = "sejm";
    state.year = SEJM_YEARS.includes(+p.get("year")) ? +p.get("year") : SEJM_YEARS[SEJM_YEARS.length - 1];
    await useSejm(state.year);
    state.round = null;
    state.level = LEVELS.includes(p.get("map")) ? p.get("map") : "districts";
    readListColor(p);
    state.changes = p.get("changes") === "on";
    readCoalitions(p);
    const id = p.get("place") ?? "";
    let sel = id[0] === "d" ? { type: "district", id: id.slice(1) } : id && shapeById.has(id) ? { type: typeOfId(id), id } : { type: "nation" };
    if (sel.type !== "nation" && !sejShape(sel)) sel = { type: "nation" };
    // every level has every place; a city with powiat rights (Kraków) as its powiat
    if (sel.type === "gmina" && !hasGminas(id.slice(0, 4))) sel = { type: "powiat", id: id.slice(0, 4) };
    sel = sejFit(sel);  // a voivodeship that is one district: the district
    state.sel = sel;
    return;
  }
  state.office = "president";
  state.year = +p.get("year") in MAP_OF_YEAR ? +p.get("year") : 2025;
  await useMap(state.year);
  state.round = p.get("round") === "1" ? 0 : null;
  readGroups(p);
  // the second coloring, whichever this round uses; Shift (round 2 of 2025)
  state.cmap = ["margin", "share"].includes(p.get("color")) ? "margin" : p.get("color") === "shift" ? "shift" : "winner";
  state.level = LEVELS.includes(p.get("map")) ? p.get("map") : "gminas";
  state.arrows = p.get("arrows") === "on";
  const id = p.get("place");
  // a city that is its own powiat (Kraków) opens as the powiat: its one gmina is the same place
  const sel = id && shapeById.has(id) ? { type: typeOfId(id), id } : { type: "nation" };
  state.sel = sel.type === "gmina" && !hasGminas(id.slice(0, 4)) ? { type: "powiat", id: id.slice(0, 4) } : sel;
}
