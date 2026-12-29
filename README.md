# Conflict Atlas

An interactive, animated map of conflicts through time. The current prototype covers the Lebanese Civil War, 1975 to 1990.

Live site: https://ceid1987.github.io/cmap/

## Run it
1. `npm install && npx playwright install chromium`
2. `npm run dev`, then open http://localhost:8080
3. `npm test` runs the smoke and install tests

`npm run preview` builds the site and serves it on http://localhost:8081 with offline support, as on the live site.

## Deploy
Every push to `main` runs the tests, then publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). This needs one setting: in the repository, Settings > Pages > Source must be "GitHub Actions".

Installed copies update themselves: the new version downloads in the background and shows the next time the app opens.

## App icon
The icon is made from `icons/svg/battle.svg`. To change it, run `npm run icons` after updating that file, or `npm run icons path/to/other.svg`. The map itself has its symbols inside `app/index.html`, so new files in `icons/` do not change the map yet.

## Files that are not in this repository
This repository is public, so these stay on Carl's computer until their licences are checked (see the source list in `docs/HANDOFF.md`):
- `data/lebanon-1975-1990/reference-maps/`, needed only to rebuild the Lebanon data
- `docs/style-reference.jpg`

To add them later, remove their lines from `.gitignore`.
