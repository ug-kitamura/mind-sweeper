## ADDED Requirements

### Requirement: The README has a demo video
`README.md` and `README.ja.md` MUST have a section "Demo" with one video that goes through the main features of the plugin. The video MUST be without sound, MUST hold only sample content made for the purpose, and MUST show the pointer and the clicks. Each README MUST use the video with captions in its language. The video MUST be uploaded through GitHub's editor and written as its address on a line of its own.

#### Scenario: Someone wants to see the plugin before installing it
- **WHEN** someone opens the README on GitHub and reaches "Demo"
- **THEN** a player shows a video that goes through the main features, with captions in the language of that README

#### Scenario: A video file kept in the repository
- **WHEN** someone considers committing the video to `assets/` and pointing the README at it
- **THEN** they upload it through GitHub's editor instead, because GitHub does not play a video file kept in the repository

### Requirement: The README shows blocks with a picture
"Code, quotes and tables" in `README.md` and `README.ja.md` MUST show one picture of a single map that holds a tall table cut partway with the mark at the bottom, a quote shown whole and a code block shown whole. The picture MUST be a file in `assets/`, MAY differ per language, and MUST hold only sample content made for the purpose. A change that alters how these nodes look MUST retake it.

#### Scenario: Someone cannot picture a folded table
- **WHEN** someone reads "Code, quotes and tables"
- **THEN** a picture shows a table inside one node, cut partway, with the mark that shows the whole, next to a quote and a code block that are shown whole

## MODIFIED Requirements

### Requirement: Order of the README
`README.md` and `README.ja.md` MUST both be written in this order: what it does (with a picture of the screen), demo (a video), installation, first steps (open, move around, add, write, move nodes, fold), what you can do (by purpose), key reference, settings, things to know, files and network use, license, for developers.

#### Scenario: Getting started
- **WHEN** someone reads only "Installation" and "First steps" of the README
- **THEN** they can install the plugin, open a note as a map, add nodes and move them

## REMOVED Requirements

### Requirement: The README shows blocks and media with pictures
**Reason**: The animation under "Images and videos" shows the same steps as the demo video and was removed. The part about the picture of block nodes continues as "The README shows blocks with a picture".
**Migration**: None. `assets/media.gif` and `assets/media.ja.gif` are deleted.
