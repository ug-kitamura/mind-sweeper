## ADDED Requirements

### Requirement: One command catalog
Every operation of an open map that a key, a menu, a header or map button or an Obsidian command starts MUST have one name in a single catalog (`src/ui/rules/commands.ts`), with its conditions, whether it changes the note and, where shown, its wording and icon. These entry points MUST run it by that name through the commands part and MUST NOT copy the wording, icon or conditions. The input field's menu and the controls of the panel, search bar, viewer and help are not such entry points.

#### Scenario: The same operation from every entry
- **WHEN** "Expand all" is started from the header, from the map menu, from the pane menu and from the Obsidian command
- **THEN** each runs the same command, and the wording and the icon shown come from the catalog

#### Scenario: Opening a note as a map
- **WHEN** the `toggle-view` command, the file menu item or the button on the Markdown view opens a note as a map or switches between the two
- **THEN** it does not go through the catalog, which holds the operations of an open map

#### Scenario: An unknown name
- **WHEN** a row of the key table or a list of a menu names a command that is not in the catalog
- **THEN** the type check of `npm run build` fails

#### Scenario: Testing when a command is offered
- **WHEN** `npm run test:unit` is run
- **THEN** what the node menu offers for one node, for the root, for a code block and for several selected nodes is verified without launching a browser

### Requirement: Menus and buttons are lists of commands
The node menu, the map menu, the pane menu, the header buttons and the buttons on the map MUST each be written as a list of command names and MUST be built from that list. The commands about the view (search, presentation, expand all, collapse all, fit, open as Markdown, help) MUST come in one order on every surface that shows them, and a unit test MUST check that order.

#### Scenario: Adding an item to a menu
- **WHEN** the name of a command in the catalog is added to the list of the map menu
- **THEN** the item appears there with the wording, the icon and the conditions of the catalog, and no other file under `src/` is changed

#### Scenario: A list out of order
- **WHEN** a list puts "Fit" before "Expand all"
- **THEN** the unit tests fail
