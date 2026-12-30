## ADDED Requirements

### Requirement: A spinner while many nodes are prepared
When a change of the tree is about to create the elements of more than 2,000 nodes at once, the map MUST first show a spinner at the center of the pane, build the nodes only after it has been painted, and remove it when they are placed. The result MUST be the same as without it. With 2,000 nodes or fewer, no spinner MUST be shown and the change MUST NOT be delayed.

#### Scenario: Expand all on a large note
- **WHEN** "Expand all" is used on a folded note of several thousand nodes
- **THEN** a spinner is at the center of the pane on the next frame, before the nodes appear, and it is gone when the unfolded map is fitted, as it is fitted without a spinner

#### Scenario: A note that opens unfolded
- **WHEN** a note is opened whose remembered folds leave more than 2,000 nodes shown
- **THEN** the spinner shows in the empty pane until the map appears

#### Scenario: Any other change that brings many nodes
- **WHEN** a branch with more than 2,000 hidden nodes is unfolded, or an undo or a redo brings back more than 2,000 nodes
- **THEN** the spinner shows in the same way

#### Scenario: A small change is not delayed
- **WHEN** "Expand all" creates 2,000 nodes or fewer
- **THEN** no spinner appears, and the nodes are created in the same task as before

#### Scenario: Another change of the tree while the spinner shows
- **WHEN** "Expand all" is used on a large note and a heading is folded in Obsidian's outline while the spinner shows
- **THEN** the map appears with that heading folded, fitted whole

#### Scenario: The note is closed while it shows
- **WHEN** the tab is closed or another note is loaded while the spinner shows
- **THEN** no error occurs and no spinner is left behind

### Requirement: An input field does not wait for the spinner
When an input field is open, or opens on one of the nodes that are about to be made, the nodes MUST be built at once, without a spinner, and the field MUST have the focus.

#### Scenario: An input field on one of the new nodes
- **WHEN** a child is added with `Tab` to a folded node with more than 2,000 hidden children, or the note is changed outside by that many nodes while a node is being edited
- **THEN** the input field is open and takes the next key, and no spinner appears

#### Scenario: A node added by a command while the spinner shows
- **WHEN** "Expand all" is used on a large note and "Add child" or "Add sibling" is run from outside the map before the nodes are there
- **THEN** the spinner goes away, and what is typed next is the title of the new node

### Requirement: Input while the spinner shows
While the spinner over the map shows, keys, the pointer and the wheel MUST do nothing on the map, neither then nor afterwards. A press on the map that is going on when the spinner appears MUST be dropped. Keys pressed outside the map MUST work as without the spinner. What is typed in the search field MUST be kept. "Fit to view" from outside the map (the header, the command palette) MUST fit the whole map as it is when the nodes are there.

#### Scenario: Input while it shows
- **WHEN** a key is pressed or the map is clicked while the spinner shows
- **THEN** nothing is selected, edited, folded or moved by it

#### Scenario: A press that began before
- **WHEN** a node is being dragged, or is held down, when the spinner appears, and it is let go while the spinner shows
- **THEN** nothing is moved, folded or opened

#### Scenario: A key outside the map
- **WHEN** the title field of the pane has the focus and `Enter` is pressed while the spinner shows
- **THEN** the key does what it does without the spinner

#### Scenario: Fit to view while it shows
- **WHEN** "Expand all" is used on a large note, or a very large branch is unfolded, and "Fit to view" in the header is pressed while the spinner shows
- **THEN** the map that appears is fitted whole, as when "Fit to view" is pressed after it has appeared

#### Scenario: Typing in the search field while it shows
- **WHEN** the search bar is open and its field has the focus while the spinner shows
- **THEN** the characters typed are in the field, and the search goes to the match when the map is there

### Requirement: A spinner in a progress message
A message at the bottom right that stays until its work ends (the progress of an export, and of copying an imported file into the vault) MUST show the same spinner to the left of its text. When the text is replaced by the result, the spinner MUST go away.

#### Scenario: Export
- **WHEN** a branch is exported
- **THEN** the message "Exporting…" shows the spinner, and the message with the result does not

### Requirement: The spinner turns while the app is busy
The spinner MUST turn by an animation that the browser runs apart from the page's script, so that it keeps turning while the nodes are built. It MUST turn whether the setting "Animation" is on or off. It MUST have a name for screen readers.

#### Scenario: The setting is off
- **WHEN** the setting "Animation" is off and "Expand all" is used on a large note
- **THEN** the spinner shows and turns
