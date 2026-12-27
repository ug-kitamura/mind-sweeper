## ADDED Requirements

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
The rules of the `domain` and `editor` layers (reading and writing Markdown, tree operations, kind rules, computing drop targets, selection, search matching, committing input, undo) and the rules kept in `src/ui/rules/` MUST be verifiable by unit tests that use neither a browser nor Obsidian (`npm run test:unit`). A change that adds or alters these rules MUST add unit tests in the same change.

#### Scenario: Testing commands
- **WHEN** `npm run test:unit` is run
- **THEN** the Markdown and the selection after `editor` commands (add, delete, move, paste, undo) are verified without launching a browser

#### Scenario: Testing the rules of the screen layer
- **WHEN** `npm run test:unit` is run
- **THEN** the key table and the momentum of the view are verified without launching a browser
