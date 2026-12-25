## Why

Obsidian reads `versions.json` at the root of a community plugin's repository to find the newest plugin version that works on a user's (older) Obsidian. The repository does not have this file yet, and it is needed before the first release and the submission.

## What Changes

- Add `versions.json` with one entry for the current version: `"0.1.0": "1.5.7"` (plugin version → the oldest Obsidian it works on).
- Add `npm run check:versions`: `version` is the same in `manifest.json` and `package.json`, and `versions.json` has an entry for that version whose value equals `minAppVersion` of `manifest.json`.
- Run the check in GitHub Actions on pull requests, pushes to main and release tags, so that a release cannot be created with a missing or wrong entry.
- `AGENTS.md`: the release steps mention `versions.json`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `distribution`: a new requirement for `versions.json` and its check.

## Impact

- New files `versions.json`, `test/check-versions.mjs`; `package.json` (script), `.github/workflows/test.yml`, `.github/workflows/release.yml`, `AGENTS.md`
- The plugin's behavior and the built files do not change.
