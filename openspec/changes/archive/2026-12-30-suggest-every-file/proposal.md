# Proposal

## Why

Typing `[[` while editing a node lists only notes (issue 110). Images, videos, PDFs and the other files of the vault never appear, so an embed or a link to them has to be typed by hand, or the file has to be dropped or pasted. Obsidian's own editor lists them.

## What Changes

- The `[[` suggestions list every file of the vault that Obsidian knows, not only notes. A file that is not a note is shown with its extension (`photo.png`), a note as before (`photo`).
- With nothing typed, the list of eight keeps five places for notes and three for other files, so that pictures appear at once and recent notes are not pushed out. In each group, recently opened files come first, then recently changed ones.
- With something typed, notes and other files are ranked together by how well they match. The extension counts, so `[[png` narrows to PNG files.
- Choosing an image, a gif or a video inserts an embed (`![[photo.png]]`, shown as a thumbnail). Choosing any other file inserts a link (`[[paper.pdf]]`). This is the same as dropping a file of the vault on the map.
- Choosing an image, a gif or a video after `![[` does not double the `!`. For a note or another file, a `!` that was typed stays as typed.
- Long names wrap instead of being cut, so that the extension and the folder can be read. Where there is little room (a phone with the keyboard up), the list scrolls instead of covering the text being typed.
- The wording of the help and the README says "notes and files" instead of "note names".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-operations`: "Link target suggestions" (every file, not only notes), and three new requirements: "Order of link target suggestions", "The suggestions can be read and do not hide the input" and "What a chosen suggestion writes".
- `documentation`: "The README describes files and network use" (the names of the files are listed, not only of the notes).

## Impact

- New `src/domain/link-targets.ts` (which files, in which order); `src/obsidian/link-suggestions.ts`, `src/obsidian/file-import.ts` (`linkTo` is shared), `src/ui/parts/link-suggest.ts` (the `!`, the place and height of the list), `src/ui/parts/viewport.ts` (the list is placed again when the view moves), `src/domain/links.ts` (the text of a link), `styles.css`, `src/ui/ports/host.ts` (comments), `src/ui/rules/i18n.ts`.
- `test/domain.test.ts`, `test/markdown.test.ts`, `test/e2e/editing.cjs`, `test/e2e/touch-keyboard.cjs`, `test/e2e/tools.cjs`, `test/harness.ts`.
- `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
