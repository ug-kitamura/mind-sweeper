## ADDED Requirements

### Requirement: A spinner while many nodes are prepared
When a change of the tree is about to create the elements of more than 2,000 nodes at once, the map MUST first show a spinner at the center of the pane, build the nodes only after the spinner has been painted, and remove it when the new nodes are placed. While it shows, keys, the pointer and the wheel MUST do nothing on the map. The result MUST be the same as without the spinner. With 2,000 nodes or fewer to create, no spinner MUST be shown and the change MUST NOT be delayed.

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

#### Scenario: Input while it shows
- **WHEN** a key is pressed or the map is clicked while the spinner shows
- **THEN** nothing is selected, edited, folded or moved by it

#### Scenario: The note is closed while it shows
- **WHEN** the tab is closed or another note is loaded while the spinner shows
- **THEN** no error occurs and no spinner is left behind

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
