## Why

After editing a note in the map, opening another note in the same tab (or switching to the Markdown view) and coming back empties the undo and redo history. `Ctrl+Z` then does nothing, although the author expects to be able to undo what was done a moment ago (reported by the author, 2026-12-25).

## What Changes

- The undo and redo history of a note is kept in memory when the map leaves the note: when another note is opened in the same tab, when the pane switches to the Markdown view, and when the tab is closed.
- When the note is opened as a map again and its content is exactly what the map last had, the history is handed back, so undo and redo continue where they stopped.
- When the content differs (the note was edited in the Markdown view or by another app in between), the kept history is discarded, as it no longer describes the note.
- The history is not written to disk. It lasts until Obsidian is closed or reloaded. Only the 20 most recently left notes are kept.
- A reload of an open map after an outside change still empties the history (unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `obsidian-integration`: a new requirement, "Keeping the undo history when leaving a note".

## Impact

- `src/editor/history.ts`, `src/editor/state.ts` (taking the history out and loading with it)
- `src/ui/mind-map.ts` (passing it through)
- `src/obsidian/view.ts`, `src/obsidian/plugin.ts`, new `src/obsidian/kept-histories.ts`
- `test/editor.test.ts`, `test/e2e.cjs`, `test/harness.ts`, `test/obsidian-mock.ts`
- `docs/design-notes.md`, `docs/verification.md`
