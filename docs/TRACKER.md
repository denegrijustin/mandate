# Tracker

Version 0.1.0. Milestone 1, municipal foundation.

## Section 03 of the brief

| # | Item | State |
|---|---|---|
| 1 | Candidate, guided race or start in office, sourced rules | Works |
| 2 | Map with 8 areas and 10 measures for each | Works. Areas and precincts are illustrative |
| 3 | Campaign, debates, endorsements, rivals, election night | Works. Contribution limits are not modeled |
| 4 | Win, lose, concede, recover, run again, transition | Works |
| 5 | Pick one adviser, autofill the rest, partial approval, reload | Works and tested |
| 6 | Chief of staff briefing with an acting officer | Works |
| 7 | Project terms, council vote, building, debt, results | Works. Three project types with three sites each |
| 8 | Storm, readiness, response, emergency money | Works |
| 9 | Budgets, re-election, higher office, export | Works. Council and Kansas House are light: votes and reputation, no staff |
| 10 | Package and visual handoff | Works |

## Known gaps in this milestone

- Staff: no training, mentoring, transfers, investigations or relationship map. Interim, raise, dismiss, resign and inner circle work.
- Delegation covers routine Mayor's Office spending only. Limits cover amount, 90-day total, risk and end date.
- Inbox has no "schedule a meeting" on every item. Council meetings, second opinions, send back, counteroffers and salary offers work.
- Personal life is energy, stress and savings.
- Career ending shows a biography and record, but no before-and-after map.
- One hazard family: severe storms, tornadoes and flooding.
- A tie is settled by lot and a recount triggers at half a percent. Both are simplified.

## Next: start anywhere

JD's direction, December 29, 2026: click anywhere on a US map, choose a party, and campaign for local office on the real issues people there raise, with a view of what you could do about each. One search when the career starts covers local, state and federal issues. State and federal issues arrive as the career rises.

1. Move Olathe's areas, rules, issues and party setting behind one `Place` contract. Nothing in the engine should name Olathe.
2. National map with counties and cities, packaged for offline use.
3. Search adapter. Runs once, shows its sources, saves results in the career, falls back to packaged issues when offline.
4. Local government rules by state, with provisional labels where they are not verified.

## After that

Metro government and sports authorities, state, national, world, then longevity and release, in the order of section 21.

## Feasibility of the start-of-career issue search

One search at the start, for local, state and federal issues, saved with its sources into the career. Play continues offline from the saved results.

- Wikipedia documents anonymous browser requests, so place background can be fetched directly.
- News feeds generally refuse requests made by a page on another site. They need a small relay on the game's own address. The Cloudflare worker already in this repository could do that once hosting is approved.
- GDELT's news search is free, but whether it accepts browser requests has not been confirmed. Test it before relying on it.
- Without a connection or relay, use a bundled set of common issues by type of place, labeled as general rather than current.
- No search result becomes a claim about a real person. Issues are shown with their source link and date.
