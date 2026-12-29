# Conflict Atlas

An interactive, animated map of conflicts through time. The main map covers the Middle East and North Africa year by year, 1900 to today. A detailed map covers the Lebanese Civil War, 1975 to 1990.

Live site: https://ceid1987.github.io/cmap/

## Run it
1. `npm install && npx playwright install chromium`
2. `npm run dev`, then open http://localhost:8080
3. `npm test` runs all tests

`npm run preview` builds the site and serves it on http://localhost:8081 with offline support, as on the live site.

## The year by year map
Everything on it comes from `data/mena/`:
- `control.csv`: who held what, from when to when, with a source and a confidence level. Later lines win over earlier ones
- `conflicts.json`: the conflicts. `between` names two sides, `victims` names who suffered a massacre or similar, and neither means more than two sides
- `relations.csv`: who backed, joined or opposed whom, by year, with a source. `backs` means the first side gives the second money, arms or troops. A conflict with `between` counts as an opponent link and needs no line here
- `states.json`: countries, armed groups and other sides, with the flags they used over time. `seat` is where a side sits on the map, `base` the country an armed group belongs to, and `group` marks communities, which have no links
- `flags.json`: the basic colours of each flag, measured. `flag_credits.json`: where each Wikimedia flag comes from. `areas.json`: named groups of provinces. `region.json`: title, years and view

`npm run atlas` checks these files and builds the map data. `bash pipeline/mena/build_cells.sh` rebuilds the provinces from Natural Earth. `pipeline/mena/check_cliopatria.py` compares the control table with an independent dataset. `check_wikipedia.py`, `check_control.py` and `check_relations.py` compare the records with their Wikipedia articles and Wikidata.

To add another region, make a folder in `data/` with the same files. `region.json` holds its title, years, limits and first view. The map opens the region with the lowest `order`, and any other with `?region=` and its id.

To add a flag from Wikimedia Commons, put its file name in `pipeline/mena/flag_files.json`, then run `python3 -I pipeline/mena/fetch_flags.py` and `python3 pipeline/mena/build_flags.py`. The second also updates the credits page.

## Deploy
Every push to `main` runs the tests, then publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). This needs one setting: in the repository, Settings > Pages > Source must be "GitHub Actions".

Installed copies update themselves. The app looks for a new version when it opens or comes back to the front, then reloads. If you are already using the map, it shows a Refresh button instead. There is also a "Refresh app" button at the bottom of the date panel.

## App icon
The icon is made from `icons/svg/battle.svg`. To change it, run `npm run icons` after updating that file, or `npm run icons path/to/other.svg`.

## Map symbols
The map draws its symbols from `icons/`. To change one, replace its SVG under the same name and push. On your computer, restart `npm run dev` to see it.

To use another symbol on the map, set its file name as the `type` of a battle, deployment or movement, for example `siege`. For now this lives in two places that must match: `data/lebanon-1975-1990/conflict.json`, and the tables in `app/lebanon/index.html`.

Many symbols come from artists who must be credited. Keep `icons/README.md`, `icons/licenses/` and the credit line in the app's source list.

## Files that are not in this repository
This repository is public, so these stay on Carl's computer until their licences are checked (see the source list in `docs/HANDOFF.md`):
- `data/lebanon-1975-1990/reference-maps/`, needed only to rebuild the Lebanon data
- `docs/style-reference.jpg`

To add them later, remove their lines from `.gitignore`.
