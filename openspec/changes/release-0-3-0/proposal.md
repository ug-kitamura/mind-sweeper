## Why

Everything collected for 0.3.0 (milestone 0.3.0) is on `main`: a large map kept fast (issue 82: layout containment on nodes, only what is near the pane drawn, only what changes restyled, a spinner during long work), every fold and unfold undone and redone one step at a time (issue 94), a rule at the top of a note kept out of front matter (issue 105), the CSS features that the community review flags dropped (issue 97), and the README's demo video and retaken picture of a phone. The author asked for a build of everything to be placed on the desktop and the test vault for a last check before the release (2026-12-30).

## What Changes

- The version is raised to 0.3.0 (`manifest.json`, `package.json`, `package-lock.json`, `versions.json`; `minAppVersion` stays 1.8.7).
- No source file, no spec and no README text changes.

## Impact

- Specs: none.
- Files: `manifest.json`, `package.json`, `package-lock.json`, `versions.json`.
- Tests: none added. The built `main.js` and `styles.css` are the same as the build of `main` that the author checks on the desktop, a phone and a tablet.
