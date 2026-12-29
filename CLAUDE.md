# Conflict Atlas

Interactive map of armed conflicts through time. Scroll a timeline and see who held what, who fought whom, and why. Today it covers Lebanon, 1975 to 1990, as a hand-built prototype. The goal is every conflict, worldwide, across periods and levels of detail, driven by data instead of hand-written code. Personal educational project by Carl.

Read `docs/HANDOFF.md` before changing anything. `docs/ARCHITECTURE.md` is a proposal, not a decision: agree it with Carl first.

## Commands
- `npm install && npx playwright install chromium`
- `npm run dev`: serve the prototype on http://localhost:8080
- `npm test`: build, then smoke and PWA tests
- `npm run build`: copy `app/` to `dist/` and add the service worker. `npm run preview` also serves it on http://localhost:8081
- `npm run icons`: redraw the app icons from the kit
- `pip install -r requirements.txt && npm run sources && npm run build:lebanon`: rebuild the Lebanon data into `build/` and compare it with `app/`

## Layout
- `app/`: the working prototype. One HTML file plus `map.json` (localities and holders) and `base.json` (backdrop)
- `data/lebanon-1975-1990/`: the same content as clean data. `control.csv` has one row per locality and one column per date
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
- Keep neutral. Show disputed names, borders and claims as disputed. No national flags or party emblems.
- Land held by a country's own government is uncoloured. Colour means someone else holds it. Hatching means contested.
- Check on a 390 px phone and on desktop. Respect reduced motion. Touch targets are at least 24 px, 44 px for main controls.
- Never use em dashes in text written for Carl or shown in the app.
