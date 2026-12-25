## ADDED Requirements

### Requirement: Undo after coming back looks the same
"Undo" and "Redo" done after coming back to a note with a kept history (`Keeping the undo history when leaving a note`) MUST look the same as when the note was never left: the nodes the step does not affect MUST stay on screen as they are (the map is not rebuilt and does not blink), and the nodes that move MUST do so with the usual animation when the "Animation" setting is on.

#### Scenario: The first undo after coming back
- **WHEN** a node is moved in the map of note "A", note "B" is opened in the same tab, note "A" is opened again and `Ctrl+Z` is pressed
- **THEN** the moved node glides back to its place and the other nodes stay on screen without disappearing for a moment

#### Scenario: The first redo after the Markdown view
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, the pane is switched to the Markdown view and back without editing, and `Ctrl+Shift+Z` is pressed
- **THEN** the node disappears and the nodes below it glide up, as they do without switching
