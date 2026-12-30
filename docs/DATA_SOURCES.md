# Data sources and licenses

| Data | Source | License | Changes made |
|---|---|---|---|
| City limits, roads, rail, water, parks, schools, hospitals | Overture Maps Foundation release 2026-12-16.0, from OpenStreetMap | ODbL 1.0. Credit: © OpenStreetMap contributors, Overture Maps Foundation. | Clipped to Olathe, simplified to about 10 m, rounded to 5 decimals. Scripts: `tools/geo/` |
| 8 areas, 4 wards, 40 precincts | Made for the game | ODbL, as part of the same database | Cut along real section-line roads. **Not** official wards or precincts |
| City government, elections, budget, census figures | Listed one by one in the game under "What is real here" and in `src/engine/content/scenario.ts` | Public facts, cited | None |
| Neighborhood conditions, voter groups, turnout, department splits | Estimated for the game | Project license | Labeled as estimates |
| Scene pictures: `static/art/`, `art/concepts/` | Generated illustrations supplied by the project owner, December 2026 | Supplied for this project. The package states no separate license | Cut from six boards by `tools/art/cut_scenes.py`. Reference numbers cropped off. Fictionalized, not records of real buildings |
| 412 regional profiles: `src/data/regions.json` | Supplied with the artwork | Same | Reformatted only. Illustrative. Not checked place by place. No coordinates, boundaries or office rules, and issues are samples |
| People, companies, outlets, council members, adviser roles | Fictional | Project license | Names are drawn from lists. Any match to a real person is a coincidence |

ODbL requires that anyone who receives the map data keeps the credit and can get the derived data under the same license. Both JSON files are in this repository.

Olathe's real mayor has no paid personal staff. The Mayor's Office team is a fictional pilot program and the game says so.
