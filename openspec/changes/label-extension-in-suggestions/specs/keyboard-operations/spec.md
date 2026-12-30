# keyboard-operations

## MODIFIED Requirements

### Requirement: Link target suggestions
When `[[` is typed while editing a heading, bullet, numbered or text node, suggestions of the files in the vault (notes, images, videos, PDFs and every other file Obsidian knows) MUST appear just below the `[[`, or above it when there is more room there and the list does not fit below. Every file MUST be shown by its name without the extension, followed by its folder in a faint color. A file that is not a note MUST also show its extension in capital letters (such as `PNG`) as a small faint label at the right end of the row, as in Obsidian's file explorer; a note has no label. Typing the extension still finds the file. The characters typed next MUST narrow the suggestions. `↑` and `↓` MUST choose a suggestion, and `Enter`, `Tab` or a click on a suggestion MUST insert it ("What a chosen suggestion writes"). Editing MUST continue after that. `Esc` MUST close only the suggestions, and editing MUST continue. No suggestions appear when no file matches, or when a heading (`#`), a block (`^`) or an alias (`|`) is typed. They do not appear when editing the root (the file name) or code, quotes and tables.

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

### Requirement: The suggestions can be read and do not hide the input
In the list the whole name, the folder and the label of the extension MUST be readable: a name too long for one line MUST wrap, and neither the name nor the label MUST be cut. The list MUST NOT cover the line being typed. When all suggestions fit neither below nor above it, the list MUST take the side with more room, be as high as that room and scroll (with the wheel, a finger, and `↑` `↓`, which keep the chosen suggestion in sight). Scrolling the list MUST NOT move the map.

#### Scenario: Long names that differ only in the extension
- **WHEN** the vault has a `.png` and a `.pdf` with the same long name and that name is typed after `[[`
- **THEN** both suggestions show the name to its end, one with the label `PNG` and one with the label `PDF`

#### Scenario: The same name in two folders
- **WHEN** two files with the same long name are in different folders and both are suggested
- **THEN** the folder of each is shown

#### Scenario: A phone with the on-screen keyboard
- **WHEN** `[[` is typed where neither the space above nor the space below holds eight suggestions
- **THEN** the typed text stays visible, and the suggestions out of sight are reached by scrolling the list or with `↓`
