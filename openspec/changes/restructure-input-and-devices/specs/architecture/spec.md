## ADDED Requirements

### Requirement: Rules, parts and widgets in the screen layer
The `ui` layer MUST keep its decisions in `src/ui/rules/`: tables, and functions that keep no state and do not use the screen. A rules file MUST import only the `domain` and `editor` layers and other rules files, and MUST pass the type check that does not load the DOM types. Screen tools that hold no map state MUST be in `src/ui/widgets/` and MUST NOT import a part, the coordinator, the stage or the port types. The structure check MUST verify these imports.

#### Scenario: A rules file uses the screen
- **WHEN** code that uses `document` is written in a file in `src/ui/rules/`
- **THEN** the type check of `npm run build` fails

#### Scenario: A rules file reads a part
- **WHEN** a pull request imports a file in `src/ui/parts/` from a file in `src/ui/rules/`
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: A widget reads a part
- **WHEN** a pull request imports the stage or a part from a file in `src/ui/widgets/`
- **THEN** the structure check fails

### Requirement: One command catalog
Every operation that a key, a menu, a button or an Obsidian command can start MUST have one name in a single catalog (`src/ui/rules/commands.ts`), with its wording, its icon, whether it changes the note, when it is offered and when it is enabled. These entry points, and the pointer rules where a press ends in such an operation, MUST name the command and run it through the single entry of the commands part. No entry point MUST hold its own copy of the wording, the icon or the conditions.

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

### Requirement: One device table
What differs between desktop, a tablet and a phone MUST be written in a single table (`src/ui/rules/device.ts`), one named entry per difference, with a value for every device. Code outside the table MUST NOT compare the kind of device; it MUST read the entry it needs. Only `src/obsidian/device.ts` MUST read Obsidian's `Platform`. The structure check MUST verify both.

#### Scenario: A part compares the kind of device
- **WHEN** a pull request compares the kind of device with `"phone"` in a screen part
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: Reading the platform elsewhere
- **WHEN** a pull request reads `Platform` in the view
- **THEN** the structure check fails

#### Scenario: A difference without a value for a device
- **WHEN** an entry is added to the table with no value for tablets
- **THEN** the type check of `npm run build` fails

### Requirement: One screen part writes to the editor
In the `ui` layer only the coordinator and the commands part MUST receive the editor in a form that can change it, and only the input field part MUST receive the entry points of an input session. Every other part MUST receive a read-only form. The commands part MUST settle the open input, run the command, bring the result into view and update the screen in one place. The structure check MUST verify where the changeable form is imported.

#### Scenario: A part calls a changing command
- **WHEN** code that calls a command that changes the selection is written in the pointer part
- **THEN** the type check of `npm run build` fails

#### Scenario: Importing the changeable editor
- **WHEN** a pull request imports the changeable editor in a part other than the commands part
- **THEN** the structure check fails

### Requirement: Pointer rules are decided apart from the screen
What a press, a hold, a first move, a release and a request for a menu do MUST be decided by functions in `src/ui/rules/pointer.ts` from the kind of pointer (a mouse, or a finger or a pen under the touch rules), the place pressed, the modifier keys and the state of the map. The pointer part MUST only gather these facts and carry out what the functions return. Unit tests MUST cover every rule for the mouse and for touch.

#### Scenario: Testing a rule for both kinds of pointer
- **WHEN** `npm run test:unit` is run
- **THEN** it is verified, without launching a browser, that releasing on a selected node without children starts editing with the mouse and does nothing with a finger

#### Scenario: Reading the rules
- **WHEN** someone wants to know what a long press does
- **THEN** the answer for the mouse and for touch is in one file, without reading the event handlers

### Requirement: Automatic view motions are stopped through one table
The computations of the view (fitting, zooming around a point, bringing a node into view, centering) MUST be functions in `src/ui/rules/camera.ts` that take numbers only. Which actions (a press, a pan, a zoom, a fit, loading a note) stop which automatic motions of the view (the pan animation, momentum, keeping a node centered, fitting again after layout) MUST be written in one table there, and the viewport MUST stop them only through that table.

#### Scenario: Testing a computation
- **WHEN** `npm run test:unit` is run
- **THEN** the zoom and the position that fit a map of a given size into a pane of a given size are verified without launching a browser

#### Scenario: Adding an automatic motion
- **WHEN** a new automatic motion is added to the viewport
- **THEN** what stops it is written as entries of the table, and no other place sets it aside

### Requirement: Interaction tests are split by feature
The interaction tests MUST be kept as one file per feature area under `test/e2e/`. `npm run test:e2e` MUST run all areas, and it MUST be possible to run chosen areas alone.

#### Scenario: Running one area
- **WHEN** the interaction tests are started with the name of one area
- **THEN** only the steps of that area run

#### Scenario: Running everything
- **WHEN** `npm run test:e2e` is run
- **THEN** the steps of every area run

## MODIFIED Requirements

### Requirement: Screen parts do not read each other
In the `ui` layer, parts that hold map state MUST be placed in `src/ui/parts/`, each as one file or as a folder whose `index.ts` is the part and whose other files are private to it. A part MUST NOT import another part, a private file of another part or the coordinator (`src/ui/mind-map.ts`), type-only imports included. Parts MUST talk to each other through the ports the coordinator hands them (the types in `src/ui/ports/`). Only the coordinator MUST create and connect parts.

#### Scenario: A part reads another part
- **WHEN** a pull request imports a file in `src/ui/parts/` from another file in `src/ui/parts/`
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: A private file of a part is read from outside
- **WHEN** a pull request imports a file of a part's folder other than its `index.ts` from outside that folder
- **THEN** the structure check fails

#### Scenario: Reading a part on its own
- **WHEN** someone opens the file of one part
- **THEN** its head lists what the part uses and only the entry points it uses from them, so what it depends on is clear without opening the files of other parts

### Requirement: Rules can be tested without a screen
The rules of the `domain` and `editor` layers (reading and writing Markdown, tree operations, kind rules, computing drop targets, selection, search matching, committing input, undo) and of `src/ui/rules/` (keys, commands, menus and buttons, devices, pointer rules, view computations) MUST be verifiable by unit tests that use neither a browser nor Obsidian (`npm run test:unit`). A change that adds or alters these rules MUST add unit tests in the same change.

#### Scenario: Testing commands
- **WHEN** `npm run test:unit` is run
- **THEN** the Markdown and the selection after `editor` commands (add, delete, move, paste, undo) are verified without launching a browser

#### Scenario: Testing the rules of the screen layer
- **WHEN** `npm run test:unit` is run
- **THEN** the key table, the command catalog, the lists of menus and buttons, the device table and the pointer rules are verified without launching a browser
