## ADDED Requirements

### Requirement: First view on a phone
On a phone, a note with nothing saved (`Saving the view state`) MUST NOT be shown smaller than 100%, so that the text can be read. When the whole map does not fit at 100%, the root MUST be placed at the middle of the left edge. When a view state is saved, it MUST be restored as on desktop. "Fit to view" and entering or leaving a presentation MUST fit the whole map as on desktop.

#### Scenario: A large map opened for the first time on a phone
- **WHEN** on a phone a note whose map does not fit the screen at 100%, and which has no saved view state, is opened as a map
- **THEN** the zoom is 100% and the root is at the middle of the left edge

#### Scenario: Fit to view on a phone
- **WHEN** "Fit to view" is pressed on that map
- **THEN** the whole map is visible, at a zoom below 100%
