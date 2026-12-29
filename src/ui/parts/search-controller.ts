// Search: showing and closing the bar, jumping to matches, the count, highlighting the keyword. The matching rules are in domain/search.
import { findMatches, nextMatch } from "../../domain/search";
import type { CommandsPort, FinderPort, InputPort, KeysPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { SearchBar } from "../widgets/search-bar";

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

  /** Paints the whole text of the node jumped to, or removes the color when there is none. The node being edited is not painted. */
  private paintJump(): void {
    const win = this.stage.win as unknown as HighlightWindow;
    const registry = win.CSS?.highlights;
    if (!registry || !win.Highlight) return;
    const view = this.jumpId === null ? undefined : this.stage.views.get(this.jumpId);
    if (!view || this.to.input.editing?.id === this.jumpId) {
      registry.delete(JUMP_HIGHLIGHT);
      return;
    }
    const range = view.titleEl.ownerDocument.createRange();
    range.selectNodeContents(view.titleEl);
    registry.set(JUMP_HIGHLIGHT, new win.Highlight(range));
  }

  /** Shows the search bar and focuses its input. If editing, commits first. */
  open(): void {
    this.to.commands.settleInput("openSearch");
    this.search.open();
    if (this.search.query) this.run(0);
    else this.updateCount();
  }

  /** Closes the search bar. Clears the keyword highlight and returns focus to the map. The selection stays. */
  close(): void {
    if (!this.search.isOpen) return;
    this.search.close();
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
    const win = this.stage.win as unknown as HighlightWindow;
    const registry = win.CSS?.highlights;
    if (!registry || !win.Highlight) return;
    const query = this.search.query.toLowerCase();
    if (!query || !this.hits.length) {
      registry.delete(SEARCH_HIGHLIGHT);
      return;
    }
    const doc = this.stage.root.ownerDocument;
    const ranges: Range[] = [];
    for (const id of this.hits) {
      const view = this.stage.views.get(id);
      if (!view || this.to.input.editing?.id === id) continue;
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
    }
    registry.set(SEARCH_HIGHLIGHT, new win.Highlight(...ranges));
  }
}
