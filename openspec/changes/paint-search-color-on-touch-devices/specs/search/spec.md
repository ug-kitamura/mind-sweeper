## ADDED Requirements

### Requirement: The orange on a phone and a tablet
On a phone and a tablet the orange of the search keyword, and of the text of a node jumped to on Obsidian's request, MUST be shown at the same places and in the same color as on desktop, behind the text and above the node's own background. It MUST follow the node when the view moves or zooms, MUST NOT be drawn over the hidden part of tall code, quotes and tables, and MUST NOT make the text of the map selectable.

#### Scenario: Keyword on a phone
- **WHEN** "node" is searched for on a phone
- **THEN** the text "node" in the visible nodes has an orange ground, and a long press on such a node still lifts it without selecting text

#### Scenario: Jump on a tablet
- **WHEN** a heading is chosen in Obsidian's outline on a tablet
- **THEN** the whole text of that heading's node has an orange ground, which disappears when another node is selected

#### Scenario: The view zooms
- **WHEN** the view is pinched while a keyword is painted
- **THEN** the orange stays on the matching text
