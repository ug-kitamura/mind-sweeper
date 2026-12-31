# Proposal

## Why

While checking 0.3.1 the author found that code, quotes and tables cannot be written as new nodes on the map (2026-12-31):

1. A table cannot be started: after `| | |`, a line break ends the edit, and one line is not a table yet.
2. A quote cannot be continued: after `> …`, a line break ends the edit. Only editing the node again allows a second line.
3. Worst: committing ` ``` ` turns everything after it in the note into one code block.
4. The author asked to look for other markers that affect nodes nobody touched.

Trying 37 beginnings of a line on every node of a note that has every kind of node found the same fault in two more places: a comment left open (`<!--`, `%%`) takes in everything up to the end mark of the next comment in the note, and code that is pasted, or edited so that its closing fence is missing, takes in what follows just as in 3.

## What Changes

- The moment a line starts with the marker of a block (` ``` `, `~~~`, `>`, `|`, `<!--`, `%%`), the input becomes the multi-line input of that kind, where `Alt+Enter` breaks lines. A code fence and a comment get their end mark at once, with the cursor before it.
- In a new or existing bullet or numbered item, the first four count right after the marker too (`- ` is already there in a new node), and the item becomes the block.
- A table that has no `| --- | --- |` line when it is committed gets one.
- Whatever way it came about (typing, editing, pasting, moving, adding a node below), a code fence or a comment that is not closed and would take in the nodes after it is closed when the note is written.
- A code, quote or table node rewritten to one heading line no longer takes the siblings after it as children.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-operations`: new requirement "Starting code, a quote, a table or a comment by typing its marker".
- `markdown-node-mapping`: new requirements "A block does not take in the nodes after it" and "A table without its delimiter row".

## Impact

- `src/domain/markdown/` (`blocks.ts` and `seal.ts` new, `line.ts`, `parse.ts`), `src/domain/operations.ts`.
- `src/editor/` (`editor.ts`, `line-commit.ts`, `access.ts`), `src/ui/parts/inline-editor.ts`, `src/ui/mind-map.ts`, `styles.css`.
- `README.md`, `README.ja.md`, `docs/`.
