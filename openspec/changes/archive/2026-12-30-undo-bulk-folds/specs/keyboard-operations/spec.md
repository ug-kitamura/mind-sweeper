## ADDED Requirements

### Requirement: Expand all and collapse all are steps of undo
"Expand all" and "Collapse all" MUST each be one step of undo and redo, wherever they are started from. "Undo" of such a step MUST bring back the folds of every node and the selection exactly as they were just before it, and "Redo" MUST bring them back as they were when "Undo" was asked. Neither MUST change the file. In every other respect it is a step like a change of the note (`Keeping the undo history when leaving a note` of `obsidian-integration` included).

#### Scenario: Undo right after collapse all
- **WHEN** on a map where "A" is folded and "B" is unfolded a node inside "B" is selected, "Collapse all" is pressed and then `Ctrl+Z`
- **THEN** "A" is folded, "B" is unfolded, the node inside "B" is selected again, and the file has not changed

#### Scenario: Redo
- **WHEN** after that `Ctrl+Shift+Z` is pressed
- **THEN** every node but the root is folded again and "B" is selected

#### Scenario: Undo right after expand all
- **WHEN** on a map where only "A" is folded "Expand all" is pressed and then `Ctrl+Z`
- **THEN** only "A" is folded

#### Scenario: Wherever it is started
- **WHEN** "Collapse all" is started from the header button, from the menu of the background, from the pane's menu and from the Obsidian command, each followed by "Undo"
- **THEN** each time the folds are as they were before it

#### Scenario: A bulk step after an edit
- **WHEN** the text of a node is changed, "Collapse all" is pressed, and `Ctrl+Z` is pressed twice
- **THEN** after the first press the folds and the selection are as they were before "Collapse all" and the node still has its new text; after the second the node has its old text and the folds are still those

#### Scenario: Several nodes selected
- **WHEN** two nodes deep in the map are selected together, "Collapse all" is pressed and then `Ctrl+Z`
- **THEN** both nodes are selected again

#### Scenario: The file was renamed in between
- **WHEN** "Collapse all" is pressed, the file is renamed, and `Ctrl+Z` is pressed
- **THEN** the folds return and the root still shows the new file name

#### Scenario: Another note in the same tab and back
- **WHEN** "Collapse all" is pressed in the map of note "A", note "B" is opened in the same tab, note "A" is opened again and `Ctrl+Z` is pressed
- **THEN** the folds of "A" are as they were before "Collapse all"

### Requirement: Folds that are not steps of undo
An "Expand all" or "Collapse all" that folds or unfolds nothing MUST NOT become a step and MUST leave "Redo" as it is. Folding or unfolding by any other means MUST NOT be a step: a click, the fold dot, `Space`, `Backspace`, `→`, the node menu, a fold asked by Obsidian's outline, and the unfolding that follows a search jump, a paste or a jump from the outline.

#### Scenario: A press that changes nothing
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and "Expand all" is pressed on the map, where nothing is folded
- **THEN** there is nothing to undo, and "Redo" still deletes the node

#### Scenario: A fold of one node is not a step
- **WHEN** right after a note is opened a node is folded with `Space` and `Ctrl+Z` is pressed
- **THEN** nothing changes and the node stays folded
