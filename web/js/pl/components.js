// Poland's panel pieces: the headline over a place, and candidate rows (the candidate's photo,
// else initials in their color).
import { WIN_MARK, advancedMark, fmtInt, pct, keepTogether } from "../format.js";
import { candRowHtml, circle, fitName, flagBox, photoAttrs, shareBar, whoCell } from "../components.js";
import { site } from "../site.js";
import { t } from "../texts.js";
import { colorOf } from "./colors.js";
import { photos } from "./data.js";
import { placeName } from "./names.js";

// "PRESIDENT" over the place's name, the flag in the corner, then the grey line
export function headline(sel, where) {
  return `<p class="kicker"><span>President</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${placeName(sel)}</h2><p class="where">${keepTogether(where)}</p>`;
}
const initials = name => name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
// a photo's key: the last name in plain lowercase letters ("Hołownia" -> "holownia"), as
// pipeline/pl/photos/find_commons_photos.py names them
export const photoKey = name => name.split(" ").pop().replace(/ł/g, "l").replace(/Ł/g, "L").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// the portrait: the approved photo over the initials, or the initials alone
function portrait(c, paint) {
  const key = photoKey(c.name), p = c.noPhoto ? null : photos[key];  // Senate candidates: no photos yet (a surname can match a president's)
  return circle(paint, initials(c.name), p ? `<img src="/img/people/pl/${key}.jpg" alt="" loading="lazy">` : "", p ? photoAttrs(key, p) : "");
}
// the party after a candidate's name, "(PO)", its full name on hover in the page's language: a
// member's party, or the party that backed an independent (web/data/pl/president.json)
const partyTitle = p => {
  const name = site.lang === "pl" ? p.pl : p.en;
  return p.backed ? t("backedBy", name) : name;
};
export const partyTag = c => (c.party ? ` <span class="party-tag" title="${partyTitle(c.party)}">(${c.party.abbr})</span>` : "");
// one candidate: portrait | name | share, the bar, then votes (and the lead on the leader's row);
// winner: true (✓, bold), or the round they advanced to ("second round": →, bold, as in the US)
// extra: more of the grey line ("Senate Pact": the coalition the candidate is in)
export function personRow(c, votes, total, winner, ahead = 0, paint = colorOf(c), extra = "") {
  const share = total ? votes / total : 0;
  const pic = portrait(c, paint);
  const mark = typeof winner === "string" ? ` ${advancedMark(winner)}` : winner ? ` ${WIN_MARK}` : "";
  return candRowHtml({ pic, label: `${c.name}${c.tagHtml ?? partyTag(c)}`, mark, big: pct(share), winner: !!winner,
    bar: shareBar(share, paint), small: `${fmtInt(votes)} votes${ahead > 0 ? ` · <span class="lead" title="Margin over the runner-up">+${fmtInt(ahead)}</span>` : ""}${extra}` });
}
// a group of candidates (Combine) as one row (December 19, 2026, as the Sejm's coalitions): two of
// their portraits overlapping, their surnames, their votes added up, each one's share under it
export function groupRow(cs, shares, label, votes, total, paint, mark = false) {
  const share = total ? votes / total : 0;
  const pic = `<span class="avatar-pair" aria-hidden="true">${cs.slice(0, 2).map(c => portrait(c, colorOf(c))).join("")}</span>`;
  const sign = typeof mark === "string" ? ` ${advancedMark(mark)}` : mark ? ` ${WIN_MARK}` : "";
  return candRowHtml({ pic, label, mark: sign, big: pct(share), winner: !!mark, bar: shareBar(share, paint),
    small: `${fmtInt(votes)} votes · ${cs.map((c, k) => `${c.name.split(" ").pop()} ${pct(shares[k])}`).join(" · ")}` });
}
// a list row's name: the full name, shortening to fit, and the party in its own column
export const personCell = c => whoCell(fitName(c), c.party?.abbr, c.party && partyTitle(c.party));
