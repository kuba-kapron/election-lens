// Poland's map: voivodeship, powiat and gmina layers, and which of them shows where.
// The map tools pick a level (Voivodeships | Powiats | Gminas). A selected place opens one level
// deeper inside it, as a selected US state shows its counties: a voivodeship shows its powiats,
// a powiat its gminas; the places around it stay at the level they had.
import { state } from "../state.js";
import { gArrows, mapHandlers, selPath } from "../map.js";
import { LEVELS, TYPE_OF_LEVEL, depth, gminaCount, mapYear, outline, path, shapeById, shapes, typeOfId, voivLines } from "./data.js";
import { colorOf } from "./colors.js";
import { cmap, finalists, shiftOf } from "./president.js";

export const groups = {};
let lines, edge;
export function plLayers(g, before) {
  for (const l of LEVELS) groups[l] = g.insert("g", before).attr("class", `pl-${l}`);
  lines = g.insert("path", before).attr("class", "states");
  edge = g.insert("path", before).attr("class", "states").style("stroke", "none");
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
  const on = cmap() === "shift" && state.arrows;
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
