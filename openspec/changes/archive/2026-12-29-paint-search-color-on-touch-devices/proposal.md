# Proposal

## Why

On a phone and a tablet (Obsidian for iPhone and iPad) the orange is not shown: neither on the text that matches the search keyword, nor on the heading jumped to from Obsidian's outline (issue #76, found by the author on the trial build of 0.2.1). The jump itself works.

Both colors are painted with the CSS Custom Highlight API. The map has `user-select: none`, and WebKit does not paint a custom highlight on text that cannot be selected (WebKit bug 278455, open since 2024). Obsidian on iPhone and iPad runs on WebKit; desktop Obsidian runs on Chromium, which paints it.

## What Changes

- On a phone and a tablet the orange is drawn by the map itself: rectangles behind the text, at the places the browser reports for the matching text. Desktop keeps the CSS Custom Highlight API.
- The rule "without rewriting the DOM of the rendered text" stays: the rectangles are siblings of the text of a node, not inside it.
- The text of the map stays unselectable (a long press must keep meaning "lift the node").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `search`: one requirement added (the orange is shown on a phone and a tablet as on desktop, for the keyword and for a node jumped to).

## Impact

- `src/ui/rules/device.ts` (one entry), `src/ui/parts/search-controller.ts`, a new widget `src/ui/widgets/text-marks.ts`, `styles.css`, interaction tests, `docs/design-notes.md`, `docs/verification.md`.
- Builds on the change `add-outline-jump` (pull request 73), which adds the color of the node jumped to.
