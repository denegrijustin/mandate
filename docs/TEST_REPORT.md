# Test report, 0.3.0

Run on December 30, 2026, on Linux with Node 22. Repeat with `npm run typecheck`, `npm test`, `npm run validate:data` and `npm run build && npm run test:e2e`.

## Passed

| Suite | Result |
|---|---|
| Type check | Clean |
| Data validation | 8 areas, 40 precincts, 19 roles, 16 decision templates, 19 sourced claims, 2 demonstration saves |
| Approvals, simulation, saves, regions and scenes | 74 of 74 |
| Live map | 39 of 39: travel and work, blocking, scouting, rivals between elections, truces, every moment and every answer, old and damaged saves, towns from Marfa to New York |
| Places, issues, search and standing help | 51 of 51: every 40th town built, six towns from Marfa to New York played 14 months from both starts, headline sorting, positions, old saves, damaged saves, reading and choosing headlines, a readable packed list for every state |
| Long careers | 4 of 4: four seeds, 26 years each, 104 simulated years |
| Browser flows | 23 of 23, including a live map run and scenes that load with no connection |

**Approvals.** Every role filled by autofill, time advanced, saved and reloaded: zero unapproved hires. Rejection, deferral, negotiation, expiry, withdrawal, stale terms, split contracts, delegation limits, emergencies and commands sent straight to the engine cannot get around authority or charge twice.

**Simulation.** The same seed and commands give the same result at any speed, and viewing a poll changes nothing. Budgets and population reconcile. Over 150 simulated election nights the projection desk made 68 calls and none was wrong.

**Start anywhere.** Tap the map, change town, search by name, read test headlines, take positions, campaign, reload. Two lists are downloaded, chosen by state only. When no list can be read, the game goes on with common concerns and says so.

**Browser flows.** Campaign to election night, partial hiring slate with reload, a council roll call, project to signature, export and import by file and by copied text, damaged import, hidden page, keyboard only, largest text, high contrast, and restarting with the server switched off. Layouts at 320×568, 393×852, 440×956, 852×393, 834×1194 and 1440×900.

## What it ran on

| Kind | Used |
|---|---|
| Browser | Chromium 159.0.8154.112 only |
| iPhone and iPad | Emulated screen size and touch in Chromium. Not a simulator, not a device |
| Real hardware | None |

## Balance of the live map

Sixty simulated first races each, with help switched on. The Politician level was won 58 times and Realism 52. The last version won 38 of 40 and 49 of 60. A player who does nothing still never wins. As mayor, a helped player averages about 68% approval after three years and one who ignores everything about 29%, from 12 careers each. The last version gave 62% and 39%.

## Not verified

- **How the sounds sound.** They are made in code and nobody has listened to them yet
- Whether the live map is fun for a person. Only simulated players and scripted taps have used it

- **The daily refresh.** It runs on GitHub after this version is merged, so it has not run there yet. The same builder made the packed lists here. Headlines were sampled by eye, not all checked
- How often headlines are sorted under the wrong subject with real news
- Real government rules, budgets or district lines for any town except Olathe
- Safari on any device, and installing to an iPhone Home Screen
- VoiceOver or any other screen reader in use. Labels and roles are present
- An installed copy updating itself to a newer version
- A native iOS project. None is included
- Recounts by petition, and offices other than mayor. They are not in this release

## Speed, measured with the processor slowed four times

Cold start 202 ms, advance one month 114 ms, open the map 201 ms, script memory 22 MB.
