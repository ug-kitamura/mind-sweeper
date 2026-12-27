## ADDED Requirements

### Requirement: No drag and drop on mobile
On Obsidian's mobile app, what is dropped on the map (files, and files of the vault) MUST NOT be imported or added to the note, and nothing inside the map MUST start the system's drag and drop (a long press that lifts a link, a picture or selected text). Bringing files in on mobile is left for a later change. On desktop, drag and drop MUST work as before.

#### Scenario: A file dropped on a phone
- **WHEN** on a phone a file is dropped on a node
- **THEN** no file is created in the vault and the note is unchanged

#### Scenario: Something in the map is lifted on a phone
- **WHEN** on a phone the system starts a drag from a link inside a node
- **THEN** the drag is cancelled

#### Scenario: Desktop
- **WHEN** on desktop a file is dropped on a node
- **THEN** it is imported and a node for it is added, as before
