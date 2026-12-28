## ADDED Requirements

### Requirement: Automatic view motions are stopped through one table
The computations of the view (fitting, zooming around a point, bringing a node into view, centering) MUST be functions in `src/ui/rules/camera.ts` that take numbers only. Which actions (a press, a pan, a zoom, a fit, loading a note) stop which automatic motions of the view (the pan animation, momentum, keeping a node centered, fitting again after layout) MUST be written in one table there, and the viewport MUST stop them only through that table.

#### Scenario: Testing a computation
- **WHEN** `npm run test:unit` is run
- **THEN** the zoom and the position that fit a map of a given size into a pane of a given size are verified without launching a browser

#### Scenario: Adding an automatic motion
- **WHEN** a new automatic motion is added to the viewport
- **THEN** what stops it is written as entries of the table, and no other place sets it aside
