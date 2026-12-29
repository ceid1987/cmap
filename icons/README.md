# Historical conflict map — SVG icon kit
60 point icons (56 new, four existing), seven status badges and eight movement styles (three new, five existing). The original four markers and five movement samples are byte-for-byte unchanged. Six approved samples are also unchanged.
## Usage
- Point markers: `svg/name.svg`, 64 × 64 viewBox. Badges: `badges/name.svg`, 24 × 24 viewBox. Movements: `movements/name.svg`, 170 × 64 viewBox; arrowheads and marker definitions are included.
- Set the outer icon colour with CSS `color` on inline SVG or an inline `<svg><use href="sprite.svg#ic-armour"/></svg>` wrapper. Standalone files include a default colour; an SVG loaded as an HTML image cannot inherit the wrapper’s currentColor, so use inline SVG or the sprite for dynamic faction colours.
- Symbol IDs: `ic-[filename without extension]` for all 60 points, seven badges and eight movement samples. Use the badge viewBox for badge wrappers. For movement samples, the marker heads have their default colour; on real routes, set colour on the marker definition itself as well as on the path. See `movement-styles.json` for stroke, dash, head and crossbar settings.
- Icons use category silhouettes from the approved kit. The existing checkpoint is octagonal and kept unchanged. The combat burst uses the existing eight-point silhouette.
- Size proof: `preview.svg` / `preview.png` cover all point markers at 64, 32 and 24 px on charcoal and red, blue, green, orange and purple fields. Badges are shown at 24 and 12 px; movements at 170 px width.
## Point icons
| SVG name | Category | Meaning | Illustration credit / adaptation |
|---|---|---|---|
| `troops` | Forces | Military unit or troop concentration | Existing kit artwork |
| `armour` | Forces | Armoured formation or tank | [Pictogrammers · tank](https://github.com/Templarian/MaterialDesign/blob/master/svg/tank.svg) (Apache-2.0) |
| `artillery` | Forces | Field artillery | [Quoting / Game-icons.net · field-gun](https://raw.githubusercontent.com/game-icons/icons/master/quoting/field-gun.svg) (CC BY 3.0) |
| `air-force` | Forces | Military aircraft or aviation force | [UN OCHA · Airport-military](https://raw.githubusercontent.com/UN-OCHA/humanitarian-icons-2026-BDU/main/svg/Airport-military.svg) (CC0 1.0) |
| `navy` | Forces | Naval warship or maritime force | [Cathelineau / Game-icons.net · iron-hulled-warship](https://raw.githubusercontent.com/game-icons/icons/master/cathelineau/iron-hulled-warship.svg) (CC BY 3.0). Cropped steam and waves for side-profile vessel. |
| `militia` | Forces | Irregular armed formation | [Font Awesome Free 6.7.2 · person-rifle](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/person-rifle.svg) (CC BY 4.0) |
| `special-forces` | Forces | Special operations formation | [Pictogrammers · account](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/account.svg) (Apache-2.0); [Pictogrammers · safety-goggles](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/safety-goggles.svg) (Apache-2.0). Neutral figure with two-lens goggles. |
| `paratroopers` | Forces | Airborne troops | [Font Awesome Free 6.7.2 · person](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/person.svg) (CC BY 4.0); [Pictogrammers · parachute](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/parachute.svg) (Apache-2.0) |
| `peacekeepers` | Forces | Peacekeeping personnel | [Font Awesome Free 6.7.2 · dove](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/dove.svg) (CC BY 4.0); [Skoll / Game-icons.net · brodie-helmet](https://raw.githubusercontent.com/game-icons/icons/master/skoll/brodie-helmet.svg) (CC BY 3.0). No UN insignia. |
| `foreign-fighters` | Forces | Foreign combatants | [Font Awesome Free 6.7.2 · person](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/person.svg) (CC BY 4.0); [Pictogrammers · earth](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/earth.svg) (Apache-2.0) |
| `base` | Places | Military base | Existing kit artwork |
| `checkpoint` | Places | Road control checkpoint | Existing kit artwork |
| `headquarters` | Places | Command headquarters | [Font Awesome Free 6.7.2 · building-flag](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/building-flag.svg) (CC BY 4.0) |
| `bunker` | Places | Hardened low shelter | [Sbed / Game-icons.net · tombstone](https://raw.githubusercontent.com/game-icons/icons/master/sbed/tombstone.svg) (CC BY 3.0). Sourced dome silhouette re-proportioned and cut with a viewing slit. |
| `fortified-line` | Places | Defensive line or trench network | Original cartographic schematic. Original schematic zigzag trench. |
| `airbase` | Places | Military runway and airfield | [UN OCHA · Airport-military](https://raw.githubusercontent.com/UN-OCHA/humanitarian-icons-2026-BDU/main/svg/Airport-military.svg) (CC0 1.0) |
| `naval-base` | Places | Naval base or military port | [Pictogrammers · anchor](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/anchor.svg) (Apache-2.0) |
| `air-defence` | Places | Air-defence installation | [Delapouite / Game-icons.net · missile-launcher](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/missile-launcher.svg) (CC BY 3.0) |
| `nuclear-site` | Places | Nuclear facility | [Delapouite / Game-icons.net · nuclear-plant](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/nuclear-plant.svg) (CC BY 3.0); [Pictogrammers · atom](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/atom.svg) (Apache-2.0). Cropped a cooling tower and added a neutral atom symbol. |
| `refugee-camp` | Places | Refugee or internally displaced persons camp | [UN OCHA · Tent](https://raw.githubusercontent.com/UN-OCHA/humanitarian-icons-2026-BDU/main/svg/Tent.svg) (CC0 1.0) |
| `detention-camp` | Places | Detention facility | [Delapouite / Game-icons.net · window-bars](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/window-bars.svg) (CC BY 3.0) |
| `border-crossing` | Places | Controlled border crossing | [UN OCHA · Military-gate](https://raw.githubusercontent.com/UN-OCHA/humanitarian-icons-2026-BDU/main/svg/Military-gate.svg) (CC0 1.0). Barrier adapted into a gate between posts. |
| `supply-depot` | Places | Supply storage or depot | [Font Awesome Free 6.7.2 · boxes-stacked](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/boxes-stacked.svg) (CC BY 4.0) |
| `battle` | Combat | Battle or engagement | Existing kit artwork |
| `siege` | Combat | Siege or surrounding of a position | [Delapouite / Game-icons.net · tower-flag](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/tower-flag.svg) (CC BY 3.0); [Pictogrammers · arrow-down-bold](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/arrow-down-bold.svg) (Apache-2.0); [Pictogrammers · arrow-left-bold](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/arrow-left-bold.svg) (Apache-2.0); [Pictogrammers · arrow-right-bold](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/arrow-right-bold.svg) (Apache-2.0); [Pictogrammers · arrow-up-bold](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/arrow-up-bold.svg) (Apache-2.0) |
| `air-strike` | Combat | Aerial bombing or air strike | [Delapouite / Game-icons.net · falling-bomb](https://github.com/game-icons/icons/blob/master/delapouite/falling-bomb.svg) (CC BY 3.0) |
| `shelling` | Combat | Artillery shelling | [Quoting / Game-icons.net · artillery-shell](https://raw.githubusercontent.com/game-icons/icons/master/quoting/artillery-shell.svg) (CC BY 3.0); [UN OCHA · Attack](https://raw.githubusercontent.com/UN-OCHA/humanitarian-icons-2026-BDU/main/svg/Attack.svg) (CC0 1.0). Sourced artillery shell and impact with schematic arc. |
| `missile-strike` | Combat | Missile strike | [Lorc / Game-icons.net · rocket](https://raw.githubusercontent.com/game-icons/icons/master/lorc/rocket.svg) (CC BY 3.0) |
| `drone-strike` | Combat | Strike by unmanned aircraft | [Font Awesome Free 6.7.2 · arrow-down](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/arrow-down.svg) (CC BY 4.0); [Delapouite / Game-icons.net · delivery-drone](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/delivery-drone.svg) (CC BY 3.0). Removed cargo-grabber to retain aircraft silhouette. |
| `naval-battle` | Combat | Naval engagement | [Cathelineau / Game-icons.net · battleship](https://raw.githubusercontent.com/game-icons/icons/master/cathelineau/battleship.svg) (CC BY 3.0); [Lorc / Game-icons.net · water-splash](https://raw.githubusercontent.com/game-icons/icons/master/lorc/water-splash.svg) (CC BY 3.0) |
| `amphibious-landing` | Combat | Landing from the sea | [Delapouite / Game-icons.net · ship-bow](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/ship-bow.svg) (CC BY 3.0). Cropped boat bow plus a simple landing ramp and shoreline. |
| `ambush` | Combat | Ambush or concealed engagement | [Pictogrammers · crosshairs](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/crosshairs.svg) (Apache-2.0); [Pictogrammers · wall](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/wall.svg) (Apache-2.0). Crosshairs partly obscured by cover. |
| `bombing` | Combat | Bombing or explosive device incident | [Lorc / Game-icons.net · time-bomb](https://raw.githubusercontent.com/game-icons/icons/master/lorc/time-bomb.svg) (CC BY 3.0) |
| `chemical-attack` | Combat | Reported chemical attack | [Darkzaitzev / Game-icons.net · smoke-bomb](https://raw.githubusercontent.com/game-icons/icons/master/darkzaitzev/smoke-bomb.svg) (CC BY 3.0). Simplified canister and cloud silhouette, no graphic effects. |
| `nuclear-detonation` | Combat | Nuclear detonation | [Lorc / Game-icons.net · mushroom-cloud](https://raw.githubusercontent.com/game-icons/icons/master/lorc/mushroom-cloud.svg) (CC BY 3.0). Simplified mushroom cloud, no casualties shown. |
| `massacre` | Civilian harm | Mass killing or massacre (memorial candle) | [Pictogrammers · candle](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/candle.svg) (Apache-2.0) |
| `mass-grave` | Civilian harm | Reported mass burial site | [Sbed / Game-icons.net · tombstone](https://raw.githubusercontent.com/game-icons/icons/master/sbed/tombstone.svg) (CC BY 3.0). Blank, nonreligious ground markers. |
| `hostage-taking` | Civilian harm | Hostage-taking or abduction | [Delapouite / Game-icons.net · handcuffed](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/handcuffed.svg) (CC BY 3.0) |
| `displacement` | Civilian harm | Forced displacement of civilians | [Font Awesome Free 6.7.2 · person-walking-luggage](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/person-walking-luggage.svg) (CC BY 4.0); [Font Awesome Free 6.7.2 · person-walking](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/person-walking.svg) (CC BY 4.0) |
| `famine` | Civilian harm | Famine or severe food deprivation | [Pictogrammers · bowl](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/bowl.svg) (Apache-2.0). Empty bowl with a simple rim. |
| `assassination` | Politics | Assassination of an unspecified person | [Pictogrammers · target-account](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/target-account.svg) (Apache-2.0) |
| `coup` | Politics | Coup or overthrow of authority | [Pictogrammers · chair-rolling](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/chair-rolling.svg) (Apache-2.0) |
| `uprising` | Politics | Popular uprising | [Font Awesome Free 6.7.2 · hand-fist](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/hand-fist.svg) (CC BY 4.0) |
| `protest` | Politics | Demonstration or organized protest | [Font Awesome Free 6.7.2 · people-group](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/people-group.svg) (CC BY 4.0). Blank placards; no slogans or political emblems. |
| `crackdown` | Politics | Security crackdown or repression | [Lorc / Game-icons.net · riot-shield](https://raw.githubusercontent.com/game-icons/icons/master/lorc/riot-shield.svg) (CC BY 3.0); [Skoll / Game-icons.net · baton](https://raw.githubusercontent.com/game-icons/icons/master/skoll/baton.svg) (CC BY 3.0). Simplified sourced riot shield, removing surface damage and decorative detail; paired with sourced baton. |
| `ceasefire` | Politics | Ceasefire or stop gesture | [Font Awesome Free 6.7.2 · hand](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/hand.svg) (CC BY 4.0) |
| `peace-treaty` | Politics | Peace settlement or signed treaty | [Font Awesome Free 6.7.2 · file-signature](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/file-signature.svg) (CC BY 4.0) |
| `summit` | Politics | Diplomatic summit or formal talks | [Delapouite / Game-icons.net · round-table](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/round-table.svg) (CC BY 3.0) |
| `independence` | Politics | Independence or declaration of sovereignty | [Font Awesome Free 6.7.2 · flag](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/flag.svg) (CC BY 4.0); [Pictogrammers · arrow-up-bold](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/arrow-up-bold.svg) (Apache-2.0). Blank flag, not a national emblem. |
| `election` | Politics | Election or public vote | [Pictogrammers · vote](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/vote.svg) (Apache-2.0) |
| `annexation` | Politics | Territory incorporated into another area | [Pictogrammers · arrow-right-bold](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/arrow-right-bold.svg) (Apache-2.0). Abstract areas and a sourced directional arrow; not any real border. |
| `partition` | Politics | Territory divided into separate areas | Original cartographic schematic. Original schematic division of an abstract area. |
| `sanctions` | Politics | Economic or trade sanctions | Original cartographic schematic. Schematic barred cargo container. |
| `capital-city` | Infrastructure | National capital or seat of government | [Font Awesome Free 6.7.2 · landmark-dome](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/landmark-dome.svg) (CC BY 4.0) |
| `bridge` | Infrastructure | Bridge or river crossing | [UN OCHA · Bridge](https://raw.githubusercontent.com/UN-OCHA/humanitarian-icons-2026-BDU/main/svg/Bridge.svg) (CC0 1.0) |
| `dam` | Infrastructure | Dam or reservoir infrastructure | [Delapouite / Game-icons.net · dam](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/dam.svg) (CC BY 3.0) |
| `oil-gas-field` | Infrastructure | Oil or gas extraction field | [Delapouite / Game-icons.net · oil-rig](https://raw.githubusercontent.com/game-icons/icons/master/delapouite/oil-rig.svg) (CC BY 3.0) |
| `pipeline` | Infrastructure | Pipeline or main valve | [Pictogrammers · pipe-valve](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/pipe-valve.svg) (Apache-2.0) |
| `railway` | Infrastructure | Railway or train infrastructure | [Font Awesome Free 6.7.2 · train](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/train.svg) (CC BY 4.0) |
| `canal-strait` | Infrastructure | Navigable canal or strategic strait | [Font Awesome Free 6.7.2 · ship](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/ship.svg) (CC BY 4.0). Sourced vessel between two abstract banks. |

## Status badges
| SVG name | Meaning | Illustration credit |
|---|---|---|
| `destroyed` | Destroyed or rendered unusable | [Pictogrammers · close](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/close.svg) (Apache-2.0) |
| `captured` | Captured by another force | [Font Awesome Free 6.7.2 · flag](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/flag.svg) (CC BY 4.0) |
| `abandoned` | Abandoned or no longer occupied | Original dashed-ring schematic |
| `under-construction` | Under construction | [Pictogrammers · hook](https://raw.githubusercontent.com/Templarian/MaterialDesign/master/svg/hook.svg) (Apache-2.0) |
| `disputed` | Disputed control | [Font Awesome Free 6.7.2 · arrow-right](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/arrow-right.svg) (CC BY 4.0); [Font Awesome Free 6.7.2 · arrow-left](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/arrow-left.svg) (CC BY 4.0) |
| `unconfirmed` | Unconfirmed report | [Font Awesome Free 6.7.2 · question](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/question.svg) (CC BY 4.0) |
| `foreign-backed` | Backed by an external state or actor | [Font Awesome Free 6.7.2 · globe](https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.x/svgs/solid/globe.svg) (CC BY 4.0) |

## Movement styles
| SVG name | Meaning |
|---|---|
| `advance` | Confirmed advance |
| `retreat` | Withdrawal / retreat |
| `redeployment` | Non-combat movement |
| `planned` | Unconfirmed or intended movement |
| `rapid-advance` | Optional alternate advance marker |
| `refugee-flow` | Movement of displaced civilians |
| `supply-route` | Logistics or supply corridor |
| `evacuation` | Organized evacuation of civilians or personnel |

## Artwork and licensing
The illustrations are derived from the credited open artwork, not generated images. Changes include rescaling, recolouring, selective cropping, neutralising detail, and combining source paths with original schematic marks. A few entirely schematic designs (fortified line, partition, sanctions, abandoned, movement lines) were constructed as vector geometry.
The applicable original source licences remain in force. See the `licenses/` directory and the per-icon source credits above. For redistribute/attribution purposes, retain this README, source credits, and the accompanying licence notices. No source implies endorsement by its author, UN OCHA or any other organisation.
- [Pictogrammers Material Design Icons](https://pictogrammers.com/library/mdi/) — Apache License 2.0.
- [Font Awesome Free 6.7.2](https://fontawesome.com/license/free) — SVG icons CC BY 4.0.
- [Game-icons.net](https://game-icons.net/) — CC BY 3.0, credit individual contributing artists as listed above.
- [UN OCHA humanitarian icons](https://github.com/UN-OCHA/humanitarian-icons-2026-BDU) — CC0 1.0.
## Validation and limitations
All standalone point/badge files were parsed as XML, checked for their viewBox and supported paint values, and rendered at their target sizes; original files were compared byte-for-byte. Pictograms were sized to avoid the outer stroke, with optical centring based on silhouette clearances. Some fine detail inherited from the licensed illustrations is narrower than 2.8 viewBox units (for example fingers, some aircraft and atom details), and may soften at 24 px. The existing and approved icons retain their original geometry and stroke weights. Labels only appear on previews, not on the point, badge or movement artwork.
