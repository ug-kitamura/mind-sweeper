# markdown-node-mapping Specification

## Purpose
Defines which line of Markdown becomes which kind of node, and how edits on the map are written back to the file. Opening alone does not change the file, and only the lines of the nodes that were touched change.

## Requirements

### Requirement: Lines that become nodes, and their kinds
Mind Sweeper MUST read Markdown content as nodes of the following kinds. The file name becomes the root node. Front matter does not become a node and is kept as it is. Blank lines do not become nodes.

| Markdown | Kind | Unit of a node |
| --- | --- | --- |
| ATX headings `#` to `######` | Heading | One line |
| List items starting with `-`, `*` or `+` | Bullet | One line |
| Numbered items such as `1.` or `1)` | Numbered | One line |
| Any other line of prose | Text | One line |
| Code blocks enclosed in fences (`` ``` ``, `~~~`) | Code | The whole block is one |
| Runs of lines starting with `>` (callouts included) | Quote | The whole run is one |
| Tables separated with `|` | Table | The whole table is one |

An item where `[ ]`, `[x]` or `[X]` follows right after the marker, such as `- [ ]`, `- [x]` or `1. [ ]`, is read as a bullet or numbered item with a checkbox. Lines starting with `# ` or `- ` inside a code block do not become headings or bullets. A line with no space right after `#`, such as `#tag`, does not become a heading.

#### Scenario: A note mixing headings and lists
- **WHEN** a note with `# Purpose`, then `- Cut costs` and `- Improve quality` below it, and then `## Background` is opened
- **THEN** the three nodes "Cut costs", "Improve quality" and "Background" are lined up in this order as children of "Purpose", with the kinds bullet, bullet and heading

#### Scenario: Ordinary prose
- **WHEN** there are three lines of prose separated by line breaks under a heading
- **THEN** each of the three lines is a text node, lined up as children of that heading

#### Scenario: Markers inside a code block
- **WHEN** a code block contains the lines `# comment` and `- item`
- **THEN** the whole code block is one code node, and the lines inside do not become separate nodes

#### Scenario: Table
- **WHEN** there is a table of 3 rows and 3 columns under a heading
- **THEN** the whole table is one table node

### Requirement: How parent and child are decided
Parent and child among headings MUST be decided by the heading level. When heading levels skip (such as `###` directly under `#`), they MUST be parent and child as skipped, and the number of `#` MUST NOT change unless that node is moved. Non-heading nodes under a heading are children of that heading and come before the child headings. Parent and child in lists are decided by indentation, and lines indented deeper than an item (items, text, code, quotes, tables) are children of that item. There is no limit on depth.

#### Scenario: An indented list
- **WHEN** under `- Parent` there is an indented `- Child` and a further indented `- Grandchild`
- **THEN** they become nodes of three levels: parent, child and grandchild

#### Scenario: Deeper than six levels
- **WHEN** there is a list indented three levels under a `######` heading
- **THEN** nodes down to the ninth level counted from the root are shown and can be edited

#### Scenario: Indented text following an item
- **WHEN** the line after `- Item` is an indented line of prose
- **THEN** that line is a text node that is a child of "Item"

#### Scenario: A heading with a skipped level
- **WHEN** a note with `### Note` directly under `# Purpose` is opened, and the text of "Note" is edited and committed
- **THEN** "Note" stays a child of "Purpose" and that line of the file is written still with `###`

### Requirement: Untouched places are not rewritten
Mind Sweeper MUST NOT change a single character of the file when a note is only opened as a map and closed. When the note is edited in the map, only the lines of the changed nodes (and the lines whose indentation, number or separating blank line changes because of that change) MUST be rewritten, and the other lines MUST stay as they were, including the kind of marker, the width of indentation, blank lines, trailing whitespace and line endings.

#### Scenario: Open and close
- **WHEN** a note mixing lists, prose, code, tables, quotes and headings with skipped levels is opened as a map and closed without editing
- **THEN** the content of the file is exactly the same as before opening

#### Scenario: Fix just one
- **WHEN** in a note of 100 lines, the text of one bullet is edited and committed
- **THEN** the diff of the file is only the one line of that bullet

#### Scenario: Keep the kind of marker
- **WHEN** in a list that uses `*` as the marker and tabs for indentation, the text of one item is edited
- **THEN** the edited item is written still with the marker `*` and tab indentation

### Requirement: The kind of a new node follows its neighbor
The kind of a newly added node MUST be decided as follows. A node added as a sibling has the same kind as the original node. A node added as a child has the same kind as the last child of the parent. When there is nothing to follow (the parent has no children, or the one to follow is code, a quote or a table), it MUST be text if the parent is the root or a heading, and a bullet if the parent is an item (a bullet or numbered item; this includes text that becomes a bullet when a child is added). When the one to follow has a checkbox, the new node has an unchecked checkbox. Headings that would be at the seventh level or deeper are not created.

#### Scenario: Add a sibling among headings
- **WHEN** `## Background` is selected, a sibling is added, and "Issues" is typed and committed
- **THEN** `## Issues` is written after the branch of "Background"

#### Scenario: Add a sibling among text
- **WHEN** a text node is selected, a sibling is added, and text is typed and committed
- **THEN** the new node is written as text just below the original line

#### Scenario: Add a child to a heading without children
- **WHEN** `## Background`, which has no children, is selected, a child is added, and "Reason" is typed and committed
- **THEN** `Reason` is written under `## Background` as text without a marker

#### Scenario: Add the first node to an empty note
- **WHEN** in an empty note a child is added to the root, and "Introduction" is typed and committed
- **THEN** `Introduction` is written to the file as text

#### Scenario: Add a child to a bullet without children
- **WHEN** `- Background`, which has no children, is selected, a child is added, and "Reason" is typed and committed
- **THEN** an indented `- Reason` is written under `- Background`

#### Scenario: Add a sibling among numbered items
- **WHEN** the second of `1.`, `2.`, `3.` is selected, a sibling is added and committed
- **THEN** the new node becomes `3.` and the former third is renumbered to `4.`

#### Scenario: Add a sibling to a checked item
- **WHEN** `- [x] Read the materials` is selected, a sibling is added, and "Reply" is typed and committed
- **THEN** `- [ ] Reply` is written just below

### Requirement: A kind that does not fit its place is converted automatically
When a node is moved or pasted, its kind MUST be kept as long as it can be written as Markdown without changing the place (it does not follow the kind of the neighboring siblings at the destination). The place MUST take priority over keeping the kind. Only when the result of a move, an addition or a rewritten marker cannot be written as Markdown, Mind Sweeper MUST convert the kind automatically instead of refusing. The conversion MUST be revertible with "Undo".

- Bullets and numbered items keep their kind wherever they are moved. Only when placed after a heading among the children of a heading do they become headings
- Text stays text when moved under the root or a heading. When moved to be a child of an item (a bullet or numbered item) or of text, it becomes an item (if it stayed text, Markdown would read it as a continuation of the parent's text). It takes the kind of an adjacent sibling item if there is one, and otherwise becomes a bullet. When the adjacent sibling is text, it stays text. Text under an item that was in the file from the start is not changed
- When a node is added as a child of another node (dropped on the right half, or pasted), it is always placed at the end of the children. A bullet, numbered item or text added to a heading that has child headings comes after the child headings, so it becomes a heading
- A heading that went under a non-heading parent becomes a bullet, together with its descendant headings
- Bullets, numbered items and text placed after a heading among the children of a heading become headings. A heading placed before a non-heading node takes the kind of the adjacent sibling. A heading whose place fits (such as a heading moved among headings) stays a heading
- A heading that would be at the seventh level or deeper becomes a bullet, together with its descendant headings
- When a text node gets a child, that text becomes a bullet
- When a bullet or numbered item changes to a heading or text, its checkbox is removed
- Code, quotes and tables do not change kind. They cannot have children, so adding a child to them and pasting onto them do nothing (no notice either). They cannot be placed after a heading either, so operations that would do so are not carried out. For a drop by drag and for a paste there is no notice (a move with keys does give a notice)

#### Scenario: A heading under a list
- **WHEN** `## Background`, which has two child headings, is moved to be a child of the bullet "Reason"
- **THEN** "Background" and its two children become bullets and are written indented under "Reason"

#### Scenario: A bullet among headings
- **WHEN** the bullet "Issues", which has child bullets, is moved between `## Background` and `## Measures`
- **THEN** "Issues" becomes `## Issues` and its children stay bullets

#### Scenario: Text among bullets
- **WHEN** text and bullets are lined up under a heading, and the text is moved between two bullets
- **THEN** the moved node stays text and is written with blank lines between it and the bullets before and after

#### Scenario: A bullet among text
- **WHEN** text and bullets are lined up under a heading, and a bullet is moved between two text nodes
- **THEN** the moved node is written still as a bullet

#### Scenario: A numbered item as a child of a bullet
- **WHEN** a numbered item is moved to be a child of a bullet
- **THEN** the moved node stays numbered and is written indented under the bullet

#### Scenario: Text as a child of an item
- **WHEN** a text node is moved to be a child of the bullet "a", which has no children
- **THEN** the moved node becomes a bullet and is written indented under "a"

#### Scenario: Drop a bullet on a heading with child headings
- **WHEN** the bullet "x" is dropped on the right half of `## Background`, which has text and the child heading `### Child`
- **THEN** "x" becomes `### x` and goes after `### Child` (the bottom of the children)

#### Scenario: Add a child to text
- **WHEN** a text node is selected, a child is added, and text is typed and committed
- **THEN** the original text becomes a bullet and the new node is written as an indented bullet under it

#### Scenario: Undo a conversion
- **WHEN** "Undo" is done right after a heading was moved under a list and changed to a bullet
- **THEN** the node returns to its place as a heading and the file is exactly as before the move

#### Scenario: Trying to add a child to a table
- **WHEN** a table node is selected and the operation to add a child is done
- **THEN** nothing is added and no notice appears

### Requirement: Renumbering
When numbered nodes are added, deleted, reordered, or moved in or out, Mind Sweeper MUST renumber that run consecutively from its first number. The numbers of other lists that were not touched MUST NOT change.

#### Scenario: Reorder
- **WHEN** C of `1. A`, `2. B`, `3. C` is moved to the top
- **THEN** `1. C`, `2. A`, `3. B` is written

#### Scenario: Other lists do not change
- **WHEN** the note has a list written with the same number, `1.`, `1.`, `1.`, and a list under another heading is reordered
- **THEN** the `1.`, `1.`, `1.` list stays as it was

### Requirement: Kind conversion and moves do not break the note
When the Markdown that Mind Sweeper wrote is read again, it MUST become the same tree that was shown in the map (parent-child relations, order, kinds, checkbox states and text).

#### Scenario: The same tree after rereading
- **WHEN** on a randomly generated note, additions, deletions, moves, marker rewrites and checkbox toggles are repeated at random, and the written Markdown is read again
- **THEN** the reread tree matches the tree before writing in parent-child relations, order, kinds, checkbox states and text

#### Scenario: Text after a list
- **WHEN** a text node of the same depth is added right after a run of bullets
- **THEN** the text is written separated by a blank line, and when reread it is not a continuation of the preceding bullet but a text node of the same depth

### Requirement: Items with a checkbox
An item with a checkbox MUST be treated as a bullet or numbered node that carries a checkbox state (unchecked or checked). The text of the node does not include `[ ]` or `[x]`. When only the checkbox state is changed, the diff of the file MUST be only the one character inside `[ ]` on that line. Anything other than `[ ]`, `[x]` and `[X]` (such as `[/]`) stays as text.

#### Scenario: Read items with a checkbox
- **WHEN** a note with `- [ ] Read the materials` and `- [x] Reply` is opened
- **THEN** they become two bullet nodes with the text "Read the materials" and "Reply"; the first is unchecked and the second is checked

#### Scenario: Check
- **WHEN** the checkbox of `* [ ] Read the materials` is checked
- **THEN** that line becomes `* [x] Read the materials` and no other line changes

#### Scenario: A numbered checkbox
- **WHEN** a note with `1. [ ] Draft` is opened
- **THEN** it becomes a numbered node with an unchecked checkbox

### Requirement: Rewriting the marker changes the kind and the place
When the leading marker is rewritten while editing and committed, Mind Sweeper MUST read that one line by the same rules as when reading a file and change the kind of the node. Only that node and its descendants MUST move, and the parents of other nodes MUST NOT change. The kinds of the descendants are adjusted by the automatic conversion rules.

- Rewriting among bullet, numbered and text, and adding or removing a checkbox, change only the kind in place
- Adding one `#` to a heading moves it to the end of the children of the sibling heading just above (the same result as chunk down). If there is no sibling heading just above, only the level becomes deeper in place
- Removing one `#` from a heading makes it the sibling just below its parent (the same result as chunk up)
- Turning a non-heading into a heading makes it a child of the nearest ancestor heading shallower than the typed level (the root if there is none), placed after the non-heading nodes
- Turning a heading into a non-heading moves it to the end of the branch of the sibling just above if that is a heading, and otherwise changes only the kind in place
- Rewriting only the number of an item that stays numbered does not change the numbers, which follow the order of the run

#### Scenario: A bullet to a numbered item
- **WHEN** while editing `- Steps`, `-` is retyped as `1.` and committed
- **THEN** that line becomes `1. Steps` and its children stay attached

#### Scenario: Make a heading one level deeper
- **WHEN** while editing `## Issues`, the sibling just below `## Background`, `##` is retyped as `###` and committed
- **THEN** "Issues" becomes the last child of "Background" and is written as `### Issues`

#### Scenario: Make a heading one level shallower
- **WHEN** while editing `### Issues`, a child of `## Background`, `###` is retyped as `##` and committed
- **THEN** "Issues" becomes the sibling just below "Background"

#### Scenario: Turn a bullet into a heading
- **WHEN** `- a`, `- b`, `- c` are under `# Purpose`, and while editing `- b`, `-` is retyped as `##` and committed
- **THEN** "b" becomes `## b` and moves after "c", and "a" and "c" stay children of "Purpose"

#### Scenario: Turn a heading into a bullet
- **WHEN** `## Issues`, which has child headings, is just below `## Background`, and while editing, `##` is retyped as `-` and committed
- **THEN** "Issues" becomes a bullet at the end of the branch of "Background", and its child headings become bullets too

#### Scenario: Rewrite a number
- **WHEN** while editing the second of `1.`, `2.`, `3.`, `2.` is retyped as `7.` and committed
- **THEN** the run stays `1.`, `2.`, `3.`

### Requirement: Form of copied text
The text put on the clipboard by copy and cut MUST be the Markdown of only the target nodes and their descendants. Headings MUST keep their original number of `#`. For lists, numbered items, text, code, quotes and tables, the indentation of the first node MUST be removed and the descendants MUST be indented relative to it. Markers (`*`, `+`, numbers and their delimiters, checkboxes) and the content of blocks MUST be output as they are. When several nodes are targets, nodes that are descendants of other targets MUST be left out and the rest written in document order. No extra blank lines are added before or after.

#### Scenario: Copy a heading
- **WHEN** `## Background` and `- Reason` under it are copied
- **THEN** the text on the clipboard is the line `## Background` and the line `- Reason`

#### Scenario: Copy an indented item
- **WHEN** `* Plan A`, which is under an indentation of 4 columns, and its child `* Details` are copied
- **THEN** the text on the clipboard is `* Plan A` without indentation and `* Details` one level below it

#### Scenario: Copy with both a parent and its child selected
- **WHEN** both "A" and its child "B" are selected and copied
- **THEN** the text on the clipboard contains "B" only once, as a child of "A"

### Requirement: How pasted text is read and where it goes
Pasted text MUST be read as Markdown by the same rules as when reading a file, and its top-level nodes MUST be added, in the order of the text, at the end of the children of the selected node. The kinds of the added nodes MUST be kept as long as they can be written while staying at the end of the children, by the same rules as when dropped by drag on the right half of the target (`A kind that does not fit its place is converted automatically`). Text of two or more lines that has no marker at all (heading, item, quote, code fence, table) and contains indented lines MUST be read with each line as a bullet, nested by the depth of indentation. When nodes copied in this map are pasted, they MUST be added in the parent-child form they had when copied. When even one node cannot be placed (code, a quote or a table that would come after a heading), the whole paste MUST NOT happen (no notice either). When code, a quote or a table is selected, nothing MUST be pasted and no notice shown. A paste MUST be revertible with one "Undo".

#### Scenario: Paste a heading under a heading
- **WHEN** `## Plan` is copied, and `### Review` is selected and pasted on
- **THEN** `#### Plan` goes to the end of the children of "Review"

#### Scenario: Paste a heading under a bullet
- **WHEN** `## Plan` and `- Details` under it are copied, and the bullet "Memo" is selected and pasted on
- **THEN** the bullet "Plan" goes to the end of the children of "Memo", with the bullet "Details" as its child

#### Scenario: Paste Markdown from another app
- **WHEN** the clipboard has `- A` and an indented `- B` below it, and a heading is selected and pasted on
- **THEN** the bullet "A" goes under the heading, with the bullet "B" as its child

#### Scenario: Paste text that has only indentation
- **WHEN** the clipboard has the three lines `Project`, an indented `Background` and a further indented `Reason`, and a node is selected and pasted on
- **THEN** the bullet "Project" becomes a child of the selected node, with "Background" as its child and "Reason" as the child of that

#### Scenario: Paste several lines without indentation
- **WHEN** the clipboard has two lines with neither markers nor indentation, and a heading without children is selected and pasted on
- **THEN** two text nodes go under the heading

#### Scenario: Paste a bullet among text
- **WHEN** a bullet is copied, and a heading that has only text nodes as children is selected and pasted on
- **THEN** it goes to the end of the children of the heading, still as a bullet

#### Scenario: Paste code on a heading with child headings
- **WHEN** the clipboard has a code block, and a heading that has child headings is selected and pasted on
- **THEN** nothing is pasted and no notice appears

#### Scenario: Paste a bullet on a heading with child headings
- **WHEN** the clipboard has `- A`, and `# Project`, which has the child heading `## Plan`, is selected and pasted on
- **THEN** `## A` goes to the bottom of the children of "Project"

#### Scenario: Paste on a table
- **WHEN** a table node is selected and pasted on
- **THEN** nothing is pasted and no notice appears

### Requirement: Empty nodes with only a marker
A line with only a marker and no text (`-`, `*`, `1.`, `#`, `##`, `- [ ]`, `- [x]`) MUST be read as a node with empty text and written back as it is. On the map, the text of heading, bullet, numbered and checkbox nodes MUST be allowed to be emptied. An emptied node is written as a line with only the marker (without the space after `- `). A text node cannot remain as a line without text (it has no marker, and a whitespace-only line is not read as a node), so when text is committed empty it MUST become text with the placeholder `...`. `...` is an ordinary text node with no special treatment. A whitespace-only line (including a line with only indentation) MUST be read the same as a blank line and MUST NOT become a node. Writing only `-` in the input of a text node and committing makes it an empty bullet. Children can be added to an empty node too.

#### Scenario: Read empty nodes
- **WHEN** a note with a line of only `-` and a line of only `##` is opened
- **THEN** they become a bullet without text and a heading without text, and if nothing is changed the file stays exactly the same

#### Scenario: Empty a bullet
- **WHEN** the text of `- Background` is deleted and committed
- **THEN** that line of the file becomes `-`

#### Scenario: Add a child to an empty node
- **WHEN** a child is added to a bullet without text, and "Reason" is typed and committed
- **THEN** an indented `- Reason` is written under the `-` line

#### Scenario: Write only a marker in text
- **WHEN** the content of a text node is rewritten to only `-` and committed
- **THEN** that node becomes a bullet without text

#### Scenario: Commit text while empty
- **WHEN** a text node is selected, a sibling is added and `Enter` is pressed without typing anything
- **THEN** a text node `...` is created just below and a line `...` is added to the file

#### Scenario: Open a note with a whitespace-only line
- **WHEN** a note with a line of only indentation in the middle of a list is opened
- **THEN** that line does not become a node, and if nothing is changed the file stays exactly the same

### Requirement: Whole-text formatting
There MUST be operations that wrap and unwrap the whole text of a node in bold (`**text**`), italic (`*text*`) and highlight (`==text==`). If the whole text is wrapped in that format it is unwrapped, and otherwise the whole is wrapped. The three can be combined, and unwrapping MUST remove only that format. When wrapping the whole, markers of the same format inside MUST be removed (doubling them would break the text). When wrapping in italic, `_` is used if there is a `*` inside. A format on only part of the text does not count as the format of the whole. A node without text is not changed. The leading marker (`- `, `## `, `- [ ] `) is not changed. When there is a leading icon (`Leading icon`), the icon and the space after it MUST be skipped and the rest of the text treated as the whole (the format markers go after the icon). A node with only an icon and no text is not changed.

#### Scenario: Make bold
- **WHEN** the whole text of the node `- Background` is made bold
- **THEN** that line of the file becomes `- **Background**`

#### Scenario: Combine, and remove just one
- **WHEN** bold is removed from the node `==***Background***==`
- **THEN** the text becomes `==*Background*==`

#### Scenario: Make text that is partly bold wholly bold
- **WHEN** the whole text of the node `**a** and **b**` is made bold
- **THEN** the text becomes `**a and b**`

#### Scenario: Make a node with an icon bold
- **WHEN** the whole text of the node `- 💡 Idea` is made bold
- **THEN** that line of the file becomes `- 💡 **Idea**`. Making it bold again returns it to `- 💡 Idea`

### Requirement: Leading icon
When the text of a heading, bullet, numbered or text node starts with one of the fixed 21 emoji (💡 ⭐ ❤️ ❓ ❗ ⚠️ ✔️ ❌ ✏️ 🚩 📌 🔍 👍 🙏 🔥 🙂 😃 😐 😞 🤖 👤) and whitespace or the end of the line follows right after, that emoji MUST be read as the leading icon. The presence or absence of the variation selector (U+FE0F) MUST NOT matter. The icon MUST stay in the Markdown as the emoji character, and no other marker or attribute MUST be added. When an icon is set, the emoji and one space MUST be inserted at the start of the text (after the leading marker `- `, `## `, `- [ ] `). If there is already a leading icon, it MUST be replaced (one leading icon per node). When the same icon is set again, the emoji and the space after it MUST be removed. It MUST NOT be set on the root (the file name) or on code, quotes and tables. Setting or removing an icon MUST NOT change other lines.

#### Scenario: Set
- **WHEN** 💡 is set on the node `## Policy`
- **THEN** that line of the file becomes `## 💡 Policy` and no other line changes

#### Scenario: An item with a checkbox
- **WHEN** ⭐ is set on the node `- [ ] Read the materials`
- **THEN** that line of the file becomes `- [ ] ⭐ Read the materials`

#### Scenario: Replace
- **WHEN** ⭐ is set on the node `- 💡 Idea`
- **THEN** the text becomes `⭐ Idea`

#### Scenario: Remove
- **WHEN** 💡 is set again on the node `- 💡 Idea`
- **THEN** the text becomes `Idea`

#### Scenario: An emoji in the middle
- **WHEN** 💡 is set on the node `- Idea 💡 part 2`
- **THEN** the text becomes `💡 Idea 💡 part 2` (the emoji in the middle is not a leading icon)

#### Scenario: The form without the selector
- **WHEN** ⚠️ is set again on the node `- ⚠ Caution` (the form without U+FE0F)
- **THEN** the text becomes `Caution` (it is read as the same icon and removed)

#### Scenario: An empty node
- **WHEN** 💡 is set on the empty bullet `-`, which has only the marker
- **THEN** that line of the file becomes `- 💡`

#### Scenario: An icon added later
- **WHEN** a note has the line `- 👤 Ask the librarian`, written before 👤 became one of the fixed emoji
- **THEN** 👤 is read as the leading icon of that node, and the file is not changed

#### Scenario: An emoji outside the list
- **WHEN** 💡 is set on the node `- 🚀 Launch`
- **THEN** the text becomes `💡 🚀 Launch` (🚀 is not one of the fixed emoji and stays as text)

### Requirement: Range formatting
There MUST be operations that wrap and unwrap the range selected in the input while editing with the markers of bold (`**`), italic (`*`), highlight (`==`) and inline code (`` ` ``). Whitespace at both ends of the range MUST be left outside the markers (`** text**` does not become bold). When the range is already wrapped in that marker (the markers are just outside the range, or at both ends inside the range), the markers MUST be removed. For italic, a `*` that is part of `**` MUST NOT be seen as an italic marker. After the operation, the same text without the markers MUST stay selected. A whitespace-only range, and no selection, MUST do nothing. In the one-line input of headings, bullets and numbered items, format markers MUST NOT be inserted before the leading marker (`- `, `## `, `3. `, `- [ ] `); even if the range covers the leading marker, wrapping starts after it. It MUST be revertible with the undo of the input (`Ctrl+Z`).

#### Scenario: Wrap
- **WHEN** "purpose" in `Background and purpose` is selected and made bold
- **THEN** the text becomes `Background and **purpose**` and "purpose" stays selected

#### Scenario: Unwrap (markers outside)
- **WHEN** "purpose" in `Background and **purpose**` is selected and made bold
- **THEN** the text becomes `Background and purpose`

#### Scenario: Unwrap (markers selected too)
- **WHEN** "**purpose**" in `Background and **purpose**` is selected and made bold
- **THEN** the text becomes `Background and purpose`

#### Scenario: Whitespace at the ends
- **WHEN** " b " (including the spaces before and after) in `a b c` is selected and made bold
- **THEN** the text becomes `a **b** c`

#### Scenario: Italic inside bold
- **WHEN** "purpose" in `**purpose**` is selected and made italic
- **THEN** the text becomes `***purpose***`

#### Scenario: Inline code
- **WHEN** "npm run build" in `Run npm run build` is selected and made inline code
- **THEN** the text becomes `` Run `npm run build` ``

#### Scenario: Selected together with the leading marker
- **WHEN** in the input of `- Background`, everything including the leading `- ` is selected and made bold
- **THEN** the text becomes `- **Background**` (no marker goes before `- `)

### Requirement: Forms that are not read as headings
Setext headings (the form with `===` or `---` on the line after the text) MUST NOT become headings, and both lines MUST be read as text. Lines inside HTML comments (between `<!--` and `-->`) and `%%` comments MUST NOT be treated specially and MUST be read by the same rules as other lines (a line starting with `# ` inside a comment becomes a heading). In both cases, if nothing is changed, the file MUST stay as it was.

#### Scenario: A setext heading
- **WHEN** a note with `===` on the line after `Title` is opened
- **THEN** they become the two text nodes "Title" and "===", and if nothing is changed the file stays exactly the same

#### Scenario: A heading inside a comment
- **WHEN** a note with a line `<!--`, a line `# Draft` and a line `-->` is opened
- **THEN** "Draft" becomes a heading node

### Requirement: Indentation of newly written lines
When a new nested line is written under an item (adding the first child to an item without children, moving a node under an item without children, and so on), the indentation of the child line MUST be the indentation of the parent line plus one indentation unit of that note (a tab, 4 spaces or 2 spaces, as in `How the indentation of a note is detected`).

Even with a unit of 2 spaces, the child line MUST NOT be written to the left of the column where the content of the parent item starts (under the numbered `1. Item` it is 3 columns). A line added where siblings already exist MUST match the indentation of the siblings (the unit is not used). The indentation of existing lines MUST NOT change, as in `Untouched places are not rewritten`.

#### Scenario: A note with 4 spaces
- **WHEN** in a note where `- Child` is indented with 4 spaces under `- Parent`, the child "New" is added to `- Other`, which has no children
- **THEN** `- New`, indented with 4 spaces, is written under `- Other`

#### Scenario: A note with tabs
- **WHEN** in a note with a list indented with tabs, a child is added to an item without children
- **THEN** the new line is written indented with one tab

#### Scenario: 2 spaces under a numbered item
- **WHEN** in a note whose indentation unit is 2 spaces, a child is added to `1. Item`, which has no children
- **THEN** the new line is written indented with 3 spaces

#### Scenario: Add at a deep place
- **WHEN** in a note with 4 spaces, a child is added to an item without children that is indented with 4 spaces
- **THEN** the new line is written indented with 8 spaces

#### Scenario: Where siblings exist
- **WHEN** in a note whose indentation unit is the tab, another child is added to an item that has a child indented with 2 spaces
- **THEN** the new line is written indented with 2 spaces, the same as its sibling

### Requirement: How the indentation of a note is detected
The indentation unit of a note MUST be decided by counting the lines nested under items. A line that uses a tab for indentation counts as tab; a line with only spaces counts as 4 spaces if the difference from its parent line is 4 columns or more, and as 2 spaces if it is 3 columns or less; the most frequent unit wins. On a tie, the one that appears first in the note wins. A line whose parent is numbered and whose difference is 4 columns or more and exactly equals "the width of the number and the space" (such as 4 columns under `10. Item`) is not counted.

In a note with no nested lines at all, the unit of the setting "Default indentation" MUST be used. In a note with nested lines, the counted unit MUST be used regardless of the setting.

#### Scenario: A note with 2 spaces, and the setting
- **WHEN** in a note with a list indented with 2 spaces, while the setting "Default indentation" is Tab, a child is added to an item without children
- **THEN** the new line is written indented with 2 spaces

#### Scenario: A note without indentation
- **WHEN** in a note with no nested lines at all, while the setting "Default indentation" is 4 spaces, the child "New" is added to `- Item`
- **THEN** `- New`, indented with 4 spaces, is written under `- Item`

#### Scenario: A mixed note
- **WHEN** in a note with three lines nested with 4 spaces and one line nested with a tab, a child is added to an item without children
- **THEN** the new line is written indented with 4 spaces

#### Scenario: Indentation equal to the width of the number
- **WHEN** in a note whose only nested line is one line at 4 columns under `10. Item`, while the setting "Default indentation" is Tab, a child is added to a bullet without children
- **THEN** the new line is written indented with a tab

### Requirement: Bullet markers and number delimiters
Items starting with `-`, `*` or `+` MUST all be read as the same bullet. Both `.` and `)` after a number MUST be read as numbered. An item that was not changed MUST be written back with its original marker and delimiter.

The marker of a newly added bullet (and of a node that changed to a bullet from another kind) MUST be the same as the marker of the first bullet found by looking at the sibling just above, the sibling just below and the parent, in that order. If none is a bullet it MUST be `-`. The delimiter of a numbered item MUST also follow the numbered item found in the same order, and MUST be `.` if there is none.

#### Scenario: Add among `*`
- **WHEN** where `* A` and `* B` are lined up, "A" is selected and a sibling is added with `Enter`
- **THEN** the new line starts with `*`

#### Scenario: Borrow the marker of the parent
- **WHEN** a child is added to `* Parent`, which has no children
- **THEN** the new line starts with `*`

#### Scenario: Nothing to follow
- **WHEN** in a note with only text under a heading, a child is added to that text
- **THEN** the line that was text and the new line both start with `-`

#### Scenario: Add to numbers with `)`
- **WHEN** where `1) One` and `2) Two` are lined up, a sibling is added after "One"
- **THEN** the new line starts with `2)` and the one after it becomes `3)`

### Requirement: A comment is read as one node
An HTML comment (from `<!--` to `-->`) that starts at the head of a line (after the indentation) MUST be read as one node of the kind comment. A comment that spans several lines MUST also be one node as a whole. Lines starting with `# ` or `- `, code fences and `>` inside a comment MUST NOT become headings, items, code or quotes. Obsidian comments (from `%%` to `%%`) MUST be read the same way.

A comment MUST continue to the line that has the closing marker, regardless of indentation. Comments written one after another (`<!-- a --> <!-- b -->`) MUST be read together as one comment.

#### Scenario: A one-line comment
- **WHEN** a note with the line `<!-- fix later -->` under a heading is opened
- **THEN** that line becomes one comment node, a child of the heading

#### Scenario: A multi-line comment
- **WHEN** a note where a line `<!--`, a line `# Draft`, a line `- Idea` and a line `-->` follow each other is opened
- **THEN** the four lines become one comment node, and neither a heading "Draft" nor a bullet "Idea" is created

#### Scenario: An Obsidian comment
- **WHEN** a note with the line `%% private memo %%` is opened
- **THEN** that line becomes a comment node

#### Scenario: A comment under an item
- **WHEN** a note with an indented line `<!-- memo -->` under the line `- Idea` is opened
- **THEN** the comment node is a child of "Idea"

### Requirement: What is not read as a comment
A comment that is not closed, one followed by text on the same line after closing (`<!-- memo --> text`), and a comment that starts in the middle of a sentence MUST NOT become comment nodes and MUST be read as nodes of the ordinary kinds (text, item, heading); the rest of the note is not swallowed into a comment, and it is not split from the sentence into a separate node. How a closed comment inside such a node looks is as in `Look of comments in the middle of a sentence`.

#### Scenario: A comment that is not closed
- **WHEN** there is a line `<!-- unfinished` and no `-->` anywhere in the note
- **THEN** that line becomes a text node, and the lines after it are read normally as headings and items

#### Scenario: Text follows
- **WHEN** a note with the line `<!-- memo --> the rest of the sentence` is opened
- **THEN** that line becomes a text node

#### Scenario: Delete the closing marker
- **WHEN** a multi-line comment node is edited, the final `-->` is deleted and it is committed (there is no other `-->` after it)
- **THEN** the lines that were the comment become nodes read in the ordinary way (text, headings, items)

### Requirement: Handling of comment nodes
A comment node MUST be handled the same as code, quotes and tables: it is moved, deleted and copied as one node; it cannot have children; its input is multi-line and offers no range formatting. A comment that was not changed MUST be written back with its original lines, as in `Untouched places are not rewritten`.

#### Scenario: A comment cannot have children
- **WHEN** a comment node is selected and `Tab` is pressed, or another node is dropped on the right half of a comment node
- **THEN** nothing happens and the file does not change

#### Scenario: Move under an item
- **WHEN** a multi-line comment node under a heading is placed as a child of a bullet
- **THEN** all the lines of the comment are written with the indentation of a child of that bullet, and when reread it is still one comment node

#### Scenario: Open and close
- **WHEN** a note with an indented multi-line comment and blank lines before and after it is opened as a map, and one other node is edited and committed
- **THEN** the lines of the comment and the blank lines around it do not change by a single character

### Requirement: Items and headings whose text is only a comment
When the text of a bullet, numbered item or heading consists only of a comment (`- <!-- memo -->`), the kind MUST NOT change (it can have children). Bold, italic, highlight and inline code formatting, and a leading icon, MUST NOT be set on such a node (neither by keys and the panel while it is selected, nor on a range while editing), because the text would then no longer be only a comment and would disappear from the map. They MUST NOT be set on comment nodes either.

#### Scenario: Bold key
- **WHEN** the bullet `- <!-- memo for the item -->` is selected and `Ctrl+B` is pressed, or an icon button of the panel is pressed
- **THEN** nothing happens and the file does not change

#### Scenario: Selected together
- **WHEN** `- <!-- memo for the item -->` and `- Item` are selected together and `Ctrl+B` is pressed
- **THEN** only `- **Item**` becomes bold

#### Scenario: Right-click while editing
- **WHEN** the bullet `- <!-- memo for the item -->` is put into editing, and text is selected and right-clicked
- **THEN** the menu shows no format items

### Requirement: A rule is read as one node
A rule line (`---`, `***`, `___`; three or more characters, spaces between them allowed) MUST be read as a node of the kind "rule". The node MUST hold the markers as written as its text. A rule node MUST NOT have children. Formatting and icons MUST NOT be set on it. A line of only `-` right below text (with no blank line between) MUST NOT become a rule and MUST be read as text as before (`Forms that are not read as headings`). The same holds for a line of only `-` written indented right below the content of an item. A pair of `---` at the head of the note MUST be read as front matter as before.

#### Scenario: A rule line
- **WHEN** a note with a `---` line between blank lines is opened
- **THEN** that line becomes a rule node (not a text node "---")

#### Scenario: Children cannot be added
- **WHEN** a rule node is selected and `Tab` is pressed
- **THEN** nothing is added. The file does not change

#### Scenario: --- right below text
- **WHEN** a note with `---` on the line after `Title` is opened
- **THEN** they become the two text nodes "Title" and "---"

### Requirement: Where a rule is placed
A rule MUST be placed where it is written, by the same rules as ordinary text and blocks. A rule written right below a heading or the root MUST be a child of the nearest heading that is open before that line (the root if there is none). A rule inside an item (an indented line) MUST be a child of that item. A rule MUST NOT be moved to another run because of what follows it, where in the note it is, or whether there are other rules or headings.

#### Scenario: Between headings
- **WHEN** a note written in the order `### A`, text, `---`, `### B` is opened
- **THEN** the rule appears as a child of A, below the text

#### Scenario: Under a deep heading
- **WHEN** a note written in the order `## A`, `### A1`, text, `---`, `## B` is opened
- **THEN** the rule appears as a child of A1, below the text

#### Scenario: The very last line
- **WHEN** a note written in the order `# Title`, `## A`, text, `---` is opened
- **THEN** the rule appears as a child of A, below the text

#### Scenario: Between text
- **WHEN** a note written in the order `# Title`, text, `---`, text is opened
- **THEN** the rule and the text after it appear in the same run as the text before (children of "Title")

#### Scenario: Before the first heading
- **WHEN** a note written in the order text, `---`, `# Title` is opened
- **THEN** the rule appears in the same run as the text (right under the root)

#### Scenario: A rule inside an item
- **WHEN** a note with an indented `---` under `- Item`, after a blank line, is opened
- **THEN** the rule appears as a child of that item

#### Scenario: The same after opening and closing
- **WHEN** a note with rules is opened as a map and closed without changing anything
- **THEN** the file is exactly the same as before

### Requirement: Writing, moving and deleting rules
When one line in the form of a rule (`---` and the like) is written in the input and committed, that node MUST become a rule. A rule MUST be edited in a one-line input that shows the markers as written. When only the markers are changed it MUST stay a rule, and when it is rewritten to text that is not a rule it MUST become a node of the kind of that text. When written back, a rule MUST be separated by blank lines before and after (so that it is not read as the underline of the text just above).

A rule MUST be placeable in a non-heading run (before the headings) and as a child of an item. A rule placed as a child of an item MUST be written indented to the column of the item's content (not as the text "- ---"). A sibling added after a rule MUST be of the default kind of that run, not a rule.

#### Scenario: Write a rule
- **WHEN** a sibling is added after a text node, `---` is written and `Enter` is pressed
- **THEN** it becomes a rule node at that place. The file gets a `---` line with blank lines before and after

#### Scenario: Drop on an item
- **WHEN** a rule is dropped on the right half of the bullet "Item"
- **THEN** the rule becomes a child of "Item", and the file gets a blank line and an indented `---` line (not "- ---")

#### Scenario: Add a sibling after a rule
- **WHEN** the rule at the bottom of the children of the heading "A" is selected, `Enter` is pressed and "New" is written
- **THEN** the text "New" goes after the rule, as a child of "A"

### Requirement: A rule placed after a heading goes inside the preceding heading
A rule placed after a heading in a run of headings (between headings, or at the bottom of the run) MUST go inside the heading just before it (the bottom of the children of the last heading in that heading's branch). In Markdown, a line at that place is read as content of the heading just before; a rule cannot become a heading, so its place changes rather than its kind. In that case the selection MUST stay on the rule, the destination MUST unfold if it is folded, and a notice MUST appear at the bottom right (`Notice of nodes that ended up somewhere other than where they were placed` in `messages`).

#### Scenario: Move between headings
- **WHEN** a rule is moved between the headings "A" and "B"
- **THEN** the rule appears at the bottom of the children of "A". The selection stays on the rule. "Placed the rule inside the heading before it." appears at the bottom right

#### Scenario: Move after a folded heading
- **WHEN** a rule is moved right after the folded heading "A"
- **THEN** "A" unfolds and the rule is visible at the bottom of the children of "A"

#### Scenario: The place where it was put
- **WHEN** a rule is moved right before the text that is a child of the heading "A"
- **THEN** the rule appears where it was placed. No notice appears

### Requirement: Operations on rules do not move other nodes
When a rule is added, moved, deleted or rewritten, the parents of other nodes (including other rules and the content after the rule) MUST NOT change (`Nodes that were not operated on do not move`). When a heading is moved before a rule, the kind of the moved heading MUST change to follow its neighbor, so that the rule after it does not go inside that heading (`A kind that does not fit its place is converted automatically`).

A text node whose text would be read as a rule if written as a bullet (`---` and the like) MUST become a rule, not a bullet, when moved into a run of items. Children MUST NOT be addable to such a node.

#### Scenario: Delete a rule
- **WHEN** in a note of `## A`, `---`, `## B`, text, `---` and the text "Closing", the last rule is deleted
- **THEN** "Closing" stays text and stays a child of B

#### Scenario: Moving a rule does not move others
- **WHEN** in a note where the heading "Drag" follows the heading "Things to arrange", and the children of "Drag" are a rule, an item, a rule and an item in that order, the first rule is moved right before "Drag"
- **THEN** only the moved rule appears at the bottom of the children of "Things to arrange". The second rule and the two items stay children of "Drag"

#### Scenario: Move a heading before a rule
- **WHEN** in a note where the children of the heading "Title" are text, a rule and the heading "A" in that order, "A" is moved between the text and the rule
- **THEN** "A" becomes text and the parent of the rule does not change. A notice that the kind changed appears at the bottom right

#### Scenario: Add a child to the text ---
- **WHEN** the node `---` written right below text (read as text) is selected and `Tab` is pressed
- **THEN** no child is added (because `- ---` would be read as a rule)

### Requirement: Nodes that were not operated on do not move
A command that changes the tree (add, delete, move, reorder, paste, commit an input) MUST NOT change the parent of any node other than the nodes the command operated on and their descendants. The same MUST hold for the shape read back as Markdown after the command.

The rules for reading Markdown MUST NOT be such that adding, moving or deleting one node changes the parent of another node (the place of a node is decided only by the headings before its line and by indentation, not by what follows or by the shape of distant places).

A node of a kind that cannot be written at the place where it was put MUST change kind without changing place (`A kind that does not fit its place is converted automatically`). When a node whose kind cannot change (a rule) is put at a place where it cannot be written, only that node, which the command operated on, MUST move to the place where Markdown reads it (`A rule placed after a heading goes inside the preceding heading`). When a node ends up under a parent other than where the command placed it, a notice MUST appear at the bottom right (`Notice of nodes that ended up somewhere other than where they were placed` in `messages`).

#### Scenario: Moving a rule does not move others
- **WHEN** in a note where the children of a heading are a rule, an item, a rule and an item in that order, the first rule is moved right before that heading
- **THEN** the parents of the second rule and the two items do not change

#### Scenario: Move an item
- **WHEN** an item is moved to be a child of another heading
- **THEN** no node other than the moved item and its children changes parent

#### Scenario: Changing what is around a rule does not move the rule
- **WHEN** the text at the bottom of the children of the heading "A" is deleted; there is a rule right before that text, and the heading "B" follows "A"
- **THEN** the rule stays a child of "A". No notice appears

### Requirement: Writing never creates or changes front matter
Writing the tree back to the file MUST NOT create front matter in a note that has none, and MUST NOT change the front matter of a note that has it. Reading back what was written MUST give the same front matter, and no node of the tree may be read as part of it. The rule that decides what is front matter MUST be the same one for reading and for writing.

#### Scenario: Undo gives the note back
- **WHEN** in a note without front matter that holds the text "a", a rule, the text "b" and a rule, "a" is deleted and then "Undo" is run
- **THEN** the file is exactly as before the deletion, starting with "a", with no line twice

#### Scenario: A note with front matter
- **WHEN** a note has front matter, and a rule is moved to be the first node
- **THEN** the front matter is unchanged, a blank line separates it from the rule as for any first node, and no further blank line is added

### Requirement: A blank line before a rule that would open front matter
When the note has no front matter and the written file would start with a `---` line that would be read as the start of front matter (another `---` line follows somewhere), one blank line MUST be written before it. The rule MUST keep its markers. Writing MUST NOT add a blank line for this in any other case. Once in the file it is an ordinary blank line before the first node: it is kept while that node stays first, and it MUST go away when the rule is no longer the first node.

#### Scenario: Delete the node before a rule at the top
- **WHEN** a note without front matter holds the text "a", a rule, the text "b" and a rule, in that order, and "a" is deleted
- **THEN** the file starts with a blank line and then `---`; the map shows the rule, "b" and the rule, and the note has no properties

#### Scenario: Move a rule to the top
- **WHEN** in a note whose headings "A" and "B" each end with a rule, the rule of "A" is dropped right before "A"
- **THEN** the rule is the first node of the map, the file starts with a blank line, and "A", "B" and their children are all still on the map

#### Scenario: The blank line goes away
- **WHEN** the rule at the top is then moved back below the first node
- **THEN** the file no longer starts with a blank line

#### Scenario: A single rule at the top
- **WHEN** a note is the two nodes `---` and the text "b" (no other `---` line), and "b" is edited
- **THEN** the file still starts with `---`, with no blank line before it

### Requirement: Pasted text is not read as front matter
Pasted text MUST be read without front matter: a `---` line at its start MUST be read as a rule, whatever follows.

#### Scenario: Paste text that starts and ends with a rule
- **WHEN** the clipboard has `---`, a blank line, `x`, a blank line and `---` from another app, and a bullet is selected and pasted on
- **THEN** a rule, "x" and a rule are added under the bullet

### Requirement: A block does not take in the nodes after it
When the note is written after a command, a code fence or a comment that is not closed inside its own node MUST NOT take in the lines of the nodes after it. Mind Sweeper MUST close it at the end of its own node, whatever the command was (committing an input, pasting, moving, adding a node after it).

- A code fence MUST be closed with the same characters on a line of its own. This MUST be done also when nothing follows, if the node was changed. Code that is not closed at the very end of the note MUST stay as it is while it is not changed and nothing is written after it
- A comment MUST be closed with its end mark (`-->` or `%%`) only when an end mark further down in the note would close it. Without one, it is not a comment (`What is not read as a comment`) and MUST stay as it is

Code, a quote, a table or a comment written into a node that had another kind MUST be separated from the text before and after it by blank lines, so that Markdown does not read the next line as its continuation. When code, a quote, a table or a comment is rewritten to one heading line, the nodes after it MUST keep their parent.

#### Scenario: Only a fence
- **WHEN** a text node in the middle of a note is rewritten to ` ``` ` and committed
- **THEN** the node becomes empty code, the file holds the opening and the closing fence, and all other nodes are as before

#### Scenario: The closing fence was deleted
- **WHEN** code in the middle of a note is edited, its closing fence is deleted and it is committed
- **THEN** the closing fence is written again, and the nodes after it are as before

#### Scenario: A comment left open above another comment
- **WHEN** the text `<!-- later` is committed in a note that has `<!-- memo -->` further down
- **THEN** the node becomes the comment `<!-- later -->`, and the nodes between the two comments are as before

#### Scenario: Paste code that is not closed
- **WHEN** a fence and one line, without a closing fence, are copied in another app and pasted on a bullet in the middle of a note
- **THEN** closed code becomes a child of the bullet, and the nodes after it are as before

#### Scenario: Add a node after code that is not closed
- **WHEN** a note ends with code without a closing fence, and a sibling is added after that code
- **THEN** the code gets a closing fence and the new node is a node of its own

#### Scenario: Not touched
- **WHEN** a note ends with code without a closing fence, and another node is edited
- **THEN** the lines of the code do not change

#### Scenario: A quote above text
- **WHEN** the first of two text nodes on lines that follow each other is rewritten to `> a`
- **THEN** a blank line is written between the quote and the second text

### Requirement: A table without its delimiter row
When the text of the multi-line input is committed and its first line starts and ends with `|`, but the second line is not a delimiter row (`| --- | --- |`), Mind Sweeper MUST add a delimiter row below the first line, with as many columns as the first line has. A first line that itself is a delimiter row, and a text that only starts with `|`, MUST be left as typed. A single line committed in the one-line input MUST NOT get one.

#### Scenario: Only the header
- **WHEN** `| | |` is typed into a new node and committed
- **THEN** the node is a table of two empty columns, written as `| | |` and `| --- | --- |`

#### Scenario: Header and rows
- **WHEN** `| a | b |` and, on the next line, `| 1 | 2 |` are committed
- **THEN** `| --- | --- |` is written between them

#### Scenario: Not a row
- **WHEN** `|x| < 3` is typed into a new node and committed
- **THEN** the node is the text `|x| < 3`

### Requirement: Code on the line of an item
When a code fence follows right after the marker of a bullet or numbered item, or after its checkbox (`` - ```js ``), Mind Sweeper MUST read the item as a node without text, with the code as its first child. The code MUST end at its closing fence. When there is no closing fence before the next item or heading that is not inside the item, the code MUST end with the item, so that the nodes after it are read as usual. Other code inside an item that is not closed anywhere below MUST also end with that item, not at the end of the note.

The lines MUST be written back as they are while neither node is changed or moved. An item without text and without a checkbox whose first child is code MUST be written with the opening fence on the line of the item, unless the note has the code on a line of its own there. When the item gets a text, the code MUST be written on lines of its own below it.

#### Scenario: Read code on the line of an item
- **WHEN** a note has `` - ```js ``, an indented line `a`, an indented closing fence and then `- b`
- **THEN** the map shows an empty bullet with the code as its child, and the bullet "b" as its sibling, and the file does not change

#### Scenario: Not closed
- **WHEN** a note has `` - ``` is a fence `` followed by `- b`, and closed code further down
- **THEN** "b" is a bullet and the code further down is a node of its own

#### Scenario: Lines without the indentation
- **WHEN** the lines of the code and its closing fence are not indented, and no item or heading stands between them
- **THEN** they belong to the code

#### Scenario: Write a text into the item
- **WHEN** the text "Example" is committed in the empty item of `` - ```js ``
- **THEN** the file has `- Example`, and the code on lines of its own below it, still as its child

#### Scenario: A fence as the text of an item with children
- **WHEN** ` ```js ` is committed as the text of a bullet that has a child
- **THEN** the bullet has no text, closed empty code is its first child, and the child it had follows
