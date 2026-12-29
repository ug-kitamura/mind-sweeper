## MODIFIED Requirements

### Requirement: Import outside files
When a file outside the vault is dropped on the map or pasted in the map (`Ctrl+V` while the clipboard holds an image or files), the file MUST be copied into the vault, and a node whose single line points to that file MUST be added. There MUST be one node per file (in the order they were brought). For image, gif and video files (the extensions of `media`), an embed (`![[name]]`) MUST be written and a thumbnail MUST appear. For other files (PDF, spreadsheets, notes and so on, of any type), a link (`[[name]]`) MUST be written. The form of embeds and links (`[[ ]]` or Markdown style) MUST follow Obsidian's settings. Folders MUST NOT be accepted. A file that is not an image, a gif or a video MUST be copied into the same folder as the note; where images, gifs and videos are copied is in "Where images and videos are saved" (by default, also the same folder as the note).

#### Scenario: Drop an image on a node
- **WHEN** `photo.png` is dropped from the file explorer onto the node `- Materials`
- **THEN** `photo.png` is created in the same folder as the note, a node `![[photo.png]]` is added at the end of the children of `Materials`, and a thumbnail appears

#### Scenario: Drop an ordinary file on a node
- **WHEN** `document.pdf` is dropped from the file explorer onto the node `- Materials`
- **THEN** `document.pdf` is created in the same folder as the note, and a node `[[document.pdf]]` is added at the end of the children of `Materials`. No thumbnail appears

#### Scenario: Paste an ordinary file
- **WHEN** `estimate.xlsx` is copied in the file explorer, `- Materials` is selected and `Ctrl+V` is pressed
- **THEN** `estimate.xlsx` is created in the same folder as the note, and a node `[[estimate.xlsx]]` is added at the end of the children of `Materials`

#### Scenario: Drop a mix
- **WHEN** one image, one PDF and one video are dropped together on a node
- **THEN** three nodes are added; the image and the video are embeds and the PDF is a link. One `Ctrl+Z` removes all three

#### Scenario: Folder
- **WHEN** a folder is dropped from the file explorer onto a node
- **THEN** nothing happens and no notice appears

### Requirement: Names of copied files
When copying, if a file with the same name exists in the folder it is copied to, it MUST NOT be overwritten and a number MUST be added after the name. An image from the clipboard (named `image.png`) MUST be named `Pasted image YYYYMMDDHHmmss.png`. Characters that cannot be written in a link (`\ / : * ? " < > | # ^ [ ]`) MUST be removed from the name and replaced with `_`.

#### Scenario: Same name
- **WHEN** another `photo.png` is dropped while the folder has `photo.png`
- **THEN** the original file is untouched, `photo 1.png` is created and the node points to it

#### Scenario: Paste a screenshot
- **WHEN** a screenshot is copied, `- Materials` is selected and `Ctrl+V` is pressed
- **THEN** a file like `Pasted image 20261223125000.png` is created in the same folder as the note, and a node embedding it is added at the end of the children of `Materials`

### Requirement: Bring files in while editing
When a file is pasted or dropped into the input while editing, no node MUST be added, and the text of the embed or link of that file MUST be inserted at the cursor (several are separated by spaces). Whether to copy, where to copy, and whether it is an embed or a link, MUST be the same as when adding a node. Editing MUST continue. While editing the root (the file name), nothing MUST happen.

#### Scenario: Paste a screenshot while editing
- **WHEN** a screenshot is pasted while editing `- Materials`
- **THEN** `![[Pasted image ….png]]` is inserted at the cursor and editing continues

#### Scenario: Drop an ordinary file while editing
- **WHEN** `document.pdf` is dropped while editing `- Materials`
- **THEN** `[[document.pdf]]` is inserted at the cursor and `document.pdf` is created in the same folder as the note

#### Scenario: Drop a vault note while editing
- **WHEN** `Plan memo.md` is dropped from Obsidian's file list while editing `- Materials`
- **THEN** `[[Plan memo]]` is inserted at the cursor and no file is created

### Requirement: Undo an import
"Undo" after bringing in a file MUST remove the added nodes. Files copied into the vault MUST stay (the map never deletes files). "Redo" MUST bring back the nodes that point to the remaining files.

#### Scenario: Undo an import
- **WHEN** `Ctrl+Z` is pressed right after a file was dropped and a node was added
- **THEN** the added node disappears and the copied file remains

## ADDED Requirements

### Requirement: Where images and videos are saved
Where an image, a gif or a video (the extensions of `media`) from outside the vault is copied MUST follow the setting "Location for imported images and videos". The choices MUST be the three below, and the default MUST be "Same folder as the note".

- "Same folder as the note": the folder of the note
- "The assets folder beside the note": the folder `assets` in the folder of the note. When it does not exist, it MUST be created when a file is first saved there
- "Obsidian's attachment folder": the place Obsidian's own setting for new attachments gives for that note

The setting MUST NOT change where other files are copied (always the same folder as the note), and MUST NOT make a file inside the vault be copied. The rules for names, the form of embeds and the message reporting the copy MUST be the same for every choice. Files imported before the setting was changed MUST NOT be moved. When `data.json` has no value or an unknown value, it MUST be treated as "Same folder as the note".

#### Scenario: Default
- **WHEN** the setting was never changed and `photo.png` is dropped on a node of `Maps/Plan.md`
- **THEN** `Maps/photo.png` is created, as before

#### Scenario: The assets folder
- **WHEN** the setting is "The assets folder beside the note", `Maps/assets` does not exist and `photo.png` is dropped on a node of `Maps/Plan.md`
- **THEN** the folder `Maps/assets` is created, `Maps/assets/photo.png` is created, and the node embeds it with a thumbnail

#### Scenario: A file that is not an image or a video
- **WHEN** the setting is "The assets folder beside the note" and `document.pdf` is dropped on a node of `Maps/Plan.md`
- **THEN** `Maps/document.pdf` is created

#### Scenario: Same name in the assets folder
- **WHEN** the setting is "The assets folder beside the note" and another `photo.png` is dropped while `Maps/assets/photo.png` exists
- **THEN** `Maps/assets/photo 1.png` is created and "Copied: photo 1.png" appears

#### Scenario: Obsidian's attachment folder
- **WHEN** the setting is "Obsidian's attachment folder", Obsidian saves new attachments to the folder `Attachments`, and a screenshot is pasted on a node
- **THEN** `Attachments/Pasted image ….png` is created and the node embeds it

#### Scenario: A vault file
- **WHEN** the setting is "The assets folder beside the note" and `diagram.png` is dropped from Obsidian's file list
- **THEN** no file is created and the node embeds `diagram.png` where it is
