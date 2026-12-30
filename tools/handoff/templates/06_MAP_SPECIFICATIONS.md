# Map specifications

**Source:** Overture Maps Foundation release 2026-12-16.0, using OpenStreetMap data. License ODbL 1.0. The line "© OpenStreetMap contributors, Overture Maps Foundation" must stay visible wherever a map appears.

**Real:** city limits, roads, rail, water, parks, schools, hospitals. **Illustrative:** areas, wards, precincts. Keep the on-screen label that says so.

**Projection:** longitude and latitude on a flat local grid, longitude scaled by the cosine of the middle latitude. Fine for one city. Do not redraw or trace boundaries.

| Area ID | Name | Ward |
|---|---|---|
{{AREAS}}

Precinct IDs are listed in the packaged data. IDs are stored in saves, so never rename them.

**Layers, bottom to top:** land, value fill or precinct fill, parks, water, streets (from zoom 2.4), rail, major roads, highways, city limit, area lines, schools and hospitals (from zoom 2.4), names, pins. Point names appear past zoom 4.

**Zoom:** 1 to 9, by pinch, wheel or buttons. Drag to pan.

**Interaction API:** `fill(areaId)`, `precinctFill(id)`, `note(areaId)`, `selected`, `onSelect(id)`, `pins`, `dark`, `short`, `label`.

**Styling:** value fills use five steps, `seq-1` to `seq-5`, light to dark. Every map has a legend and the Map tab has a table with the same values. Styling may change. Geometry, IDs and values may not.
