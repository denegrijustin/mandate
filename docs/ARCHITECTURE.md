# Architecture

**One state, one door.** The whole game is a plain `GameState` object. `run(state, command, actor)` in `src/engine/engine.ts` is the only way to change it. It works on a copy and returns the copy only when every check passes, so a failed command changes nothing. Screens read state and send commands. They cannot edit money, votes, hires or history.

**Deterministic.** Random numbers come from named streams whose positions live in the state (`rng.ts`). Estimates, forecasts and projections use separate `peek` functions that never move a stream, so opening a chart cannot change the future. Tests compare day-by-day play with one long jump.

**Approvals** (`proposals.ts`, `authority.ts`). Every discretionary act is a proposal with a revision and a fingerprint of its terms. Approval is tied to that exact pair.

1. `permit()` checks the legal power of your current office. Unknown means no.
2. `approve()` accepts only the player, only an open request, only the current revision.
3. Items that need the council wait for a roll call. Four yes votes of seven.
4. `execute()` checks approval, terms, authority, vote, money and availability again, then commits once under a key that cannot be reused.
5. `delegated()` lets staff act only on routine Mayor's Office spending, inside limits you set. Repeat payments to one vendor count together, so splitting a contract does not help.

**Standing help** (`assist.ts`). Thirteen switches, all off unless the player picks them. Helpers run inside the daily tick and call the same functions as the player's own commands. The nine routine helpers never approve a proposal. The other four (`answer`, `hire`, `budget`, `repairs`) are standing approvals the player opts into one at a time. `coveredBy()` in `authority.ts` decides what they reach, `autoDay()` gives the player a few days first, and the approval goes through the same `execute()` checks. If the switch goes off or the item is reserved before then, it returns to the player. Routine spending goes through `delegated()` like any other policy. Taking over a task by hand switches its helper off.

**Live map** (`field.ts`, `content/moments.ts`, `ui/LiveMap.tsx`). `state.field` holds the pieces, the rival, open moments and `ground`, a public tug of war from -1 to 1 in each area. Pieces move once a day in `dailyField()`, before campaign stops. Rivals move on Mondays: candidates in `campaign.ts`, the between-elections rival in `field.ts`. Both choose their next stop a week ahead, which is what scouting reveals. Ground adds at most 0.3 to a voter's preference, so it can tip a close race and not decide one. Moments are data, like event templates. The screen slows the clock while one is open. The engine only counts days. Random draws use their own `field` and `moments` streams.

**Goals, abilities and the daily challenge** (`goals.ts`, `powers.ts`, `daily.ts`, `ui/screens/Goals.tsx`, `ui/screens/Daily.tsx`, `app/daily.ts`). `state.goals` holds this month's list and is checked after every command and every day. A goal reads only numbers the player can already see. `state.powers` holds clout, every office held and when each ability was last used. To add an office, add its ID and rows to `POWERS`, and list it in the goal templates that suit it. A daily challenge is an ordinary career built from a date by `createDaily`. The page passes the date in, because the engine never reads a clock. Scores live in the browser's local storage and are never sent.

**Metro** (`metro.ts`, `stadium.ts`, `content/metro.ts`, `ui/MetroMap.tsx`, `ui/screens/Metro.tsx`). `state.metro` holds neighbors, trips, employers, the regional agenda, agreements and the stadium. Olathe's neighbors are packaged in `metro-kc.json`. For any other town the page picks them with `metro-pick.ts` and passes them in, and a save from before 0.4.0 gets them once through `metro.survey`. Trips use the same pieces as the city map, with the order `away`. Anything that costs money is a proposal of kind `metro`: you sign, the council votes, then `executeMetro()` runs. An offer's money is held in the capital account and returned if the employer goes elsewhere. The player sees rough bids, and exact ones for 42 days after reading a city's plans. Random draws use the `metro` stream.

**Today's decisions** (`today.ts`) is a ranked, read-only view of what is waiting. It holds no state of its own.

**Money** is whole dollars. Each balance must equal its opening figure plus its ledger, and a save that does not add up is refused.

**Place** (`place.ts`). A save keeps a small seed for the chosen town: name, state, county, population, outline and neighbors. Areas, precincts, budget, prices and projects are worked out from it the same way every time. Olathe is the one hand-built place, used when the seed is null.

**Issues** (`agenda.ts`, `content/themes.ts`, `src/app/search.ts`, `tools/news/build.ts`). A daily job reads GDELT's open news files and writes one headline list per state, plus one for the country, to the `news-data` branch. When a career starts, the page downloads its state's list and the national one, or the packed copy in `static/news/` when offline. It picks the town's stories, then the county's, then nearby towns'. Results become plain data in the save. The engine never touches the network.

The live GDELT search API was tried first and dropped: it answers slowly, limits by address and resets connections, both from Cloudflare and from ordinary servers. Google and Bing news feeds work but their terms allow personal feed readers only.

**The town** (`town.ts`, `content/town.ts`, `ui/TownView.tsx`). `state.town` holds buildings by area and lot, orders, six moods, one open request and campaign promises. It is optional, like `state.story`, so the save version did not change. `dailyTown` runs once a day after the cast. `reaches` decides what an office opens: any office above mayor counts as a state office, so governor and Congress work without changes and can add their own tier. `hometown` is the lift a town gives in `startRace`. `tip`, `worth` and `residents` only read. `node tools/town.ts 8 0 3` compares careers with and without it.

**The living town** (`ui/town/`, `ui/TownView.tsx`, `ui/screens/Town.tsx`). It only reads the game. `scene.ts` turns a state into what you see: neglect, crowds, weather, season, damage. It is pure and tested. `build.tsx` turns a scene into a list of things to draw, `art.tsx` holds the shapes as JSX, and `paint.ts` flattens that JSX into paths and keeps a day and a night bitmap of each. `stage.tsx` runs the canvas: camera, traffic, people, light and rain. The same JSX still draws the small SVG pictures in menus. Buttons for screen readers and the keyboard sit over the canvas, one for each lot. With reduced motion the stage paints once per change. Scores move only a few points in a career, so `neglect` stretches each over the range careers really cover.

**The cast** (`cast.ts`, `content/cast.ts`, `content/opening.ts`). `state.story` holds three people, what they remember, `facts` (every scene seen and choice made, with its day) and the open scene. It is missing in daily challenges and added on the next day to older careers, so the save version did not change. Scenes are data: a `when` test, options with effects, and what each person remembers. `dailyCast` reacts to new history events, then opens at most one scene. The opening runs before the career exists. The same town, seed and name always give the same council, so `Opening.tsx` previews it, and `applyOpening` carries the three choices in. `node tools/pacing.ts 28` prints which scenes turn up each year.

**Company money** (`backers.ts`, `content/backers.ts`). `kindsHere` picks the industries for a town from region boxes and a pair for each state. `company` builds the same local names every time from the town's id, so saves hold only ids. A deal is an entry in `state.backers.deals`. When it falls due it becomes an ordinary decision with the template `deal:<id>`, so it goes through the same approval rules, and `personal()` in `authority.ts` keeps helpers away from it. `settleDecision` runs after every decision and budget, which is how other choices keep or break a promise. What follows a broken promise waits in `state.backers.fallout`.

**State office** (`capitol.ts`, `content/capitol.ts`, `ui/screens/Capitol.tsx`). `state.capitol` holds the seat, groups, bills, floor votes and the budget request. `view()` is the only source of how a group leans, and returns the reasons the screens show, so the count a player sees is the count the vote uses, plus a little chance. Everything moves in `dailyCapitol()`. Chamber facts live in `content/capitol.ts` by state.

**Governor** (`governor.ts`, `statemap.ts`, `content/governor.ts`, `ui/StateMap.tsx`, `ui/screens/Governor.tsx`). `state.gov` holds the state: its regions, the cabinet, budget, plan, bills, disaster and lawmakers. It is null until you first run for governor, and stays as a record after you leave, with `seated` false. A region is an ordinary `AreaState` whose id starts with `rg-`, so orders, opinion, moments and races work on it unchanged. `turf(s)` in `core.ts` says which areas you answer to, and `statewide(s)` in `field.ts` says which map your teams are on. `feel()` is the only source of how a group leans, as `view()` is for the statehouse. Everything moves in `dailyGov()`.

**State works** (`works.ts`, `content/works.ts`, `ui/screens/StateWorks.tsx`). `state.gov.works` holds what the governor builds, two sites a region, with this year's money and one open request. It uses the same `Building` shape and the same drawings as the town. Upkeep comes out of `bookNet()`, so it shows up when you write a budget. While you are governor the six town groups move opinion only in your own town, and they stop sending requests.

**Congress** (`congress.ts`, `content/congress.ts`, `ui/screens/Congress.tsx`). `state.congress` holds the seat, the district (a list of region ids), groups, bills, votes, the committee, the spending bill and federal projects. It reuses the regions in `state.gov`, which is why a run for Congress creates them. `wide(office)` means governor or Congress. `isHigh` also includes state legislators, so do not use it to pick a map. `feelUs()` is the only source of how a group leans. Everything moves in the daily step.

**The run for president** (`run.ts`, `nation.ts`, `content/run.ts`, `ui/NationMap.tsx`, `ui/screens/Run.tsx`). It is an ordinary `state.race` with office `president`, plus `state.run` for what only this race has: delegates, offices, ads, the running mate, debates, bargaining and the result. `state.run` stays as a record after the race. An area is a state, with an id that starts with `us-`. `freshNation()` is shared and never changed, so nothing about the country is stored in a save. `support()` is the truth and only votes may use it. Screens read `polls()`, which is wrong on purpose. Every ballot is cast in `openRunNight()` before anything is shown, so a call can never be wrong. `state.chiefs` holds presidents who won a race the player was in, and `president()` reads it first.

**The presidency** (`president.ts`, `world-stage.ts`, `content/president.ts`, `content/world.ts`, `ui/WorldMap.tsx`, `ui/screens/President.tsx`, `ui/screens/WorldStage.tsx`). `state.pres` holds the 51 states as ordinary areas, so `turf(s)` is the country and approval works as it does in town. It also holds groups in Congress, the cabinet, the court, the central bank, bills, orders, the budget, the storm, projects and `pres.world`. `takePres()` and `leavePres()` are the only ways in and out, called from `changeOffice`, a new career and the save upgrade. After leaving, `seated` is false and the record stays for the legacy. `feelPres()` is the only source of how a group leans on a bill, a budget, a deal or a mission. Any step in a crisis marked `force` needs `sure: true` in the command, and nothing in the game ever sends it for the player. Country ids are two letters. Leaders are always invented.

**State maps.** `tools/geo/build_state_maps.mjs` groups counties into regions and writes `counties.json` for the engine and one outline file per state for the screen. Regions and counties sit in the same order in both, and a test checks it.

**Quiet years** (`pace.ts`). `interrupt()` asks `canWait()` before it stops the clock. Held items sit in `state.pace.held` until the season review. Links that need an answer are never held. **Play clock** (`app/clock.ts`) is outside the save and the engine, so it cannot change a career.

**Real stories behind offers** (`content/stories.ts`). `bigStory` reads a headline and names the kind of project, or nothing. `findTies` keeps up to four, closest place first, and they are saved in `state.agenda.ties`. That field is optional, so the save version did not change. The news job uses the same function, so it keeps these headlines too.

## Layout

| Path | Holds |
|---|---|
| `src/engine/` | Rules. No browser code. Runs in Node |
| `src/engine/content/` | Roles, projects, events, names, facts with sources |
| `src/data/` | Olathe geometry. `us/` holds the national map, town list and outlines, loaded only when needed |
| `src/app/` | Store, device storage, offline worker |
| `src/ui/`, `src/assets/`, `src/tokens.css` | Screens, controls, map, charts, replaceable art, tokens |
| `tools/` | Server, simulation, data checks, demos, handoff, release |
| `tests/` | Engine tests and browser tests |

## Where this departs from the brief

| Brief preferred | Used | Why |
|---|---|---|
| MapLibre GL JS | SVG map in `MapView.tsx` | One city is 187 KB of geometry. SVG gives keyboard and screen reader access to each area and no tile service. The national map is 275 KB and also SVG, with a search box for people who cannot use it. A richer national map will need a tile renderer. Area IDs do not depend on the renderer. |
| Web Worker | Engine on the main thread | Measured cost of a simulated month is in the performance budget. Move it when a jump costs more than 100 ms on a phone. The engine is already free of browser code. |
| Chart library | Small SVG charts | Three chart types. Saves a large download. |
| PWA plugin | `src/app/sw-template.js`, about 15 lines | The build lists exact files and versions the cache. Saves live in IndexedDB and are never touched by an update. |
| Capacitor | Not added | It cannot be built or checked without a Mac. See `INSTALL_IPHONE.md`. |
