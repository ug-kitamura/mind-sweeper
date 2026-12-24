import type { StringKey } from "./i18n";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";
import { shield } from "./dom";

export interface SearchHost {
  t(key: StringKey): string;
  onQuery(query: string): void;
  /** 次（1）か前（-1）の一致へ。 */
  onStep(dir: 1 | -1): void;
  onClose(): void;
  /** 欄の中で押されたキー。処理したら true。 */
  onKey(e: KeyboardEvent): boolean;
}

/** マップの上部の中央に出す、検索の欄。 */
export class SearchBar {
  readonly el: HTMLElement;
  readonly input: HTMLInputElement;
  private countEl: HTMLElement;
  private shown = false;

  constructor(parent: HTMLElement, host: SearchHost) {
    const doc = parent.ownerDocument;
    this.el = doc.createElement("div");
    this.el.className = "mind-sweeper-ui mind-sweeper-search";
    this.el.hidden = true;
    shield(this.el, false);

    const glass = doc.createElement("span");
    glass.className = "mind-sweeper-search-glass";
    setSvg(glass, lineIcon(TOOL_SVG.search));

    this.input = doc.createElement("input");
    this.input.type = "text";
    this.input.className = "mind-sweeper-search-input";
    this.input.placeholder = host.t("search");
    this.input.spellcheck = false;
    this.input.addEventListener("input", () => host.onQuery(this.input.value));
    this.input.addEventListener("keydown", (e) => {
      // マップのキー操作にはしない
      e.stopPropagation();
      host.onKey(e);
    });

    this.countEl = doc.createElement("span");
    this.countEl.className = "mind-sweeper-search-count";

    const button = (key: string, svg: string, label: StringKey, run: () => void): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "mind-sweeper-search-button";
      b.tabIndex = -1;
      b.dataset.key = key;
      b.setAttribute("aria-label", host.t(label));
      setSvg(b, lineIcon(svg));
      // 押しても、入力欄からフォーカスを動かさない
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
      });
      return b;
    };
    this.el.append(
      glass,
      this.input,
      this.countEl,
      button("prev", TOOL_SVG.up, "searchPrev", () => host.onStep(-1)),
      button("next", TOOL_SVG.down, "searchNext", () => host.onStep(1)),
      button("close", TOOL_SVG.x, "searchClose", () => host.onClose()),
    );
    parent.appendChild(this.el);
  }

  get isOpen(): boolean {
    return this.shown;
  }

  get query(): string {
    return this.shown ? this.input.value : "";
  }

  /** 欄を出して、入力欄にフォーカスを置く。前の文字が残っていれば、全部を選ぶ。 */
  open(): void {
    this.shown = true;
    this.el.hidden = false;
    this.input.focus({ preventScroll: true });
    this.input.select();
  }

  close(): void {
    this.shown = false;
    this.el.hidden = true;
  }

  /** 件数の表示。none は、文字を打ったのに一致が無いとき。 */
  setCount(text: string, none: boolean): void {
    this.countEl.textContent = text;
    this.el.classList.toggle("is-none", none);
  }

  destroy(): void {
    this.el.remove();
  }
}
