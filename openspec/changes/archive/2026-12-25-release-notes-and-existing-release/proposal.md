## Why

The first release (0.1.0) is near. Two things in the release workflow would get in the way:

- If the release is created by hand on GitHub (which also creates the tag), the workflow fails at `gh release create` because the release already exists, and the three plugin files are never attached.
- Release notes are always the automatically generated list of merged pull requests. For the first release that list is every pull request since the start (33 of them, the first 20 with Japanese titles), which is not useful to users.

## What Changes

- When a release for the tag already exists, the workflow attaches the files to it (replacing files of the same name) instead of failing. Its title and notes are left as they are.
- When the workflow creates the release itself, the notes are `.github/release-notes/<version>.md` if that file exists, and the automatically generated notes otherwise.
- Add `.github/release-notes/0.1.0.md`, a short hand-written note for the first release.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `distribution`: two new requirements, "A release created by hand gets the files" and "Release notes". "A tag creates a release" stays as it is.

## Impact

- `.github/workflows/release.yml`, new `.github/release-notes/0.1.0.md`, `AGENTS.md` (release steps), `docs/design-notes.md`
- No change to the plugin or to the built files.
