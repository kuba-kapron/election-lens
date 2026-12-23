// Poland's map: voivodeship, powiat and gmina layers, and which of them shows where.
// The map tools pick a level (Voivodeships | Powiats | Gminas). A selected place opens one level
// deeper inside it, as a selected US state shows its counties: a voivodeship shows its powiats,
// a powiat its gminas; the places around it stay at the level they had.
import { state } from "../state.js";
import { gArrows, mapHandlers, selPath, svg } from "../map.js";
import { placeScale } from "../places.js";
import { LEVELS, TYPE_OF_LEVEL, W, depth, gminaCount, mapYear, outline, path, projection, sej, sen, shapeById, shapes, typeOfId, voivLines } from "./data.js";
import { colorOf } from "./colors.js";
import { cmap, finalists, shiftOf } from "./president.js";
import { arrowOf, shiftOn } from "./compare.js";

export const groups = {};
let lines, edge, senLines, sejLines, sejGroup;
export let gSeats;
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
  // the Sejm's seats, one dot each, under the town names (sejm.js: Seats)
  gSeats = g.insert("g", ".places").attr("class", "seat-dots").style("display", "none");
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
// what a click on a shape could pick (the rule: clickTarget in web/js/map.js): from the place one
// level below what it shares with the selection down to the shape's own place (a gmina that is a
// whole city with powiat rights is that powiat)
export function targetsOf(id) {
  const out = [];
  for (let t = Math.min(id.length / 2, shared(id, state.sel) + 1); t <= id.length / 2; t++) {
    if (t === 3 && !hasGminas(id.slice(0, 4))) break;
    out.push({ type: typeOfId(id.slice(0, 2 * t)), id: id.slice(0, 2 * t) });
  }
  return out.length ? out : [{ type: "powiat", id: id.slice(0, 4) }];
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
  const senateOn = state.office === "senate", sejmOn = state.office === "sejm", sejDistricts = sejmOn && state.level === "districts";
  for (const l of LEVELS) groups[l].style("display", senateOn ? "none" : null);
  for (const l in senGroups) senGroups[l].style("display", senateOn ? null : "none");
  senLines.style("display", senateOn ? null : "none");
  sejGroup.style("display", sejmOn ? null : "none");
  sejLines.style("display", sejDistricts ? null : "none");
  lines.style("display", senateOn || sejDistricts ? "none" : null);
  if (senateOn) return drawSenateSelection();
  if (sejmOn) return drawSejmSelection();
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
// The Sejm and Senate (December 20, 2026, compare.js): the same arrows for their places, districts
// between voivodeships and powiats
const TIER = { voivodeship: 0, district: 1, powiat: 2, gmina: 3, unit: 3 };
export function drawArrows() {
  drawSeats();
  const lists = state.office === "sejm" || state.office === "senate";
  const on = state.arrows && (lists ? shiftOn() : state.office === "president" && cmap() === "shift");
  gArrows.style("display", on ? null : "none");
  d3.select("#map").classed("arrows-on", on);
  if (!on) { gArrows.selectAll("*").remove(); return; }
  let items;
  if (lists) {
    const sejm = state.office === "sejm";
    items = (sejm ? sejShown() : senShown()).map(sel => {
      const a = arrowOf(sel);
      return a && { sel, f: sejm ? sejShape(sel) : senShape(sel), v: a.v, color: a.color, left: a.left, tier: TIER[sel.type] };
    }).filter(d => d && d.f && Math.abs(d.v) >= 0.001);
  } else {
    const [a, b] = finalists();
    items = shownPlaces().map(sel => { const v = shiftOf(sel)?.shift; return { sel, f: shapeById.get(sel.id), v, color: colorOf(v > 0 ? a : b), left: v > 0, tier: [0, 2, 3][sel.id.length / 2 - 1] }; })
      .filter(d => d.f && d.v != null && Math.abs(d.v) >= 0.001);
  }
  const deepest = Math.max(...items.map(d => d.tier));
  // pixels per point: voivodeships moved a few points at most, gminas up to 20
  const [perPoint, maxLen] = [[9, 40], [5, 32], [3, 28], [1.2, 22]][deepest];
  const len = v => Math.min(maxLen, Math.abs(v) * 100 * perPoint);
  gArrows.classed("fine", deepest === 3);  // gminas
  gArrows.selectAll("g.arrow").data(items, d => d.sel.id)
    .join(enter => { const g = enter.append("g").attr("class", "arrow"); g.append("path"); return g; })
    .attr("transform", d => { const [x, y] = path.centroid(d.f); return `translate(${x},${y})`; })
    .select("path")
    .attr("stroke", d => d.color)
    .attr("d", d => {
      const L = len(d.v), dir = d.left ? -1 : 1;  // Trzaskowski left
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
// what a click could pick: a district, then its gmina (inside the selected district: the gmina)
export function senTargets(f) {
  const id = f.properties.id;
  if (!sen.unitDistrict[id]) return [{ type: "district", id }];
  const d = sen.unitDistrict[id];
  return d === senDistrictOf(state.sel) ? [{ type: "unit", id }] : [{ type: "district", id: d }, { type: "unit", id }];
}
// the places on the Senate map right now
export const senShown = () => (state.level === "gminas" ? sen.units.map(f => ({ type: "unit", id: f.properties.id }))
  : [...sen.districts.filter(f => !senOpen(f.properties.id)).map(f => ({ type: "district", id: f.properties.id })),
    ...sen.units.filter(f => senOpen(sen.unitDistrict[f.properties.id])).map(f => ({ type: "unit", id: f.properties.id }))]);

// The Sejm's places (decided December 13, 2026): voivodeship › district › powiat › gmina, as the
// districts are drawn (whole powiats inside one voivodeship, Electoral Code). Map by sets the level
// of the whole map; a click opens the place one step down: a voivodeship its districts, a district
// its powiats (district 19, Warsaw, one powiat: its gminas, the city's 18 districts), a powiat its
// gminas. A city with powiat rights (Kraków) is a powiat with no gminas below it
const LEVEL_OF = { voivodeship: 1, district: 2, powiat: 3, gmina: 4 };
const TYPES = ["nation", "voivodeship", "district", "powiat", "gmina"];
const trees = new WeakMap();
function tree() {
  if (!trees.has(sej)) {
    const pd = {}, dv = {}, dp = {};
    for (const [g, d] of Object.entries(sej.gminaDistrict)) { pd[g.slice(0, 4)] = d; dv[d] = g.slice(0, 2); }
    for (const [p, d] of Object.entries(pd)) (dp[d] ??= []).push(p);
    trees.set(sej, { powiatDistrict: pd, districtVoiv: dv, districtPowiats: dp });
  }
  return trees.get(sej);
}
const key = sel => `${sel.type}:${sel.id ?? ""}`;
// a place's ancestor of a type ("district" of gmina 126101: "13")
function above(sel, type) {
  const t = tree(), id = sel.id;
  if (type === "voivodeship") return sel.type === "district" ? t.districtVoiv[id] : id.slice(0, 2);
  if (type === "district") return sel.type === "gmina" ? sej.gminaDistrict[id] : sel.type === "powiat" ? t.powiatDistrict[id] : sel.type === "district" ? id : null;
  if (type === "powiat") return id.slice(0, 4);
  return id;
}
const onePowiat = d => tree().districtPowiats[d]?.length === 1;
// a voivodeship that is one district (Lubusz, Opole, Podlaskie, Holy Cross in 2023): the same place,
// so it is that district (decided December 13, 2026): its shape on the map, its district when picked
export const soleDistrict = v => { const ds = Object.entries(tree().districtVoiv).filter(([, x]) => x === v); return ds.length === 1 ? ds[0][0] : null; };
export const sejFit = sel => (sel.type === "voivodeship" && soleDistrict(sel.id) ? { type: "district", id: soleDistrict(sel.id) } : sel);
export const sejLeaf = sel => sel.type === "gmina" || (sel.type === "powiat" && !hasGminas(sel.id));
export function sejParent(sel) {
  if (sel.type === "gmina") {
    const d = above(sel, "district");
    return hasGminas(sel.id.slice(0, 4)) && !onePowiat(d) ? { type: "powiat", id: sel.id.slice(0, 4) } : { type: "district", id: d };
  }
  if (sel.type === "powiat") return { type: "district", id: above(sel, "district") };
  if (sel.type === "district") return soleDistrict(above(sel, "voivodeship")) ? { type: "nation" } : { type: "voivodeship", id: above(sel, "voivodeship") };
  return { type: "nation" };
}
const chainOf = sel => { const c = new Set(); for (let p = sel; p.type !== "nation"; p = sejParent(p)) c.add(key(p)); return c; };
// a place's children on the map: one step down, or the map's level when that is deeper
export function sejKids(node) {
  const base = ["voivodeships", "districts", "powiats", "gminas"].indexOf(state.level) + 1;
  const next = node.type === "nation" ? 1 : node.type === "district" && onePowiat(node.id) ? 4 : LEVEL_OF[node.type] + 1;
  let level = Math.max(next, base);
  if (level === 3 && node.type === "district" && onePowiat(node.id)) level = 4;
  const type = TYPES[level];
  const all = type === "district" ? sej.districts : shapes[{ voivodeship: "voivodeships", powiat: "powiats", gmina: "gminas" }[type]];
  return all.map(f => ({ type, id: f.properties.id })).filter(s => node.type === "nation" || above(s, node.type) === node.id);
}
// the places on the map now: the map's level, the selection and what holds it opened one step down
export function sejShown(sel = state.sel) {
  const chain = chainOf(sel), out = [];
  const open = k => chain.has(key(k)) || (k.type === "voivodeship" && chain.has(`district:${soleDistrict(k.id)}`));
  const walk = node => { for (const k of sejKids(node)) (open(k) && !sejLeaf(k) ? walk(k) : out.push(k)); };
  walk({ type: "nation" });
  return out;
}
export const sejDistrictOf = sel => (sel.type === "nation" || sel.type === "voivodeship" ? null : above(sel, "district"));
export const sejShape = sel => (sel.type === "district" ? sej.byId.get(`d${sel.id}`) : sel.type === "nation" ? null : shapeById.get(sel.id));
function drawSejmSelection() {
  const s = state.sel, f = sejShape(s), shown = new Set(sejShown().map(key));
  const voiv = s.type === "nation" ? null : above(s, "voivodeship");
  selPath.attr("d", f ? path(f) : null);
  const style = (sel, l) => l.style("display", d => (shown.has(key(sel(d))) ? null : "none"))
    .classed("dim", d => voiv != null && above(sel(d), "voivodeship") !== voiv)
    .classed("pickable", d => voiv != null && above(sel(d), "voivodeship") === voiv);
  for (const l of LEVELS) style(d => ({ type: TYPE_OF_LEVEL[l], id: d.properties.id }), layer(l));
  style(d => ({ type: "district", id: d.properties.id }), sejLayer());
}
// what a click could pick: from the next place down from the deepest one open around the shape
// clicked, to the shape's own place
export function sejTargets(f) {
  const me = sejFit(sej.isDistrict.has(f) ? { type: "district", id: f.properties.id } : { type: TYPE_OF_LEVEL[LEVELS[f.properties.id.length / 2 - 1]], id: f.properties.id });
  const path = []; for (let p = me; p.type !== "nation"; p = sejParent(p)) path.unshift(p);
  const chain = chainOf(state.sel);
  let i = path.length - 1; while (i >= 0 && !chain.has(key(path[i]))) i--;
  return path.slice(Math.min(i + 1, path.length - 1));
}

// Seats (decided December 12, 2026): on the Sejm's district map, each district's seats as dots,
// one per seat, colored by list, left to right as on the spectrum, in rows at the district's most
// inner point; the same screen size at every zoom (--inv, as the town names)
let seatsOf = null;  // set by sejm.js: () => [{ id, dots: [color, ...] }] while Seats is on, else null
export const setSeatsOf = f => { seatsOf = f; };
const anchors = new WeakMap();  // sej -> { s: the screen scale they were placed for, at: Map(district id -> [x, y]) }
// the point inside a district farthest from its edge (a coarse grid, then finer around the best),
// so the dots sit inside rings like district 20 around Warsaw; never where its dots (half sizes hw,
// hh) would touch dots placed before (avoid: boxes [x0, y0, x1, y1])
function innerPoint(f, hw = 0, hh = 0, avoid = []) {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const rings = polys.map(p => p.map(r => r.map(c => projection(c))));
  const area = r => Math.abs(d3.polygonArea(r[0]));
  const best = rings.reduce((a, b) => (area(b) > area(a) ? b : a));
  const segs = best.flatMap(r => r.slice(1).map((p, i) => [r[i], p]));
  const dist = (x, y) => {
    let m = Infinity;
    for (const [[ax, ay], [bx, by]] of segs) {
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    return m;
  };
  const free = (x, y) => !avoid.some(([a, b, c, d]) => x + hw > a && x - hw < c && y + hh > b && y - hh < d);
  const inside = (x, y) => d3.polygonContains(best[0], [x, y]) && !best.slice(1).some(h => d3.polygonContains(h, [x, y])) && free(x, y);
  const xs = best[0].map(p => p[0]), ys = best[0].map(p => p[1]);
  let [x0, x1, y0, y1] = [d3.min(xs), d3.max(xs), d3.min(ys), d3.max(ys)], top = null;
  for (let step = Math.max(x1 - x0, y1 - y0) / 24, round = 0; round < 3; round++, step /= 6) {
    for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) {
      if (!inside(x, y)) continue;
      const d = dist(x, y);
      if (!top || d > top[2]) top = [x, y, d];
    }
    if (!top) return avoid.length ? innerPoint(f) : path.centroid(f);  // no room clear of the others: the inner point
    [x0, x1, y0, y1] = [top[0] - step, top[0] + step, top[1] - step, top[1] + step];
  }
  return [top[0], top[1]];
}
const R = 3.2, GAP = 7.6;  // dot radius and spacing, in screen pixels on the whole-country map
const grid = n => { const cols = Math.ceil(Math.sqrt(n * 1.6)); return [cols, Math.ceil(n / cols)]; };
// every district's dots, the districts with the most seats first; each placed clear of those before
// it (Warsaw's 20 and the ring around it), at the whole-country map's scale
function placeAll(items, s) {
  const out = new Map(), boxes = [], pad = 3 * s;
  for (const d of [...items].sort((a, b) => b.dots.length - a.dots.length)) {
    const [cols, rows] = grid(d.dots.length), hw = ((cols - 1) / 2 * GAP + R) * s + pad, hh = ((rows - 1) / 2 * GAP + R) * s + pad;
    const f = sej.byId.get(`d${d.id}`);
    let p = innerPoint(f, hw, hh, boxes);
    out.set(d.id, p);
    boxes.push([p[0] - hw, p[1] - hh, p[0] + hw, p[1] + hh]);
  }
  return out;
}
// zoomed in, the dots grow a little, as the shift arrows (up to 2.5 times). The size follows the
// map's width on screen (decided December 12, 2026, measured for no overlaps): 1.25 times the base
// size from 900 pixels up, the base size at 750, down to 55% on phones (410 pixels and less)
const dotSize = () => {
  const w = W / placeScale(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  return clamp(w / 750, 0.55, 1) * (1 + 0.25 * clamp((w - 750) / 150, 0, 1));
};
export const seatScale = k => placeScale() * dotSize() * Math.min(Math.sqrt(k), 2.5) / k;
function drawSeats() {
  // every district's dots, an opened one's too (over its powiats; decided December 13, 2026)
  const items = state.office === "sejm" && state.level === "districts" && seatsOf ? seatsOf() : null;  // null: Winner is not on
  gSeats.style("display", items ? null : "none");
  d3.select("#map").classed("seats-on", !!items);  // the town names step aside: the dots are the map
  if (!items) return;
  gSeats.style("--inv", seatScale(d3.zoomTransform(svg.node()).k));
  const s = placeScale() * dotSize();
  if (anchors.get(sej)?.s !== s) anchors.set(sej, { s, at: placeAll(items, s) });
  const at = anchors.get(sej).at;
  gSeats.selectAll("g.seat-group").data(items, d => d.id)
    .join(enter => { const e = enter.append("g").attr("class", "seat-group"); e.append("g").attr("class", "place-in"); return e; })
    .attr("transform", d => `translate(${at.get(d.id)})`)
    .select("g.place-in").selectAll("circle").data(d => {
      // rows about 1.6 times as wide as tall, centered; the last row centered too
      const n = d.dots.length, [cols, rows] = grid(n);
      return d.dots.map((c, i) => {
        const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, k = i - r * cols;
        // a dot: its color, or { c, gained } (the Sejm's "Since 2019")
        return { c: c.c ?? c, gained: !!c.gained, x: (k - (inRow - 1) / 2) * GAP, y: (r - (rows - 1) / 2) * GAP };
      });
    })
    // a seat gained since the earlier election ("Since 2019", compare.js): a ring
    .join("circle").attr("r", R).attr("cx", d => d.x).attr("cy", d => d.y).attr("fill", d => (d.gained ? "none" : d.c))
    .classed("gained", d => !!d.gained).style("--c", d => d.c);
}
