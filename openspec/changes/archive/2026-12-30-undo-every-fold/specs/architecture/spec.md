## ADDED Requirements

### Requirement: Limits of the undo records
At most 100 changes of the note MUST be kept for undo, and at most 500 steps in all (changes of the note and steps of folds alone together). When either number is passed, the oldest step MUST be dropped. Steps of folds alone MUST NOT count against the 100 changes of the note.

#### Scenario: Folds do not push edits out
- **WHEN** a node is renamed, a node is folded and unfolded 200 times, and "Undo" is done 201 times
- **THEN** the node has its old name again

#### Scenario: The oldest step is dropped
- **WHEN** 101 changes of the note are made and "Undo" is done as often as it does something
- **THEN** the first change is still there

#### Scenario: The limit of all steps
- **WHEN** a node is renamed, a node is folded and unfolded 500 times, and "Undo" is done as often as it does something
- **THEN** the node still has its new name

## MODIFIED Requirements

### Requirement: A step of folds alone uses the same undo records
Every step that changes folds alone MUST be recorded for undo in the same order as the changes of the note, also in view-only mode (where "Undo" and "Redo" stay refused). Its record MUST hold the folds, the selection and, for "Expand all" and "Collapse all", the view, and MUST NOT hold a copy of the tree. The notification after "Undo" or "Redo" of such a step MUST say that the folds changed and MUST NOT say that the content did.

#### Scenario: A step of folds alone does not touch the file
- **WHEN** "Collapse all" is done, then "Undo" once
- **THEN** the folds and the selection return to what they were, the folds are remembered again, and no save of the note is asked

#### Scenario: Between two changes of the note
- **WHEN** a node is renamed, "Collapse all" is done, another node is deleted, and "Undo" is done three times
- **THEN** the deletion, the folding and the renaming are taken back in this order, one per "Undo"

#### Scenario: A fold of one node
- **WHEN** one node is folded, then "Undo" once
- **THEN** the node is unfolded, the folds are remembered again, and no save of the note is asked

#### Scenario: Many folds in a large note
- **WHEN** in a note of several thousand nodes a node is folded and unfolded a hundred times
- **THEN** no record of these steps holds a copy of the tree
