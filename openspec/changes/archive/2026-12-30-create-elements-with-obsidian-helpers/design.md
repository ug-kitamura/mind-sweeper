## Context

- The `ui` layer does not import `obsidian`, and its interaction tests run in a plain browser. That stays.
- What the recommendation is for, working in pop-out windows, is met today: an element is made in the `ownerDocument` of the pane.
- `obsidian.d.ts` declares the helpers as global additions to `Node`, so they are typed in `src/ui/` without an import. `tsconfig.core.json` (no DOM types) covers `domain`, `editor` and `ui/rules`, which make no elements.
- Two more places than the review names use `createDocumentFragment`, which the same rule can report (`prefer-create-el` 0.6.0).

## Decisions

### 1. The screen calls the helpers; the harness has the stand-ins

The author asked to look once more for a better way before choosing. What was compared:

| Way | Verdict |
| --- | --- |
| **The harness installs stand-ins, the plugin always calls the helpers** | **Chosen.** One switch, outside the plugin. The code inside Obsidian is what Obsidian recommends, in its own words. No code for tests ships |
| One function in `ui/widgets/dom.ts` that uses the helper when there is one and `createElement` otherwise | The review accepts it (the rule allows a fallback behind `typeof createDiv === "function"`), but the fallback would ship to users and never run there, and the 61 places would call a function of ours instead of the helper every reader of Obsidian code knows |
| Hand the helpers to the map through a port (`MapHost`) | The purest dependency, but every part and widget, also those that know nothing of the map, would have to be given it, to reach something that hangs on every node anyway |
| Build from templates (`cloneNode`, parsed HTML) | Avoids the name `createElement`, not the finding's point. Harder to read and to type |
| A function of our own named like a helper | Hides the finding. The author does not want it, and `check:structure` now refuses it |

### 2. An element is made from the node it goes into

`parent.createDiv(...)`, never the global `createDiv()` followed by `append`. In which document the global helpers create an element is not documented (they may use the document of the main window). Appending moves the element to the document of the parent, so a helper called on a node of the map gives an element of the right window under either behavior, before anything is set on it. This matters for pictures and videos, which a move to another document can make load again. Hence `src` and listeners are set after the helper returned, not in its callback (only the parts of a node are made in one, decision 3). The one exception is the `<iframe>` of YouTube's player: it loads nothing before it is on the page, and on the page it would load an empty page first, so all its attributes, `src` included, are given to the helper (`attr`).

What was made detached so far:

| Place | Now |
| --- | --- |
| Thumbnails (`node-media.ts`) | `makeThumb` and `paintCopy` get the parent. A canvas that cannot be painted is removed again |
| The still of a gif | The canvas is made in the thumbnail with `prepend`, painted, and the `<img>` removed; if it cannot be painted the canvas is removed |
| Comments and thumbnails in the middle of a text (`placeComments`, `placeIn`; now `replaceMarks`) | Both walk the texts and build a fragment, almost word for word the same. One function in `ui/widgets/dom.ts` does it for both: a `span` takes the place of the text, is filled, and is replaced by its contents. The result is the same DOM as today |
| Pictures read ahead in the viewer | Made in the viewer's stage and taken out at once (nothing is painted in between), so that they belong to the viewer's window |
| A video or YouTube's picture under its ▶ in the viewer (`withPlay`) | The frame is made in the stage, and the video or the box of the picture in the frame |
| The canvas that stands for a video in the copy of an export (`frameOf`, `export-image.ts`) | Made in the parent of the copied video, painted, and put in its place |

So no global helper (`createEl()` on its own) is used anywhere. `cloneNode` and `importNode`, with which an export copies a branch and a drawing is put on the screen, stay: they copy, and keep the document right.

An element that must not stand last (the block input field and its mirror) is made in the node and then put in its place with `insertBefore`.

### 3. A node is built before it is on the map

A helper appends at once. Used plainly, the seven parts of a node would each be added to an element that is already on the page, where before the node was built first and appended whole. On 8,322 nodes ("Expand all" on the test harness, `?big=9700`, headless Chromium, median of six alternating runs) that cost 1627 ms against 1502 ms, nearly all of it script (504 against 358 ms): every insertion on the page is work of its own, also for whoever watches the page (the harness has such an observer, and in the real app others can have one). So the parts of a node are made in the callback of the helper, which `obsidian.d.ts` says is called before the element is appended. Nothing in there loads or depends on the window, so decision 2 holds. If the callback came later in some version, the node would be the same, only slower.

Measured again with the callback (six and then twelve alternating runs): 1641 ms, the same as before the change (1641 ms).

Everywhere else the plain form is used. A line is a single element, so it is one insertion as before; a thumbnail has two or three, and a note seldom has many.

A first trial with three runs each had shown no difference between the two forms; it was too noisy to tell.

### 4. The stand-in

- `test/obsidian-dom.ts` exports `installDomHelpers(win)`, which adds `createEl`, `createDiv`, `createSpan` and `createSvg` to `win.Node.prototype`. `harness.ts` calls it for its window before the plugin starts, and for the other window of the area `other-window` (`?window=other`). Only what the plugin uses is there: a helper used without a stand-in fails the interaction tests at once.
- It takes the options the plugin uses (`cls` and `text` as strings, `attr` with strings, `prepend`, a string for `cls`) and throws on any other option, so that a test never passes on an option that is silently ignored.
- It creates every element in the document of the window the harness was loaded in, also when it is called on a node of another window: the less convenient of the two possible behaviors. What passes with it also passes if Obsidian uses the parent's document.
- The options and the callback order follow `obsidian.d.ts` ("called with the new element before it is appended").
- Dropped: the package `obsidian-test-mocks`, which has the same helpers. It brings the whole API for four functions of a few lines, and the harness has its own `obsidian-mock.ts`.

### 5. The check

`test/check-structure.mjs` reads every file under `src/` as a syntax tree already. It reports the names `createElement`, `createElementNS` and `createDocumentFragment` wherever they stand in the code (so also `doc["createElement"]` and a name taken out of the document), and a function, method, property or variable declared, or a property set, with the name of a helper (`createEl`, `createDiv`, `createSpan`, `createSvg`, `createFragment`). It also reports a call of a global helper (decision 2): `createDiv()` on its own, or on a window, which is told by its name (`window`, `globalThis`, `activeWindow`, `defaultView`, `win`). No exceptions, as with the other rules.

### 6. The review can be imitated for this rule

`docs/design-notes.md` says the review cannot be reproduced locally. For this rule it can: `prefer-create-el` stays silent on `doc.createElement` because the type `Window` does not declare the helpers. With a declaration that adds them to `Window`, on a copy outside the repository, the rule reports 60 places of the source of 0.3.0 (58 `createElement`, 2 `createDocumentFragment`; `createElementNS` with the namespace in a constant and a call inside a `try` with a silent `catch` are not seen). After the change it must report 0. The declaration is not added to the repository: it would let `src/` call helpers on a window, which decision 2 avoids. The preview scan of the review on the branch is still the final word.

## Risks

- **A helper behaves differently in the real Obsidian.** The harness only has our stand-in. To look at in the real app (`docs/verification.md`): a map, its thumbnails, the viewer and the help in a pop-out window; a pane moved to a pop-out window and back; the time to unfold a note of about 8,000 nodes against 0.3.0.
- **Attributes instead of properties.** `cls` and `attr` set attributes where the code set properties. `compare-builds` compares both the attributes and the computed styles after every step.
- **The viewer and the help are made on `doc.body`**, a node the pop-out window made itself, not Obsidian's main window. Obsidian adds its helpers to the nodes of every window (`document.body.createEl` is the example in its typings, and its own lint rule proposes `doc.win.createEl()`); it is still the first thing to look at in a pop-out window.
