## MODIFIED Requirements

### Requirement: Kind labels
A label that shows the kind MUST appear at the head of bullet and numbered nodes. A bullet has a circle and a numbered item has its actual number. Labels MUST be a gray paler than the text (between the theme's `--text-muted` and `--text-faint`, closer to `--text-muted`); the number MUST be about 90% of the text size and the circle 30% of the text height, with the gap to the text tightened to about 4px. The number, though smaller, MUST be vertically centered on the first line of the text. The circle MUST be drawn as a true circle regardless of the text size and the display scaling (drawn as an SVG circle; a CSS rounded square becomes an ellipse when its size has fractional pixels). The vertical position of the circle MUST be measured from the baseline of the text, not the center of the line box, with the center of the circle about 0.38 times the text size above the baseline (so that its height relative to the text does not change with the font). It MUST be the same in the main window and in a pop-out window. Heading, text, code, quote and table nodes and the root MUST NOT have a label. A bullet with a checkbox has no circle and shows only the checkbox mark. The label is hidden on a node being edited (because the marker appears in the input).

#### Scenario: Bullet
- **WHEN** a bullet node is shown
- **THEN** a circle, more modest in size and darkness than the text, appears to the left of the text, right next to it

#### Scenario: Shape and height of the circle
- **WHEN** a bullet node is shown at a fractional zoom or display scaling
- **THEN** the circle has equal height and width and sits at about the middle of the cap height of the first line of the text

#### Scenario: The circle in a pop-out window
- **WHEN** a map with a bullet is moved to a new window
- **THEN** the circle stays at the middle of the first line of the text, where it was in the main window

#### Scenario: Number
- **WHEN** a numbered node is shown
- **THEN** the number is a little smaller than the text, in a slightly paler gray, at the same height as the first line of the text

#### Scenario: Renumbering
- **WHEN** numbered nodes are reordered
- **THEN** the numbers of the labels change to match the new order

#### Scenario: Headings, text and tables
- **WHEN** a heading node, a text node and a table node are shown
- **THEN** none of them has a label
