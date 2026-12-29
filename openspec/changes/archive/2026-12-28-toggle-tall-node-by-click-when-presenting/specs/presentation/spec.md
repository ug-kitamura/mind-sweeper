## ADDED Requirements

### Requirement: Click on a tall node during a presentation
During a presentation, clicking or tapping a selected code, quote or table node taller than the configured height MUST toggle it between shown in full and cut at that height, as for the folding of a node with children. If it is not selected, the click MUST only select it. The view afterwards MUST be as after `Space`. The normal view MUST NOT change (`Click` of `pointer-operations`).

#### Scenario: Click a tall code node twice
- **WHEN** during a presentation a code node that is cut at the configured height and is not selected is clicked twice
- **THEN** the first click selects it, and the second shows the whole code

#### Scenario: Click once more
- **WHEN** during a presentation a selected code node shown in full is clicked
- **THEN** it is cut at the configured height again

#### Scenario: Tap a tall table
- **WHEN** during a presentation on a phone a selected table node that is cut at the configured height is tapped
- **THEN** the whole table becomes visible

#### Scenario: Short code
- **WHEN** during a presentation a selected code node of three lines is clicked
- **THEN** nothing changes

#### Scenario: Normal view
- **WHEN** outside a presentation a selected code node that is cut at the configured height is clicked with the mouse
- **THEN** editing starts and the node stays cut

## MODIFIED Requirements

### Requirement: Links do not open during a presentation
During a presentation, clicking a link in the text of a node (internal links, outside addresses, `mailto:`) MUST NOT open it. The same MUST hold for a click with `Ctrl` and a middle click. A click on a link MUST be treated the same as a click elsewhere on the node (select; fold or unfold if it is selected and has children; show in full or cut if it is selected and is a code, quote or table node taller than the configured height).

#### Scenario: Internal link
- **WHEN** during a presentation `[[Related note]]` in the text of a node is clicked
- **THEN** "Related note" does not open and that node is selected

#### Scenario: Outside address
- **WHEN** during a presentation `https://example.com` in the text of a node is clicked
- **THEN** the browser does not open

#### Scenario: Link inside a tall quote
- **WHEN** during a presentation a link inside a selected quote node that is cut at the configured height is clicked
- **THEN** the link does not open and the whole quote becomes visible
