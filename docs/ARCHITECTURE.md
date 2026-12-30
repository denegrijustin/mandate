# Architecture

**One state, one door.** The whole game is a plain `GameState` object. `run(state, command, actor)` in `src/engine/engine.ts` is the only way to change it. It works on a copy and returns the copy only when every check passes, so a failed command changes nothing. Screens read state and send commands. They cannot edit money, votes, hires or history.

**Deterministic.** Random numbers come from named streams whose positions live in the state (`rng.ts`). Estimates, forecasts and projections use separate `peek` functions that never move a stream, so opening a chart cannot change the future. Tests compare day-by-day play with one long jump.

**Approvals** (`proposals.ts`, `authority.ts`). Every discretionary act is a proposal with a revision and a fingerprint of its terms. Approval is tied to that exact pair.

1. `permit()` checks the legal power of your current office. Unknown means no.
2. `approve()` accepts only the player, only an open request, only the current revision.
3. Items that need the council wait for a roll call. Four yes votes of seven.
4. `execute()` checks approval, terms, authority, vote, money and availability again, then commits once under a key that cannot be reused.
5. `delegated()` lets staff act only on routine Mayor's Office spending, inside limits you set. Repeat payments to one vendor count together, so splitting a contract does not help.

**Money** is whole dollars. Each balance must equal its opening figure plus its ledger, and a save that does not add up is refused.

## Layout

| Path | Holds |
|---|---|
| `src/engine/` | Rules. No browser code. Runs in Node |
| `src/engine/content/` | Roles, projects, events, names, facts with sources |
| `src/data/` | Map geometry |
| `src/app/` | Store, device storage, offline worker |
| `src/ui/`, `src/assets/`, `src/tokens.css` | Screens, controls, map, charts, replaceable art, tokens |
| `tools/` | Server, simulation, data checks, demos, handoff, release |
| `tests/` | Engine tests and browser tests |

## Where this departs from the brief

| Brief preferred | Used | Why |
|---|---|---|
| MapLibre GL JS | SVG map in `MapView.tsx` | One city is 187 KB of geometry. SVG gives keyboard and screen reader access to each area and no tile service. A state or national map will need a tile renderer. Area IDs do not depend on the renderer. |
| Web Worker | Engine on the main thread | Measured cost of a simulated month is in the performance budget. Move it when a jump costs more than 100 ms on a phone. The engine is already free of browser code. |
| Chart library | Small SVG charts | Three chart types. Saves a large download. |
| PWA plugin | `src/app/sw-template.js`, about 15 lines | The build lists exact files and versions the cache. Saves live in IndexedDB and are never touched by an update. |
| Capacitor | Not added | It cannot be built or checked without a Mac. See `INSTALL_IPHONE.md`. |
