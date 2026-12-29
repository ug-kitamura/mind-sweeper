## ADDED Requirements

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

## MODIFIED Requirements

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
