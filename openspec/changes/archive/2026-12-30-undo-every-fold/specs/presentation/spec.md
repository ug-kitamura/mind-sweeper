## RENAMED Requirements

- FROM: `### Requirement: Expand all and collapse all during a presentation can be undone afterwards`
- TO: `### Requirement: Folds during a presentation can be undone afterwards`

## MODIFIED Requirements

### Requirement: Folds during a presentation can be undone afterwards
A fold made during a presentation (a node, "Expand all", "Collapse all") MUST become a step of undo as in the normal view (`Every fold is a step of undo` of `keyboard-operations`). "Undo" and "Redo" stay without effect during the presentation (`No editing during a presentation`); after it ends they MUST work on those steps, and comments MUST then be shown as in the normal view. The view of the presentation MUST NOT be put back by such an "Undo".

#### Scenario: Collapse all in a presentation, undo after it
- **WHEN** on a map where only "A" is folded a presentation is started, "Collapse all" is pressed, `Ctrl+Z` is pressed, the presentation is ended and `Ctrl+Z` is pressed again
- **THEN** the first `Ctrl+Z` changes nothing; after the second only "A" is folded, and a comment node of the map is shown

#### Scenario: Nothing is offered during the presentation
- **WHEN** "Expand all" is pressed during a presentation on a tablet, on a map with a folded branch
- **THEN** the "Undo" and "Redo" buttons are still not shown

#### Scenario: The view after the presentation
- **WHEN** "Collapse all" is pressed during a presentation, the presentation is ended and `Ctrl+Z` is pressed
- **THEN** the map is fitted like a note opened for the first time, not at the zoom of the presentation, and the selected node is inside the pane, also on a long note with tables and code

#### Scenario: Folds of single nodes in a presentation
- **WHEN** during a presentation "A" is unfolded with `Space` and then "B" inside it, `Ctrl+Z` is pressed, the presentation is ended and `Ctrl+Z` is pressed twice
- **THEN** the press during the presentation changes nothing; after it "B" is folded by the first press and "A" by the second, and the zoom is not changed by either
