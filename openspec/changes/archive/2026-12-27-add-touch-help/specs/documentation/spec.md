## ADDED Requirements

### Requirement: The README has one section for phones and tablets
`README.md` and `README.ja.md` MUST NOT be divided by device. What is particular to phones and tablets MUST be in one short section at the end of "What you can do": a table of the finger operations (the same operations as the help on mobile), what differs from desktop, what cannot be done there yet, and one picture of the screen of a phone.

#### Scenario: Someone opens a note as a map on a phone
- **WHEN** someone who knows the plugin on desktop reads the section
- **THEN** they learn how to select, edit, add, move and undo with a finger, and that exporting and bringing in files are for desktop only

#### Scenario: A finger operation changes
- **WHEN** a change alters what a finger does on a phone or a tablet
- **THEN** the same change updates this section and the help on mobile

## MODIFIED Requirements

### Requirement: The README states where the plugin works
The README MUST state on which devices the plugin works, from which version it works on phones and tablets, and on which systems it has been checked. As long as `isDesktopOnly` in `manifest.json` is `true`, it MUST also say that earlier versions work on the desktop app only.

#### Scenario: Someone wants to use it on a phone
- **WHEN** someone reads the README to learn whether the plugin works on a phone or tablet
- **THEN** it says from which version it does, and that earlier versions are for the desktop app only
