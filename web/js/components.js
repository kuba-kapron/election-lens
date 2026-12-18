// HTML pieces every country's page uses: candidate rows, bars, portraits, race-list rows, names
// that shorten to fit, the country's flag.
import { t } from "./texts.js";
import { ui } from "./state.js";
import { country } from "./country.js";
import { attr, fmtInt, pct } from "./format.js";

// the country in view: its flag in the panel's corner and at the start of the breadcrumb
export const flagBox = () => `<span class="flag-box"><span class="flag-frame"><img class="flag" src="${country.flag}" alt=""></span></span>`;
// the page cannot work without its data: say how to open it
export function failed(err) {
  console.error(err);
  document.getElementById("panel").innerHTML = `<p class="empty">${t("noData")}</p>`;
}

// One candidate row, the same layout everywhere (president, Senate, House, tonight):
// portrait | name, mark | big number, then the bar and the grey line under it
export function candRowHtml({ pic, label, mark = "", big, bar = "", small, winner = false }) {
  return `<div class="cand-row${winner ? " is-winner" : ""}">${pic}<div class="cand-main"><span class="name">${label}${mark}</span><span class="pct">${big}</span>
    ${bar ? `${bar}\n      ` : ""}<span class="votes">${small}</span></div></div>`;
}
// everyone not listed, as one row: no portrait (it is not a person), the space kept so the name
// and bar line up with the candidates above
export function othersRow(votes, total) {
  const share = total ? votes / total : 0;
  return candRowHtml({ pic: `<span class="avatar empty" aria-hidden="true"></span>`, label: t("others"), big: pct(share),
    bar: shareBar(share, "var(--muted)"), small: `${fmtInt(votes)} votes` });
}
export const shareBar = (share, fill, cls = "", extra = "") => `<div class="bar${cls}"><span style="width:${share * 100}%;background:${fill}"></span>${extra}</div>`;

// a round portrait: initials in the party color, with the photo over them when there is one
export const circle = (fill, ini, img = "", attrs = "") =>
  `<span class="avatar" style="background:${fill}" aria-hidden="true"${attrs}><span class="ini">${ini}</span>${img}</span>`;

// Names that switch to a shorter form when the full one does not fit (full form on hover).
// data-forms lists the forms, longest first, split by "|": party names in a totals bar
// ("Democrats|Dems", both sides take the same step) and people in race lists
// ("Shelley Moore Capito|Shelley M. Capito|S. Capito|Capito"); data-title is hover text kept at every step
export function fitNames() {
  const forms = n => n.dataset.forms.split("|");
  const show = (n, i) => {
    const f = forms(n);
    n.textContent = f[Math.min(i, f.length - 1)];
    n.title = [i ? f[0] : "", n.dataset.title || ""].filter(Boolean).join(" · ");
  };
  // content wider than its box, to the fraction of a pixel (the browser cuts it with "…" even
  // when it is only half a pixel over; scrollWidth rounds that away). Measures the row's own
  // pieces: an element's box leaves out hidden screen-reader text placed elsewhere on the page
  const over = el => {
    const box = el.getBoundingClientRect(), range = document.createRange();
    let right = box.left;
    for (const n of el.childNodes) {
      let r;
      if (n.nodeType === 3) { range.selectNodeContents(n); r = range.getBoundingClientRect(); }
      else if (n.nodeType === 1 && getComputedStyle(n).position !== "absolute") r = n.getBoundingClientRect();
      if (r && r.width) right = Math.max(right, r.right);
    }
    return right > box.left + el.clientWidth + 0.01;
  };
  // groups of names that take the same step (both party names in a bar; one person in a row).
  // Every group is set to a form, then all are measured: a long list costs a few layouts, not one per row
  let groups = [
    ...[...document.querySelectorAll(".tug-head")].map(h => ({ names: [...h.querySelectorAll(".pname")], box: n => n })),
    ...[...document.querySelectorAll(".who .fit")].map(n => ({ names: [n], box: m => m })),
  ].filter(g => g.names.length);
  groups.forEach(g => g.names.forEach(n => show(n, 0)));  // the columns are measured at the full names
  // each list's party column: as wide as its widest label on screen, the same in every row
  for (const ul of document.querySelectorAll(".race-list:has(.party-col)")) {
    ul.style.setProperty("--party-w", "auto");
    const w = Math.max(0, ...[...ul.querySelectorAll(".party-col")].map(c => c.getBoundingClientRect().width));
    ul.style.setProperty("--party-w", `${Math.ceil(w)}px`);
  }
  for (const ul of document.querySelectorAll(".race-list")) fitColumns(ul);
  // seat tiles (Poland's panels): three to a row, two where a name has a word wider than its tile
  for (const box of document.querySelectorAll(".seat-tiles:not(.units)")) {
    box.classList.remove("wide-names");
    if ([...box.querySelectorAll(".seat-tile b + span")].some(n => n.scrollWidth > n.clientWidth + 0.5)) box.classList.add("wide-names");
  }
  for (let i = 0; groups.length; i++) {
    groups.forEach(g => g.names.forEach(n => show(n, i)));
    groups = groups.filter(g => g.names.some(n => forms(n).length > i + 1) && g.names.some(n => over(g.box(n))));
  }
}
// A race list's columns (label | name | status | margin): the status and margin columns as wide as
// their widest cell on screen, and the place's label too where it comes first (grow-what), so everything lines up down the list whatever the cells hold (a ✓, a seat bar, a
// lead of "PiS+38.9" or "KO+0.6"). Each row is a grid of its own: measured once with every cell at
// its natural width (.measuring), then fixed for the whole list. Hidden rows measure as nothing
function fitColumns(ul) {
  const rows = [...ul.querySelectorAll(":scope > li > :is(button, .prev-row)")];
  const widest = () => {
    const w = [0, 0, 0, 0];
    for (const row of rows) [...row.children].forEach((c, i) => { if (i < 4) w[i] = Math.max(w[i], c.getBoundingClientRect().width); });
    return w;
  };
  const rowW = Math.max(0, ...rows.map(r => r.getBoundingClientRect().width));
  ul.classList.add("measuring");
  const w = widest();
  const growWhat = ul.classList.contains("grow-what");
  let whoMin = 0;
  if (growWhat) {  // the labels at their shortest forms: the room the place names leave them
    const fits = [...ul.querySelectorAll(".who .fit")];
    fits.forEach(n => { const f = n.dataset.forms.split("|"); n.textContent = f[f.length - 1]; });
    whoMin = widest()[1];
    fits.forEach(n => { n.textContent = n.dataset.forms.split("|")[0]; });
  }
  ul.classList.remove("measuring");
  const set = (name, px) => (px ? ul.style.setProperty(name, `${Math.ceil(px)}px`) : ul.style.removeProperty(name));
  const gaps = 8 * (w.filter(Boolean).length - 1);
  // the other columns are rounded up: the place names' room rounded down, so the labels still fit
  const room = Math.floor(rowW - Math.ceil(whoMin) - Math.ceil(w[2]) - Math.ceil(w[3]) - gaps - 1);
  set("--what-w", growWhat ? Math.max(0, Math.min(Math.ceil(w[0]), room)) : 0);
  set("--status-w", w[2]);
  set("--lean-w", w[3]);
}
// measure again whenever the cards change width (window, phone rotation, columns) and once the
// page font has loaded: measured with the narrower fallback font, everything seems to fit
{
  const widths = new WeakMap();
  const ro = new ResizeObserver(entries => {
    if (entries.some(e => widths.get(e.target) !== e.contentRect.width && (widths.set(e.target, e.contentRect.width), true))) fitNames();
  });
  [document.body, document.getElementById("races")].forEach(el => ro.observe(el));  // the panel has no box of its own on phones
  document.fonts?.ready.then(fitNames);
  document.fonts?.addEventListener("loadingdone", fitNames);  // "ready" can come before loading starts
}
// a person's name for a race list: full, middle names as initials, first initial, last name
export const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;
export const PARTICLE = /^(van|von|de|del|della|der|den|da|di|du|la|le|st\.?)$/i;
export function fitName(c) {
  const words = c.name.split(" ").filter(w => !SUFFIX.test(w));
  let last = c.last && c.name.includes(c.last) ? c.last : words[words.length - 1];
  // particles belong to the surname: "Van Epps", "De La Cruz"
  for (let i = words.indexOf(last.split(" ")[0]) - 1; i > 0 && PARTICLE.test(words[i]); i--) last = `${words[i]} ${last}`;
  const given = words.join(" ").slice(0, words.join(" ").lastIndexOf(last)).trim().split(" ").filter(Boolean);
  const mid = given.length > 1 ? [given[0], ...given.slice(1).map(w => (w.endsWith(".") ? w : w[0] + ".")), last].join(" ") : null;
  const initial = given.length ? `${given[0][0]}. ${last}` : null;  // "S. Capito"
  const list = [c.name, mid, initial, last].filter((f, i, a) => f && a.indexOf(f) === i);
  return `<span class="fit" data-forms="${attr(list.join("|"))}">${c.name}</span>`;
}

export const notesList = notes => (notes && notes.length ? `<ul class="notes">${notes.map(n => `<li>${n}</li>`).join("")}</ul>` : "");

// a person in a race list: the name, shortening to fit (fitName), then their party in a column
// of its own, the same width in every row (one winner per place; seats shared out need another list)
export const whoCell = (name, party = "", title = "") =>
  `<span class="who-cell">${name}<span class="party-col"${title ? ` title="${attr(title)}"` : ""}>${party}</span></span>`;
// One row of a race list, the same columns everywhere: label | name (shortens to fit) |
// status (✓ called, or the share counted while leading; empty for past years) | margin.
// attrs: the button's data attributes; null for a row that is not a link
export function raceRow(attrs, what, who, status, lean) {
  const inner = `<span class="what">${what}</span><span class="who">${who}</span><span class="status">${status}</span>${lean}`;
  return attrs == null ? `<li><div class="prev-row">${inner}</div></li>` : `<li><button type="button" ${attrs}>${inner}</button></li>`;
}
// Bar chart of a race over the years, one for every office and country: bars up or down from zero
// (US: up for Democrats, down for Republicans), colored by fill(m). bars: [{ label, m (signed, -1..1), text, cur, faded, attrs }], oldest first;
// attrs makes a bar a link (the same data-hist as the rows under it)
export function barChart(bars, aria, fill) {
  const w = 300, h = 184, top = 18, bottom = 22;
  const ms = bars.map(d => d.m ?? 0);
  let lo = Math.min(0, ...ms), hi = Math.max(0, ...ms);
  if (hi - lo < 0.1) { hi = Math.max(hi, 0.05); lo = Math.min(lo, -0.05); }
  // leave 16px above and below the bars for the value labels
  const sy = d3.scaleLinear().domain([lo, hi]).range([h - bottom - 16, top]);
  const mid = sy(0);
  const x = d3.scaleBand().domain(bars.map((d, i) => i)).range([0, w]).padding(0.28);
  const out = bars.map((d, i) => {
    const cx = x(i), bw = x.bandwidth(), cur = d.cur ? " cur" : "";
    const lab = `<text class="${cur}" x="${cx + bw / 2}" y="${h - 6}" text-anchor="middle">${d.label}</text>`;
    const link = d.attrs ? ` ${d.attrs} style="cursor:pointer"` : "";
    if (d.m == null) return `<g${link}>${lab}<text x="${cx + bw / 2}" y="${mid - 4}" text-anchor="middle">n/a</text></g>`;
    const y0 = sy(0), y1 = sy(d.m);
    const vy = d.m >= 0 ? y1 - 5 : y1 + 13;
    return `<g${link}><title>${d.label}: ${d.text}${d.faded ? " (old map)" : ""}${d.live ? " so far (won or leading)" : ""}</title>
      <rect x="${cx}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y1 - y0))}" fill="${fill(d.m)}" opacity="${d.cur ? 1 : d.faded ? 0.3 : 0.55}" rx="2"/>
      <text class="${cur}" x="${cx + bw / 2}" y="${vy}" text-anchor="middle">${d.text}</text>${lab}</g>`;
  }).join("");
  return `<svg class="history" viewBox="0 0 ${w} ${h}" role="img" aria-label="${attr(aria)}">
    <line class="zero" x1="0" x2="${w}" y1="${mid}" y2="${mid}"/>${out}</svg>`;
}

// A color scale for a map legend (decided November 14, 2026), with the steps' numbers under the
// colors. Two sides make one diverging scale, the first side's widest lead on the left, 0 in the
// middle ("50 30 15 5 0 5 15 30 50"); one side makes a short scale from 0 (a third candidate).
// sides: [{ label, ramp: [5 colors, closest first] }], bins: the step edges as shares (0.05, ...)
export function scaleLegend(sides, bins) {
  const pts = bins.map(b => +(b * 100).toFixed(1));  // 5, or 2.5 for a fitted step
  const [a, b] = sides, two = !!b;
  const colors = two ? [...a.ramp].reverse().concat(b.ramp) : a.ramp;
  const ticks = two ? [...pts].reverse().concat([0], pts) : pts;
  // a tick on each edge between two colors: edge i is i swatches from the left
  const at = i => `<span class="tick" style="left:${(i / colors.length) * 100}%">${ticks[i - 1]}</span>`;
  const scale = `<span class="scale"><span class="ramp">${colors.map(c => `<span style="background:${c}"></span>`).join("")}</span>`
    + `<span class="ticks">${ticks.map((_, i) => at(i + 1)).join("")}</span></span>`;
  return `<span class="scale-key">${two ? `<span>${a.label}</span>${scale}<span>${b.label}</span>` : `${scale}<span>${a.label}</span>`}</span>`;
}

// The same scale for three or more sides (a multi-party election, decided November 14, 2026): one
// row per side, its name and its shades from 0, in aligned columns, the steps' numbers once under
// the last row. A country picks it where no two sides dominate (scaleLegend otherwise).
export function scaleRows(sides, bins) {
  const pts = bins.map(b => +(b * 100).toFixed(1)), n = sides[0].ramp.length;
  const ticks = `<span class="ticks">${pts.map((p, i) => `<span class="tick" style="left:${((i + 1) / n) * 100}%">${p}</span>`).join("")}</span>`;
  const row = (s, last) => `<span class="name">${s.label}</span><span class="scale"><span class="ramp">${s.ramp.map(c => `<span style="background:${c}"></span>`).join("")}</span>${last ? ticks : ""}</span>`;
  return `<span class="scale-rows">${sides.map((s, i) => row(s, i === sides.length - 1)).join("")}</span>`;
}

// The panel's candidates (decided November 14, 2026): everyone with at least 2% (always the top
// two), the rest as "Others"; every candidate when the viewer asked for all. order: the
// candidates' indices, most votes first. Returns the indices to show and the button under the
// list ("" when nobody is folded into Others). Candidates with no votes in this round (out
// before a runoff or a ranked-choice round) are not counted.
// The rule is the race's (December 13, 2026): keep(i, rank) says who shows before "All" (default:
// 2% or more, or the top two); noun names them on the button ("candidates"; Poland's Sejm: "lists",
// keeping the national lists and any with seats); count, the number on it (default: everyone listed)
export function panelCands(order, votes, total, { keep, noun = "cands", count } = {}) {
  keep ??= (i, k) => k < 2 || (total && votes[i] / total >= 0.02);
  const short = order.filter((i, k) => keep(i, k));
  order = order.filter((i, k) => short.includes(i) || votes[i] > 0);
  // one left over: shown, not folded behind a button that would only swap "Others" for its name
  // (decided December 13, 2026)
  if (order.length - short.length <= 1) return { shown: order, more: "" };
  const all = ui.allCands, words = { cands: ["allCands", "fewerCands"], lists: ["allLists", "fewerLists"], committees: ["allCommittees", "fewerCommittees"] }[noun];
  const more = `<button type="button" class="quiet list-more cand-more" data-all-cands aria-expanded="${all}">${all ? t(words[1]) : t(words[0], count ?? order.length)}</button>`;
  return { shown: all ? order : short, more };
}

// Commons photo credits (every country): the license deed linked (Creative Commons asks for it,
// "CC BY-SA 3.0 pl" to its Polish version); shown in the footer only for the photos on screen,
// and as hover text on each portrait. A European Parliament photo links to its page on the EP's
// site (its terms ask for the complete item's URL) and keeps its credit as written
export function licenseLink(lic) {
  const m = lic.match(/^CC (BY(?:-SA)?) ([\d.]+)(?: ([a-z]{2}))?$/i);
  return /^public domain$/i.test(lic) ? "public domain"
    : m ? `<a href="https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/${m[3] ? `${m[3].toLowerCase()}/` : ""}">${lic}</a>`
    : /^CC0/i.test(lic) ? `<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>` : lic;
}
const creditHtml = c => (c.source ? `<a href="${c.source}">${c.name}</a>, ${c.author}`
  : `<a href="${c.page}">${c.name}</a> by ${c.author} (${licenseLink(c.license)})`);
// photos: { key: credit } from the country's people.json; portraits carry data-photo="key"
export function drawPhotoCredits(photos) {
  const el = document.getElementById("photo-credits");
  const keys = [...new Set([...document.querySelectorAll("[data-photo]")].map(n => n.dataset.photo))].filter(k => photos[k]);
  el.hidden = !keys.length;
  el.innerHTML = keys.length ? t("photoCredits") + keys.map(k => creditHtml(photos[k])).join("; ") + "." : "";
}
// a portrait's hover text and footer key
export const photoAttrs = (key, c) => ` data-photo="${key}" title="${attr(`Photo: ${c.author}${c.source ? "" : `, ${/^public domain$/i.test(c.license) ? "public domain" : c.license}`}`)}"`;

// Seats in two camps (decided December 11, 2026; Poland's Senate: the Senate Pact against PiS),
// laid out like the US totals bar: each camp's logo (or initials), big count and name at the top,
// its parties' seats inside the bar (left camp from the left, right camp from the right), a mark at
// the majority, then each camp's parties under it, one per line: its bar color, its logo in a
// square tile (where it has one), its name and its seats. Seats
// in neither camp sit in the middle.
// side: { label, title, logo, initials, color, parts: [{ label, title, seats, color, logo,
// logoFull (a logo that is a colored square itself: no white tile around it) }] }
export function sidesBar(left, right, middle, total, need, needText) {
  const sum = side => side.parts.reduce((a, p) => a + p.seats, 0);
  const seg = p => (p.seats ? `<span style="width:${(p.seats / total) * 100}%;background:${p.color}" title="${attr(`${p.title || p.label}: ${p.seats}`)}"></span>` : "");
  // a camp's picture: its own (avatarHtml: Poland's coalitions, their parties' logos), a logo, or initials
  const avatar = side => (side.avatarHtml ?? (side.logo ? `<span class="sides-avatar logo"><img src="${side.logo}" alt=""></span>`
    : `<span class="sides-avatar" style="background:${side.color}" aria-hidden="true">${side.initials}</span>`));
  // the camp with the majority has its name in bold, as the US totals bar
  const who = (side, cls) => `<span class="sides-who ${cls}"${side.title ? ` title="${attr(side.title)}"` : ""}>${cls === "l" ? avatar(side) : ""}<span class="sides-text"><span class="sides-num"${side.numColor ? ` style="color:${side.numColor}"` : ""}>${sum(side)}</span><span class="sides-name${sum(side) >= need ? " has-control" : ""}"${sum(side) >= need ? ' title="Majority"' : ""}>${side.label}</span></span>${cls === "r" ? avatar(side) : ""}</span>`;
  // a camp's parties: color, logo (or the country's tile with its abbreviation: tile), name, seats
  // listParts: the list's own order where it differs from the bar's (Poland: the bar by the spectrum,
  // the list by votes)
  const list = side => (side.listParts ?? side.parts).filter(p => p.seats).map(p =>
    `<li title="${attr(`${p.title || p.label}: ${p.seats}`)}"><i class="sw" style="background:${p.color}"></i>${!p.logo && p.tile ? p.tile : `<span class="sides-logo${p.logo ? "" : " none"}${p.logoFull ? " full" : ""}">${p.logo ? `<img src="${p.logo}" alt="">` : ""}</span>`}<span class="sides-label">${p.label}</span><b>${p.seats}</b></li>`).join("");
  const mid = middle.filter(p => p.seats);
  return `<div class="sides">
    <div class="sides-head">${who(left, "l")}${who(right, "r")}</div>
    <div class="bar ev-bar stacked sides-bar" style="--need:0.5">${left.parts.map(seg).join("")}<i class="gap"></i>${mid.map(seg).join("")}${[...right.parts].reverse().map(seg).join("")}<i class="need" title="${attr(needText)}"></i></div>
    <p class="tug-need">${needText}</p>
    ${left.noList && right.noList ? "" : `<div class="sides-foot">${left.noList ? "" : `<ul class="l">${list(left)}</ul>`}${right.noList ? "" : `<ul class="r">${list(right)}</ul>`}</div>`}
    ${mid.length ? `<div class="sides-foot sides-mid"><ul>${list({ parts: mid })}</ul></div>` : ""}</div>`;  // the middle: under the bar's middle, as the camps' lists
}
