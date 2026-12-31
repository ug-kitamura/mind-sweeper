# Design

## Decisions

- **The field changes, not the node.** While typing, the node in the tree keeps its kind; only the input is replaced (`InlineEditor`). The kind is decided at the commit, by the text, as for every other edit. So `Esc`, an undo and a reload during the edit need nothing new.
- **Only when the marker is new at the head of the line.** Editing a text that already starts with `|` (a lone table row in an existing note) stays in the one-line input, so correcting a word does not turn it into a table. `Alt+Enter` or `Shift+Enter` there opens the multi-line input with the line break, because a break is only possible in it.
- **After the marker of an item too.** The input of a new node next to or under an item already holds `- `. Someone who types a fence there wants the block, not an item without text that holds it. Comments are left out: an item whose text is only a comment is a thing of its own (`Items and headings whose text is only a comment`). Headings are left out: a block cannot stand among headings, so it would jump into the heading above. Removing the `## ` first says that this is wanted.
- **A node with children is left alone**, because a block cannot have children.
- **It goes back.** When the marker is deleted again and one line is left, the one-line input returns with the marker of the item, so a slip of the finger costs nothing.
- **Closing is done where the tree is written, not in the field** (`seal` in `settle`). The field closes what it opens, but the same damage came from pasting, from deleting the closing fence of existing code, and from adding a node below code that is not closed at the end of a note. `seal` looks at the lines as they would be written, with the functions the parser uses, and closes what would run over its own node.
  - A fence is closed whenever its node was changed, and when something follows it. Code that is not closed at the very end of a note and is not touched stays as it was.
  - A comment is closed only when it would really take something in. A comment left open with no end mark after it stays text, as the spec already says (`What is not read as a comment`).
- **The delimiter row is added at the commit**, not while typing, so what is typed is not disturbed. A line counts as a row when it starts and ends with `|`. `|x| < 3` stays text. It is not added in the one-line input.
- **Code on the line of an item is two nodes that share a line**: the item, with no text, and the code as its first child. This is what Markdown makes of it, and it is how code below an item with text already looks on the map. A single code node was the other choice, but the number, the checkbox and the children of the item would have had no place.
  - The original lines are kept as for every node; both are marked (`RawInfo.shared`), and the writer joins them again. When the item gets a text, or the code moves away, each is written on lines of its own.
  - An item without text whose first child is code is written this way also when it is new: below a line with only a marker, a blank line would put the code outside the item in Markdown. Code that a note has on a line of its own there stays there.
  - A checkbox followed by a fence is no code in Markdown, but everyone who writes it means code, so it is read the same way. The map does not write it by itself.
- **Where such code ends**: at its closing fence. When there is none before the next item or heading that is outside the item, it ends with the item. So a text that merely starts with a fence (`` - ``` is a fence ``) takes nothing in, and lines that are indented too little (common in such lists) still belong to the code.
- **Other code inside an item** ends at its closing fence, wherever that stands (as before), and without one at the end of the item instead of the end of the note.
- **Nothing typed after the marker, and the edit left by a click elsewhere: dropped**, like the marker-only input of the other kinds.

## Looked at and left

- `$$`: the map reads each line as its own text, so nothing is taken in on the map.
- A line `--- | ---` written right below a text with a `|` makes a table with it. That is how Markdown reads a table written line by line.
- Several lines, the first of them a heading, typed into the input of code, a quote or a table: the siblings after it become children of the heading, and the notice says so (as before).
- A comment of several lines that starts on the line of an item (`- <!--`): see `docs/backlog.md`.

## Risks

- On an iPhone and an iPad the keyboard must stay up when the input is replaced. The new field gets the focus in the same event. To be looked at on the devices.
