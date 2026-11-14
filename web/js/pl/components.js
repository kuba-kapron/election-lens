// Poland's panel pieces: the headline over a place, and candidate rows (initials in the
// candidate's color until photos are added).
import { WIN_MARK, fmtInt, pct } from "../format.js";
import { candRowHtml, circle, fitName, flagBox, shareBar } from "../components.js";
import { colorOf } from "./colors.js";
import { placeName } from "./names.js";

// "PRESIDENT" over the place's name, the flag in the corner, then the grey line
export function headline(sel, where) {
  return `<p class="kicker"><span>President</span><span class="kicker-flag" title="Poland">${flagBox()}</span></p><h2>${placeName(sel)}</h2><p class="where">${where}</p>`;
}
const initials = name => name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
// one candidate: portrait | name | share, the bar, then votes (and the lead on the leader's row)
export function personRow(c, votes, total, winner, ahead = 0, paint = colorOf(c)) {
  const share = total ? votes / total : 0;
  const pic = c.name === "Others" ? circle(paint, "") : circle(paint, initials(c.name));
  return candRowHtml({ pic, label: c.name, mark: winner ? ` ${WIN_MARK}` : "", big: pct(share), winner,
    bar: shareBar(share, paint), small: `${fmtInt(votes)} votes${ahead > 0 ? ` · <span class="lead" title="Margin over the runner-up">+${fmtInt(ahead)}</span>` : ""}` });
}
// a list row's name: the full name, shortening to fit
export const personCell = c => fitName(c);
