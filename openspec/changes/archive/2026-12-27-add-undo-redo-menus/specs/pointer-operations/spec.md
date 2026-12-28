## ADDED Requirements

### Requirement: Right-click menu on the background
Right-clicking the background of the map (neither a node nor the input field) MUST open a menu with these items in this order: "Undo", "Redo", "Search", "Start presentation mode", "Expand all", "Collapse all", "Fit to view" and "Open as Markdown". The last six MUST do what the header buttons of the same names do, and MUST come in the order of the header. The right-click MUST NOT change the selection. During a presentation the menu MUST NOT be shown.

#### Scenario: Items of the menu
- **WHEN** the background is right-clicked
- **THEN** a menu opens with "Undo", "Redo", "Search", "Start presentation mode", "Expand all", "Collapse all", "Fit to view" and "Open as Markdown", in this order

#### Scenario: Collapse all from the menu
- **WHEN** the background is right-clicked and "Collapse all" is chosen
- **THEN** every node below the root is folded

#### Scenario: The selection stays
- **WHEN** a node is selected and the background is right-clicked
- **THEN** the same node stays selected

#### Scenario: During a presentation
- **WHEN** the background is right-clicked during a presentation
- **THEN** no menu is shown

### Requirement: Undo and redo in the background menu
"Undo" and "Redo" in the menu of the background MUST do what `Ctrl+Z` and `Ctrl+Shift+Z` do. Each MUST be shown disabled when there is nothing to undo or nothing to redo. An input in progress MUST be committed before the menu opens. The menu of a node (`Right-click menu`) MUST NOT have "Undo" or "Redo".

#### Scenario: Nothing to undo
- **WHEN** a note is opened and the background is right-clicked before anything is changed
- **THEN** "Undo" and "Redo" are disabled

#### Scenario: Undo and redo from the menu
- **WHEN** a node is deleted, the background is right-clicked and "Undo" is chosen, and then the background is right-clicked and "Redo" is chosen
- **THEN** the first choice brings the node back and the second removes it again

#### Scenario: An input in progress
- **WHEN** the text of a node is being changed, the background is right-clicked and "Undo" is chosen
- **THEN** the node has the text from before the change

#### Scenario: The menu of a node
- **WHEN** a node is right-clicked
- **THEN** its menu has neither "Undo" nor "Redo"
