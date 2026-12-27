## MODIFIED Requirements

### Requirement: Help button and the table of keyboard shortcuts
A help button MUST be placed in the map header to the right of the "Open as Markdown" button (to the left of Obsidian's three-dot menu). Its picture MUST be a bare "?", without a circle around it, and MUST be the same on every supported version of Obsidian. Pressing the button MUST show the table of keyboard shortcuts at the center of the window. Each row of the table MUST have the key on the left and the description on the right. Around the table there MUST be the same very pale backdrop as the modal for images and videos. When pressed while editing, the edit MUST be committed before the table is shown. The table MUST NOT change the file. During a presentation, neither the button nor the table MUST be shown (`Screen during a presentation` in `presentation`).

#### Scenario: Show the table
- **WHEN** the help button in the header is pressed
- **THEN** the table of keyboard shortcuts appears at the center of the window, with keys (such as `Ctrl+→`) on the left and descriptions on the right

#### Scenario: Place of the button
- **WHEN** someone looks at the header in the normal view
- **THEN** from the left it shows search, presentation mode, expand all, collapse all, fit to view, open as Markdown, help

#### Scenario: Picture of the button
- **WHEN** someone looks at the help button
- **THEN** it shows a "?" with no circle around it

#### Scenario: During a presentation
- **WHEN** someone looks at the header during a presentation
- **THEN** there is no help button

#### Scenario: Pressed while editing
- **WHEN** the help button is pressed in the middle of writing the text of a node
- **THEN** the written text is committed and the table appears
