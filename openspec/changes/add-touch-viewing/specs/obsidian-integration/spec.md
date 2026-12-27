## ADDED Requirements

### Requirement: First view on a phone
On a phone, a note with nothing saved (`Saving the view state`) MUST NOT be shown smaller than 100%, so that the text can be read. When the whole map does not fit at 100%, the root MUST be placed at the middle of the left edge. When a view state is saved, it MUST be restored as on desktop. "Fit to view" and entering or leaving a presentation MUST fit the whole map as on desktop.

#### Scenario: A large map opened for the first time on a phone
- **WHEN** on a phone a note whose map does not fit the screen at 100%, and which has no saved view state, is opened as a map
- **THEN** the zoom is 100% and the root is at the middle of the left edge

#### Scenario: Fit to view on a phone
- **WHEN** "Fit to view" is pressed on that map
- **THEN** the whole map is visible, at a zoom below 100%

### Requirement: Obsidian's swipes are off on the map
On Obsidian's mobile app, a swipe that starts on the map MUST NOT trigger Obsidian's own swipe actions (opening the left or the right sidebar with one finger, going back and forward with two), so that fingers only move and zoom the map. The map's element MUST carry the attribute `data-ignore-swipe` for that. The header of the pane keeps Obsidian's swipes, except during a presentation, when the whole pane MUST carry the attribute. On desktop the attribute MUST NOT be set.

#### Scenario: The map on a phone
- **WHEN** a note is opened as a map on a phone
- **THEN** the element that holds the map has the attribute `data-ignore-swipe`, and the header of the pane does not

#### Scenario: During a presentation on a phone
- **WHEN** a presentation is started on a phone
- **THEN** the whole pane, header included, is inside an element with the attribute `data-ignore-swipe`, and after the presentation ends only the map is

#### Scenario: Desktop
- **WHEN** a note is opened as a map on desktop
- **THEN** no element of the pane has the attribute `data-ignore-swipe`

### Requirement: Header buttons on a phone
On a phone, the map header MUST show only three of the map's buttons: search, fit to view and "Open as Markdown", in this order from the left. The zoom display, "Expand all", "Collapse all", the help button and the button that starts a presentation MUST NOT be in the header. On a tablet and on desktop the header MUST NOT change.

#### Scenario: The header on a phone
- **WHEN** a note is opened as a map on a phone
- **THEN** the header shows the buttons search, fit to view and "Open as Markdown", and neither the zoom nor any other button of the map

#### Scenario: The header on a tablet
- **WHEN** a note is opened as a map on a tablet
- **THEN** the header shows the zoom and the seven buttons, as on desktop

### Requirement: Menu of the map on a phone
On a phone, the pane's menu (the three dots Obsidian draws in the header) MUST offer "Expand all", "Collapse all", "Start presentation mode", "Open right sidebar" and "Keyboard shortcuts", besides "Open as Markdown". The first three and the last MUST do what their header buttons do on desktop. "Open right sidebar" MUST open Obsidian's right sidebar (the outline and the properties are there). On a tablet and on desktop the menu MUST NOT gain these items.

#### Scenario: Collapse all from the menu
- **WHEN** on a phone "Collapse all" is chosen from the pane's menu
- **THEN** every node below the root is folded

#### Scenario: Open the right sidebar
- **WHEN** on a phone "Open right sidebar" is chosen from the pane's menu
- **THEN** Obsidian's right sidebar is opened

#### Scenario: Start a presentation from the menu
- **WHEN** on a phone "Start presentation mode" is chosen from the pane's menu
- **THEN** presentation mode starts

#### Scenario: The menu on desktop
- **WHEN** the pane's menu is opened on desktop
- **THEN** it has "Open as Markdown" and none of the five items above
