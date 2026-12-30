# Handoff from the prototype

Built in a Claude chat on 29 December 2026. Live copy (private to Carl): https://claude.ai/artifact/KhkmhqjSbw7eZfa1Ysr2JF

## What Carl asked for, and what was agreed
**Scope**
- Started as a Middle East map, 1900 to 2026. First slice: Lebanon, with Syria, Israel and Palestine as context.
- Territory is drawn only inside Lebanon for now. Neighbours appear through their troops.
- It will become global: all conflicts, periods and levels of detail, as automated as possible.

**Look**
- Style reference: `docs/style-reference.jpg`. Charcoal land, near-black sea, fine grey lines. Not pitch black.
- Country borders are white, internal borders quieter. Font is Inter.
- Icons come from Carl's kit in `icons/`: 64 by 64 viewBox and `currentColor`. The complete kit arrived after the prototype. Status badges, and the crossbars of the supply route style, are not drawn on the map yet.

**Layout**
- The map fills the screen. At the bottom: previous button, slider with the date directly above it, next button.
- Top right: a small ? button that starts the tour of the controls again, as on a first visit. From there a link opens a transparent legend with a dark corner vignette. The legend lists only what is on the map at that date, and animates.
- Details open by tapping the map: bottom sheet on phones, side panel on desktop. An open panel follows the date when it changes.

**Animation**
- Colour changes flow. Invasions follow their line of attack. Home-grown factions spread from the centre of their territory. Withdrawals pull back the way they came.
- Fronts must look organic, never geometric. Colour travels from town to town, faster on main roads and slower across district borders. Elevation data was suggested as the next step.
- Going back in time plays the same movement in reverse.

## How the prototype works
- `app/index.html` holds everything: CSS, data, rendering, interaction. D3 projects the map. A canvas draws land and territory, and an SVG on top draws symbols, arrows and labels.
- In `map.json`, each locality has `n` (name), `d` (district) and `c`: ten side codes, one per date.
- `wave()` turns two dates into animation steps. `travel()` is a shortest-path search over neighbouring localities. `flood()` paints the result.
- The code is dense, with short names, and was built by stacked patches. Treat it as a reference for behaviour, not as a base to extend.

## What is hard-coded today
- Ten dates, 14 side codes with their colours and descriptions, and all text
- 37 battles, 16 movements, 73 deployment entries (many repeat from date to date)
- Which sides are fighting each other at each date (`FR`)
- Entry points and which sides count as outsiders (`HOME`, `OUTSIDE`, `ALLY`)
- Label positions, map bounds, city list
- Village-level corrections in `pipeline/lebanon/assign_control.py`

## How reliable the history is
| Date | Confidence | Basis |
|---|---|---|
| April 1975 | Low | No control map. Formal situation plus the PLO zone in the Arqoub |
| November 1976 | Medium | Wikimedia map, with West Beirut and Tripoli changed by hand |
| Late 1978 | Medium to low | Combination of the 1976 and 1983 maps |
| August 1982 | Medium | 1983 map, adjusted |
| Mid 1983 | Medium to high | Wikimedia map |
| March 1984 | Medium to low | 1983 map plus written accounts |
| June 1986 | Highest | CIA map 708029, traced by eye. It names communities, not militias, so militia names were added |
| December 1988 | Medium | 1986 map plus written accounts |
| Mid 1990 | Medium | Wikimedia map plus 1986 and 1988 |
| Late October 1990 | Medium | Mid 1990, with Aoun's area returned to the state |

**Not verified:** most battle dates and descriptions came from general knowledge and were not checked one by one. They are marked `"verified": false`. Active fronts and arrow routes are interpretations.

**Known gaps**
- One holder per place, though control was often shared. West Beirut in 1984 is the clearest case.
- Small enclaves are missing, such as Deir el-Qamar in 1983.
- Nothing between late 1978 and August 1982, including the 1981 battle of Zahle.
- Internal borders, roads and built-up areas are today's.
- Colouring Aoun's army in 1990 is a judgement call, since it was part of the national army.
- Battle, camp and headquarters symbols were chosen from the existing descriptions, not from new sources. They are as unverified as the entries themselves.

## Sources
- CIA map 708029, The Partition of Lebanon, June 1986: https://commons.wikimedia.org/wiki/File:The_partition_of_Lebanon.png
- 1976: https://commons.wikimedia.org/wiki/File:Civil_war_Lebanon_map_1976a.gif
- 1983: https://commons.wikimedia.org/wiki/File:Civil_war_Lebanon_map_1983a.gif
- 1990: https://commons.wikimedia.org/wiki/File:The_situation_in_Lebanon_1990.png
- Lebanon: A Country Study, Library of Congress: https://apps.dtic.mil/sti/pdfs/ADA214283.pdf
- MERIP primer, 1990: https://merip.org/1990/01/primer-lebanons-15-year-war-1975-1990/
- Syrian intervention, Wikipedia: https://en.wikipedia.org/wiki/Syrian_intervention_in_the_Lebanese_Civil_War
- Localities: OCHA boundaries (`cod-ab-lbn` on HDX), taken from https://github.com/Guille1799/lebanon-geo-dashboard
- Neighbours, roads, rivers, built-up areas: Natural Earth 10m, public domain

The files in `reference-maps/` are browser screenshots of those maps. The scripts depend on their exact pixel positions, so don't resize them.
