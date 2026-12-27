import type { StringKey } from "../rules/i18n";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";
import { shield } from "./dom";

export interface SearchHost {
  t(key: StringKey): string;
  onQuery(query: string): void;
  /** To the next (1) or previous (-1) match. */
  onStep(dir: 1 | -1): void;
  onClose(): void;
  /** A key pressed inside the bar. true if handled. */
  onKey(e: KeyboardEvent): boolean;
}

/** The search bar, shown at the top center of the map. */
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
      // Do not treat it as a map key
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
      // Pressing does not move focus away from the input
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

  /** Shows the bar and focuses its input. If earlier text remains, selects all of it. */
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

  /** The count display. none is when text was typed but nothing matched. */
  setCount(text: string, none: boolean): void {
    this.countEl.textContent = text;
    this.el.classList.toggle("is-none", none);
  }

  destroy(): void {
    this.el.remove();
  }
}
