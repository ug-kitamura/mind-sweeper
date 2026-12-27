## Why

While planning how to move old FreeMind maps into Mind Sweeper, the author reviewed the icons of the panel (2026-12-27).

- The old maps use a person, a magnifying glass and a pencil often (about 255, 63 and 18 nodes), and the panel has nothing close to them.
- The drawings of ❗ and ❓ are a mark inside a circle. The author prefers the shapes closer to the emoji, without the circle (lucide `exclamation-mark` and `question-mark`).
- The order of the panel grew by addition, and related icons are spread over several rows (the four faces and the robot, ✔ and ❌, ❓ ❗ and ⚠). The author wants icons of the same category on the same row.

Mind Sweeper is meant to stay minimal: more choices raise the cost of deciding, and people can always type any emoji themselves. So only the three icons used most are added. Mail, info, link, rocket, arrows, target and calendar were considered and left out.

## What Changes

- Three icons are added: 👤 (lucide `user`), 🔍 (`search`) and ✏️ (`pencil`). The panel goes from 18 to 21 icons.
- The drawings of ❗ and ❓ lose their circle (`exclamation-mark`, `question-mark`). The emoji written in the note do not change.
- The panel keeps three columns and now has seven rows, grouped by category:
  1. 💡 ⭐ ❤️
  2. ❓ ❗ ⚠️
  3. ✔️ ❌ ✏️
  4. 🚩 📌 🔍
  5. 👍 🙏 🔥
  6. 🙂 😃 😐
  7. 😞 🤖 👤
- A line that already starts with 👤, 🔍 or ✏️ followed by a space is now read as a leading icon and shown as a line drawing on the map. The file is not changed.
- The pictures of the screen in the README are retaken, because they show the panel.

## Impact

- Specs: `tool-palette` (number and order of the icons), `markdown-node-mapping` (the fixed list of emoji), `map-appearance` (the wording "the 18").
- Code: `src/domain/icons.ts` (list, order, drawings), `src/ui/i18n.ts` (three names in both tables).
- Tests: unit (`test/markdown.test.ts`), interaction (`test/e2e.cjs`).
- Documents: `README.md`, `README.ja.md`, `assets/screenshot.png`, `assets/screenshot.ja.png`, `docs/design-notes.md`.
- Release: planned for 0.1.2 (first planned for 0.2.0; the author decided on 2026-12-27 to keep 0.2.0 for larger changes). This change does not raise the version.
