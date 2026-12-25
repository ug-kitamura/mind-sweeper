## Why

0.1.0 is released with the hand-written note in `.github/release-notes/0.1.0.md`. From the next version on, the author creates releases on GitHub by hand and presses "Generate release notes" (pull request titles are in English since pull request 21), so the notes file and the code that reads it are no longer needed. The author does not want to prepare a notes file for every version.

## What Changes

- Remove `.github/release-notes/0.1.0.md` (the published release keeps its text).
- The release workflow no longer reads `.github/release-notes/<version>.md`. When it creates the release itself (a tag pushed without a release), the notes are always the ones GitHub generates.
- Attaching the files to a release created by hand stays as it is.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `distribution`: the requirement "Release notes" is replaced by "Generated release notes" (no notes file).

## Impact

- `.github/workflows/release.yml`, `.github/release-notes/` (removed), `AGENTS.md`, `docs/design-notes.md`
- No change to the plugin or to the built files.
