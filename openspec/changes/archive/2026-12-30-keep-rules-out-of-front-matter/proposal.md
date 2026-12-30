## Why

When an edit on the map leaves a rule (`---`) as the first line of a note that has no front matter, and another `---` line comes later, the written file starts with `---` … `---`. The next reading takes that span as front matter (Obsidian shows it as properties), so every node in it vanishes from the map. An undo after that writes the wrongly read front matter and the restored tree, so the body of the note is doubled (issue #105, found in the review of #99; it is on `main` and older than that change).

It can be started from the screen with ordinary operations: deleting or cutting the first node of a note whose next node is a rule, `Ctrl+↑` on a rule that is the second node, or dragging a rule above the first node. Reproduced in the editor layer on 2026-12-30.

Pasted text has the same weakness: text from another app that starts with `---` and has a later `---` line is read as if it had front matter, and those lines are not pasted.

## What Changes

- Writing the tree never creates front matter and never changes the front matter the note has. When the written file would start with a `---` line that the reading rules would take as the start of front matter, one blank line is written before it. The blank line goes away again by itself when the rule is no longer the first line.
- The reading rule for front matter exists in one place and the writer asks the same rule, so the two cannot drift apart.
- Pasted text is never read as front matter: front matter is a thing of the top of a file, not of a piece of text.
- A note that already starts with a single `---` rule and has no other `---` line is not touched (nothing would read it as front matter).

## Impact

- Spec `markdown-node-mapping`: requirements "Writing never creates or changes front matter" and "A blank line before a rule that would open front matter" are added; requirement "Pasted text is not read as front matter" is added.
- Code: `src/domain/markdown/line.ts` or `parse.ts` (one function that finds the end of front matter), `src/domain/markdown/serialize.ts` (the blank line, and the line numbers of `nodeLines`), `src/domain/markdown/parse.ts` (an option to read without front matter), `src/domain/markdown/clipboard.ts`.
- Tests: `test/markdown.test.ts` (cases, and the random edits also watch that the front matter stays the same and that no node vanishes), `test/editor.test.ts` (the three operations and undo; `nodeAtLine` and `headingLine` with the blank line), `test/e2e/editing.cjs` (delete the first node before a rule, then undo, on the screen).
- Documents: `docs/design-notes.md` (why a blank line and not `***`), `docs/verification.md` (how Obsidian reads a file that starts with a blank line and `---`).
- No wording, no setting, no change to the README.
