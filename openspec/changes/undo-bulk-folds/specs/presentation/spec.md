## ADDED Requirements

### Requirement: Expand all and collapse all during a presentation can be undone afterwards
"Expand all" and "Collapse all" used during a presentation MUST become steps of undo as in the normal view (`Expand all and collapse all are steps of undo` of `keyboard-operations`). "Undo" and "Redo" stay without effect during the presentation (`No editing during a presentation`); after it ends they MUST work on those steps, and comments MUST then be shown as in the normal view.

#### Scenario: Collapse all in a presentation, undo after it
- **WHEN** on a map where only "A" is folded a presentation is started, "Collapse all" is pressed, `Ctrl+Z` is pressed, the presentation is ended and `Ctrl+Z` is pressed again
- **THEN** the first `Ctrl+Z` changes nothing; after the second only "A" is folded, and a comment node of the map is shown

#### Scenario: Nothing is offered during the presentation
- **WHEN** "Expand all" is pressed during a presentation on a tablet
- **THEN** the "Undo" and "Redo" buttons are still not shown
