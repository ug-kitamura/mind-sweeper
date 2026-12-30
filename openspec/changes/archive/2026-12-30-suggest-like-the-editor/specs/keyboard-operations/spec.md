# keyboard-operations

## MODIFIED Requirements

### Requirement: Link target suggestions
When `[[` is typed while editing a heading, bullet, numbered or text node, suggestions of the files in the vault (notes, images, videos, PDFs and every other file Obsidian knows) MUST appear just below the `[[`, or above it when there is more room there and the list does not fit below. Every file MUST be shown by its name without the extension, with its folder below the name in small gray letters. A file that is not a note MUST also show its extension in capital letters (such as `PNG`) as a small faint label at the top right of its row; a note has no label. Typing the extension still finds the file. The chosen suggestion MUST have another background color, and moving the mouse over a suggestion MUST choose it. The characters typed next MUST narrow the suggestions. `↑` and `↓` MUST choose a suggestion, and `Enter`, `Tab` or a click on a suggestion MUST insert it ("What a chosen suggestion writes"). Editing MUST continue after that. `Esc` MUST close only the suggestions, and editing MUST continue. No suggestions appear when no file matches, or when a heading (`#`), a block (`^`) or an alias (`|`) is typed. They do not appear when editing the root (the file name) or code, quotes and tables.

#### Scenario: Choose from the suggestions
- **WHEN** while editing a node, `[[Related` is typed, the second suggestion is chosen with `↓` and `Enter` is pressed
- **THEN** `[[Related` is replaced by a link to the second note (such as `[[Related research]]`) and editing continues

#### Scenario: Close the suggestions
- **WHEN** `Esc` is pressed while suggestions are shown
- **THEN** only the suggestions disappear, the text of the input stays and editing continues

#### Scenario: Click a suggestion
- **WHEN** one of the suggestions is clicked
- **THEN** it is inserted and the cursor stays in the input

#### Scenario: A note and an image with the same name
- **WHEN** the vault has `photo.md` and `photo.png` and `[[photo` is typed
- **THEN** two suggestions named `photo` are shown, one without a label and one with the label `PNG`

#### Scenario: Type the extension
- **WHEN** `[[photo.png` or `[[png` is typed
- **THEN** the suggestion `photo` with the label `PNG` is among those shown

### Requirement: Order of link target suggestions
When nothing has been typed after `[[`, the suggestions MUST come in this order, notes and other files together, each file once: the open note, the files in its folder, the files in the folders below it, the files opened recently (the last opened first), and the other files of the vault. Except for the recent ones, each group MUST be in alphabetical order of the names. For a note at the top of the vault the group of the folders below MUST be left out. When something has been typed, the better match MUST come first, for an equal match the group in the order above (the recent ones in their own order), and within a group the shorter name. Notes are compared by the name without the extension, other files by the name with it, and when a `/` is typed all files by the path. The list MUST hold at most 200 suggestions.

#### Scenario: Nothing typed
- **WHEN** `[[` is typed in `Maps/Plan.md`, whose folder also has `figure.png` and the folder `assets` with `demo.mp4`
- **THEN** the first suggestions are `Plan`, `figure` (`PNG`) and `demo` (`MP4`), and the files opened recently follow

#### Scenario: A vault with few other files
- **WHEN** `[[` is typed in a vault with many notes and one image in a folder of its own
- **THEN** the image has its place in the order like a note, and every file is listed once

#### Scenario: A note at the top of the vault
- **WHEN** `[[` is typed in a note at the top of the vault
- **THEN** after the files at the top of the vault come the files opened recently

#### Scenario: Narrow by the extension
- **WHEN** `[[png` is typed
- **THEN** the PNG files of the vault are among the suggestions

### Requirement: The suggestions can be read and do not hide the input
In the list the whole name, the folder and the label of the extension MUST be readable: a name or a folder too long for one line MUST wrap, and nothing MUST be cut. About five suggestions MUST be in sight at once where there is room, and the others MUST be reached by scrolling. The list MUST NOT cover the line being typed. When that height fits neither below nor above it, the list MUST take the side with more room, be as high as that room and scroll (with the wheel, a finger, and `↑` `↓`, which keep the chosen suggestion in sight). Scrolling the list MUST NOT move the map.

#### Scenario: Long names that differ only in the extension
- **WHEN** the vault has a `.png` and a `.pdf` with the same long name and that name is typed after `[[`
- **THEN** both suggestions show the name to its end, one with the label `PNG` and one with the label `PDF`

#### Scenario: Many files
- **WHEN** `[[` is typed in a vault with many files and a high pane
- **THEN** about five suggestions are in sight, and turning the wheel over the list shows the next ones while the map stays

#### Scenario: The same name in two folders
- **WHEN** two files with the same long name are in different folders and both are suggested
- **THEN** the folder of each is shown

#### Scenario: A phone with the on-screen keyboard
- **WHEN** `[[` is typed where neither the space above nor the space below holds five suggestions
- **THEN** the typed text stays visible, and the suggestions out of sight are reached by scrolling the list or with `↓`
