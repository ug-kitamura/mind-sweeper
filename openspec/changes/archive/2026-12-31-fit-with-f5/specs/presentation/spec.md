## MODIFIED Requirements

### Requirement: What works during a presentation
During a presentation, the following operations MUST work the same as in the normal view: moving the selection with arrow keys, `Home`, `End`, `Ctrl+Home`, `Ctrl+End`, selecting by click, folding and unfolding (`Space`, `Backspace`, `→`, a click on the selected node, a click on the circle at the right end, the mark below long code, quotes and tables), expand all, collapse all and fit to view (the header buttons, and `F5` for fit to view), panning the view by drag and wheel, zooming with `Ctrl` + wheel, search (`Ctrl+F`, `F3`, the header button), and the modal opened by clicking a thumbnail (enlarging, playing, switching to previous and next, resizing). The folding state MUST be saved as before.

#### Scenario: Fold and unfold
- **WHEN** during a presentation a node with children is selected and `Space` is pressed
- **THEN** that node is folded. Pressing again unfolds it

#### Scenario: Search
- **WHEN** during a presentation `Ctrl+F` is pressed and text is typed
- **THEN** the search jumps to the matching node

#### Scenario: Images and videos
- **WHEN** during a presentation a thumbnail is clicked and `→` is pressed
- **THEN** the modal opens and switches to the next image or video

#### Scenario: Zoom
- **WHEN** during a presentation the wheel is turned while holding `Ctrl`
- **THEN** the zoom of the map changes

#### Scenario: Fit to view with the key
- **WHEN** during a presentation the map is zoomed in and `F5` is pressed
- **THEN** the whole map fits the screen and the presentation goes on
