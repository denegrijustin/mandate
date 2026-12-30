# Visual integration guide

Built from revision `{{REV}}`, save version {{SCHEMA}}, data {{DATA}}.

| You change | Put it in |
|---|---|
| Portrait or scene | `static/art/<asset id>.webp`, then `src` for that ID in `src/assets/registry.tsx`. For a scene, overwrite the interim file, then remove `interim`. `SPOTS` in the same file decides which picture each town, state or subject gets |
| Navigation icon | path data in `ICON`, same file |
| App icon | `static/icon-512.png` and `static/icon-180.png` |
| Colors, type, spacing, motion | values in `src/tokens.css`. The owner chose a blend of three looks by screen: `hall` (City Hall), `ops` (Situation Room) and `desk` (Election Desk). Change a color in each look that uses it |
| Layout | `src/styles.css` |
| A component | same file and same exported properties |

**Formats:** WebP or AVIF for paintings, SVG for icons, PNG for the app icon. Fonts must be licensed for embedding, WOFF2, stored in `static/fonts/`, and under 120 KB in total.

**Do not send:** anything under `src/engine`, `src/data` or `src/app`. If a design needs a new value from the engine, list it as a request.

**Install and check:**

```
npm ci
npm run build
npm run validate:data
npm test
npm run test:e2e
npm run handoff
```

**Undo:** the merge is one commit, so `git revert <commit>` restores the earlier look. Saves are not affected by visual changes.

**Return:** `MANDATE_VISUAL_PACKAGE_<version>.zip` with files at the paths above, an updated `03_ASSET_MANIFEST.json`, licenses, measured sizes, previews, the revision above, and a list of anything missing.
