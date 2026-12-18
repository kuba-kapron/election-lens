// The map every country shares: the SVG, zoom, the hover box and clicks, the selected outline,
// and badges, arrows and labels over the country's own layers (country.mapLayers).
import { country, view } from "./country.js";
import { showTip } from "./tooltip.js";
import { drawLegend } from "./legend.js";
import { select } from "./actions.js";
import { state } from "./state.js";
import { placeScale } from "./places.js";

export const svg = d3.select("#map");
export const defs = svg.append("defs");
export const g = svg.append("g");
export const hoverPath = g.append("path").attr("class", "hover-state");
export const selPath = g.append("path").attr("class", "selected");
// round badges inside places (US: the electoral votes Maine and Nebraska split)
export const gBadges = g.append("g").attr("class", "ev-badges");
// shift arrows: drawn in map coordinates, then scaled back (arrowScale) so they grow only a little
// when zooming
export const gArrows = g.append("g").attr("class", "arrows");
// Flip stripes (a place won by the other side than last time): a pattern of a light base with
// stripes in the winner's color, url(#id) as a fill. On the map they keep one screen size (6px per
// stripe pair) at every zoom and screen width, like the city names; without this they shrink with
// the map. The legend's swatches use a twin, url(#id-key), that is never rescaled
export function stripes(id, base, stripe) {
  for (const [pid, key] of [[id, false], [`${id}-key`, true]]) {
    const pat = defs.selectAll(`pattern#${pid}`).data([pid]).join(enter => {
      const e = enter.append("pattern").attr("id", pid).classed("key", key).attr("patternUnits", "userSpaceOnUse")
        .attr("width", 6).attr("height", 6).attr("patternTransform", "rotate(45)");
      e.append("rect").attr("width", 6).attr("height", 6);
      e.append("rect").attr("class", "stripe").attr("width", 3).attr("height", 6);
      return e;
    });
    pat.select("rect").attr("fill", base);
    pat.select("rect.stripe").attr("fill", stripe);
  }
  sizeStripes();
}
export function sizeStripes(k = d3.zoomTransform(svg.node()).k) {
  defs.selectAll("pattern:not(.key)").attr("patternTransform", `rotate(45) scale(${placeScale() / k})`);
}
// the arrows' scale at zoom k (decided December 1, 2026): on screen they grow with the square root
// of the zoom, up to three times their size (2x at 4x zoom), so they stay readable next to the
// places they sit in without crowding the whole-country map
export const arrowScale = k => Math.min(Math.sqrt(k), 3) / k;
// city names: on top, never catching clicks
export const gPlaces = g.append("g").attr("class", "places");

export const zoom = d3.zoom().scaleExtent([1, 32])
  .on("zoom", e => {
    g.attr("transform", e.transform);
    country.onZoom?.(e.transform.k);
    if (e.sourceEvent) hideTip();
  })
  .on("end", () => { country.onZoomEnd?.(); syncReset(); });
// once the country is known: the map's size, and its layers under the overlays above
export function initMap() {
  const { W, H } = country;
  svg.attr("viewBox", `0 0 ${W} ${H}`);
  zoom.translateExtent([[0, 0], [W, H]]);
  country.mapLayers(g, ".hover-state");
  svg.call(zoom).on("dblclick.zoom", null);
}

// the view that shows a shape (none: the whole map); fill = share of the map the shape should
// take up (a county gets less, so its neighbors stay visible)
function fitView(feature, fill = 0.85) {
  if (!feature) return d3.zoomIdentity;
  const { W, H, path } = country;
  const [[x0, y0], [x1, y1]] = path.bounds(feature);
  const k = Math.max(1, Math.min(32, fill / Math.max((x1 - x0) / W, (y1 - y0) / H)));
  return d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
}
export function zoomTo(feature, fill) {
  svg.transition().duration(feature ? 700 : 600).call(zoom.transform, fitView(feature, fill));
}
// "Reset view": shown once the map was zoomed or dragged away from the view of the place in
// view, back to that view (the breadcrumbs go up a level instead)
const reset = document.getElementById("map-reset");
reset.addEventListener("click", () => zoomTo(...country.zoomTarget(state.sel)));
export function syncReset() {
  const now = d3.zoomTransform(svg.node()), fit = fitView(...country.zoomTarget(state.sel));
  reset.hidden = Math.abs(now.k / fit.k - 1) < 0.01 && Math.hypot(now.x - fit.x, now.y - fit.y) < 1;
}

export const tip = document.getElementById("tip");
// Map clicks and the tooltip. Mouse: the tooltip follows the pointer, a click opens the place.
// Touch: the first tap shows the place's tooltip, a second tap on the same place opens it.
export let lastPointer = "mouse", tipKey = null;
export const placeKey = f => { const t = clickTarget(f); return `${t.type}:${t.id}`; };
export function hideTip() {
  tip.hidden = true;
  hoverPath.attr("d", null);
  tipKey = null;
}
export function mapHandlers(sel) {
  return sel
    .on("click", (e, f) => {
      if (lastPointer === "touch" && tipKey !== placeKey(f)) {
        showTip(e, f);
        tipKey = placeKey(f);
        return;
      }
      hideTip();
      select(clickTarget(f), true);
    })
    .on("mousemove", (e, f) => { if (lastPointer !== "touch") showTip(e, f); })
    .on("mouseleave", () => { if (lastPointer !== "touch") hideTip(); });
}
// what kind of pointer the next click comes from; 2: a tap outside the map's shapes closes the tooltip
window.addEventListener("pointerdown", e => {
  lastPointer = e.pointerType || "mouse";
  if (!e.target.closest?.("#map path")) hideTip();
}, true);
export const wrap = document.querySelector(".map-wrap");

// the view colors the shapes (after the country's own preparation); the country draws the
// selection and any arrows
export function drawMap() {
  country.beforeDraw?.();
  view().drawShapes();
  drawMapExtras();
}
// everything drawn over the colored shapes
export function drawMapExtras() {
  country.drawSelection();
  drawLegend();
  drawBadges();
  country.drawArrows?.();
}

export const drawBadges = () => view().badges();
// round badges inside places, one per item ({ st, xy }): the caller fills in color and text
export const badgeMarks = items => gBadges.selectAll("g.ev-badge").data(items, d => d.st)
  .join(enter => {
    const e = enter.append("g").attr("class", "ev-badge");
    e.append("circle").attr("r", 9);
    e.append("text").attr("text-anchor", "middle").attr("dy", 4);
    return e;
  })
  .attr("transform", d => `translate(${d.xy[0]},${d.xy[1]})`);
// What a click on a shape picks (decided December 15, 2026, one rule for every country and race).
// The view lists the places a click could pick there, outermost first: from the first one not
// opened yet down to the shape's own place (view().targets(f)). The click picks the deepest of them
// big enough on screen to aim at, else the outermost; a level the race names as "group first"
// (view().groupFirst: the US House's states, with their delegations) is never skipped. Hover names
// the same place, so the two never disagree. To change the rule: CLICK below (minimum 0: always
// the shape's own place, as the map's level; minimum Infinity: always one step down from the
// selection)
export const CLICK = { minPx: 14, minPxTouch: 24 };
const areas = new WeakMap();  // feature -> its area in map units (the projection does not change)
// a place's size on screen in pixels: the side of a square of its area, at the zoom in view
export function screenSize(sel) {
  const f = country.zoomTarget(sel)[0];
  if (!f) return Infinity;
  if (!areas.has(f)) areas.set(f, country.path.area(f));
  return Math.sqrt(areas.get(f)) * d3.zoomTransform(svg.node()).k * mapWidth / country.W;
}
// the map's width on screen, kept up to date (read on every hover: no layout of the page each time)
let mapWidth = 0;
new ResizeObserver(([e]) => { mapWidth = e.contentRect.width; }).observe(svg.node());
export function pickTarget(chain, groupFirst) {
  const g = groupFirst ? chain.findIndex(t => t.type === groupFirst) : -1;
  if (g >= 0) chain = chain.slice(0, g + 1);
  const min = lastPointer === "touch" ? CLICK.minPxTouch : CLICK.minPx;
  for (let i = chain.length - 1; i > 0; i--) if (screenSize(chain[i]) >= min) return chain[i];
  return chain[0];
}
export const clickTarget = f => { const v = view(); return pickTarget(v.targets(f), v.groupFirst); };
