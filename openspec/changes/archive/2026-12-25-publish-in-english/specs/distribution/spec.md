## ADDED Requirements

### Requirement: Manifest for the community listing
`description` in `manifest.json` MUST be written in English, start with an action, end with a period, be at most 250 characters and contain neither "Obsidian" nor "plugin". `isDesktopOnly` MUST be `true` as long as the plugin has not been checked on mobile. The lint (`npm run lint`) MUST check the format of the description.

#### Scenario: The description
- **WHEN** `npm run lint` is run on the code of main
- **THEN** the check of the manifest, including the description format, reports nothing

#### Scenario: Desktop only
- **WHEN** someone looks at `manifest.json`
- **THEN** `isDesktopOnly` is `true`

## MODIFIED Requirements

### Requirement: Lint
The coding style MUST be verifiable with the recommended set of Obsidian's official ESLint plugin (`eslint-plugin-obsidianmd`). `npm run lint` MUST check the whole project (the source, `manifest.json`, `package.json`). It MUST fail on any error. Warnings MUST be allowed only for the ones left on purpose (four in total: deprecated APIs that have no replacement, and a settings screen that also works on older Obsidian), and it MUST fail when there are more. GitHub Actions MUST run the lint on every pull request and every push to main, and the workflow MUST fail when it fails. On release tags too, no release MUST be created when the lint fails. Each warning left on purpose MUST have its reason written on that line. No rule MUST be turned off as a whole.

#### Scenario: A pull request with a violation
- **WHEN** a pull request adds code that puts text into `innerHTML`
- **THEN** the lint in GitHub Actions fails and prints which rule on which line

#### Scenario: No violations
- **WHEN** `npm run lint` is run on the code of main
- **THEN** no errors appear, only the four warnings left on purpose, and it ends successfully

#### Scenario: A tag
- **WHEN** a release tag is put on code that fails the lint
- **THEN** the workflow fails and no release is created

#### Scenario: More warnings
- **WHEN** a pull request uses a deprecated API in a new place
- **THEN** there are five warnings and the lint in GitHub Actions fails
