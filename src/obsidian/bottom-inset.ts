import type { TextFileView } from "obsidian";

// Obsidian's phone app floats its own navigation bar over the bottom of the pane (the pane runs to the edge of the screen behind
// it). What the map shows at its bottom (the undo, redo and edit buttons, the messages) is lifted above that bar.

/** The custom property on the pane that says how much of its bottom is covered (px). `styles.css` adds it to the bottom positions. */
export const BOTTOM_INSET = "--mind-sweeper-bottom-inset";

/**
 * How much of the pane's bottom Obsidian's navigation bar covers (px). 0 where there is no bar (desktop, tablets), where it is
 * hidden, and where it does not reach the pane. The bar is found by its class (`.mobile-navbar`), which is not part of
 * Obsidian's API: if it is ever renamed this returns 0 and the buttons sit at the bottom edge again (see docs/verification.md).
 */
export function bottomInset(pane: HTMLElement): number {
  const bar = pane.ownerDocument.querySelector(".mobile-navbar");
  if (!bar) return 0;
  const barRect = bar.getBoundingClientRect();
  const paneRect = pane.getBoundingClientRect();
  if (!barRect.height || !paneRect.height) return 0;
  const covered = Math.round(paneRect.bottom - barRect.top);
  // A bar that is not over the bottom of this pane (moved away while hidden, or beside it) covers nothing
  if (covered <= 0 || barRect.bottom <= paneRect.top || covered > paneRect.height / 2) return 0;
  return covered;
}

/** Writes the inset on the pane. */
function applyBottomInset(pane: HTMLElement): void {
  pane.style.setProperty(BOTTOM_INSET, bottomInset(pane) + "px");
}

/**
 * Keeps the inset of a view up to date while it is open. Obsidian hides the bar by a class on the body (while the keyboard is open, in
 * full screen), and slides it in and out: it is measured again when the body's classes change, and once more a little after.
 */
export class BottomInsetWatcher {
  private later = 0;

  constructor(private view: TextFileView) {}

  /** Starts watching. It stops when the view closes. */
  start(): void {
    const { view } = this;
    view.registerEvent(view.app.workspace.on("layout-change", () => this.measure()));
    view.registerEvent(view.app.workspace.on("css-change", () => this.measure()));
    const body = view.contentEl.ownerDocument.body;
    const watcher = new MutationObserver(() => this.measure());
    watcher.observe(body, { attributes: true, attributeFilter: ["class"] });
    view.register(() => watcher.disconnect());
    this.measure();
  }

  measure(): void {
    applyBottomInset(this.view.contentEl);
    window.clearTimeout(this.later);
    this.later = window.setTimeout(() => applyBottomInset(this.view.contentEl), 400);
  }
}
