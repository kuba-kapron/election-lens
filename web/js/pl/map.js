// Poland's map: voivodeship, powiat and gmina layers, and which of them shows where.
// The map tools pick a level (Voivodeships | Powiats | Gminas). A selected place opens one level
// deeper inside it, as a selected US state shows its counties: a voivodeship shows its powiats,
// a powiat its gminas; the places around it stay at the level they had.
import { state } from "../state.js";
import { gArrows, mapHandlers, selPath, svg } from "../map.js";
import { placeScale } from "../places.js";
import { H, LEVELS, TYPE_OF_LEVEL, W, depth, gminaCount, mapYear, outline, path, projection, sej, sen, shapeById, shapes, typeOfId, voivLines } from "./data.js";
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
  // the map's size on screen can change without the window resizing (the page's scroll bar coming and
  // going, the panel's layout settling): the dots are placed for that size, so they follow it (December
  // 21, 2026: on another screen they were drawn for a size the map no longer had)
  let size = "";
  new ResizeObserver(() => {
    const r = svg.node().getBoundingClientRect(), now = `${Math.round(r.width)}x${Math.round(r.height)}`;
    if (now !== size) { size = now; drawSeats(); }
  }).observe(svg.node());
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
const anchors = new WeakMap();  // sej -> { key: the screen scale and the groups' rows they were placed for, at: Map(district id -> [x, y]), out: Map(district id -> its inner point) for groups moved out }
// the point inside a district with the most room for its dots (a coarse grid, then finer around the
// best), so the dots sit inside rings like district 20 around Warsaw; never where its dots (half sizes
// hw, hh) would touch dots placed before (avoid: boxes [x0, y0, x1, y1]). Room for a box as wide as
// the dots' rows (December 20, 2026; until then for a circle): the distance to the edge measured in
// boxes of the dots' proportions (aspect: width / height), so a long district gets its dots along it
function innerPoint(f, hw = 0, hh = 0, avoid = [], aspect = hh ? hw / hh : 1, lines = []) {
  const { best, segs, box: [bx0, by0, bx1, by1] } = prepared(f);
  // the half height of the largest box of the dots' proportions centered at (x, y) clear of the edge:
  // for each edge segment, the smallest max(|dx| / aspect, |dy|) along it (piecewise linear: its
  // least value is at an end or where |dx| / aspect and |dy| meet or vanish). Stops early once it is
  // no more than `need` (the best found so far: this point cannot beat it; December 21, 2026, speed)
  const dist = (x, y, need) => {
    let m = Infinity;
    for (let i = 0; i < segs.length; i += 4) {
      const u0 = (segs[i] - x) / aspect, v0 = segs[i + 1] - y, du = (segs[i + 2] - segs[i]) / aspect, dv = segs[i + 3] - segs[i + 1];
      let lo = Math.min(Math.max(Math.abs(u0), Math.abs(v0)), Math.max(Math.abs(u0 + du), Math.abs(v0 + dv)));
      for (const t of [-u0 / du, -v0 / dv, (v0 - u0) / (du - dv), -(u0 + v0) / (du + dv)]) {
        if (t > 0 && t < 1) { const e = Math.max(Math.abs(u0 + t * du), Math.abs(v0 + t * dv)); if (e < lo) lo = e; }
      }
      if (lo < m) { m = lo; if (m <= need) return m; }
    }
    return m;
  };
  // clear of the boxes to avoid and of the lines given (segments [a, b], with 4 pixels' room: lines = [])
  const room = lines.room ?? 0;
  const free = (x, y) => !avoid.some(([a, b, c, d]) => x + hw > a && x - hw < c && y + hh > b && y - hh < d)
    && !lines.some(([a, b]) => segHitsBox(a, b, [x - hw - room, y - hh - room, x + hw + room, y + hh + room]));
  const inside = (x, y) => free(x, y) && d3.polygonContains(best[0], [x, y]) && !best.slice(1).some(h => d3.polygonContains(h, [x, y]));
  let [x0, x1, y0, y1] = [bx0, bx1, by0, by1], top = null;
  for (let step = Math.max(x1 - x0, y1 - y0) / 16, round = 0; round < 3; round++, step /= 5) {
    for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) {
      if (!inside(x, y)) continue;
      const d = dist(x, y, top ? top[2] : -1);
      if (!top || d > top[2]) top = [x, y, d];
    }
    if (!top) return avoid.length ? null : path.centroid(f);  // no room clear of the others: null
    [x0, x1, y0, y1] = [top[0] - step, top[0] + step, top[1] - step, top[1] + step];
  }
  return top;  // [x, y, the half height of the largest box of the dots' proportions there]
}
// A district on the map's plane, prepared once (December 21, 2026: placing the dots took up to a minute
// and a half): every polygon's rings projected and thinned to points at least 1/500 of its size apart
// (polys), the largest polygon (best), its edges as one flat array (segs: x0, y0, x1, y1, ...) and box
const preps = new WeakMap();
function prepared(f) {
  if (preps.has(f)) return preps.get(f);
  const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p.map(r => r.map(c => projection(c))));
  const all = polys.flat(2), xs = all.map(q => q[0]), ys = all.map(q => q[1]);
  const eps = Math.hypot(d3.max(xs) - d3.min(xs), d3.max(ys) - d3.min(ys)) / 500;
  const thin = r => { const out = [r[0]]; for (const q of r.slice(1, -1)) { const l = out[out.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= eps) out.push(q); } out.push(r[r.length - 1]); return out.length >= 4 ? out : r; };
  const thinned = polys.map(p => p.map(thin));
  const area = p => Math.abs(d3.polygonArea(p[0]));
  const best = thinned.reduce((a, b) => (area(b) > area(a) ? b : a));
  const segs = new Float64Array(best.reduce((n, r) => n + (r.length - 1) * 4, 0));
  let k = 0;
  for (const r of best) for (let i = 1; i < r.length; i++) { segs[k++] = r[i - 1][0]; segs[k++] = r[i - 1][1]; segs[k++] = r[i][0]; segs[k++] = r[i][1]; }
  const bx = best[0].map(q => q[0]), by = best[0].map(q => q[1]);
  const out = { polys: thinned, best, segs, box: [d3.min(bx), d3.min(by), d3.max(bx), d3.max(by)],
    inside: q => thinned.some(g => d3.polygonContains(g[0], q) && !g.slice(1).some(h => d3.polygonContains(h, q))) };
  preps.set(f, out);
  return out;
}
const R = 3.2, GAP = 7.6;  // dot radius and spacing, in screen pixels on the whole-country map
// the usual rows, about 1.6 times as wide as tall
const grid = n => { const cols = Math.ceil(Math.sqrt(n * 1.6)); return [cols, Math.ceil(n / cols)]; };
const dotColor = c => c.c ?? c;
// A group's rows (their lengths) for a width of `cols` dots. A list's dots break onto the next row only
// when two or more go there and two or more stay (the owner, December 20 and 21, 2026: one KO dot left
// alone on a row is hard to read): where a full row would break that way, the row ends one dot
// earlier or later (or two earlier), so rows may differ in length; each row is centered
function rowsOf(dots, cols) {
  const n = dots.length, lens = [];
  const clean = b => {  // a break before dot b leaves no list's dot alone
    if (b >= n || dotColor(dots[b - 1]) !== dotColor(dots[b])) return true;
    const c = dotColor(dots[b]);
    let before = 0, after = 0;
    for (let j = b - 1; j >= 0 && dotColor(dots[j]) === c; j--) before++;
    for (let j = b; j < n && dotColor(dots[j]) === c; j++) after++;
    return before > 1 && after > 1;
  };
  for (let i = 0; i < n;) {
    const len = [cols, cols - 1, cols + 1, cols - 2].find(L => L > 0 && clean(i + L)) ?? cols;
    lens.push(Math.min(len, n - i));
    i += len;
  }
  return lens;
}
// how many breaks still leave a lone dot; a last row of one dot counts too (it reads as left over)
function lone(dots, lens) {
  let bad = lens.length > 1 && lens[lens.length - 1] === 1 ? 1 : 0, i = 0;
  for (const L of lens.slice(0, -1)) {
    i += L;
    const c = dotColor(dots[i]);
    if (dotColor(dots[i - 1]) !== c) continue;
    let before = 0, after = 0;
    for (let j = i - 1; j >= 0 && dotColor(dots[j]) === c; j--) before++;
    for (let j = i; j < dots.length && dotColor(dots[j]) === c; j++) after++;
    if (before === 1 || after === 1) bad++;
  }
  return bad;
}
// the compact rows (a group moved out): the usual width, or the nearest one with fewer lone dots (rows
// of one length first)
function gridOf(dots) {
  const n = dots.length, [base] = grid(n);
  return d3.range(Math.max(1, base - 2), base + 3).flatMap(c => [[d3.range(0, n, c).map(i => Math.min(c, n - i)), 0], [rowsOf(dots, c), 1]])
    .sort((a, b) => lone(dots, a[0]) - lone(dots, b[0]) || a[1] - b[1] || Math.abs(d3.max(a[0]) - base) - Math.abs(d3.max(b[0]) - base))[0][0];
}
// every district's dots, the districts with the most seats first; each placed clear of those before
// it (Warsaw's 20 and the ring around it), at the whole-country map's scale. The rows follow the
// district's shape (the owner, December 21, 2026: a long district gets its dots along it): from two
// columns fewer to two more than the usual 1.6 : 1, the width whose box has the most room where it
// fits, without lone dots where it can be done. A district whose dots do not fit inside it,
// clear of the others (December 20, 2026: bigger dots), gets them moved out with a line back to it (the
// owner: "connect with a line"); those are placed last, the largest first
function placeAll(items, s, frame) {
  const at = new Map(), out = new Map(), rowsBy = new Map(), boxes = [], cards = [], fitted = [], pad = 3 * s, gap = 5 * s, later = [];
  const size = lens => [((d3.max(lens) - 1) / 2 * GAP + R) * s + pad, ((lens.length - 1) / 2 * GAP + R) * s + pad];
  const freeOf = bs => (x, y, hw, hh) => !bs.some(([a, b, c, e]) => x + hw > a && x - hw < c && y + hh > b && y - hh < e);
  const free = freeOf(boxes);
  for (const d of [...items].sort((a, b) => b.dots.length - a.dots.length)) {
    const n = d.dots.length, [base] = grid(n), f = sej.byId.get(`d${d.id}`);
    let best = null;
    // From two columns fewer to two more than the usual width. Rows of one length that leave no list's
    // dot alone on a row come first (the owner's rule, December 20, 2026), then rows of a dot more or less
    // where that avoids one (rowsOf), then the fewest lone dots; among those, the most room, a little
    // against straying from the usual width
    for (let cols = Math.max(1, base - 2); cols <= Math.min(n, base + 2); cols++) {
      const even = d3.range(0, n, cols).map(i => Math.min(cols, n - i)), ragged = rowsOf(d.dots, cols);
      const tries = [[even, lone(d.dots, even) ? 2 + lone(d.dots, even) : 0]];
      if (String(ragged) !== String(even)) tries.push([ragged, lone(d.dots, ragged) ? 2 + lone(d.dots, ragged) : 1]);  // the same rows: tried once
      for (const [lens, rank] of tries) {
        if (best && rank > best.rank) continue;  // cannot beat the best already found
        const [hw, hh] = size(lens), p = innerPoint(f, hw, hh, boxes);
        // fits: a spot clear of the others whose dots mostly cover the district, not its neighbors
        if (!p || !fitsIn(f, p, hw, hh)) continue;
        const score = p[2] / hh - 0.15 * Math.abs(cols - base);
        if (!best || rank < best.rank || (rank === best.rank && score > best.score)) best = { rank, score, p, lens, hw, hh };
      }
    }
    // only lone dots fit here: moved out in rows without them, where there are such rows (the owner's rule
    // over the dots staying in their district)
    if (!best || (best.rank >= 2 && !lone(d.dots, gridOf(d.dots)))) { later.push(d); continue; }
    const { p, lens, hw, hh } = best;
    at.set(d.id, [p[0], p[1]]);
    rowsBy.set(d.id, lens);
    boxes.push([p[0] - hw, p[1] - hh, p[0] + hw, p[1] + hh]);
    fitted.push({ d, f, hw, hh, i: boxes.length - 1 });
  }
  // the districts on the map's plane: a card off the map covers none of them
  const land = sej.districts.flatMap(f => prepared(f).polys.map(p => p[0]));
  const offLand = ([x0, y0, x1, y1]) => {
    const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]];
    return !pts.some(q => land.some(r => d3.polygonContains(r, q)));
  };
  // The lines back (the owner, December 20 and 21, 2026): a line runs from inside its district (q,
  // edgeEnd) to its card; it may not run under a group or start under one, cross another line, or have
  // a group set on it; the card stays whole inside the map's frame
  const leads = [];
  const grow = ([a, b, c, e], m) => [a - m, b - m, c + m, e + m];
  const inFrame = ([a, b, c, e]) => a > frame[0] + 2 * s && b > frame[1] + 2 * s && c < frame[2] - 2 * s && e < frame[3] - 2 * s;
  for (const d of later) {
    const lens = gridOf(d.dots), [hw, hh] = size(lens), f = sej.byId.get(`d${d.id}`), home = innerPoint(f).slice(0, 2);
    const box = (x, y) => [x - hw, y - hh, x + hw, y + hh];
    // a card keeps a gap from every other group and card (the owner, December 21, 2026: too close)
    // and its line, from inside the district to the card's border, is long enough to see (the owner,
    // December 21, 2026: Warsaw's was too short)
    const shows = (q, x, y) => {
      const dx = q[0] - x, dy = q[1] - y, len = Math.hypot(dx, dy);
      const inCard = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity) * len;
      return len - inCard >= 18 * s;
    };
    // with room around them (the owner, December 21, 2026: lines passing right next to other dots, and
    // close to each other near their ends): a line keeps 8 pixels from every group and card, and 14 from
    // every other line. Where no spot has that room, half of it, then none: but a line never runs under
    // a group or crosses another line (until December 21, 2026 the last resort dropped those rules too)
    // (returns the line's start, or null). The start: on the way from the district's inner point to the
    // card first (edgeStarts), else any spot of the district clear of the other groups, nearest the card
    // first (December 21, 2026: where neighbors' dots cover the middle of a small district, Katowice's)
    const { inside } = prepared(f), [fx0, fy0, fx1, fy1] = prepared(f).box, st = Math.max(fx1 - fx0, fy1 - fy0) / 20;
    const spotsOf = bs => {
      const out = [];
      for (let x = fx0 + st / 2; x < fx1; x += st) for (let y = fy0 + st / 2; y < fy1; y += st) {
        const near = [[x, y], [x - 6 * s, y], [x + 6 * s, y], [x, y - 6 * s], [x, y + 6 * s]];
        if (near.every(q => inside(q)) && !bs.some(b => segHitsBox([x, y], [x, y], grow(b, 4 * s)))) out.push([x, y]);
      }
      return out;
    };
    // bs: the boxes to keep clear of (every group and card, or the cards alone: below)
    const clear = (m = 1, bs = boxes) => {
      const spots = spotsOf(bs), freeHere = freeOf(bs);
      return (x, y) => {
        if (!freeHere(x, y, hw + gap, hh + gap) || !inFrame(box(x, y)) || leads.some(([a, b]) => segHitsBox(a, b, grow(box(x, y), 8 * m * s)))) return null;
        const ok = q => shows(q, x, y) && !bs.some(b => segHitsBox(q, [x, y], grow(b, 8 * m * s))) && !leads.some(([a, b]) => segDist(a, b, q, [x, y]) <= 14 * m * s);
        const near = [...spots].sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)).slice(0, 12);
        return edgeStarts(f, home, [x, y], s).find(ok) ?? near.find(ok) ?? null;
      };
    };
    // rings around the district's inner point, 48 directions each; far enough that the line shows.
    // First off the map within a short way (abroad or the sea: it covers no district; the owner,
    // December 21, 2026), else the nearest clear spot, with less room around it if need be
    const ring = (maxRad, ok) => {
      for (let rad = Math.max(hw, hh) + 14 * s; rad < maxRad; rad += 4 * s) {
        for (let a = 0; a < 48; a++) {
          const x = home[0] + rad * Math.cos(a * Math.PI / 24), y = home[1] + rad * Math.sin(a * Math.PI / 24), q = ok(x, y);
          if (q) return [[x, y], q];
        }
      }
      return null;
    };
    const c1 = clear();
    let found = ring(110 * s, (x, y) => (offLand(box(x, y)) ? c1(x, y) : null)) ?? ring(W, c1) ?? ring(W, clear(0.5)) ?? ring(W, clear(0));
    // Walled in by its neighbors' dots (Katowice: no line can leave the district without running under a
    // group; December 21, 2026): the card and its line placed against the other cards and lines only, then
    // the groups in their way step aside inside their own districts, clear of every card and line
    let aside = false;
    if (!found) { found = ring(110 * s, (x, y) => (offLand(box(x, y)) ? clear(1, cards)(x, y) : null)) ?? ring(W, clear(1, cards)) ?? ring(W, clear(0, cards)); aside = !!found; }
    found ??= ring(W, (x, y) => (free(x, y, hw, hh) && inFrame(box(x, y)) ? edgeEnd(f, home, [x, y], s) : null)) ?? [home, home];
    const [p, q] = found;
    at.set(d.id, p);
    out.set(d.id, q);
    rowsBy.set(d.id, lens);
    const cb = box(...p);
    boxes.push(cb);
    cards.push(cb);
    leads.push([q, p]);
    if (aside) {
      const lines = Object.assign([...leads], { room: 8 * s });
      for (const g of fitted) {
        const b = boxes[g.i];
        if (!segHitsBox(q, p, grow(b, 8 * s)) && freeOf([b])(...p, hw + gap, hh + gap)) continue;  // not in the way
        const others = boxes.filter((_, j) => j !== g.i).map(o => (cards.includes(o) ? grow(o, gap) : o));
        const np = innerPoint(g.f, g.hw, g.hh, others, g.hw / g.hh, lines);
        if (!np) continue;  // no room left in its district: it stays (a rare overlap)
        at.set(g.d.id, [np[0], np[1]]);
        boxes[g.i] = [np[0] - g.hw, np[1] - g.hh, np[0] + g.hw, np[1] + g.hh];
      }
    }
  }
  return { at, out, rowsBy };
}
// where a line from a district's inner point (home) to its moved group (p) should end: inside the
// district, before the border where it leaves it (the owner, December 21, 2026: "the line could start at
// the border", then: not so close to it that it seems to point at the border): a third of the way back
// toward the inner point, at least 12 pixels (s: the screen scale), never past the inner point; home
// where p is inside
const edgeEnd = (f, home, p, s) => edgeStarts(f, home, p, s)[0];
// the points a line may start from, the preferred first: a third of the way back from the border, then
// deeper toward the inner point, where the first lies under another group (December 21, 2026)
function edgeStarts(f, home, p, s) {
  const { inside } = prepared(f);
  const at = t => [home[0] + (p[0] - home[0]) * t, home[1] + (p[1] - home[1]) * t];
  if (inside(p)) return [home];
  let lo = 0, hi = 1;  // the last point inside along the line: lo inside, hi outside
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (inside(at(m))) lo = m; else hi = m; }
  const len = Math.hypot(p[0] - home[0], p[1] - home[1]), inside0 = lo * len;  // inner point to the border
  return [Math.max(12 * s, inside0 / 3), inside0 / 2, inside0 * 2 / 3, inside0 * 0.85, inside0]
    .filter((b, i, all) => b >= 12 * s || i === 0).map(b => at(Math.max(0, lo - Math.min(b, inside0) / len)));
}
// the distance between the segments a-b and c-d (0 where they cross)
function segDist(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)) return 0;
  const toSeg = (p, u, v) => { const dx = v[0] - u[0], dy = v[1] - u[1], t = Math.max(0, Math.min(1, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - u[0] - t * dx, p[1] - u[1] - t * dy); };
  return Math.min(toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));
}
// whether the segment from a to b crosses the box [x0, y0, x1, y1] (Liang–Barsky clipping)
function segHitsBox([ax, ay], [bx, by], [x0, y0, x1, y1]) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}
// the dots' box at p mostly inside the district: its center and three of the middles of its sides
function fitsIn(f, [x, y], hw, hh) {
  const { inside } = prepared(f);  // on the map's plane, as innerPoint
  const pts = [[x, y], [x - hw * 0.7, y], [x + hw * 0.7, y], [x, y - hh * 0.7], [x, y + hh * 0.7]];
  return inside(pts[0]) && pts.filter(inside).length >= 4;
}
// zoomed in, the dots grow a little, as the shift arrows (up to 2.5 times). The size follows the
// map's width on screen (decided December 12, 2026, measured for no overlaps). Bigger since December
// 20, 2026 (the owner: too small; groups that do not fit are moved out with a line): 1.6 times the base
// size from 900 pixels up, the base size at 750, down to 75% on phones (560 pixels and less; 55% before)
const dotSize = () => {
  const w = W / placeScale(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  return clamp(w / 750, 0.75, 1) * (1 + 0.6 * clamp((w - 750) / 150, 0, 1));
};
export const seatScale = k => placeScale() * dotSize() * Math.min(Math.sqrt(k), 2.5) / k;
// The groups are placed once for the whole-country map (its size on screen), inside its frame; zooming
// only grows the dots (--inv) and never moves them (the owner, December 21, 2026: placing them again
// after each zoom made zooming slow on a slower computer)
export function drawSeats() {
  // every district's dots, an opened one's too (over its powiats; decided December 13, 2026)
  const items = state.office === "sejm" && state.level === "districts" && seatsOf ? seatsOf() : null;  // null: Winner is not on
  gSeats.style("display", items ? null : "none");
  d3.select("#map").classed("seats-on", !!items);  // the town names step aside: the dots are the map
  if (!items) return;
  gSeats.style("--inv", seatScale(d3.zoomTransform(svg.node()).k));
  const s = seatScale(1);
  // placed again when the map's size on screen or any group's dots change (another year, other coalitions)
  const key = `${s.toFixed(5)}|${items.map(d => `${d.id}:${d.dots.map(dotColor).join("")}`).join(",")}`;
  if (anchors.get(sej)?.key !== key) anchors.set(sej, { key, ...placeAll(items, s, [0, 0, W, H]) });
  const { at, out, rowsBy } = anchors.get(sej);
  // a group moved out: a line from its district (a small dot there) to it, under every group. The line
  // stops at the card's border (the owner, December 21, 2026: the card has no fill, so the line showed
  // up to its middle): a mask hides it inside the cards, drawn as the cards are, at the zoom's size
  // (the mask sits in gSeats, so it takes the same --inv)
  const moved = items.filter(d => out.has(d.id));
  const mask = gSeats.selectAll("mask#seat-lead-mask").data([0]).join(e => {
    const m = e.insert("mask", ":first-child").attr("id", "seat-lead-mask").attr("maskUnits", "userSpaceOnUse")
      .attr("x", -1e5).attr("y", -1e5).attr("width", 2e5).attr("height", 2e5);
    m.append("rect").attr("x", -1e5).attr("y", -1e5).attr("width", 2e5).attr("height", 2e5).attr("fill", "white");
    return m;
  });
  mask.selectAll("g.mask-card").data(moved, d => d.id)
    .join(e => { const g = e.append("g").attr("class", "mask-card"); g.append("g").attr("class", "place-in").append("rect").attr("fill", "black"); return g; })
    .attr("transform", d => `translate(${at.get(d.id)})`)
    .select("rect").each(function (d) {
      const lens = rowsBy.get(d.id), w = (d3.max(lens) - 1) * GAP + 2 * R + 6, h = (lens.length - 1) * GAP + 2 * R + 6;
      d3.select(this).attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h).attr("rx", 4);
    });
  gSeats.selectAll("g.seat-leads").data([0]).join(e => e.insert("g", "mask + *").attr("class", "seat-leads").attr("mask", "url(#seat-lead-mask)"))
    .selectAll("g.seat-lead").data(moved, d => d.id)
    .join(e => { const g = e.append("g").attr("class", "seat-lead"); g.append("line"); g.append("circle"); return g; })
    .call(g => g.select("line").attr("x1", d => out.get(d.id)[0]).attr("y1", d => out.get(d.id)[1]).attr("x2", d => at.get(d.id)[0]).attr("y2", d => at.get(d.id)[1]))
    .call(g => g.select("circle").attr("cx", d => out.get(d.id)[0]).attr("cy", d => out.get(d.id)[1]));
  const groups = gSeats.selectAll("g.seat-group").data(items, d => d.id)
    .join(enter => { const e = enter.append("g").attr("class", "seat-group"); const p = e.append("g").attr("class", "place-in"); p.append("rect").attr("class", "seat-card"); return e; })
    .attr("transform", d => `translate(${at.get(d.id)})`)
    .classed("moved", d => out.has(d.id));
  // a moved group sits on a card, so it reads over a neighbor's dots or the sea
  groups.select("rect.seat-card").each(function (d) {
    const lens = rowsBy.get(d.id), w = (d3.max(lens) - 1) * GAP + 2 * R + 6, h = (lens.length - 1) * GAP + 2 * R + 6;
    d3.select(this).attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h).attr("rx", 4);
  });
  groups.select("g.place-in").selectAll("circle").data(d => {
      // the rows placeAll chose, each centered
      const lens = rowsBy.get(d.id), rowOf = lens.flatMap((L, r) => Array(L).fill(r)), startOf = lens.map((L, r) => d3.sum(lens.slice(0, r)));
      const rows = lens.length;
      return d.dots.map((c, i) => {
        const r = rowOf[i], inRow = lens[r], k = i - startOf[r];
        // a dot: its color, or { c, gained } (the Sejm's "Since 2019")
        return { c: c.c ?? c, gained: !!c.gained, x: (k - (inRow - 1) / 2) * GAP, y: (r - (rows - 1) / 2) * GAP };
      });
    })
    // a seat gained since the earlier election ("Since 2019", compare.js): a ring
    .join("circle").attr("r", R).attr("cx", d => d.x).attr("cy", d => d.y).attr("fill", d => (d.gained ? "none" : d.c))
    .classed("gained", d => !!d.gained).style("--c", d => d.c);
}
