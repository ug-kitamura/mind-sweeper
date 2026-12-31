# obsidian-integration Specification

## Purpose
Defines the seam between the map and Obsidian (switching views, saving to the file, reflecting outside changes, saving the folding, map-wide buttons and commands, links, the language of the wording, responsiveness on large notes). Working in the map must leave the note an ordinary Obsidian Markdown file.

## Requirements

### Requirement: Switching views
A Markdown note MUST be switchable between the mind map view and the Markdown view within the same pane. The entry points are the ribbon button, the command "Toggle between mind map and Markdown", "Open as mind map" in the file menu and in the header of a note, and "Open as Markdown" in the map header. When the active pane is not a note (as after touching the sidebar), the ribbon button and the command MUST act on the note pane that was used last. Switching alone MUST NOT change the file.

#### Scenario: Switch to the map
- **WHEN** a Markdown note is open and the command "Toggle between mind map and Markdown" is run
- **THEN** the same pane becomes the map view and the file does not change

#### Scenario: Back to Markdown
- **WHEN** "Open as Markdown" in the map header is pressed
- **THEN** the same pane returns to the Markdown view

#### Scenario: After touching the sidebar
- **WHEN** with a note open, the sidebar is clicked and then the ribbon button is pressed
- **THEN** the view of the note pane that was used last switches

### Requirement: Saving to the file
Changes on the map MUST be written back to the note's `.md` as they are. A new node being typed MUST NOT be written to the file until it is committed (even if a save runs in the middle of typing, no empty node or half-written line is left in the file). When the map is closed or another file is switched to in the middle of typing, the content being typed MUST be committed and included in the save.

#### Scenario: Not written while typing
- **WHEN** a node is added, text is typed, and the file content is inspected before committing
- **THEN** the file has no line for the node being typed

#### Scenario: Closing in the middle of typing
- **WHEN** a node is added, "just before closing" is typed and the tab is closed without committing
- **THEN** the node "just before closing" is written to the file

### Requirement: Reflecting outside changes
When the note open in the map is rewritten in another pane or another app, that content MUST be reflected in the map. The selected node and the folding state MUST be kept as long as the corresponding nodes remain. When the content the map itself saved comes back unchanged, nothing is rebuilt.

#### Scenario: A heading is added from outside
- **WHEN** while "Operations" is folded and "Write back" is selected, another editor adds a heading to the note and rewrites the text of "Write back"
- **THEN** the new heading appears in the map, the rewritten node stays selected and "Operations" stays folded

### Requirement: Saving the folding
The folding state MUST NOT be written to the `.md`; it MUST be saved per file in the plugin data (the folding of the root included). When a note is reopened, the saved folding MUST be restored. Once a note has been opened as a map, its folding MUST be saved even when no node is folded, so that a map unfolded on purpose is told apart from a note that was never opened. When a file is renamed or moved, the folding MUST carry over to the new name, and when a file is deleted it MUST be discarded. Only the 300 most recent files are kept.

#### Scenario: Fold and reopen
- **WHEN** "Operations" is folded, the note is closed and opened as a map again
- **THEN** "Operations" is folded and the file is unchanged

#### Scenario: Rename the file
- **WHEN** the file of a note with folded nodes is renamed
- **THEN** the same nodes are folded in the note under the new name

#### Scenario: Nothing folded is remembered too
- **WHEN** a note is opened as a map for the first time and no node is folded
- **THEN** the plugin data holds an empty list of folds for that file

### Requirement: Map-wide buttons and commands
The buttons of the map header and the commands MUST provide fit to view (the size and position at which the whole map fits the screen), collapse all and expand all. "Fit to view" MUST enlarge a small map until it fills the pane. Enlarging MUST stop at the upper zoom limit (250%) and shrinking at the lower limit (20%). "Collapse all" MUST leave the root open (so that it does not end with only the root and nothing visible). The header MUST have the search button (magnifier) to the left of "Expand all". Pressing the search button MUST show the search bar and focus the input (`Search bar` in `search`). When it is already shown, it MUST focus the input.

#### Scenario: Collapse all
- **WHEN** "Collapse all" is pressed
- **THEN** only the root and its children are visible, and all the children are folded

#### Scenario: Fit to view
- **WHEN** "Fit to view" is pressed while zoomed in
- **THEN** the whole map fits the screen

#### Scenario: Enlarge a small map
- **WHEN** "Fit to view" is pressed on a map that is about half the size of the pane at 100%
- **THEN** the map is shown centered at the largest zoom that fits the pane (above 100%)

#### Scenario: A very small map
- **WHEN** "Fit to view" is pressed on a map with only two nodes
- **THEN** the zoom stops at 250% and the map is shown centered

#### Scenario: Search button
- **WHEN** the search button in the header is pressed
- **THEN** the search bar appears and the input has focus

### Requirement: Opening links
Clicking an internal link (`[[note]]`) in the text of a node MUST open that note. A click with `Ctrl` (`Cmd` on Mac) opens it in a new tab. Clicking a link MUST NOT fold, unfold or edit the node.

#### Scenario: Click a link
- **WHEN** `[[Related note]]` in the text of a selected node that has children is clicked
- **THEN** "Related note" opens and the node is not folded

### Requirement: Language of the wording
The language of the wording of menus, buttons, commands, settings and notices MUST be selectable with the setting "Language". The choices MUST be the three "Follow Obsidian", "English" and "日本語", and the default MUST be "Follow Obsidian". With "Follow Obsidian", the wording MUST be Japanese when Obsidian's language is Japanese and English otherwise. Obsidian's language MUST be read with Obsidian's own API (`getLanguage()`); the plugin MUST NOT read Obsidian's local storage. With "English" or "日本語", it MUST be in that language regardless of Obsidian's language. The choices "English" and "日本語" MUST always be shown as the name of the language in that language. When the setting is changed, the settings screen, the menus, the messages at the bottom right and newly opened maps MUST use the chosen language at once. Command names, the ribbon button and the buttons of maps that are already open may change only after Obsidian is reloaded, and the description of the setting MUST say so. When `data.json` has no language setting or an unknown value, it MUST be treated as "Follow Obsidian".

#### Scenario: English
- **WHEN** Obsidian's language is set to English, the setting "Language" is left at the default, a map is opened and a node is right-clicked
- **THEN** the menu items are in English

#### Scenario: Obsidian in Japanese, setting English
- **WHEN** Obsidian's language is Japanese, the setting "Language" is set to "English" and a node is right-clicked
- **THEN** the menu items are in English

#### Scenario: Obsidian in English, setting Japanese
- **WHEN** Obsidian's language is English, the setting "Language" is set to "日本語" and a node is right-clicked
- **THEN** the menu items are in Japanese

#### Scenario: data.json from an earlier version
- **WHEN** the plugin is loaded in a vault whose `data.json` has no language setting
- **THEN** the wording follows Obsidian's language

### Requirement: Responsiveness on large notes
Even on a note with more than 1000 nodes, moving the selection, adding a node and reordering MUST finish fast enough that the user does not feel kept waiting.

#### Scenario: 1000 nodes
- **WHEN** on a note with more than 1000 nodes, the selection is moved with arrows, a node is added and nodes are reordered
- **THEN** moving finishes within 0.3 seconds, adding within 1.5 seconds and reordering within 1 second

### Requirement: Saving the view state
The zoom of the map, the position shown and the selected node MUST NOT be written to the `.md`; they MUST be saved per file in the plugin data. When a note is reopened as a map, the saved zoom, position and selection MUST be restored (it is not refitted to show the whole map then). The one exception is a pane switched from the Markdown view, where the selection, and with another node the position, follow the current line of the note (`View of the map after switching from the note`). A note with nothing saved MUST be shown so that the whole map fits. The position is remembered as the point on the map that was visible at the center of the screen, and it is restored so that the same point comes to the center even if the pane size has changed. The selection is remembered as the sequence of child indexes from the root, and the text of the note MUST NOT be copied into the data. When the selected node no longer exists, the root is selected; when it is inside a folded branch, the folded ancestor is selected. When a note was only opened, without panning, zooming or selecting, nothing is saved. When a file is renamed or moved the state MUST carry over to the new name, and when a file is deleted it MUST be discarded. Only the 300 most recent files are kept.

#### Scenario: Zoom, pan and reopen
- **WHEN** the map is zoomed in, the view is shifted, the node "Operations" is selected, the note is closed and opened as a map again
- **THEN** the same place is visible at the same zoom and "Operations" is selected. The file is unchanged

#### Scenario: A note opened for the first time
- **WHEN** a note with no saved view state is opened as a map
- **THEN** it is shown so that the whole map fits, and the root is selected

#### Scenario: Going to the Markdown view and back
- **WHEN** the map is zoomed in, switched to the Markdown view and, with nothing moved in the note, switched back to the map
- **THEN** it is shown at the same zoom and position as before switching, with the same node selected

#### Scenario: Rename the file
- **WHEN** the file of a note with a saved view state is renamed
- **THEN** the note under the new name opens at the same zoom and position

### Requirement: Saving whether the panel is open
Whether the panel of tools and icons is open or collapsed MUST be remembered in the plugin data, and it MUST be in the same state the next time a map is opened. It is shared by all notes. The default is open.

#### Scenario: Collapse and reopen
- **WHEN** the panel is collapsed and the map is reopened
- **THEN** the panel is collapsed

### Requirement: Links for address text
Text in a node that starts with `http://`, `https://` or `mailto:` MUST be shown as a link on the map and open on click (in the default browser or mail app). The text of the file MUST NOT be rewritten. The input while editing MUST show the original text as it is. This MUST apply to heading, bullet, numbered and text nodes, and to tables and quotes. Inside code blocks and inline code (`` `…` ``) it MUST NOT become a link. Things already written as links (`[text](target)`, `<…>`, `[[…]]`) MUST stay as they are. An address MUST end before whitespace or a Japanese character, and MUST NOT include trailing punctuation (`.`, `,` and so on) or an unpaired closing bracket. Clicking a link MUST NOT fold, unfold or edit the node.

#### Scenario: URL
- **WHEN** the node `- See https://example.com/a for details` is shown
- **THEN** `https://example.com/a` looks like a link and that line of the file does not change

#### Scenario: Mail
- **WHEN** the node `- Contact mailto:taro@example.com` is shown
- **THEN** `mailto:taro@example.com` looks like a link

#### Scenario: Followed by Japanese
- **WHEN** the node `- https://example.com/aを見る。` is shown
- **THEN** only `https://example.com/a` becomes a link

#### Scenario: Inline code
- **WHEN** the node `` - Write `https://example.com` `` is shown
- **THEN** it does not become a link and stays as code

#### Scenario: Start editing
- **WHEN** the node `- See https://example.com/a for details` is selected and `F2` is pressed
- **THEN** the input still shows `- See https://example.com/a for details`

### Requirement: List of settings
Obsidian's settings screen MUST show the following five Mind Sweeper settings (in addition to "Language"). A changed value MUST be reflected in open maps at once and saved in the plugin data.

| Setting | Default | Range |
| --- | --- | --- |
| Characters per line (full-width) | 50 | 10 to 200 |
| Maximum height of code, quotes and tables (px) | 220 | 0 to 2000. 0 always shows them in full |
| Animation | On | On / Off |
| Export location | Same folder as the note | Same folder as the note / Ask every time |
| Default indentation | Tab | Tab / 4 spaces / 2 spaces |

"Default indentation" is used when a nested line is written for the first time in a note that has no nested lines (`Indentation of newly written lines` in `markdown-node-mapping`). In a note that already has nesting, the note's own indentation takes precedence.

#### Scenario: Change the characters per line
- **WHEN** "Characters per line" is set to 30 in the settings
- **THEN** the nodes of open maps wrap at 30 full-width characters

#### Scenario: Set the height to 0
- **WHEN** "Maximum height of code, quotes and tables" is set to 0 in the settings
- **THEN** tall code nodes are shown in full and the mark at the bottom does not appear

#### Scenario: Change the default indentation
- **WHEN** with a note without nesting open as a map, "Default indentation" is set to 2 spaces and a child is added to an item
- **THEN** the new line is written indented with 2 spaces

#### Scenario: Data from an earlier version
- **WHEN** the plugin is loaded with data that has no "Default indentation" entry
- **THEN** "Default indentation" is Tab

### Requirement: Animation setting
When the setting "Animation" is on, the change of node positions when a node is added or folded MUST be shown smoothly. When off, nodes MUST move to the new positions at once. When more than 400 nodes are visible, position changes MUST NOT be smoothed regardless of the setting. This setting also switches the fading of the messages at the bottom right of the map (`The setting "Animation" decides whether messages fade` in `messages`).

#### Scenario: Turn animation off
- **WHEN** "Animation" is turned off in the settings and a node is folded
- **THEN** the surrounding nodes move to their new positions at once, without passing through positions in between

### Requirement: Settings of earlier versions
Even if settings of earlier versions (left/right distribution, width in px) remain in the plugin data, they MUST be discarded on load without an error.

#### Scenario: Settings of an earlier version
- **WHEN** the plugin is loaded with data in which a setting of an earlier version (width in px) remains
- **THEN** there is no error and the characters per line is the default 50

### Requirement: View position when the pane size changes
When the size of the map pane changes (opening or closing a sidebar, the window size, entering or leaving presentation mode), the point on the map that was visible at the center of the pane MUST be kept at the center of the pane after the change. The zoom MUST NOT change.

#### Scenario: The pane widens
- **WHEN** the node "A" is placed at the center of the pane and then a sidebar is closed to widen the pane
- **THEN** "A" is at the center of the widened pane. The zoom does not change

#### Scenario: The pane shrinks
- **WHEN** the node "A" is placed at the center of the pane and then the window is made smaller
- **THEN** "A" is at the center of the smaller pane

### Requirement: Zoom display
Just to the left of the row of buttons in the map header, the current zoom MUST be shown as an integer percentage (such as "100%"). When the zoom changes (wheel, "Fit to view", entering or leaving a presentation, switching notes), the number MUST follow at once. Pressing this display MUST do nothing. It MUST NOT be placed over the map. It MUST also be shown during a presentation (with larger text, to match the header during a presentation).

#### Scenario: The zoom is visible
- **WHEN** a map is open at 100%
- **THEN** "100%" is shown to the left of the search button in the header

#### Scenario: Zoom in
- **WHEN** the map is zoomed in with the wheel while holding `Ctrl`
- **THEN** the number in the header changes to the current zoom

#### Scenario: During a presentation
- **WHEN** presentation mode is entered
- **THEN** the header shows the zoom at which the whole map fits

### Requirement: Help button and the table of keyboard shortcuts
A help button MUST be placed in the map header to the right of the "Open as Markdown" button (to the left of Obsidian's three-dot menu). Its picture MUST be a bare "?", without a circle around it, and MUST be the same on every supported version of Obsidian. Pressing the button MUST show the table of keyboard shortcuts at the center of the window. Each row of the table MUST have the key on the left and the description on the right. Around the table there MUST be the same very pale backdrop as the modal for images and videos. When pressed while editing, the edit MUST be committed before the table is shown. The table MUST NOT change the file. During a presentation, neither the button nor the table MUST be shown (`Screen during a presentation` in `presentation`).

#### Scenario: Show the table
- **WHEN** the help button in the header is pressed
- **THEN** the table of keyboard shortcuts appears at the center of the window, with keys (such as `Ctrl+→`) on the left and descriptions on the right

#### Scenario: Place of the button
- **WHEN** someone looks at the header in the normal view
- **THEN** from the left it shows search, presentation mode, expand all, collapse all, fit to view, open as Markdown, help

#### Scenario: Picture of the button
- **WHEN** someone looks at the help button
- **THEN** it shows a "?" with no circle around it

#### Scenario: During a presentation
- **WHEN** someone looks at the header during a presentation
- **THEN** there is no help button

#### Scenario: Pressed while editing
- **WHEN** the help button is pressed in the middle of writing the text of a node
- **THEN** the written text is committed and the table appears

### Requirement: Closing the table of keyboard shortcuts, and keys while it is open
The table MUST close with any of `Esc`, a click outside the table (on the backdrop), the × button of the table, or pressing the help button again. A click inside the table MUST NOT close it. On closing, focus MUST return to the map and the selection MUST NOT change. While the table is open, the key operations of the map (moving the selection, adding nodes, deleting, typing to start editing and so on) MUST NOT work. When the note is reloaded and when presentation mode is entered, the table MUST close. The table MUST list only keys that actually work.

#### Scenario: Close with Esc
- **WHEN** `Esc` is pressed while the table is shown
- **THEN** the table closes. Pressing an arrow key next moves the selection

#### Scenario: Close by clicking outside
- **WHEN** the pale backdrop outside the table is clicked
- **THEN** the table closes

#### Scenario: Keys while it is open
- **WHEN** `Enter`, `Tab`, `Delete` or a character key is pressed while the table is shown
- **THEN** no node is added or deleted and editing does not start. The table stays shown

### Requirement: Keeping the undo history when leaving a note
When the map leaves a note and the note is later opened as a map again, "Undo" and "Redo" MUST continue from where they were, as long as the content of the note is exactly what the map last had; otherwise the kept history MUST be discarded. The history MUST be kept in memory only (neither in the `.md` nor in the plugin data), for the 20 most recently left notes. It MUST follow a rename of the file and be discarded when the file is deleted.

#### Scenario: Another note in the same tab and back
- **WHEN** a node is deleted in the map of note "A", note "B" is opened in the same tab, note "A" is opened again and `Ctrl+Z` is pressed
- **THEN** the deleted node returns and the file of "A" is exactly as before the deletion

#### Scenario: Going to the Markdown view and back
- **WHEN** a node is added in the map, the pane is switched to the Markdown view and back to the map without editing, and `Ctrl+Z` is pressed
- **THEN** the added node disappears

#### Scenario: Redo after coming back
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, another note is opened in the same tab, the first note is opened again and `Ctrl+Shift+Z` is pressed
- **THEN** the node is deleted again

#### Scenario: The note was changed while away
- **WHEN** a node is deleted in the map, the pane is switched to the Markdown view, a line is added there, the pane is switched back to the map and `Ctrl+Z` is pressed
- **THEN** nothing changes

#### Scenario: Rename while away
- **WHEN** a node is deleted in the map of note "A", note "B" is opened in the same tab, the file of "A" is renamed, the renamed note is opened as a map and `Ctrl+Z` is pressed
- **THEN** the deleted node returns

#### Scenario: Obsidian is restarted
- **WHEN** a node is deleted in the map, Obsidian is closed and started again, and `Ctrl+Z` is pressed in the map of the same note
- **THEN** nothing changes

#### Scenario: A reload after an outside change
- **WHEN** a node is deleted in the map and, while the map stays open, another app rewrites the note
- **THEN** the map shows the new content and `Ctrl+Z` changes nothing (as before)

### Requirement: Undo after coming back looks the same
"Undo" and "Redo" done after coming back to a note with a kept history (`Keeping the undo history when leaving a note`) MUST look the same as when the note was never left: the nodes the step does not affect MUST stay on screen as they are (the map is not rebuilt and does not blink), and the nodes that move MUST do so with the usual animation when the "Animation" setting is on.

#### Scenario: The first undo after coming back
- **WHEN** a node is moved in the map of note "A", note "B" is opened in the same tab, note "A" is opened again and `Ctrl+Z` is pressed
- **THEN** the moved node glides back to its place and the other nodes stay on screen without disappearing for a moment

#### Scenario: The first redo after the Markdown view
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, the pane is switched to the Markdown view and back without editing, and `Ctrl+Shift+Z` is pressed
- **THEN** the node disappears and the nodes below it glide up, as they do without switching

### Requirement: Settings appear in Obsidian's settings search
On Obsidian 1.13.0 or later, the settings tab MUST provide its settings to Obsidian as setting definitions, so that each setting can be found by name with the search of Obsidian's settings screen. On older Obsidian, the settings tab MUST draw the settings itself. Both ways MUST show the same settings in the same order with the same wording, choices and ranges, and MUST save and apply a changed value in the same way. A number outside its range MUST NOT be saved as typed.

#### Scenario: Searching for a setting
- **WHEN** on Obsidian 1.13.0 or later, someone types "indent" into the search of Obsidian's settings screen (wording in English)
- **THEN** "Default indentation" of Mind Sweeper is among the results

#### Scenario: Older Obsidian
- **WHEN** the settings tab of Mind Sweeper is opened on Obsidian 1.12
- **THEN** "Language" and the five settings are shown, as on later versions

#### Scenario: A number outside the range, Obsidian 1.13.0 or later
- **WHEN** 500 is typed into "Characters per line"
- **THEN** Obsidian shows its message that the value must be 200 or less beside the field, and the saved value does not change

#### Scenario: A number outside the range, older Obsidian
- **WHEN** 500 is typed into "Characters per line"
- **THEN** 200 is saved and applied to open maps

#### Scenario: Changing the language redraws every row
- **WHEN** on Obsidian 1.13.0 or later, "Language" is changed from "Follow Obsidian" to "English" while Obsidian is in Japanese
- **THEN** every row of the tab, the "Language" row included, is shown in English at once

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

### Requirement: Button in the header of a note
Every pane that shows a note in the Markdown view MUST have one "Open as mind map" button in its header, to the left of Obsidian's own buttons at the top right, with the picture of the ribbon button. Pressing it MUST switch that pane to the map view. This MUST be the same on desktop, phone and tablet. Notes opened later MUST get the button too. Disabling the plugin MUST remove the buttons. The name of the button MUST follow a change of the setting "Language" at once.

#### Scenario: Press the button
- **WHEN** the "Open as mind map" button in the header of a note is pressed
- **THEN** the same pane becomes the map view and the file does not change

#### Scenario: A note opened later
- **WHEN** another note is opened in a new tab
- **THEN** the header of that note has the button too, and the first note still has exactly one

#### Scenario: Back from the map
- **WHEN** a note is switched to the map and back to the Markdown view
- **THEN** the header of the note has exactly one button

#### Scenario: The plugin is disabled
- **WHEN** the plugin is disabled while notes are open
- **THEN** the headers of the notes no longer have the button

#### Scenario: The language changes
- **WHEN** the setting "Language" is changed from "日本語" to "English" while a note is open
- **THEN** the name of the button of that note is "Open as mind map"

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
The map's items in the pane's menu (the three dots Obsidian draws in the header) MUST follow the order of the header buttons, after "Undo" and "Redo". On a phone they MUST be "Undo", "Redo", "Start presentation mode", "Expand all", "Collapse all", "Open as Markdown", "Controls" and "Open right sidebar", in this order. On a tablet and on desktop they MUST be "Undo", "Redo" and "Open as Markdown".

#### Scenario: The order on a phone
- **WHEN** the pane's menu is opened on a phone
- **THEN** the map's items are "Undo", "Redo", "Start presentation mode", "Expand all", "Collapse all", "Open as Markdown", "Controls" and "Open right sidebar", in this order

#### Scenario: Collapse all from the menu
- **WHEN** on a phone "Collapse all" is chosen from the pane's menu
- **THEN** every node below the root is folded

#### Scenario: Open the right sidebar
- **WHEN** on a phone "Open right sidebar" is chosen from the pane's menu
- **THEN** Obsidian's right sidebar is opened (the outline and the properties are there)

#### Scenario: Start a presentation from the menu
- **WHEN** on a phone "Start presentation mode" is chosen from the pane's menu
- **THEN** presentation mode starts

#### Scenario: The menu on desktop
- **WHEN** the pane's menu is opened on desktop
- **THEN** the map's items are "Undo", "Redo" and "Open as Markdown", in this order, and none of the other items of the phone

### Requirement: Undo and redo in the pane's menu
On every device (desktop, tablet and phone), the pane's menu (the three dots Obsidian draws in the header) MUST offer "Undo" and "Redo". They MUST do what `Ctrl+Z` and `Ctrl+Shift+Z` do, and each MUST be shown disabled when there is nothing to undo or nothing to redo. The header MUST NOT gain buttons for them.

#### Scenario: Undo from the pane's menu
- **WHEN** a node is deleted and "Undo" is chosen from the pane's menu
- **THEN** the node is back

#### Scenario: Nothing to undo
- **WHEN** a note is opened and the pane's menu is opened before anything is changed
- **THEN** "Undo" and "Redo" are disabled

### Requirement: Undo and redo buttons on mobile
On Obsidian's mobile app (a phone or a tablet), the map MUST show two buttons, "Undo" and "Redo", at the bottom left, over the map, whatever is selected. Pressing them MUST do what `Ctrl+Z` and `Ctrl+Shift+Z` do. Each button MUST be at least 44px wide and high. Pressing a button MUST NOT pan the map. On desktop the buttons MUST NOT exist.

#### Scenario: The buttons on a phone
- **WHEN** a note is opened as a map on a phone
- **THEN** the "Undo" and "Redo" buttons are at the bottom left of the map, each at least 44px wide and high

#### Scenario: Undo and redo with the buttons
- **WHEN** on a tablet a node is deleted, the "Undo" button is pressed, and then the "Redo" button is pressed
- **THEN** the first press brings the node back and the second removes it again, and the view has not moved by the presses

#### Scenario: Desktop
- **WHEN** a note is opened as a map on desktop
- **THEN** the map has no such buttons

### Requirement: Look of the undo and redo buttons
A button with nothing to undo or nothing to redo MUST look dimmed, and MUST change to the normal look as soon as there is something. During a presentation the two buttons MUST NOT be shown.

#### Scenario: Nothing to undo
- **WHEN** a note is opened as a map on a phone
- **THEN** both buttons are dimmed

#### Scenario: A change lights the button
- **WHEN** on a phone the icon of a node is set from the panel
- **THEN** the "Undo" button is no longer dimmed, and "Redo" still is

#### Scenario: After undo
- **WHEN** on a phone the only change is undone with the "Undo" button
- **THEN** "Undo" is dimmed and "Redo" is not

#### Scenario: During a presentation
- **WHEN** a presentation is started on a phone
- **THEN** the two buttons are not shown, and they are back when it ends

### Requirement: Undo while a new node is being named
When "Undo" is asked for while the title of a newly added node is still being typed, only that new node MUST be removed. The change made before the node was added MUST stay.

#### Scenario: Undo with an empty new node
- **WHEN** a node is deleted, a child is added to another node, and "Undo" is pressed on a tablet before anything is typed
- **THEN** the new child is gone and the deleted node is still deleted

#### Scenario: Undo with a typed new node
- **WHEN** a child is added, "Memo" is typed without committing, and "Undo" is pressed on a tablet
- **THEN** the new child is gone

### Requirement: Help on mobile shows the finger operations
On Obsidian's mobile app the help MUST show a table of the finger operations, in the same form as the table of keyboard shortcuts (the operation on the left, what it does on the right). On a phone it MUST show only these; on a tablet the table of keyboard shortcuts MUST follow below them. Its title, the item of the pane's menu and the name of the header button MUST be "Controls" there. The × MUST be at least 44px square. On desktop the help MUST NOT change.

#### Scenario: On a phone
- **WHEN** on a phone "Controls" is chosen from the pane's menu
- **THEN** a table titled "Controls" shows the finger operations, such as holding a node and lifting the finger for the menu of the node, and no keyboard shortcuts

#### Scenario: How to place a carried node
- **WHEN** someone reads the table on a phone or a tablet
- **THEN** it says that a node carried onto the right half of another node becomes its child, and onto the left half goes just above it

#### Scenario: On a tablet
- **WHEN** on a tablet the help button in the header is pressed
- **THEN** the finger operations are shown first and the keyboard shortcuts below them, and the table can be scrolled when it does not fit

#### Scenario: On desktop
- **WHEN** the help button is pressed on desktop, also with a touch screen
- **THEN** the table is titled "Keyboard shortcuts" and lists only the keyboard shortcuts

#### Scenario: Closing with a finger
- **WHEN** on a phone the backdrop outside the table, or the ×, is tapped
- **THEN** the table closes, and the selection and the view of the map are as before

### Requirement: Showing the place Obsidian asks for
When Obsidian asks the map to show a place of the open note (a heading chosen in the outline, or a link to a heading or a block that opens in a pane showing the map), the map MUST jump to the node on that line as a jump in search does: folded ancestors unfolded, the node selected and centered, the zoom unchanged, a tall block shown in full. The fold state of the node itself MUST NOT change. The node MUST be found by its line in the file, not by its text.

#### Scenario: A heading under folded ancestors
- **WHEN** a heading whose parent heading is folded is chosen in the outline
- **THEN** the parent is unfolded, the heading's node is selected and at the center of the screen, and the zoom is as before

#### Scenario: The node's own fold stays
- **WHEN** a folded heading is chosen in the outline
- **THEN** its node is selected and stays folded

#### Scenario: Two headings with the same text
- **WHEN** a note has two headings "Notes" and the second one is chosen in the outline
- **THEN** the second node is selected

#### Scenario: A link to a heading
- **WHEN** a link `[[note#Plan]]` opens in a pane that shows `note` as a map
- **THEN** the node of the heading "Plan" is selected and at the center of the screen

### Requirement: Conditions of showing a place
Before the map jumps on Obsidian's request, an input in progress MUST be committed. The file MUST NOT change. A request without a place (restoring a pane, going back in history) MUST NOT move the map, and neither MUST a place in the front matter. During a presentation, a node that is not shown MUST NOT be jumped to. When the request comes from the outline, the map MUST take the keyboard focus.

#### Scenario: No place
- **WHEN** Obsidian restores the pane without a line or a heading
- **THEN** the selection and the view stay as they are

#### Scenario: Keys after choosing in the outline
- **WHEN** a heading is chosen in the outline and `↓` is pressed
- **THEN** the selection moves on the map

### Requirement: Color of the node jumped to
The text of the node jumped to on Obsidian's request MUST be painted in the same orange as the search keyword, over its whole text. The color MUST be removed when another node is selected or when the content of the note changes. It MUST be painted without rewriting the DOM of the rendered text, and MUST stay through a search (the keyword is painted as before).

#### Scenario: Painted after the jump
- **WHEN** a heading is chosen in the outline
- **THEN** the text of its node is orange and the node has the selection color

#### Scenario: Removed when the selection moves
- **WHEN** another node is selected after the jump
- **THEN** no text is orange

### Requirement: The outline marks the heading of the selection
While the active pane shows a note as a map, Obsidian's outline SHOULD mark the heading the selected node is under: the selected node itself when it is a heading, else its nearest heading ancestor, and no heading when there is none. The mark SHOULD follow the selection on the map, and SHOULD be there again after the outline rebuilds its list. The outline offers no public way to set its mark; when the way used is not there, nothing MUST happen and no error MUST be shown.

#### Scenario: After choosing in the outline
- **WHEN** a heading is chosen in the outline
- **THEN** that heading is marked in the outline

#### Scenario: Following the selection
- **WHEN** a list item under the heading "Plan" is selected on the map
- **THEN** "Plan" is marked in the outline

#### Scenario: An outline of another shape
- **WHEN** the outline view does not have the method the mark is set with
- **THEN** nothing is marked and nothing fails

### Requirement: First opening of a large note
When a note that has no folding saved is opened as a map and it has more than 1000 nodes (the root not counted), the map MUST open unfolded only down to the second level below the root: the root's children and their children are visible, and every deeper node that has children is folded. A note of 1000 nodes or fewer MUST open fully unfolded. A note that has folding saved, even an empty one, MUST open as saved whatever its size. A change of the file from outside while the map is open MUST NOT fold anything. When the map is opened folded this way it MUST be shown like a note opened for the first time (`Saving the view state`), even if a view state is saved for the file. The rule and the number are the same on desktop, a tablet and a phone, and there is no setting.

#### Scenario: A large note opened for the first time
- **WHEN** a note of more than 1000 nodes with no folding saved is opened as a map
- **THEN** the root, its children and their children are visible, every node of the second level that has children is folded, and the file is unchanged

#### Scenario: Unfolding one branch shows one more level
- **WHEN** on that map a folded node of the second level is unfolded
- **THEN** its children appear, and those of them that have children are folded

#### Scenario: Unfolded on purpose stays unfolded
- **WHEN** "Expand all" is used on that map, the note is closed and opened as a map again
- **THEN** every node is unfolded

#### Scenario: A small note
- **WHEN** a note of 1000 nodes or fewer with no folding saved is opened as a map
- **THEN** every node is unfolded

### Requirement: The outline folds its headings as the map does
While the active pane shows a note as a map, a heading of Obsidian's outline that has a heading under it SHOULD be folded exactly when its node is folded on the map: after a fold or unfold on the map (one node, "Expand all", "Collapse all", "Undo" or "Redo" of any fold, a jump that unfolds ancestors), after the note is opened or the pane comes to the front, and after the outline rebuilds its list. A heading without a heading under it has no fold in the outline and MUST be left alone.

#### Scenario: Folding on the map
- **WHEN** the heading "Plan", which has the heading "Steps" under it, is folded on the map
- **THEN** "Plan" is folded in the outline

#### Scenario: Undo of a fold on the map
- **WHEN** after that `Ctrl+Z` is pressed on the map
- **THEN** "Plan" is unfolded in the outline

#### Scenario: Collapse all and expand all
- **WHEN** "Collapse all" is chosen on the map, and then "Expand all"
- **THEN** every heading of the outline that has a heading under it is folded, and then none is

#### Scenario: Undo of collapse all
- **WHEN** only "Plan" is folded on the map, "Collapse all" is chosen, and then "Undo"
- **THEN** every heading of the outline that has a heading under it is folded, and then only "Plan" is

#### Scenario: Opening a note
- **WHEN** a note whose heading "Plan" was folded on the map last time is opened as a map
- **THEN** "Plan" is folded in the outline

#### Scenario: A heading with list items only
- **WHEN** a heading that has only list items under it is folded on the map
- **THEN** nothing changes in the outline

### Requirement: Headings are paired by line, and only when the outline is up to date
The headings of the outline and of the map MUST be paired by their line in the file. Nothing MUST be folded on either side while the outline does not list exactly the headings of the map (the note has changes that are not saved yet). An outline that shows another file MUST be left alone, and so MUST every outline while another pane is in front.

#### Scenario: Changes that are not saved yet
- **WHEN** a heading was added on the map and the file is not saved yet, and another heading is folded on the map
- **THEN** the outline does not change until it lists the new heading, and then matches the map

#### Scenario: A fold in the outline meanwhile
- **WHEN** a heading is folded in the outline while it does not list the headings of the map
- **THEN** its node is folded on the map once the outline lists them again

#### Scenario: An outline of another file
- **WHEN** the outline shows another file and a heading is folded on the map
- **THEN** the outline does not change

### Requirement: A fold in the outline folds the node on the map
While the active pane shows a note as a map, folding or unfolding a heading in Obsidian's outline (its arrow, the outline's "Collapse all", its keys) MUST fold or unfold the node of that heading on the map, and only that node. The map MUST show the first heading that changed, as after a fold on the map, and the fold MUST be remembered like a fold made on the map.

#### Scenario: Folding in the outline
- **WHEN** the arrow of "Plan" is pressed in the outline
- **THEN** the node "Plan" is folded on the map, and its sibling headings are as they were

#### Scenario: Unfolding in the outline
- **WHEN** the arrow of the folded "Plan" is pressed again in the outline
- **THEN** the node "Plan" is unfolded on the map, and the headings under it keep their own folds

### Requirement: What a fold from the outline leaves alone
Before a fold from the outline changes the map, an input in progress MUST be committed. The file MUST NOT change. When the selected node is inside a heading that gets folded, the selection MUST move to that heading. During a presentation a fold in the outline MUST NOT change the map.

#### Scenario: The selection was inside
- **WHEN** a list item under "Steps" is selected and "Plan" is folded in the outline
- **THEN** "Plan" is selected

#### Scenario: During a presentation
- **WHEN** a heading is folded in the outline while the map is presenting
- **THEN** the map does not change

### Requirement: Folds are matched without Obsidian's public API
The outline offers no public way to read or set its folds. Every part of the outline that is used MUST be looked for before it is used; when one is not there, nothing MUST be folded on either side and no error MUST be shown.

#### Scenario: An outline of another shape
- **WHEN** the items of the outline do not have the method a fold is set with
- **THEN** a fold on the map changes nothing in the outline and nothing fails

### Requirement: View after undoing expand all or collapse all
"Undo" of an "Expand all" or "Collapse all" step MUST also put the view back: the zoom, and the point of the map at the center of the pane, as they were just before the step. "Redo" of such a step MUST put the view back as it was when "Undo" was asked. Nodes that come back MUST NOT be shown at another place or zoom first. When that view is not known, the map MUST be fitted like a note opened for the first time, with the selected node in view. Other steps keep their view rule.

#### Scenario: Undo expand all
- **WHEN** a map with folded branches is shown at 100% with a node away from the root at the center, "Expand all" is pressed (the whole map is fitted at a smaller zoom) and then `Ctrl+Z`
- **THEN** the zoom is 100% and the same node is at the center, as before "Expand all"

#### Scenario: Redo after that
- **WHEN** after that `Ctrl+Shift+Z` is pressed
- **THEN** everything is unfolded and the whole map is fitted again, as it was when `Ctrl+Z` was pressed

#### Scenario: Undo collapse all
- **WHEN** a map is zoomed to 150% on a deep node, "Collapse all" is pressed and then `Ctrl+Z`
- **THEN** the zoom is 150% and the deep node is where it was

#### Scenario: The view was moved after the step
- **WHEN** "Expand all" is pressed, the view is scrolled and zoomed by hand, `Ctrl+Z` is pressed and then `Ctrl+Shift+Z`
- **THEN** after the redo the view is where it was scrolled and zoomed to

#### Scenario: Undo and redo before the nodes are placed
- **WHEN** "Expand all" is pressed on a map shown at 120%, and `Ctrl+Z` and then `Ctrl+Shift+Z` are pressed before the unfolded nodes are placed
- **THEN** everything is unfolded, the map is fitted like a note opened for the first time with the selected node in view, and it is not left at the zoom and position it had before "Expand all"

#### Scenario: The view is not known
- **WHEN** on a long note with tables and code a node far down is selected, "Collapse all" is pressed while the view is not known, and then `Ctrl+Z`
- **THEN** the folds and the selection return, the map is fitted like a note opened for the first time (between 50% and 100% on desktop), and the selected node is inside the pane, as long as the tables and code are drawn within the wait that "Expand all" allows for drawing (0.3 seconds)

#### Scenario: Undo of an edit
- **WHEN** a node is deleted and `Ctrl+Z` is pressed
- **THEN** the zoom does not change and the node that returns is brought into view, as before

### Requirement: View after undoing a fold of one node
"Undo" or "Redo" of a fold step other than "Expand all" and "Collapse all" MUST NOT change the zoom and MUST NOT fit the map. The selected node MUST be brought into view when it is outside the pane, as after "Undo" of a change of the note.

#### Scenario: The zoom stays
- **WHEN** on a map shown at 150% a node is folded and `Ctrl+Z` is pressed
- **THEN** the zoom is still 150% and the node is in the pane

#### Scenario: The view was moved away
- **WHEN** a node is folded, the view is scrolled until that node is outside the pane, and `Ctrl+Z` is pressed
- **THEN** the node is unfolded and inside the pane, at the same zoom

#### Scenario: After collapse all
- **WHEN** a map is zoomed to 150% on a deep node, "Collapse all" is pressed, a node is unfolded, and `Ctrl+Z` is pressed twice
- **THEN** after the first press the zoom is the one "Collapse all" left; after the second the zoom is 150% and the deep node is where it was

### Requirement: Embeds other than images and videos are shown as links
An embed whose target is not an image, a gif or a video as defined in `media` (a note, a heading or a block of a note, a PDF, audio, a canvas and any other file) MUST be shown as a link to its target, and its content MUST NOT be drawn in the node. This MUST hold for `![[target]]` and `![text](path)`, in heading, bullet, numbered and text nodes and inside tables and quotes. The link MUST look and behave as an ordinary link, with no mark that tells it is an embed.

#### Scenario: Embed of a note
- **WHEN** the node `- See ![[Plan memo]] first` is shown
- **THEN** the text of the node is "See Plan memo first", "Plan memo" is a link, and nothing of the content of that note appears in the node

#### Scenario: Open the link
- **WHEN** the link shown for `![[Plan memo]]` is clicked
- **THEN** the note "Plan memo" opens, as for `[[Plan memo]]`

#### Scenario: A part of a note
- **WHEN** the nodes `![[Plan memo#Cost]]`, `![[Plan memo#^a1]]` and `![[#Cost]]` (a heading of the same note) are shown
- **THEN** each is a link that reads as `[[Plan memo#Cost]]`, `[[Plan memo#^a1]]` and `[[#Cost]]` do

#### Scenario: Brackets in the heading or the text
- **WHEN** the nodes `![[Plan memo#[WIP] Cost]]` and `![[Plan memo|[draft] plan]]` are shown
- **THEN** each is a link, and nothing of the content of that note appears

#### Scenario: Other files
- **WHEN** the nodes `![[paper.pdf]]` and `![[talk.mp3]]` are shown
- **THEN** each is a link, with no viewer and no player

#### Scenario: Inside a table and a quote
- **WHEN** a cell of a table holds `![[Plan memo\|plan]]` and a quote holds `![[Plan memo]]`
- **THEN** the cell shows the link "plan" and the quote shows the link "Plan memo"

#### Scenario: After inline code at the start of a line in a quote
- **WHEN** a quote has a line that starts with the inline code `` ```x``` `` and the next line holds `![[Plan memo]]`
- **THEN** the second line shows the link "Plan memo"

#### Scenario: Beside an image
- **WHEN** the node `- ![[Plan memo]] ![[diagram.png]]` is shown and `diagram.png` is in the vault
- **THEN** the text is the link "Plan memo" and the thumbnail of the image is below it

#### Scenario: Right after an exclamation mark
- **WHEN** the node `Read this!![[Plan memo]]` is shown
- **THEN** it reads "Read this!Plan memo", "Plan memo" is a link, and nothing of the content of that note appears

### Requirement: The text of a link shown for an embed
The link shown for an embed MUST read as the ordinary link to the same target with the same text does. A size written for the embed (`|800`, `|600x400`) MUST NOT be shown as the text of the link. When an embed in the form `![text](path)` has no text, or only a size, the link MUST read as the file name without `.md`.

#### Scenario: With a text
- **WHEN** the node `![[Plan memo|the plan]]` is shown
- **THEN** the link reads "the plan"

#### Scenario: With a size
- **WHEN** the node `![[Drawing.excalidraw|800]]` is shown
- **THEN** the link reads "Drawing.excalidraw", not "800"

#### Scenario: Markdown form
- **WHEN** the nodes `![the plan](notes/Plan%20memo.md)` and `![](notes/Plan%20memo.md)` are shown
- **THEN** the links read "the plan" and "Plan memo"

### Requirement: Showing an embed as a link is for display only
Showing an embed as a link MUST NOT change the file, and the input while editing MUST show the text as written. Embeds inside inline code, code blocks and comments, and those whose `!` is escaped (`\![[Note]]`), MUST stay as they are. An embed of an outside address (`![](https://…)`) that `media` does not show as a thumbnail, and an image or video embed whose file is not found MUST be shown as before.

#### Scenario: The file and the input
- **WHEN** a note with the node `- See ![[Plan memo]]` is opened as a map and `F2` is pressed on that node
- **THEN** the input shows `- See ![[Plan memo]]`, and after `Esc` the file has not changed

#### Scenario: Inside code
- **WHEN** the node `` Write `![[Plan memo]]` `` is shown
- **THEN** it shows `![[Plan memo]]` as code, not a link

#### Scenario: An image at an outside address
- **WHEN** the node `![](https://example.com/badge)` is shown
- **THEN** it is shown as before, not as a link

### Requirement: The help and the viewer follow the map to its window
The table of keyboard shortcuts and the viewer of images and videos MUST open in the window the map is in at that moment, also right after the tab was moved to a new window or back.

#### Scenario: Moved to a new window
- **WHEN** the tab of a map is moved to a new window and "?" is pressed there, or a thumbnail is clicked
- **THEN** the help, or the viewer, opens in the new window and nothing appears in the window the map came from

#### Scenario: Moved back
- **WHEN** that tab is moved back to the main window and "?" is pressed
- **THEN** the help opens in the main window

### Requirement: Thumbnails stay visible when the map changes its window
The thumbnails of images, videos and gifs MUST show the same pictures after the tab of a map was moved to a new window or back, without folding or loading anything again.

#### Scenario: Moved back with a video and a gif
- **WHEN** the tab of a map with the thumbnails of a video and a gif is moved to a new window and back to the main window
- **THEN** both thumbnails show their pictures, each with a ▶ over it

### Requirement: The note opens at the selected node
When a pane is switched from the map to the Markdown view, by any entry point of `Switching views`, the note MUST show the first line of the selected node as Obsidian shows a heading chosen in the outline: scrolled into view, the cursor on it, with the short highlight. An input in progress MUST be committed first. Of several selected nodes, the one the selection was last moved to decides. With the root selected the note MUST open at its top without a highlight.

#### Scenario: A list item
- **WHEN** the list item "Buy milk", far below its heading "Shopping", is selected and "Open as Markdown" is pressed
- **THEN** the note shows the line of "Buy milk" with the cursor on it, and the line is highlighted for a moment

#### Scenario: A heading
- **WHEN** the heading "Plan" is selected and the command "Toggle between mind map and Markdown" is run
- **THEN** the note shows the line of "## Plan"

#### Scenario: A note that opens in the reading view
- **WHEN** notes are set to open in the reading view, "Plan" is selected and "Open as Markdown" is pressed
- **THEN** the note is scrolled to "Plan", which is highlighted for a moment

#### Scenario: The root
- **WHEN** the root is selected and "Open as Markdown" is pressed
- **THEN** the note opens at its top and no line is highlighted

#### Scenario: Several nodes selected
- **WHEN** "Buy milk" is selected, "Call the bank" is added to the selection with `Ctrl` and a click, and "Open as Markdown" is pressed
- **THEN** the note shows the line of "Call the bank"

#### Scenario: A node being typed
- **WHEN** a new node is being typed and the command "Toggle between mind map and Markdown" is run
- **THEN** the node is written to the file and the note shows its line

### Requirement: The map selects the node of the current line of the note
When a pane that shows a note in the Markdown view is switched to the map, by any entry point of `Switching views`, the map MUST select the node written on the current line of the note (`The current line of a note`): the last node that starts at or before that line, and the root when there is none. The node MUST be found by its line in the file, not by its text. When there is no such pane to read a line from, the map MUST open as `Saving the view state` says.

#### Scenario: The cursor on a list item
- **WHEN** the cursor is on the line of the list item "Buy milk" and "Open as mind map" in the header of the note is pressed
- **THEN** the map opens with "Buy milk" selected

#### Scenario: Two nodes with the same text
- **WHEN** a note has two list items "Notes" and the cursor is on the second one when the note is switched to the map
- **THEN** the second "Notes" is selected

#### Scenario: Inside a code block
- **WHEN** the cursor is on the third line of a code block when the note is switched to the map
- **THEN** the node of that code block is selected

#### Scenario: In the properties
- **WHEN** the cursor is in the properties at the top of the note when the note is switched to the map
- **THEN** the root is selected

#### Scenario: A blank line
- **WHEN** the cursor is on the blank line after the paragraph "Remember the receipt" when the note is switched to the map
- **THEN** "Remember the receipt" is selected

#### Scenario: Opened from the file list
- **WHEN** "Open as mind map" is chosen in the menu of a note in the file list while the pane shows another note
- **THEN** the map opens with the zoom, position and selection remembered for that note

### Requirement: The current line of a note
In the editing view (source mode and live preview) the current line of a note MUST be the line of the cursor while any part of that line is on screen, and otherwise the first line with text at the top of the pane. In the reading view it MUST be the first line shown at the top of the pane. A line of which only a sliver is left at the top does not count as shown.

#### Scenario: The cursor on screen
- **WHEN** the cursor is on a line that is on screen in the editing view
- **THEN** that line is the current line, wherever on the screen it is

#### Scenario: Scrolled away from the cursor
- **WHEN** the cursor was left at the top of a long note, the note is scrolled far down with the wheel or a finger, and it is switched to the map
- **THEN** the node of the first line at the top of the pane is selected, not the node of the cursor

#### Scenario: A blank line at the top of the pane
- **WHEN** the cursor is out of sight, and at the top of the pane are a blank line and below it "## Plan"
- **THEN** "Plan" is selected, not the node that has scrolled away above the blank line

#### Scenario: The reading view
- **WHEN** a note in the reading view is scrolled so that "## Plan" is the first line shown, and it is switched to the map
- **THEN** "Plan" is selected

### Requirement: Straight back from the end of a note in the reading view
In the reading view, a line near the end of a note cannot be scrolled up to the top of the pane. When a switch from the map showed such a line, it MUST stay the current line of the note as long as the note is not scrolled away from its end and its text does not change.

#### Scenario: A short note
- **WHEN** a note that fits the pane is switched from the map to the reading view with "Buy milk", its last item, selected, and switched straight back
- **THEN** "Buy milk" is selected at the same place of the pane, at the same zoom

#### Scenario: Scrolled up in between
- **WHEN** the reading view shows the last item of a long note after a switch, the note is scrolled up until "## Plan" is the first line shown, and it is switched to the map
- **THEN** "Plan" is selected

### Requirement: The current line is read without relying on Obsidian's internals
Whether the cursor's line is on screen, and whether the reading view is at its end, is not in Obsidian's public API. Every part used to find out MUST be looked for before it is used. When one is missing, the line of the cursor MUST be used in the editing view and the first line shown in the reading view, and no error MUST be shown. When a note is in a tab that is not in front, its reading view has no line shown, and the map MUST open as `Saving the view state` says.

#### Scenario: An editor of another shape
- **WHEN** the editor does not have the parts used to tell whether a line is on screen
- **THEN** the line of the cursor is the current line and nothing fails

### Requirement: Switching leaves the folds alone
Switching a pane between the map and the Markdown view MUST NOT fold or unfold any node, and MUST NOT change whether a tall code block, quote or table is shown in full. When the node of the current line is inside a folded branch, the map MUST select the nearest ancestor that is shown (the topmost folded one) instead. The selection made by a switch MUST NOT be a step of undo, and the file MUST NOT change.

#### Scenario: A line inside a folded branch
- **WHEN** the list item "Details" is folded on the map, the cursor is on a line under "Details" in the note, and the note is switched to the map
- **THEN** "Details" is selected and still folded

#### Scenario: A folded heading inside a folded heading
- **WHEN** "Plan" is folded, its sub-heading "Steps" is folded too, the cursor is on a line under "Steps", and the note is switched to the map
- **THEN** "Plan" is selected, and "Plan" and "Steps" are still folded

### Requirement: View of the map after switching from the note
When a switch from the note selects the node of the remembered view state, the remembered zoom and position MUST be restored unchanged. A root that was selected MUST stay selected while the current line is not below the first node. Another node MUST be selected and centered at the remembered zoom, or, when nothing is remembered, selected in the first view of a note with nothing centered. The orange of a jump MUST NOT be painted. The new selection MUST be remembered.

#### Scenario: To the note and straight back
- **WHEN** the map is zoomed in with "Buy milk" selected near a corner of the pane, switched to the Markdown view and switched back without moving in the note
- **THEN** "Buy milk" is selected at the same place of the pane, at the same zoom

#### Scenario: Back from the root
- **WHEN** the root is selected, the map is switched to the Markdown view of a note whose first line is a heading, and switched back without moving in the note
- **THEN** the root is selected and the map is where it was

#### Scenario: Back from the root, with properties
- **WHEN** the root is selected, the map is switched to the Markdown view of a note with properties, where the cursor is in the properties or on the first line below them, and switched back
- **THEN** the root is selected and the map is where it was

#### Scenario: Another node
- **WHEN** the map is switched to the Markdown view with "Buy milk" selected, the cursor is put on the line of "Call the bank" in another section, and the note is switched back
- **THEN** "Call the bank" is selected at the center of the pane, at the zoom the map had before, and its text is not orange

#### Scenario: A note that was never a map
- **WHEN** a note that has never been opened as a map is switched to the map with the cursor on the line of "Buy milk"
- **THEN** the whole map is fitted and "Buy milk" is selected, and that is what the note opens with the next time

#### Scenario: A note that was never a map, on a phone
- **WHEN** on a phone a large note that has never been opened as a map is switched to the map with the cursor on the line of "Buy milk"
- **THEN** the first view is that of `First view on a phone` and "Buy milk" is selected
