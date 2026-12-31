# Test report, 0.8.0

Run on December 31, 2026, on Linux with Node 22. Repeat with `npm run typecheck`, `npm test`, `npm run validate:data` and `npm run build && npm run test:e2e`.

## Passed

| Suite | Result |
|---|---|
| Type check | Clean |
| Data validation | 8 areas, 40 precincts, 19 roles, 16 decision templates, 19 sourced claims, 11 metro neighbors, 3 demonstration saves |
| Approvals, simulation, saves, regions and scenes | 74 of 74 |
| Company money | 42 of 42: real stories sorted and saved, companies in all 50 states and DC, every promise kept and broken, every consequence, helpers, higher office, old and damaged saves |
| Goals, abilities and daily challenge | 27 of 27: payouts, caps, trades, every ability, both kinds of challenge, every twist, old and damaged saves |
| Metro | 29 of 29: trips, offers, held money, council weights, broken promises, chair, stadium, seven kinds of town, old and damaged saves |
| Live map | 47 of 47: travel and work, blocking, scouting, rivals between elections, truces, every moment and every answer, old and damaged saves, towns from Marfa to New York |
| Places, issues, search and standing help | 51 of 51: every 40th town built, six towns from Marfa to New York played 14 months from both starts, headline sorting, positions, old saves, damaged saves, reading and choosing headlines, a readable packed list for every state |
| Long careers | 4 of 4: four seeds, 26 years each, 104 simulated years |
| State office, skips and quiet years | 17 of 17: every state's chambers, both starts, ages, term limits, bills, trades kept and broken, saves, old and damaged saves |
| Governor | 13 of 13: maps for 50 states, the race, ages, county count, cabinet, budget, plan, vetoes, owed signatures, disasters, a term with one chamber and with two, leaving office, changed saves |
| Browser flows | 33 of 33, including a governor's first spring on a phone and a desktop, a statewide race to election night, two statehouse runs, company money, goals, a daily challenge, a live map run, a metro run and scenes that load with no connection. The company money run used a random world and could fail by chance. It now uses a fixed one |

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

## Balance of governor

From scripted players only, at the Politician level, 12 races each in Kansas unless noted. Doing nothing was not tried here.

| Start | Republican | Democrat | Independent |
|---|---|---|---|
| Skipped straight to governor | 4 | 1 | not run |
| Came up through city hall and the statehouse | 7 | 4 | 4 |
| Already governor | 10 | 10 | 9 |

In Pennsylvania, skipping won 2 of 14 as a Republican and 5 of 14 as a Democrat, and an independent who had climbed won 1 of 12. The already-governor runs for the two parties came before the last small tuning.

In office, a player who bargains passed every plan and budget in 12 tries, and one who offers a random plan and never bargains passed none. Budgets that overspend always failed. How well a veto holds depends on the state. Vetoing everything for two years, a Democrat in Kansas was overridden 8 times in 75, one in Pennsylvania never, and one in West Virginia, where a simple majority is enough, 73 times in 75.

## Balance of state office and quiet years

From scripted players only. In four states and both parties, one who bargains turned 77% of bills into law, one who only files 2%.

A scripted campaigner who works steadily, 12 races each. Doing nothing never won.

| Race | Democrat | Republican | Independent |
|---|---|---|---|
| Kansas House | 12 | 5 | 0 |
| California House | 12 | 3 | 1 |
| North Carolina House | 10 | 8 | 2 |
| Kansas Senate | 1 | 8 | 0 |
| California Senate | 12 | 3 | 1 |
| North Carolina Senate | 3 | 8 | 2 |

These races start with a skip to state office. In Olathe the House district is the older north side and leans Democratic, while the Senate seat covers the whole city and leans Republican. Independents rarely win, and that may need tuning.

Quiet years cut a mayor's alerts between elections from 27.1 to 22.9 a game year and requests from 24.7 to 20.6, about a sixth each, over four careers of eight years. A state representative met 15.5 alerts a game year in quiet times. **No person has been timed**, so whether a level fits its target hours is unknown.

## Balance of company money

From scripted players only, 20 careers each at the Realism level with the helpers on. The first race was won 12 times without company money and 16 times with it. Everyone who won and took no money, or kept their word, was re-elected, by 34 and 31 points on average. Those who double-crossed every company won again in 12 of 16, by 14 points on average, and were offered about a third less money.

## Balance of goals and the daily challenge

From scripted players only. A mayor who lets the routine helpers play meets about 4 goals a year without trying. One who chases them meets about 27 and uses 17 abilities. After two years that added 3 points of approval, from ten careers each. Races at the Realism level went from 6 wins in 10 to 7 in 10. In 14 daily challenges, doing nothing scored 65 to 257, leaving it to the helpers 167 to 421, and playing for goals 396 to 857. Nine-week races score lower than 100-day games.

## Balance of the metro

Twenty-four simulated first races with help switched on, at the Politician level: 24 won. That run came before the last change to regional voting, which races do not use. Over eight careers of 1,000 days, a scripted mayor who visits, bids and lobbies won 27 of 60 employers and passed 44 of 55 ideas at the regional council. The incentive truce failed most often. In ten scripted stadium offers, the team turned down all five at a 25% public share and accepted all five at 32%. Five more at 36% were blocked, because the sports authority could not borrow that much. That edge is sharp and may need tuning after people play it.

## Balance of the live map, from 0.3.0

Sixty simulated first races each, with help switched on. The Politician level was won 58 times and Realism 52. The last version won 38 of 40 and 49 of 60. A player who does nothing still never wins. As mayor, a helped player averages about 68% approval after three years and one who ignores everything about 29%, from 12 careers each. The last version gave 62% and 39%.

## Not verified

- How long a term as governor takes a person, against the proposed 10 hours, and whether it is fun
- How long a year at the statehouse takes a person, and whether it is fun
- Some state facts, listed in `DATA_SOURCES.md`
- Whether goals and the daily challenge are fun, and whether 100 days fits in one sitting
- **How the sounds sound.** They are made in code and nobody has listened to them yet
- Whether the metro is fun, or its contests come at the right pace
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

Cold start 314 ms, advance one month 172 ms, open the map 227 ms, script memory 25 MB.
