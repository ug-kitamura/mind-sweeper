## ADDED Requirements

### Requirement: Keeping the undo history when leaving a note
When the map leaves a note and the note is later opened as a map again, "Undo" and "Redo" MUST continue from where they were, as long as the content of the note is exactly what the map last had; otherwise the kept history MUST be discarded. The history MUST be kept in memory only (neither in the `.md` nor in the plugin data), for the 20 most recently left notes. It MUST follow a rename of the file and be discarded when the file is deleted.

#### Scenario: Another note in the same tab and back
- **WHEN** a node is deleted in the map of note "A", note "B" is opened in the same tab, note "A" is opened again and `Ctrl+Z` is pressed
- **THEN** the deleted node returns and the file of "A" is exactly as before the deletion

#### Scenario: Going to the Markdown view and back
- **WHEN** a node is added in the map, the pane is switched to the Markdown view and back to the map without editing, and `Ctrl+Z` is pressed
- **THEN** the added node disappears

#### Scenario: Redo after coming back
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, another note is opened in the same tab, the first note is opened again and `Ctrl+Shift+Z` is pressed
- **THEN** the node is deleted again

#### Scenario: The note was changed while away
- **WHEN** a node is deleted in the map, the pane is switched to the Markdown view, a line is added there, the pane is switched back to the map and `Ctrl+Z` is pressed
- **THEN** nothing changes

#### Scenario: Rename while away
- **WHEN** a node is deleted in the map of note "A", note "B" is opened in the same tab, the file of "A" is renamed, the renamed note is opened as a map and `Ctrl+Z` is pressed
- **THEN** the deleted node returns

#### Scenario: Obsidian is restarted
- **WHEN** a node is deleted in the map, Obsidian is closed and started again, and `Ctrl+Z` is pressed in the map of the same note
- **THEN** nothing changes

#### Scenario: A reload after an outside change
- **WHEN** a node is deleted in the map and, while the map stays open, another app rewrites the note
- **THEN** the map shows the new content and `Ctrl+Z` changes nothing (as before)
