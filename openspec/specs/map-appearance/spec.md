# map-appearance Specification

## Purpose
Defines the layout and look of the map (one direction from left to right, nodes shown with an underline, kind labels, checkbox marks, the size of headings and the root, the fold circle). It reduces decoration so that the user can concentrate on the structure of the text.

## Requirements

### Requirement: Left-to-right layout
The map MUST be laid out in one direction only, with the root on the left and children lined up to the right. Nodes are not distributed to both sides, and there is no setting for that.

#### Scenario: A root with many children
- **WHEN** a note with 10 first-level nodes is opened
- **THEN** all 10 are lined up on the right side of the root, from the top in file order

#### Scenario: An earlier setting remains
- **WHEN** a new version is used with a settings file in which an earlier version had the direction set to "distribute to both sides"
- **THEN** there is no error and nodes are lined up on the right side only

### Requirement: Look of nodes
Nodes other than headings MUST NOT be boxed and MUST be shown with a thin line under the text (headings and the root are shown with a frame). Branches MUST NOT be color-coded; lines and text MUST use the colors of the Obsidian theme. Only the selected node gets a pale background color. The selection background MUST be a further diluted version of the theme's text selection color (a pale accent color), so that table lines and code text do not sink into the background. When several nodes are selected, all of them MUST get the same background color. Long text wraps at the configured characters per line. The vertical gap between siblings is tight, so that many nodes fit on one screen in a note with one sentence per node.

#### Scenario: No color coding
- **WHEN** a note with five first-level branches is opened
- **THEN** the lines and text of the five branches are shown in the same color

#### Scenario: Selection
- **WHEN** a bullet node is selected
- **THEN** only that node gets a pale accent-colored background, and other bullet and text nodes do not

#### Scenario: Multiple selection
- **WHEN** three nodes are selected
- **THEN** the three nodes get the same pale background color and other nodes do not

#### Scenario: Select a table
- **WHEN** a table node is selected
- **THEN** the horizontal and vertical lines of the table are visible over the selection background

#### Scenario: Dark theme
- **WHEN** Obsidian is switched to a dark theme
- **THEN** the lines, the text and the selection background change with the theme and stay readable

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

### Requirement: Fold mark
A node whose children are folded MUST show a small circle at its right end (where the branches leave). Unfolded nodes and nodes without children do not show it. When the pointer is over the right end of a node with children, a large circle MUST appear whether it is folded or not. When the pointer leaves, it MUST shrink over about 0.5 seconds, returning to the small circle if folded and disappearing if unfolded. The root MUST show it the same way as other nodes. On framed nodes (the root and headings), the circle is at the vertical center of the right of the frame. On a heading, the center of the circle MUST be just outside the line (3px from the outer edge of the line) so that the circle straddles the right vertical line of the frame, and the circle MUST be drawn in front of the line (the part of the line overlapped by the circle is hidden). On the root, the center of the circle is a little outside the right end of the ellipse. On unframed nodes, the center of the circle is a little outside the right end of the underline.

#### Scenario: Fold
- **WHEN** a node with children is folded
- **THEN** a small circle appears at the right end of that node and the children are no longer shown

#### Scenario: Hover over the right end of an unfolded node
- **WHEN** the pointer is placed over the right end of an unfolded node with children, and then removed
- **THEN** a large circle is shown while hovering, and it disappears in about 0.5 seconds after leaving

#### Scenario: Fold the root
- **WHEN** the root is folded
- **THEN** only the root is shown, with a small circle at the center of its right side

#### Scenario: The circle of a heading overlaps the frame line
- **WHEN** a heading with children is folded
- **THEN** a small circle appears straddling the right vertical line of the frame. The horizontal center of the circle is just outside the line, and no line is visible inside the circle

### Requirement: Display of code, quotes and tables
Code, quote and table nodes MUST show their content rendered as Markdown. Code is shown in a monospace font and a table in table form. The text inside MUST have the same size, the same font and the same line height as the text of other nodes (the styles that Obsidian and themes apply to rendered Markdown, tables, paragraphs and quotes are not used). Only code is about 10% smaller, because monospace text looks larger at the same size. The text of the input while editing MUST also use the same font and size as other nodes for tables and quotes, and the same monospace font as the display for code. Content taller than the configured height MUST be cut at that height, with a small mark at the bottom center of the node. The mark appears only on nodes taller than the configured height. When the whole content is shown, the mark points the other way. There is no scroll bar. Whether the whole content is shown MUST be remembered only while the map is open and MUST NOT be kept in the file or the plugin data. The copy button that Obsidian adds to code blocks MUST NOT appear.

#### Scenario: Table
- **WHEN** a node with a table of 3 rows and 3 columns is shown
- **THEN** the table of 3 rows and 3 columns is shown in table form inside the node

#### Scenario: Text size of a table
- **WHEN** a table node and a text node are shown side by side
- **THEN** the text in the table is the same size as the text of the text node

#### Scenario: Editing a table or a quote
- **WHEN** a table node or a quote node is put into editing with `F2`
- **THEN** the text of the input has the same font and the same size as the text of a text node

#### Scenario: Tall code
- **WHEN** a code node of 24 lines, taller than the configured height, and a code node of 3 lines are shown
- **THEN** the 24-line code is cut at the configured height with a mark at the bottom center. The 3-line code has no mark

#### Scenario: Show in full
- **WHEN** a code node that is cut at the configured height is shown in full
- **THEN** all 24 lines are visible and the file does not change

### Requirement: Keep the selected node in view
When a key operation moves the selection and the selected node is outside the view, the view MUST scroll until it is visible.

#### Scenario: Moving off screen
- **WHEN** `↓` is held and the selection goes beyond the bottom edge of the view
- **THEN** the view scrolls and the selected node is visible

### Requirement: Checkbox mark
A node with a checkbox MUST show a box at the head of the text. An unchecked box MUST be a square with a pale line, and a checked one a square filled with the accent color with a white check. The text of a checked node MUST be somewhat paler with a strikethrough, and the text of its children MUST NOT change. A numbered checkbox shows the box after the number label. While editing, the mark MUST be hidden, the input MUST show `[ ]` or `[x]` as text, and there MUST be no strikethrough and no paler text.

#### Scenario: Checked
- **WHEN** `- [x] Read the materials`, which has children, is shown
- **THEN** a square filled with the accent color with a white check appears at the head, "Read the materials" is somewhat paler with a strikethrough, and the text of the children is unchanged

#### Scenario: Unchecked
- **WHEN** `- [ ] Reply` is shown
- **THEN** a square with a pale line appears at the head and there is no strikethrough

#### Scenario: Edit a checked item
- **WHEN** `- [x] Read the materials` is put into editing with `F2`
- **THEN** the input shows `- [x] Read the materials` in the normal color without a strikethrough

### Requirement: Text size of headings and the root
The text of the root, headings (whatever the number of `#`), bullets, numbered items, text, and code, quotes and tables MUST all be the same size. It is the same size while editing too.

#### Scenario: Same size
- **WHEN** the root, `#`, `##`, a bullet and text are shown
- **THEN** all the text is the same size

### Requirement: Look of the root
The root (the file name) MUST be bold and enclosed in an ellipse, with the theme's accent color (purple by default) as the background and white text. It MUST NOT have a border or an underline.

#### Scenario: Root
- **WHEN** a note is opened
- **THEN** the root is shown in bold white text inside an accent-colored ellipse, without a border

### Requirement: Frame while editing
A node being edited MUST have only one frame. The inputs of code, quotes and tables do not show a second frame either.

#### Scenario: Editing a table
- **WHEN** a table node is put into editing
- **THEN** only one accent-colored frame is visible

### Requirement: Joining of lines
The underline of a node and the branches from parent to child MUST look like one continuous line, without offsets or breaks at the joints. A branch MUST be a curve that is horizontal at both ends and joins the underlines smoothly. To a target that is vertically close it MUST be a gentle S curve, and to one that is vertically far a line with rounded corners (the farther the target, the gentler the bend at the ends; not too rounded). Framed nodes (the root and headings) MUST NOT have an underline, and branches MUST join at the vertical center of the left and right of the frame. Changing how lines are drawn must not change the responsiveness on notes with many nodes.

#### Scenario: Between nodes with underlines
- **WHEN** child bullets are lined up under a bullet
- **THEN** every branch leaves horizontally from the right end of the parent's underline and enters horizontally at the left end of the child's underline, joined without a step

#### Scenario: A child far above or below
- **WHEN** there are many children and the top child is far above the parent
- **THEN** the branch to that child bends roundly near the parent and near the child, with no visible corner

#### Scenario: Between headings
- **WHEN** `##` headings are lined up under a `#` heading
- **THEN** the branches leave from the center of the right of the parent's frame and enter at the center of the left of the child's frame

### Requirement: Heading frame
A heading node MUST be enclosed in a frame with rounded corners. The line of the frame MUST be the theme's accent color (purple by default) and the inside the theme's background color. It MUST look the same whatever the number of `#`, and MUST NOT be bold. A selected heading has the same selection background color as other nodes.

#### Scenario: Headings
- **WHEN** a note with `#`, `##` and `###` headings is opened
- **THEN** all three are enclosed in the same rounded frame with an accent-colored line, with the background color inside

#### Scenario: A selected heading
- **WHEN** a heading is selected
- **THEN** the frame stays and the inside takes the selection background color

### Requirement: Line length
The text of a node MUST fit up to 50 full-width characters on one line. Longer text wraps inside the node. The characters per line MUST be changeable in the settings. The width of labels and checkbox marks is not counted.

#### Scenario: 50 full-width characters
- **WHEN** a bullet of 50 full-width characters is shown
- **THEN** it fits on one line

#### Scenario: Change the setting
- **WHEN** "Characters per line" in the settings is changed to 20
- **THEN** in open maps, text longer than 20 full-width characters wraps

### Requirement: Weight of links
A link in the text of a node MUST have the same weight as the surrounding text.

#### Scenario: A sentence with a link
- **WHEN** the node `Read [[Related note]]` is shown
- **THEN** "Related note" has the link color and the same weight as "Read"

### Requirement: Inline code and highlights
Code in text (`` `xxx` ``) MUST be shown enclosed in the same pale rounded rectangle in every kind of node (the same in tables and in text, bullets and headings). The color of the rectangle MUST be translucent so that the color below shows through: pale gray on white, a little darker than the selection color inside a selected node, and a little darker than the highlight inside a highlight. Highlights (`==text==`) MUST be shown in Obsidian's highlight color (a modest yellow).

#### Scenario: Code in a sentence
- **WHEN** the bullet `` Use `abc` `` and a table that contains code are shown
- **THEN** `abc` in the bullet and the code in the table are enclosed in the same pale gray rectangle

#### Scenario: Code in a selected node
- **WHEN** the bullet `` Use `abc` `` is selected
- **THEN** the rectangle of `abc` looks a little darker than the selection background

#### Scenario: Code in a highlight
- **WHEN** the bullet `` ==Use `abc`== `` is shown
- **THEN** the whole text is a modest yellow and the rectangle of `abc` looks a slightly darker yellow

### Requirement: How the leading icon is shown
The leading icon (`Leading icon` in `markdown-node-mapping`) MUST be shown on the map before the text as a line drawing of the same shape as in the panel, not as an emoji character. The line drawing MUST be in a single accent color, and the colors of the emoji MUST NOT be used. Its size MUST match the height of the text. On a node with a bullet circle, a number or a checkbox, it MUST come after them and before the text. While editing, the line drawing MUST be hidden and the input MUST show the emoji character. Emoji that are not at the head of the line, and emoji other than the fixed ones of `Leading icon`, MUST be shown as characters.

#### Scenario: A bullet with an icon
- **WHEN** the node `- 💡 Idea` is shown
- **THEN** the bullet circle, the line drawing of a light bulb and "Idea" are lined up in that order, and no 💡 appears in the text

#### Scenario: Start editing
- **WHEN** the node `- 💡 Idea` is selected and `F2` is pressed
- **THEN** the input shows `- 💡 Idea` and the line drawing is hidden

#### Scenario: An emoji in the middle
- **WHEN** the node `- Idea 💡` is shown
- **THEN** no line drawing appears and the text stays `Idea 💡`

#### Scenario: An emoji outside the list
- **WHEN** the node `- 🚀 Launch` is shown
- **THEN** no line drawing appears and the text stays `🚀 Launch`

### Requirement: Width of the input of code, quotes and tables
The width of the input of code, quotes and tables MUST be the width that fits the longest line inside (plus a little slack). It MUST be adjusted on every keystroke. The upper limit MUST be the smaller of the line length limit and 40em, and longer lines MUST wrap. The lower limit MUST be 8em.

#### Scenario: A short quote
- **WHEN** the node `> A quote is one node` is put into editing with `F2`
- **THEN** the input is about as wide as that one line, much narrower than the upper limit

#### Scenario: Typing widens it
- **WHEN** 10 characters are added at the end of the line in that input
- **THEN** the input widens by that much

#### Scenario: A long line
- **WHEN** code with one line longer than the upper limit is put into editing
- **THEN** the width of the input stops at the upper limit and that line wraps, all of it visible

### Requirement: Look of comment nodes
A comment node MUST show the comment text, including `<!--` and `-->` (or `%%`), as it is, in a paler color than other nodes. Whitespace and line breaks MUST be shown as written. Markdown formatting, links and image embeds inside MUST NOT be rendered and MUST stay as text. The limits on line width and height MUST be the same as in `Display of code, quotes and tables`. `-->` and the like MUST be shown without being turned into font ligatures (such as arrow glyphs).

When the text of a bullet, numbered item or heading is only a comment (`- <!-- memo -->`), the kind MUST stay the same and that text MUST be shown as text in the same pale color.

#### Scenario: The text is visible
- **WHEN** someone looks at a map with the comment node `<!-- fix later -->`
- **THEN** the node shows `<!-- fix later -->` in a pale color (it is not an empty node)

#### Scenario: Formatting inside
- **WHEN** a comment contains `**bold**` and `![[figure.png]]`
- **THEN** both stay as text, neither bold nor a thumbnail

#### Scenario: An item whose text is only a comment
- **WHEN** someone looks at a map with the bullet `- <!-- memo for the item -->`
- **THEN** `<!-- memo for the item -->` is shown in a pale color next to the bullet circle

### Requirement: Look of comments in the middle of a sentence
A closed comment in the middle, at the start or at the end of the text of a node (`text <!-- memo --> more`, `text <!-- memo -->`, `<!-- memo --> more`; the same for `%% %%`) MUST be shown with all the text visible, and only the comment part, markers included, as plain text in a pale color. The rest is rendered with formatting as before. Comments inside tables and quotes (closed within one line) MUST be shown the same way. Inside inline code (enclosed in `` ` ``) it MUST NOT be a comment.

The kind and the editing of the node MUST stay those of an ordinary node (the input shows everything as ordinary text; formatting and icons can also be set).

#### Scenario: In the middle of a sentence
- **WHEN** someone looks at a map with the bullet `- Item <!-- middle --> continued`
- **THEN** "Item" and "continued" are in the normal color, `<!-- middle -->` between them is pale, and all of it is visible

#### Scenario: Together with formatting
- **WHEN** someone looks at a map with the bullet `- **bold** %% private %%`
- **THEN** "bold" is bold and `%% private %%` after it is pale

#### Scenario: Inside inline code
- **WHEN** someone looks at a map with the bullet `` - About `<!-- code -->` ``
- **THEN** `<!-- code -->` is shown in the normal color inside the code rectangle

#### Scenario: Start editing
- **WHEN** the bullet `- Item <!-- middle --> continued` is put into editing with `F2`
- **THEN** the input shows `- Item <!-- middle --> continued` with the cursor at the end

### Requirement: Look of rules
A rule node MUST show no text and MUST be shown as a dotted horizontal line of the same color and thickness as the branches. The branch from the parent to the rule MUST be the same dotted line, so that the branch and the line continue as one dotted line (other branches stay solid). Its length MUST match the width of the widest node among the non-rule nodes under the same parent (the default length of 144px if there is none). However, it MUST NOT be shorter than 96px or longer than 480px. When selected, it MUST get the selection color like other nodes. While editing, a one-line input MUST appear in place of the line. It MUST be shown as the same line during a presentation and in exported pictures.

#### Scenario: Shown as a dotted line
- **WHEN** a note with a rule is opened as a map
- **THEN** the rule is shown as a dotted line of the same color and thickness as the branches, not as the text "---". The branch from the parent to the rule is dotted too, and the other branches are solid

#### Scenario: Length
- **WHEN** a text node between 96px and 480px wide, a shorter text node and a rule are siblings
- **THEN** the rule is as long as the width of the longer text node

#### Scenario: Not too short
- **WHEN** a rule is a sibling of only the text "a", which is narrower than 96px
- **THEN** the rule is 96px long, not the width of "a"

#### Scenario: Not too long
- **WHEN** a rule is a sibling of a table node wider than 480px
- **THEN** the rule is 480px long

#### Scenario: While editing
- **WHEN** a rule is selected and `F2` is pressed
- **THEN** a one-line input showing `---` appears in place of the line

### Requirement: Vertical gap between siblings
The vertical gap between two siblings that follow each other MUST be 6px when both are headings and 4px for every other pair, whatever kinds they are. A heading next to a sibling that is not a heading gets 4px.

#### Scenario: Headings in a row
- **WHEN** a note has three headings of the same level with nothing under them
- **THEN** the frames of the three nodes are 6px apart

#### Scenario: Bullets in a row
- **WHEN** a heading has three bullets as children
- **THEN** the three bullets are 4px apart

#### Scenario: Text before headings
- **WHEN** a note starts with a line of text followed by two headings
- **THEN** the text and the first heading are 4px apart, and the two headings 6px

### Requirement: Containment of nodes
Every node element MUST tell the browser, with CSS containment of layout and of style, that what is inside it does not affect the layout of anything outside it, so that many nodes can be created or changed at once without the browser working through the whole map for each. The containment MUST NOT include paint or size: what is drawn outside the node's box (the fold mark, the mark of the selection, the marks of a drop) stays visible, and a node keeps the size of its content.

#### Scenario: A node is contained
- **WHEN** a note is shown as a map
- **THEN** the computed `contain` of every node element includes `layout` and `style`, and includes neither `paint` nor `size`

#### Scenario: The look does not change
- **WHEN** a node with children is shown
- **THEN** its fold mark is drawn to the right of the node, outside its box, as before, and the node is as wide and as high as its content

### Requirement: Only what is near the pane is drawn on a large map
When more than 400 nodes are shown (the number above which positions are not animated), a node or a branch that lies wholly outside the pane enlarged by a margin MUST NOT be drawn: the browser neither lays it out, paints it nor finds it under the pointer. It MUST be drawn again in the same step that brings it inside that area, so that no node or branch is ever seen missing. When 400 nodes or fewer are shown, everything MUST be drawn.

#### Scenario: Most of a large unfolded map is not drawn
- **WHEN** a note of several thousand nodes is unfolded with "Expand all" and the view is zoomed to 100%
- **THEN** every node whose box touches the pane is drawn, the number of nodes that are drawn is a small part of the nodes shown, and the nodes far from the pane have their elements but are not drawn

#### Scenario: Panning shows no hole
- **WHEN** the view of that map is panned with the wheel, by dragging the background, or with two fingers, step after step
- **THEN** on every frame, every node and every branch that touches the pane is drawn

#### Scenario: A pane that grows shows no hole
- **WHEN** the pane of that map becomes larger (a sidebar is closed, the window is enlarged, a presentation begins)
- **THEN** every node and every branch that touches the larger pane is drawn in the first frame that shows it

#### Scenario: Zooming out draws what comes into the pane
- **WHEN** the view of that map is zoomed out to the lowest zoom
- **THEN** every node and every branch that touches the pane is drawn

#### Scenario: A small map is drawn in full
- **WHEN** a map shows 400 nodes or fewer, and the view is panned until all nodes are outside the pane
- **THEN** every node and every branch is still drawn

#### Scenario: Folding below the number draws everything again
- **WHEN** a large unfolded map is folded with "Collapse all" so that 400 nodes or fewer are shown
- **THEN** every node and every branch is drawn

#### Scenario: Places and bounds are the same
- **WHEN** a large note is unfolded with "Expand all"
- **THEN** the zoom and position after it, and after "Fit to view", are the same as when every node is drawn, and the place of every node is the same

#### Scenario: A jump goes to a node that was not drawn
- **WHEN** on a large unfolded map the search, the outline or a link jumps to a node far outside the pane
- **THEN** the node is selected, centered and drawn, with its color of the jump or of the keyword, and the nodes and branches around it are drawn

#### Scenario: Keyboard navigation reaches nodes that were not drawn
- **WHEN** on a large unfolded map the selection is moved with the arrow keys past the edge of the pane
- **THEN** the view follows as before and the newly selected node and its neighbors are drawn

#### Scenario: A branch that crosses the pane is drawn
- **WHEN** a parent is above the pane and its child is below the pane, so that only the curve between them crosses the pane
- **THEN** that curve is drawn

### Requirement: Not drawing a node changes nothing else
Whether a node is drawn MUST NOT change the places and sizes of nodes, the bounds of the map, the selection, the search, the jumps, the keys, dragging, or the note. A node that is not drawn keeps its last measured size. When its content, a setting, a presentation or a style change that Obsidian reports can change its size, it MUST be measured again before the layout uses it. If it has another size when it is drawn again (a style change that was not reported), the layout MUST be run again.

#### Scenario: A change outside the pane uses the new size
- **WHEN** the text of a node that is not drawn changes (an undo, an edit from another pane, a paste elsewhere that moves it)
- **THEN** the layout places the nodes with the size of the new text, as when everything is drawn

#### Scenario: A setting changes the size of every node
- **WHEN** the setting "Characters per line" is changed while a large unfolded map is open
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane

#### Scenario: A presentation changes the size of some nodes
- **WHEN** a presentation is started on a large unfolded map in which a node far outside the pane has a comment inside its line
- **THEN** every node is placed as when everything is drawn, that node with its size without the comment

#### Scenario: Another theme changes the size of every node
- **WHEN** Obsidian reports a style change (another theme, a CSS snippet turned on) that makes every node larger while a large unfolded map is open
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane, "Fit to view" fits the new bounds, and panning afterwards moves the nodes by exactly the distance panned

#### Scenario: A reported style change that changes no size costs little
- **WHEN** Obsidian reports a style change while a large unfolded map is open, and no node that is drawn has another size than before, at any zoom
- **THEN** the nodes that are not drawn are neither drawn nor measured, and nothing is laid out again

#### Scenario: The report comes after the change was seen
- **WHEN** a style makes every node larger, the nodes near the pane have already been laid out with their new sizes, and only then does Obsidian report the style change
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane

#### Scenario: A style changes sizes behind the map's back
- **WHEN** the size of nodes that are not drawn changes by a style without Obsidian reporting it, and the view is moved to them
- **THEN** the layout is run again with their new sizes

### Requirement: An action on the map restyles only what it is about
Pressing, dragging and letting go the background or a node, moving the pointer over nodes, selecting, editing, the focus entering or leaving the map, and opening a menu or the search MUST NOT make the browser work out the style of every node again. On a map of about 8,000 shown nodes, at 100% in a pane of 1400x820, each MUST restyle fewer than 1,000 elements in any one pass; dragging grows with the nodes drawn, not with the nodes shown. What is seen MUST stay as described elsewhere.

#### Scenario: The background is grabbed at once
- **WHEN** the background of a note of several thousand nodes, unfolded with "Expand all" and shown at 100%, is pressed with the mouse, moved and let go, with the focus in the map before or not
- **THEN** the grabbing hand shows from the press to the release and the map follows from the first move, and in none of these does the browser restyle 1,000 elements or more in one pass

#### Scenario: A node is dragged on a large map
- **WHEN** a node of that map is pressed, dragged over another one and dropped, and the move is undone
- **THEN** the grabbing hand shows and no fold mark shows while it is dragged, both are as before after the drop, and in none of these does the browser restyle 1,000 elements or more in one pass

#### Scenario: Selecting, editing and the focus on a large map
- **WHEN** nodes of that map are selected by click and by key, one is edited, the focus leaves the map and comes back, a menu is opened, and the search is opened and closed
- **THEN** the selected node is paler while the focus is outside, and in none of these does the browser restyle 1,000 elements or more in one pass

#### Scenario: Obsidian's navigation bar goes and comes on a phone
- **WHEN** a large unfolded map is open on a phone, and Obsidian's navigation bar goes (as while the keyboard is open) and comes back
- **THEN** the buttons at the bottom left come down and go up with it, and in neither does the browser restyle 1,000 elements or more in one pass

### Requirement: What is always drawn
The node being edited, the selected node (the primary one), a node with the keyboard focus inside it (a link), nodes being dragged, nodes that show an image or a video, and nodes that have not been measured and placed yet (just created, content just changed, or Markdown still being rendered) MUST be drawn wherever they are. When an export copies the map for its picture, everything MUST be drawn until it is copied.

#### Scenario: The node being edited stays
- **WHEN** a node of a large unfolded map is being edited and the view is panned until that node is far outside the pane
- **THEN** the input field is still there with what was typed and still has the focus, and panning back shows it as it was

#### Scenario: A node can be edited before the next layout
- **WHEN** a node that is not drawn is selected and its editing is started at once, before the map is laid out again (`End`, then `F2`)
- **THEN** the input field opens on it and has the focus

#### Scenario: Leaving a focused link does not take the keys away
- **WHEN** a link in a node of a large unfolded map has the keyboard focus, another node is selected, and the view is moved until the node with the link is far outside the pane
- **THEN** the arrow keys still move the selection

#### Scenario: The export is complete
- **WHEN** a branch of a large unfolded map with most of its nodes outside the pane is exported as a picture
- **THEN** the picture shows every node and branch of it, and afterwards only what is near the pane is drawn again

#### Scenario: Dragged nodes stay drawn
- **WHEN** two selected nodes far apart are dragged together on a large unfolded map
- **THEN** both are drawn until they are dropped

#### Scenario: The map is laid out during a drag
- **WHEN** nodes are being dragged, one of them far outside the pane, and a heading above it is folded in Obsidian's outline
- **THEN** that node is drawn at its new place

#### Scenario: A node drawn because it was selected has its color
- **WHEN** on a phone or a tablet, with the search bar open on a large unfolded map, a node that holds the keyword and is not drawn is selected, and the view is moved to it
- **THEN** the keyword in it has its color

#### Scenario: Nodes with pictures stay drawn
- **WHEN** a large unfolded map has a node with an image far outside the pane
- **THEN** that node is drawn
