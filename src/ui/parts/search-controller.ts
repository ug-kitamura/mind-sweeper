// Search: showing and closing the bar, jumping to matches, the count, highlighting the keyword. The matching rules are in domain/search.
import { findMatches, nextMatch } from "../../domain/search";
import type { CommandsPort, FinderPort, InputPort, KeysPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { SearchBar } from "../widgets/search-bar";
import { clearTextMarks, drawTextMarks } from "../widgets/text-marks";

type Needs = {
  input: Pick<InputPort, "editing" | "focus">;
  keys: Pick<KeysPort, "searchKey">;
  commands: Pick<CommandsPort, "settleInput" | "jumpTo">;
  t: Translate;
};

/** The name of the keyword highlight (CSS Custom Highlight API). */
const SEARCH_HIGHLIGHT = "mind-sweeper-search";
/** The name of the highlight of the node jumped to on Obsidian's request. The same color (styles.css). */
const JUMP_HIGHLIGHT = "mind-sweeper-jump";

/** On the root of the map while the search bar is shown, for `styles.css` (on a phone the panel sits below the bar). */
const SEARCHING = "is-searching";

type HighlightWindow = {
  CSS?: { highlights?: Map<string, unknown> };
  Highlight?: new (...ranges: Range[]) => unknown;
};

export class SearchController implements FinderPort {
  private search: SearchBar;
  /** The nodes matching the search, in document order. */
  private hits: number[] = [];
  /** The node jumped to on Obsidian's request. Its whole text is painted, since there is no keyword. */
  private jumpId: number | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.search = new SearchBar(stage.root, {
      t: (key) => this.to.t(key),
      onQuery: () => this.run(0),
      onStep: (dir) => this.run(dir),
      onClose: () => this.close(),
      onKey: (e) => this.to.keys.searchKey(e),
    });
  }

  destroy(): void {
    this.hits = [];
    this.jumpId = null;
    this.paintJump();
    this.paintHits();
    this.search.destroy();
    this.stage.root.classList.remove(SEARCHING);
  }

  get isOpen(): boolean {
    return this.search.isOpen;
  }

  isField(target: EventTarget | null): boolean {
    return target === this.search.input;
  }

  recount(): void {
    // If the tree changes while the search bar is open, count the matches again
    if (this.search.isOpen) {
      this.findHits();
      this.updateCount();
    }
  }

  repaint(): void {
    if (this.search.isOpen) this.paintHits();
    this.paintJump();
  }

  get jumped(): number | null {
    return this.jumpId;
  }

  markJump(id: number | null): void {
    if (id === this.jumpId) return;
    this.jumpId = id;
    this.paintJump();
  }

  drawnAgain(ids: readonly number[]): void {
    if (!this.stage.profile.drawsTextMarks || (!this.search.isOpen && this.jumpId === null)) return;
    this.drawMarks(new Set(ids));
  }

  /** Paints the whole text of the node jumped to, or removes the color when there is none. The node being edited is not painted. */
  private paintJump(): void {
    if (this.stage.profile.drawsTextMarks) return this.drawMarks();
    const win = this.stage.win as unknown as HighlightWindow;
    const registry = win.CSS?.highlights;
    if (!registry || !win.Highlight) return;
    const range = this.jumpRange();
    if (range) registry.set(JUMP_HIGHLIGHT, new win.Highlight(range));
    else registry.delete(JUMP_HIGHLIGHT);
  }

  /** The whole text of the node jumped to, if it is shown and not being edited. */
  private jumpRange(): Range | null {
    const view = this.jumpId === null ? undefined : this.stage.views.get(this.jumpId);
    if (!view || this.to.input.editing?.id === this.jumpId) return null;
    const range = view.titleEl.ownerDocument.createRange();
    range.selectNodeContents(view.titleEl);
    return range;
  }

  /**
   * Where the browser does not paint a highlight (`drawsTextMarks`): draws both colors as rectangles behind the text, all of them again.
   * The keyword is not drawn in the node jumped to, whose whole text is already orange (highlights do not add up either).
   * only: just in these nodes. Nothing can be measured in a node that is not drawn, so it gets its rectangles when it is (`drawnAgain`).
   */
  private drawMarks(only?: ReadonlySet<number>): void {
    if (only) for (const id of only) clearTextMarks(this.stage.views.get(id)!.el);
    else clearTextMarks(this.stage.world);
    const jump = this.jumpRange();
    const jumpView = jump && this.jumpId !== null ? this.stage.views.get(this.jumpId) : undefined;
    for (const [id, ranges] of this.hitRanges(only)) {
      const view = this.stage.views.get(id);
      if (view && !view.outside && view !== jumpView) drawTextMarks(view.el, view.titleEl, ranges);
    }
    if (jump && jumpView && (!only || only.has(this.jumpId!))) drawTextMarks(jumpView.el, jumpView.titleEl, [jump]);
  }

  /** Shows the search bar and focuses its input. If editing, commits first. */
  open(): void {
    this.to.commands.settleInput("openSearch");
    this.search.open();
    this.stage.root.classList.add(SEARCHING);
    if (this.search.query) this.run(0);
    else this.updateCount();
  }

  /** Closes the search bar. Clears the keyword highlight and returns focus to the map. The selection stays. */
  close(): void {
    if (!this.search.isOpen) return;
    this.search.close();
    this.stage.root.classList.remove(SEARCHING);
    this.hits = [];
    this.paintHits();
    this.to.input.focus();
  }

  /** Counts the nodes matching the search text again. Case-insensitive. */
  private findHits(): void {
    this.hits = findMatches(this.stage.editor.root, this.search.query);
  }

  /**
   * Finds and jumps. When dir is 0 (text was typed), to the selected node itself or the first match after it.
   * 1 goes to the next match and -1 to the previous one. It wraps around at the ends.
   */
  run(dir: 0 | 1 | -1): void {
    if (!this.search.isOpen) return;
    this.to.commands.settleInput("search");
    this.findHits();
    if (this.hits.length) {
      const node = this.stage.editor.node(nextMatch(this.stage.editor.root, this.hits, this.stage.editor.selectedId, dir));
      if (node) this.to.commands.jumpTo(node);
    }
    this.updateCount();
    this.paintHits();
  }

  updateCount(): void {
    if (!this.search.isOpen) return;
    const count = this.hits.length;
    const at = this.hits.indexOf(this.stage.editor.selectedId);
    if (!this.search.query) this.search.setCount("", false);
    else if (!count) this.search.setCount(this.to.t("searchNone"), true);
    else this.search.setCount(`${at >= 0 ? at + 1 : "-"} / ${count}`, false);
  }

  /**
   * Paints the places in the visible nodes that match the search text. The rendered DOM is not rewritten; the CSS Custom Highlight API is used.
   * The node being edited is not painted. Does nothing where the API is unavailable.
   */
  private paintHits(): void {
    if (this.stage.profile.drawsTextMarks) return this.drawMarks();
    const win = this.stage.win as unknown as HighlightWindow;
    const registry = win.CSS?.highlights;
    if (!registry || !win.Highlight) return;
    const ranges = [...this.hitRanges().values()].flat();
    if (ranges.length) registry.set(SEARCH_HIGHLIGHT, new win.Highlight(...ranges));
    else registry.delete(SEARCH_HIGHLIGHT);
  }

  /** The places that match the search text in each visible node (or just in these), while the bar is showing. */
  private hitRanges(only?: ReadonlySet<number>): Map<number, Range[]> {
    const found = new Map<number, Range[]>();
    const query = this.search.query.toLowerCase();
    if (!this.search.isOpen || !query) return found;
    const doc = this.stage.root.ownerDocument;
    for (const id of this.hits) {
      if (only && !only.has(id)) continue;
      const view = this.stage.views.get(id);
      if (!view || this.to.input.editing?.id === id) continue;
      const ranges: Range[] = [];
      const texts = doc.createTreeWalker(view.titleEl, 4 /* NodeFilter.SHOW_TEXT */);
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        const text = (n.nodeValue ?? "").toLowerCase();
        for (let at = text.indexOf(query); at >= 0; at = text.indexOf(query, at + query.length)) {
          const range = doc.createRange();
          range.setStart(n, at);
          range.setEnd(n, at + query.length);
          ranges.push(range);
        }
      }
      if (ranges.length) found.set(id, ranges);
    }
    return found;
  }
}
