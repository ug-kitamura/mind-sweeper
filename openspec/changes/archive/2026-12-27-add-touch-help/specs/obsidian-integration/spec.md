## ADDED Requirements

### Requirement: Help on mobile shows the finger operations
On Obsidian's mobile app the help MUST show a table of the finger operations, in the same form as the table of keyboard shortcuts (the operation on the left, what it does on the right). On a phone it MUST show only these; on a tablet the table of keyboard shortcuts MUST follow below them. Its title, the item of the pane's menu and the name of the header button MUST be "Controls" there. The × MUST be at least 44px square. On desktop the help MUST NOT change.

#### Scenario: On a phone
- **WHEN** on a phone "Controls" is chosen from the pane's menu
- **THEN** a table titled "Controls" shows the finger operations, such as holding a node and lifting the finger for the menu of the node, and no keyboard shortcuts

#### Scenario: How to place a carried node
- **WHEN** someone reads the table on a phone or a tablet
- **THEN** it says that a node carried onto the right half of another node becomes its child, and onto the left half goes just above it

#### Scenario: On a tablet
- **WHEN** on a tablet the help button in the header is pressed
- **THEN** the finger operations are shown first and the keyboard shortcuts below them, and the table can be scrolled when it does not fit

#### Scenario: On desktop
- **WHEN** the help button is pressed on desktop, also with a touch screen
- **THEN** the table is titled "Keyboard shortcuts" and lists only the keyboard shortcuts

#### Scenario: Closing with a finger
- **WHEN** on a phone the backdrop outside the table, or the ×, is tapped
- **THEN** the table closes, and the selection and the view of the map are as before

## MODIFIED Requirements

### Requirement: Menu of the map on a phone
The map's items in the pane's menu (the three dots Obsidian draws in the header) MUST follow the order of the header buttons, after "Undo" and "Redo". On a phone they MUST be "Undo", "Redo", "Start presentation mode", "Expand all", "Collapse all", "Open as Markdown", "Controls" and "Open right sidebar", in this order. On a tablet and on desktop they MUST be "Undo", "Redo" and "Open as Markdown".

#### Scenario: The order on a phone
- **WHEN** the pane's menu is opened on a phone
- **THEN** the map's items are "Undo", "Redo", "Start presentation mode", "Expand all", "Collapse all", "Open as Markdown", "Controls" and "Open right sidebar", in this order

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
