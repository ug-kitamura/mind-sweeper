## ADDED Requirements

### Requirement: Edit buttons on mobile
On Obsidian's mobile app (a phone or a tablet) the map MUST show four buttons at the bottom left, right of the "Undo" and "Redo" buttons, in this order: "Edit", "Add child node", "Add sibling node" and "Delete". They MUST act on the selected node as `F2`, `Tab`, `Enter` and `Delete` do. Pressing one MUST NOT pan the view or change the selection by itself. They MUST NOT be shown during a presentation, and MUST NOT exist on desktop.

#### Scenario: Edit the selected node on a phone
- **WHEN** on a phone a node is tapped and "Edit" is pressed
- **THEN** the input field of that node is shown with its text

#### Scenario: Add a child on a phone
- **WHEN** on a phone a node is tapped and "Add child node" is pressed
- **THEN** an empty child is added to it and its input field is shown

#### Scenario: Add a sibling on a phone
- **WHEN** on a phone a node below the root is tapped and "Add sibling node" is pressed
- **THEN** an empty node is added just below it and its input field is shown

#### Scenario: Delete on a phone
- **WHEN** on a phone a node with children is tapped and "Delete" is pressed
- **THEN** the node and its children are removed, and "Undo" brings them back

#### Scenario: During a presentation
- **WHEN** a presentation is started on a tablet
- **THEN** the four buttons are not shown

#### Scenario: Desktop
- **WHEN** a map is opened on desktop
- **THEN** there are no such buttons

### Requirement: Edit buttons that cannot act are dimmed
A button whose action is not possible for the selected node MUST be dimmed and MUST do nothing when pressed: "Delete" on the root, and "Add child node" on a node of code, a quote or a table. "Add sibling node" on the root MUST add a child, as `Enter` does.

#### Scenario: The root is selected
- **WHEN** on a phone the root is selected
- **THEN** "Delete" is dimmed, pressing it changes nothing, and "Edit", "Add child node" and "Add sibling node" are not dimmed

#### Scenario: A code block is selected
- **WHEN** on a phone a node of code is selected
- **THEN** "Add child node" is dimmed and pressing it adds nothing

### Requirement: Edit buttons during an input
While an input field is shown, "Edit" MUST be marked as on, and pressing it MUST commit the input like `Enter`. "Add child node" and "Add sibling node" MUST commit the input and then add the node. "Delete" MUST be dimmed and MUST do nothing. Pressing a button MUST NOT take the focus out of the input field by itself.

#### Scenario: Commit with the button
- **WHEN** on a phone the text of a node is being changed and "Edit" is pressed
- **THEN** the input field closes and the node has the new text

#### Scenario: Add a sibling while typing
- **WHEN** on a phone the text of a node is being changed and "Add sibling node" is pressed
- **THEN** the node has the new text, an empty node is added just below it and its input field is shown

#### Scenario: Delete while typing
- **WHEN** on a phone an input field is shown and "Delete" is pressed
- **THEN** nothing is removed and the input field stays

### Requirement: Room for the on-screen keyboard
While an input field is shown and the on-screen keyboard covers the lower part of the map, the node being edited MUST be moved into the part of the map that is still visible above the keyboard. When the keyboard goes away the view MUST NOT jump back.

#### Scenario: The keyboard covers the node
- **WHEN** on a phone a node in the lower half of the map is edited and the on-screen keyboard covers the lower half
- **THEN** the view moves up until the node is above the keyboard

### Requirement: Bottom buttons stay clear of Obsidian's navigation bar
On a phone, when Obsidian's own navigation bar floats over the bottom of the map's pane, the "Undo" and "Redo" buttons, the edit buttons and the messages MUST be shown above that bar, by as much as the bar covers. When the bar is hidden or not there (while the on-screen keyboard is open, on a tablet, on desktop) they MUST sit at their usual distance from the bottom of the pane.

#### Scenario: The bar floats over the pane
- **WHEN** a map is opened on a phone and Obsidian's navigation bar covers the lowest 85px of the pane
- **THEN** the six buttons at the bottom left are 85px higher than usual, none of them is under the bar, and each can be pressed

#### Scenario: The bar is hidden
- **WHEN** Obsidian hides its navigation bar
- **THEN** the buttons come back down to their usual place

#### Scenario: A tablet
- **WHEN** a map is opened on a tablet, where Obsidian shows no such bar
- **THEN** the buttons are at their usual place

### Requirement: No menu from a long press of a finger
On Obsidian's mobile app, a long press of a finger on a node or on the background MUST NOT open the node menu, the menu of the whole map or the system's own menu. A right-click of a mouse on a tablet, and the menu key, MUST still open the menu. Desktop MUST behave as before.

#### Scenario: A long press on a node
- **WHEN** on a phone a finger is held on a node for a second and lifted
- **THEN** the node is selected and no menu is shown

#### Scenario: A long press on the background
- **WHEN** on a phone a finger is held on the background for a second and lifted
- **THEN** no menu is shown

#### Scenario: A mouse on a tablet
- **WHEN** on a tablet a node is right-clicked with a mouse
- **THEN** the node menu opens
