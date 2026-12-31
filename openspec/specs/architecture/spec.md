# architecture Specification

## Purpose

Defines the rules of the source layout and keeps them with automatic checks: the layers and the direction of dependencies, where outside things may be touched, file size, names, and the single path that changes a note; the three places of the screen layer (rules, parts and widgets); the one table of keys, the one table of what differs between devices, the one catalog of commands and the menus and buttons written as lists of them; the one screen part that writes to the editor; the pointer rules and the camera rules, decided apart from the screen; and the comparison of what the screen holds before and after a change that must keep behavior. However many features are added, where to write what must not break down.

## Requirements

### Requirement: Four layers
The source under `src/` MUST be placed in four layer folders: `domain` (rules of Markdown and the tree), `editor` (the state of the open note and the commands that change it), `ui` (screen and interaction) and `obsidian` (the connection to Obsidian). Only the build entry point `src/main.ts` MUST be allowed outside the layers.

#### Scenario: A file outside the layers
- **WHEN** a pull request adds a source file other than `main.ts` directly under `src/`
- **THEN** the structure check fails and prints the name of that file

### Requirement: Dependencies only go downward
Imports MUST only go in the direction `obsidian` → `ui` → `editor` → `domain`. A lower layer MUST NOT read an upper layer (reading within the same layer, and skipping over a lower layer, are fine). Type-only imports MUST follow this direction too. Value imports MUST NOT form a cycle.

#### Scenario: A lower layer reads an upper layer
- **WHEN** a pull request imports a `ui` file from a `domain` file
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: An import cycle
- **WHEN** two files in the same layer import values from each other
- **THEN** the structure check fails and prints the chain of files that forms the cycle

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

### Requirement: Limit where outside things are touched
Only the `obsidian` layer MUST be allowed to import `obsidian` and `electron`. Only the `ui` layer MUST be allowed to import outside libraries that go into the distributed bundle. The `domain` and `editor` layers MUST NOT use screen things (the DOM). This MUST be checked by a type check that does not load the DOM types.

#### Scenario: The screen layer reads Obsidian
- **WHEN** a pull request imports `obsidian` in a `ui` file
- **THEN** the structure check fails

#### Scenario: The state layer uses the DOM
- **WHEN** code that uses `document` is written in an `editor` file
- **THEN** the type check of `npm run build` fails

### Requirement: File size
Each TypeScript file under `src/` MUST be at most 500 lines. `styles.css` and the test files MUST be exempt from this limit (an Obsidian plugin ships its look as a single `styles.css`).

#### Scenario: Over 500 lines
- **WHEN** a pull request makes a file under `src/` 501 lines long
- **THEN** the structure check fails and prints the file name and the line count

### Requirement: One path changes a note
Only the commands of the `editor` layer MUST change the content of a note (the tree), the selection, the folding and the undo history. The `ui` and `obsidian` layers MUST NOT rewrite the tree directly (they cannot import the functions that change the tree, and they receive the tree in a read-only form). A command MUST always proceed in the same order: refuse in view-only mode (during a presentation), change the tree, bring the Markdown in line, record for undo, notify.

#### Scenario: The screen layer rewrites the tree directly
- **WHEN** code that rewrites the text of a node directly is written in a `ui` file
- **THEN** the type check of `npm run build` fails

#### Scenario: View-only mode
- **WHEN** during a presentation, an operation that changes the note comes from a key, the mouse, a paste, a file drop or a menu
- **THEN** whichever entry it comes from, it is refused at the same single place and the file does not change

#### Scenario: One operation is undone in one step
- **WHEN** one operation that changes the note is done, then "Undo" once
- **THEN** the content of the note and the selection return to what they were before the operation

### Requirement: One key table
The keys the map accepts, and what they do in each mode (normal, presenting), MUST be written in a single table. The key registrations that take priority over Obsidian's hotkeys MUST be generated from that table (no separate hand-kept list).

#### Scenario: Adding a key
- **WHEN** a row for a new key is added to the table
- **THEN** that key is also registered with Obsidian and takes priority over Obsidian's hotkey for the same key

#### Scenario: A key blocked during a presentation
- **WHEN** a key whose presentation behavior in the table is "block only" is pressed during a presentation
- **THEN** nothing happens, and Obsidian's hotkey for the same key does not fire either

### Requirement: Rules can be tested without a screen
The rules of the `domain` and `editor` layers (reading and writing Markdown, tree operations, kind rules, computing drop targets, selection, search matching, committing input, undo) and the rules kept in `src/ui/rules/` MUST be verifiable by unit tests that use neither a browser nor Obsidian (`npm run test:unit`). A change that adds or alters these rules MUST add unit tests in the same change.

#### Scenario: Testing commands
- **WHEN** `npm run test:unit` is run
- **THEN** the Markdown and the selection after `editor` commands (add, delete, move, paste, undo) are verified without launching a browser

#### Scenario: Testing the rules of the screen layer
- **WHEN** `npm run test:unit` is run
- **THEN** the key table and the momentum of the view are verified without launching a browser

### Requirement: The structure check runs automatically
The layer placement, the dependency direction, where outside things are touched, where the tree-changing functions may be read, the imports between screen parts and the file size MUST be verifiable with `npm run check:structure`. It MUST run in GitHub Actions on every pull request and every push to main, and the workflow MUST fail if even one place does not conform. It MUST also run on release tags, and no release MUST be created if it fails. On failure it MUST print which line of which file breaks which rule. There MUST be no list of exempt files.

#### Scenario: Everything conforms
- **WHEN** `npm run check:structure` is run on the code of main
- **THEN** it ends successfully

#### Scenario: A non-conforming pull request
- **WHEN** a pull request adds an import that breaks a rule
- **THEN** the GitHub Actions workflow fails

#### Scenario: A tag
- **WHEN** a release tag is put on code that fails the structure check
- **THEN** the workflow fails and no release is created

### Requirement: Name prefix
CSS classes and variables that this plugin defines MUST start with `mind-sweeper-` (except the state classes `is-` and `has-`). The prefix of the former name, `hmm-`, MUST NOT be used. The structure check MUST verify that no `hmm-` remains in `src/` and `styles.css`.

#### Scenario: Using the old prefix
- **WHEN** a pull request adds a class starting with `hmm-` to the source or `styles.css`
- **THEN** the structure check fails

### Requirement: The layout is documented
The roles of the layers, and which files are responsible for each spec (feature), MUST be written in "Source layout" in `docs/design-notes.md`. A change that adds, moves or splits files MUST update that section in the same change.

#### Scenario: Finding where to fix
- **WHEN** someone who wants to change a search rule reads "Source layout"
- **THEN** they learn which files handle the search matching rule, the search bar and the keys, without hunting through the source

### Requirement: Rules, parts and widgets in the screen layer
The `ui` layer MUST have a zone for what is decided without the screen, `src/ui/rules/`: tables and computations that keep no state of the map. A rules file MUST import only the `domain` and `editor` layers and other rules files, and MUST pass the type check that does not load the DOM types. Screen tools that hold no map state MUST be in `src/ui/widgets/` and MUST NOT import a part, the coordinator, the stage or the port types. The structure check MUST verify these imports.

#### Scenario: A rules file uses the screen
- **WHEN** code that uses `document` is written in a file in `src/ui/rules/`
- **THEN** the type check of `npm run build` fails

#### Scenario: A rules file reads a part
- **WHEN** a pull request imports a file in `src/ui/parts/` from a file in `src/ui/rules/`
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: A widget reads a part
- **WHEN** a pull request imports the stage or a part from a file in `src/ui/widgets/`
- **THEN** the structure check fails

### Requirement: Interaction tests are split by feature
The interaction tests MUST be kept as one file per feature area under `test/e2e/`. `npm run test:e2e` MUST run all areas, and it MUST be possible to run chosen areas alone.

#### Scenario: Running one area
- **WHEN** the interaction tests are started with the name of one area
- **THEN** only the steps of that area run

#### Scenario: Running everything
- **WHEN** `npm run test:e2e` is run
- **THEN** the steps of every area run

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

### Requirement: One screen part writes to the editor
In the `ui` layer only the coordinator and the commands part MUST receive the editor in a form that can change it. Every other part MUST receive a read-only form; the input field part alone also receives the entry points of an input session, to hand over what is typed. For any other change a part MUST ask the commands part, which makes the call to the editor and the screen follow-up that belongs to it. The structure check MUST verify where the changeable forms are imported.

#### Scenario: A part calls a changing command
- **WHEN** code that calls a command that changes the selection is written in the pointer part
- **THEN** the type check of `npm run build` fails

#### Scenario: Importing the changeable editor
- **WHEN** a pull request imports the changeable editor in a part other than the commands part
- **THEN** the structure check fails

### Requirement: Pointer rules are decided apart from the screen
What a press, a hold, a first move, a release without moving and a request for a menu do MUST be decided by functions in `src/ui/rules/pointer.ts` from facts such as the kind of pointer (a mouse, or a finger or a pen under the touch rules), the place, the modifier keys and the state of the map. The pointer part MUST carry out their answers. What several fingers do together (the pinch) stays in the part. Unit tests MUST cover these functions for the mouse and for touch.

#### Scenario: Testing a rule for both kinds of pointer
- **WHEN** `npm run test:unit` is run
- **THEN** it is verified, without launching a browser, that releasing on a selected node without children starts editing with the mouse and only selects with a finger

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

### Requirement: Restructurings are compared before and after
A change that claims to keep behavior MUST be checkable with `node test/compare-builds.cjs <ref>`, which runs the interaction tests on the sources of `<ref>` and on the current ones and compares what each page holds after every step: the Markdown, the DOM, positions and sizes, menus, and a fixed list of computed styles of the elements and their `::before` and `::after`. What no step ends in, such as a hovered button, is not compared.

#### Scenario: A color changes
- **WHEN** a change alters only the color of something a page shows at the end of a step, and the comparison is run against the commit before it
- **THEN** the comparison reports the step and the element that differ

#### Scenario: Nothing changes
- **WHEN** the comparison is run on a change that only moves code
- **THEN** it reports that no step differs

### Requirement: A step of folds alone uses the same undo records
Every step that changes folds alone MUST be recorded for undo in the same order as the changes of the note, also in view-only mode (where "Undo" and "Redo" stay refused). Its record MUST hold the folds, the selection and, for "Expand all" and "Collapse all", the view, and MUST NOT hold a copy of the tree. The notification after "Undo" or "Redo" of such a step MUST say that the folds changed and MUST NOT say that the content did.

#### Scenario: A step of folds alone does not touch the file
- **WHEN** "Collapse all" is done, then "Undo" once
- **THEN** the folds and the selection return to what they were, the folds are remembered again, and no save of the note is asked

#### Scenario: Between two changes of the note
- **WHEN** a node is renamed, "Collapse all" is done, another node is deleted, and "Undo" is done three times
- **THEN** the deletion, the folding and the renaming are taken back in this order, one per "Undo"

#### Scenario: A fold of one node
- **WHEN** one node is folded, then "Undo" once
- **THEN** the node is unfolded, the folds are remembered again, and no save of the note is asked

#### Scenario: Many folds in a large note
- **WHEN** in a note of several thousand nodes a node is folded and unfolded a hundred times
- **THEN** no record of these steps holds a copy of the tree

### Requirement: Limits of the undo records
At most 100 changes of the note MUST be kept for undo, and at most 500 steps in all (changes of the note and steps of folds alone together). When either number is passed, the oldest step MUST be dropped. Steps of folds alone MUST NOT count against the 100 changes of the note.

#### Scenario: Folds do not push edits out
- **WHEN** a node is renamed, a node is folded and unfolded 200 times, and "Undo" is done 201 times
- **THEN** the node has its old name again

#### Scenario: The oldest step is dropped
- **WHEN** 101 changes of the note are made and "Undo" is done as often as it does something
- **THEN** the first change is still there

#### Scenario: The limit of all steps
- **WHEN** a node is renamed, a node is folded and unfolded 500 times, and "Undo" is done as often as it does something
- **THEN** the node still has its new name

### Requirement: Elements are made with Obsidian's helpers
Code under `src/` MUST make elements with the helpers Obsidian adds to nodes (`createEl`, `createDiv`, `createSpan`, `createSvg`), called on the node the element goes into. It MUST NOT call `createElement`, `createElementNS` or `createDocumentFragment`, nor define a function named like a helper. The `ui` layer uses them without importing `obsidian`. Where Obsidian is not there, the test harness MUST install stand-ins; the source MUST NOT hold a second way.

#### Scenario: A part calls createElement
- **WHEN** a pull request calls `doc.createElement("div")` in a file under `src/`
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: A function named like a helper
- **WHEN** a pull request defines a function named `createEl` in a file under `src/`
- **THEN** the structure check fails

#### Scenario: On the test harness
- **WHEN** the interaction tests run in a browser without Obsidian
- **THEN** the map is built through the stand-ins of the harness, and no file under `src/` tells the two cases apart

#### Scenario: A map in another window
- **WHEN** the map is shown in another window than the one the plugin was loaded in, with thumbnails, the viewer and the help
- **THEN** every element belongs to the document of that window, and the pictures are shown

### Requirement: The stand-ins refuse what Obsidian refuses
The stand-ins of the test harness for Obsidian's helpers MUST do what the real functions do, not only what `obsidian.d.ts` says, and MUST throw where those throw. An SVG element MUST be made with at most one class: Obsidian's `createSvg` throws on a class with a space. Further classes are added to the element afterwards.

#### Scenario: Two classes for createSvg
- **WHEN** a pull request calls `svg.createSvg("path", "a b")` in a file under `src/`
- **THEN** the structure check fails, and an interaction test that reaches the call fails with the error that Obsidian throws

#### Scenario: Lines of a large map
- **WHEN** "Expand all" makes a map show more than 400 nodes, with stand-ins that throw like Obsidian
- **THEN** every node but the root has its line, and the map is fitted
