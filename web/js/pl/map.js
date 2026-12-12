// Poland's map: voivodeship, powiat and gmina layers, and which of them shows where.
// The map tools pick a level (Voivodeships | Powiats | Gminas). A selected place opens one level
// deeper inside it, as a selected US state shows its counties: a voivodeship shows its powiats,
// a powiat its gminas; the places around it stay at the level they had.
import { state } from "../state.js";
import { gArrows, mapHandlers, selPath } from "../map.js";
import { LEVELS, TYPE_OF_LEVEL, depth, gminaCount, mapYear, outline, path, sej, sen, shapeById, shapes, typeOfId, voivLines } from "./data.js";
import { colorOf } from "./colors.js";
import { cmap, finalists, shiftOf } from "./president.js";

export const groups = {};
let lines, edge, senLines, sejLines, sejGroup;
export const senGroups = {};
export function plLayers(g, before) {
  for (const l of LEVELS) groups[l] = g.insert("g", before).attr("class", `pl-${l}`);
  // the Senate (senate.js): the gminas and city pieces, then the 100 districts over them
  for (const l of ["units", "districts"]) senGroups[l] = g.insert("g", before).attr("class", `pl-sen-${l}`).style("display", "none");
  // the Sejm (sejm.js): its 41 districts over the president's layers (Map by: Districts)
  sejGroup = g.insert("g", before).attr("class", "pl-sejm-districts").style("display", "none");
  lines = g.insert("path", before).attr("class", "states");
  sejLines = g.insert("path", before).attr("class", "states").style("display", "none");
  senLines = g.insert("path", before).attr("class", "states sen-lines").style("display", "none");
  edge = g.insert("path", before).attr("class", "states").style("stroke", "none");
}
// the Senate's layers, drawn again only for another year's districts
const senDrawn = {};
export function senLayer(l) {
  const sel = senGroups[l].selectAll("path.county");
  if (senDrawn[l] === sen) return sel;
  senDrawn[l] = sen;
  senLines.attr("d", path(sen.lines));
  return sel.data(sen[l], f => f.properties.id)
    .join(enter => enter.append("path").attr("class", "county").call(mapHandlers))
    .attr("d", path);
}
// the Sejm's districts, drawn again only for another year's
let sejDrawn = null;
export function sejLayer() {
  const sel = sejGroup.selectAll("path.county");
  if (sejDrawn === sej) return sel;
  sejDrawn = sej;
  sejLines.attr("d", path(sej.lines));
  return sel.data(sej.districts, f => f.properties.id)
    .join(enter => enter.append("path").attr("class", "county").call(mapHandlers))
    .attr("d", path);
}
// a level's shapes, drawn again only when the year in view has other borders (data.js useMap)
const drawn = {};
export function layer(l) {
  const sel = groups[l].selectAll("path.county");
  if (drawn[l] === mapYear) return sel;
  drawn[l] = mapYear;
  if (l === LEVELS[0]) { lines.attr("d", path(voivLines)); edge.attr("d", path(outline)); }
  return sel.data(shapes[l], f => f.properties.id)
    .join(enter => enter.append("path").attr("class", "county").call(mapHandlers))
    .attr("d", path);
}

// how many leading code groups (voivodeship, powiat, gmina) a place shares with the selection
const shared = (id, sel) => {
  let a = 0;
  while (a < Math.min(id.length, depth(sel) * 2) / 2 && id.slice(0, 2 * a + 2) === sel.id.slice(0, 2 * a + 2)) a++;
  return a;
};
export const hasGminas = powiat => gminaCount[powiat] > 1;
// the level a place's area shows: the map's level, or one below the deepest selected place
// around it
function shown(id, sel = state.sel) {
  const d = id.length / 2, a = shared(id, sel), base = LEVELS.indexOf(state.level) + 1;
  if (a === d) return d === 3;  // the selection and what holds it open up (a gmina is the last level)
  return d === Math.min(3, Math.max(base, a + 1));
}
// what a click on a shape picks: the place one level below what it shares with the selection
export function targetOf(id) {
  const d = id.length / 2;
  let t = Math.min(d, shared(id, state.sel) + 1);
  if (t === 3 && !hasGminas(id.slice(0, 4))) t = 2;
  return { type: typeOfId(id.slice(0, 2 * t)), id: id.slice(0, 2 * t) };
}
export const parentOf = sel => (depth(sel) <= 1 ? { type: "nation" } : { type: typeOfId(sel.id.slice(0, -2)), id: sel.id.slice(0, -2) });
// the Races card's places: the map's level (Voivodeships | Powiats | Gminas), or one below the
// selection when that is deeper, inside the selection. A gmina that is a whole city with powiat
// rights (Kraków) is listed as that powiat: they are the same place
export function listPlaces(sel) {
  if (sel.type === "gmina" || (sel.type === "powiat" && !hasGminas(sel.id))) return [];
  const d = Math.min(3, Math.max(LEVELS.indexOf(state.level) + 1, depth(sel) + 1)), pre = sel.type === "nation" ? "" : sel.id;
  return shapes[LEVELS[d - 1]].filter(f => f.properties.id.startsWith(pre)).map(f => {
    const id = f.properties.id;
    return d === 3 && !hasGminas(id.slice(0, 4)) ? { type: "powiat", id: id.slice(0, 4) } : { type: typeOfId(id), id };
  });
}
// the places on the map right now
export const shownPlaces = () => LEVELS.flatMap(l => shapes[l].filter(f => shown(f.properties.id)).map(f => ({ type: TYPE_OF_LEVEL[l], id: f.properties.id })));

export function drawSelection() {
  const senateOn = state.office === "senate", sejDistricts = state.office === "sejm" && state.level === "districts";
  for (const l of LEVELS) groups[l].style("display", senateOn ? "none" : null);
  for (const l in senGroups) senGroups[l].style("display", senateOn ? null : "none");
  senLines.style("display", senateOn ? null : "none");
  sejGroup.style("display", sejDistricts ? null : "none");
  sejLines.style("display", sejDistricts ? null : "none");
  lines.style("display", senateOn || sejDistricts ? "none" : null);
  if (senateOn) return drawSenateSelection();
  if (sejDistricts) return drawSejmSelection();
  const s = state.sel, f = s.type === "nation" ? null : shapeById.get(s.id);
  selPath.attr("d", f ? path(f) : null);
  for (const l of LEVELS) {
    layer(l)
      .style("display", d => (shown(d.properties.id) ? null : "none"))
      // outside the selected voivodeship: faded
      .classed("dim", d => s.type !== "nation" && !d.properties.id.startsWith(s.id.slice(0, 2)))
      .classed("pickable", d => s.type !== "nation" && d.properties.id.startsWith(s.id.slice(0, 2)));
  }
}
// Shift arrows (as on the US map): one per place on the map, left and up = toward Trzaskowski,
// right and up = toward the PiS-backed candidate, longer = bigger shift, the same screen size at
// every zoom. Voivodeships get longer arrows than powiats, powiats than the 2,500 gminas
export function drawArrows() {
  const on = state.office === "president" && cmap() === "shift" && state.arrows;
  gArrows.style("display", on ? null : "none");
  d3.select("#map").classed("arrows-on", on);
  if (!on) { gArrows.selectAll("*").remove(); return; }
  const [a, b] = finalists();
  const items = shownPlaces().map(sel => ({ sel, f: shapeById.get(sel.id), v: shiftOf(sel)?.shift }))
    .filter(d => d.f && d.v != null && Math.abs(d.v) >= 0.001);
  const deepest = Math.max(...items.map(d => d.sel.id.length / 2));
  // pixels per point: voivodeships moved a few points at most, gminas up to 20
  const [perPoint, maxLen] = [[9, 40], [3, 28], [1.2, 22]][deepest - 1];
  const len = v => Math.min(maxLen, Math.abs(v) * 100 * perPoint);
  gArrows.classed("fine", deepest === 3);
  gArrows.selectAll("g.arrow").data(items, d => d.sel.id)
    .join(enter => { const g = enter.append("g").attr("class", "arrow"); g.append("path"); return g; })
    .attr("transform", d => { const [x, y] = path.centroid(d.f); return `translate(${x},${y})`; })
    .select("path")
    .attr("stroke", d => colorOf(d.v > 0 ? a : b))
    .attr("d", d => {
      const L = len(d.v), dir = d.v > 0 ? -1 : 1;  // Trzaskowski left
      const dx = dir * L * 0.82, dy = -L * 0.57;  // about 35 degrees above level
      const ux = dx / L, uy = dy / L, h = Math.min(5, 2 + L * 0.15);  // arrowhead
      const bx = dx - ux * h, by = dy - uy * h, px = -uy * h * 0.6, py = ux * h * 0.6;
      return `M0,0L${dx},${dy}M${bx + px},${by + py}L${dx},${dy}L${bx - px},${by - py}`;
    });
}
// zoom: a voivodeship fills most of the map, a powiat or gmina less, so its neighbors stay visible
export function zoomTarget(sel) {
  if (sel.type === "nation") return [null];
  return [shapeById.get(sel.id), { voivodeship: 0.85, powiat: 0.6, gmina: 0.35 }[sel.type]];
}

// The Senate: the 100 districts, or the gminas (Map by: Gminas); a selected district opens into
// its gminas while the other districts stay whole, as a selected voivodeship opens into powiats
export const senDistrictOf = sel => (sel.type === "district" ? sel.id : sel.type === "unit" ? sen.unitDistrict[sel.id] : null);
export const senShape = sel => (sel.type === "district" ? sen.byId.get(`d${sel.id}`) : sel.type === "unit" ? sen.byId.get(sel.id) : null);
const senOpen = d => state.level === "gminas" || d === senDistrictOf(state.sel);
function drawSenateSelection() {
  const s = state.sel, f = senShape(s), open = senDistrictOf(s);
  selPath.attr("d", f ? path(f) : null);
  senLayer("units")
    .style("display", u => (senOpen(sen.unitDistrict[u.properties.id]) ? null : "none"))
    .classed("dim", u => open != null && sen.unitDistrict[u.properties.id] !== open)
    .classed("pickable", u => open != null && sen.unitDistrict[u.properties.id] === open);
  senLayer("districts")
    .style("display", d => (senOpen(d.properties.id) ? "none" : null))
    .classed("dim", d => open != null && d.properties.id !== open)
    .classed("pickable", () => false);
}
// what a click picks: a district, then (inside the selected district) its gmina
export function senTarget(f) {
  const id = f.properties.id;
  if (!sen.unitDistrict[id]) return { type: "district", id };
  const d = sen.unitDistrict[id];
  return d === senDistrictOf(state.sel) ? { type: "unit", id } : { type: "district", id: d };
}
// the places on the Senate map right now
export const senShown = () => (state.level === "gminas" ? sen.units.map(f => ({ type: "unit", id: f.properties.id }))
  : [...sen.districts.filter(f => !senOpen(f.properties.id)).map(f => ({ type: "district", id: f.properties.id })),
    ...sen.units.filter(f => senOpen(sen.unitDistrict[f.properties.id])).map(f => ({ type: "unit", id: f.properties.id }))]);

// The Sejm by district (Map by: Districts): the 41 districts; a selected district opens into its
// gminas while the others stay whole. The other levels are the president's (drawSelection above)
export const sejDistrictOf = sel => (sel.type === "district" ? sel.id : sel.type === "gmina" ? sej.gminaDistrict[sel.id] : null);
export const sejShape = sel => (sel.type === "district" ? sej.byId.get(`d${sel.id}`) : sel.type === "nation" ? null : shapeById.get(sel.id));
function drawSejmSelection() {
  const s = state.sel, open = sejDistrictOf(s), f = sejShape(s);
  selPath.attr("d", f ? path(f) : null);
  for (const l of LEVELS) {
    layer(l)
      .style("display", d => (l === "gminas" && open != null && sej.gminaDistrict[d.properties.id] === open ? null : "none"))
      .classed("dim", false).classed("pickable", l === "gminas");
  }
  sejLayer()
    .style("display", d => (d.properties.id === open ? "none" : null))
    .classed("dim", d => open != null && d.properties.id !== open)
    .classed("pickable", () => false);
}
// what a click picks by district: a district, then (inside the selected one) its gmina
export function sejTarget(f) {
  if (sej.isDistrict.has(f)) return { type: "district", id: f.properties.id };
  const id = f.properties.id, d = sej.gminaDistrict[id];
  return d === sejDistrictOf(state.sel) ? { type: "gmina", id } : { type: "district", id: d };
}
// the places on the Sejm's district map right now
export const sejShown = () => {
  const open = sejDistrictOf(state.sel);
  return [...sej.districts.filter(f => f.properties.id !== open).map(f => ({ type: "district", id: f.properties.id })),
    ...(open == null ? [] : shapes.gminas.filter(f => sej.gminaDistrict[f.properties.id] === open).map(f => ({ type: "gmina", id: f.properties.id })))];
};
