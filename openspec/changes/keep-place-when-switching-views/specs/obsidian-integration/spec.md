## ADDED Requirements

### Requirement: The note opens at the selected node
When a pane is switched from the map to the Markdown view, by any entry point of `Switching views`, the note MUST show the first line of the selected node as Obsidian shows a heading chosen in the outline: scrolled into view, the cursor on it, with the short highlight. An input in progress MUST be committed first. Of several selected nodes, the one the selection was last moved to decides. With the root selected the note MUST open at its top without a highlight.

#### Scenario: A list item
- **WHEN** the list item "Buy milk", far below its heading "Shopping", is selected and "Open as Markdown" is pressed
- **THEN** the note shows the line of "Buy milk" with the cursor on it, and the line is highlighted for a moment

#### Scenario: A heading
- **WHEN** the heading "Plan" is selected and the command "Toggle between mind map and Markdown" is run
- **THEN** the note shows the line of "## Plan"

#### Scenario: A note that opens in the reading view
- **WHEN** notes are set to open in the reading view, "Plan" is selected and "Open as Markdown" is pressed
- **THEN** the note is scrolled to "Plan", which is highlighted for a moment

#### Scenario: The root
- **WHEN** the root is selected and "Open as Markdown" is pressed
- **THEN** the note opens at its top and no line is highlighted

#### Scenario: Several nodes selected
- **WHEN** "Buy milk" is selected, "Call the bank" is added to the selection with `Ctrl` and a click, and "Open as Markdown" is pressed
- **THEN** the note shows the line of "Call the bank"

#### Scenario: A node being typed
- **WHEN** a new node is being typed and the command "Toggle between mind map and Markdown" is run
- **THEN** the node is written to the file and the note shows its line

### Requirement: The map selects the node of the current line of the note
When a pane that shows a note in the Markdown view is switched to the map, by any entry point of `Switching views`, the map MUST select the node written on the current line of the note (`The current line of a note`): the last node that starts at or before that line, and the root when there is none. The node MUST be found by its line in the file, not by its text. When there is no such pane to read a line from, the map MUST open as `Saving the view state` says.

#### Scenario: The cursor on a list item
- **WHEN** the cursor is on the line of the list item "Buy milk" and "Open as mind map" in the header of the note is pressed
- **THEN** the map opens with "Buy milk" selected

#### Scenario: Two nodes with the same text
- **WHEN** a note has two list items "Notes" and the cursor is on the second one when the note is switched to the map
- **THEN** the second "Notes" is selected

#### Scenario: Inside a code block
- **WHEN** the cursor is on the third line of a code block when the note is switched to the map
- **THEN** the node of that code block is selected

#### Scenario: In the properties
- **WHEN** the cursor is in the properties at the top of the note when the note is switched to the map
- **THEN** the root is selected

#### Scenario: A blank line
- **WHEN** the cursor is on the blank line after the paragraph "Remember the receipt" when the note is switched to the map
- **THEN** "Remember the receipt" is selected

#### Scenario: Opened from the file list
- **WHEN** "Open as mind map" is chosen in the menu of a note in the file list while the pane shows another note
- **THEN** the map opens with the zoom, position and selection remembered for that note

### Requirement: The current line of a note
In the editing view (source mode and live preview) the current line of a note MUST be the line of the cursor while any part of that line is on screen, and otherwise the first line with text at the top of the pane. In the reading view it MUST be the first line shown at the top of the pane. A line of which only a sliver is left at the top does not count as shown.

#### Scenario: The cursor on screen
- **WHEN** the cursor is on a line that is on screen in the editing view
- **THEN** that line is the current line, wherever on the screen it is

#### Scenario: Scrolled away from the cursor
- **WHEN** the cursor was left at the top of a long note, the note is scrolled far down with the wheel or a finger, and it is switched to the map
- **THEN** the node of the first line at the top of the pane is selected, not the node of the cursor

#### Scenario: A blank line at the top of the pane
- **WHEN** the cursor is out of sight, and at the top of the pane are a blank line and below it "## Plan"
- **THEN** "Plan" is selected, not the node that has scrolled away above the blank line

#### Scenario: The reading view
- **WHEN** a note in the reading view is scrolled so that "## Plan" is the first line shown, and it is switched to the map
- **THEN** "Plan" is selected

### Requirement: Straight back from the end of a note in the reading view
In the reading view, a line near the end of a note cannot be scrolled up to the top of the pane. When a switch from the map showed such a line, it MUST stay the current line of the note as long as the note is not scrolled away from its end and its text does not change.

#### Scenario: A short note
- **WHEN** a note that fits the pane is switched from the map to the reading view with "Buy milk", its last item, selected, and switched straight back
- **THEN** "Buy milk" is selected at the same place of the pane, at the same zoom

#### Scenario: Scrolled up in between
- **WHEN** the reading view shows the last item of a long note after a switch, the note is scrolled up until "## Plan" is the first line shown, and it is switched to the map
- **THEN** "Plan" is selected

### Requirement: The current line is read without relying on Obsidian's internals
Whether the cursor's line is on screen, and whether the reading view is at its end, is not in Obsidian's public API. Every part used to find out MUST be looked for before it is used. When one is missing, the line of the cursor MUST be used in the editing view and the first line shown in the reading view, and no error MUST be shown. When a note is in a tab that is not in front, its reading view has no line shown, and the map MUST open as `Saving the view state` says.

#### Scenario: An editor of another shape
- **WHEN** the editor does not have the parts used to tell whether a line is on screen
- **THEN** the line of the cursor is the current line and nothing fails

### Requirement: Switching leaves the folds alone
Switching a pane between the map and the Markdown view MUST NOT fold or unfold any node, and MUST NOT change whether a tall code block, quote or table is shown in full. When the node of the current line is inside a folded branch, the map MUST select the nearest ancestor that is shown (the topmost folded one) instead. The selection made by a switch MUST NOT be a step of undo, and the file MUST NOT change.

#### Scenario: A line inside a folded branch
- **WHEN** the list item "Details" is folded on the map, the cursor is on a line under "Details" in the note, and the note is switched to the map
- **THEN** "Details" is selected and still folded

#### Scenario: A folded heading inside a folded heading
- **WHEN** "Plan" is folded, its sub-heading "Steps" is folded too, the cursor is on a line under "Steps", and the note is switched to the map
- **THEN** "Plan" is selected, and "Plan" and "Steps" are still folded

### Requirement: View of the map after switching from the note
When a switch from the note selects the node of the remembered view state, the remembered zoom and position MUST be restored unchanged. A root that was selected MUST stay selected while the current line is not below the first node. Another node MUST be selected and centered at the remembered zoom, or, when nothing is remembered, selected in the first view of a note with nothing centered. The orange of a jump MUST NOT be painted. The new selection MUST be remembered.

#### Scenario: To the note and straight back
- **WHEN** the map is zoomed in with "Buy milk" selected near a corner of the pane, switched to the Markdown view and switched back without moving in the note
- **THEN** "Buy milk" is selected at the same place of the pane, at the same zoom

#### Scenario: Back from the root
- **WHEN** the root is selected, the map is switched to the Markdown view of a note whose first line is a heading, and switched back without moving in the note
- **THEN** the root is selected and the map is where it was

#### Scenario: Back from the root, with properties
- **WHEN** the root is selected, the map is switched to the Markdown view of a note with properties, where the cursor is in the properties or on the first line below them, and switched back
- **THEN** the root is selected and the map is where it was

#### Scenario: Another node
- **WHEN** the map is switched to the Markdown view with "Buy milk" selected, the cursor is put on the line of "Call the bank" in another section, and the note is switched back
- **THEN** "Call the bank" is selected at the center of the pane, at the zoom the map had before, and its text is not orange

#### Scenario: A note that was never a map
- **WHEN** a note that has never been opened as a map is switched to the map with the cursor on the line of "Buy milk"
- **THEN** the whole map is fitted and "Buy milk" is selected, and that is what the note opens with the next time

#### Scenario: A note that was never a map, on a phone
- **WHEN** on a phone a large note that has never been opened as a map is switched to the map with the cursor on the line of "Buy milk"
- **THEN** the first view is that of `First view on a phone` and "Buy milk" is selected

## MODIFIED Requirements

### Requirement: Saving the view state
The zoom of the map, the position shown and the selected node MUST NOT be written to the `.md`; they MUST be saved per file in the plugin data. When a note is reopened as a map, the saved zoom, position and selection MUST be restored (it is not refitted to show the whole map then). The one exception is a pane switched from the Markdown view, where the selection, and with another node the position, follow the current line of the note (`View of the map after switching from the note`). A note with nothing saved MUST be shown so that the whole map fits. The position is remembered as the point on the map that was visible at the center of the screen, and it is restored so that the same point comes to the center even if the pane size has changed. The selection is remembered as the sequence of child indexes from the root, and the text of the note MUST NOT be copied into the data. When the selected node no longer exists, the root is selected; when it is inside a folded branch, the folded ancestor is selected. When a note was only opened, without panning, zooming or selecting, nothing is saved. When a file is renamed or moved the state MUST carry over to the new name, and when a file is deleted it MUST be discarded. Only the 300 most recent files are kept.

#### Scenario: Zoom, pan and reopen
- **WHEN** the map is zoomed in, the view is shifted, the node "Operations" is selected, the note is closed and opened as a map again
- **THEN** the same place is visible at the same zoom and "Operations" is selected. The file is unchanged

#### Scenario: A note opened for the first time
- **WHEN** a note with no saved view state is opened as a map
- **THEN** it is shown so that the whole map fits, and the root is selected

#### Scenario: Going to the Markdown view and back
- **WHEN** the map is zoomed in, switched to the Markdown view and, with nothing moved in the note, switched back to the map
- **THEN** it is shown at the same zoom and position as before switching, with the same node selected

#### Scenario: Rename the file
- **WHEN** the file of a note with a saved view state is renamed
- **THEN** the note under the new name opens at the same zoom and position
