## ADDED Requirements

### Requirement: Restoring the screen when the view is replaced
When Obsidian replaces the view of the pane during a presentation (going back in the history, for example), what was hidden MUST be restored (`Screen during a presentation`) even if the pane's element has already been taken out of the window by then. After that, no element of the window MUST carry a marker that hides the surroundings, so that the view that replaced the map is visible.

#### Scenario: The view is taken out and then closed
- **WHEN** during a presentation the pane's element is taken out of its tab and then the view is closed
- **THEN** no element of the window carries a marker of the presentation, and what is put into the tab afterwards is visible

### Requirement: Header during a presentation on a phone
On a phone, the header during a presentation MUST show only search, the button that ends the presentation (⏸) and fit to view, in this order from the left. On ending, the header MUST return to the three buttons of the normal view on a phone (`Header buttons on a phone`), without the ⏸.

#### Scenario: Presenting on a phone
- **WHEN** a presentation is started on a phone
- **THEN** the header shows search, ⏸ and fit to view, and nothing else of the map

#### Scenario: Ending on a phone
- **WHEN** the ⏸ is pressed during a presentation on a phone
- **THEN** the normal view returns and the header shows search, fit to view and "Open as Markdown"

