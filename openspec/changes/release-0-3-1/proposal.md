## Why

What is collected for 0.3.1 (milestone 0.3.1) is: embeds of notes and files shown as links (issue 111), exports made from a copy of the map (issue 109), every file of the vault suggested for `[[` (issue 110), YouTube embeds shown as thumbnails, the review warning about `document.createElement` removed (issue 112), and html-to-image raised to 2.3.38. The author asked for a build of everything to be prepared for a check on the desktop, a phone and a tablet before the release (2026-12-31).

## What Changes

- The version is raised to 0.3.1 (`manifest.json`, `package.json`, `package-lock.json`, `versions.json`; `minAppVersion` stays 1.8.7).
- No source file, no spec and no README text changes.

## Impact

- Specs: none.
- Files: `manifest.json`, `package.json`, `package-lock.json`, `versions.json`.
- Tests: none added. The built `main.js` and `styles.css` are the same as the build of `main` that the author checks on the desktop, a phone and a tablet.
