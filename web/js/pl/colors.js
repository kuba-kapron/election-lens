// Candidate colors on Poland's pages, read from the CSS (--pl-<surname>, light and dark), and
// each one's Margin steps from the neutral color to the full color, as the US map does.
import { fold } from "../format.js";

export let colors = {};
export function readColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  const neutral = v("--neutral");
  const dark = cs.getPropertyValue("color-scheme").trim() === "dark";
  const stops = dark ? [0.4, 0.55, 0.7, 0.85, 1] : [0.22, 0.42, 0.62, 0.82, 1];
  colors = { neutral, nodata: v("--nodata"), other: v("--muted"), cand: {}, ramp: {} };
  for (const key of ["trzaskowski", "nawrocki", "mentzen", "braun", "holownia", "zandberg", "biejat", "kosiniak-kamysz"]) {
    const c = v(`--pl-${key}`);
    colors.cand[key] = c;
    colors.ramp[key] = stops.map(k => d3.interpolateLab(neutral, c)(k));
  }
  const o = colors.other;
  colors.ramp.other = stops.map(k => d3.interpolateLab(neutral, o)(k));
  // for candidates without a color of their own, on round 1's map with candidate groups only
  // (pl/groups.js): --pl-extra-1 ... in style.css
  colors.extra = [1, 2, 3, 4, 5, 6].map(n => v(`--pl-extra-${n}`));
  ramps.clear();
  ramps.stops = stops;
}
const ramps = new Map();
// the steps from the neutral color to any color, as each candidate's ramp
export function rampFrom(c) {
  if (!ramps.has(c)) ramps.set(c, ramps.stops.map(k => d3.interpolateLab(colors.neutral, c)(k)));
  return ramps.get(c);
}
readColors();
// candidates who ran for the same party as one above take that party's color (2020)
const SAME = { duda: "nawrocki", bosak: "mentzen", biedron: "biejat" };  // PiS, Konfederacja, Lewica
// a candidate's key: the surname without Polish letters ("Hołownia" -> "holownia")
const key = c => { const k = fold(c.name.split(" ").pop()).replace("ł", "l"); return SAME[k] ?? k; };
export const colorOf = c => colors.cand[key(c)] ?? colors.other;
export const rampOf = c => colors.ramp[key(c)] ?? colors.ramp.other;
export const hasColor = c => key(c) in colors.cand;
// Sejm and Senate committees (December 11, 2026): the colors of the parties behind them, as their
// presidential candidates (KO orange, PiS blue, Trzecia Droga Hołownia's yellow, Lewica red,
// Konfederacja navy); Bezpartyjni Samorządowcy the first extra color, the Senate Pact's
// independents the second, the German Minority (Sejm) the third; everyone else grey
// 2019's Polish Coalition (PSL's list) in PSL's green, as Kosiniak-Kamysz
const COMMITTEE = { ko: "trzaskowski", pis: "nawrocki", td: "holownia", lewica: "biejat", konf: "mentzen", kp: "kosiniak-kamysz" };
const EXTRA = { bs: 0, pakt: 1, mn: 2 };
// a member taken out of its list (coalitions.js: "ind~13-staron") in its list's colors
const own = code => (typeof code === "string" ? code.split("~")[0] : code);
export const committeeColor = c => { const code = own(c); return COMMITTEE[code] ? colors.cand[COMMITTEE[code]] : code in EXTRA ? colors.extra[EXTRA[code]] : colors.other; };
export const committeeRamp = c => { const code = own(c); return COMMITTEE[code] ? colors.ramp[COMMITTEE[code]] : code in EXTRA ? rampFrom(colors.extra[EXTRA[code]]) : colors.ramp.other; };
