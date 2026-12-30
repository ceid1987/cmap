# Conflict Atlas

Interactive map of armed conflicts through time. Scroll a timeline and see who held what, who fought whom, and why. The main map covers the Middle East and North Africa year by year from 1900, compiled from data. Zoom in far enough and a detail map takes over where one exists: Lebanon, 1975 to 1990, town by town. The goal is every conflict, worldwide, across periods and levels of detail, driven by data instead of hand-written code. Personal educational project by Carl.

Read `docs/HANDOFF.md` before changing anything. `docs/ARCHITECTURE.md` is a proposal, not a decision: agree it with Carl first.

## Commands
- `npm install && npx playwright install chromium`
- `npm run dev`: serve the prototype on http://localhost:8080
- `npm test`: build, then smoke and PWA tests
- `npm run build`: copy `app/` to `dist/` and add the service worker. `npm run preview` also serves it on http://localhost:8081
- `npm run atlas`: check every region in `data/` and compile it
- `npm run icons`: redraw the app icons from the kit
- `pip install -r requirements.txt && npm run sources && npm run build:lebanon`: rebuild the Lebanon data into `build/` and compare it with `data/lebanon-1975-1990/`

## Layout
- `app/index.html`, `app/atlas.js`, `app/atlas.css`: the year by year map. `app/flow.js`: how colours flow when land changes hands, for both levels. `app/data/mena/cells.json` holds the provinces and `cells-fine.json` the same with sharper lines, loaded when zoomed in. `atlas.json` and `app/data/details/` are generated
- `data/mena/`: the facts behind it, described in `README.md`
- `app/lebanon/`: only a redirect, for old links
- `app/flags/`: flags. SVG files are from flag-icons (MIT) or drawn here, WebP files are from Wikimedia Commons and must be credited (`credits.html`, written by `pipeline/mena/build_flags.py`)
- `data/lebanon-1975-1990/`: a detail map: `conflict.json` (dates, battles, troops, movements, fronts), `control.csv` (one row per town, one column per date), `towns.json` (shapes, same order) and `ground.json` (roads, built-up areas). Sides are the ids of `data/mena/states.json`
- `app/data/mena/ground.json`: towns, roads, built-up areas. `battles.json` and `battles/` are generated and load when zoomed in
- `pipeline/`: scripts that build the map data
- `app/pwa/`: install prompt and app icons. `app/vendor/`: D3, TopoJSON and Inter, served locally so the app works offline
- `scripts/`: site build, service worker template, icon maker
- `icons/`: Carl's icon kit: 60 point icons, 7 status badges, 8 movement styles. `npm run kit` turns it into `app/kit/`, which is generated and not committed (`dev`, `build` and `test` run it)
- `docs/`: decisions, proposal, roadmap

## Rules
- Symbols are named by data: the `type` of a battle, deployment or movement is a file name from the kit. Pick a specific type only when the entry's own text supports it, otherwise use `battle`, `troops` or `base`.
- Keep the symbol credits in the app and in `icons/`: several licences require them.
- The site runs at `/cmap/` on GitHub Pages and must work offline: use relative URLs and no outside scripts, fonts or images.
- Every push to `main` deploys. The repository is public: do not commit the ignored reference images.
- Nothing about a specific conflict belongs in engine code. Sides, colours, dates, routes and labels are data.
- Every historical claim needs a source and a confidence level. Never invent a date, place, casualty figure or holder. If it is unknown, record it as unknown.
- No approval step per conflict (Carl, December 2026): a cited source is enough. Every conflict, control record and link must name one. Work on a branch, not on `main`.
- Regions are data. A folder in `data/` with a `region.json` is a region, and the map code must work for any of them: no names, dates, places or sides in `app/atlas.js`. A test checks this.
- Links between sides are in `relations.csv`: `backs` (the side gives the other money, arms or troops), `ally` or `opponent`, by year. Conflicts between two sides become opponent links by themselves. Check with `pipeline/mena/check_relations.py`.
- Keep neutral. Show disputed names, borders and claims as disputed.
- Panels have no box: a strong vignette darkens the map behind them, like the legend. Buttons are frosted glass (`--glass`, `--glass-on` in `app/atlas.css`).
- Every panel opened from another is a step on a route (`trail` in `app/atlas.js`). Open panels through `show()`, and call `leave()` before moving the map or the year for a new one, so that Back restores both. Going along a timeline (`'turn'`) replaces the step. The browser's Back follows the route, except inside a frame.
- Year by year map: tap selects a region, double tap the country, press and hold all land of the same holder. The panel offers the same three levels as buttons.
- Year by year map: land shows the flag of whoever holds it (state, colonial power, faction or militia) at 25% opacity. One flag covers each connected stretch of land with the same holder. A second copy appears only where the holder's land does not touch. A fainter flag is a protectorate, stripes mean contested, a plain colour means no flag is known. Never invent a flag. Detail maps follow the same rules.
- Level of detail follows the zoom, everywhere: countries and conflicts, then province names and the best known battles, then sharper lines, roads, towns and all battles. Once a conflict's battles show, its own icon goes. Thresholds are `NEARER`, `FINE` and `SHOWN` in `app/atlas.js`. Lebanon 1975 to 1990 also has a detail map with its own dates, troops and movements. A detail map is a folder in `data/` named under `details` in `region.json`. Outside its dates it shows the region's holders.
- What a conflict changed is never written by hand. `scripts/changes.mjs` matches changes of control with conflicts by article, sides, dates and place, and `outcomes.json` comes from the articles. When a match is wrong, fix the rule or the record behind it. Conflict rows show the change of the chosen year, the conflict's panel all of them. There is no separate list of land that changed hands (Carl, December 2026).
- Front lines are never drawn by hand. They come from town by town maps through `data/mena/zones.json` and `pipeline/mena/extents.py`. When one looks wrong, add a known town to `checkpoints.csv` and fix the rule, not the shape.
- `battles.json`, `fighting.json`, `extents.json`, `outcomes.json` and `sources.json` are made by scripts. Fix the script or `combatants.json`, not the file. Colour a massacre by its victims only when the article names them, never by who did it.
- A country's own flag stays on land another country occupies when `states.json` lists that country under `keepsFlag` (the Palestinian territories). Assad's Syria and the new Syria are two sides with their own flags.
- The panel of a conflict goes name, description, sides, timeline, then the rest (Carl, December 2026), and the panel of an event the same. While either is open, the bar at the bottom steps through the conflict's events by date. With no events listed it keeps the years.
- Navigation (Carl, December 2026): the words "N ongoing conflicts" rise and become the heading of the list, whose rows slide out under it. A panel opened from another comes in from the right, and Back is named after where it leads ("Ongoing conflicts - 2026"). The arrow of a panel, or pulling it down, hides it. A conflict then stays in focus (`watched()`, `tucked`): "Watching: name" at the top, its events in the bar, the symbols of other conflicts dimmed. The button at the top left returns to today with nothing in focus.
- First-time visitors get a tour of the controls (`TOUR` and `teach()` in `app/atlas.js`): the gestures, played on a place the data picks, then zoom, time, the list, a conflict, its events, watching and back to today. Doing a step or Next leads on. The ? button starts it again and links to the legend. A new control gets a step there.
- Land that changes hands flows (3.2 s, `app/flow.js`): along the movement arrows on a detail map, from the border or the side's seat on the region map. Going back in time plays it in reverse. Fast scrolling and reduced motion skip it.
- Flags are for land only. Icons use plain basic colours taken from the flags: half and half for two sides, the victims' colour for massacres, genocides and assassinations, the land's colour for more than two sides. Two sides never get the same colour.
- Check on a 390 px phone and on desktop. Respect reduced motion. Touch targets are at least 24 px, 44 px for main controls.
- Never use em dashes in text written for Carl or shown in the app.
