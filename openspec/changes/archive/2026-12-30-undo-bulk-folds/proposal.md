## Why

Folding is not part of undo and redo today. For one node that is fine: one more click or `Space` brings it back. "Expand all" and "Collapse all" are different: one press throws away how the whole map was opened, and nothing brings that back by hand (issue 94; the author, 2026-12-29, comparing with FreeMind, where folds are undoable).

## What Changes

- "Expand all" and "Collapse all" become steps of undo and redo, from wherever they are started (the header buttons, the menu of the background, the pane's menu, Obsidian's commands). "Undo" brings back the folds of every node and the selection exactly as they were just before the press; "Redo" brings back what was there when "Undo" was asked.
- "Undo" and "Redo" of such a step also put the view back (the zoom and the position), because the two commands fit the view as part of what they do. Without this, an undone "Expand all" would leave a small map at the zoom of the big one.
- A press that folds or unfolds nothing is not a step.
- Such a step does not change the file and does not ask for a save. The folds that are remembered for the note, and Obsidian's outline, follow it.
- A press during a presentation is recorded too; "Undo" stays refused during the presentation and works on it afterwards.
- The steps are kept while the map shows another note, like every other step.

Not in this change:

- Folding or unfolding one node (a click, the fold dot, `Space`, `Backspace`, `→`, the node menu, a fold asked by Obsidian's outline, and the unfolding that follows a search jump, a paste or a jump from the outline) stays outside undo and redo. Folds change many times while only looking around; as steps they would bury the edits, and one fold made while looking at an undone state would throw "Redo" away.
- What "Undo" of an edit does to the folds stays as it is (it shows the folds of the moment just before that edit).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `keyboard-operations`: "Expand all" and "Collapse all" are steps of undo and redo.
- `obsidian-integration`: the view after undoing or redoing such a step; the outline follows it.
- `architecture`: a step of folds alone goes through the same records, without touching the Markdown.
- `presentation`: a press during a presentation can be undone after it ends.

## Impact

- `src/editor/history.ts`, `src/editor/state.ts`, `src/editor/editor.ts` (the record of a step of folds alone, the view it carries, the notification after undo and redo)
- `src/ui/parts/commands.ts`, `src/ui/mind-map.ts`, `src/ui/parts/viewport.ts`, `src/ui/ports/parts.ts` (handing the view over, putting it back)
- Tests: `test/editor.test.ts`, `test/e2e/view.cjs` or `large-notes.cjs`, `test/e2e/touch-undo.cjs`, `test/e2e/outline.cjs`
- `README.md`, `README.ja.md` (one sentence), `docs/design-notes.md`, `docs/verification.md`
- No new setting, no new wording, no change to the file format or to `data.json`.
