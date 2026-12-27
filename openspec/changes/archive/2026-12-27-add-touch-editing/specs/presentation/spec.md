## MODIFIED Requirements

### Requirement: Size of the header during a presentation
On desktop, during a presentation the note name and path text on the left of the header, and the buttons on the right, MUST be larger than in the normal view. The text is 20px, the button icons are 28px and the header is 56px high. On ending, they MUST return to the original size. On Obsidian's mobile app (a phone or a tablet) the header MUST keep the sizes of the normal view during a presentation: its text, its buttons and its height.

#### Scenario: Becomes larger
- **WHEN** presentation mode is entered on desktop
- **THEN** the note name and the buttons in the header look larger than in the normal view

#### Scenario: Returns
- **WHEN** presentation mode is ended on desktop
- **THEN** the note name and the buttons in the header return to the size they had before entering

#### Scenario: A tablet
- **WHEN** presentation mode is entered on a tablet
- **THEN** the note name, the buttons and the height of the header are the same as in the normal view

#### Scenario: A phone
- **WHEN** presentation mode is entered on a phone
- **THEN** the note name, the buttons and the height of the header are the same as in the normal view
