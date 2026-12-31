# Project overview

MANDATE is a single-player political career game. Build {{BUILD}}, dated {{DATE}}. Milestone: first playable.

**Implemented:** candidate creation, a mayoral campaign with a primary and general election, election night by precinct, winning and losing, a mayor's team with approvals, an inbox, a council that votes, projects on a map, budgets, storms, public opinion, news with causes, saves, export and offline play. Also the town, the metro, state office, governor, Congress and the run for president.

**Not implemented:** county government, the presidential term and world play, diplomacy, relationship maps and animated scenes. Label any concept for these as a future screen.

**How it is built:** TypeScript and React. A rules engine owns all changes. Screens read state and send commands. A screen cannot approve, spend or hire by itself, and visual work must keep it that way.

**Limits to respect:** no outside requests while playing, no web fonts from a server, no names, numbers, votes or labels painted into images. Olathe's boundary and roads are real. Its areas and precincts are illustrative and must stay labeled so.

Start with `16_CHATGPT_BRIEF.md`, then `14_VISUAL_PRIORITIES.md`.
