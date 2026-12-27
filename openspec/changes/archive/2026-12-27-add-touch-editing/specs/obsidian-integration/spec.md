## MODIFIED Requirements

### Requirement: Menu of the map on a phone
The map's items in the pane's menu (the three dots Obsidian draws in the header) MUST follow the order of the header buttons, after "Undo" and "Redo". On a phone they MUST be "Undo", "Redo", "Start presentation mode", "Expand all", "Collapse all", "Open as Markdown", "Keyboard shortcuts" and "Open right sidebar", in this order. On a tablet and on desktop they MUST be "Undo", "Redo" and "Open as Markdown".

#### Scenario: The order on a phone
- **WHEN** the pane's menu is opened on a phone
- **THEN** the map's items are "Undo", "Redo", "Start presentation mode", "Expand all", "Collapse all", "Open as Markdown", "Keyboard shortcuts" and "Open right sidebar", in this order

#### Scenario: Collapse all from the menu
- **WHEN** on a phone "Collapse all" is chosen from the pane's menu
- **THEN** every node below the root is folded

#### Scenario: Open the right sidebar
- **WHEN** on a phone "Open right sidebar" is chosen from the pane's menu
- **THEN** Obsidian's right sidebar is opened (the outline and the properties are there)

#### Scenario: Start a presentation from the menu
- **WHEN** on a phone "Start presentation mode" is chosen from the pane's menu
- **THEN** presentation mode starts

#### Scenario: The menu on desktop
- **WHEN** the pane's menu is opened on desktop
- **THEN** the map's items are "Undo", "Redo" and "Open as Markdown", in this order, and none of the other items of the phone
