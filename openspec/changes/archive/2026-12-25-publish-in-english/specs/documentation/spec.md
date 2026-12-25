## ADDED Requirements

### Requirement: Language of the documents
`README.md`, `AGENTS.md`, the documents under `docs/`, the specs under `openspec/specs/` and new changes under `openspec/changes/` MUST be written in English. Comments in the source, tests and configuration files MUST be written in English. Changes already in `openspec/changes/archive/` MUST stay as they were written. Japanese sample text MAY stay in tests and in spec scenarios where it checks or shows the handling of Japanese.

#### Scenario: A new change
- **WHEN** a new change is written under `openspec/changes/`
- **THEN** its proposal, design, spec deltas and task list are in English

#### Scenario: The archive
- **WHEN** someone opens a change archived before the documents became English
- **THEN** it is still in the language it was written in

### Requirement: The Japanese manual
The manual MUST also be available in Japanese as `README.ja.md`. `README.md` and `README.ja.md` MUST link to each other at the top. `README.ja.md` MUST have the same sections in the same order as `README.md`, and the requirements for the README in this spec MUST apply to both. A change that updates one MUST update the other in the same change. Each MAY use its own picture of the screen (`assets/screenshot.png` for English, `assets/screenshot.ja.png` for Japanese).

#### Scenario: Switching languages
- **WHEN** a Japanese reader opens `README.md`
- **THEN** a link at the top leads to `README.ja.md`, and that file has a link back

#### Scenario: Usage changed
- **WHEN** a change adds a key and updates the key reference of `README.md`
- **THEN** the same change updates the key reference of `README.ja.md`

### Requirement: The README states where the plugin works
The README MUST state that the plugin works on the desktop app only, as long as `isDesktopOnly` in `manifest.json` is `true`.

#### Scenario: Someone wants to use it on a phone
- **WHEN** someone reads the README to learn whether the plugin works on a phone or tablet
- **THEN** it says that the plugin is for the desktop app only

## MODIFIED Requirements

### Requirement: Order of the README
`README.md` and `README.ja.md` MUST both be written in this order: what it does (with a picture of the screen), installation, first steps (open, move around, add, write, move nodes, fold), what you can do (by purpose), key reference, settings, things to know, files and network use, license, for developers.

#### Scenario: Getting started
- **WHEN** someone reads only "Installation" and "First steps" of the README
- **THEN** they can install the plugin, open a note as a map, add nodes and move them

### Requirement: The README describes files and network use
The README MUST state that the plugin sends nothing over the network and that the only network access is loading an image or video that a note embeds by an `http(s)` address, and MUST list the situations where it reads or writes files outside the vault (importing outside files, exporting with "Ask every time", the clipboard), as the Obsidian community plugin policy requires. A change that adds or alters such a situation MUST update this section in the same change.

#### Scenario: A new situation that reads outside files
- **WHEN** a feature that reads a file outside the vault is added
- **THEN** the "Files and network use" section of the README describes that situation

#### Scenario: A note embeds a web image
- **WHEN** someone reads "Files and network use" to learn whether the plugin accesses the network
- **THEN** it says that nothing is sent, and that an image or video embedded by an `http(s)` address is loaded from that address
