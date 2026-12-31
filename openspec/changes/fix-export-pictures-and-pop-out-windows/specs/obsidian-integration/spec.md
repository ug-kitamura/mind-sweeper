## ADDED Requirements

### Requirement: The help and the viewer follow the map to its window
The table of keyboard shortcuts and the viewer of images and videos MUST open in the window the map is in at that moment, also right after the tab was moved to a new window or back.

#### Scenario: Moved to a new window
- **WHEN** the tab of a map is moved to a new window and "?" is pressed there, or a thumbnail is clicked
- **THEN** the help, or the viewer, opens in the new window and nothing appears in the window the map came from

#### Scenario: Moved back
- **WHEN** that tab is moved back to the main window and "?" is pressed
- **THEN** the help opens in the main window
