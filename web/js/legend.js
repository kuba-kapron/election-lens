// The legend under the map: each view writes its own.
import { view } from "./country.js";
import { RUNNING_TEXT, keepTogetherIn } from "./format.js";

// the legend: each view says what its colors mean (see views/); short words and numbers kept with
// the next word in its lines
export function drawLegend() {
  const el = document.getElementById("legend");
  el.innerHTML = view().legend();
  keepTogetherIn(el, RUNNING_TEXT);
}

