// The range and marks of the input field: reading, reselecting and rewriting the selected range. The input field's menu.
import { RangeMark, parseLine, toggleMarkRange } from "../../domain/markdown";
import type { EditAction, MenuPort } from "../ports/host";
import type { InputPort, RangePort } from "../ports/parts";
import type { Stage } from "../stage";
import { execDelete, execInsert, insertText, rangeAt } from "../widgets/text-field";

type Needs = {
  input: Pick<InputPort, "editing">;
  menus: Pick<MenuPort, "showEditMenu">;
};

export class FieldRange implements RangePort {
  /** The input field's range while the menu of the input field being edited is open. During this, losing focus does not commit. */
  private editHold: { start: number; end: number } | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  get holding(): boolean {
    return this.editHold !== null;
  }

  release(): void {
    this.editHold = null;
  }

  /** The input field's text and the selected range (in characters from the start of the text). */
  private fieldRange(): { text: string; start: number; end: number } | null {
    const ed = this.to.input.editing;
    if (!ed) return null;
    if (ed.kind === "block") {
      const area = ed.field as HTMLTextAreaElement;
      return { text: area.value, start: area.selectionStart, end: area.selectionEnd };
    }
    const text = ed.field.textContent ?? "";
    const selection = this.stage.win.getSelection();
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !ed.field.contains(range.startContainer) || !ed.field.contains(range.endContainer)) {
      return { text, start: text.length, end: text.length };
    }
    const before = ed.field.ownerDocument.createRange();
    before.selectNodeContents(ed.field);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return { text, start, end: start + range.toString().length };
  }

  setFieldRange(start: number, end: number): void {
    const ed = this.to.input.editing;
    if (!ed) return;
    if (ed.kind === "block") {
      (ed.field as HTMLTextAreaElement).setSelectionRange(start, end);
      return;
    }
    const selection = this.stage.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(rangeAt(ed.field, start, end));
  }

  /** Sets the input field's text to next and selects from start to end. Only the changed part is retyped, so it stays in the field's undo history. */
  private replaceField(next: string, start: number, end: number): void {
    const ed = this.to.input.editing;
    const cur = this.fieldRange();
    if (!ed || !cur) return;
    const old = cur.text;
    let head = 0;
    while (head < old.length && head < next.length && old[head] === next[head]) head++;
    let tail = 0;
    while (tail < old.length - head && tail < next.length - head && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
    const insert = next.slice(head, next.length - tail);
    if (ed.kind === "block") {
      insertText(ed.field as HTMLTextAreaElement, head, old.length - tail, insert);
      ed.field.dispatchEvent(new this.stage.win.Event("input"));
    } else if (old !== next) {
      this.setFieldRange(head, old.length - tail);
      const doc = ed.field.ownerDocument;
      const ok = insert === "" ? execDelete(doc) : execInsert(doc, insert);
      if (!ok || (ed.field.textContent ?? "") !== next) ed.field.textContent = next;
    }
    this.setFieldRange(start, end);
  }

  /** In a one-line input field, the position after the leading marker ("- ", "## " and so on). Mark markers never go before it. */
  private fieldTextStart(text: string): number {
    const ed = this.to.input.editing;
    const node = ed && this.stage.editor.node(ed.id);
    if (!ed || ed.kind !== "title" || !node?.parent) return 0;
    const line = parseLine(text);
    return text.endsWith(line.text) ? text.length - line.text.length : 0;
  }

  /** An operation on the input field being edited. While the menu is open, it acts on the range from before it opened. */
  private editAction(action: EditAction): void {
    const ed = this.to.input.editing;
    if (!ed) return;
    const hold = this.editHold;
    if (ed.field.ownerDocument.activeElement !== ed.field) ed.field.focus({ preventScroll: true });
    if (hold) this.setFieldRange(hold.start, hold.end);
    const cur = this.fieldRange();
    if (!cur) return;
    if (action === "selectAll") this.setFieldRange(0, cur.text.length);
    else if (cur.end > cur.start) {
      if (action === "delete") this.replaceField(cur.text.slice(0, cur.start) + cur.text.slice(cur.end), cur.start, cur.start);
      else if (ed.formats) {
        const from = Math.max(cur.start, this.fieldTextStart(cur.text));
        const next = toggleMarkRange(cur.text, from, cur.end, action);
        if (next) this.replaceField(next.text, next.start, next.end);
      }
    }
    const now = this.fieldRange();
    if (this.editHold && now) this.editHold = { start: now.start, end: now.end };
  }

  /** Toggles a mark on the selected range while editing. Does nothing with no range, in code blocks and on the root. */
  formatRange(mark: RangeMark): void {
    if (this.to.input.editing?.formats) this.editAction(mark);
  }

  /** Inserts text at the caret of the input field being edited. In a one-line field, newlines become spaces. */
  insertText(text: string): void {
    const ed = this.to.input.editing;
    if (!ed || !text) return;
    const hold = this.editHold;
    if (ed.field.ownerDocument.activeElement !== ed.field) ed.field.focus({ preventScroll: true });
    if (hold) this.setFieldRange(hold.start, hold.end);
    execInsert(ed.field.ownerDocument, ed.kind === "title" ? text.replace(/\s*[\r\n]+\s*/g, " ") : text);
    const now = this.fieldRange();
    if (this.editHold && now) this.editHold = { start: now.start, end: now.end };
  }

  /** Opens the menu of the input field being edited. While it is open, losing focus does not commit. */
  openEditMenu(at: { x: number; y: number }): void {
    const ed = this.to.input.editing;
    const cur = this.fieldRange();
    if (!ed || !cur) return;
    this.editHold = { start: cur.start, end: cur.end };
    this.to.menus.showEditMenu(
      {
        hasSelection: cur.end > cur.start,
        formats: ed.formats,
        selectedText: cur.text.slice(cur.start, cur.end),
        run: (action) => this.editAction(action),
        insert: (text) => this.insertText(text),
        close: () => {
          const hold = this.editHold;
          this.editHold = null;
          const now = this.to.input.editing;
          if (!hold || !now) return;
          if (now.field.ownerDocument.activeElement !== now.field) now.field.focus({ preventScroll: true });
          this.setFieldRange(hold.start, hold.end);
        },
      },
      at,
    );
  }
}
