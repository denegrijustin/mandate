# Brief for Claude when visuals return

{{INTEGRATION}}

## Facts about this build

- This handoff came from revision `{{REV}}`, save version {{SCHEMA}}, data {{DATA}}.
- JD later lifted the privacy requirement for the game (December 29, 2026). Paid services and App Store submission still need JD's approval.

```
git fetch origin
git switch -c visuals/<package version>
git diff --stat {{REV}} -- src/ui src/assets src/tokens.css src/styles.css
npm ci
npm run build
npm run validate:data
npm test
npm run test:e2e
npm run handoff
npm run release
```
