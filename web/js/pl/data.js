// Poland's data: the map (gminas, Warsaw by district, powiats, voivodeships) under each
// election's borders, and the presidential results, 2020 and 2025, both rounds (pipeline/pl/;
// web/data/pl/). The 2025 map and the results load with this module; another year's map when
// that year is opened (useMap).
import { site } from "../site.js";

const [geo2025, loaded, people] = await Promise.all([
  d3.json(`${site.data}/geo-2025.json`),
  d3.json(`${site.data}/president.json`),
  d3.json("/img/people/pl/people.json").catch(() => ({})),  // candidate photos and their credits
]);
export const results = loaded;
// approved Commons photos (pipeline/pl/photos/), by key: the last name in plain letters
export const photos = people;

// the levels, from the country down: a place's level is the length of its TERYT code
// (voivodeship 2 digits, powiat 4, gmina 6)
export const LEVELS = ["voivodeships", "powiats", "gminas"];
export const LEVEL_OF_TYPE = { voivodeship: "voivodeships", powiat: "powiats", gmina: "gminas" };
export const TYPE_OF_LEVEL = { voivodeships: "voivodeship", powiats: "powiat", gminas: "gmina" };
export const depth = sel => (sel.type === "nation" ? 0 : sel.id.length / 2);
export const typeOfId = id => ["", "voivodeship", "powiat", "gmina"][id.length / 2];
// Each election on the borders it was held under (gminas split or moved between elections):
// the map file of each year with results; the shapes below are those of the year in view
export const MAP_OF_YEAR = { 2019: "2019", 2020: "2020", 2023: "2023", 2025: "2025" };
const maps = {};
function readMap(geo) {
  const shapes = Object.fromEntries(LEVELS.map(l => [l, topojson.feature(geo, geo.objects[l]).features]));
  const gminaCount = {};  // how many gminas each powiat has (one: a city with powiat rights, like Kraków)
  for (const f of shapes.gminas) gminaCount[f.properties.id.slice(0, 4)] = (gminaCount[f.properties.id.slice(0, 4)] || 0) + 1;
  return {
    shapes, gminaCount,
    shapeById: new Map(LEVELS.flatMap(l => shapes[l].map(f => [f.properties.id, f]))),
    outline: topojson.mesh(geo, geo.objects.voivodeships, (a, b) => a === b),
    voivLines: topojson.mesh(geo, geo.objects.voivodeships, (a, b) => a !== b),
  };
}
maps["2025"] = readMap(geo2025);
export let mapYear, shapes, shapeById, outline, voivLines, gminaCount;
function setMap(key) {
  mapYear = key;
  ({ shapes, shapeById, outline, voivLines, gminaCount } = maps[key]);
}
setMap("2025");
// the map of a year's election, loaded the first time it is needed
export async function useMap(year) {
  const key = MAP_OF_YEAR[year] ?? "2025";
  if (!maps[key]) maps[key] = readMap(await d3.json(`${site.data}/geo-${key}.json`));
  setMap(key);
}

// The map box takes Poland's own proportions (nearly square; the US box is wide), with a margin
// so the coast and borders do not touch its edges (decided November 13, 2026)
export const W = 975, MARGIN = 24;
const all = { type: "FeatureCollection", features: shapes.voivodeships };  // the same frame for every year
const [[x0, y0], [x1, y1]] = d3.geoPath(d3.geoIdentity().reflectY(true)).bounds(all);
export const H = Math.round((W - 2 * MARGIN) * (y1 - y0) / (x1 - x0) + 2 * MARGIN);
export const projection = d3.geoIdentity().reflectY(true).fitExtent([[MARGIN, MARGIN], [W - MARGIN, H - MARGIN]], all);
export const path = d3.geoPath(projection);


// The Senate (December 11, 2026): its results (pipeline/pl/sejmsenat/build_senate.py) and its
// districts (build_districts.py), loaded the first time the Senate is opened. The map's lowest
// level is the gminas, except the three cities split between two districts (Wrocław, Łódź,
// Kraków), which are two pieces each ("026401-7": Wrocław's part in district 7)
export let senate = null;
// party logos (pipeline/pl/photos/fetch_party_logos.sh): { committee code: file in /img/parties/pl/ }
export let partyLogos = {};
const senMaps = {};
export let sen = null;  // { districts: [features], units: [features], byId: Map, unitDistrict: {unit id: district} }
export async function useSenate(year) {
  const y = String(year);
  [senate, partyLogos] = await Promise.all([senate ?? d3.json(`${site.data}/senate.json`),
    d3.json("/img/parties/pl/parties.json").catch(() => ({})), useMap(year)]);
  if (!senMaps[y]) {
    const geo = await d3.json(`${site.data}/districts-${y}.json`);
    const districts = topojson.feature(geo, geo.objects.senate).features;
    const parts = topojson.feature(geo, geo.objects.parts).features;
    const split = new Set(parts.map(f => f.properties.id.slice(0, 6)));
    const units = [...maps[MAP_OF_YEAR[y]].shapes.gminas.filter(f => !split.has(f.properties.id)), ...parts];
    const e = senate.elections[y];
    senMaps[y] = {
      districts, units, lines: topojson.mesh(geo, geo.objects.senate, (a, b) => a !== b),
      byId: new Map([...districts.map(f => [`d${f.properties.id}`, f]), ...units.map(f => [f.properties.id, f])]),
      unitDistrict: Object.fromEntries(Object.entries(e.units).map(([id, u]) => [id, u.d])),
    };
  }
  sen = senMaps[y];
}

// The Sejm (December 12, 2026): its results (pipeline/pl/sejmsenat/build_sejm.py) and its 41
// districts (build_districts.py), loaded the first time the Sejm is opened. Districts are made of
// whole gminas, so the map's levels are the president's, plus the districts
export let sejm = null;
const sejMaps = {};
export let sej = null;  // { districts: [features], lines, byId: Map("d13" -> feature), isDistrict: WeakSet, gminaDistrict }
export async function useSejm(year) {
  const y = String(year);
  [sejm, partyLogos] = await Promise.all([sejm ?? d3.json(`${site.data}/sejm.json`),
    d3.json("/img/parties/pl/parties.json").catch(() => ({})), useMap(year)]);
  if (!sejMaps[y]) {
    const geo = await d3.json(`${site.data}/districts-${y}.json`);
    const districts = topojson.feature(geo, geo.objects.sejm).features;
    sejMaps[y] = {
      districts, lines: topojson.mesh(geo, geo.objects.sejm, (a, b) => a !== b),
      byId: new Map(districts.map(f => [`d${f.properties.id}`, f])), isDistrict: new WeakSet(districts),
      gminaDistrict: sejm.elections[y].gminaDistrict,
    };
  }
  sej = sejMaps[y];
}
