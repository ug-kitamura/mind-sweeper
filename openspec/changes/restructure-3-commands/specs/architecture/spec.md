## ADDED Requirements

### Requirement: One command catalog
Every operation that a key, a menu, a button or an Obsidian command can start MUST have one name in a single catalog (`src/ui/rules/commands.ts`), with its wording, its icon, whether it changes the note, and when it is offered and enabled. These entry points MUST name the command and run it through the single entry of the commands part, and MUST NOT hold their own copy of the wording, the icon or the conditions. The menu of an open input field acts on the field's text and is not such an entry point.

#### Scenario: The same operation from every entry
- **WHEN** "Expand all" is started from the header, from the map menu, from the pane menu and from the Obsidian command
- **THEN** each runs the same command, and the wording and the icon shown come from the catalog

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
- **THEN** the item appears there with the wording, the icon and the conditions of the catalog, and no other file is changed

#### Scenario: A list out of order
- **WHEN** a list puts "Fit" before "Expand all"
- **THEN** the unit tests fail
