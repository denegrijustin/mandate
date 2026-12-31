# Saves, upgrades and recovery

- **Autosave** runs shortly after each change and when the page is hidden. The last three copies rotate. A career with permanent choices keeps one.
- **Daily challenge.** Each day's game has its own save, apart from careers. The three newest are kept, and there are no manual saves.
- **Manual saves** stay until you delete them. **Export** writes a JSON file you can import on another device.
- **Closing the game never advances time.**

Every file carries the game version, data version, save version, seed and a checksum. Import treats it as data only. It refuses damaged, edited, newer or malformed files and any save whose money does not add up.

**Damaged save.** Continue skips it and opens the newest good copy, and tells you.

**Full device.** The game shows a warning that stays up. The last good save is left alone. Export, then delete old saves.

**Upgrades.** An older save is upgraded one version at a time when you load it. The original is kept first, labeled "Before update". To go back, export that copy and open it in the older release.

**Adding a version.** Raise `SCHEMA` in `src/engine/world.ts`, add a step to `MIGRATIONS` in `src/engine/save.ts`, and add a test beside "upgrades a version 1 save".
