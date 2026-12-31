# documentation Specification

## Purpose
Defines how the documents are divided. The README is the manual for users, `AGENTS.md` is a small entry point for development, the rules of behavior go in `openspec/specs/`, and the reasons behind the design and the checks in the real app go in `docs/`. This keeps each change from piling up in one place.

## Requirements

### Requirement: The README is the manual for users
`README.md` MUST be the manual of the plugin as it is published to Obsidian users. The reader is someone who has just started using Obsidian and wants to organize information with a mind map. It MUST NOT explain how to use Obsidian itself (it covers only how to install and use this plugin). Special terms (node, root, parent, child, sibling) MUST be explained where they first appear. A change that alters how the plugin is used MUST update the README in the same change.

#### Scenario: A first-time reader
- **WHEN** someone who has just started using Obsidian reads the README from the top
- **THEN** they understand how to install the plugin, open a note as a map, add nodes and move them, without reading about specs or internals

### Requirement: Order of the README
`README.md` and `README.ja.md` MUST both be written in this order: what it does (with a picture of the screen), demo (a video), installation, first steps (open, move around, add, write, move nodes, fold), what you can do (by purpose), key reference, settings, things to know, files and network use, license, for developers.

#### Scenario: Getting started
- **WHEN** someone reads only "Installation" and "First steps" of the README
- **THEN** they can install the plugin, open a note as a map, add nodes and move them

### Requirement: What the README leaves out
The README MUST NOT describe internals (source layout, function names), fine-grained rules (such as the cases of automatic kind conversion) or development procedures. For these it MUST only point to `openspec/specs/` and `AGENTS.md`.

#### Scenario: Looking for a fine-grained rule
- **WHEN** someone wants to know how a kind that does not fit its place is converted
- **THEN** the README does not list the cases and points to `openspec/specs/`

### Requirement: The README describes files and network use
The README MUST state that the plugin sends nothing over the network and that the only network access is loading an image or video that a note embeds by an `http(s)` address, and MUST list the situations where it reads or writes files outside the vault (importing outside files, exporting with "Ask every time", the clipboard), as the Obsidian community plugin policy requires. It MUST also state that the names of the files in the vault (notes and others) are listed to show the `[[` suggestions, and that the list stays inside Obsidian. A change that adds or alters such a situation MUST update this section in the same change.

#### Scenario: A new situation that reads outside files
- **WHEN** a feature that reads a file outside the vault is added
- **THEN** the "Files and network use" section of the README describes that situation

#### Scenario: A note embeds a web image
- **WHEN** someone reads "Files and network use" to learn whether the plugin accesses the network
- **THEN** it says that nothing is sent, and that an image or video embedded by an `http(s)` address is loaded from that address

#### Scenario: The listing says the plugin lists the vault's files
- **WHEN** someone who saw "Vault enumeration" on the plugin's listing reads "Files and network use"
- **THEN** it says that the names of the files are listed only to suggest link targets while typing `[[`

### Requirement: AGENTS.md stays small
`AGENTS.md` MUST stay small, as the entry point that people and AI read first when they start developing. It MUST contain only a one- or two-line description of the plugin, a guide to where things are, the working rules (only those that break things or cause disputes when ignored), the commands and an outline of the layout. It MUST NOT contain rules of behavior, reasons behind the design, history, verification records or candidates. It MUST NOT exceed 100 lines.

#### Scenario: A spec was decided
- **WHEN** the behavior of a feature is newly decided or changed
- **THEN** the spec under `openspec/specs/` changes and `AGENTS.md` gains no lines

### Requirement: Where each kind of content goes
Documents MUST be divided as follows. The same content MUST NOT be written in two places (one points to the other).

| Content | Place |
| --- | --- |
| Rules of behavior (what works how) | `openspec/specs/` (per feature; the source of truth) |
| Proposals, designs, spec deltas and task lists of changes | `openspec/changes/` (`archive/` once done) |
| Reasons behind the design, things tried and dropped, pitfalls found in the real app, source layout | `docs/design-notes.md` |
| What was checked, and what to check, in the real Obsidian | `docs/verification.md` |
| Candidates for the future | `docs/backlog.md` |
| How to use the plugin | `README.md` |
| Development policy (what the project values) | "For developers" in `README.md` |
| Entry point and working rules for development | `AGENTS.md` |

#### Scenario: Recording a reason behind the design
- **WHEN** a pitfall in the real app made the implementation change
- **THEN** the reason is written in `docs/design-notes.md`, not in `AGENTS.md` or the README

### Requirement: "For developers" states the development policy
The last section of the README, "For developers", MUST state the development policy (keep the look restrained, keep features few, work reliably, make no exceptions) and an outline of how the work proceeds (specs are written first; people and AI decide the specs in dialogue, and AI writes the code from the decided specs). It MUST NOT contain build and test procedures or detailed working rules; it MUST point to `AGENTS.md` and `openspec/specs/` for them. This section MUST stay short (at most 15 lines, not counting the heading).

#### Scenario: A new contributor reads it
- **WHEN** someone who wants to contribute reads "For developers" in the README
- **THEN** they understand what the project values and that specs are written first, and that the procedures are in `AGENTS.md`

#### Scenario: Wanting to add a feature
- **WHEN** someone considers a change that adds a new feature or decoration
- **THEN** they can judge whether to add it against the policy in "For developers" in the README

### Requirement: Language of the documents
`README.md`, `AGENTS.md`, the documents under `docs/` and the specs under `openspec/specs/` MUST be written in English. Comments in the source, tests and configuration files MUST be written in English. A change in progress under `openspec/changes/` (its proposal, design, spec deltas and task list) MAY be written in Japanese or in English. Before a change is archived, its spec deltas MUST be in English, so that archiving writes only English into `openspec/specs/`; deltas written in Japanese MUST be translated first. The proposal, design and task list of an archived change MAY stay in the language they were written in. Changes already in `openspec/changes/archive/` MUST stay as they were written. Japanese sample text MAY stay in tests and in spec scenarios where it checks or shows the handling of Japanese.

#### Scenario: A new change
- **WHEN** a new change is written under `openspec/changes/`
- **THEN** its proposal, design, spec deltas and task list are in Japanese or in English

#### Scenario: Archiving a change written in Japanese
- **WHEN** a change whose spec deltas are in Japanese is about to be archived
- **THEN** the spec deltas are translated into English first, and the specs under `openspec/specs/` are in English after the archive

#### Scenario: The archive
- **WHEN** someone opens a change archived before the documents became English, or the proposal of a change that was written in Japanese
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
The README MUST state on which devices the plugin works, from which version it works on phones and tablets, and on which systems it has been checked. It MUST also say that versions earlier than that one work on the desktop app only.

#### Scenario: Someone wants to use it on a phone
- **WHEN** someone reads the README to learn whether the plugin works on a phone or tablet
- **THEN** it says from which version it does, and that earlier versions are for the desktop app only

### Requirement: Installation from the community plugin list
"Installation" in `README.md` and `README.ja.md` MUST first describe installing from Obsidian's list of community plugins (search for the name, install, enable). After that it MUST describe placing the files by hand as the alternative: download `main.js`, `manifest.json` and `styles.css` from the release and put them in a folder named `mind-sweeper` under `.obsidian/plugins/`.

#### Scenario: A new user
- **WHEN** someone reads "Installation" from the top
- **THEN** the first steps are to search for "Mind Sweeper" in Obsidian's community plugins, install it and enable it

#### Scenario: Installing by hand
- **WHEN** someone cannot use the community plugin list and reads on
- **THEN** they find which three files to download and where to put them

### Requirement: The README has one section for phones and tablets
`README.md` and `README.ja.md` MUST NOT be divided by device. What is particular to phones and tablets MUST be in one short section at the end of "What you can do": a table of the finger operations (the same operations as the help on mobile), what differs from desktop, what cannot be done there yet, and one picture of the screen of a phone.

#### Scenario: Someone opens a note as a map on a phone
- **WHEN** someone who knows the plugin on desktop reads the section
- **THEN** they learn how to select, edit, add, move and undo with a finger, and that exporting and bringing in files are for desktop only

#### Scenario: A finger operation changes
- **WHEN** a change alters what a finger does on a phone or a tablet
- **THEN** the same change updates this section and the help on mobile

### Requirement: The README has a demo video
`README.md` and `README.ja.md` MUST have a section "Demo" with one video that goes through the main features, without sound, with sample content only and with the pointer and the clicks visible, captioned in the language of that README. The section MUST hold the video in two forms: the address of a file uploaded through GitHub's editor, and a `<video>` element that points at a copy kept in `assets/`.

#### Scenario: Someone wants to see the plugin before installing it
- **WHEN** someone opens the README on GitHub and reaches "Demo"
- **THEN** a player shows a video that goes through the main features, with captions in the language of that README

#### Scenario: A video file kept in the repository
- **WHEN** someone considers keeping only the copy in `assets/` and dropping the uploaded file's address
- **THEN** they keep both, because GitHub does not play a video file kept in the repository

#### Scenario: The README is drawn outside GitHub
- **WHEN** someone reads the README on Obsidian's community plugin page
- **THEN** "Demo" shows a player for the same video, not a plain link

#### Scenario: The video is retaken
- **WHEN** a change replaces the demo video
- **THEN** it replaces both the uploaded file's address and the copy in `assets/`, in both READMEs

### Requirement: The README shows blocks with a picture
"Code, quotes and tables" in `README.md` and `README.ja.md` MUST show one picture of a single map that holds a tall table cut partway with the mark at the bottom, a quote shown whole and a code block shown whole. The picture MUST be a file in `assets/`, MAY differ per language, and MUST hold only sample content made for the purpose. A change that alters how these nodes look MUST retake it.

#### Scenario: Someone cannot picture a folded table
- **WHEN** someone reads "Code, quotes and tables"
- **THEN** a picture shows a table inside one node, cut partway, with the mark that shows the whole, next to a quote and a code block that are shown whole

### Requirement: The picture of a phone shows the whole map
The picture of the screen of a phone in the section for phones and tablets of `README.md` and `README.ja.md` MUST show the whole sample map, not cut off at an edge, with the buttons at the bottom left, inside the outline of a phone at the proportions of a common phone. It MUST be a file in `assets/`, MAY differ per language, and MUST hold only sample content made for the purpose.

#### Scenario: Someone wonders how a map looks on a phone
- **WHEN** someone looks at the picture in the section
- **THEN** they see the whole map on the screen of a phone, with nothing cut off, and the buttons for undo, redo and edit

### Requirement: The README says what is loaded from YouTube
The section on files and network use of the README MUST state that for a YouTube video whose address is written in a note, as an embed or as a link, the picture of the video is loaded from YouTube when the map shows it, and that YouTube's player is loaded only when the video is played in the enlarged view.

#### Scenario: A note embeds a YouTube video
- **WHEN** someone reads "Files and network use" to learn what a YouTube embed or link loads
- **THEN** it tells the picture from the player, and when each is loaded
