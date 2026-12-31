# Mind Sweeper

English | [日本語](README.ja.md)

<img src="assets/logo.svg" alt="Mind Sweeper logo" width="96">

<h3><i>— Turn the clutter in your head into structure. Before it blows up.</i></h3><br>

A plugin that lets you view, write and rearrange an Obsidian note as a mind map, just as it is.

- Each heading, list item and line of text becomes one item on the map.
- What you add or move on the map is written straight back to your ordinary note (Markdown). No special file is created.
- You can write down your thoughts and reorder them with the keyboard alone.

![The map screen. The note name is on the left, and headings and list items branch out to the right](assets/screenshot.png)

The picture above shows the following note (`Book club prep.md`) opened as a map.

```markdown
# Goals

- 💡 Finish one book together
- Meet once a month, keep it casual

# Preparation

## Pick a book

1. List three candidates
2. Vote
3. Check if the library has it

## Place and date

- [x] Fix the date
- [ ] Book a room
- [ ] Send the invitation

# On the day

- ⭐ Everyone shares one favorite part
- Choose the next book ==on the spot==
```

## Demo

<div hidden style="display:none">

https://github.com/user-attachments/assets/ce3d4bef-7f49-4013-bf5f-8b140c05fa09

</div>

<video src="https://raw.githubusercontent.com/ug-kitamura/mind-sweeper/HEAD/assets/demo.mp4" controls preload="metadata" poster="https://raw.githubusercontent.com/ug-kitamura/mind-sweeper/HEAD/assets/screenshot.png" width="100%"></video>

## Installation

Mind Sweeper is in Obsidian's list of community plugins.

1. In Obsidian, open "Settings → Community plugins". If community plugins are still turned off (restricted mode), turn them on first.
2. Press "Browse" and search for "Mind Sweeper".
3. Press "Install", then "Enable".

It needs Obsidian 1.8.7 or later.

If you cannot use the list, you can place the files by hand instead.

1. Download `main.js`, `manifest.json` and `styles.css` from the latest of [Releases](../../releases).
2. Make a folder named `mind-sweeper` in `.obsidian/plugins/` in your vault, and put the three files into it.
3. In Obsidian, open "Settings → Community plugins" and enable Mind Sweeper in the list of installed plugins. If it is not in the list, press the reload button beside the list, or restart Obsidian.

## First steps

This manual uses only three terms.

- **Node**: One item on the map. One heading, one list item, or one line of text is one node.
- **Root**: The leftmost node. It holds the name of the note.
- **Parent, child, sibling**: The node connected on the left is the parent, nodes connected on the right are children, and nodes with the same parent are siblings.

Try these six things first.

1. **Open**: Open a note and click the Mind Sweeper icon at the top right of the note. The same icon is in the left ribbon; click that one again to go back to the usual view.
2. **Move around**: Use the arrow keys to move the selection. `→` goes to a child, `←` to the parent, `↑` `↓` to the node above or below.
3. **Add**: `Enter` adds a sibling below the selected node. `Tab` adds a child.
4. **Write**: Type, then press `Enter` to confirm. To fix a node later, select it and press `F2` (if you just start typing on a selected node, its whole content is replaced). With the mouse, press and hold a node to edit it with all its text selected. Press `Esc` to cancel.
5. **Rearrange**: Drag a node and drop it on the right half of another node to make it a child, or on the left half to place it just above. Its children move with it.
6. **Fold**: `Space` folds the children of the selected node. Press it again to unfold.

If you make a mistake, `Ctrl+Z` undoes it. "Undo" is also in the menu that opens when you right-click the background of the map, and in the three-dot menu at the top right. Folding and unfolding can be undone too, one step at a time, including "Expand all" and "Collapse all" at the top right of the map. On macOS, use `Cmd` instead of `Ctrl`.

## What you can do

### How a note maps to the map

| In the note | On the map |
| --- | --- |
| The name of the note | The root (a purple pill) |
| Heading (`#` to `######`) | A node with a frame. The number of `#` is the depth |
| Bullet (`- item`) | A node with a dot. The indentation is the depth |
| Numbered item (`1. item`) | A node with a number |
| Checkbox (`- [ ] item`) | A node with a box. Checking it strikes the text through |
| Ordinary text | One line is one node |
| Code block, quote, table | One node as a whole |
| Comment (`<!-- -->` and `%% %%`) | One node as a whole. Shown as written, in a faint color |
| Rule (`---`) | A gray dotted line. Shown where it is written (in line with the text before it) |

Just opening a note does not change the file. Only the lines of the nodes you edit on the map are rewritten, so the style of the other lines (indentation width, markers) stays as it was. Newly added lines follow the style of the note: the indentation is the one the note uses (tab, 4 spaces or 2 spaces), and the bullet marker (`-` `*` `+`) is the same as the neighboring line or the parent. In a note that has no indented lines yet, the setting "Default indentation" is used. Properties (front matter) are not shown on the map and are kept as they are.

### Changing the kind (bullet, number, heading, checkbox)

While you edit, the text field also shows the marker at the start of the line, like `- Background` or `## Background`. Retype the marker and confirm to change the kind of the node.

- Change `-` to `1.` for a numbered item, to `##` for a heading, or to `- [ ]` for a checkbox.
- A newly added node gets the same kind as its neighbor.
- `Ctrl+L`, or a click on the box, checks and unchecks a checkbox.

### Reordering and changing levels

- `Ctrl+↑` `Ctrl+↓` move a node up and down among its siblings.
- `Ctrl+→` moves it one level deeper (it becomes a child of the sibling just above), and `Ctrl+←` one level shallower (just below its parent).
- You can also drag (step 5 of "First steps").
- When the kind cannot be written at the new place, it is changed automatically to one that can (a heading put under a bullet becomes a bullet).

### Working with several nodes

- `Shift+↑` `Shift+↓`, `Ctrl+click` and `Shift+click` select several nodes. `Esc` goes back to one.
- `Ctrl+C` `Ctrl+X` `Ctrl+V` copy, cut and paste nodes together with their children. Pasted nodes go to the bottom of the children of the selected node.
- What you copy is Markdown text, so you can paste it into other apps as it is. A list copied in another app can be pasted onto the map too.
- `Delete` removes the selected nodes together with their children.

### Marking (icons, bold, highlight)

- From the panel at the top right of the map, you can put an icon on a node (21 icons such as 💡 ⭐ ❓ ❗). Click the same icon again to remove it. In the note, it is kept as an emoji.
- The top row of the panel, or the right-click menu, turns bold, italic and highlight on and off (`Ctrl+B` for bold, `Ctrl+I` for italic).
- To mark only part of the text, select that range while editing and then do the same.

### Searching

`Ctrl+F`, or the magnifier at the top right of the map, shows the search bar. It jumps to the nodes that contain what you type; `Enter` goes to the next match and `Shift+Enter` to the previous one. Nodes inside folded branches are searched too. `Esc` closes it.

Obsidian's outline (in the right sidebar) works with the map too: choose a heading there and the map jumps to its node. Folding a heading on the map folds it in the outline too, and the other way round.

Switching between the map and the Markdown view keeps your place: the note opens at the node you had selected, and the map selects the node for the place you were at in the note.

### Rules

A line with only `---` (also `***` and `___`) is shown as a dotted line in the same color as the branches (the branch leading to it is dotted too). Its length follows the widest node at the same level (kept within a fixed range so that it is neither too short nor too long). A rule appears where it is written, just like ordinary text. A rule written between two headings appears at the bottom of the preceding heading.

To add one on the map, write `---` in a node and confirm. A rule cannot have children, formatting or icons. Dropped onto a bullet, it becomes a rule inside that item. Adding, moving or deleting a rule never changes the place of other nodes. When you drop a rule between two headings, it goes inside the preceding heading, and a message appears at the bottom right of the map.

### Links

- Type `[[` while editing to get suggestions of the notes and files (images, videos, PDFs and so on) in your vault. Choose with `↑` `↓` and insert with `Enter`. An image or a video is shown as a thumbnail, anything else becomes a link.
- Click a link on the map to open that note. Text that starts with `https://…` can be opened with a click too.
- A note or a file embedded with `![[name]]` that is not an image or a video is shown as a link. Its content is not shown on the map.
- Drag a note or a file from Obsidian's file list and drop it on the right half of a node to add a child node with a link to that file (`[[name]]`), or on the left half to add it just above. Images and videos are shown as thumbnails. The file is not copied. This works on a phone and a tablet too.

### Images and videos

- An image or video written in a node (`![[figure.png]]`) is shown as a small thumbnail below the text of the node. Click it to see it large; `←` `→` switch to the previous and next image, and `Ctrl+wheel` changes the size.
- When you write the address of a YouTube video in a node, as it is or as a link (`[text](https://www.youtube.com/watch?v=…)`), a thumbnail of the video is shown below it. Click it, then ▶, to play it. `Ctrl+wheel` changes the size while it plays, too. If YouTube does not allow a video to be played there, it opens in your browser instead.
- Drop an image or video file from your computer onto a node to copy it into the same folder as the note (or the folder chosen in the setting "Location for imported images and videos") and add it to the map, as a child of that node or just above it in the same way. You can also paste a screenshot with `Ctrl+V`. After copying, a message at the bottom right of the map tells you the name the file was given.
- Files that are not images or videos (such as PDFs) can be dropped or pasted in the same way: the file is copied into the same folder as the note, and a node with a link to it (`[[paper.pdf]]`) is added.
- A file that is already in the vault is not copied. The node points to that file as it is.

### Code, quotes and tables

A code block, a quote or a table becomes one node as a whole, and a table is shown as a table. `F2` edits it as Markdown; `Enter` confirms and `Alt+Enter` inserts a new line. To write a new one, add a node and type ` ``` ` for code, `>` for a quote or `|` for a table at the start of the line: the input then takes several lines. The closing ` ``` ` of code is added for you, and so is the `| --- | --- |` line of a table when you leave it out. Tall ones are shown only partway. `→`, or a click on the mark at the bottom, shows the whole.

<img src="assets/blocks.png" alt="One map with a table cut partway with a mark at the bottom that shows the whole, a quote shown whole, and a code block shown whole, each as one node" width="946">

A comment that starts at the beginning of a line (`<!-- memo -->` or `%% memo %%`, also over several lines) becomes one node as a whole in the same way. Comments that disappear in Obsidian's reading view are shown on the map as written, in a faint color. Lines inside that start with `# ` or `- ` do not become headings or items. A bullet or heading whose text is only a comment (`- <!-- memo -->`) is shown in a faint color too. A comment in the middle of a sentence (`text <!-- memo --> more text`) stays part of the text node, and only the comment is shown in a faint color. Comments are hidden during presentation mode (when an item whose text is only a comment has children, a node with just its marker remains and the children are shown under it).

A comment cannot have children, formatting (such as bold) or icons (a bullet whose text is only a comment can have children). When you start editing, the cursor is placed at the end of the text inside (just before `-->`), and when you start with a long press, only the text inside, without the markers, is selected.

### Showing it to others (presentation mode)

Click ▶ at the top right of the map: the map alone fills the screen and is shown at the size where the whole map fits. When you finish, it also returns to the size where the whole map fits. During a presentation the map is view-only, so nothing is rewritten by accident. Comments (`<!-- -->` and `%% %%`) are hidden. You can still move with the arrow keys, fold and unfold, fit the view (`F5`), search, and enlarge images. Tall code, quotes and tables open and close with a click, like a node with children: the first click selects, the next ones show the whole or cut it again. On desktop, the note name and the buttons in the top bar become larger so that they can be seen from far seats. `Esc` or ⏸ ends it.

### Exporting as a picture (PNG, PDF)

Right-click a node and choose "Export branch (PNG)" or "Export branch (PDF)" to save that node and everything below it as one picture in the same folder as the note. Choosing it on the root exports the whole map. Only the nodes you can see now are included (folded branches are not). A picture holds up to 2,000 nodes; when more are showing, a message asks you to fold some branches or to export a branch.

### The view of the whole map

- Buttons at the top right of the map (from the left): Search / Presentation mode / Expand all / Collapse all / Fit to view / Open as Markdown / Keyboard shortcuts
- "Fit to view" (`F5`) sets the size at which the whole map just fits. Small maps are enlarged (up to 250%) and large maps are shrunk (down to 20%).
- Drag an empty area or use the wheel to move the view, and `Ctrl+wheel` to zoom.
- The mouse's "back" and "forward" buttons work as Obsidian's "back" and "forward". You can return from a note opened through a link to the note you came from (`Ctrl+Alt+←` works too).
- The folded state, and the zoom, position and selected node, are remembered per note. The next time you open the note, it opens with the same view.
- When you open or close a sidebar, or resize the window, what was in the middle stays in the middle.

### On a phone or a tablet

From version 0.2.0, Mind Sweeper also works in Obsidian's mobile app. Almost everything is the same as on desktop, with a finger in place of the mouse and the keys.

<img src="assets/screenshot-phone.png" alt="The whole map on a phone held sideways. Undo, redo and edit are at the bottom left" width="480">

| Operation | Action |
| --- | --- |
| Tap | Select a node. Tapping the selected node again folds or unfolds its children |
| Drag with one finger | Move the map |
| Pinch | Zoom in and out |
| The pencil at the bottom left | Edit the selected node. Press it again to confirm |
| Hold a node, then lift the finger | Menu of the node (add, delete, copy and more) |
| Hold a node, then drag | Carry the node. Its name follows just above the finger: lay it on the right half of another node to make it a child, or on the left half to place it just above |
| Hold the background | Menu for the whole map |

- "Undo" and "Redo" are next to the pencil. The arrow keys and other keys also work if you connect a keyboard.
- On a phone, the top bar has only search, fit to view and "Open as Markdown". The rest (presentation mode, expand all, collapse all and more) is in the three-dot menu.
- To add a note or a file, open the file list, hold the file, and carry it to the map.
- Exporting as a picture and dropping files from outside Obsidian work on desktop only for now.

The same list is in "Controls": in the three-dot menu on a phone, and behind the "?" button on a tablet.

## Key reference

Click the "?" button at the top right of the map to see the same list in the middle of the screen. `Esc`, or a click outside the list, closes it.

| Key | Action |
| --- | --- |
| `→` / `←` | To a child (unfolds if folded) / to the parent |
| `↑` / `↓` | To the node above / below |
| `Home` / `End` | To the first / last sibling |
| `Ctrl+Home` / `Ctrl+End` | To the root / to the bottom node |
| `Enter` / `Shift+Enter` | Add a sibling below / above |
| `Tab` / `Insert` | Add a child |
| Typing | Replace the content and edit |
| `F2` | Edit, keeping the content (on the root: rename the note) |
| `Space` | Fold / unfold |
| `Backspace` | Fold if unfolded. Go to the parent if folded |
| `Ctrl+↑` / `Ctrl+↓` | Move up / down among siblings |
| `Ctrl+→` / `Ctrl+←` | One level deeper / shallower |
| `Shift+↑` / `Shift+↓` | Extend the selection |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | Copy / cut / paste |
| `Delete` | Delete with children |
| `Ctrl+Z` / `Ctrl+Shift+Z` (`Ctrl+Y`) | Undo / redo |
| `Ctrl+L` | Toggle the checkbox |
| `Ctrl+B` / `Ctrl+I` | Bold / italic |
| `Ctrl+F` | Search |
| `F5` | Fit to view |
| Menu key / `Shift+F10` | Menu of the selected node |

Keys while editing:

| Key | Action |
| --- | --- |
| `Enter` | Confirm |
| `Tab` | Confirm and add a child |
| `Esc` | Cancel |
| `Alt+Enter` | New line (while editing code, quotes and tables) |
| `[[` | Suggest notes and files |

Mouse:

| Operation | Action |
| --- | --- |
| Click | Select. Clicking the selected node again folds or unfolds it if it has children, and edits it otherwise |
| Click the circle at the right end of a node | Fold / unfold |
| Drag | Move the node |
| Long press (0.5 s) | Edit with all the text selected (except the root; for a comment, the text inside without the markers) |
| Right-click | Menu (add, edit, copy, bold, export, delete and more) |
| Right-click the background | Menu for the whole map (undo, redo, search, presentation mode, expand all, collapse all, fit to view, open as Markdown) |

You can assign hotkeys of your choice in Obsidian's settings to switching to the map (the command "Toggle between mind map and Markdown") and to presentation mode ("Toggle presentation mode").

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Language | Follow Obsidian | Language of menus, help and messages (Follow Obsidian / English / 日本語). "Follow Obsidian" means Japanese when Obsidian is in Japanese, and English otherwise. Command names and the buttons of open maps change after Obsidian is reloaded |
| Characters per line (full-width) | 50 | Longer text wraps inside the node. Two half-width characters (such as Latin letters) count as one |
| Maximum height of code, quotes and tables | 220px | Taller ones are shown only partway. Set 0 to always show them in full |
| Animation | On | Animates node positions when you add or fold nodes, and fades the messages at the bottom right of the map in and out |
| Export location | Same folder as the note | "The out folder beside the note" saves in a folder named `out` in the note's folder (created when it does not exist). "Ask every time" opens a dialog for choosing where to save |
| Location for imported images and videos | Same folder as the note | Where images and videos you drop or paste from outside the vault are saved: the same folder as the note, the `assets` folder beside the note, or Obsidian's attachment folder (Obsidian's own setting "Default location for new attachments"). Other files are always saved in the same folder as the note |
| Default indentation | Tab | The indentation used when a child is first written under an item in a note that has no indented lines yet (Tab / 4 spaces / 2 spaces). In a note that has indented lines, the note's own indentation is used |

## Things to know

- Phones and tablets are supported from version 0.2.0. Earlier versions work in the desktop version of Obsidian only. It has been checked on Windows, iPhone and iPad (not on Android).
- Code, quote, table, comment and rule nodes cannot have children. To add a description to a table, make a node for the description and put the table under it as a child.
- Under a heading, text and list items come first and child headings come after (this is how Markdown works).
- Only `[ ]` and `[x]` are read as checkboxes. Others such as `[/]` are shown as text.
- A heading written with `===` or `---` on the next line is not read as a heading and is shown as text (a `---` directly below text is not a rule either; with a blank line in between it is a rule).
- A rule placed between two headings goes to the bottom of the preceding heading (in Markdown it is the same line).
- Only comments that start at the beginning of a line and are closed are read as comments. An unclosed comment is read as ordinary text.
- An exported PDF is a picture, so its text cannot be selected or searched.
- A note with many large images may take time to open.
- When you undo the import of a file, the node is removed but the copied file remains.

The detailed rules (such as the cases in which a kind is changed automatically) are organized per feature in [`openspec/specs/`](openspec/specs/).

## Files and network use

- This plugin does not send the content of your notes or any usage data anywhere. Network access happens only in two cases. When a note embeds an image or video at an outside address, like `![](https://…)`, it is loaded from that address to show it on the map (and once more when you export the map). When the address of a YouTube video is written in a note, as it is, as a link or as an embed, the picture of the video is loaded from YouTube when the map shows it (and once more when you export the map), and in a larger size when you click it. YouTube's player is loaded only when you press ▶ in the enlarged view.
- Files outside the vault are read only when you drop or paste an outside file (an image, a video or any other file) onto the map. The file is copied into the same folder as the note, or, for an image or a video, into the folder chosen in the setting "Location for imported images and videos".
- Files are written outside the vault only when you set "Export location" to "Ask every time" and choose a place outside the vault.
- Copy, cut and paste read and write the clipboard.
- While you type `[[` in a node, the names of the files in your vault (notes, images and others) are listed to suggest link targets. The list is only shown to you; it is not stored or sent anywhere.
- The folded state and the view position are not written into notes. They are stored in the plugin's data (`data.json`) per note location (for the 300 most recent notes). A folded node is remembered by its text, so this data contains the text of folded nodes.

## License

[MIT License](LICENSE).

The shapes of the icons in the panel and on nodes come from [Lucide](https://lucide.dev) (ISC License; some come from Feather and are under the MIT License). Exported pictures are made with [html-to-image](https://github.com/bubkoo/html-to-image) (MIT License). Their copyright notices and license texts are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), and are also included at the top of the built `main.js`.

## For developers

Mind Sweeper is a tool for organizing information into structure. In building it, we value these four things.

- **A quiet look.** No color coding or decoration. Colors and fonts follow the Obsidian theme.
- **Few features.** Only what helps you organize structure and refine your writing is added.
- **Reliable behavior.** Opening a note does not rewrite it, and only the lines you edit are written back. Nodes you did not operate on do not move.
- **No exceptions.** Consistent rules are chosen over special behavior for particular cases.

Development is spec-driven, using [OpenSpec](https://github.com/Fission-AI/OpenSpec). The specs are decided in dialogue between a person and an AI, and the AI writes the code from the decided specs. When behavior changes, the change to the spec is written before the code. Repeating this cycle refines the specs, and the quality of the code rises with them.

The steps for building and testing and the working rules are in [AGENTS.md](AGENTS.md), and the specs are in [`openspec/specs/`](openspec/specs/).
