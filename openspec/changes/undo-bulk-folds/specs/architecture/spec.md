## ADDED Requirements

### Requirement: A step of folds alone uses the same undo records
"Expand all" and "Collapse all" MUST be recorded for undo in the same records, and in the same order, as the changes of the note, also in view-only mode (where "Undo" and "Redo" stay refused). They change neither the tree's content nor the Markdown. The notification after "Undo" or "Redo" of such a step MUST say that the folds changed and MUST NOT say that the content did. No other fold MUST be recorded.

#### Scenario: A step of folds alone does not touch the file
- **WHEN** "Collapse all" is done, then "Undo" once
- **THEN** the folds and the selection return to what they were, the folds are remembered again, and no save of the note is asked

#### Scenario: Between two changes of the note
- **WHEN** a node is renamed, "Collapse all" is done, another node is deleted, and "Undo" is done three times
- **THEN** the deletion, the folding and the renaming are taken back in this order, one per "Undo"
