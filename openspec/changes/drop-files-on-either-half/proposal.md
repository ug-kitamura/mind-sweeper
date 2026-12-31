# Proposal

## Why

Files dragged from Obsidian's file list onto the map do not behave like nodes dragged on the map (found by the author with 0.3.0, 2026-12-31).

- A selected node takes the drop but shows no color while the file is over it, so it looks as if it could not be dropped there.
- The left half of a node is not told from the right half: it is colored like the right half (or not at all, on a selected node), and the file becomes a child. The author expects what a dragged node does: the top half is colored, and the file goes just above as a sibling.
- On a phone and a tablet nothing can be dropped on the map at all. This was left for later when the mobile version was made; the author wants it now.

## What Changes

- A file dropped on the left half of a node goes just above it, as a dragged node does. The top half of that node is colored on the way. The right half stays "last child". This holds for files from Obsidian's file list and for files from outside the vault.
- On the root both halves mean "last child", because nothing can be above the root.
- On code, a quote, a table and a rule, the left half now takes files (just above). The right half still takes nothing.
- The color of the target shows on a selected node too.
- The "not allowed" pointer no longer flashes when a file comes onto the map or passes from one thing on it to the next.
- On a phone and a tablet, files of the vault dragged inside Obsidian (from the file list, or a link) can be dropped on the map. As when a finger carries a node, the label above the finger chooses the place. Files from outside Obsidian are still not taken there.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `file-import`: "Where file nodes are added" (the left half), and "No drag and drop on mobile" replaced by "Drag and drop on mobile".
- `pointer-operations`: "Dropping files" (both halves, the selected node), and a new requirement on what chooses the place by touch.

## Impact

- `src/ui/parts/file-drop.ts`, `src/ui/rules/carry.ts`, `src/ui/rules/device.ts`, `src/ui/parts/commands.ts`, `src/ui/ports/`, `src/ui/stage.ts`, `src/ui/parts/pointer/carry.ts`, `src/editor/editor.ts`, `src/domain/operations.ts`, `src/obsidian/file-import.ts`, `src/obsidian/host.ts`, `styles.css`.
- `test/markdown.test.ts`, the unit tests of the rules, `test/e2e/media.cjs`, `test/e2e/touch-motion.cjs`.
- `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`, `docs/backlog.md`.
