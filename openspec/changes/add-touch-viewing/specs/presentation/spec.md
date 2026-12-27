## ADDED Requirements

### Requirement: Restoring the screen when the view is replaced
When Obsidian replaces the view of the pane during a presentation (going back in the history, for example), what was hidden MUST be restored (`Screen during a presentation`) even if the pane's element has already been taken out of the window by then. After that, no element of the window MUST carry a marker that hides the surroundings, so that the view that replaced the map is visible.

#### Scenario: The view is taken out and then closed
- **WHEN** during a presentation the pane's element is taken out of its tab and then the view is closed
- **THEN** no element of the window carries a marker of the presentation, and what is put into the tab afterwards is visible
