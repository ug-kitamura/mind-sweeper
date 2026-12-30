## ADDED Requirements

### Requirement: Every fold is a step of undo
Folding or unfolding a node MUST be one step of undo and redo, by whatever means: a click, the fold dot, `Space`, `Backspace`, `→`, the node menu, a touch, a fold asked by Obsidian's outline, and the unfolding of ancestors by a jump (search, a link). "Undo" MUST bring back the folds and the selection as they were just before the step, "Redo" as they were when "Undo" was asked. The file MUST NOT change. The step is kept like a change of the note when the map leaves the note.

#### Scenario: Undo of one fold
- **WHEN** a node inside "A" is selected, "A" is folded with its fold dot and `Ctrl+Z` is pressed
- **THEN** "A" is unfolded, the node inside it is selected again, and the file has not changed

#### Scenario: Redo of one fold
- **WHEN** after that `Ctrl+Shift+Z` is pressed
- **THEN** "A" is folded again and "A" is selected

#### Scenario: Folds after collapse all go back one at a time
- **WHEN** "Collapse all" is pressed, "A" is unfolded, "B" inside "A" is unfolded, and `Ctrl+Z` is pressed three times
- **THEN** after the first press "B" is folded and "A" is still unfolded, after the second "A" is folded too, and after the third the folds are as they were before "Collapse all"

#### Scenario: Every way of folding
- **WHEN** a node is folded with `Space`, with `Backspace`, by a click on the selected node, from the node menu and by a touch on its fold dot, and unfolded with `→`, each followed by `Ctrl+Z`
- **THEN** each time the fold is as it was before

#### Scenario: Folds and edits in order
- **WHEN** a node is renamed, "A" is folded, another node is deleted, and `Ctrl+Z` is pressed three times
- **THEN** the deletion, the fold and the renaming are taken back in this order, one per press

#### Scenario: A jump that unfolds
- **WHEN** "N" is selected, a search jump goes to a hit under two folded ancestors, and `Ctrl+Z` is pressed
- **THEN** both ancestors are folded again and "N" is selected

#### Scenario: A fold made in Obsidian's outline
- **WHEN** the heading "Plan" is folded in Obsidian's outline and `Ctrl+Z` is pressed on the map
- **THEN** "Plan" is unfolded on the map

#### Scenario: A fold after an undo
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and a node is folded
- **THEN** there is nothing to redo

#### Scenario: Another note in the same tab and back
- **WHEN** "A" is folded in the map of a note, another note is opened in the same tab, the first note is opened again and `Ctrl+Z` is pressed
- **THEN** "A" is unfolded

### Requirement: What is not a step of undo
A fold command that folds or unfolds nothing MUST NOT become a step and MUST leave "Redo" as it is: "Expand all" or "Collapse all" on a map that is already so, a jump whose target is not inside a fold. The unfolding that is part of a change of the note (a child added to a folded node, a paste or a move into one) MUST belong to the step of that change. The folds a note is opened with, and showing tall code, a quote or a table in full, MUST NOT be steps.

#### Scenario: A press that changes nothing
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and "Expand all" is pressed on the map, where nothing is folded
- **THEN** there is nothing to undo, and "Redo" still deletes the node

#### Scenario: A jump that unfolds nothing
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and a search jump goes to a node that is not inside a fold
- **THEN** "Redo" still deletes the node

#### Scenario: A child added to a folded node
- **WHEN** a child is added to the folded node "A", its text is typed, and `Ctrl+Z` is pressed once
- **THEN** the child is gone and "A" is folded

#### Scenario: Tall code shown in full
- **WHEN** right after a note is opened a tall code block is shown in full with `Space` and `Ctrl+Z` is pressed
- **THEN** nothing changes

## REMOVED Requirements

### Requirement: Folds that are not steps of undo
**Reason**: Every fold is a step of undo now; the requirement said that a fold of one node is not.
**Migration**: `Every fold is a step of undo` and `What is not a step of undo` replace it.
