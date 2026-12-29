# export Specification

## Purpose

Exports a node and its descendants to a PNG or PDF file.

## Requirements

### Requirement: Exported range and look
From the right-click menu, a node and its descendants MUST be exportable to a PNG or PDF file. On the root the whole map MUST be exported; on any other node, that node and everything below it (the branch). Only the node and its currently visible descendants MUST be exported (nodes behind a fold are left out, and the fold mark stays). The look (fonts, colors, frames, lines, icons, thumbnails, rendered Markdown) MUST be the same as the map. When a branch is exported, nodes outside the branch and the line coming in from the parent MUST NOT be exported. The selection color, the search keyword color, the panel, the search bar and the dots of the map background MUST NOT be exported. The background MUST be the background color of the theme, with a margin around. The size MUST be the 100% size regardless of the zoom of the screen. While editing, the edit MUST be committed before exporting. Exporting MUST NOT change the file (the note) or the selection, zoom, position or folding of the map.

#### Scenario: Export a branch
- **WHEN** the heading "Operations" is right-clicked and "Export branch (PNG)" is chosen
- **THEN** a PNG is created that shows only "Operations" and the visible nodes below it. "Purpose" and "Spec" are not in it

#### Scenario: Export the whole map
- **WHEN** the root is right-clicked and "Export whole map (PNG)" is chosen
- **THEN** a PNG is created that shows all visible nodes

#### Scenario: Behind a fold
- **WHEN** "Keyboard" is folded and then the branch "Operations" is exported
- **THEN** "Keyboard" appears with its fold mark and its children do not appear

#### Scenario: Selection color
- **WHEN** a node is selected and its branch is exported
- **THEN** that node in the picture does not have the selection color

#### Scenario: The note does not change
- **WHEN** an export is done
- **THEN** the note is exactly the same as when it was opened, and the selection and zoom are unchanged

### Requirement: PNG and PDF
A PNG MUST be exported at twice the resolution of the screen. A large map MUST be exported at a lower resolution so that it fits the size limit of the picture. A PDF MUST be a single page sized to the map, on which the whole map fits (no page breaks). The content of the PDF MUST be the same picture as the PNG.

#### Scenario: Size of the PNG
- **WHEN** a branch 400px wide and 200px high (margins included) is exported as PNG
- **THEN** a PNG of 800 by 400 pixels is created

#### Scenario: The PDF is one page
- **WHEN** a tall branch is exported as PDF
- **THEN** a PDF with only one page is created and the whole branch fits on that page

### Requirement: Location and name
The file name MUST be "note name" for the whole map and "note name - node text" for a branch, with the extension (`.png`, `.pdf`). From the node text, icons and formatting marks MUST be removed, characters that cannot be used in file names MUST become `_`, and long text MUST be cut at 40 characters. The location MUST be decided by the setting "Export location", whose choices are, in this order, "Same folder as the note", "The out folder beside the note" and "Ask every time". The default is "Same folder as the note": no save dialog MUST be shown and the file MUST be saved in the same folder as the note. With "The out folder beside the note", no save dialog MUST be shown and the file MUST be saved in the folder `out` inside the note's folder; that folder MUST be created when it does not exist. If a file with the same name exists in the folder saved to, it MUST NOT be overwritten and a number MUST be added. When the setting is "Ask every time" and the environment can show a save dialog (desktop), a dialog with that name filled in MUST open at the folder of the note, and the file MUST be saved at the chosen place. When it is cancelled, nothing MUST happen. Even with "Ask every time", in an environment that cannot show the dialog, the file MUST be saved in the same folder as the note. The plugin MUST report the place when saved and the failure when it failed.

#### Scenario: Name of a branch
- **WHEN** the branch of the heading "Operations" of the note "Review memo" is exported as PNG
- **THEN** the name is `Review memo - Operations.png`

#### Scenario: Name of the whole map
- **WHEN** the whole note "Review memo" is exported as PDF
- **THEN** the name is `Review memo.pdf`

#### Scenario: The default is the same folder as the note
- **WHEN** with the settings unchanged, on desktop, the branch of the heading "Operations" of the note "Review memo" in the folder `Memos` is exported as PNG
- **THEN** no save dialog appears, `Memos/Review memo - Operations.png` is created and that place is reported

#### Scenario: A number for the same name
- **WHEN** the same branch is exported twice
- **THEN** `Review memo - Operations.png` and `Review memo - Operations 1.png` are created in the same folder as the note, and both are reported

#### Scenario: The out folder beside the note
- **WHEN** the setting is "The out folder beside the note", the folder `Memos` has no folder `out`, and the branch of the heading "Operations" of the note "Review memo" in `Memos` is exported as PNG
- **THEN** no save dialog appears, the folder `Memos/out` is created, `Memos/out/Review memo - Operations.png` is created in it and that place is reported

#### Scenario: A number for the same name in the out folder
- **WHEN** the setting is "The out folder beside the note" and the same branch is exported twice
- **THEN** `Review memo - Operations.png` and `Review memo - Operations 1.png` are created in the folder `out`, which is created only once

#### Scenario: Ask every time
- **WHEN** the setting is "Ask every time" and a branch is exported on desktop
- **THEN** a save dialog with the name filled in opens at the folder of the note, and the file is saved at the chosen place

#### Scenario: Cancel
- **WHEN** the setting is "Ask every time" and the save dialog is cancelled
- **THEN** no file is created and no saved or failed message appears

#### Scenario: An environment without the dialog
- **WHEN** the setting is "Ask every time" and a branch is exported in an environment that cannot show the save dialog
- **THEN** the file is saved in the same folder as the note and that place is reported

### Requirement: Export messages
The export messages (exporting, saved place, failure, too many nodes) MUST appear as messages at the bottom right of the map (place, dismissal and fading as in `messages`). While exporting, "Exporting…" MUST stay shown, and when done it MUST change in place to the result text (the saved place, the failure, or that there are too many nodes). When saving is cancelled, it MUST only disappear. The result message MUST start to disappear after about 5 seconds.

#### Scenario: Shown at the bottom right
- **WHEN** a branch is exported as PNG
- **THEN** "Exported: " and the saved place appear at the bottom right of the map pane. No Obsidian notice appears

#### Scenario: Disappears
- **WHEN** about 5 seconds pass after the saved message appeared
- **THEN** the message fades out and disappears

#### Scenario: Dismiss by click
- **WHEN** the saved message is clicked
- **THEN** the message disappears and the selection of the map does not change

#### Scenario: Not in the picture
- **WHEN** another export is done while a message is shown
- **THEN** the message is not in the resulting picture

#### Scenario: Does not overlap the status bar
- **WHEN** an export is done in a map in the pane at the bottom right of the window
- **THEN** the message appears above the status bar (backlinks, word count and so on) and does not overlap it

#### Scenario: Fade in
- **WHEN** an export starts
- **THEN** "Exporting…" appears, going gradually from transparent to opaque

#### Scenario: Changes to the result in place
- **WHEN** an export finishes
- **THEN** the box of "Exporting…" does not disappear and changes as it is to "Exported: " and the place

#### Scenario: Cancelled
- **WHEN** the save dialog is cancelled
- **THEN** the box of "Exporting…" disappears and no result message appears

#### Scenario: Too many nodes
- **WHEN** an export is refused because there are too many nodes
- **THEN** one message says so at the bottom right, and it disappears like the other results

### Requirement: Margin and size limit of the picture
The exported picture MUST have a 24px margin around it. A PNG picture MUST NOT exceed 16000 pixels on a side or 50 million pixels in total. For a map that would exceed this at double resolution, the resolution MUST be lowered until it fits (the map is not cropped).

#### Scenario: A very large map
- **WHEN** the whole of a map that is 10000px wide and 1000px high at 100% (margins included) is exported as PNG
- **THEN** a PNG of 16000 by 1600 pixels is created and it shows the whole map

### Requirement: Things that cannot be rendered
Fonts that the theme loads from outside MUST NOT be embedded in the picture (text in such a font may be rendered in a similar font). Videos and canvases from another origin whose content cannot be read MUST be left out of the picture, and the rest MUST be exported. When the export fails because an image or video cannot be rendered, it MUST be tried once more without the thumbnails. If the picture still cannot be made, a failure message MUST be shown and no file MUST be created (`Export messages`).

#### Scenario: A thumbnail that cannot be rendered
- **WHEN** a map with a thumbnail of an image that cannot be rendered is exported as PNG
- **THEN** a picture without the thumbnail is saved and the other nodes are in it

### Requirement: No export on mobile
On Obsidian's mobile app (a phone or a tablet) the menu of a node MUST NOT offer the items that export to PNG or PDF. Saving the file is built for desktop only. On desktop the menu MUST keep them.

#### Scenario: The node menu on a phone
- **WHEN** on a phone the menu of a node is opened by a long press
- **THEN** it has no item that exports to PNG or to PDF

#### Scenario: The node menu on desktop
- **WHEN** on desktop a node is right-clicked
- **THEN** the menu has the items that export to PNG and to PDF

### Requirement: Too many nodes
When the nodes that would be exported (the chosen node and its visible descendants) are more than 2,000, the export MUST NOT be done: no picture, no save dialog and no file. A message MUST say that there are too many nodes and that folding branches or exporting a branch helps (`Export messages`). Nodes behind a fold or outside the branch MUST NOT be counted. Refusing MUST NOT change the note or the selection, zoom, position or folding of the map.

#### Scenario: The whole of a large map
- **WHEN** a map shows more than 2,000 nodes and "Export whole map (PNG)" is chosen on the root
- **THEN** no file is created, no save dialog opens, and a message at the bottom right says that there are too many nodes to export

#### Scenario: A branch of a large map
- **WHEN** in the same map "Export branch (PNG)" is chosen on a heading with a few visible nodes below it
- **THEN** the branch is exported as before

#### Scenario: A large map with folds
- **WHEN** enough branches of the same map are folded that 2,000 nodes or fewer are visible, and the whole map is exported
- **THEN** the map is exported as before, with the fold marks
