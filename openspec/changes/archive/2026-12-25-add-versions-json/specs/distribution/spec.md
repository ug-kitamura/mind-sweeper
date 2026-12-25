## ADDED Requirements

### Requirement: versions.json
The repository root MUST have a `versions.json` that maps plugin versions to the oldest Obsidian version each one works on. It MUST have an entry for the current `version` of `manifest.json`, and the value of that entry MUST equal `minAppVersion` of `manifest.json`. `version` in `package.json` MUST equal `version` in `manifest.json`.

#### Scenario: The current version has an entry
- **WHEN** `manifest.json` has `version` `0.1.0` and `minAppVersion` `1.5.7`
- **THEN** `versions.json` has `"0.1.0": "1.5.7"`

### Requirement: Check the version numbers
`npm run check:versions` MUST verify the requirement "versions.json" and fail otherwise, naming what differs. GitHub Actions MUST run it on every pull request, every push to main and every release tag, and no release MUST be created when it fails.

#### Scenario: The version was raised without an entry
- **WHEN** `version` in `manifest.json` and `package.json` is raised to `0.2.0` and `versions.json` has no entry for `0.2.0`
- **THEN** `npm run check:versions` fails and names the missing entry

#### Scenario: The minimum Obsidian version differs
- **WHEN** `minAppVersion` in `manifest.json` is `1.6.0` and the entry for the current version in `versions.json` is `1.5.7`
- **THEN** `npm run check:versions` fails
