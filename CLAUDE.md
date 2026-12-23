# Election Lens: notes for Claude Code

Open-source (AGPL-3.0) website for exploring election results at every level, from the whole
country down to counties, and for following elections live. A hobby and portfolio project by
the repository owner. Started in a claude.ai conversation on October 29–31, 2026; this file
carries over what was decided there.

## What exists now

US presidential results 2000–2024 on one static page (`web/`):

- Map colored by state (default) or county; click a state to zoom in and see its counties (on the
  county map a county big enough on screen opens directly: Clicks on the map), click a county to
  zoom to it. Typeahead state finder (combobox).
- Map control **Winner | Margin | Shift** (president; Senate, House and governors have
  Winner | Margin): Winner = states (or seats) solid for a hold, striped for a flip, and
  tonight called races solid, leads in one light shade; Margin = shaded by margin; Shift =
  change in margin since the previous election, with optional **Arrows** (left = toward
  Democrats, right = toward Republicans, length = size of shift; when zooming they grow with the
  square root of the zoom, up to 3x, arrowScale in web/js/map.js, decided December 1, 2026). Winner colors every level (decided November 14, 2026, as on Poland's map): counties
  solid by their winner too, presidential counties striped when they flipped since the previous
  election (Senate and governor counties solid only: their races are years apart), tonight's
  counties in the light "leading" shade (counties are never called). In States view a selected
  state opens into its counties in the same colors while the other states stay one solid shape.
  Maine and Nebraska show a badge with the second candidate's district electoral votes in split
  years. Margin and Shift legends (decided November 14, 2026, every country): one diverging color
  scale with the steps' numbers under the colors (50 30 15 5 0 5 15 30 50; Shift 20 10 5 2 0 ...),
  a name at each end, left to right as on the political spectrum (Democrats left; Poland:
  Trzaskowski left, Nawrocki right, also in the Races card's sorting); a third side (independents, Poland's Mentzen) gets a short scale of its own
  (scaleLegend in web/js/components.js). Where no two sides dominate, the map shows Share instead
  of Margin (decided November 30, 2026): each place in its winner's color, shaded by the winner's
  share (30 40 50 60%), the same for the whole map; Margin when the top two have 90% or more of
  the national vote, else Share, with a per-election override (Poland: shading() in
  web/js/pl/president.js; round 1 is Share, round 2 Margin). Its legend is scaleRows: one row per
  candidate or party who won somewhere, the numbers once under the last row. Winner legends of past elections name the parties or
  candidates, not "leads".
- Country panels: electoral votes (president) or one totals bar per office (Senate, House,
  governors; also a state's House delegation): logos and big counts of certain seats, ▲ gained
  ▼ lost (green/red), Democrats from the left, Republicans from the right, light = leading,
  a line at half the seats (decided December 17, 2026, every country: a side with a majority
  crosses it, one with exactly half only touches it; 269 of 538, 230 of 460, 50 of 100), the number
  needed under the bar; then a "Popular vote" section with the same layout.
- Side panel: results with candidate portraits (or initials), full names, winner checkmark
  and bold, margin history chart. Tooltips with share bars (Margin) or a compact shift line.
- Party after a name: "(D)", "(PO)" with the full name on hover, no icon (decided November 30,
  2026: party icons only where they stand for a whole party, in totals bars and party rows). In
  the Races and History lists the party has a column of its own (whoCell in web/js/components.js),
  as wide as the list's widest label; only the name shortens. Every list measures its own columns
  (December 15, 2026; fitColumns in web/js/components.js): status and margin as wide as their widest
  cell, so a ✓, a seat bar or a lead line up down the list; where a place's result is a share of
  seats (view().weight "split", the Sejm) the place's name comes first and the list's label
  shortens to fit (grow-what), else the person's name takes the room.
- Reset view (November 30, 2026): a button over the map's top right corner once it was zoomed or
  dragged away from the view of the place in view; back to that view (breadcrumbs go up a level).
- Clicks on the map (decided December 15, 2026; one rule for every country and race, clickTarget
  in web/js/map.js): each view lists what a click on a shape could pick, outermost first, from the
  first place not open yet down to the shape's own place (view().targets(f)); the click picks the
  deepest one at least 14 pixels on screen (24 on touch; the side of a square of its area at the
  zoom in view), else the outermost. Hover outlines and names the same place. A race can name a
  level a click never skips (view().groupFirst): the US House's states (their delegations). So Los
  Angeles County opens straight from the country's county map, small counties through their state;
  big gminas directly, small ones through their powiat, district or voivodeship. To change it: CLICK
  in web/js/map.js (0: always the shape itself; Infinity: always one level down) or groupFirst.
- Kinds of race (December 15, 2026): the shared code goes by voting system, not by country. Each
  view says what a place's result counts for (view().weight):

  | Race | Rounds | A place's result counts for (weight) | Races list status column | Sides |
  |---|---|---|---|---|
  | US president | one | electoral votes ("ev"), Maine and Nebraska split | ✓ tonight | two |
  | US Senate, House, governor; Poland's Senate | one (US runoffs: November \| Final) | one seat ("seat") | ✓ tonight | two (Poland: many, the pact as a camp) |
  | Poland's president | two (Round 1 \| Round 2) | nothing: one national vote (null) | none | many in round 1 (Share), two in round 2 |
  | Sejm | one | a district's seats shared out ("split") | seat bar | many: two-sided legend when two lead, else a row each by votes |

  Rounds use the map tools' round control; sides decide the legend (scaleLegend or scaleRows) and
  the sorting, from how many lead, not from the country.
- Light/dark toggle (follows the system until clicked, then remembered in localStorage).
- Navigation is race first, then year (decided November 10, 2026): the races (President |
  Senate | House | Governor) are the site navigation in the top bar (own row on phones); the
  year ribbon lists only the years the race in view has, in one row that scrolls sideways
  (‹ ›, arrow keys), each year with a thin bar in the winner's color (Electoral College
  winner; Senate or House majority; light for tonight) and the result on hover. Picking a race
  the year in view lacks opens its nearest earlier year (else its latest). Two elections of one
  kind in a year will be labeled "2019 Apr".
- Country selector next to the wordmark: flag (SVG in a 24×16 box at its own proportions, the
  outline drawn over its edge; each flag SVG needs width and height) and name; one country for
  now. US flag drawn to the official proportions, colors from the DDD-F-416E version. The flag
  also sits in every results card's top-right corner and starts the breadcrumb.
- City names on the map (added November 3, 2026): the largest metros for the whole country,
  more as you zoom in; the selected state's cities first, neighbors in grey; a name goes right
  of its dot, else left, below or above, never over another name, and avoids covering other
  cities' dots; same screen size at every zoom and screen width. Alaska and Hawaii cities show
  only for the country or their own state (their insets sit near other states). Three sizes by
  metro population (3M+, 500k+, smaller); Washington with a star, state capitals with a ring (a
  selected state's capital always gets a name when there is room).
- Addresses (decided November 13, 2026): language first, then the country's English name:
  `/en/usa/`, later `/pl/usa/`, `/en/poland/`, `/pl/poland/`. One index.html serves them all
  (web/_redirects on Cloudflare, tools/serve.py locally); web/js/site.js reads the address, and
  any other one (`/`, old links) is shown as `/en/usa/` with what follows it kept. File paths in
  the page start at the root (`/data/...`), not relative: a `<base>` tag would break the map's
  `url(#flip-dem)` stripes in some browsers.
  The grey line under a panel's place keeps a number with its word ("9 seats", keepTogether); so do
  every note, legend line and "no results" line (December 18, 2026: keepTogetherIn with RUNNING_TEXT
  in web/js/format.js, after the panel, cards and legend are drawn; never inside an SVG).
  index.html is the US page's frame: on another country its US headline, race buttons, country
  button, map tools and sources stay hidden until that country has drawn its own (data-page set in
  index.html's head, data-ready by main.js; December 13, 2026). The country menu: the country in
  view first, then A–Z.
- Languages (decided November 13, 2026): every text the page shares goes through t() in
  web/js/texts.js (index.html: data-t), with number formats; each country's view writes its labels
  through t() from the start. The US views' texts stay in English in the code until the US pages
  are translated. Poland: English first (/en/poland/), then Polish (/pl/poland/). In English,
  voivodeships and cities that have an English name are translated (Lower Silesian, Warsaw);
  other place names stay Polish.
- Shareable links: `#year=2024&view=shift&map=counties&color=margin&arrows=on&place=48201`.
  Defaults are left out of the link; old `#2024/margin/48201` and `vote=popular` (opens
  Margin) links still work.
- Panel headlines: the office in small capitals above the place ("U.S. SENATE" over
  "Georgia", "GOVERNOR" over "Fulton County, GA"), year and update time in the grey line. At the
  country level the grey line gives the date after the year, every country (December 19, 2026):
  "2024 · November 5 · Electoral votes won…" (US: ELECTION_DAY in web/js/us/rules.js, the statutory
  Election Day), "2025 · Round 2 · June 1 · …" (Poland's president, PKW's dates), "2023 · October
  15 · …" (Sejm, Senate).
- Under the map and panel, two cards (decided November 9, 2026): **Races** lists every race at
  the map's level (country: states, races or all 435 districts, or every county when the map is
  by county, decided November 14, 2026; a state: its counties or districts; at the lowest level,
  the level above with this place marked), sortable
  A–Z | Closest | D → R (each reverses on a second click), first 40 rows with Show all and a
  filter on lists of 50 or more (December 12, 2026: never folding fewer than 10 rows). **History** shows the same race at the same level in every election:
  one shared bar chart and rows (tonight included as counted so far; district numbers on
  another map faded). Country charts switch Seats | Popular vote on the card, starting from the
  map's Winner | Margin.

## Layout

```
pipeline/                        run from the repository root: `uv run -m pipeline.<path>.<script>`
                                 for Python (`pipeline.us.live.manual`), `./pipeline/...sh` for shell
  common/fetch.py                polite fetching: every request goes through it
  common/xlsx.py                 Excel reader (stdlib only)
  common/trail.py                race charts through the night (no country rules)
  common/commons.py              Wikipedia and Commons for candidate photos (any country): infobox
                                 photo, license and author, the person's Commons category, review sheet
  common/fetch_commons_photos.py download Commons photos the owner approved, with credits
                                 (--country pl; braun=3 picks one of a person's numbered choices)
  common/build_commons_photos.py approved Commons photos, every country -> web/img/people/ (pl/ ...)
                                 + people.json (credits); portrait rules (FACE: each photo's hair
                                 top, chin and eyes; the head fills 75% of the circle, eyes 42% down,
                                 centered, at least 256 original pixels; decided December 1, 2026)
  us/                            everything specific to the United States (pl/ for Poland later)
  us/states.py                   state codes, county code fixes (norm_fips)
  us/president/fetch_data.sh     raw sources -> data/raw/ (gitignored)
  us/president/build_geo.sh      county shapes -> web/data/us/geo.json (needs mapshaper)
  us/president/build_results.py  results + electoral votes -> web/data/us/results.json (stdlib only)
  us/president/build_places.sh   Natural Earth populated places -> web/data/us/places.json (city
                                 labels: US cities projected like the map, largest first; mapshaper)
  us/congress/fetch_congress.sh  FEC, Clerk, MEDSL, Census, NC map -> data/raw/congress/
  us/congress/sources.py         shared readers: FEC spreadsheets, Clerk PDF text (pypdf), member IDs
  us/congress/build_house_geo.sh district shapes -> web/data/us/house/plans-<year>.json + plans.json:
                                 each state's map stored once (the year it first appeared), the
                                 index says which file each state uses per election (mapshaper;
                                 changed states measured by us/congress/house_plans.py)
  us/congress/build_senate.py    -> web/data/us/senate.json (statewide, counties, seat history)
  us/congress/build_house.py     -> web/data/us/house.json (435 districts per year)
  us/governor/fetch_governor.sh  MEDSL precinct returns 2018, 2022, 2024 -> data/raw/governor/
  us/governor/build_governor.py  -> web/data/us/governor.json (statewide governor results per year)
  us/photos/build_photos.py      photos/ originals -> web/img/candidates/*.jpg + photos.json;
                                 Congress portraits; photos/parties/D.svg etc. -> web/img/parties/ +
                                 parties.json (Pillow); then runs common/build_commons_photos.py
  us/photos/fetch_portraits.py   official portraits of candidates who served -> photos/congress/
  us/photos/find_commons_photos.py  Wikimedia Commons photos for US candidates: review sheet (see Live)
  us/live/                       election night, see "Live results" below
  pl/                            Poland (started November 13, 2026)
  pl/fetch_prg.sh <year>         borders as of that year (Państwowy Rejestr Granic, GUGiK, free for
                                 any use; ~380 MB) -> data/raw/pl/prg/<year>/, and the internal sea
                                 waters -> data/raw/pl/prg/special/
  common/zip_members.py          download single files out of a large zip on a server (range requests)
  pl/build_geo.sh <year>         -> web/data/pl/geo-<year>.json: gminas (Warsaw as its 18 districts,
                                 as PKW reports it), powiats, voivodeships; ids = PKW's TERYT codes
                                 (2025, 2020: 2020 from PRG's 2020 gmina layer alone, 63 MB read out
                                 of the zip with common/zip_members.py; Warsaw's districts from 2025)
  pl/build_places.sh             town names -> web/data/pl/places.json: every town in the register
                                 of geographic names (PRNG, GUGiK; data/raw/pl/prng/, 21 MB), sized
                                 by residents in PKW's register (only to rank names)
  pl/president/fetch_data.sh <year>  PKW's files (stations, both rounds; 2025 or 2020)
                                 -> data/raw/pl/president/<year>/
  pl/sejmsenat/fetch_data.sh <year>  PKW's Sejm and Senate files -> data/raw/pl/sejmsenat/<year>/
                                 (2019, 2023)
  pl/sejmsenat/pkw.py            PKW's files read the same way for every election (2019's column
                                 and file names to 2023's; votes abroad and on ships)
  pl/sejmsenat/build_districts.py -> web/data/pl/districts-<year>.json: Sejm and Senate districts,
                                 the split cities' pieces (city files in data/raw/pl/cities/)
  pl/sejmsenat/build_senate.py   -> web/data/pl/senate.json (stdlib only)
  pl/sejmsenat/build_sejm.py     -> web/data/pl/sejm.json: lists' votes by gmina, powiat, voivodeship,
                                 district; seats (threshold and D'Hondt checked against PKW), elected MPs
  pl/photos/fetch_party_logos.sh approved party logos (Commons) -> web/img/parties/pl/
  pl/president/build_results.py  -> web/data/pl/president.json: 2020 and 2025, both rounds by gmina,
                                 powiat, voivodeship, country; checked against PKW's gmina table and
                                 totals (ELECTIONS: where each year's files keep what)
  pl/photos/find_commons_photos.py  candidate photos: Polish Wikipedia first, then English -> review
                                 sheet data/raw/people/pl/review.html; then common/fetch_commons_photos.py
                                 --country pl and common/build_commons_photos.py
  publish.sh                     upload web/ to Cloudflare Pages (wrangler in package.json; --loop)
web/index.html, style.css    the page; plain JS + D3 v7, no build step
web/js/                      the page's code as ES modules (split from one app.js on November 12,
                             2026). The files directly in web/js/ are shared by every country and
                             never import a country's folder (November 13, 2026): main (loads the
                             country, then draws), site (language and country from the address),
                             country (the country description's contract: map, levels, years,
                             finder, links; and view()), texts (t("key")), state, format,
                             components (candidate rows, bars, portraits, list rows), map (SVG,
                             zoom, hover, clicks), places (city names: which show at which zoom,
                             where each name goes; the country gives its cities and thresholds),
                             tooltip, legend, nav (year ribbon), panel,
                             cards, finder, actions (render, select), theme
web/js/us/                   the United States: country.js (its description), data (loading),
                             rules (election rules), colors (party colors), components (party
                             tags, totals bar, live lines), map (counties, districts, states,
                             stripes, arrows), actions (map tools, years and races), hash
                             (links), panel, cards, legend, tooltip, live, trail, views/
web/js/us/views/             one view per kind of race (president; statewide: Senate and governors;
                             House), each with the same parts: map colors, click target, hover box,
                             legend, panel, Races and History cards, year-ribbon result, headline
                             (views/index.js lists them). The page asks view(); a new office adds
                             a view, a new country its own folder
web/js/pl/                   Poland (November 13, 2026): country.js, data (map and results; the
                             map box takes Poland's proportions), president (the view), senate
                             (the Senate view), sejm (the Sejm view), coalitions (Coalitions for a race
                             of lists, and the races' register), lists (what the Sejm and Senate draw
                             alike: seats, votes, legend), compare (Shift, flips and History of a race
                             of lists, between its elections), groups (round 1's candidate groups), map
                             (voivodeship, powiat, gmina layers; a selected place opens one level
                             deeper), names (English names), colors (candidates, from --pl-* in
                             style.css), components (headline, candidate rows), hash (links)
tools/serve.py                   the page on your computer, like Cloudflare serves it (port 8000)
tools/check/check.sh             does the working tree draw what the last commit draws? 52 views
                                 and click sequences (check.html) recorded in headless Chromium,
                                 compared step by step; output in data/check/ (gitignored). Run
                                 after changes that should not change the US pages; ~4 minutes
web/vendor/                      D3, topojson-client, Public Sans (vendored, licenses in README there)
photos/                          original candidate photos (gitignored)
```

Run: `uv run python tools/serve.py` (http://localhost:8000/en/usa/; serves web/ like Cloudflare, see
Addresses below, and tells browsers to re-check files, so a normal reload shows changes).
Python is managed with uv (pinned 3.14).

## Data rules (important)

- Every number on the site must come from a source; never fill in results from memory.
  Overrides of source data are listed in `build_results.py` with two sources each.
- Sources: MIT Election Data and Science Lab county returns 2000–2016 (official);
  Tony McGovern's compiled county results 2020–2024; Census apportionment for electoral votes.
- `build_results.py` asserts that electoral votes match the official totals for every year
  (as won from state results, "election-night" style); keep those checks passing.
- Known fixes already applied: Florida 2000 uses the certified statewide total (county data
  predates certification); Alaska 2004/2020/2024 use certified statewide totals; Kansas City
  is folded into Jackson County MO; Connecticut 2024 is mapped by planning region.
- Alaska is one statewide area (it reports by house district). Connecticut 2024 cannot show a
  county-level shift. Both are documented in README "Known gaps".

## Conventions the owner asked for

- National level: the Electoral College winner is listed first everywhere; states and
  counties list the local winner first. Winners are bold with a checkmark.
- Side panel uses full public names without middle names (Donald Trump, Barack Obama;
  George W. Bush keeps the W.); everywhere else uses last names.
- Default toggle option sits on the left (Electoral College | Popular vote).
- Map tools, every country (December 18, 2026): from the left, the round (where there are rounds),
  what colors the map (Winner | Margin | Shift), the country's extras (Poland's Combine or
  Coalitions), then the level as a "Map by" menu (US: States | Counties; hidden on a map with one
  level, the US House); the finder on the right. Shift's Arrows toggle in the Shift legend.
- Segmented controls share one style; the theme toggle is one button with a sliding thumb.
- Focus (December 17-18, 2026): an amber ring (--focus) for keyboard focus on buttons and links; text
  fields and menus (Find a place, a list's filter, Map by, Sort, the coalition menus) instead get a
  border in the text color, twice as thick (browsers show the ring on them even after a click).
- Frosted glass (decided December 11, 2026) only on what floats over the map and is not data: the
  hover box, Reset view, Poland's Combine panel, "Show fewer" (and the panel's "Fewer candidates", December 19, 2026) while it floats over a list, the Find a place and country drop-down lists (--glass in style.css; solid without blur support or
  with reduced transparency). The list buttons get a thinner glass (--glass-thin, 60%, 6 px blur; December 19, 2026): a strong
  blur smears the rows of small text under them into plain surface. Never on the legend, the map tools or the cards: the map's colors are
  the content.
- Plain, short UI labels; longer explanations go in `title` hover text or the legend. No
  summary sentences under totals or results: facts go in grey lines ("Called by AP ·
  259,504 votes counted (92%)"); caveats as small notes or an asterisk under the legend.
- Seats changing party: "Pickup" tonight, "Flipped" for past years. Checkmarks only on
  tonight's called races (past winners are obvious). One shared component per kind of
  display (the totals bar, the race grey line), so views stay alike across years and levels.
- Dates in American style everywhere, site and notes: "November 3, 2026", no "3rd"
  (decided November 6, 2026; other languages may come later, with their own formats).
  Possessives AP style: a name ending in "s" takes only the apostrophe ("Texas' 13th
  district"), built with `possessive()` in web/js/format.js.
- Check changes in a browser at desktop and phone widths, in light and dark mode.

## Senate and House results 2020–2024

Built October 31, 2026 (office switch President | Senate | House on the page, `#race=senate`).
Official figures: FEC (2020, 2022) and Clerk of the House (2024); each build cross-checks
sources and asserts seats, Senate control and flips against documented totals.
Decided with the owner:

- Sources: MEDSL (Harvard Dataverse) statewide Senate 1976–2024, House by district
  1976–2024, Senate precinct returns 2020/2022/2024 summed to counties. Cross-check against
  the FEC's official "Federal Elections 2020/2022" compilations. MEDSL's simplified party
  labels have errors (Lummis WY 2020, Duckworth IL 2022, Van Hollen MD 2022 come out as
  "other"); work from the detailed party and verify.
- No Shift view for Senate and House yet: the same Senate seat is up every
  6 years and House districts were redrawn for 2022 (and some for 2024). Revisit later by
  looking at what TV networks do.
- Runoffs and ranked-choice (decided November 11, 2026): a map-wide **November | Final**
  control in the map tools (only in years where some race had more rounds). Final (default):
  the deciding round colors the map and decides the winner. November: every race at its
  November count; races that went on show who advanced (→, bold, Runoff grey on the Winner
  map, or the party when all who advanced share it). Where the final round exists only
  statewide/district-wide, counties show the first round, labeled. Countries with a second
  round everywhere (Poland's presidential, France's parliamentary) will use the same control
  ("Round 1 | Round 2").
- Independents are colored by caucus: King and Sanders in Democratic blue (noted as
  independents who caucus with Democrats); Osborn and McMullin in purple (`--ind`, also used
  for other small parties). Greens are green and Libertarians gold, matching their icons.
- Members of Congress are matched to their Congress (bioguide) ID with the
  congress-legislators list (`congress.member()`): FEC ID first, checked against the name
  (the FEC reuses IDs). The ID gives the official portrait, one first name per person across
  years (the shorter form: "Nick", not "Nicholas") and the incumbent flag, taken from term
  dates because the FEC's mark is wrong in about 25 places (special-election winners, all of
  Arizona and Nebraska in 2024, open seats in Delaware and Oregon 2024).

## Live results, US midterms, November 3, 2026 (built November 3)

Polls close from about 00:00 Warsaw time on November 4. All 35 Senate races (Florida and Ohio
are specials) and the governor races in Ohio and Texas. The first twelve (Senate in TX, MI, GA,
NC, SC, FL, LA, MS, ME, OH; governor in OH, TX) were the owner's list; the other 25 Senate
races were added the same day, from civicAPI only. Poll closing times: CBS News. Page: year 2026, Senate or Governor
(`#race=senate&year=2026`; old `#race=live` links still open it).

```
pipeline/us/live/races.py    the 37 races: candidates, poll closing times, sources in order
pipeline/us/live/sources.py  readers: NC (precinct zip), Clarity (SC, IA: JSON + county XML),
                             FL (county extract), TX (statewide HTML), Enhanced Voting (GA, VA,
                             RI: Excel/CSV report), DE (JSON), SD (CSV), OR (page), civicAPI
pipeline/common/fetch.py     polite fetching: every request goes through it
pipeline/us/live/importer.py importer loop -> web/data/us/live/{senate,governor,house}.json (not
                             committed); --replay to test
pipeline/us/live/manual.py   numbers or race calls typed in by hand -> data/live/ (not committed)
LIVE-CHECKLIST.md            what to run and watch on election night
```

Rules agreed with the owner:

- Polite fetching: at most one request per address every 3 minutes, honest User-Agent
  ("ElectionLens", no personal details), robots.txt followed, "changed since" requests,
  back off and stop after refusals, never work around a block.
- Official state results first; civicAPI (free, attribution required, unofficial: aggregates
  state/county sites and sometimes local media) as fallback, always labeled; its test data is
  never shown as real. Manual entries override both and name their source.
- No race calls of our own: a race is marked won only when entered by hand with who called it.
- Governor races (all 36, added November 3): official readers where the state has one for the
  governor contest (SC, IA, GA, FL, OR, SD, RI, TX, NY, MD, AZ), else civicAPI. No governor
  history yet, so no "last time" comparison.
- Official live sources (surveyed November 3, each tested on an earlier election where the
  site keeps one): NC, SC, FL, TX, GA, VA, IA, DE, SD, OR, RI; for governor also NY (plain
  results page), MD (results page), AZ (Enhanced Voting, report not yet published).
  Also checked: CA (refuses scripts, 403), PA (certificate fails verification; not bypassed),
  NV (results site needs browser cookies), VT (app, data address not found), HI (media.txt
  file exists for the primary; the general's file was not published yet), WI and CT (no
  statewide election-night results). House-only states (IN, MO, ND, UT, WA): see House below. Refused or blocked scripts
  (403, captcha or JavaScript check): OH, MI, KY, OK, NM, MT, ID, AR, MN (captcha), and
  Clarity's shared domain (results.enr.clarityelections.com, used by CO, WV, AL). Louisiana's
  robots.txt forbids its results data. No statewide live results: MS, ME, NH, MA, NJ, IL, AK
  (PDF summary only), WY, KS. Nebraska's results host does not resolve from here. All of
  those use civicAPI. The footer names the official sources in use in the office being viewed.
- Candidate photos for people without an official congressional portrait come from Wikimedia
  Commons: `find_commons_photos.py` (Wikipedia article infobox -> Commons file page, free
  licenses only: public domain, CC0, CC BY, CC BY-SA) writes a review sheet; only photos the
  owner approves are fetched (`fetch_commons_photos.py`) and credited in the footer (author,
  license with link). Also accepted since November 14, 2026: the European Parliament's own photos
  (official MEP portraits; its legal notice allows reuse with "© European Union, [year] – Source:
  EP" and, for a crop, the complete item's URL: the footer links to the photo's page on the EP's
  site, read from the Commons page's Source). When an article's photo is not free, the person's
  Commons category (and its yearly subcategories) is searched and the free photos are listed as
  numbered choices. Wikimedia's APIs (/w/, /api/) are closed to scripts by robots.txt and
  its search and image servers rate-limit scripts: go slowly (one request every few seconds).
- Senate balance on the 2026 Senate panel: the 65 seats not up (class 1, filled in 2024; class 3,
  filled in 2022, minus the FL/OH specials) are counted by who holds them now, from the
  legislator list (the source for current membership). Each seat is matched to its race in our
  certified results; where the holder differs from the race's winner (appointment, party
  switch, vacancy, or an error in either source) the seat gets a note for a person to check,
  and nothing stops.
  Plus seats called by hand (solid) and leads (light). Control: 51, or 50 for Republicans
  (Vice President Vance breaks ties). One rule for every year (decided November 12, 2026,
  `tieBreaker()` in web/js/us/rules.js): a 50–50 Senate goes to the Vice President's party, taken from the
  presidential results: the sitting VP in a midterm, the incoming one in a presidential year
  (undecided at 50–50 until that race is decided). The panel's majority mark counts certain
  seats only; the ribbon and the History card count leads too ("so far").
- House (added November 3): all 435 races from one civicAPI request per round (its race search,
  type "House of Representatives"), then official results replace them district by district
  for 16 states (pipeline/us/live/house.py: NC, SC, IA, FL, TX, GA, VA, OR, NY, DE, SD, MD, UT
  from the files already read for Senate/governor; WA, IN, ND for the House only; 182
  districts). Utah's and Washington's Enhanced Voting reports are named "All Results Excel" /
  sheet "Summary Results" and list over/under votes as choices (skipped); Washington moved to
  Enhanced Voting (results.votewa.gov, election "20261103"), no earlier general there to test.
  Indiana: the results app's JSON (data/settings.json gives the version letter, then
  OffCatC_1005_<letter>.json), no precinct counts. North Dakota: statewide results page, read
  only when its hidden election date is 11/3/2026 (it showed 2024 on November 3; tested on that
  page, matches the certified 2024 result exactly). Missouri refuses scripts. Tested against certified 2024 House
  results where the site keeps 2024: NC, SC, IA, FL, GA, VA, every contested district within
  0.5%. Florida's file is in the Windows character set (cp1252). Not yet: AZ, RI (report
  names unknown until published). Written to web/data/us/live/house.json,
  keyed "SS-DD" like house.json,
  drawn on the 2026 district map. Shown as leading only: civicAPI's calls are not used and 435
  hand calls are not realistic. Previous result only where the state kept its 2024 map.
  Louisiana's House vote on November 3 is an all-candidate primary (general December 12).
- Record of the night (not committed): each changed source file, gzipped, at most one version
  per source every 10 minutes and 1 GB in all (data/raw/live/archive/<key>/<UTC time>.gz, with
  url.txt), so readers can be fixed and the night re-read without asking the sites again; and
  each office's file after every round that changed more than fetch times
  (data/live/snapshots/<office>/, 20-80 KB each). Not in --replay. Saving never stops the importer.
- Live files, one per office (decided November 3, so a viewer re-reads only the office in view,
  every 30 seconds): web/data/us/live/senate.json, governor.json, house.json, each
  {"office", "year", "updated", "races": {id: race}, "night"}; ids "GA-sen", "TX-gov", "13-05".
  The Senate file also has "not_up" (the balance); "night" (any votes yet, Senate calls) is
  repeated in every file for the year ribbon.
- Race charts ("Through the night", added November 3): web/data/us/live/trail-<office>.json, built by
  pipeline/common/trail.py from the snapshots when the importer starts (a restart loses nothing)
  and extended every round. Per race: candidates in first-seen order, sources, and points
  [unix time, % counted, total, source index, votes...], added only when the numbers change and
  once there are votes. Votes, not margins; numbers as reported. The page loads a chart file only
  when a race panel is open, and again only when the office file's "trail_updated" changes. Step
  line of the leader's lead over the runner-up, scaled to the count from 5% of the latest total
  (earlier lopsided counts are clipped), dashed line at a change of source, hover box with the
  numbers and time. X axis: votes counted, not the clock (decided November 6, 2026): US sources'
  "% counted" differ in meaning (precincts, polling places, civicAPI's expected vote), can go
  backwards and sit at 100% while mail is counted. For a country with one national source the
  share counted can be the axis (TRAIL_X = "pct" in web/js/us/trail.js). --replay charts its test data, marked; a real run rebuilds the files from snapshots.
- Public copy: Cloudflare Pages (project election-lens), `pipeline/publish.sh --loop` uploads
  web/ every 150 s (about 200 of the free plan's 500 uploads a month per night); the importer
  runs separately. Page changes reach it only through that upload.
- Added on election night (November 4): a source that had votes and then fails keeps its last
  reading (Virginia's report list is briefly empty while it publishes); timeouts and 5xx are
  "slow" (cached copy kept, site paused 3 min), not refusals. civicAPI was overloaded: one race
  took ~36 s and the all-states House list returned 502s, so House lists are asked one state at
  a time (3 per round, polls-closed and longest-waiting first; official-source states skipped
  except Florida). House districts can be called by hand (`call KY-3 Name --by AP`), and a
  called race with no numbers still shows its winner. Clarity's share counted is summed from
  county precincts (its summary counts fully reported counties). A source may drop half of a
  double surname (NY's "Joel Azumah" for Anabilah-Azumah). Florida moved election night to
  floridaelectionwatch.gov behind a Cloudflare bot check: not used (civicAPI instead).
- Pickups: a called race won by the other party than last time (Senate seat history; governors
  from web/data/us/governor.json, 2022, or 2024 for NH and VT). Seats with no earlier result are
  left out, noted under the legend.
- Runoff calls (added November 10, 2026): `call XX-N Name1 Name2 --runoff --by AP` records who
  advanced (Louisiana's House primary). Between parties: Runoff grey, undecided. Within one
  party: won for that party (a pickup if the seat changes party). Shown with → and bold.
- House seats, past years and tonight (decided November 7, 2026, after Wikipedia's approach):
  previous holder = the one incumbent running (the party of their last win, e.g. Kiley ran
  without a party in 2026), else the last winner of the same district number (approximate
  on a redrawn map), else a new seat ("new" in lists, "New seat" in the panel). The legend
  note names the redrawn states. House cards show one net number per party: seats won minus
  seats won last time once every race in view is decided; while counting, called races against
  their previous holders (the map's pickups). Senate and governors keep ▲ gained ▼ lost.

Governor history (started November 4, 2026 for tonight's pickups): MEDSL official precinct
returns on GitHub, 2018 (all states' state offices, one zip), 2022 and 2024 (per state, only the
states with a governor race), summed to the state by build_governor.py. Fusion lines summed per
candidate; New Mexico 2022 has no party labels (taken from the same people's other MEDSL
races). Gaps: Tennessee 2022 has no governor rows; 2020 is behind the Dataverse guestbook (the
owner downloads it). Still to do: check every race against its state's certified result (no
FEC-style national source; New York 2018 is about 350,000 short for Cuomo), then governor
pages for past years. Even years only for now (2021/2023 odd-year races later).

pipeline/ was sorted into folders on November 11, 2026 (agreed November 3, postponed past election
night): common/ for what any country uses, us/ by office; every build's output was checked
byte-for-byte unchanged. Poland goes in pipeline/pl/. web/data/ has one folder per country
since November 13, 2026 (web/data/us/, later web/data/pl/; the page picks it from the address, see
COUNTRIES in web/js/site.js); web/img/ is still shared.

Poland, 2025 presidential election (data and page built November 13, 2026; /en/poland/):
- Page: Round 1 | Round 2 (default 2), Winner | Margin (Share in round 1), Voivodeships | Powiats | Gminas (default
  gminas). A click opens one level deeper: voivodeship, then powiat, then gmina (a place big enough on screen
  directly: Clicks on the map); the selected place
  shows the next level inside it while the rest of the map keeps its level. Warsaw's gminas are its
  18 districts; a city with powiat rights (Kraków) is its own lowest level. Panel: candidates with
  2% or more and the top two, then Others; turnout = valid ballots / eligible voters. Colors per candidate (orange Trzaskowski, blue Nawrocki, dark navy
  Mentzen, brown Braun, yellow Hołownia, maroon Zandberg, red Biejat, green Kosiniak-Kamysz, grey
  others); 2020's candidates of the same party share its color (Duda PiS blue, Bosak Konfederacja
  navy, Biedroń Lewica red: SAME in web/js/pl/colors.js). Not yet:
  Town names (added November 14, 2026): all 1,026 towns from PRNG, the largest first as you zoom in
  (the shared label code, places.js); every voivodeship capital always named (both seats in
  Kuyavian-Pomeranian and Lubusz); Warsaw with a star. Candidate photos (November 14, 2026): all 13 from Commons,
  approved by the owner (Braun's is his EP portrait; Trzaskowski, Mentzen, Woch, Maciak and
  Stanowski, Maciak brightened; every Polish portrait is now cropped by the portrait rules). Panel: "All 13 candidates" under Others
  (shared with the US panels). Party labels (November 30, 2026): "(PO)" after the name in the panel, the hover box and
  the Races card, the full name on hover (English on /en/, Polish on /pl/). Membership as declared to PKW; a party that backed an
  independent (Nawrocki: PiS, Biejat: NL) from BACKED in build_results.py, two sources each;
  abbreviations and English names from English Wikipedia (PARTIES), the names the candidates ran
  under in 2025 (PO and FdR were renamed in October 2025). Not yet: Polish translation.
- Results: PKW's polling-station counts (32,143 per round) summed to gmina, powiat and
  voivodeship; national totals are PKW's official candidate totals. Three military stations abroad
  (Irbil, Baghdad, At Tiri) have no figures in the station files: their votes are in the national
  totals only (the build checks the gap stays tiny). Abroad and ships: national total only.
- 2020 (built November 30, 2026; year ribbon 2020 | 2025, #year=2020): the same build, PKW's 2020 files
  (27,229 stations; four military stations abroad with "-" in every column; postal votes inside
  each station's count). Every 2020 gmina code is on the 2025 map; Szczawa (120713) and Grabówka
  (200216) were split off on January 1, 2025 (Dz.U. 2024 poz. 1453, 1454), so their 2020 votes
  are in Kamienica and Supraśl. Duda ran as an independent backed by PiS (BACKED, two sources).
  Each election on its own borders (decided November 30, 2026): geo-2020.json, loaded when 2020 is
  opened (useMap in web/js/pl/data.js). Borders moved between 2020 and 2025 in about 8,200 ha (27
  gminas changed by more than 100 ha; Kleszczów to Bełchatów 2,067 ha, Redzikowo to Słupsk 956 ha).
  Shift (round 2 of 2025 against round 2 of 2020; Winner | Margin | Shift, #color=shift): the
  change in the finalists' margin, Trzaskowski left, on 2025's map; Szczawa joined to Kamienica
  and Grabówka to Supraśl on both sides (JOINED in web/js/pl/president.js), the legend note names
  them and the gminas whose borders moved. Arrows (#arrows=on) as on the US map, left toward
  Trzaskowski, longer per point by voivodeship than by gmina (drawArrows in web/js/pl/map.js). Flips
  (December 1, 2026): on the Winner map of round 2 of 2025, a place won by the other side than in
  2020 is striped (by side: Duda to Nawrocki is a hold; flipOf in web/js/pl/president.js; the
  stripes are shared, web/js/map.js stripes); the hover box names who won it before. Combine (December 2-3, 2026;
  web/js/pl/groups.js): a Combine button opens a panel over the map (a sheet on phones), a checkbox
  per candidate (on the map or not) and, in round 1, a group menu (none, 1, 2, 3; a group's votes
  are added up); Winner, Share and Margin then go by the groups and single candidates (shares of
  all valid votes; one left: its share), color steps fitted to the results (fitBins), ties grey;
  candidates without a color of their own get --pl-extra-* here only; the panel shows the groups instead of
  their candidates (December 19, 2026, as the Sejm's and Senate's coalitions: two portraits, the
  surnames, the votes added up, each one's share under it; switched off in Others); Shift and History
  keep the candidates; kept per year and round; link #groups=biejat+zandberg,mentzen+braun&off=
  trzaskowski (a group's first key gives its color). For the Sejm it is to become "Coalitions"
  (parties, seats against the majority). Map tools (December 3, 2026): Round | Winner/Margin/Shift
  | Combine | "Map by" menu; the Arrows toggle sits in the Shift legend (every country since
  December 18, 2026: legendArrows in web/js/legend.js). History card: the round in view at the place in every
  election (rows: winner and lead; bars: the finalists' margin), each year on its own borders, a
  note on the split gminas. 2020's candidate photos (December 1, 2026): all 11, approved by the
  owner (Biedroń, Żółtek and Piotrowski are EP portraits; Piotrowski and Tanajno are Commons
  category choices 12 and 9). find_commons_photos.py --year 2020 lists only people without an
  approved photo; named people (--year 2020,2025 braun ...) to replace one.
- Senate 2023 (December 11, 2026; #race=senate; President | Senate in the top bar, the US race
  buttons reused): 100 districts, one seat each. Map by Districts | Gminas, Winner | Margin; a
  selected district opens into its gminas. Panel: the country's seats and votes as the Sejm's, through
  the same code (December 17, 2026, the owner: generalization first): a race of lists (RACES in
  coalitions.js, lists.js), each committee a list of its candidates' votes, every independent (voters' committees) one list,
  "Independents". Independents one by one (December 19, 2026, the owner: they are not a party): in the
  Coalitions picker the Independents row still sets them all, and "32 independents, one by one" under
  it opens each (last name, full name on hover; winners first in bold, then by district) with their own
  checkbox and menu (With Ind., Coalition 1-3; no Alone since December 20, 2026: one outside every
  coalition counts with the independents, summed in the country's results; each still its own row in its
  district; one with the list follows the Independents checkbox); one taken apart is a list of its own in the
  list's colors and tile ("ind~86-staron"; race().members() in coalitions.js, generic for any race of
  lists), link apart=ind~86-staron. The pact's own independents and the two it backed informally
  (Zając, Jackowski: in the pact, as the sources count its 66) are no longer lists of their own
  ("Pact ind.", "Backed by the pact" until December 19, 2026): the Senate Pact preset puts them in
  its coalition one by one, and their district's note says whose they were. Coalitions as the Sejm's, opening with the Senate Pact
  on (the race's preset: an alliance that stood as one, so no note that its votes are only added up;
  its own logo instead of its parties'); Senate Pact 66 against PiS 34 (one list on the other side:
  named by itself), the line at half; a link without the pact: #race=senate&groups=none. Winner by
  district: who won the seat (a coalition's color when the winner is in one); independents (voters' committees: "Independents", "Ind.") apart from
  minor committees, each its own (every party's committee and the voters' committees English
  Wikipedia's Senate tables name, by their English names there, each matched by its national votes:
  MINOR in build_senate.py; "(Polish Left)" after a candidate's name; the general rules kept, a case
  changed by hand where the owner deems it reasonable, with its reason: AS_INDEPENDENTS, so far 2023's
  Mirosław Piasecki committee, two non-party candidates in one man's name, December 19, 2026), each candidate on their own in the hover box and panel ("Lidia Staroń
  (Ind.)", "Independent" and the committee's name on hover) (December 18, 2026); the hover box gives
  the candidates, last name and committee or coalition ("Zawiła (Senate Pact)", "Mróz (PiS)"; a group's
  name where it has several candidates there), and "Won by" where a coalition's votes added up came
  first but not its seat. The Races card names the winner and puts a short name before each lead
  (December 17, 2026): "Pact+6.9", "PiS+20.9", every independent outside a coalition "Ind.+3.5" (lean in the race's
  committees and named coalitions; a coalition you build: "PiS+Konf."). A district's (or gmina's) candidates by coalition (December 17, 2026):
  each in their coalition's color, the coalition in parentheses instead of the committee ("Marcin
  Zawiła (Senate Pact)", as the country's results; the committee on hover, or with coalitions off); a coalition with several candidates there one row (their votes added up,
  their names under it); committees switched off in Others. A pact note under each district, a district's candidates (no photos yet). Colors by committee (committeeColor in
  web/js/pl/colors.js: KO, PiS, TD, Lewica, Konfederacja as their presidential candidates; BS an
  extra color; others grey). Committee abbreviations and English names from English Wikipedia
  (COMMITTEES in pipeline/pl/sejmsenat/build_senate.py). Results: PKW's station counts summed, checked
  against PKW's candidate totals and gmina table; district 44 (central Warsaw) has abroad and ships,
  two stations there without figures (official totals used). Districts (build_districts.py) from
  2023's gminas (geo-2023.json, PRG 2023); three cities split between two districts: Wrocław (the
  city's osiedla, geoportal.wroclaw.pl, no restrictions), Kraków (MSIP Kraków open-data dzielnice),
  Łódź (PRG's former districts; polling areas 72 and 119 cross them and are drawn from
  their streets' PRG address points (each spot goes to its nearest address), noted on the map). OpenStreetMap was ruled out: its
  APIs and Geofabrik's files are closed to scripts by robots.txt. Pakt Senacki (PACT in
  build_senate.py, two sources: Polish Wikipedia's district table, English Wikipedia): the KO, TD and
  Lewica candidates and 5 "Pakt Senacki" voters' committees (violet), none in 18, 36, 39, 47;
  Zając (18, won) and Jackowski (39) backed informally; checked against the table's counts and the
  66 seats. Races rows have no party column (the lead names the committee). Party logos (December 11,
  2026, approved by the owner): KO, TD, Lewica, BS from Commons (public-domain text logos,
  pipeline/pl/photos/fetch_party_logos.sh -> web/img/parties/pl/, README there), each in the same square
  white tile (KO's heart cut from its logo; Lewica's square logo, Lewica2019.jpg CC0, redrawn as SVG
  by pipeline/pl/photos/lewica_icon.py; TD's full logo, its "#" alone being unofficial); under the
  bar one party per line: color, logo, name, seats, PiS on the right; PiS's
  (English Wikipedia, tagged public domain but flagged for review) used at the owner's decision;
  the Senate Pact's (non-free, English Wikipedia's PNG, fair use) at the owner's decision, traced
  to SVG with potrace (pipeline/pl/photos/trace_pact_logo.py; potrace via Homebrew); Konfederacja's
  (non-free, English Wikipedia's SVG, fair use) at the owner's decision, December 12, 2026, as its
  crowned eagle alone (konf-icon.svg: the widely known mark, the name under it cut by the view box). Logo tiles: a grey outline in light mode, white in dark (--logo-tile), the same inner space in every
  tile; Lewica's square logo fills its tile in light mode and sits in the white tile in dark (--logo-full).
  Logos at one visual size: a few scaled in style.css (PiS 0.9, KO, the pact a little down; the wide
  Konfederacja eagle 1.12 up), from each file's measured covered area. 2019 (December 18, 2026; year
  ribbon 2019 | 2023): the same build (pkw.py), checked against English Wikipedia's 2019 Senate table
  (PiS 48, KO 43, Polish Coalition 3, the Left 2, independents 4); six stations abroad without figures
  in district 44 (official totals used, under 0.5%). The 2019 pact (December 18, 2026; build_senate.py
  PACT_2019_*): KO, the Polish Coalition and the Left, except where two of them stood (28, 34; none in
  37), and its independents Tyszkiewicz (22), Bagieński (29; Dziennik Łódzki, checked by the owner December 19,
  2026), Dębniak (82), Gawłowski (100): Polish Wikipedia's table
  plus English Wikipedia ("Senate Pact 2023") and OKO.press (September 24, 2019); 50 seats (Polish
  Wikipedia's count; the legend notes English Wikipedia's 51, with Kwiatkowski). Masłowski (56), in the table only, left out
  (GazetaPrawna's article said to carry PSL's backing is gone, 404). The 2023 logo only for 2023.
  In 28 and 34 the pact's parties' candidates are in the coalition (their committees are), noted
  in the district. Districts as in 2023 (the
  law's descriptions match; Łódź's line drawn from 2023's polling areas, 2019's list streets only;
  Wrocław's osiedla as PKW spelled them in 2019 mapped to the city's files, OSIEDLA_2019).
- Sejm 2023 (December 12, 2026; #race=sejm; President | Sejm | Senate, the Sejm button added by
  Poland's country.js): 460 seats in 41 districts. Map by Districts | Voivodeships | Powiats | Gminas,
  Winner | Margin, by default Districts and Winner (the seat dots; December 13, 2026). Margin though
  five lists split the vote, an override of the Share rule (the owner, December 12, 2026); places nest voivodeship › district › powiat › gmina (districts are whole powiats in one
  voivodeship; checked in the data): a click opens the next one down (district 19, one powiat: its
  gminas; a city with powiat rights is a powiat with nothing below)
  (sejParent, sejKids, sejShown, sejTargets in pl/map.js; December 13, 2026; since December 15 a
  click follows the shared size rule, see Clicks on the map, so a big gmina opens directly); an opened district keeps
  its seat dots over its powiats. A voivodeship that is one district (Lubusz, Opole, Podlaskie, Holy Cross)
  is that district: hovered as a voivodeship it shows its name over "District 21, Opole: the whole
  voivodeship", a click or link opens the district ("All of Opole"; sejFit, soleDistrict); its crumb keeps
  both names ("Holy Cross · District 33, Kielce"). Panel: the country's
  seats as tiles (logo, count, name; three to a row, two where a name has a word too wide for a third,
  long names wrapping, December 18, 2026), a seats bar with the line at half (231 needed), each list's votes (under the
  threshold noted); a district: its seats and votes, and under the map and panel (above the
  gminas) a card of its elected MPs by list with their personal votes (#pl-elected); other places: votes only. Races card by district: each district's seats as a small
  bar. Districts named by PKW's district commission town ("7. Chełm"; Siedziba OKW in okregi_sejm),
  except four whose commission sits outside them since 2019, named by the seat before (12 Chrzanów,
  29 Gliwice, 30 Rybnik, 32 Sosnowiec; the owner's choice, two sources in build_sejm.py); a town with
  more districts numbered as English Wikipedia does ("19. Warsaw I", "20. Warsaw II"), the hover line "Around" its largest places (19: "The city of Warsaw, abroad and
  ships"). Senate districts keep their largest places (commission towns repeat: Katowice 7 times),
  Warsaw's districts as "Warsaw-Mokotów" (in the Races list; a district inside Warsaw lists its places as "Warsaw: Białołęka,
  Bielany, Śródmieście", December 17, 2026). Results: PKW's station counts summed, checked against PKW's gmina and district tables; the
  threshold (5%, 8% coalitions, the German Minority exempt) and D'Hondt rebuild PKW's seats in every
  district; the 460 elected match. District 19 is the city of Warsaw plus the votes abroad and on ships; two
  military stations abroad without figures (district 19: PKW's district total). Committee names: the Senate's, plus the German Minority and five minor committees
  by English Wikipedia's Sejm table (it gives them no abbreviations; MN and PJJ, from their Polish names, at the owner's decision; the others' English name is the label). Party
  labels (December 12, 2026, both chambers): a party without a logo gets its abbreviation on its
  color in the same rounded square (partyTile in web/js/pl/names.js); the Votes rows give the full
  name with the abbreviation, "Law and Justice (PiS)"; in English a whole Polish word is translated
  instead ("Lewica" -> "Left", and "The Left" alone, no Polish word in parentheses; committeeShort). Winner by district shows the seats (the owner's
  choice, December 12, 2026, for districts with many seats; Senate and US maps unchanged): one dot per seat at each district's most inner point, by list left to right, the
  district tinted by the list with the most seats; town names hidden; dots grow a little when zooming
  (seatScale), sized by the map's width (1.25x from 900 px, 55% on phones; the largest without
  overlaps); each district's dots placed clear of those of districts with
  more seats (Warsaw's 20 and the ring around it). Coalitions
  (December 13, 2026; web/js/pl/coalitions.js, the Sejm's Combine, same panel and button): each list
  off, alone or in coalition 1-3; the panel's seats become two camps (sidesBar: the first two
  coalitions, or one against everyone else) against 231, with each coalition's votes; the map
  colors by coalition (seat dots in its color, lists switched off grey; one unit left: its share on
  fitted steps); seats are the lists' seats added up, never a new share-out (noted in the legend). Link: #race=sejm&groups=ko+td+lewica,pis+konf&off=bs. Two presets, "Democratic opposition vs everyone else" (first: Konfederacja did
  not, officially, set out to govern with PiS) and "Democratic opposition vs the right"
  (KO + TD + Left, so called before the election, the government after it, 248 seats; PiS and
  Konfederacja, right-wing by their English Wikipedia infoboxes; two sources each in coalitions.js
  NAMED): named as before the election, not "15 October Coalition", coined after it (the owner,
  December 13, 2026); the hover text says what came after, and the name carries an asterisk
  explained under the legend (their own name for themselves; the government after it). A coalition's picture is its parties' logos side by side (logoStack). With coalitions on, the panel shows them
  instead of their lists (December 13, 2026; each list's own figures: switch coalitions off): their
  counts and the seats bars in the coalition's color, the Votes list by coalition (lists alone in it,
  lists switched off in Others), a district's seats by coalition; inside a coalition, lists by
  national votes. The picker's "Smaller lists": under 2% of the national vote and no seats
  (December 17, 2026, the panel's rule); the hover box says "PJJ was not on the ballot here" (neutral: the data does not say whether it
  did not stand or was not registered) where a list on the map was not on the ballot (stoodIn in sejm.js; on the ballot: stood, per district, in sejm.json). The panel's Votes list
  (December 17, 2026, one rule for every race, panelCands in components.js): 2% or more of the
  votes in the place in view, a seat there, or one of the top two (the German Minority shows in
  Opole Silesia); the rest in Others, with "All 12 lists".
  Clicking All or Fewer leaves the rows above where they were: the list unfolds or folds below them
  (panel.js; December 19, 2026, replacing December 13's "the button keeps its spot"); folding with the
  Races card on screen, the card stays where it was instead and the panel's rows move up. 2019 (December 18, 2026;
  borders: geo-2019.json, PRG's 2019 gmina layer, made September 25, 2019): the same build,
  checked against English Wikipedia's 2019 table (Law and Justice 8,051,935 votes, 18,470,710 valid;
  seats PiS 235, KO 134, the Left 49, Polish Coalition 30, Konfederacja 11, German Minority 1). The
  Left ran on SLD's committee and the Polish Coalition ("KP", the page's infobox) on PSL's: coded as
  the names they campaigned under ("lewica", "kp", PSL's green); minor lists by English Wikipedia's
  names (Effective, Action of Disappointed Retirees and Pensioners, Right Wing of the Republic).
  Six stations abroad without figures (district 19: PKW's district total). Presets only where every
  list of theirs stood (the 2023 ones need Third Way). Not yet: MP photos.
- Sejm and Senate, 2023 against 2019 (December 20, 2026; web/js/pl/compare.js, any race of lists):
  Shift (Winner | Margin | Shift, #color=shift, arrows as the president's) compares two sides, the
  change in their margin: the two largest blocks on the map where a coalition is set (the Senate Pact
  against PiS), with every list alone the race's camps (race().shiftSides: the Sejm's democratic
  opposition against the right, the Senate's pact parties against PiS); or one list's share, picked in
  the legend's Compare menu (#compare=pis; gains in its color, losses grey). The owner chose both
  (December 20, 2026). A list is compared with itself; Third Way with the Polish Coalition (PREDECESSOR:
  PSL's committee in both, PKW's committee names and English Wikipedia; the owner's decision), noted in
  the legend; the Senate Pact with the 2019 pact (race().votesIn: the earlier pact's candidates go with a
  block that has the whole pact of the year in view); independents taken out one by one compare with no
  one. Flips (striped on Winner, any block; a Senate district by its seat, Sejm districts keep their
  seat dots): a place whose first block was another one in 2019, the blocks being those on the map now
  ("Flipped to KO since 2019"; Third Way after the Polish Coalition is a hold). History card: the place
  in each election, its first block and lead (a Senate district its winner), the bars the two sides'
  margin or the one list's share. Every place keeps its code in both years (checked); borders moved
  in a few gminas (19 by more than 100 ha on the map's borders; BORDERS_NOTE). In 2019 Shift gives way
  to Margin.
  The Sejm's seat map (December 20, 2026, the owner: off by default, to try out): a "Since 2019" toggle in
  its legend (#changes=on) rings each block's seats gained since 2019 (the last of its dots; net, as each
  election shares a district's seats out anew) and stripes a district's tint where another block had the
  most seats in 2019; the district's hover box always says "Since 2019: KO +1, TD +1, PiS −1, Left −1".
  Seat dots bigger (December 20-21, 2026, the owner: too small): 1.6 times from 900 px (1.9 crowded
  Silesia: lines could not leave Katowice), 75% on phones (55% before; dotSize in pl/map.js). No lone dots
  (the owner's rule): a list's dots break onto the next row only when two or more go there and two or more
  stay, and no last row of one dot (lone); rows of one length first, else rows a dot longer or shorter
  (rowsOf); a group that only fits its district with a lone dot is moved out instead. The rows follow the
  district's shape (December 21, 2026): from two columns fewer to two more than the usual 1.6 : 1, the most
  room for a box of those proportions (innerPoint). Placed once for the whole-country map at its size on
  screen (again when that size changes: ResizeObserver), never while zooming (the owner: slow on a slower
  computer). A group moved out sits on a bordered card (no fill) inside the map's frame, off the map nearby
  where there is room; its line starts inside its district (a third of the way back from the border, or
  any spot there clear of other dots) and keeps 8 px from every group and 14 from every other line, less
  where there is no room, but never runs under a group or crosses a line; where a district is walled in
  by its neighbors' dots, they step aside inside their own districts (placeAll).
- Borders: PRG's 2025 archive (the state at the end of 2025: legal borders as of January 1, 2025,
  with survey corrections; the six towns of 2026 are not in it). Warsaw from PRG's registry units.
- Water (decided November 13, 2026): PRG's gminas include the internal sea waters (Szczecin and
  Vistula lagoons, Puck Bay, the inner Gulf of Gdańsk) and lakes. The map cuts out the internal sea
  waters with PRG's own polygon (W03_Morskie_wody_wewnetrzne, read out of the 730 MB special
  borders zip by pipeline/common/zip_members.py, ~700 KB) and drops the slivers this leaves (under
  2,000 m² or under 60 m wide). Natural Earth's coastline was tried and rejected: too coarse for the
  Hel Peninsula and the Vistula Spit. Inland lakes stay part of their gminas.
- Obwód (polling station) map: no official borders exist; Kraków publishes its own. Maybe later,
  drawn from PKW's border descriptions and PRG address points (a separate project). Dots map (dots per votes, maybe at the polling stations): maybe later, not a priority (December 11, 2026).

Later: certified 2026 results, Senate/House before 2020, Alaska by house district, Poland
(the page view; live for the 2027 parliamentary election), more countries.
