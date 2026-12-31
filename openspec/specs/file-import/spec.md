# file-import Specification

## Purpose

Defines the rules for bringing files into the map. A file outside the vault is copied into the same folder as the note (an image or a video into the folder the setting names); a file inside the vault is not copied, and a node that points to it is added (an embed for images and videos, a link for others). It also defines where the node is added, what happens while editing and what undo does.

## Requirements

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

### Requirement: Vault files are not copied
When a file inside the vault is dropped on the map or pasted, it MUST NOT be copied, and a node that points to it MUST be added. As with outside files, images, gifs and videos MUST become embeds (with thumbnails) and others links. The following two MUST be treated as files inside the vault.

- Things brought from inside Obsidian: files dragged from the file list (one or several), and the target file when a link is dragged. Folders MUST NOT be accepted (folders among several items are skipped)
- Files dragged or copied from the operating system's file explorer whose original location is known to be inside the vault

When something is brought from inside Obsidian and there is no file to accept (only folders, or the link target is not found), the map MUST do nothing and leave it to Obsidian.

#### Scenario: Drop an image from the file list
- **WHEN** `diagram.png` is dropped from Obsidian's file list onto the node `- Materials`
- **THEN** the file is not copied, a node `![[diagram.png]]` is added at the end of the children of `Materials`, and a thumbnail appears

#### Scenario: Drop a note from the file list
- **WHEN** `Plan memo.md` is dropped from Obsidian's file list onto the node `- Materials`
- **THEN** the file is not copied, and a node `[[Plan memo]]` is added at the end of the children of `Materials`

#### Scenario: Drop several from the file list
- **WHEN** `diagram.png` and `document.pdf` are selected in Obsidian's file list and dropped together on a node
- **THEN** the two nodes `![[diagram.png]]` and `[[document.pdf]]` are added and no file is created

#### Scenario: Drop a folder from the file list
- **WHEN** a folder is dropped from Obsidian's file list onto a node
- **THEN** no node is added

#### Scenario: Drop a vault file from the file explorer
- **WHEN** `document.pdf`, which is inside the vault folder, is dropped from the operating system's file explorer onto a node
- **THEN** the file is not copied and a node `[[document.pdf]]` is added

### Requirement: Where file nodes are added
The node added for a file brought in MUST go, for a drop, at the end of the children of the node when dropped on its right half, and just above the node at the same level when dropped on its left half (the same as a dragged node, `pointer-operations`). On the root both halves MUST mean the end of its children. When dropped where there is no node, and for a paste, it MUST go at the end of the children of the selected node. Several files MUST keep their order in either place. At the end of children the kind rules are the same as for pasting text (paste in `keyboard-operations`). Just above a node, the added node MUST have the kind of that node, like a sibling added with a key (a bullet above a bullet, a numbered item above a numbered item, a heading above a heading, text above text; above code, a quote, a table or a rule, what a new node gets there). The selection after it is the same as after a paste: the node dropped on. On the right half of a code, quote, table or rule node, and for a paste on one, nothing MUST happen (the file is not copied either). Where a scenario says only that a file is dropped on a node, the right half is meant. While a file is dragged over the map, the color of the target node MUST change (for outside files and for files dragged from inside Obsidian). When the clipboard has both files and text, the files MUST be used. During a presentation, no drop or paste of any file MUST do anything.

#### Scenario: Drop on the left half
- **WHEN** `Plan memo.md` is dropped from Obsidian's file list on the left half of the node `- Materials`, a child of `- Project`
- **THEN** a node `[[Plan memo]]` is added just above `Materials`, as a child of `Project`

#### Scenario: Drop several on the left half
- **WHEN** `diagram.png` and `document.pdf` are dropped together on the left half of `- Materials`
- **THEN** the nodes `![[diagram.png]]` and `[[document.pdf]]` are added just above `Materials` in this order, and one `Ctrl+Z` removes both

#### Scenario: The kind of a node added above
- **WHEN** `target.md` is dropped on the left half of `- second` in the top-level list `- first`, `- second`, `- third`
- **THEN** the list is `- first`, `- [[target]]`, `- second`, `- third`, with no blank line between them

#### Scenario: Drop on the root
- **WHEN** a file is dropped on the left half of the root
- **THEN** a node is added at the end of the children of the root

#### Scenario: Drop where there is no node
- **WHEN** `- Others` is selected and then a file is dropped where there is no node
- **THEN** a node is added at the end of the children of `Others`

#### Scenario: A target that cannot take it
- **WHEN** a file is dropped on the right half of a table node
- **THEN** nothing happens and the file is not copied

#### Scenario: While dragging
- **WHEN** a file is dragged from Obsidian's file list over the node `- Materials`
- **THEN** the color of the node `Materials` changes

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

### Requirement: Report copies
When outside files are copied into the vault, a message at the bottom right of the map (`messages`) MUST report the copy. There MUST be one report per import (one drop, one paste). When one file was copied, it MUST say "Copied: " and the name it got in the vault (the name after numbering, if a number was added); when several were copied, the first name followed by " and n more". Files that were not copied (files inside the vault) MUST NOT be counted. When nothing was copied, no message MUST appear. The same MUST apply when files are brought into the input while editing.

When copying has not finished 0.5 seconds after it started, "Copying…" MUST stay shown, and when done it MUST change in place to the text reporting the copy. When copying finishes in less than 0.5 seconds, "Copying…" MUST NOT appear.

When some files could not be imported, "Could not import: " and the name (for several, the first name followed by " and n more") MUST appear as a separate message.

#### Scenario: Copy one
- **WHEN** another `photo.png` is dropped on a node while the folder has `photo.png`
- **THEN** "Copied: photo 1.png" appears at the bottom right

#### Scenario: Copy several
- **WHEN** three outside files are dropped together on a node
- **THEN** there is only one message at the bottom right: "Copied: ", the first name and " and 2 more"

#### Scenario: Vault file
- **WHEN** `diagram.png` is dropped from Obsidian's file list onto a node
- **THEN** a node is added but no message appears

#### Scenario: Takes time
- **WHEN** a large file that takes 2 seconds to copy is dropped on a node
- **THEN** "Copying…" appears after about 0.5 seconds, and when done that box changes to "Copied: " and the name

#### Scenario: Finishes at once
- **WHEN** a small image is dropped on a node
- **THEN** "Copying…" does not appear; only "Copied: " and the name appear

#### Scenario: Cannot import
- **WHEN** an unreadable file is dropped on a node
- **THEN** no node is added, and "Could not import: " and the name appear at the bottom right. No Obsidian notice appears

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

### Requirement: Drag and drop on mobile
On Obsidian's mobile app, files of the vault dragged inside Obsidian (from the file list, or a link) MUST be droppable on the map with the same result as on desktop. Files from outside Obsidian that are dropped on the map MUST NOT be imported there, and nothing inside the map MUST start the system's drag and drop (a long press that lifts a link, a picture or selected text). On desktop, both MUST work.

#### Scenario: A note from the file list on a phone
- **WHEN** on a phone `Plan memo.md` is dragged from Obsidian's file list and dropped on the node `- Materials`
- **THEN** a node `[[Plan memo]]` is added at the end of the children of `Materials` and no file is created

#### Scenario: An outside file dropped on a phone
- **WHEN** on a phone a file from outside Obsidian is dropped on a node
- **THEN** no file is created in the vault and the note is unchanged

#### Scenario: Something in the map is lifted on a phone
- **WHEN** on a phone the system starts a drag from a link inside a node
- **THEN** the drag is cancelled

#### Scenario: Desktop
- **WHEN** on desktop a file is dropped on a node
- **THEN** it is imported and a node for it is added
