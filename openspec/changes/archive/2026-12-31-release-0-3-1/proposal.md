## Why

What is collected for 0.3.1 (milestone 0.3.1) is: embeds of notes and files shown as links (issue 111), exports made from a copy of the map (issue 109), every file of the vault suggested for `[[` (issue 110), YouTube embeds shown as thumbnails, the review warning about `document.createElement` removed (issue 112), and html-to-image raised to 2.3.38. The checks in the real Obsidian added: formulas and videos in exports and the dot, the help, the viewer and the thumbnails in a pop-out window (issues 121 to 124 and 126), what matches shown in bold in the `[[` list, files dropped on either half of a node and from the file list on a phone and a tablet, and the lines of a large unfolded map, which the change for issue 112 had lost (issue 129; never released). The author then asked for four more things: links to YouTube videos shown with a thumbnail and the player resized while it plays, one rule for the places of thumbnails, `F5` fitting the view, and code, quotes, tables and comments written on the map. The author asked for a build of everything to be prepared for a check on the desktop, a phone and a tablet before the release (2026-12-31).

## What Changes

- The version is raised to 0.3.1 (`manifest.json`, `package.json`, `package-lock.json`, `versions.json`; `minAppVersion` stays 1.8.7).
- No source file, no spec and no README text changes.

## Impact

- Specs: none.
- Files: `manifest.json`, `package.json`, `package-lock.json`, `versions.json`.
- Tests: none added. The built `main.js` and `styles.css` are the same as the build of `main` that the author checks on the desktop, a phone and a tablet.
