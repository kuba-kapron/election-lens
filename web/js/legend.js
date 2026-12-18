// The legend under the map: each view writes its own.
import { view } from "./country.js";
import { RUNNING_TEXT, attr, keepTogetherIn } from "./format.js";
import { state } from "./state.js";
import { render } from "./actions.js";

// the legend: each view says what its colors mean (see views/); short words and numbers kept with
// the next word in its lines
export function drawLegend() {
  const el = document.getElementById("legend");
  el.innerHTML = view().legend();
  keepTogetherIn(el, RUNNING_TEXT);
}


// Shift's Arrows toggle (every country, December 18, 2026; until then the US one sat in the map
// tools): in the Shift legend, next to what it changes. title: which way the arrows point
const ARROWS_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12L12 5M7.5 4.5L12 5L11.4 9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const legendArrows = title => `<button type="button" class="chip legend-arrows" data-legend-arrows aria-pressed="${!!state.arrows}" title="${attr(title)}">${ARROWS_ICON}Arrows</button>`;
document.getElementById("legend").addEventListener("click", e => {
  if (!e.target.closest("[data-legend-arrows]")) return;
  state.arrows = !state.arrows;
  render({ toggles: true, map: true, hash: true });
});
