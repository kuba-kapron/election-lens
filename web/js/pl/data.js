// Poland's data: the map (gminas, Warsaw by district, powiats, voivodeships) and the 2025
// presidential results, both rounds (pipeline/pl/; web/data/pl/). Loaded with this module.
import { site } from "../site.js";

const [geo, loaded, people] = await Promise.all([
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
export const shapes = Object.fromEntries(LEVELS.map(l => [l, topojson.feature(geo, geo.objects[l]).features]));
export const shapeById = new Map(LEVELS.flatMap(l => shapes[l].map(f => [f.properties.id, f])));
export const outline = topojson.mesh(geo, geo.objects.voivodeships, (a, b) => a === b);
export const voivLines = topojson.mesh(geo, geo.objects.voivodeships, (a, b) => a !== b);

// The map box takes Poland's own proportions (nearly square; the US box is wide), with a margin
// so the coast and borders do not touch its edges (decided November 13, 2026)
export const W = 975, MARGIN = 24;
const all = { type: "FeatureCollection", features: shapes.voivodeships };
const [[x0, y0], [x1, y1]] = d3.geoPath(d3.geoIdentity().reflectY(true)).bounds(all);
export const H = Math.round((W - 2 * MARGIN) * (y1 - y0) / (x1 - x0) + 2 * MARGIN);
export const projection = d3.geoIdentity().reflectY(true).fitExtent([[MARGIN, MARGIN], [W - MARGIN, H - MARGIN]], all);
export const path = d3.geoPath(projection);

// how many gminas each powiat has: a powiat with one (a city with powiat rights, like Kraków)
// is the lowest level there
export const gminaCount = {};
for (const f of shapes.gminas) gminaCount[f.properties.id.slice(0, 4)] = (gminaCount[f.properties.id.slice(0, 4)] || 0) + 1;
