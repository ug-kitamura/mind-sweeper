# search Specification

## Purpose
Finds text in the map and jumps to the matching nodes in order. Defines how the search bar appears, how matches are decided, how the target is shown (unfold, select, center, keep the zoom) and the keyword color.

## Requirements

### Requirement: Search bar
A search bar MUST be available at the top center of the map. It MUST be hidden normally and shown with `Ctrl+F` or the search button in the map header. When shown, focus MUST go to the input, and if earlier text remains, all of it MUST be selected. The bar MUST hold the input, the count, and the previous, next and close buttons. `Esc` (inside the bar or on the map) or the close button MUST close it. On closing, the keyword color MUST be removed, focus MUST return to the map and the selection MUST stay as it is. Clicks, drags and wheel movement over the bar MUST NOT act on the map. When `Ctrl+F` is pressed while editing, the edit MUST be committed before the bar is shown. Searching MUST NOT change the file.

#### Scenario: Open
- **WHEN** `Ctrl+F` is pressed on the map
- **THEN** the search bar appears at the top center and the input has focus

#### Scenario: Close
- **WHEN** after the search jumped to "Mouse", `Esc` is pressed
- **THEN** the bar disappears, the keyword color disappears, "Mouse" stays selected and the arrow keys move around the map

#### Scenario: The file does not change
- **WHEN** someone searches, jumps to the next and previous matches, and closes the bar
- **THEN** the file is exactly the same as when it was opened

#### Scenario: Header button
- **WHEN** the search button at the top right of the map is pressed
- **THEN** the search bar appears and the input has focus

### Requirement: Matching rule
The typed text MUST be searched for in the text of all nodes including the root (nodes inside folded branches, and code, quotes and tables too). Upper and lower case MUST NOT be distinguished. A node MUST count as one match however many times it contains the keyword. When the text is empty, there MUST be no matches, with no color and no count. The search MUST run again on every keystroke. When nodes change while the search bar is open, the matches MUST be counted again.

#### Scenario: Upper and lower case
- **WHEN** `markdown` is typed
- **THEN** the node "Edit Markdown directly in the map" matches

#### Scenario: Inside a folded branch
- **WHEN** "Operations" is folded and then `drag` is typed
- **THEN** "Operations" unfolds and "Move by drag" inside it is selected

#### Scenario: No matches
- **WHEN** text that no node contains is typed
- **THEN** the count shows "No matches" and the selection does not move

### Requirement: Jump to a match
When text is typed, the search MUST jump to the selected node itself or the first match after it in document order (or to the first match if there is none). `Enter`, `F3` and the next button MUST jump to the next match in document order; `Shift+Enter`, `Shift+F3` and the previous button MUST jump to the previous one. After the last match it MUST wrap to the first, and before the first to the last. For the target node, folded ancestors MUST be unfolded, the node MUST be selected and placed at the center of the screen. The zoom MUST NOT change. When the target is a tall code, quote or table node, it MUST be shown in full. The count MUST be shown as "current / total". `F3` and `Shift+F3` MUST work while the search bar is shown even when focus is on the map. An `Enter` that confirms an IME conversion MUST NOT jump.

#### Scenario: Next
- **WHEN** `node` is typed and `Enter` is pressed twice
- **THEN** the search jumps to the first, second and third match in document order, and the count changes to "1 / 3", "2 / 3", "3 / 3"

#### Scenario: Wrap around
- **WHEN** `Enter` is pressed on the last match
- **THEN** the search jumps to the first match

#### Scenario: Previous
- **WHEN** `Shift+Enter` is pressed on the first match
- **THEN** the search jumps to the last match

#### Scenario: Centered, zoom unchanged
- **WHEN** someone searches and jumps while zoomed in
- **THEN** the target node is at the center of the screen and the map stays zoomed in

### Requirement: How matches look
The target node MUST be shown in the same color as a selected node. The text that matches the keyword MUST be painted orange in all visible nodes. This color MUST be distinguishable from the yellow of highlights (`==text==`). The coloring MUST be done without rewriting the DOM of the rendered text.

#### Scenario: Keyword color
- **WHEN** `node` is typed
- **THEN** the text "node" in the visible nodes is painted orange and the target node has the selection color

#### Scenario: Next to a highlight
- **WHEN** `point` is typed in a map that has the node `==important== point`
- **THEN** "important" looks yellow and "point" looks orange

### Requirement: Search bar in a narrow pane
The search bar MUST stay inside the map with 10px free on each side, however narrow the pane is. In a pane narrower than the bar's usual width (a phone), the bar MUST be as wide as that allows and the input MUST get narrower; the count and the previous, next and close buttons MUST keep their size. In a wider pane the bar MUST keep its usual width at the center. On a phone, while the bar is shown, the icon panel MUST sit below the bar so that the two do not overlap.

#### Scenario: A phone
- **WHEN** the search bar is opened on a phone 390px wide
- **THEN** the bar is 370px wide with 10px free on each side, its three buttons are 26px wide, and the button that opens the panel is below the bar

#### Scenario: A wide pane
- **WHEN** the search bar is opened in a pane 1000px wide
- **THEN** the bar is at the center with an input 220px wide, as before

#### Scenario: The bar is closed on a phone
- **WHEN** the search bar is closed on a phone
- **THEN** the panel is back at the top right corner

### Requirement: The target stays centered until the user moves the view
After a jump, the target node MUST stay at the center of the screen for 1.5 seconds even if a thumbnail loads later and changes the size of nodes. This MUST end as soon as the user selects another node or moves the view (a drag, the wheel, a pinch, or an arrow key that scrolls the view), and the view MUST then stay where the user put it. The same MUST hold after switching in the modal of `media`.

#### Scenario: Sizes settle after a jump
- **WHEN** the search jumps to a node and a thumbnail near it finishes loading a moment later
- **THEN** the target node is still at the center of the screen

#### Scenario: An arrow key scrolls the view right after a jump
- **WHEN** the search jumps to a node with nothing to its right, the bar is closed, `→` is pressed at once and then a thumbnail finishes loading
- **THEN** the view stays where the key scrolled it and does not go back to the node

#### Scenario: The wheel right after a jump
- **WHEN** the search jumps to a node, the wheel is turned at once and then a thumbnail finishes loading
- **THEN** the view stays where the wheel scrolled it

### Requirement: The orange on a phone and a tablet
On a phone and a tablet the orange of the search keyword, and of the text of a node jumped to on Obsidian's request, MUST be shown at the same places and in the same color as on desktop, behind the text and above the node's own background. It MUST follow the node when the view moves or zooms, MUST NOT be drawn over the hidden part of tall code, quotes and tables, and MUST NOT make the text of the map selectable.

#### Scenario: Keyword on a phone
- **WHEN** "node" is searched for on a phone
- **THEN** the text "node" in the visible nodes has an orange ground, and a long press on such a node still lifts it without selecting text

#### Scenario: Jump on a tablet
- **WHEN** a heading is chosen in Obsidian's outline on a tablet
- **THEN** the whole text of that heading's node has an orange ground, which disappears when another node is selected

#### Scenario: The view zooms
- **WHEN** the view is pinched while a keyword is painted
- **THEN** the orange stays on the matching text
