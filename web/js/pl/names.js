// Place and candidate names on Poland's pages. In English, voivodeships and cities that have an
// English name are translated (Lower Silesian, Warsaw); other names stay Polish (decided
// November 13, 2026). Powiats: "Powiat bolesławiecki", or the city's name for a city with powiat
// rights. Gminas: PKW's "m. X" (a town) is "X", "gm. X" is "Gmina X".
import { results } from "./data.js";
import { hasGminas, parentOf } from "./map.js";

// the voivodeships' usual English names
export const VOIVODESHIP_EN = {
  "02": "Lower Silesian", "04": "Kuyavian-Pomeranian", "06": "Lublin", "08": "Lubusz", "10": "Łódź",
  "12": "Lesser Poland", "14": "Masovian", "16": "Opole", "18": "Subcarpathian", "20": "Podlaskie",
  "22": "Pomeranian", "24": "Silesian", "26": "Holy Cross", "28": "Warmian-Masurian",
  "30": "Greater Poland", "32": "West Pomeranian",
};
// cities with an English name
export const CITY_EN = { Warszawa: "Warsaw" };
const city = n => CITY_EN[n] ?? n;

export function placeName(sel) {
  const names = results.names;
  if (sel.type === "nation") return "Poland";
  if (sel.type === "voivodeship") return VOIVODESHIP_EN[sel.id] ?? names.voivodeships[sel.id];
  if (sel.type === "powiat") {
    const n = names.powiats[sel.id];
    return n[0] === n[0].toLowerCase() ? `Powiat ${n}` : city(n);
  }
  const n = names.gminas[sel.id];
  return n.startsWith("m. ") ? city(n.slice(3)) : n.startsWith("gm. ") ? `Gmina ${n.slice(4)}` : n;
}
// the Races card's short form, so more of the name fits: "bolesławiecki", "G. Bolesław" (the "G."
// stays: a town and the gmina around it can share a name within one powiat)
export const shortName = sel => placeName(sel).replace(/^Powiat /, "").replace(/^Gmina /, "G. ");
// A–Z by the name itself: "Powiat białobrzeski" under B, "Gmina Bolesław" under B
export const sortName = sel => placeName(sel).replace(/^(Powiat|Gmina) /, "");
// Warsaw, the powiat whose gminas are the city's 18 districts
export const WARSAW = "1465";
// the line under a place's name: the places above it ("Powiat bolesławiecki, Lower Silesian")
export function parentName(sel) {
  const up = [];
  for (let p = parentOf(sel); p.type !== "nation"; p = parentOf(p)) {
    // a city with powiat rights is its own powiat: name it once
    if (!(p.type === "powiat" && placeName(p) === placeName(sel))) up.push(placeName(p));
  }
  return up.join(", ");
}
// the hover box's hint: what a click opens
export const hintFor = sel => (sel.type === "voivodeship" ? `<span class="hint">Click to see its powiats</span>`
  : sel.type === "powiat" && hasGminas(sel.id) ? `<span class="hint">Click to see its gminas</span>` : "");
// "Rafał Trzaskowski" -> "Trzaskowski"
export const surname = c => c.name.split(" ").slice(1).join(" ");
