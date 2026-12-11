// Combine (decided December 2, 2026; both rounds since December 3): which candidates the map
// shows, and which add up. Each candidate is off (left out of the map), alone, or (round 1) in
// group 1, 2 or 3, whose members' votes are added up. For the Sejm the same tool is to become the
// coalition builder ("Coalitions": parties, a group's seats against the majority). The map's colors
// (Winner, Share or Margin) then go by these groups and single candidates ("units") instead of the
// candidates; shares stay out of every valid vote, the candidates switched off included. One unit
// left: the map shows its share. Everyone alone (the default): the map as it always was. The
// panel and the History card keep every candidate. Settings are kept per election and round, in the link as
// groups=biejat+zandberg+senyszyn,mentzen+braun&off=trzaskowski,nawrocki (a group's color comes
// from its first member there).
import { attr, fold, pct, points, possessive, stepOf } from "../format.js";
import { fitName } from "../components.js";
import { colorOf, colors, hasColor, rampFrom, rampOf } from "./colors.js";
import { partyTag, personCell } from "./components.js";
import { surname } from "./names.js";
import { TWO_SIDES, cand, cmap, election, round, roundIndex, row, year } from "./president.js";

export const GROUPS = 3;
// a candidate's key in links: the surname in plain lowercase letters ("kosiniak-kamysz")
export const candKey = c => fold(surname(c)).replace(/ł/g, "l");

// the settings, per election and round: off (keys), sets (each group's keys), color (each group's color
// member, null: its member with the most votes)
const byYear = {};
const slot = () => `${year()}|${roundIndex()}`;
// groups only where there are more than two candidates (round 1)
export const canGroup = () => round().cands.length > 2;
const blank = () => ({ off: [], sets: Array.from({ length: GROUPS }, () => []), color: Array(GROUPS).fill(null) });
const setting = () => (byYear[slot()] ??= blank());
// where a candidate is: "off", "alone" or a group's number
export function placeOf(key, s = setting()) {
  if (s.off.includes(key)) return "off";
  const g = s.sets.findIndex(m => m.includes(key));
  return g < 0 ? "alone" : g + 1;
}
export function assign(key, to) {
  const s = setting();
  s.off = s.off.filter(k => k !== key);
  s.sets.forEach((m, g) => { s.sets[g] = m.filter(k => k !== key); if (s.color[g] === key) s.color[g] = null; });
  if (to === "off") s.off.push(key);
  else if (to !== "alone") s.sets[to - 1].push(key);
}
export const clearGroups = () => { byYear[slot()] = blank(); };
const keysOf = (rd = round()) => rd.cands.map((_, i) => candKey(cand(i, rd)));
// anything other than everyone alone
export const custom = () => keysOf().some(k => placeOf(k) !== "alone");

// The units, groups first (by number), then the single candidates by votes: { id, group (number
// or null), members (indices in the round's rows), c (the candidate whose color it takes),
// label, color, ramp }. Candidates without a color of their own (Others on the other maps) get
// one of the extra colors here, in order of votes, so two of them can be told apart
let cache = {};
export function units() {
  const rd = round(), s = setting(), sig = `${slot()}|${JSON.stringify(s)}`;
  if (cache.sig === sig && cache.rd === rd && cache.colors === colors) return cache.units;
  const keys = keysOf(rd), votes = i => rd.national[3 + i];
  const byVotes = keys.map((_, i) => i).sort((a, b) => votes(b) - votes(a));
  const plain = byVotes.filter(i => !hasColor(cand(i, rd)));
  const paint = i => {
    const c = cand(i, rd), x = plain.indexOf(i);
    if (x < 0) return { color: colorOf(c), ramp: rampOf(c) };
    const color = colors.extra[x % colors.extra.length];
    return { color, ramp: rampFrom(color) };
  };
  const out = [];
  s.sets.forEach((m, g) => {
    const members = byVotes.filter(i => m.includes(keys[i]));
    if (!members.length) return;
    const pick = members.find(i => keys[i] === s.color[g]) ?? members[0];
    out.push({ id: `g${g + 1}`, group: g + 1, members, pick, c: cand(pick, rd), label: members.map(i => surname(cand(i, rd))).join(" + "), ...paint(pick) });
  });
  for (const i of byVotes) {
    if (placeOf(keys[i], s) === "alone") out.push({ id: keys[i], group: null, members: [i], pick: i, c: cand(i, rd), label: surname(cand(i, rd)), ...paint(i) });
  }
  cache = { sig, rd, colors, units: out };
  return out;
}
// a candidate's color in the picker (the same as their unit would take alone)
function candPaint(i) {
  const rd = round(), c = cand(i, rd);
  if (hasColor(c)) return colorOf(c);
  const plain = rd.cands.map((_, j) => j).sort((a, b) => rd.national[3 + b] - rd.national[3 + a]).filter(j => !hasColor(cand(j, rd)));
  return colors.extra[plain.indexOf(i) % colors.extra.length];
}

// a place's units: their votes, order (most first), the leader, its share of every valid vote,
// its lead over the next (null with one unit), a tie for first, or no votes for any of them
export function uLead(v) {
  const us = units();
  if (!v || !v[2] || !us.length) return null;
  const u = us.map(x => x.members.reduce((a, i) => a + v[3 + i], 0));
  const order = u.map((_, i) => i).sort((a, b) => u[b] - u[a]);
  const [a, b] = order;
  return { u, order, lead: a, share: u[a] / v[2], m: b == null ? null : (u[a] - u[b]) / v[2], tie: b != null && u[a] === u[b], none: u[a] === 0 };
}
// how the second coloring shades: one unit, its share ("single"); else as shading() in
// president.js, by the units: Margin where the top two have 90% of the units' votes, else Share
export function gShading() {
  const us = units();
  if (us.length < 2) return "single";
  const l = uLead(round().national), tot = l.u.reduce((a, b) => a + b, 0);
  return tot && (l.u[l.order[0]] + l.u[l.order[1]]) / tot >= TWO_SIDES ? "margin" : "share";
}
// The color steps, fitted to what the units got (fixed steps would leave a 5% candidate's map in
// one shade): the gminas' values cut in five equal parts, each edge rounded (0.1 point under 1%,
// 0.5 under 5%, 1 under 20%, else 5); the same steps for the whole map at every level
const binCache = new Map();
export function fitBins(values) {
  const s = values.filter(x => x != null && Number.isFinite(x)).sort(d3.ascending), out = [];
  if (!s.length) return [0.05, 0.15, 0.3, 0.5];
  for (const q of [0.2, 0.4, 0.6, 0.8]) {
    const p = d3.quantileSorted(s, q) * 100, step = p < 1 ? 0.1 : p < 5 ? 0.5 : p < 20 ? 1 : 5;
    let b = Math.max(step, Math.round(p / step) * step);
    const last = out.length ? out[out.length - 1] * 100 : 0;
    if (b <= last + 1e-9) b = last + step;
    out.push(+b.toFixed(1) / 100);
  }
  return out;
}
export function gBins(kind) {
  const sig = `${slot()}|${JSON.stringify(setting())}|${kind}`;
  if (!binCache.has(sig)) {
    binCache.set(sig, fitBins(Object.values(round().gminas).map(v => {
      const l = uLead(v);
      return !l ? null : kind === "margin" ? l.m : l.share;
    })));
  }
  return binCache.get(sig);
}

// the map's color for a place: winner (Winner map) or shaded; ties and places where none of the
// units got a vote are grey
export function groupFill(sel, winnerMap) {
  const l = uLead(row(sel));
  if (!l) return colors.nodata;
  if (l.tie || l.none) return colors.other;
  const u = units()[l.lead], kind = gShading();
  if (kind === "single") return u.ramp[stepOf(l.share, gBins("share"))];
  if (winnerMap) return u.color;
  return kind === "share" ? u.ramp[stepOf(l.share, gBins("share"))] : u.ramp[stepOf(l.m, gBins("margin"))];
}
// a unit's name in short ("M" alone, "BZS" for Biejat + Zandberg + Senyszyn), as the US "D+3"
const initials = u => u.members.map(i => surname(cand(i))[0]).join("");
// "M+12.3" in the leader's color; "Tied"
export function gLean(v) {
  const l = uLead(v);
  if (!l || l.none) return "";
  if (l.tie) return `<span class="mg">Tied</span>`;
  const u = units()[l.lead];
  return `<span class="mg" style="color:${u.color}">${initials(u)}${l.m == null ? ` ${pct(l.share)}` : `+${points(l.m * 100)}`}</span>`;
}
// a unit in a list's name column: a candidate with their party; a group by its members, shortening
// to the initials
export const unitCell = u => (u.group ? `<span class="who-cell"><span class="fit" data-forms="${attr(`${u.label}|${initials(u)}`)}">${u.label}</span><span class="party-col"></span></span>` : personCell(u.c));
const unitName = u => (u.group ? u.label : `${surname(u.c)}${partyTag(u.c)}`);
// the hover box's rows: the top three units, their shares and bars
export function gTipRows(v) {
  const l = uLead(v), us = units();
  return l.order.slice(0, 3).map(i => {
    const u = us[i], share = l.u[i] / v[2], w = i === l.lead && !l.tie && !l.none ? " is-winner" : "";
    return `<span class="tip-name${w}">${unitName(u)}</span><span class="tip-pct${w}">${pct(share)}</span>
      <span class="tip-bar"><span style="width:${share * 100}%;background:${u.color}"></span></span>`;
  }).join("");
}
// the Races card: the signed lead of the first unit over the second (its sorting), or one unit's share
export function gListM(v) {
  const l = uLead(v);
  if (!l) return null;
  return l.u.length < 2 ? l.share : (l.u[0] - l.u[1]) / v[2];
}
export const gSpectrum = () => {
  const us = units();
  return us.length < 2 ? ["Highest share first", "Lowest share first"] : us.slice(0, 2).map(u => `${possessive(u.label)} best first`);
};
// the legend's notes: groups add votes; shares count the candidates switched off
export function gNotes() {
  const us = units(), notes = [];
  if (us.some(u => u.members.length > 1)) notes.push("A group's votes are its candidates' votes added up, not how their voters would choose between the groups.");
  if (setting().off.length) notes.push("Shares are of all valid votes, the candidates switched off included.");
  if (us.length) notes.push("The color steps are fitted to these candidates' results.");
  return notes;
}

// The link: groups=a+b,c&off=d,e (keys); the first key of a group is its color
export function groupsParams() {
  if (!custom()) return "";
  const s = setting(), rd = round(), keys = keysOf(rd), votes = k => rd.national[3 + keys.indexOf(k)];
  const sets = s.sets.map((m, g) => {
    const by = [...m].sort((a, b) => votes(b) - votes(a)), c = s.color[g];
    return (c ? [c, ...by.filter(k => k !== c)] : by).join("+");
  });
  while (sets.length && !sets[sets.length - 1]) sets.pop();
  return [sets.length ? `groups=${sets.join(",")}` : "", s.off.length ? `off=${s.off.join(",")}` : ""].filter(Boolean).join("&");
}
// read from the link (URLSearchParams turns "+" into a space); keys this election does not have are dropped
export function readGroups(p) {
  const known = new Set(keysOf()), s = blank();
  (canGroup() ? p.get("groups") ?? "" : "").split(",").slice(0, GROUPS).forEach((g, i) => {
    const m = g.split(/[ +]/).filter(k => known.has(k));
    s.sets[i] = m;
    s.color[i] = m.length > 1 ? m[0] : null;
  });
  s.off = (p.get("off") ?? "").split(",").filter(k => known.has(k) && !s.sets.some(m => m.includes(k)));
  byYear[slot()] = s;
}

// The picker (Combine): a panel over the map (a sheet from the bottom on phones), one row per
// candidate: a checkbox (on the map or not) and, in round 1, a group (none, 1, 2, 3); then each
// group with its total and its color (a member's), and three shortcuts. The line under the map
// tools says what is set while the panel is closed
let open = false;
export const pickerOpen = () => open;
export function setPicker(v) { open = v; }
export function drawPicker() {
  const box = document.getElementById("pl-groups"), line = document.getElementById("pl-groups-line"), btn = document.getElementById("pl-cands");
  btn.setAttribute("aria-expanded", String(open));
  btn.setAttribute("aria-pressed", String(custom()));
  box.hidden = !open;
  line.hidden = !custom() || cmap() === "shift";  // Shift always compares the two finalists
  const rd = round(), v = rd.national, keys = keysOf(rd), s = setting(), us = units(), grouping = canGroup();
  const order = keys.map((_, i) => i).sort((a, b) => v[3 + b] - v[3 + a]);
  const dot = color => `<span class="pg-dot" style="background:${color}"></span>`;
  // the line: each unit (all of them when few, else the groups and a count), then who is off
  const shown = us.length <= 4 ? us : us.filter(u => u.group);
  const rest = us.length - shown.length;
  const parts = shown.map(u => `<span class="pg-unit">${dot(u.color)}${u.label}</span>`);
  const alone = !rest ? "" : `<span class="pg-off">${shown.length ? `· ${rest} more alone` : `${rest} candidates alone`}</span>`;
  // a long list of who is off: "everyone else off"
  const off = s.off.length > 4 && us.length ? `<span class="pg-off">Everyone else off</span>` : s.off.length ? `<span class="pg-off">Off: ${order.filter(i => s.off.includes(keys[i])).map(i => surname(cand(i))).join(", ")}</span>` : "";
  line.innerHTML = `<span class="pg-units">${parts.length ? parts.join(`<span class="pg-vs">vs</span>`) : rest ? "" : "Every candidate is off"}${alone}</span>${off}
    <span class="pg-line-btns"><button type="button" class="quiet" data-pg-open>Edit</button><button type="button" class="quiet" data-pg-clear>Show all</button></span>`;
  if (!open) return;
  const rows = order.map(i => {
    const k = keys[i], c = cand(i), at = placeOf(k, s), on = at !== "off", name = surname(c);
    const group = !grouping ? "" : `<select class="pg-group" data-pg-group="${k}" aria-label="${attr(`${name}'s group`)}"${on ? "" : " disabled"}>${[["alone", "No group"], ...Array.from({ length: GROUPS }, (_, g) => [g + 1, `Group ${g + 1}`])].map(([to, label]) =>
      `<option value="${to}"${at === to ? " selected" : ""}>${label}</option>`).join("")}</select>`;
    return `<li class="${on ? "" : "is-off"}"><label class="pg-check"><input type="checkbox" data-pg-on="${k}"${on ? " checked" : ""}>${dot(candPaint(i))}<span class="pg-name">${name}${partyTag(c)}</span></label><span class="pg-pct">${pct(v[3 + i] / v[2])}</span>${group}</li>`;
  }).join("");
  const groups = us.filter(u => u.group).map(u => {
    const total = u.members.reduce((a, i) => a + v[3 + i], 0);
    const swatches = u.members.length < 2 ? "" : `<span class="pg-colors" role="radiogroup" aria-label="Group ${u.group}'s color">${u.members.map(i =>
      `<button type="button" role="radio" aria-checked="${i === u.pick}" data-pg-color="${u.group}" data-key="${keys[i]}" title="${attr(surname(cand(i)))}'s color">${dot(candPaint(i))}</button>`).join("")}</span>`;
    return `<li><span class="pg-glabel">Group ${u.group}</span><span class="pg-name">${dot(u.color)}${u.label}</span><span class="pg-pct">${pct(total / v[2])}</span>${swatches}</li>`;
  }).join("");
  const help = grouping ? "Tick the candidates the map shows. Candidates in one group count as one: their votes added up." : "Tick the candidates the map shows.";
  const links = [["all", "All"], ["none", "None"], ...(grouping ? [["top2", "Without the top two"]] : [])]
    .map(([k, label]) => `<button type="button" class="quiet" data-pg-preset="${k}">${label}</button>`).join(`<span aria-hidden="true">·</span>`);
  box.innerHTML = `<div class="pg-head"><strong>Candidates</strong><button type="button" class="quiet pg-close" data-pg-close aria-label="Close">✕</button></div>
    <p class="pg-help">${help} Shares: round ${roundIndex() + 1}, whole country.</p>
    <div class="pg-actions">${links}</div>
    <ul class="pg-list${grouping ? "" : " no-groups"}">${rows}</ul>${groups ? `<ul class="pg-list pg-groups">${groups}</ul>` : ""}`;
}
// what a click in the picker or the line changes: true (draw the map again), false (the picker
// only), null (nothing)
export function pickerClick(e) {
  const b = e.target.closest("button");
  if (!b) return null;
  if (b.dataset.pgColor) { setting().color[+b.dataset.pgColor - 1] = b.dataset.key; return true; }
  if ("pgClear" in b.dataset || b.dataset.pgPreset === "all") { clearGroups(); return true; }
  if (b.dataset.pgPreset === "none") { clearGroups(); setting().off = keysOf(); return true; }
  if (b.dataset.pgPreset === "top2") {
    const e2 = election();
    clearGroups();
    for (const c of e2.rounds[1].cands) assign(candKey(e2.candidates[c]), "off");
    return true;
  }
  if ("pgOpen" in b.dataset) { open = true; return false; }
  if ("pgClose" in b.dataset) { open = false; return false; }
  return null;
}
// a checkbox or a group menu
export function pickerChange(e) {
  const el = e.target;
  if (el.dataset.pgOn) {
    const menu = el.closest("li").querySelector("[data-pg-group]");
    assign(el.dataset.pgOn, !el.checked ? "off" : menu && menu.value !== "alone" ? +menu.value : "alone");
    return true;
  }
  if (el.dataset.pgGroup) { assign(el.dataset.pgGroup, el.value === "alone" ? "alone" : +el.value); return true; }
  return false;
}
