# MANDATE

A single-player political career simulation. Tap anywhere on a US map and begin as an unknown resident of that town, campaigning on the issues people there raise. Olathe, Kansas is the most detailed place. This release covers city, metro, state office, governor, Congress, the run for president and the presidency itself. It opens on the night that made you run, and three people who were there stay with you for the whole career. Start at city hall, or skip straight to the statehouse, the governor’s office, Congress, a run for president or the Oval Office. Run for mayor, hire a team, sign or refuse what they bring you, negotiate projects, get through storms and budgets, and face voters again. In the State House or Senate, write bills, count votes and trade for them. As governor, name a cabinet, write the budget, veto bills and lead the state through disasters. In Congress, bring projects home, question witnesses, hold out on close votes and carry bills with your name on them. Then run for president: primaries, debates, a running mate and 538 electoral votes. Then serve: name a cabinet, pass a budget, sign or veto, send help into storms, and deal with eighteen real countries led by invented people. Win a second term, or leave and pick a place for your library.

Each day also brings a short challenge that starts the same for everyone.

It runs in a browser, saves on your device, and needs no account, service or connection after the first load.

## Play

Needs Node 22.18 or newer.

```
npm ci
npm start        # builds, then serves http://localhost:4173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm run build` | Type check and production build into `dist/` |
| `npm test` | Engine, approval, save and 104-simulated-year tests |
| `npm run test:e2e` | Plays the built game in Chromium (needs Playwright) |
| `npm run simulate -- 12 4` | Runs 4 careers of 12 years with no screen |
| `npm run validate:data` | Checks maps, roles, events, sources and demonstration saves |
| `npm run demo-saves` | Rebuilds the demonstration saves |
| `npm run handoff` | Builds `releases/MANDATE_VISUAL_HANDOFF.zip` |
| `npm run release` | Builds the playable and source archives |

## Read next

- [Architecture](docs/ARCHITECTURE.md), including where it departs from the brief
- [Tracker](docs/TRACKER.md): what works, what does not, what is next
- [Data sources and licenses](docs/DATA_SOURCES.md)
- [Put it on an iPhone](docs/INSTALL_IPHONE.md)
- [Saves, upgrades and recovery](docs/SAVES.md)
- [Test report](docs/TEST_REPORT.md)

## The web copy

A small Cloudflare Worker (`worker.js`, `wrangler.jsonc`) serves the game at elskatemm.com/mandate. `npm run deploy` builds the game and puts it live, and needs a signed-in Cloudflare account. `npx wrangler dev` runs the same thing locally at http://localhost:8787/mandate/. The game itself does not depend on it.
