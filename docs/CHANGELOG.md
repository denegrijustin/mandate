# Release notes

## Next, easier to play

- A new start step asks what the game should handle for you: campaign weeks, ads and polls, debates, hiring suggestions, small routine spending, council votes and the first storm response. Change it later in settings
- Office opens with today's decisions, most pressing first, each one tap from its full view. Other tabs show a line with the count and the top one
- Hiring, budgets, city decisions and storm repair money wait for you unless you turn on automation for them, one switch each. "Handle the routine work" leaves these four off
- Decisions made for you wait a few days first, so you can step in. Choose whether to be shown each one, and look back at what was chosen
- New game and restart buttons in settings. Both save your current career first
- Choose how much campaign money you start with, from a shoestring to a war chest
- Rivals are a little weaker at Civic and Politician, and "Suggest a week for me" gives better plans
- Saves from earlier versions open with all help off

## 0.2.1, real headlines

- Fixed: careers started without real issues, because the live news index refused or timed out. The game now reads daily headline lists made from GDELT's open data
- A town with little news of its own borrows stories from its county and closest towns, and says so
- The search takes about a second instead of twenty, and works offline from a packed copy

## 0.2.0, start anywhere

- Tap anywhere on a US map, or search by name, to run for mayor in any of 13,071 towns
- One look at the news at the start for the town, its state and the country, saved with the career. Headlines link to their publishers. It can be skipped
- 38 subjects, each with what you can and cannot do and three answers with costs, supporters and critics
- Up to four positions per campaign, positions for rivals, and a cost for changing your mind
- Party now moves some votes in city races, by local lean
- State subjects arrive after a few months in office and national ones later, as decisions with their headlines
- Budgets, salaries, projects, storms and rules of thumb scale from towns of 1,000 to New York
- Saves from 0.1.0 still open and stay in Olathe

## 0.2.0, artwork

- Eleven illustrated Olathe scenes: campaign headquarters, mayor's office, diner, council chamber, canvass, debate, storm shelter, election night, transit, rail crossing and market
- 25 more scenes for state, federal and stadium play, cataloged in `src/data/scenes.json` and kept out of the build until those screens exist
- Scenes are tied to a place, so Olathe pictures never appear for another town
- 412 illustrative regional profiles across 50 states, with an exact lookup that never guesses

## 0.1.0, first playable release

- Olathe career from June 2027, or a start as mayor in January 2028
- Six backgrounds, four difficulty levels, repeatable world seeds
- Weekly campaign plans, ads, polls, debates, endorsements, a primary and a counted election night
- Eight advisory roles plus campaign staff, with interviews, comparison, salary offers and batch approval
- Projects, budgets, storms, 16 kinds of decisions, a seven-vote council with reasons for each vote
- "Why did this happen?" on news, opinion and projects
- Three rotating autosaves, manual saves, export and import by file or by copied text, offline play
- Web copy served by the Cloudflare worker at /mandate/
- Two demonstration saves under Load or import
