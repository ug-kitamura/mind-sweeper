## ADDED Requirements

### Requirement: Key that fits the view
`F5` on the map MUST do the same as the "Fit to view" button (`Map-wide buttons and commands` in `obsidian-integration`), in the normal view and during a presentation. The selection MUST stay as it is, also when several nodes are selected. It MUST take priority over Obsidian's assignment for the same key. While a node is being edited, and while the focus is in the search bar, the map MUST NOT take the key.

#### Scenario: Fit with the key
- **WHEN** the map is zoomed in and `F5` is pressed
- **THEN** the whole map fits the screen, at the same zoom and position as with the "Fit to view" button

#### Scenario: Several nodes selected
- **WHEN** two nodes are selected and `F5` is pressed
- **THEN** the whole map fits the screen and both nodes are still selected

#### Scenario: While editing
- **WHEN** a node is being edited and `F5` is pressed
- **THEN** the view does not change and editing goes on

#### Scenario: In the search bar
- **WHEN** the focus is in the search bar and `F5` is pressed
- **THEN** the view does not change
