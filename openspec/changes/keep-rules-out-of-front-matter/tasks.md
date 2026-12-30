## 1. Tests first (they fail on `main`)

- [x] 1.1 `test/markdown.test.ts`: writing a tree whose first node is a rule and that has a later `---` line starts with a blank line and reads back with no front matter and every node; a single top rule gets no blank line; a note with front matter is unchanged; `nodeLines` counts the blank line; `parseClipboard` reads `---`, `x`, `---` as three nodes
- [x] 1.2 `test/markdown.test.ts`: the random sources may start with a rule, and the random edits compare the front matter and the number of nodes before and after the re-read at every step
- [x] 1.3 `test/editor.test.ts`: delete, cut, `reorder` up, `move` before the first heading; each followed by undo (text equal to the original) and redo; moving the rule back removes the blank line; `nodeAtLine` and `headingLine` agree with the file that has the blank line
- [x] 1.4 `test/e2e/editing.cjs`: on the screen, delete the first node before a rule with the key, see the nodes still drawn, press `Ctrl+Z`, see the original text; `Ctrl+↑` on the rule does the same

## 2. Change

- [x] 2.1 `src/domain/markdown/line.ts`: `frontMatterEnd`; `parse.ts` uses it and takes the option to read without front matter
- [x] 2.2 `src/domain/markdown/serialize.ts`: the blank line (not for `detached`), with the line numbers of `nodeLines` shifted
- [x] 2.3 `src/domain/markdown/clipboard.ts`: read without front matter
- [x] 2.4 `docs/design-notes.md` (the reason for the blank line, the alternatives dropped), `docs/verification.md` (point 47: the real Obsidian shows no properties for a file that starts with a blank line and `---`)
- [x] 2.5 Lint, build, structure check, version and privacy checks, unit tests and interaction tests pass

## 3. Finish

- [ ] 3.1 Review against this change, the spec and issue #105
- [ ] 3.2 Archive this change
