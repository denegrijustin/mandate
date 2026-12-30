# Tracker

Version 0.2.0. Milestones 1, municipal foundation, and 2, start anywhere.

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
| 9 | Budgets, re-election, higher office, export | Works. Council and state house are light: votes and reputation, no staff |
| 10 | Package and visual handoff | Works |

## Known gaps in this milestone

- Staff: no training, mentoring, transfers, investigations or relationship map. Interim, raise, dismiss, resign and inner circle work.
- Delegation covers routine Mayor's Office spending only. Limits cover amount, 90-day total, risk and end date.
- Inbox has no "schedule a meeting" on every item. Council meetings, second opinions, send back, counteroffers and salary offers work.
- Personal life is energy, stress and savings.
- Career ending shows a biography and record, but no before-and-after map.
- One hazard family: severe storms, tornadoes and flooding.
- A tie is settled by lot and a recount triggers at half a percent. Both are simplified.

## Milestone 2, start anywhere

JD's direction, December 29, 2026: click anywhere on a US map, choose a party, and campaign for local office on the real issues people there raise, with a view of what you could do about each. One search when the career starts covers local, state and federal issues, and the later ones arrive as the career grows.

| Item | State |
|---|---|
| Tap anywhere on the national map, or search by name | Works. 13,071 towns in 50 states and DC |
| Any town playable, sized to its population | Works. Areas, budget and conditions are estimates |
| One news search per career: town, state, country | Works against test answers. **Not yet confirmed against the live service** |
| Issues with headlines, what you can do, three answers each | Works. 38 subjects, sorted by keyword |
| Party pull, up to four positions, rival positions, flip penalty | Works. State lean is a rough estimate |
| State issues after about four months in office, national after about a year | Works |
| Relay at `/mandate/api/issues` | Works locally. Live answers need the deployed worker |

Known gaps

- Every town uses the same simplified government and a 2027 election. Real rules by state are not modeled.
- Roads, water and parks are drawn only in Olathe. Scene art exists only for Olathe.
- Unincorporated places without mapped limits are left out.
- Headlines are sorted by keyword, so some land under the wrong subject.
- State and national subjects are debates and votes in the statehouse, not a full state or national government.

## Next

Metro government and sports authorities, state, national, world, then longevity and release, in the order of section 21.
