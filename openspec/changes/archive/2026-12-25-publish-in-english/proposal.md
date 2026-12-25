## Why

Mind Sweeper is about to be published as an Obsidian community plugin. The community listing requires an English description, and people outside Japan must be able to read the manual, the specs and the code. Until now every document was written in Japanese.

## What Changes

- `README.md` becomes English. The Japanese manual stays as `README.ja.md`, and the two link to each other at the top.
- `AGENTS.md`, `docs/` and `openspec/specs/` become English. `openspec/changes/archive/` stays as written (a record of the past). New changes are written in English.
- The README states the network use precisely: the plugin sends nothing, and the only network access is loading an image or video that a note embeds by an `http(s)` address.
- The first release is desktop only: `isDesktopOnly: true` in `manifest.json`, and the README says so. Viewing and presenting on a tablet goes to `docs/backlog.md`.
- The `description` in `manifest.json` becomes English, in the form the community listing requires, and the lint check of its format is turned back on.
- The screenshots are retaken with a larger map (the author found the margin around the map too wide): `assets/screenshot.png` with an English sample note for the English README, and `assets/screenshot.ja.png` with the same Japanese sample note as before for the Japanese README.
- The behavior of the plugin does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `documentation`: the language of the documents, the Japanese README, the wording about network use, the desktop-only statement.
- `distribution`: the manifest for the community listing (English description, desktop only), and the lint no longer skips the description format.

## Impact

- `README.md`, `README.ja.md`, `AGENTS.md`, `docs/*.md`, `openspec/specs/*/spec.md`, `assets/screenshot.png`, `assets/screenshot.ja.png`
- `manifest.json`, `eslint.config.mjs`
- No change to `src/`, so the built `main.js` stays the same.
