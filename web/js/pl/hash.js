// Shareable links for Poland: #year=2020&round=1&color=margin&map=powiats&place=1465
// Defaults (2025, round 2, Winner, gminas, the whole country) are left out.
import { state } from "../state.js";
import { LEVELS, MAP_OF_YEAR, shapeById, typeOfId, useMap } from "./data.js";
import { hasGminas } from "./map.js";
import { shading } from "./president.js";

export function writeHash() {
  const p = new URLSearchParams();
  if (state.year !== 2025) p.set("year", state.year);
  if (state.round === 0) p.set("round", "1");
  if (state.cmap === "margin") p.set("color", shading() === "share" ? "share" : "margin");
  if (state.level !== "gminas") p.set("map", state.level);
  if (state.sel.type !== "nation") p.set("place", state.sel.id);
  history.replaceState(null, "", location.pathname + location.search + (p.size ? "#" + p.toString() : ""));
}
// async: a place is looked up on the map of the link's year, loaded first
export async function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  state.office = "president";
  state.year = +p.get("year") in MAP_OF_YEAR ? +p.get("year") : 2025;
  await useMap(state.year);
  state.round = p.get("round") === "1" ? 0 : null;
  state.cmap = ["margin", "share"].includes(p.get("color")) ? "margin" : "winner";  // the second coloring, whichever this round uses
  state.level = LEVELS.includes(p.get("map")) ? p.get("map") : "gminas";
  const id = p.get("place");
  // a city that is its own powiat (Kraków) opens as the powiat: its one gmina is the same place
  const sel = id && shapeById.has(id) ? { type: typeOfId(id), id } : { type: "nation" };
  state.sel = sel.type === "gmina" && !hasGminas(id.slice(0, 4)) ? { type: "powiat", id: id.slice(0, 4) } : sel;
}
