// 入力欄の範囲と書式。選んでいる範囲を読む・選び直す・書き換える。入力欄のメニュー。
import { RangeMark, parseLine, toggleMarkRange } from "../../domain/markdown";
import type { EditAction, InputPort, MenuPort, RangePort } from "../ports";
import type { Stage } from "../stage";
import { execDelete, execInsert, insertText, rangeAt } from "../text-field";

type Needs = {
  input: Pick<InputPort, "editing">;
  menus: Pick<MenuPort, "showEditMenu">;
};

export class FieldRange implements RangePort {
  /** 編集中の入力欄のメニューを開いている間の、入力欄の範囲。この間は、フォーカスが外れても確定しない。 */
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

  /** 入力欄の文字と、選んでいる範囲（文字の先頭から数えた文字数）。 */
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

  /** 入力欄の文字を next にして、start から end までを選ぶ。変わった所だけを打ち直すので、入力欄の「元に戻す」に残る。 */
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

  /** 1 行の入力欄で、行頭の記号（「- 」「## 」など）の後ろの位置。書式の記号は、これより前には入れない。 */
  private fieldTextStart(text: string): number {
    const ed = this.to.input.editing;
    const node = ed && this.stage.editor.node(ed.id);
    if (!ed || ed.kind !== "title" || !node?.parent) return 0;
    const line = parseLine(text);
    return text.endsWith(line.text) ? text.length - line.text.length : 0;
  }

  /** 編集中の入力欄への操作。メニューを開いている間は、開く前の範囲を相手にする。 */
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

  /** 編集中に、選んでいる範囲の書式を切り替える。範囲が無いとき、コードブロックとルートでは何もしない。 */
  formatRange(mark: RangeMark): void {
    if (this.to.input.editing?.formats) this.editAction(mark);
  }

  /** 編集中の入力欄の、カーソルの位置に文字を入れる。1 行の入力欄では、改行を空白にする。 */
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

  /** 編集中の入力欄のメニューを開く。開いている間は、フォーカスが外れても確定しない。 */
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
