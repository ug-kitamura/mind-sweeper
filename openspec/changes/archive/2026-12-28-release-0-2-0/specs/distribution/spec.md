## MODIFIED Requirements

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
