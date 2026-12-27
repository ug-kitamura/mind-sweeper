## ADDED Requirements

### Requirement: Undo and redo in the pane's menu
On every device (desktop, tablet and phone), the pane's menu (the three dots Obsidian draws in the header) MUST offer "Undo" and "Redo". They MUST do what `Ctrl+Z` and `Ctrl+Shift+Z` do, and each MUST be shown disabled when there is nothing to undo or nothing to redo. The header MUST NOT gain buttons for them.

#### Scenario: Undo from the pane's menu
- **WHEN** a node is deleted and "Undo" is chosen from the pane's menu
- **THEN** the node is back

#### Scenario: Nothing to undo
- **WHEN** a note is opened and the pane's menu is opened before anything is changed
- **THEN** "Undo" and "Redo" are disabled

### Requirement: Undo and redo buttons on mobile
On Obsidian's mobile app (a phone or a tablet), the map MUST show two buttons, "Undo" and "Redo", at the bottom left, over the map, whatever is selected. Pressing them MUST do what `Ctrl+Z` and `Ctrl+Shift+Z` do. Each button MUST be at least 44px wide and high. Pressing a button MUST NOT pan the map. On desktop the buttons MUST NOT exist.

#### Scenario: The buttons on a phone
- **WHEN** a note is opened as a map on a phone
- **THEN** the "Undo" and "Redo" buttons are at the bottom left of the map, each at least 44px wide and high

#### Scenario: Undo and redo with the buttons
- **WHEN** on a tablet a node is deleted, the "Undo" button is pressed, and then the "Redo" button is pressed
- **THEN** the first press brings the node back and the second removes it again, and the view has not moved by the presses

#### Scenario: Desktop
- **WHEN** a note is opened as a map on desktop
- **THEN** the map has no such buttons

### Requirement: Look of the undo and redo buttons
A button with nothing to undo or nothing to redo MUST look dimmed, and MUST change to the normal look as soon as there is something. During a presentation the two buttons MUST NOT be shown.

#### Scenario: Nothing to undo
- **WHEN** a note is opened as a map on a phone
- **THEN** both buttons are dimmed

#### Scenario: A change lights the button
- **WHEN** on a phone the icon of a node is set from the panel
- **THEN** the "Undo" button is no longer dimmed, and "Redo" still is

#### Scenario: After undo
- **WHEN** on a phone the only change is undone with the "Undo" button
- **THEN** "Undo" is dimmed and "Redo" is not

#### Scenario: During a presentation
- **WHEN** a presentation is started on a phone
- **THEN** the two buttons are not shown, and they are back when it ends

### Requirement: Undo while a new node is being named
When "Undo" is asked for while the title of a newly added node is still being typed, only that new node MUST be removed. The change made before the node was added MUST stay.

#### Scenario: Undo with an empty new node
- **WHEN** a node is deleted, a child is added to another node, and "Undo" is pressed on a tablet before anything is typed
- **THEN** the new child is gone and the deleted node is still deleted

#### Scenario: Undo with a typed new node
- **WHEN** a child is added, "Memo" is typed without committing, and "Undo" is pressed on a tablet
- **THEN** the new child is gone

## MODIFIED Requirements

### Requirement: Menu of the map on a phone
On a phone, the pane's menu (the three dots Obsidian draws in the header) MUST offer "Expand all", "Collapse all", "Start presentation mode", "Open right sidebar" and "Keyboard shortcuts", besides "Open as Markdown". The first three and the last MUST do what their header buttons do on desktop. "Open right sidebar" MUST open Obsidian's right sidebar (the outline and the properties are there). On a tablet and on desktop the menu MUST NOT gain these items.

#### Scenario: Collapse all from the menu
- **WHEN** on a phone "Collapse all" is chosen from the pane's menu
- **THEN** every node below the root is folded

#### Scenario: Open the right sidebar
- **WHEN** on a phone "Open right sidebar" is chosen from the pane's menu
- **THEN** Obsidian's right sidebar is opened

#### Scenario: Start a presentation from the menu
- **WHEN** on a phone "Start presentation mode" is chosen from the pane's menu
- **THEN** presentation mode starts

#### Scenario: The menu on desktop
- **WHEN** the pane's menu is opened on desktop
- **THEN** it has "Open as Markdown", "Undo" and "Redo", and none of the five items of the phone
