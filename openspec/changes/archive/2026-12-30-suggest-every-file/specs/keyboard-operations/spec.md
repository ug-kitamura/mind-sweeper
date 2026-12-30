# keyboard-operations

## MODIFIED Requirements

### Requirement: Link target suggestions
When `[[` is typed while editing a heading, bullet, numbered or text node, suggestions of the files in the vault (notes, images, videos, PDFs and every other file Obsidian knows) MUST appear just below the `[[`, or above it when there is more room there and the list does not fit below. A note MUST be shown by its name without the extension, and any other file by its name with the extension. The characters typed next MUST narrow the suggestions. `↑` and `↓` MUST choose a suggestion, and `Enter`, `Tab` or a click on a suggestion MUST insert it ("What a chosen suggestion writes"). Editing MUST continue after that. `Esc` MUST close only the suggestions, and editing MUST continue. No suggestions appear when no file matches, or when a heading (`#`), a block (`^`) or an alias (`|`) is typed. They do not appear when editing the root (the file name) or code, quotes and tables.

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
- **THEN** the suggestions show both `photo` and `photo.png`

## ADDED Requirements

### Requirement: Order of link target suggestions
At most eight suggestions MUST be shown. When nothing has been typed after `[[`, five places MUST go to notes and three to other files, notes first; places one group cannot fill go to the other. In each group the files opened recently MUST come first, then those changed most recently, and the open note MUST NOT be listed. When something has been typed, notes and other files MUST be ranked together, the better match first (for an equal match, notes first). Notes are compared by the name without the extension, other files by the name with it, and when a `/` is typed all files by the path.

#### Scenario: Nothing typed
- **WHEN** `[[` is typed in a vault with many notes and many images
- **THEN** five notes and then three files that are not notes are shown, each group with the recently opened ones first

#### Scenario: A vault with few other files
- **WHEN** `[[` is typed in a vault with many notes and one image
- **THEN** seven notes and then the image are shown

#### Scenario: Narrow by the extension
- **WHEN** `[[png` is typed
- **THEN** the PNG files of the vault are among the suggestions

### Requirement: The suggestions can be read and do not hide the input
In the list the whole name, with its extension, and the folder MUST be readable: a name too long for one line MUST wrap and MUST NOT be cut. The list MUST NOT cover the line being typed. When all suggestions fit neither below nor above it, the list MUST take the side with more room, be as high as that room and scroll (with the wheel, a finger, and `↑` `↓`, which keep the chosen suggestion in sight). Scrolling the list MUST NOT move the map.

#### Scenario: Long names that differ only in the extension
- **WHEN** the vault has a `.png` and a `.pdf` with the same long name and that name is typed after `[[`
- **THEN** both suggestions show the name to its end, with `.png` and `.pdf`

#### Scenario: The same name in two folders
- **WHEN** two files with the same long name are in different folders and both are suggested
- **THEN** the folder of each is shown

#### Scenario: A phone with the on-screen keyboard
- **WHEN** `[[` is typed where neither the space above nor the space below holds eight suggestions
- **THEN** the typed text stays visible, and the suggestions out of sight are reached by scrolling the list or with `↓`

### Requirement: What a chosen suggestion writes
A chosen suggestion MUST replace everything from `[[` to the typed position (and a `]]` right after it). For an image, a gif or a video (the extensions of `media`) an embed (`![[photo.png]]`) MUST be written, and for a note or any other file a link (`[[Plan]]`, `[[paper.pdf]]`), the same as for a file of the vault dropped on the map (`file-import`). The form (`[[name]]` or `[name](path)`) follows Obsidian's settings, and the text of a link MUST NOT be empty. When an embed is written and a `!` stands right before the `[[`, that `!` MUST be replaced too. When a link is written, a `!` typed before the `[[` MUST stay.

#### Scenario: Choose an image
- **WHEN** while editing `- Materials`, `[[dia` is typed, `diagram.png` is chosen and the edit is confirmed
- **THEN** the line becomes `- Materials![[diagram.png]]` and the node shows a thumbnail

#### Scenario: Choose an image after an exclamation mark
- **WHEN** `![[dia` is typed and `diagram.png` is chosen
- **THEN** `![[dia` is replaced by `![[diagram.png]]`, with one `!`

#### Scenario: Choose an image inside closed brackets
- **WHEN** `![[]]` is typed, the cursor is put between the brackets, `dia` is typed and `diagram.png` is chosen
- **THEN** the text becomes `![[diagram.png]]`, with one `!` and one `]]`

#### Scenario: Choose a PDF
- **WHEN** `[[pap` is typed and `paper.pdf` is chosen
- **THEN** `[[pap` is replaced by `[[paper.pdf]]`

#### Scenario: Choose a PDF with Markdown links
- **WHEN** Obsidian is set to Markdown links and `paper.pdf` is chosen
- **THEN** a link with a text that can be seen (`[paper.pdf](paper.pdf)`) is inserted

#### Scenario: Choose a note after an exclamation mark
- **WHEN** `![[Pl` is typed and the note `Plan` is chosen
- **THEN** the text becomes `![[Plan]]`
