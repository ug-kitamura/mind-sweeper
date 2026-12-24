// 「[[」の候補。入力欄で「[[」を打つと、リンク先の候補を出す。
import type { LinkPort, LinkSuggestion, SuggestPort } from "../ports";
import type { Stage } from "../stage";
import { caretOffset, execInsert, rangeAt } from "../text-field";

type Needs = { links: LinkPort };

/** 「[[」の候補を一度に見せる数。 */
const SUGGEST_LIMIT = 8;

interface Suggest {
  el: HTMLElement;
  items: LinkSuggestion[];
  index: number;
  /** 「[[」の位置と、カーソルの位置（入力欄の文字の先頭から数えた文字数）。 */
  start: number;
  end: number;
}

export class LinkSuggest implements SuggestPort {
  /** 「[[」の候補の一覧。出ていなければ null。 */
  private suggest: Suggest | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  get isOpen(): boolean {
    return this.suggest !== null;
  }

  acceptCurrent(field: HTMLElement): void {
    if (this.suggest) this.accept(field, this.suggest.index);
  }

  /** カーソルの手前に閉じていない「[[」があれば、その後ろの文字に合う候補を出す。無ければ閉じる。 */
  update(field: HTMLElement): void {
    const caret = caretOffset(this.stage.win, field);
    const text = field.textContent ?? "";
    const start = caret < 2 ? -1 : text.lastIndexOf("[[", caret - 2);
    const query = start < 0 ? "" : text.slice(start + 2, caret);
    // 見出し（#）、ブロック（^）、別名（|）の指定には候補を出さない
    if (start < 0 || /[[\]|#^]/.test(query)) return this.close();
    const items = this.to.links.suggestLinks(query).slice(0, SUGGEST_LIMIT);
    if (!items.length) return this.close();

    let suggest = this.suggest;
    if (!suggest) {
      const el = this.stage.root.ownerDocument.createElement("div");
      el.className = "mind-sweeper-suggest";
      // 押しても入力欄からフォーカスを外さない
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const item = (e.target as HTMLElement).closest<HTMLElement>(".mind-sweeper-suggest-item");
        if (item) this.accept(field, Number(item.dataset.index));
      });
      this.stage.root.appendChild(el);
      suggest = this.suggest = { el, items, index: 0, start, end: caret };
    }
    suggest.items = items;
    suggest.index = 0;
    suggest.start = start;
    suggest.end = caret;
    this.draw();

    // 「[[」のすぐ下に置く。下に入りきらなければ上に、右に入りきらなければ左へ寄せる
    const { el } = suggest;
    const at = rangeAt(field, start, start + 2).getBoundingClientRect();
    const frame = this.stage.root.getBoundingClientRect();
    const left = Math.max(4, Math.min(at.left - frame.left, frame.width - el.offsetWidth - 4));
    const below = at.bottom - frame.top + 4;
    const top = below + el.offsetHeight > frame.height - 4 ? Math.max(4, at.top - frame.top - el.offsetHeight - 4) : below;
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  private draw(): void {
    const suggest = this.suggest;
    if (!suggest) return;
    const doc = this.stage.root.ownerDocument;
    suggest.el.textContent = "";
    suggest.items.forEach((item, i) => {
      const row = doc.createElement("div");
      row.className = "mind-sweeper-suggest-item" + (i === suggest.index ? " is-selected" : "");
      row.dataset.index = String(i);
      const title = doc.createElement("span");
      title.textContent = item.title;
      row.appendChild(title);
      if (item.note) {
        const note = doc.createElement("span");
        note.className = "mind-sweeper-suggest-note";
        note.textContent = item.note;
        row.appendChild(note);
      }
      suggest.el.appendChild(row);
    });
  }

  move(delta: number): void {
    const suggest = this.suggest;
    if (!suggest) return;
    const count = suggest.items.length;
    suggest.index = (suggest.index + delta + count) % count;
    this.draw();
  }

  /** 候補を選んだ。「[[」からカーソルまで（すぐ後ろに「]]」があればそれも）を、リンクに置き換える。 */
  private accept(field: HTMLElement, index: number): void {
    const suggest = this.suggest;
    const item = suggest?.items[index];
    if (!suggest || !item) return;
    const text = field.textContent ?? "";
    const end = text.startsWith("]]", suggest.end) ? suggest.end + 2 : suggest.end;
    const range = rangeAt(field, suggest.start, end);
    this.close();
    const selection = this.stage.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    // execCommand は入力欄の Undo 履歴に残る。使えない環境では直接書き換える
    if (!execInsert(field.ownerDocument, item.insert)) {
      range.deleteContents();
      range.insertNode(field.ownerDocument.createTextNode(item.insert));
      selection?.collapseToEnd();
    }
    this.close();
  }

  close(): void {
    this.suggest?.el.remove();
    this.suggest = null;
  }
}
