## ADDED Requirements

### Requirement: Vertical gap between siblings
The vertical gap between two siblings that follow each other MUST be 6px when both are headings and 4px for every other pair, whatever kinds they are. A heading next to a sibling that is not a heading gets 4px.

#### Scenario: Headings in a row
- **WHEN** a note has three headings of the same level with nothing under them
- **THEN** the frames of the three nodes are 6px apart

#### Scenario: Bullets in a row
- **WHEN** a heading has three bullets as children
- **THEN** the three bullets are 4px apart

#### Scenario: Text before headings
- **WHEN** a note starts with a line of text followed by two headings
- **THEN** the text and the first heading are 4px apart, and the two headings 6px
