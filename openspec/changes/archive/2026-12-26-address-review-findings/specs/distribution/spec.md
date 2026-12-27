## MODIFIED Requirements

### Requirement: A tag creates a release
When a tag that is only a version number (like `0.2.0`, without `v`) is pushed, GitHub Actions MUST build and test, then create the GitHub release for that tag. The release MUST carry the three files `main.js`, `manifest.json` and `styles.css`, and MUST NOT carry any other file. If the tag differs from `version` in `manifest.json`, or the build or the tests fail, no release MUST be created and the workflow MUST fail.

#### Scenario: Tagging
- **WHEN** `version` in `manifest.json` is set to `0.2.0` and committed, and the tag `0.2.0` is pushed
- **THEN** the release `0.2.0` is created with the three files and nothing else

#### Scenario: Numbers differ
- **WHEN** the tag `0.2.0` is pushed while `version` in `manifest.json` is still `0.1.0`
- **THEN** the workflow fails and no release is created

### Requirement: A release created by hand gets the files
When a release for the pushed tag already exists (created on GitHub by hand, which also creates the tag), the workflow MUST attach the three files to that release, replacing files of the same name, and MUST NOT change its title or notes. The checks, the build and the tests MUST still run first, and nothing MUST be attached when they fail.

#### Scenario: Release created on GitHub
- **WHEN** someone creates the release `0.2.0` with a new tag `0.2.0` on GitHub, with notes of their own
- **THEN** the workflow attaches `main.js`, `manifest.json` and `styles.css` to it, and the notes stay as written

### Requirement: Lint
The coding style MUST be verifiable with the recommended set of Obsidian's official ESLint plugin (`eslint-plugin-obsidianmd`). `npm run lint` MUST check the whole project (the source, `manifest.json`, `package.json`). It MUST fail on any error. Warnings MUST be allowed only for the ones left on purpose (three in total: deprecated APIs that have no replacement), and it MUST fail when there are more. GitHub Actions MUST run the lint on every pull request and every push to main, and the workflow MUST fail when it fails. On release tags too, no release MUST be created when the lint fails. Each warning left on purpose MUST have its reason written on that line. No rule MUST be turned off as a whole.

#### Scenario: A pull request with a violation
- **WHEN** a pull request adds code that puts text into `innerHTML`
- **THEN** the lint in GitHub Actions fails and prints which rule on which line

#### Scenario: No violations
- **WHEN** `npm run lint` is run on the code of main
- **THEN** no errors appear, only the three warnings left on purpose, and it ends successfully

#### Scenario: A tag
- **WHEN** a release tag is put on code that fails the lint
- **THEN** the workflow fails and no release is created

#### Scenario: More warnings
- **WHEN** a pull request uses a deprecated API in a new place
- **THEN** there are four warnings and the lint in GitHub Actions fails

## ADDED Requirements

### Requirement: Release files carry attestations
The release workflow MUST create a GitHub artifact attestation (build provenance) for `main.js`, `manifest.json` and `styles.css` as they were built in that run, before the release is created or the files are attached. When the attestation cannot be created, the workflow MUST fail and no release MUST be created or changed.

#### Scenario: Verifying a release file
- **WHEN** someone downloads `main.js` from the release `0.2.0` and runs `gh attestation verify main.js --repo <this repository>`
- **THEN** the verification succeeds and names the release workflow of this repository

### Requirement: Minimum Obsidian version
`minAppVersion` in `manifest.json` MUST be at least the oldest Obsidian version that has every Obsidian API the plugin calls without a fallback. It is `1.8.7` (the first version with `getLanguage()`). When it is raised, the entries of earlier plugin versions in `versions.json` MUST stay as they are, so that older Obsidian is offered the last version that works there.

#### Scenario: Obsidian older than the minimum
- **WHEN** someone on Obsidian 1.6.0 looks for updates of the plugin
- **THEN** Obsidian offers 0.1.0 (whose entry in `versions.json` is `1.5.7`), not a later version
