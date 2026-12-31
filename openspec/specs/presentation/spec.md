# presentation Specification

## Purpose

Presentation mode for showing a map to other people. It expands only that pane and makes it view-only.

## Requirements

### Requirement: Entering and leaving presentation mode
A button for entering presentation mode (▶) MUST be placed in the map header between the search button and the "Expand all" button. The ▶ or the command "Toggle presentation mode" MUST enter presentation mode. During a presentation, that button MUST change to a pause icon (⏸; `pause` of lucide). The ⏸, the command and `Esc` MUST end it (when the search bar or the modal for images and videos is shown, `Esc` closes that first). Closing the view or switching to the Markdown view MUST also end it. Whether a presentation is running MUST NOT be saved (after reopening Obsidian, the view is normal). On entering, an edit in progress MUST be committed and a multiple selection MUST be reduced to one. Neither entering nor leaving MUST change the selection or the folding. The zoom and position follow `View on entering and leaving a presentation`.

#### Scenario: Enter
- **WHEN** the ▶ in the header is pressed
- **THEN** presentation mode starts and the ▶ changes to ⏸

#### Scenario: End with the button
- **WHEN** the ⏸ is pressed during a presentation
- **THEN** the normal view returns and the ⏸ changes back to ▶

#### Scenario: End with Esc
- **WHEN** `Esc` is pressed during a presentation while neither the search bar nor the modal is shown
- **THEN** the normal view returns

#### Scenario: Esc while searching
- **WHEN** the search bar is shown during a presentation and `Esc` is pressed
- **THEN** only the search bar closes and presentation mode continues

#### Scenario: Enter while editing
- **WHEN** a node is edited and rewritten, and the ▶ is pressed without committing
- **THEN** the edit is committed and then presentation mode starts

### Requirement: Screen during a presentation
During a presentation, only the pane of that map MUST be shown, filling the Obsidian window. The sidebars, the ribbon, the tab headers, the status bar and other panes MUST be hidden. Of the header buttons, only search, ⏸, expand all, collapse all and fit to view MUST remain; the button for switching to Markdown and the other buttons MUST NOT be shown. The icon panel MUST NOT be shown. Menus, notices and the modal for images and videos MUST remain available as before. On ending, what was hidden MUST be restored.

In an environment where the window can be controlled (desktop), entering presentation mode MUST make the window of that pane full screen. On ending, it MUST return to the state before entering (if it was already full screen before entering, it stays full screen). During a presentation, the window buttons that Obsidian draws (minimize, maximize, close) MUST be hidden, and restored on ending. In an environment where the window cannot be controlled, it MUST NOT go full screen and MUST only hide the surroundings. If full screen is left by other means during a presentation, presentation mode MUST continue.

#### Scenario: Hide the surroundings
- **WHEN** with a sidebar open and the pane split in two, the ▶ is pressed in the map on one side
- **THEN** only that map is shown, filling the window

#### Scenario: Header buttons
- **WHEN** someone looks at the header during a presentation
- **THEN** there are only the search, ⏸, expand all, collapse all and fit to view buttons, and no button for switching to Markdown

#### Scenario: Panel
- **WHEN** presentation mode is entered
- **THEN** the icon panel at the top right disappears. On ending, it returns in the same open or collapsed state as before entering

#### Scenario: Restore
- **WHEN** presentation mode is ended
- **THEN** the sidebars and the other panes look the same as before entering

#### Scenario: Go full screen
- **WHEN** on desktop, the ▶ is pressed in a map in a window that is not full screen
- **THEN** the window becomes full screen and the minimize, maximize and close buttons at the top right are no longer visible

#### Scenario: Leaving full screen on ending
- **WHEN** presentation mode is entered in a window that is not full screen and ended with `Esc`
- **THEN** the window is no longer full screen and the buttons at the top right return

#### Scenario: Full screen before entering
- **WHEN** presentation mode is entered and ended in a window that was already full screen
- **THEN** the window stays full screen

#### Scenario: An environment where the window cannot be controlled
- **WHEN** the ▶ is pressed in an environment where the window cannot be controlled
- **THEN** there is no error, the surroundings are hidden and presentation mode starts

### Requirement: No editing during a presentation
During a presentation, no operation that changes the file MUST be accepted. Editing MUST NOT start (`F2`, `Enter`, `Tab`, `Insert`, character keys, the start of IME input, a click on the selected node). Operations that add, delete or move nodes (`Delete`, `Ctrl+arrow`, drag and drop), copy, cut and paste (keys and clipboard events alike), undo and redo, the bold and italic keys, toggling a checkbox (`Ctrl+L` and a click on the box), and drops and pastes of outside files MUST do nothing. A right-click and the menu key MUST NOT show the menu. Several nodes MUST NOT be selectable (a click with `Shift` or `Ctrl` is the same as a plain click; `Shift+↑` and `Shift+↓` do nothing). Blocked keys MUST NOT be passed to Obsidian's assignment for the same key either. No notice MUST be shown.

#### Scenario: Keys do not start editing
- **WHEN** during a presentation a node is selected and `F2`, `Enter`, `Tab` or a character key is pressed
- **THEN** no input appears and the file does not change

#### Scenario: A click does not start editing
- **WHEN** during a presentation the selected node, which has no children, is clicked
- **THEN** no input appears

#### Scenario: Cannot delete
- **WHEN** during a presentation a node is selected and `Delete` is pressed
- **THEN** the node is not deleted

#### Scenario: Cannot move by drag
- **WHEN** during a presentation a node is grabbed, moved over another node and released
- **THEN** the place of the node does not change, and the view of the map moves by the distance dragged

#### Scenario: Copy and paste
- **WHEN** `Ctrl+C`, `Ctrl+X` or `Ctrl+V` is pressed during a presentation
- **THEN** neither the clipboard nor the file changes

#### Scenario: Right-click
- **WHEN** a node is right-clicked during a presentation
- **THEN** no menu appears

#### Scenario: Checkbox
- **WHEN** the box of a checkbox is clicked during a presentation
- **THEN** the checkbox does not change

#### Scenario: Format keys
- **WHEN** during a presentation a node is selected and `Ctrl+B` is pressed
- **THEN** the file does not change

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

### Requirement: Size of the header during a presentation
On desktop, during a presentation the note name and path text on the left of the header, and the buttons on the right, MUST be larger than in the normal view. The text is 20px, the button icons are 28px and the header is 56px high. On ending, they MUST return to the original size. On Obsidian's mobile app (a phone or a tablet) the header MUST keep the sizes of the normal view during a presentation: its text, its buttons and its height.

#### Scenario: Becomes larger
- **WHEN** presentation mode is entered on desktop
- **THEN** the note name and the buttons in the header look larger than in the normal view

#### Scenario: Returns
- **WHEN** presentation mode is ended on desktop
- **THEN** the note name and the buttons in the header return to the size they had before entering

#### Scenario: A tablet
- **WHEN** presentation mode is entered on a tablet
- **THEN** the note name, the buttons and the height of the header are the same as in the normal view

#### Scenario: A phone
- **WHEN** presentation mode is entered on a phone
- **THEN** the note name, the buttons and the height of the header are the same as in the normal view

### Requirement: View on entering and leaving a presentation
Both on entering and on leaving presentation mode, the map MUST be fitted to view (fitted the same way as "Fit to view" of `Map-wide buttons and commands` in `obsidian-integration`). On entering it MUST fit the size of the fully expanded pane, and on leaving the size of the restored pane. When the user pans or zooms the view right after entering or leaving, it MUST NOT be refitted afterwards.

#### Scenario: The whole map is visible on entering
- **WHEN** the ▶ is pressed while looking at an enlarged part of the map
- **THEN** the whole map fits in the pane that now fills the window

#### Scenario: The whole map is visible on leaving
- **WHEN** the view is zoomed in during a presentation and then it is ended with `Esc`
- **THEN** the whole map fits in the pane of the normal view (the zoom and position of the presentation are not carried over)

### Requirement: Comments are hidden during a presentation
During presentation mode, comments MUST NOT be shown. Comment nodes are removed from the map as whole nodes (no lines are drawn; the remaining nodes close up and are laid out again). An item or heading whose text is only a comment MUST be removed if it has no children to show; if it has children to show, it MUST remain as a node without text, with the children shown under it (a node that is not a comment is never hidden during a presentation). For a comment in the middle of a sentence, only that part is removed and the node remains. On ending, everything MUST be shown as before. The file and the folding state MUST NOT change.

Removed nodes MUST NOT be targets of arrow-key movement or search matches. When the node selected on entering is removed, the nearest visible ancestor MUST be selected. The "fit to view" of `View on entering and leaving a presentation` MUST fit the remaining nodes.

#### Scenario: Comment node
- **WHEN** presentation mode is entered in a map with a comment node `<!-- memo -->`
- **THEN** that node and its line disappear and the other nodes close up. On ending, it returns to its place

#### Scenario: A comment in the middle of a sentence
- **WHEN** presentation mode is entered in a map with the bullet `- Item <!-- middle --> continued`
- **THEN** the node shows only "Item continued" and is narrower by that much

#### Scenario: An item whose text is only a comment, with children
- **WHEN** presentation mode is entered in a map where `- <!-- memo for the item -->` has a child item "Child"
- **THEN** that item remains as a node with only its marker (•), and "Child" is shown under it

#### Scenario: An item whose text is only a comment, without children
- **WHEN** presentation mode is entered in a map with `- <!-- memo -->` that has no children
- **THEN** that item is not shown

#### Scenario: An item whose children are also only comments
- **WHEN** presentation mode is entered in a map where `- <!-- memo -->` has only `- <!-- memo for the child -->` under it
- **THEN** neither that item nor the child is shown

#### Scenario: The selected node is removed
- **WHEN** presentation mode is entered with a comment node selected
- **THEN** the selection moves to its parent

#### Scenario: Arrow keys
- **WHEN** during a presentation the node just below a removed comment node is selected and `↑` is pressed
- **THEN** the selection skips the comment node and moves to the visible node above it

#### Scenario: Search
- **WHEN** during a presentation a word that exists only inside a comment node is searched for
- **THEN** there are 0 matches

### Requirement: Restoring the screen when the view is replaced
When Obsidian replaces the view of the pane during a presentation (going back in the history, for example), what was hidden MUST be restored (`Screen during a presentation`) even if the pane's element has already been taken out of the window by then. After that, no element of the window MUST carry a marker that hides the surroundings, so that the view that replaced the map is visible.

#### Scenario: The view is taken out and then closed
- **WHEN** during a presentation the pane's element is taken out of its tab and then the view is closed
- **THEN** no element of the window carries a marker of the presentation, and what is put into the tab afterwards is visible

### Requirement: Header during a presentation on a phone
On a phone, the header during a presentation MUST show only search, the button that ends the presentation (⏸) and fit to view, in this order from the left. On ending, the header MUST return to the three buttons of the normal view on a phone (`Header buttons on a phone`), without the ⏸.

#### Scenario: Presenting on a phone
- **WHEN** a presentation is started on a phone
- **THEN** the header shows search, ⏸ and fit to view, and nothing else of the map

#### Scenario: Ending on a phone
- **WHEN** the ⏸ is pressed during a presentation on a phone
- **THEN** the normal view returns and the header shows search, fit to view and "Open as Markdown"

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

### Requirement: Folds during a presentation can be undone afterwards
A fold made during a presentation (a node, "Expand all", "Collapse all") MUST become a step of undo as in the normal view (`Every fold is a step of undo` of `keyboard-operations`). "Undo" and "Redo" stay without effect during the presentation (`No editing during a presentation`); after it ends they MUST work on those steps, and comments MUST then be shown as in the normal view. The view of the presentation MUST NOT be put back by such an "Undo".

#### Scenario: Collapse all in a presentation, undo after it
- **WHEN** on a map where only "A" is folded a presentation is started, "Collapse all" is pressed, `Ctrl+Z` is pressed, the presentation is ended and `Ctrl+Z` is pressed again
- **THEN** the first `Ctrl+Z` changes nothing; after the second only "A" is folded, and a comment node of the map is shown

#### Scenario: Nothing is offered during the presentation
- **WHEN** "Expand all" is pressed during a presentation on a tablet, on a map with a folded branch
- **THEN** the "Undo" and "Redo" buttons are still not shown

#### Scenario: The view after the presentation
- **WHEN** "Collapse all" is pressed during a presentation, the presentation is ended and `Ctrl+Z` is pressed
- **THEN** the map is fitted like a note opened for the first time, not at the zoom of the presentation, and the selected node is inside the pane, also on a long note with tables and code

#### Scenario: Folds of single nodes in a presentation
- **WHEN** during a presentation "A" is unfolded with `Space` and then "B" inside it, `Ctrl+Z` is pressed, the presentation is ended and `Ctrl+Z` is pressed twice
- **THEN** the press during the presentation changes nothing; after it "B" is folded by the first press and "A" by the second, and the zoom is not changed by either
