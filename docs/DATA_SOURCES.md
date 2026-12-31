# Data sources and licenses

| Data | Source | License | Changes made |
|---|---|---|---|
| City limits, roads, rail, water, parks, schools, hospitals | Overture Maps Foundation release 2026-12-16.0, from OpenStreetMap | ODbL 1.0. Credit: © OpenStreetMap contributors, Overture Maps Foundation. | Clipped to Olathe, simplified to about 10 m, rounded to 5 decimals. Scripts: `tools/geo/` |
| 13,071 US towns: names, counties, limits (`src/data/us/`) | Overture Maps Foundation release 2026-12-16.0, from OpenStreetMap | ODbL 1.0. Same credit | Simplified and packed. Scripts: `tools/geo/build_us_places.py`, `tools/geo/build_us_map.mjs` |
| Town populations | Overture, and GeoNames where Overture has none or the two differ by more than double | ODbL 1.0; GeoNames CC BY 4.0. Credit: GeoNames | None |
| State and county lines | US Census Bureau, through the us-atlas package | Public domain; package ISC | Projected and simplified |
| Kansas City metro: `src/data/metro-kc.json` | The same Overture and GeoNames data as the towns, State lines from us-atlas | ODbL for outlines | Eleven cities named in the brief, copied from the town files by `tools/geo/build_metro.ts` |
| State borders: `src/data/us/borders.json` | US Census Bureau, through the us-atlas package | Public domain; package ISC | Shared borders only, packed by the same tool |
| Neighboring mayors, employers, regional council, football team and stadium | Fictional | Project license | The stadium story follows no real team or deal |
| Headlines: `static/news/` and the `news-data` branch | GDELT Project Global Knowledge Graph, open files | Free for any use with credit to the GDELT Project. Each headline belongs to its publisher and is shown as a link | Titles, links and dates only, last 60 days. Sorted to towns and subjects by `tools/news/build.ts`; crime, sports, weather alerts and reposts are filtered out by keyword |
| Areas, precincts, budgets and conditions outside Olathe | Made for the game from population and outline | ODbL for shapes | Labeled as illustrative or estimates |
| 8 areas, 4 wards, 40 precincts | Made for the game | ODbL, as part of the same database | Cut along real section-line roads. **Not** official wards or precincts |
| City government, elections, budget, census figures | Listed one by one in the game under "What is real here" and in `src/engine/content/scenario.ts` | Public facts, cited | None |
| State legislatures: seats, terms, minimum ages, term limits (`src/engine/content/capitol.ts`) | National Conference of State Legislatures, Ballotpedia and Wikipedia, read December 2026 | Public facts, cited | Term limits are treated as limits on total years. **To check again:** Senate election years in KS, MN, NM, SC and NJ, minimum ages in LA, MA, ND and WV, and term limits in AR, CA, LA and ND. Which half of a staggered Senate a town votes in is assigned by the game |
| Counties: names, lines (`src/data/us/counties.json`, `src/data/us/states/`) | US Census Bureau, through the us-atlas package | Public domain; package ISC | Projected, simplified and grouped into regions by `tools/geo/build_state_maps.mjs`. Regions are the game's own, not official districts |
| County populations | US Census Bureau county estimates, July 1, 2024, from the copy in `lukesteve03/OpenSourcePowerOutageScraper` | Public domain | None |
| County votes for president, 2024 | `tonmcg/US_County_Level_Election_Results_08-24`, compiled by Tony McGovern | MIT | Turned into a lead for one party. Alaska reports by other areas, so every borough shows the statewide figure. Connecticut's counties use the planning regions that match them best |
| Governors: election years, terms, limits, minimum ages, override votes (`src/engine/content/governor.ts`) | Ballotpedia, read December 2026 | Public facts, cited | Limits are simplified. **To check again:** which states sit in each override group. The counts match Ballotpedia, but some states were placed from general knowledge |
| State budget size, savings, service scores, disaster costs, cabinet members | Estimated from population, or fictional | Project license | Labeled in the game. The same six cabinet jobs are used everywhere |
| U.S. House seats by state (`src/engine/content/congress.ts`) | US Census Bureau 2020 apportionment, through [Ballotpedia](https://ballotpedia.org/Congressional_apportionment_after_the_2020_census), read December 2026 | Public facts, cited | Seats add up to 435. Districts in the game are its own groups of regions, not official lines |
| Senate classes, which seats vote in which year | [Ballotpedia](https://ballotpedia.org/Classes_of_United_States_Senators), read December 2026 | Public facts, cited | None |
| Electoral votes (`src/engine/content/run.ts`) | House seats above plus two, and three for the District of Columbia | Public facts | The game gives every state's votes to its winner. Maine and Nebraska really split theirs |
| When polls close | [270toWin](https://www.270towin.com/poll-closing-times), read December 2026 | Public facts, cited | The latest closing time in each state |
| Order of the primaries | [270toWin 2024 calendar](https://www.270towin.com/2024-presidential-election-calendar/), read December 2026 | Public facts, cited | Simplified into twelve nights shared by both parties. Future dates are the game's own |
| District of Columbia population and 2024 vote | Entered by hand from the 2020 census count and the 2024 result | Public facts | **To check again:** the exact lead. It does not affect any other state |
| World map: `src/data/world.json` | Natural Earth 1:110m countries, through the world-atlas 2.0.2 package | Public domain. The package is ISC | Projected, simplified and joined by `tools/geo/build_world_map.mjs`. Borders are as drawn there and take no side in any dispute |
| Countries, capitals, what they sell and how much they trade | Real countries. Trade and power are the game's own scale | Project license | Labeled in the game |
| Foreign leaders, cabinet, justices, the bank chair, crises | Fictional | Project license | Labeled in the game. Leaders are invented for every career |
| Federal budget totals and debt | Rounded to be close to recent federal figures | Public facts, simplified | **To check again:** the exact totals for each year |
| Candidates, running mates, polls, delegates for each state | Fictional, or the game's own scale | Project license | Labeled in the game |
| Groups in Congress, members, the president, party sizes, committees, bills, project costs | Fictional or estimated | Project license | Labeled in the game |
| Groups of lawmakers, leaders, governors, party sizes, bills | Fictional. Party sizes are estimated from each state's lean | Project license | Labeled in the game |
| Neighborhood conditions, voter groups, turnout, department splits | Estimated for the game | Project license | Labeled as estimates |
| Scene pictures: `static/art/`, `art/concepts/` | Generated illustrations supplied by the project owner, December 2026 | Supplied for this project. The package states no separate license | Cut from six boards by `tools/art/cut_scenes.py`. Reference numbers cropped off. Files named `scene.any.*` are closer crops of the Olathe scenes. Fictionalized, not records of real buildings |
| Mayor's office picture: `static/art/scene.any.mayor.webp` | AI-generated for the game and supplied by the project owner in the 0.2.0-r1 visual package, December 2026 | Supplied for this project. Its manifest states no third-party stock | None |
| Barlow Condensed font: `src/assets/fonts/` | The Barlow Project, through the @fontsource/barlow-condensed 6.0.2 package | SIL Open Font License 1.1, in `static/Barlow-OFL.txt` | None. Latin letters only |
| 412 regional profiles: `src/data/regions.json` | Supplied with the artwork | Same | Reformatted only. Illustrative. Not checked place by place. No coordinates, boundaries or office rules, and issues are samples |
| People, companies, outlets, council members, adviser roles | Fictional | Project license | Names are drawn from lists. Any match to a real person is a coincidence |

ODbL requires that anyone who receives the map data keeps the credit and can get the derived data under the same license. The map files are in this repository.

Olathe's real mayor has no paid personal staff. The Mayor's Office team is a fictional pilot program and the game says so.
