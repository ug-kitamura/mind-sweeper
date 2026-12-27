## ADDED Requirements

### Requirement: Edit button on mobile
On Obsidian's mobile app (a phone or a tablet) the map MUST show an "Edit" button at the bottom left, joined to the right of "Undo" and "Redo" with no gap, so the three read as one block. It MUST act on the selected node as `F2` does. Pressing it MUST NOT pan the view or change the selection by itself. It MUST NOT be shown during a presentation, and MUST NOT exist on desktop.

#### Scenario: Edit the selected node on a phone
- **WHEN** on a phone a node is tapped and "Edit" is pressed
- **THEN** the input field of that node is shown with its text

#### Scenario: One block of three
- **WHEN** a map is opened on a phone or a tablet
- **THEN** "Undo", "Redo" and "Edit" stand in this order on one line with no gap between them

#### Scenario: During a presentation
- **WHEN** a presentation is started on a tablet
- **THEN** the button is not shown

#### Scenario: Desktop
- **WHEN** a map is opened on desktop
- **THEN** there is no such button

### Requirement: Edit button during an input
While an input field is shown, "Edit" MUST be marked as on, and pressing it MUST commit the input like `Enter`. Pressing it MUST NOT take the focus out of the input field by itself.

#### Scenario: Commit with the button
- **WHEN** on a phone the text of a node is being changed and "Edit" is pressed
- **THEN** the input field closes and the node has the new text

### Requirement: Room for the on-screen keyboard
While an input field is shown and the on-screen keyboard covers the lower part of the map, the node being edited MUST be moved into the part of the map that is still visible above the keyboard. When the keyboard goes away the view MUST NOT jump back.

#### Scenario: The keyboard covers the node
- **WHEN** on a phone a node in the lower half of the map is edited and the on-screen keyboard covers the lower half
- **THEN** the view moves up until the node is above the keyboard

### Requirement: Bottom buttons stay clear of Obsidian's navigation bar
On a phone, when Obsidian's own navigation bar floats over the bottom of the map's pane, the "Undo", "Redo" and "Edit" buttons and the messages MUST be shown above that bar, by as much as the bar covers. When the bar is hidden or not there (while the on-screen keyboard is open, on a tablet, on desktop) they MUST sit at their usual distance from the bottom of the pane.

#### Scenario: The bar floats over the pane
- **WHEN** a map is opened on a phone and Obsidian's navigation bar covers the lowest 85px of the pane
- **THEN** the three buttons at the bottom left are 85px higher than usual, none of them is under the bar, and each can be pressed

#### Scenario: The bar is hidden
- **WHEN** Obsidian hides its navigation bar
- **THEN** the buttons come back down to their usual place

#### Scenario: A tablet
- **WHEN** a map is opened on a tablet, where Obsidian shows no such bar
- **THEN** the buttons are at their usual place

### Requirement: Menu from a long press of a finger
On Obsidian's mobile app, a finger held on a node without moving MUST open the menu of that node, as a right-click there does (the node becomes the selected one unless it is one of several selected), and a finger held on the background MUST open the menu of the whole map. Lifting the finger after the menu has opened MUST NOT select, fold, open a link or pan. The system's own menu MUST NOT be shown. A finger that has moved MUST NOT open a menu. A mouse on a tablet MUST behave as on desktop.

#### Scenario: A long press on a node
- **WHEN** on a phone one node is selected and a finger is held on another node without moving
- **THEN** the menu of the node under the finger opens (with "Add child node" and "Delete"), and that node is selected

#### Scenario: A long press on the background
- **WHEN** on a phone a finger is held on the background without moving
- **THEN** the menu of the whole map opens (with "Undo" and "Redo") and the selection stays

#### Scenario: The finger moved
- **WHEN** on a phone a finger lands on a node, moves, and is lifted
- **THEN** no menu is shown

#### Scenario: A mouse on a tablet
- **WHEN** on a tablet a node is right-clicked with a mouse
- **THEN** the node menu opens


## MODIFIED Requirements

### Requirement: A finger does not edit on mobile
On Obsidian's mobile app, a finger or a pen MUST NOT start editing and MUST NOT move a node. A tap on a selected node without children and a long press MUST NOT edit. A drag that starts on a node MUST pan the view like a drag on the background, without selecting that node. A tap MUST still select, fold and unfold, toggle a checkbox, open a link and open the viewer. A mouse on mobile, and a finger or a pen on desktop, MUST behave as before.

#### Scenario: Tap a selected node without children on a phone
- **WHEN** on a phone a node without children is tapped, and tapped again
- **THEN** the node is selected and no input field is shown

#### Scenario: Long press on a phone
- **WHEN** on a phone a finger is held on a node for a second and lifted
- **THEN** the node is selected, no input field is shown and the note is unchanged

#### Scenario: Drag from a node on a phone
- **WHEN** on a phone, with the root selected, a finger is put on the node "Purpose" and moved 100px
- **THEN** the view has moved 100px, the root is still selected, and the note is unchanged

#### Scenario: Tap a selected node with children on a phone
- **WHEN** on a phone a selected node with children is tapped
- **THEN** it is folded

#### Scenario: A pen on a tablet
- **WHEN** on a tablet a node without children is tapped twice with a pen, and then the pen is dragged from a node
- **THEN** no input field is shown, no node has moved, and the view has panned

#### Scenario: A finger on desktop
- **WHEN** on desktop a finger is held on a node for 0.5 seconds
- **THEN** editing starts, as with the mouse
