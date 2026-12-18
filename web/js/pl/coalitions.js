// Coalitions (December 13, 2026; the Sejm's, then the Senate's too, December 17, 2026): the Combine
// of a race of lists. Each list (a Sejm list, a Senate committee) is off (left out of the map), alone,
// or in coalition 1, 2 or 3, whose lists' votes and seats are added up. The panel then shows the
// coalitions' seats against the majority, the map colors by coalition: Winner by district its seats
// in the coalitions' colors, Margin the lead of one coalition (or list) over the next. Seats are the
// seats the lists won, added up: not a new share-out, which would assume how their voters would have
// voted for a joint list. Kept per race and election, in the link as
// groups=ko+td+lewica,pis+konf&off=bs (a coalition's color: its first list there, else its largest).
//
// Each race of lists registers itself in RACES (sejm.js, senate.js): { election() (lists, committees,
// national row, districts with their row, seats won per list, lists on the ballot), named, presets,
// preset (the one on when the page opens, or none), noun ("lists"), ... }; lists.js draws their
// shared parts (seats, votes, legend)
import { state } from "../state.js";
import { attr, pct } from "../format.js";
import { colors, committeeColor, committeeRamp } from "./colors.js";
import { committeeShort } from "./names.js";
import { site } from "../site.js";

export const RACES = {};
export const race = () => RACES[state.office];
export const GROUPS = 3;
// Ready-made coalitions (decided December 13, 2026), each checked against two sources. Named as they
// were before the election (the owner, December 13, 2026: "15 October Coalition" was coined after
// it); the hover text tells what came after:
// - the democratic opposition: the Civic Coalition (KO), Third Way (TD) and the Left, so called before the election (English
//   Wikipedia's "15 October Coalition": the parties opposing the PiS-led United Right, except
//   Konfederacja, "were referred to as the Democratic Opposition"; Polish Wikipedia's "Koalicja 15
//   października": "Przed przejęciem władzy ... określali ją również mianem opozycji demokratycznej")
// - the 15 October Coalition (Koalicja 15 października): KO, Trzecia Droga (PSL and Polska 2050) and
//   the Left, the government formed after the 2023 election, 248 seats in it (English Wikipedia's
//   "15 October Coalition"; Polish Wikipedia's "Koalicja 15 października": "komitety Koalicji
//   Obywatelskiej, Trzeciej Drogi i Nowej Lewicy uzyskały łącznie 248 mandatów")
// - the right: PiS ("Right-wing") and Konfederacja ("Right-wing to far-right"), as English
//   Wikipedia's infoboxes place them ("Law and Justice", "Confederation Liberty and Independence")
// A coalition with exactly these lists takes the hover text (and a name, where one is set), however
// it was set (race().named: the Sejm's are these)
export const SEJM_NAMED = [
  { lists: ["ko", "td", "lewica"], name: "Democratic opposition", short: "Dem. opposition", note: "As the Civic Coalition (KO), Third Way (TD) and the Left, and their supporters called themselves before the election; after it they formed the government, the 15 October Coalition.", title: "The Civic Coalition (KO), Third Way (TD) and the Left, as their parties and supporters called themselves before the election; after it they formed the government, the 15 October Coalition" },
  { lists: ["pis", "konf"], name: "The right", title: "PiS and Konfederacja, both right-wing" },
];
// "vs everyone else" first (decided December 13, 2026): Konfederacja did not, officially, set out to
// govern with PiS, so the three that formed the government against everyone else is the plainer view
export const SEJM_PRESETS = [{ id: "dem", label: "Democratic opposition vs everyone else", title: "KO + TD + Left against every other list", sets: [["ko", "td", "lewica"]] },
  { id: "k15", label: "Democratic opposition vs the right", title: "KO + TD + Left against PiS + Konfederacja", sets: [["ko", "td", "lewica"], ["pis", "konf"]] }];
const election = () => race().election();
const codes = () => election().lists;
const byYear = {};  // per race and election
const yearKey = () => `${state.office}|${state.year}`;
const blank = () => ({ off: [], sets: Array.from({ length: GROUPS }, () => []), color: Array(GROUPS).fill(null) });
// the race's preset on when the page opens (the Senate: its pact, a real alliance), else every list alone
function initial() {
  const id = typeof race().preset === "function" ? race().preset() : race().preset;
  const s = blank(), p = presetsHere().find(x => x.id === id);
  p?.sets.forEach((m, g) => { s.sets[g] = m.filter(c => codes().includes(c)); });
  return s;
}
const setting = () => (byYear[yearKey()] ??= initial());
// the race's presets this election has every list of (the Sejm's of 2023: not in 2019, without Third Way)
const presetsHere = () => (race().presets ?? []).filter(p => p.sets.flat().every(c => codes().includes(c)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function placeOf(code, s = setting()) {
  if (s.off.includes(code)) return "off";
  const g = s.sets.findIndex(m => m.includes(code));
  return g < 0 ? "alone" : g + 1;
}
function assign(code, to) {
  const s = setting();
  s.off = s.off.filter(k => k !== code);
  s.sets.forEach((m, g) => { s.sets[g] = m.filter(k => k !== code); if (s.color[g] === code) s.color[g] = null; });
  if (to === "off") s.off.push(code);
  else if (to !== "alone") s.sets[to - 1].push(code);
}
const clear = () => { byYear[yearKey()] = blank(); };
// anything other than every list alone
export const custom = () => codes().some(c => placeOf(c) !== "alone");
export const hasGroups = () => setting().sets.some(m => m.length);

// a list's short label ("KO", "Left"), its name ("German Minority") where it has no abbreviation
const label = code => { const k = election().committees[code]; return committeeShort(code, k) ?? (site.lang === "pl" ? k.pl : k.en); };
// The units, coalitions first (by number), then the single lists by votes: { id, group (number or
// null), members (list indices), lead (the list whose color it takes), code (a single list's), label,
// color, ramp }. The lists switched off are in none
let cache = {};
export function units() {
  const e = election(), s = setting(), sig = `${yearKey()}|${JSON.stringify(s)}`;
  if (cache.sig === sig && cache.e === e && cache.colors === colors) return cache.units;  // colors: a new theme reads new ones
  const cs = codes(), votes = i => e.national[3 + i];
  const byVotes = cs.map((_, i) => i).sort((a, b) => votes(b) - votes(a));
  const out = [];
  s.sets.forEach((m, g) => {
    const members = byVotes.filter(i => m.includes(cs[i]));
    if (!members.length) return;
    const lead = members.find(i => cs[i] === s.color[g]) ?? members[0];
    const named = (race().named ?? []).find(n => n.lists.length === members.length && members.every(i => n.lists.includes(cs[i])));
    out.push({ id: `g${g + 1}`, group: g + 1, members, lead, code: null, label: named?.name ? `${named.name}${named.note ? "*" : ""}` : members.map(i => label(cs[i])).join(" + "), note: named?.note ?? null,
      // its own logo (the Senate Pact's), else its lists' logos side by side (lists.js unitPic);
      // real: an alliance that stood as one (no note that its votes are only added up)
      logo: named?.logo ?? null, real: !!named?.real,
      // shorter forms where a list column is narrow (fitNames): "15 October", "KO+TD+Left"
      // a name with a note gets an asterisk (the note under the legend, decided December 13, 2026)
      forms: named?.name ? [named.name, named.short ?? named.name].map(n => `${n}${named.note ? "*" : ""}`) : [members.map(i => label(cs[i])).join(" + "), members.map(i => label(cs[i])).join("+")],
      title: named ? `${named.title} (${members.map(i => label(cs[i])).join(" + ")})` : null, color: committeeColor(cs[lead]), ramp: committeeRamp(cs[lead]),
      // the name before a lead where a list does not name it otherwise (the Senate's Races card: "Pact+6.9")
      lean: named?.lean ?? members.map(i => label(cs[i])).join("+") });
  });
  for (const i of byVotes) {
    if (placeOf(cs[i], s) === "alone") out.push({ id: cs[i], group: null, members: [i], lead: i, code: cs[i], label: label(cs[i]), color: committeeColor(cs[i]), ramp: committeeRamp(cs[i]),
      lean: e.committees[cs[i]].lean ?? label(cs[i]) });
  }
  cache = { sig, e, colors, units: out };
  return out;
}
// which unit a list is in (its index in units()), or -1 when it is off
export const unitOfList = i => units().findIndex(u => u.members.includes(i));
// the units' votes in a row, or seats in a district's (or the country's) seat counts
export const unitSums = arr => units().map(u => u.members.reduce((a, i) => a + arr[i], 0));

// The link: groups=a+b,c&off=d (list codes); the first code of a coalition is its color. Left out
// when it is the race's opening setting; groups=none: every list alone where the race opens with a
// preset (the Senate's pact)
export function groupsParams() {
  const s = setting(), e = election(), votes = c => e.national[3 + codes().indexOf(c)];
  const strip = x => ({ off: x.off, sets: x.sets });
  if (same(strip(s), strip(initial()))) return "";
  if (!custom()) return "groups=none";
  const sets = s.sets.map((m, g) => {
    const by = [...m].sort((a, b) => votes(b) - votes(a)), c = s.color[g];
    return (c ? [c, ...by.filter(k => k !== c)] : by).join("+");
  });
  while (sets.length && !sets[sets.length - 1]) sets.pop();
  return [sets.length ? `groups=${sets.join(",")}` : "", s.off.length ? `off=${s.off.join(",")}` : ""].filter(Boolean).join("&");
}
export function readGroups(p) {
  if (!p.has("groups") && !p.has("off")) { byYear[yearKey()] = initial(); return; }
  const known = new Set(codes()), s = blank();
  (p.get("groups") ?? "").split(",").slice(0, GROUPS).forEach((g, i) => {
    const m = g.split(/[ +]/).filter(k => known.has(k));
    s.sets[i] = m;
    s.color[i] = m.length > 1 ? m[0] : null;
  });
  s.off = (p.get("off") ?? "").split(",").filter(k => known.has(k) && !s.sets.some(m => m.includes(k)));
  byYear[yearKey()] = s;
}

// The picker: the same panel over the map as the president's Combine (#pl-groups), one row per
// list (those with 2% of the national vote or a seat; the rest under "Smaller lists", the panel's rule,
// decided December 17, 2026): a
// checkbox and a coalition menu; then each coalition with its votes and seats, and its color.
// The line under the map tools says what is set while the panel is closed
let open = false, moreOpen = false;  // moreOpen: "Smaller lists" stays open while ticking them (the panel is drawn again on each change)
export const pickerOpen = () => open;
export function setPicker(v) { open = v; }
const nationWon = () => {
  const e = election(), won = codes().map(() => 0);
  for (const d of Object.values(e.districts)) d.won.forEach((n, i) => { won[i] += n; });
  return won;
};
export function drawPicker() {
  const box = document.getElementById("pl-groups"), line = document.getElementById("pl-groups-line"), btn = document.getElementById("pl-cands");
  btn.setAttribute("aria-expanded", String(open));
  btn.setAttribute("aria-pressed", String(custom()));
  box.hidden = !open;
  line.hidden = !custom();
  const e = election(), v = e.national, cs = codes(), s = setting(), us = units(), won = nationWon();
  const order = cs.map((_, i) => i).sort((a, b) => v[3 + b] - v[3 + a]);
  const dot = color => `<span class="pg-dot" style="background:${color}"></span>`;
  const shown = us.length <= 4 ? us : us.filter(u => u.group);
  const rest = us.length - shown.length;
  const parts = shown.map(u => `<span class="pg-unit">${dot(u.color)}${u.label}</span>`);
  const noun = race().noun ?? "lists";
  const alone = !rest ? "" : `<span class="pg-off">${shown.length ? `· ${rest} more alone` : `${rest} ${noun} alone`}</span>`;
  const off = s.off.length > 4 && us.length ? `<span class="pg-off">Everyone else off</span>` : s.off.length ? `<span class="pg-off">Off: ${order.filter(i => s.off.includes(cs[i])).map(i => label(cs[i])).join(", ")}</span>` : "";
  line.innerHTML = `<span class="pg-units">${parts.length ? parts.join(`<span class="pg-vs">vs</span>`) : rest ? "" : "Every list is off"}${alone}</span>${off}
    <span class="pg-line-btns"><button type="button" class="quiet" data-pg-open>Edit</button><button type="button" class="quiet" data-pg-clear>Show all</button></span>`;
  if (!open) return;
  const row = i => {
    const k = cs[i], at = placeOf(k, s), on = at !== "off", name = label(k), full = site.lang === "pl" ? e.committees[k].pl : e.committees[k].en;
    const group = `<select class="pg-group" data-pg-group="${k}" aria-label="${attr(`${name}'s coalition`)}"${on ? "" : " disabled"}>${[["alone", "Alone"], ...Array.from({ length: GROUPS }, (_, g) => [g + 1, `Coalition ${g + 1}`])].map(([to, l]) =>
      `<option value="${to}"${at === to ? " selected" : ""}>${l}</option>`).join("")}</select>`;
    return `<li class="${on ? "" : "is-off"}"><label class="pg-check" title="${attr(full)}"><input type="checkbox" data-pg-on="${k}"${on ? " checked" : ""}>${dot(committeeColor(k))}<span class="pg-name">${name}</span></label><span class="pg-pct">${pct(v[3 + i] / v[2])}${won[i] ? ` · ${won[i]}` : ""}</span>${group}</li>`;
  };
  const main = i => won[i] > 0 || v[3 + i] / v[2] >= 0.02;
  const big = order.filter(main), small = order.filter(i => !main(i));
  const groups = us.filter(u => u.group).map(u => {
    const votes = u.members.reduce((a, i) => a + v[3 + i], 0), seats = u.members.reduce((a, i) => a + won[i], 0);
    const swatches = u.members.length < 2 ? "" : `<span class="pg-colors" role="radiogroup" aria-label="Coalition ${u.group}'s color">${u.members.map(i =>
      `<button type="button" role="radio" aria-checked="${i === u.lead}" data-pg-color="${u.group}" data-key="${cs[i]}" title="${attr(label(cs[i]))}'s color">${dot(committeeColor(cs[i]))}</button>`).join("")}</span>`;
    return `<li><span class="pg-glabel">Coalition ${u.group}</span><span class="pg-name" title="${attr(u.title ?? u.label)}">${dot(u.color)}${u.forms[u.forms.length - 1]}</span><span class="pg-pct">${pct(votes / v[2])} · ${seats} seats</span>${swatches}</li>`;
  }).join("");
  const links = [["all", "All"], ["none", "None"], ...presetsHere().map(p => [p.id, p.label, p.title])].map(([k, l, t]) => `<button type="button" class="quiet" data-pg-preset="${k}"${t ? ` title="${attr(t)}"` : ""}>${l}</button>`).join(`<span aria-hidden="true">·</span>`);
  box.innerHTML = `<div class="pg-head"><strong>Coalitions</strong><button type="button" class="quiet pg-close" data-pg-close aria-label="Close">✕</button></div>
    <p class="pg-help">Tick the ${noun} the map shows, and put ${noun} in a coalition to add up their votes and seats. Whole country: share of the vote · seats.</p>
    <div class="pg-actions">${links}</div>
    <ul class="pg-list">${big.map(row).join("")}</ul>
    ${small.length ? `<details class="pg-more"${moreOpen ? " open" : ""}><summary title="Under 2% of the national vote, and no seats">Smaller ${noun}</summary><ul class="pg-list">${small.map(row).join("")}</ul></details>` : ""}
    ${groups ? `<ul class="pg-list pg-groups">${groups}</ul>` : ""}`;
  box.querySelector(".pg-more")?.addEventListener("toggle", e => { moreOpen = e.target.open; });
}
// a click in the picker or the line: true (draw again), false (the picker only), null (nothing)
export function pickerClick(ev) {
  const b = ev.target.closest("button");
  if (!b) return null;
  if (b.dataset.pgColor) { setting().color[+b.dataset.pgColor - 1] = b.dataset.key; return true; }
  if ("pgClear" in b.dataset || b.dataset.pgPreset === "all") { clear(); return true; }
  if (b.dataset.pgPreset === "none") { clear(); setting().off = [...codes()]; return true; }
  const preset = presetsHere().find(p => p.id === b.dataset.pgPreset);
  if (preset) { clear(); preset.sets.forEach((m, g) => m.forEach(c => codes().includes(c) && assign(c, g + 1))); return true; }
  if ("pgOpen" in b.dataset) { open = true; return false; }
  if ("pgClose" in b.dataset) { open = false; return false; }
  return null;
}
export function pickerChange(ev) {
  const el = ev.target;
  if (el.dataset.pgOn) {
    const menu = el.closest("li").querySelector("[data-pg-group]");
    assign(el.dataset.pgOn, !el.checked ? "off" : menu && menu.value !== "alone" ? +menu.value : "alone");
    return true;
  }
  if (el.dataset.pgGroup) { assign(el.dataset.pgGroup, el.value === "alone" ? "alone" : +el.value); return true; }
  return false;
}
