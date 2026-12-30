# distribution Specification

## Purpose

Keeps the built plugin files with GitHub Actions and creates releases from tags.

## Requirements

### Requirement: Keep the build output
On every pull request and every push to main, GitHub Actions MUST build the plugin and keep the three files it needs (`main.js`, `manifest.json`, `styles.css`) as a single artifact. When the artifact is downloaded and unpacked, the three files MUST be inside a `mind-sweeper/` folder that can be placed in a vault's `.obsidian/plugins/` as it is. If the build fails, the workflow MUST fail.

#### Scenario: Build of a pull request
- **WHEN** a pull request is opened
- **THEN** the workflow has an artifact `mind-sweeper` that contains `mind-sweeper/main.js`, `mind-sweeper/manifest.json` and `mind-sweeper/styles.css`

### Requirement: A tag creates a release
When a tag that is only a version number (like `0.2.0`, without `v`) is pushed, GitHub Actions MUST build and test, then create the GitHub release for that tag. The release MUST carry the three files `main.js`, `manifest.json` and `styles.css`, and MUST NOT carry any other file. If the tag differs from `version` in `manifest.json`, or the build or the tests fail, no release MUST be created and the workflow MUST fail.

#### Scenario: Tagging
- **WHEN** `version` in `manifest.json` is set to `0.2.0` and committed, and the tag `0.2.0` is pushed
- **THEN** the release `0.2.0` is created with the three files and nothing else

#### Scenario: Numbers differ
- **WHEN** the tag `0.2.0` is pushed while `version` in `manifest.json` is still `0.1.0`
- **THEN** the workflow fails and no release is created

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

### Requirement: License and author
The plugin MUST be released under the MIT license. `LICENSE` (the full MIT text; the copyright holder is `ug-kitamura`) MUST be placed at the top of the repository. `author` in `manifest.json` MUST be `ug-kitamura`. For other people's work included in the build (code, icon shapes), the name, the copyright notice and the full license text MUST be written in `THIRD-PARTY-NOTICES.md`. The content of `LICENSE` and `THIRD-PARTY-NOTICES.md` MUST be placed as a comment at the head of the built `main.js`. On every pull request and every push to main, GitHub Actions MUST verify that the built `main.js` contains these notices.

#### Scenario: License of the repository
- **WHEN** someone looks at the top of the repository
- **THEN** there is a `LICENSE` with the full MIT text and "Copyright (c) 2026 ug-kitamura"

#### Scenario: Notices in the distributed file
- **WHEN** someone looks at the head of the built `main.js`
- **THEN** the MIT text of Mind Sweeper, and the copyright notices and license texts of html-to-image and Lucide, are there as a comment

#### Scenario: A notice is missing
- **WHEN** the built `main.js` lacks the copyright notice of something that is bundled
- **THEN** the GitHub Actions workflow fails

### Requirement: Check dependencies for vulnerabilities
It MUST be verifiable with `npm run check:deps` that the dependencies that go into the distributed file (`main.js`) have no known vulnerabilities. GitHub Actions MUST run it on every pull request and every push to main, and the workflow MUST fail if there is even one. It MUST also run on release tags, and no release MUST be created if it fails. Vulnerabilities in development-only dependencies MUST NOT make it fail (they do not go into the distributed file).

#### Scenario: No vulnerabilities
- **WHEN** a pull request is opened while the bundled dependencies have no known vulnerabilities
- **THEN** the dependency check in GitHub Actions passes

#### Scenario: A vulnerability in a bundled dependency
- **WHEN** a known vulnerability is published for a dependency that goes into the distributed file
- **THEN** the GitHub Actions workflow fails, and pushing a tag creates no release

#### Scenario: A vulnerability in a development dependency
- **WHEN** a development-only dependency has a known vulnerability
- **THEN** the dependency check in GitHub Actions passes

### Requirement: Notify of dependency updates
Dependabot MUST announce updates of npm dependencies and GitHub Actions once a week as pull requests. Updates of development-only dependencies MUST be grouped into one pull request, and updates of GitHub Actions into another. Major updates of TypeScript and ESLint, which the official lint does not support, MUST NOT be announced. Dependabot pull requests MUST NOT be merged automatically. When the version of a bundled dependency goes up but the version in `THIRD-PARTY-NOTICES.md` is not updated, the GitHub Actions workflow MUST fail.

#### Scenario: Updates of development dependencies
- **WHEN** several development-only dependencies get new versions
- **THEN** the next weekly announcement creates one pull request that groups them

#### Scenario: Update of a bundled dependency
- **WHEN** a pull request raises the version of html-to-image without updating `THIRD-PARTY-NOTICES.md`
- **THEN** the GitHub Actions workflow fails

### Requirement: Check the licenses of bundled dependencies
For every dependency that goes into the distributed file (`main.js`), indirect ones included, it MUST be verifiable with `npm run check:licenses` that its license is an allowed one (MIT, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, Apache-2.0) and that `THIRD-PARTY-NOTICES.md` has a heading with its name and version. GitHub Actions MUST run it on every pull request and every push to main, and the workflow MUST fail if even one does not conform. It MUST also run on release tags, and no release MUST be created if it fails. On failure it MUST print which dependency fails on what. Development-only dependencies MUST NOT be checked (they do not go into the distributed file).

#### Scenario: Everything conforms
- **WHEN** every bundled dependency has an allowed license and `THIRD-PARTY-NOTICES.md` has a heading with its name and version
- **THEN** `npm run check:licenses` passes

#### Scenario: A dependency with a license that is not allowed
- **WHEN** a dependency with a license that is not allowed, such as GPL, is added to the bundle
- **THEN** `npm run check:licenses` fails and prints the name and license of that dependency

#### Scenario: Notice missing or version outdated
- **WHEN** a bundled dependency is added or its version raised without updating `THIRD-PARTY-NOTICES.md`
- **THEN** `npm run check:licenses` fails and prints the missing heading

### Requirement: Manifest for the community listing
`description` in `manifest.json` MUST be written in English, start with an action, end with a period, be at most 250 characters and contain neither "Obsidian" nor "plugin". `isDesktopOnly` MUST be `false` from version 0.2.0, the first version checked on Obsidian's mobile app; code that uses Electron or Node MUST run on the desktop app only. The lint (`npm run lint`) MUST check the format of the description.

#### Scenario: The description
- **WHEN** `npm run lint` is run on the code of main
- **THEN** the check of the manifest, including the description format, reports nothing

#### Scenario: Phones and tablets
- **WHEN** someone looks at `manifest.json`
- **THEN** `isDesktopOnly` is `false`

#### Scenario: Desktop only
- **WHEN** the plugin runs in Obsidian's mobile app
- **THEN** the code that uses Electron or Node is not run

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

### Requirement: A release created by hand gets the files
When a release for the pushed tag already exists (created on GitHub by hand, which also creates the tag), the workflow MUST attach the three files to that release, replacing files of the same name, and MUST NOT change its title or notes. The checks, the build and the tests MUST still run first, and nothing MUST be attached when they fail.

#### Scenario: Release created on GitHub
- **WHEN** someone creates the release `0.2.0` with a new tag `0.2.0` on GitHub, with notes of their own
- **THEN** the workflow attaches `main.js`, `manifest.json` and `styles.css` to it, and the notes stay as written

### Requirement: Generated release notes
When the workflow creates the release, its notes MUST be the notes GitHub generates from the merged pull requests. When the release already exists, the workflow MUST leave its notes as they are.

#### Scenario: A tag pushed without a release
- **WHEN** the tag `0.2.0` is pushed and no release `0.2.0` exists
- **THEN** the notes of the release `0.2.0` are generated by GitHub

#### Scenario: Notes written by hand
- **WHEN** someone creates the release `0.2.0` on GitHub, presses "Generate release notes" and edits the text
- **THEN** the release keeps that text after the workflow has attached the files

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

### Requirement: APIs newer than the minimum Obsidian version
A call of an Obsidian API that is newer than `minAppVersion` MUST be guarded with `requireApiVersion()` for the version that introduced it, in the same function as the call, also where the surrounding code only runs on that version or later, so that the community review can tell that the call is safe.

#### Scenario: Redrawing the settings tab
- **WHEN** the settings tab redraws itself with `update()` (Obsidian 1.13.0 or later) after the language changes, while `minAppVersion` is `1.8.7`
- **THEN** the function that calls `update()` calls it only where `requireApiVersion("1.13.0")` is true

### Requirement: CSS features the community review warns about
`styles.css` MUST NOT use multi-column layout (`columns`, a `column-*` property, `break-inside`), `clip-path` or the `:has()` selector, which the community review reports as warnings, nor `@property`, which is newer than these. `npm run check:structure` MUST fail when one of them appears, and MUST name the line. `grid-template-columns` is not one of them. The warnings the author decided to keep (`all: unset`, `!important` in presentation mode) are listed with their reasons in `docs/backlog.md`.

#### Scenario: A new rule uses :has()
- **WHEN** a pull request adds a rule to `styles.css` whose selector contains `:has(`
- **THEN** `npm run check:structure` fails and prints the line

#### Scenario: A grid
- **WHEN** a rule of `styles.css` sets `grid-template-columns`
- **THEN** `npm run check:structure` does not report it

#### Scenario: The help in a wide and in a narrow window
- **WHEN** the help is opened in a wide window and then in a pane narrower than two columns
- **THEN** its sections stand in two columns of about the same height, and in one column in the narrow pane, in the same order

#### Scenario: A registered custom property
- **WHEN** a pull request adds an `@property` rule to `styles.css`
- **THEN** `npm run check:structure` fails and prints the line
