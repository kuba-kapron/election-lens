// The hover box over the map.
import { country, view } from "./country.js";
import { clickTarget, hoverPath, lastPointer, tip, wrap } from "./map.js";

// the hover box: the outline of what a click would pick (when the country gives one), and what
// the view says about it
export function showTip(e, f) {
  const target = clickTarget(f);
  const outline = country.hoverShape?.(target);
  hoverPath.attr("d", outline ? country.path(outline) : null);
  tip.innerHTML = view().tip(f, target);
  placeTip(e);
}

export function placeTip(e) {
  if (lastPointer === "touch") tip.querySelectorAll(".hint").forEach(h => { h.textContent = h.textContent.replace(/^Click/, "Tap again"); });
  tip.hidden = false;
  const r = wrap.getBoundingClientRect();
  // right of and below the pointer; else left of or above it; never past the screen's edges (phones)
  const pad = 8, gap = 14, vw = document.documentElement.clientWidth, vh = window.innerHeight;
  tip.style.maxWidth = (vw - 2 * pad) + "px";
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = e.clientX + gap, y = e.clientY + gap;
  if (x + w > Math.min(r.right, vw - pad)) x = e.clientX - gap - w;
  if (y + h > vh - pad && e.clientY - gap - h >= pad) y = e.clientY - gap - h;
  x = Math.max(pad, Math.min(x, vw - pad - w));
  y = Math.max(pad, Math.min(y, vh - pad - h));
  tip.style.left = (x - r.left) + "px";
  tip.style.top = (y - r.top) + "px";
}

