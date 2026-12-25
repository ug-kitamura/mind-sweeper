## Context

Obsidian's community plugin rules ask for `versions.json` in the repository root: a map from each plugin version to the minimum Obsidian version it needs. Obsidian reads it from the default branch, not from the release. Releases are created by pushing a tag (`.github/workflows/release.yml`), after `version` in `manifest.json` and `package.json` is raised by hand.

## Goals / Non-Goals

- Goal: the file exists and cannot silently fall out of step with `manifest.json`.
- Non-goal: a version-bump script. Versions are still raised by hand (three places now), and the check tells when one was forgotten.
- Non-goal: deciding the number of the first public release. The entry follows whatever `manifest.json` says.

## Decisions

- **One entry per released version.** The official sample only adds an entry when `minAppVersion` changes, but an entry for every version is also valid and makes the check simple: "the current version has an entry equal to `minAppVersion`". Older entries are left as they are.
- **A separate small script (`test/check-versions.mjs`)**, like the other checks, so that it runs the same way locally, on pull requests and on release tags. It also checks that `package.json` has the same version as `manifest.json`, which was not checked before.
- **The release zip and assets stay the three files.** `versions.json` is read from the repository, so it is not attached to releases.

## Risks / Trade-offs

- A version raised without an entry fails the pull request check, not only the release. That is intended.
