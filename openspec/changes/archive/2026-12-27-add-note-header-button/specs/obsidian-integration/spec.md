## MODIFIED Requirements

### Requirement: Switching views
A Markdown note MUST be switchable between the mind map view and the Markdown view within the same pane. The entry points are the ribbon button, the command "Toggle between mind map and Markdown", "Open as mind map" in the file menu and in the header of a note, and "Open as Markdown" in the map header. When the active pane is not a note (as after touching the sidebar), the ribbon button and the command MUST act on the note pane that was used last. Switching alone MUST NOT change the file.

#### Scenario: Switch to the map
- **WHEN** a Markdown note is open and the command "Toggle between mind map and Markdown" is run
- **THEN** the same pane becomes the map view and the file does not change

#### Scenario: Back to Markdown
- **WHEN** "Open as Markdown" in the map header is pressed
- **THEN** the same pane returns to the Markdown view

#### Scenario: After touching the sidebar
- **WHEN** with a note open, the sidebar is clicked and then the ribbon button is pressed
- **THEN** the view of the note pane that was used last switches

## ADDED Requirements

### Requirement: Button in the header of a note
Every pane that shows a note in the Markdown view MUST have one "Open as mind map" button in its header, to the left of Obsidian's own buttons at the top right, with the picture of the ribbon button. Pressing it MUST switch that pane to the map view. This MUST be the same on desktop, phone and tablet. Notes opened later MUST get the button too. Disabling the plugin MUST remove the buttons. The name of the button MUST follow a change of the setting "Language" at once.

#### Scenario: Press the button
- **WHEN** the "Open as mind map" button in the header of a note is pressed
- **THEN** the same pane becomes the map view and the file does not change

#### Scenario: A note opened later
- **WHEN** another note is opened in a new tab
- **THEN** the header of that note has the button too, and the first note still has exactly one

#### Scenario: Back from the map
- **WHEN** a note is switched to the map and back to the Markdown view
- **THEN** the header of the note has exactly one button

#### Scenario: The plugin is disabled
- **WHEN** the plugin is disabled while notes are open
- **THEN** the headers of the notes no longer have the button

#### Scenario: The language changes
- **WHEN** the setting "Language" is changed from "日本語" to "English" while a note is open
- **THEN** the name of the button of that note is "Open as mind map"
