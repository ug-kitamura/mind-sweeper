## Context

What Obsidian 1.16.2 does, read in the real app:

- `createEl` (and `createDiv`, `createSpan`, which call it): `className = cls`, so several classes in one string work. Every other call in `src/` that gives several classes is one of these.
- `createSvg`: `classList.add(cls)` for a string, `classList.add(...cls)` for an array. A string with a space throws an `InvalidCharacterError`. Then the attributes, the callback, and the parent. No text.

## Decisions

- `classList.toggle` after the call, not an array of classes: the stand-in takes strings only, and one plain class depends on nothing in Obsidian. The line is not painted in between, because it is one task.
- The stand-in follows the real code, not `obsidian.d.ts`. That is what let the fault through.
- The structure check looks for a space in the texts of the class argument, also in a template and in `{ cls }`. A class in a variable is not followed; there the stand-in throws when a test comes by.
- Dropped: catching errors in the layout. It would hide the next fault of this kind.

## Risks

- The helpers of a later Obsidian may differ again. Nothing here depends on more than one class for an SVG element.
- The memory on an iPhone, where the app was closed, cannot be measured in the tests. It is on the list in `docs/verification.md`.
