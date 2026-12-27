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

