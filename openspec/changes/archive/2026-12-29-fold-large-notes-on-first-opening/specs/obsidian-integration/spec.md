## MODIFIED Requirements

### Requirement: Saving the folding
The folding state MUST NOT be written to the `.md`; it MUST be saved per file in the plugin data (the folding of the root included). When a note is reopened, the saved folding MUST be restored. Once a note has been opened as a map, its folding MUST be saved even when no node is folded, so that a map unfolded on purpose is told apart from a note that was never opened. When a file is renamed or moved, the folding MUST carry over to the new name, and when a file is deleted it MUST be discarded. Only the 300 most recent files are kept.

#### Scenario: Fold and reopen
- **WHEN** "Operations" is folded, the note is closed and opened as a map again
- **THEN** "Operations" is folded and the file is unchanged

#### Scenario: Rename the file
- **WHEN** the file of a note with folded nodes is renamed
- **THEN** the same nodes are folded in the note under the new name

#### Scenario: Nothing folded is remembered too
- **WHEN** a note is opened as a map for the first time and no node is folded
- **THEN** the plugin data holds an empty list of folds for that file

## ADDED Requirements

### Requirement: First opening of a large note
When a note that has no folding saved is opened as a map and it has more than 1000 nodes (the root not counted), the map MUST open unfolded only down to the second level below the root: the root's children and their children are visible, and every deeper node that has children is folded. A note of 1000 nodes or fewer MUST open fully unfolded. A note that has folding saved, even an empty one, MUST open as saved whatever its size. A change of the file from outside while the map is open MUST NOT fold anything. When the map is opened folded this way it MUST be shown like a note opened for the first time (`Saving the view state`), even if a view state is saved for the file. The rule and the number are the same on desktop, a tablet and a phone, and there is no setting.

#### Scenario: A large note opened for the first time
- **WHEN** a note of more than 1000 nodes with no folding saved is opened as a map
- **THEN** the root, its children and their children are visible, every node of the second level that has children is folded, and the file is unchanged

#### Scenario: Unfolding one branch shows one more level
- **WHEN** on that map a folded node of the second level is unfolded
- **THEN** its children appear, and those of them that have children are folded

#### Scenario: Unfolded on purpose stays unfolded
- **WHEN** "Expand all" is used on that map, the note is closed and opened as a map again
- **THEN** every node is unfolded

#### Scenario: A small note
- **WHEN** a note of 1000 nodes or fewer with no folding saved is opened as a map
- **THEN** every node is unfolded
