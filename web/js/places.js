// City names on the map, for every country: which cities get a name at this zoom, where each name
// goes, and its mark. The country gives its cities and rules (country.places):
//   load()            -> [{ name, region, pop, cap, p (map units) }]: region is the state or
//                        voivodeship, cap 2 = national capital (star), 1 = regional capital (ring)
//   tier(pop)         0, 1 or 2: the name's and dot's size
//   minPop(k), max(k) the smallest city named and how many names at most, at zoom k
//   region(sel)       the selection's region (its cities first, the others in grey), or null
//   skip(c, region)   a city to leave out while a region is selected (US: Alaska, Hawaii insets)
//   always(c, k)      a city named at zoom k whatever its size (Poland: voivodeship capitals)
//   label(c)          the name to show (translations), else c.name
import { state } from "./state.js";
import { country } from "./country.js";
import { gPlaces, svg } from "./map.js";

// Which cities get a name depends on the zoom: the largest for the whole country, more as you
// zoom in. Largest first; a name that would overlap one already placed is left out. Sizes are in
// screen pixels: the map's own units are scaled down on narrow screens. Three sizes (name and
// dot), and capitals marked as in an atlas: a star for the national capital, a ring for regional
// capitals (a selected region's capital always shows).
export const PLACE_FS = [13, 11, 10], PLACE_R = [3.2, 2.4, 1.9];
export let places = [];
// map units per screen pixel. The map is scaled to fit its box: by its width, or by its height
// when the box is height-limited (Poland's map: never taller than the screen), and then the
// names must grow by the same amount to keep their size
export function placeScale() {
  const r = svg.node().getBoundingClientRect(), sw = r.width / country.W, sh = r.height / country.H;
  return 1 / ((sh && sh < sw * 0.995 ? sh : sw) || 1);
}
export function drawPlaces() {
  if (!places.length) return;
  const P = country.places, { W, H } = country;
  const t = d3.zoomTransform(svg.node()), s = placeScale();
  gPlaces.style("--inv", s / t.k);
  const minPop = P.minPop(t.k);
  const max = P.max(t.k), placed = [], shown = [];
  // the selected region's cities first; neighbors after, in a quieter grey
  const st = state.sel.type === "nation" ? null : P.region(state.sel);
  const order = st ? places.filter(c => c.st === st).concat(places.filter(c => c.st !== st)) : places;
  // candidates in view, then names: a name may not cover another candidate's dot
  const cands = [];
  for (const c of order) {
    if (cands.length >= 60) break;
    const own = c.st === st;
    if (c.pop < minPop && !(own && (c.pop >= minPop / 4 || c.cap)) && !P.always?.(c, t.k)) continue;
    if (st && !own && P.skip?.(c, st)) continue;
    const [sx, sy] = t.apply(c.p);
    if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
    cands.push({ c, sx, sy, own });
  }
  const dot = 3 * s;
  const hits = (b, o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1];
  for (const { c, sx, sy, own } of cands) {
    if (shown.length >= max) break;
    // label boxes in map-view units (screen pixels times s): right of the dot, else left, below, above
    const fs = PLACE_FS[c.tier], tw = (c.label.length * fs * (c.tier ? 0.58 : 0.62) + 5) * s, bh = (fs + 3) * s, d = (PLACE_R[c.tier] + 1) * s;
    const sides = [
      ["r", [sx - d, sy - bh / 2, sx + tw + d, sy + bh / 2]],
      ["l", [sx - tw - d, sy - bh / 2, sx + d, sy + bh / 2]],
      ["b", [sx - tw / 2, sy - d, sx + tw / 2, sy + bh + d]],
      ["t", [sx - tw / 2, sy - bh - d, sx + tw / 2, sy + d]]];
    // a city whose dot is already under a bigger city's name is left out
    if (placed.some(o => hits([sx - dot, sy - dot, sx + dot, sy + dot], o))) continue;
    const free = sides.filter(([, b]) => b[0] >= 0 && b[1] >= 0 && b[2] <= W && b[3] <= H && !placed.some(o => hits(b, o)));
    // best: a side that covers no other city's dot; else any free side
    const fit = free.find(([, b]) => !cands.some(o => o.c !== c && hits(b, [o.sx - dot, o.sy - dot, o.sx + dot, o.sy + dot]))) || free[0];
    if (!fit) continue;
    placed.push(fit[1]);
    shown.push({ ...c, side: fit[0], other: !!st && !own });
  }
  gPlaces.selectAll("g.place").data(shown, c => c.name + c.st)
    .join(enter => {
      const e = enter.append("g").attr("class", "place").attr("transform", c => `translate(${c.p[0]},${c.p[1]})`);
      const inner = e.append("g").attr("class", "place-in");
      // the national capital: a star; a regional capital: a ring; other cities: a dot sized by population
      inner.append("path").attr("class", c => (c.cap === 2 ? "mark star" : c.cap ? "mark ring" : "mark"))
        .attr("d", c => (c.cap === 2 ? starPath(4.6) : circlePath(c.cap ? 3 : PLACE_R[c.tier])));
      inner.append("text").attr("class", c => `t${c.tier}`).text(c => c.label);
      return e;
    })
    .classed("other", c => c.other)
    .call(sel => sel.select("text")
      .attr("x", c => { const g = PLACE_R[c.tier] + 3; return c.side === "r" ? g : c.side === "l" ? -g : 0; })
      .attr("y", c => { const g = PLACE_FS[c.tier] / 2 + PLACE_R[c.tier] + 2; return c.side === "b" ? g : c.side === "t" ? -g : 0; })
      .attr("dy", "0.35em")
      .attr("text-anchor", c => (c.side === "r" ? "start" : c.side === "l" ? "end" : "middle")));
}
export const circlePath = r => `M${-r},0a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
export function starPath(r) {
  const pts = d3.range(10).map(k => { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * 0.42 : r; return `${(q * Math.cos(a)).toFixed(2)},${(q * Math.sin(a)).toFixed(2)}`; });
  return `M${pts.join("L")}Z`;
}
// fetched once the page has started (the names are drawn on the first map); c.st is the region
export function initPlaces() {
  const P = country.places;
  P.load().then(d => {
    places = d.map(c => ({ ...c, st: c.region, label: P.label?.(c) ?? c.name, tier: P.tier(c.pop) }));
    drawPlaces();
  }).catch(() => { /* no labels */ });
  window.addEventListener("resize", () => { drawPlaces(); country.onResize?.(); });
}
