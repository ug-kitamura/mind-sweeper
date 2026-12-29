## Why

Everything collected for 0.2.1 (milestone 0.2.1) is on `main`: jumping from the outline to a heading's node (issue 63), opening and closing a tall node by a click during a presentation (issue 64), the mark of a lifted root that stayed after a pan (issue 65), the view pulled back after a jump from the search (issue 66), the momentum rule for a pen (issues 67 and 75), the search color on phones and tablets (issue 76), and the retry of a video's reduced copy (issue 68). The author tried the trial builds on a PC, an iPhone and an iPad (2026-12-29) and asked for the release.

## What Changes

- The version is raised to 0.2.1 (`manifest.json`, `package.json`, `package-lock.json`, `versions.json`; `minAppVersion` stays 1.8.7).
- No source file, no spec and no README text changes.

## Impact

- Specs: none.
- Files: `manifest.json`, `package.json`, `package-lock.json`, `versions.json`.
- Tests: none added. The build differs from the last trial build the author used only by the retry of a video's reduced copy (issue 68), which the interaction tests cover.
