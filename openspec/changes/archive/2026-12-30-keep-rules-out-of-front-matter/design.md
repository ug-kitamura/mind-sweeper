## Context

`parseMarkdown` takes the lines from a first line `---` to the next line `---` as front matter (`MapDoc.frontMatter`) and reads nodes only after them. `serializeMarkdown` writes `doc.frontMatter` and then the tree. Nothing stops the tree itself from starting with a rule node, so the writer can produce a file that the reader splits differently:

```
a          delete "a"      ---        read again     front matter: ---, (blank), b, (blank), ---
                ──────▶                ──────▶
---                        b                         nodes: none
                           
b                          ---
           
---
```

`settle` (write, then read again) is the step that makes the tree agree with the Markdown after every command, so the loss happens inside the command. The undo record holds only the tree (`Snapshot.root`), not the front matter, so undo puts the old tree back beside the wrongly read front matter and the body is written twice.

The rule of the project is that the re-read Markdown is the truth and the writer must write what reads back as the tree it was given. So the fault is in the writer, and that is where it is mended; the undo record needs no change once front matter can no longer change during a command.

## Goals / Non-Goals

**Goals**

- For every tree and every command: reading back what was written gives the same front matter as before (none stays none), and no node is lost into it.
- Undo after a command that makes a rule the first node gives back the note exactly.
- The file changes as little as possible, and an untouched note is not rewritten.

**Non-Goals**

- Repairing a note that was already damaged by this bug (its nodes are inside front matter in the file; nothing can tell that apart from real properties).
- Changing how front matter is recognized when a file is read (the first line `---`, up to the next line `---`).
- Editing front matter from the map.
- Other ways in which nodes can join when read back, which are older and have nothing to do with front matter: text lines that form a table once they are next to each other, and a code block without a closing fence that is moved above other nodes.
- The end of the file and the line ending after the whole note was emptied and undone (`a` without a line break at its end comes back as `a` with one): they are held outside the undo record, but nothing of the body is lost or doubled.

## Decisions

### 1. One blank line before the rule, written by the writer

When `doc.frontMatter` is empty and the lines about to be written would be read as having front matter, `write` puts one empty line first. The rule node keeps its text (`---`).

- The check is made on the finished lines with the same function the reader uses (decision 2), not on the kinds of the first nodes. It therefore covers every way to get there (delete, cut, move, reorder, paste, an input committed as `---`, and ways not thought of), and it covers a closing `---` of any origin (a rule, the underline of a text, a line inside code).
- The blank line is not stored anywhere. After the re-read it is an ordinary blank line before the first node (`root.raw.blanks`), kept by the usual rule for unchanged neighbors and dropped by the usual rule when the first node changes. If the first line is still a `---` that would open front matter, the check adds it again. So moving the rule away removes the line, with no special case.
- `nodeLines` uses the same writer, so the line numbers it reports include the blank line (`nodeAtLine`, `headingLine`, the outline).
- Not for `detached` (the text of copy and cut): that text is not a file, surrounding blank lines are trimmed from it, and decision 3 makes its reader safe.

Alternatives dropped:

- **Write the rule as `***`.** Safe even if another tool strips leading blank lines, but it rewrites the user's marker, and the marker stays changed after the rule moves away again. It goes against "the node holds the markers as written" and "untouched places are not rewritten". A blank line changes no character of any node and undoes itself.
- **Refuse the operation.** Deleting the first node of a note cannot reasonably be refused, and a refusal would need a message and an exception for one kind of node at one place.
- **Keep the front matter in the undo record, or restore it after the re-read.** That mends the doubling but not the cause: the nodes would still vanish from the map until undo.
- **Always write a blank line when the first line is `---`, closing line or not.** Simpler to state, but it would rewrite the first line of an untouched note that starts with a single rule the moment anything else in it is edited.

Known limit: a tool outside Obsidian that strips blank lines from the start of a file (a formatter) would turn the span into front matter. That is true of a hand-written note of the same shape too.

### 2. The reading rule for front matter in one function

`frontMatterEnd(lines)` (in `src/domain/markdown/line.ts`) returns the number of lines the front matter takes, 0 for none: more than one line, the first is `---` (trailing spaces allowed), and it ends with the next such line. `parseMarkdown` and the writer both call it. The invariant "write then read gives the same front matter" then holds by construction, also if the rule is changed later.

### 3. Text that is not a file is read without front matter

`parseMarkdown` gets an option (its options become an object: `{ defaultIndent?, frontMatter? }`, or a fourth parameter if that is smaller; the implementer chooses) and `parseClipboard` reads with front matter off. A pasted `---`, `x`, `---` becomes a rule, a text and a rule.

Consequence, accepted: when the whole of a note is copied in Obsidian's editor, properties included, and pasted on the map, the property lines now arrive as nodes (rule, text lines, rule) instead of being dropped silently. What was copied is what arrives. This is new behavior the author has not seen; it is listed for the author in the pull request.

### 4. Undo record unchanged

`Snapshot` stays as it is. With decisions 1 and 2, `doc.frontMatter` cannot change in `settle`, so for the front matter the tree is all there is to restore. A unit test pins this (the three operations, then undo, then redo, compared with the text).

## Risks / Trade-offs

- A file that starts with an empty line looks slightly odd in the Markdown editor → it appears only in the rare shape that would otherwise lose the note's content, and it goes away when the rule moves.
- Obsidian's own reading of front matter is not our code. We rely on "front matter must start on the very first line", which is how Obsidian documents properties → added to `docs/verification.md` to be seen once in the real app (a note whose file is a blank line, `---`, text, `---` shows no properties and shows two rules on the map).
- The random tests so far could not see this bug (the written text did read back the same) → they now also compare the front matter and the number of nodes before and after the re-read.
