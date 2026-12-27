## ADDED Requirements

### Requirement: View after expand all and collapse all
"Expand all" MUST, after unfolding, fit the map the same way as "Fit to view" of `Map-wide buttons and commands` (the same zoom limits, centered), in the normal view and during a presentation alike. If the sizes of the unfolded nodes settle a little later, the map MUST be fitted again, unless the user has moved the view or changed the map (a fold, an edit) in the meantime. After "Collapse all", the remaining nodes MUST be shown centered at the largest zoom that fits, between 50% and 100%.

#### Scenario: Expand all on a tall map
- **WHEN** "Expand all" is pressed on a map that, fully unfolded, is taller than the pane at 50% and narrower than the pane
- **THEN** the whole map fits the pane and is centered, at a zoom below 50%

#### Scenario: Expand all is the same as fit to view
- **WHEN** "Expand all" is pressed, and then "Fit to view" is pressed
- **THEN** "Fit to view" changes neither the zoom nor the position

#### Scenario: Expand all during a presentation
- **WHEN** "Expand all" is pressed during a presentation
- **THEN** the whole map fits the pane and is centered, the same way as in the normal view

#### Scenario: Thumbnails load after expand all
- **WHEN** "Expand all" is pressed and a thumbnail in an unfolded branch loads a moment later and makes its node larger
- **THEN** the whole map, with the larger node, still fits the pane

#### Scenario: The user moves the view after expand all
- **WHEN** "Expand all" is pressed and the user scrolls the view with the wheel right after
- **THEN** the view stays where the user moved it

#### Scenario: The user folds a node after expand all
- **WHEN** "Expand all" is pressed and the user folds one branch right after
- **THEN** the zoom and the position of the root stay as they were (the map is not fitted again)

#### Scenario: View after collapse all
- **WHEN** "Collapse all" is pressed on a map whose root and children fit the pane at 100%
- **THEN** the root and its children are shown centered at 100% (not enlarged)

### Requirement: Position when the whole map does not fit
When the map is fitted (by a header button or command, on entering or leaving a presentation, or on opening a note with no saved view) and does not fit the pane at the lowest zoom of that case, it MUST be shown at that zoom, with each direction decided separately: centered where it fits; otherwise the root at the left edge of the pane (horizontal) or at its middle height (vertical).

#### Scenario: Too tall but narrow enough
- **WHEN** "Fit to view" is pressed on a map that at 20% is taller than the pane and narrower than the pane
- **THEN** the map is shown at 20%, centered horizontally, with the root at the middle height of the pane

#### Scenario: Too wide and too tall
- **WHEN** "Fit to view" is pressed on a map that at 20% is both wider and taller than the pane
- **THEN** the map is shown at 20%, with the root at the middle of the left edge of the pane

#### Scenario: A tall note opened for the first time
- **WHEN** a note with no saved view is opened as a map, and at 50% the map is taller than the pane and narrower than the pane
- **THEN** the map is shown at 50%, centered horizontally, with the root at the middle height of the pane
