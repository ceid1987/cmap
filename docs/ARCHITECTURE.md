# Proposed architecture

## Decided so far
- Conflicts go live without separate approval. Each one must cite its source (December 2026).
- First region: Middle East and North Africa, 1900 to today, scrolled year by year.
- Data files in Git, no database. Plain HTML and JavaScript, static hosting.
- A year shows the situation on 31 December. Control is recorded per modern province, and split only where an old border needs it.
- Cliopatria is a check on the control table, not the map itself. It agrees on 95% of province-years, and is wrong or coarse in much of the rest.

The rest of this page is still a proposal.

Status: proposal for discussion. Nothing here is built.

## Principle
Store facts, derive everything else. A fact is "side X held place Y from date A to date B, according to source S, with confidence C". Snapshots, fronts, legends, colours, labels and animations are computed from facts.

## Data model
| Entity | Key fields |
|---|---|
| Place | id, names over time, geometry, valid from and to, parent, level of detail |
| Actor | id, names, type (state, militia, coalition, force), parent, valid from and to |
| Conflict | id, name, start, end, parts, places |
| Control | place, actor, from, to, kind (full, shared, contested, occupied), confidence, sources |
| Relation | actor A, actor B, kind (ally, backer, enemy, ceasefire), conflict, from, to, sources |
| Event | type, place or point, date with precision, actors and roles, description, sources |
| Movement | actor, path, type, from, to, precision, sources |
| Source | citation, link, licence, date accessed |

- Dates need precision ("1983-09-04", "1983", "circa"), and must allow years before 1 CE.
- Alliances belong to a conflict and a period. Two actors can be allies in one war and enemies in another.
- Sources can disagree. Keep conflicting claims and mark which one is shown.

## What can be derived
| Prototype, by hand | Engine, automatic |
|---|---|
| Ten fixed dates | Timeline stops from changes in control and major events |
| List of fighting pairs | Enemies in `Relation` whose areas touch, near recent battles |
| Colours | Assigned per view so neighbours stay distinct, stable for major actors |
| Legend, zone labels, city labels | From what is on screen, with collision handling |
| Entry points | From `Movement`, or the shared border with the actor's own country |
| Fortress or troop icon | From the event or deployment type |

## Scale
- Render with MapLibre GL and vector tiles, so only the visible area and period is loaded.
- Levels: world by country, country by province, conflict zone by district, detailed conflicts by locality.
- Keep the flowing fronts as a custom layer, limited to areas that change on screen. Add elevation for realistic resistance.
- Build data offline into static files (PMTiles, Parquet or JSON). No backend at first.

## Automation
1. Importers for structured datasets: CShapes for borders since 1886 (non-commercial licence), UCDP for conflicts since 1946 and located events since 1989, Correlates of War for earlier wars.
2. AI-assisted extraction from books, reports and maps, producing draft facts with a quoted source.
3. Automatic checks: valid geometry, no impossible overlaps, dates in order, every fact sourced, disagreements flagged.
4. Human review before a draft becomes published. The interface shows confidence.

**The hard limit:** no worldwide dataset of local control over time was found. Expect broad coverage at country level and real depth only for researched conflicts.

## Decisions to make with Carl
1. How far back at first: 1900, or earlier?
2. Data storage: files in Git, or a database such as PostGIS?
3. Next.js or a plain Vite app? He knows Next.js.
4. Second conflict to prove the engine is generic. It should differ a lot from Lebanon.
5. Who reviews AI-drafted facts, and what counts as enough evidence?
6. Will it ever be public or earn money? That decides which datasets are allowed.
