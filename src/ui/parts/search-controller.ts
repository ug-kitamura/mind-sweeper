// 検索。欄を出す・閉じる、一致へ飛ぶ、件数、キーワードの色づけ。一致の決まりは domain/search。
import { findMatches, nextMatch } from "../../domain/search";
import type { CommandsPort, FinderPort, InputPort, KeysPort, Translate } from "../ports";
import { SearchBar } from "../search-bar";
import type { Stage } from "../stage";

type Needs = {
  input: Pick<InputPort, "editing" | "focus">;
  keys: Pick<KeysPort, "searchKey">;
  commands: Pick<CommandsPort, "jumpTo">;
  t: Translate;
};

/** 検索のキーワードの色づけ（CSS Custom Highlight API）の名前。 */
const SEARCH_HIGHLIGHT = "mind-sweeper-search";

export class SearchController implements FinderPort {
  private search: SearchBar;
  /** 検索に一致したノード。文書の順。 */
  private hits: number[] = [];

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
    // 検索の欄を開いたまま木が変わったら、一致を数え直す
    if (this.search.isOpen) {
      this.findHits();
      this.updateCount();
    }
  }

  repaint(): void {
    if (this.search.isOpen) this.paintHits();
  }

  /** 検索の欄を出して、入力欄にフォーカスを置く。編集中なら、確定してから。 */
  open(): void {
    this.stage.editor.settleInput("openSearch");
    this.search.open();
    if (this.search.query) this.run(0);
    else this.updateCount();
  }

  /** 検索の欄を閉じる。キーワードの色を消し、フォーカスをマップに戻す。選択はそのまま。 */
  close(): void {
    if (!this.search.isOpen) return;
    this.search.close();
    this.hits = [];
    this.paintHits();
    this.to.input.focus();
  }

  /** 検索の文字に一致するノードを数え直す。大文字と小文字は区別しない。 */
  private findHits(): void {
    this.hits = findMatches(this.stage.editor.root, this.search.query);
  }

  /**
   * 探して飛ぶ。dir が 0 のとき（文字を打ったとき）は、選んでいるノード自身か、それより後ろの最初の一致へ。
   * 1 は次、-1 は前の一致へ。端まで行ったら循環する。
   */
  run(dir: 0 | 1 | -1): void {
    if (!this.search.isOpen) return;
    this.stage.editor.settleInput("search");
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
   * 見えているノードの中の、検索の文字に当たる所を塗る。描いた DOM は書き換えず、CSS Custom Highlight API を使う。
   * 入力中のノードは塗らない。使えない環境では何もしない。
   */
  private paintHits(): void {
    const win = this.stage.win as unknown as {
      CSS?: { highlights?: Map<string, unknown> };
      Highlight?: new (...ranges: Range[]) => unknown;
    };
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
