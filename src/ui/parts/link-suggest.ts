// Suggestions for "[[". Typing "[[" in the input field shows link target suggestions.
import type { LinkPort, LinkSuggestion } from "../ports/host";
import type { SuggestPort, ViewportPort } from "../ports/parts";
import type { Stage } from "../stage";
import { shield } from "../widgets/dom";
import { caretOffset, execInsert, rangeAt } from "../widgets/text-field";

type Needs = { links: LinkPort; viewport: Pick<ViewportPort, "visibleHeight"> };

/** The space (px) between the list and the text being typed, and between the list and the edges of the map. */
const GAP = 4;

interface Suggest {
  el: HTMLElement;
  field: HTMLElement;
  items: LinkSuggestion[];
  index: number;
  /** The position of "[[" and of the caret (in characters from the start of the field's text). */
  start: number;
  end: number;
  /** Where the mouse was last seen over the list. null before the first time. */
  mouse: { x: number; y: number } | null;
}

export class LinkSuggest implements SuggestPort {
  /** The list of "[[" suggestions. null when not showing. */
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

  /** If there is an unclosed "[[" before the caret, shows suggestions matching the text after it. Otherwise closes. */
  update(field: HTMLElement): void {
    const caret = caretOffset(this.stage.win, field);
    const text = field.textContent ?? "";
    const start = caret < 2 ? -1 : text.lastIndexOf("[[", caret - 2);
    const query = start < 0 ? "" : text.slice(start + 2, caret);
    // No suggestions for heading (#), block (^) or alias (|) parts
    if (start < 0 || /[[\]|#^]/.test(query)) return this.close();
    const items = this.to.links.suggestLinks(query);
    if (!items.length) return this.close();

    let suggest = this.suggest;
    if (!suggest) {
      const el = this.stage.root.ownerDocument.createElement("div");
      el.className = "mind-sweeper-suggest";
      // The wheel over the list scrolls the list and not the map, and a finger held on it asks for no menu
      shield(el, false);
      // Pressing does not take focus away from the input field
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const item = (e.target as HTMLElement).closest<HTMLElement>(".mind-sweeper-suggest-item");
        if (item && e.button === 0) this.accept(field, Number(item.dataset.index));
      });
      el.addEventListener("pointermove", (e) => this.hover(e));
      this.stage.root.appendChild(el);
      suggest = this.suggest = { el, field, items, index: 0, start, end: caret, mouse: null };
    }
    suggest.items = items;
    suggest.index = 0;
    suggest.start = start;
    suggest.end = caret;
    this.draw();
    this.place();
    suggest.el.scrollTop = 0;
  }

  /**
   * Below the text from the "[[" to the caret (it can run over several lines) if the whole list fits there, else above it if it fits
   * there, else on the side with more room, as high as that room. Shifted left if it does not fit on the right.
   * The stylesheet limits the height to five rows; here it only becomes less.
   */
  place(): void {
    const suggest = this.suggest;
    if (!suggest) return;
    const { el, field, start, end } = suggest;
    const scrolled = el.scrollTop;
    // The height without the limit set last time is measured
    el.style.removeProperty("max-height");
    const { offsetWidth: width, offsetHeight: height } = el;
    const frame = this.stage.root.getBoundingClientRect();
    const left = rangeAt(field, start, start + 2).getBoundingClientRect().left - frame.left;
    const typed = rangeAt(field, start, end).getBoundingClientRect();
    const above = typed.top - frame.top - GAP;
    const below = typed.bottom - frame.top + GAP;
    const roomAbove = above - GAP;
    const roomBelow = this.to.viewport.visibleHeight() - GAP - below;
    const under = height <= roomBelow || (height > roomAbove && roomBelow >= roomAbove);
    const shown = Math.min(height, Math.max(0, Math.floor(under ? roomBelow : roomAbove)));
    if (shown < height) el.style.maxHeight = shown + "px";
    // The browser scrolls the root itself when the caret would leave the pane, and the list is placed from the scrolled origin
    const { scrollLeft, scrollTop } = this.stage.root;
    el.style.left = scrollLeft + Math.max(GAP, Math.min(left, frame.width - width - GAP)) + "px";
    el.style.top = scrollTop + (under ? below : above - shown) + "px";
    el.scrollTop = scrolled;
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
      const text = doc.createElement("span");
      text.className = "mind-sweeper-suggest-text";
      row.appendChild(text);
      const title = doc.createElement("span");
      title.textContent = item.title;
      text.appendChild(title);
      if (item.note) {
        const note = doc.createElement("span");
        note.className = "mind-sweeper-suggest-note";
        note.textContent = item.note;
        text.appendChild(note);
      }
      if (item.label) {
        const label = doc.createElement("span");
        label.className = "mind-sweeper-suggest-label";
        label.textContent = item.label;
        row.appendChild(label);
      }
      suggest.el.appendChild(row);
    });
  }

  move(delta: number): void {
    const suggest = this.suggest;
    if (!suggest) return;
    const count = suggest.items.length;
    const row = this.mark((suggest.index + delta + count) % count);
    if (!row) return;
    // The list is scrolled only as far as the chosen row needs, with the air there is above the first row.
    // `scrollIntoView` is not used: it can scroll the map's own elements too
    const { el } = suggest;
    const air = (el.firstElementChild as HTMLElement).offsetTop;
    const top = row.offsetTop - air;
    const bottom = row.offsetTop + row.offsetHeight + air;
    if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    if (top < el.scrollTop) el.scrollTop = top;
  }

  /**
   * The mouse moved over the list: the row under it is chosen. The browser also reports a move when rows scroll or change under a mouse
   * that stands still; that chooses nothing. Nor does a finger, which only scrolls.
   */
  private hover(e: PointerEvent): void {
    const suggest = this.suggest;
    if (!suggest || e.pointerType !== "mouse") return;
    const { mouse } = suggest;
    suggest.mouse = { x: e.clientX, y: e.clientY };
    if (!mouse || (mouse.x === e.clientX && mouse.y === e.clientY)) return;
    const row = (e.target as HTMLElement).closest<HTMLElement>(".mind-sweeper-suggest-item");
    if (row) this.mark(Number(row.dataset.index));
  }

  /** Makes another row the chosen one and returns it. The rows stay as they are. */
  private mark(index: number): HTMLElement | null {
    const suggest = this.suggest;
    if (!suggest) return null;
    const rows = suggest.el.children;
    rows[suggest.index]?.classList.remove("is-selected");
    suggest.index = index;
    const row = rows[index] as HTMLElement;
    row.classList.add("is-selected");
    return row;
  }

  /** A suggestion was chosen. Replaces from "[[" to the caret (and a "]]" right after it, if any) with the link. */
  private accept(field: HTMLElement, index: number): void {
    const suggest = this.suggest;
    const item = suggest?.items[index];
    if (!suggest || !item) return;
    const insert = item.insert();
    const text = field.textContent ?? "";
    const end = text.startsWith("]]", suggest.end) ? suggest.end + 2 : suggest.end;
    // An embed brings its own "!", so one typed before the "[[" is replaced too. Before a link it stays
    const start = insert.startsWith("!") && text[suggest.start - 1] === "!" ? suggest.start - 1 : suggest.start;
    const range = rangeAt(field, start, end);
    this.close();
    const selection = this.stage.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    // execCommand stays in the field's undo history. Where it is unavailable, rewrite directly
    if (!execInsert(field.ownerDocument, insert)) {
      range.deleteContents();
      range.insertNode(field.ownerDocument.createTextNode(insert));
      selection?.collapseToEnd();
    }
    this.close();
  }

  close(): void {
    this.suggest?.el.remove();
    this.suggest = null;
  }
}
