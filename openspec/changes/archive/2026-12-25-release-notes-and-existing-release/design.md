## Context

`.github/workflows/release.yml` runs when a tag that is only a version number is pushed. It checks, builds, tests, and ends with `gh release create <tag> --generate-notes` and the files. Creating a release in GitHub's web page with a new tag also pushes that tag, so the workflow runs for it too.

## Goals / Non-Goals

- Goal: both ways of releasing work: pushing a tag, and creating the release on GitHub by hand (where "Generate release notes" can be pressed and the text edited before publishing).
- Goal: a release can carry hand-written notes that are reviewed in a pull request.
- Non-goal: draft releases, changelog files, or categories for the generated notes.

## Decisions

- **Existing release: upload, do not recreate.** `gh release view <tag>` tells whether the release exists. If it does, `gh release upload <tag> --clobber` attaches the three files and the zip. The title and notes belong to whoever created the release, so they are not touched. All checks and tests still run before this step, so a failing build attaches nothing.
- **Notes file wins over generated notes.** `.github/release-notes/<version>.md` is optional. When present it is the whole text of the notes (`--notes-file`); when absent the notes are generated (`--generate-notes`) as before. The folder is under `.github/` because it is only read by the workflow.
- **0.1.0 gets a hand-written note**, because the generated list for a first release is the whole history. Later releases can rely on the generated list (pull request titles are in English since pull request 21).

## Risks / Trade-offs

- A release created by hand is public for the few minutes before the files are attached. Obsidian only reads a release when a user installs or updates, and the workflow is fast enough; if this matters, push the tag instead.
- If the checks fail for a release created by hand, the release stays without files. The workflow run is red, and the release has to be deleted or fixed by hand.
