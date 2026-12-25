// 入力欄。1 行の入力欄（見出し、箇条書き、文、ルート）と、複数行の入力欄（コード、引用、表）。
// 何を書き戻すかの決まりは editor（finishLine、finishBlock）。ここは、欄を出す・キーを受ける・片付ける。
import { commentInner, linePrefix } from "../../domain/markdown";
import { pathOf } from "../../domain/navigation";
import { ReadonlyNode, isVerbatim } from "../../domain/tree";
import type { PendingInput } from "../../editor/editor";
import { carriedFiles } from "../dom";
import type {
  CommandsPort, Editing, InputPort, KeysPort, LayoutPort, MapPort, MessagesPort, NotePort, RangePort, SuggestPort, Translate,
  ViewportPort,
} from "../ports";
import type { NodeView, Stage } from "../stage";
import { execInsert, indentLines, insertText, isImeKey, keepRangeOnRightPress } from "../text-field";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "show" | "schedule">;
  viewport: Pick<ViewportPort, "scale">;
  range: Pick<RangePort, "holding" | "release">;
  suggest: SuggestPort;
  keys: Pick<KeysPort, "fieldKey">;
  commands: Pick<CommandsPort, "addChild">;
  messages: MessagesPort;
  note: NotePort;
  t: Translate;
};

export class InlineEditor implements InputPort {
  editing: Editing | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  focus(): void {
    if (!this.editing) this.stage.root.focus({ preventScroll: true });
  }

  /** 入力中の内容。同じファイルが外で書き換えられたときに、読み直したあと同じノードで続けるために退避する。 */
  capture(): { path: number[]; kind: "title" | "block"; text: string } | null {
    const ed = this.editing;
    const node = ed && this.stage.editor.node(ed.id);
    if (!ed || !node || this.stage.editor.hasDraft) return null;
    const text = ed.kind === "title" ? (ed.field.textContent ?? "") : (ed.field as HTMLTextAreaElement).value;
    return { path: pathOf(node), kind: ed.kind, text };
  }

  /**
   * initial は入力欄の最初の中身。1 行のノードでは、記号の後ろに置く文字（whole が true なら記号も含めた全体）。
   */
  start(target: ReadonlyNode, kind: "title" | "block", initial?: string, whole = false): void {
    if (this.editing?.id === target.id && this.editing.kind === kind) return;
    // ほかのノードの入力を確定し、折りたたまれた中にあれば見せて、選ぶ
    if (!this.stage.editor.prepareEdit(target)) return;
    const node = this.stage.editor.node(target.id);
    const view = this.stage.views.get(target.id);
    if (!node || !view) return;
    if (kind === "title") this.startTitleEdit(node, view, initial, whole);
    else this.startBlockEdit(node, view, initial);
    this.to.layout.show(node.id);
    this.to.layout.schedule();
  }

  private startTitleEdit(node: ReadonlyNode, view: NodeView, initial?: string, whole = false): void {
    const field = view.titleEl;
    view.dispose?.();
    view.dispose = null;
    view.text = null;
    // 記号（「## 」「- 」「3. 」「- [ ] 」）を付けた 1 行を見せる。打ち始めと Backspace でも記号は残す
    const shown = linePrefix(node) + node.text;
    field.textContent = whole ? (initial ?? shown) : linePrefix(node) + (initial ?? node.text);
    field.contentEditable = "plaintext-only";
    if (field.contentEditable !== "plaintext-only") field.contentEditable = "true";
    field.classList.add("mind-sweeper-field");
    view.el.classList.add("is-editing");

    let done = false;
    const keepRange = keepRangeOnRightPress;
    // explicit は、Enter か Tab で確定したとき。記号だけの空のノードは、このときだけ作る・空にする
    const finish = (commit: boolean, explicit = false) => {
      if (done) return;
      done = true;
      this.editing = null;
      this.stage.editor.endInput(input);
      this.to.range.release();
      this.to.suggest.close();
      field.removeEventListener("mousedown", keepRange);
      field.removeEventListener("keydown", onKey);
      field.removeEventListener("blur", onBlur);
      field.removeEventListener("paste", onPaste);
      field.removeEventListener("input", onInput);
      field.contentEditable = "false";
      field.classList.remove("mind-sweeper-field");
      view.el.classList.remove("is-editing");
      const result = this.stage.editor.finishLine(node.id, { shown, text: field.textContent ?? "", commit, explicit });
      if (result.rename !== null) this.to.note.renameRoot(result.rename);
      if (result.failure) this.to.messages.show(this.to.t(result.failure));
      if (node.parent) this.to.layout.show(this.stage.editor.selectedId);
      this.to.map.refresh();
      this.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (isImeKey(e)) return; // 日本語入力の変換確定は無視する
      if (this.to.keys.fieldKey(e)) return;
      if (this.to.suggest.isOpen) {
        // 候補が出ている間は、上下で選び、Enter か Tab で入れ、Esc で候補だけを閉じる
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          this.to.suggest.move(e.key === "ArrowDown" ? 1 : -1);
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          this.to.suggest.acceptCurrent(field);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          this.to.suggest.close();
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") this.to.suggest.close();
      }
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true, true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Tab") {
        e.preventDefault();
        finish(true, true);
        const current = this.stage.editor.node(node.id);
        if (current) this.to.commands.addChild(current);
      }
    };
    // メニューを開いている間は、フォーカスが外れても確定しない
    const onBlur = () => {
      if (!this.to.range.holding) finish(true);
    };
    // 「[[」を打ったら、リンク先の候補を出す。ルート（ファイル名）では出さない
    const onInput = () => {
      if (node.parent) this.to.suggest.update(field);
    };
    const onPaste = (e: ClipboardEvent) => {
      // ファイルは、マップの側（クリップボードの部品）が取り込んで、埋め込みやリンクの文字を入れる
      if (carriedFiles(e.clipboardData).length) return;
      // 書式なしの 1 行として貼り付ける
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s*[\r\n]+\s*/g, " ");
      execInsert(field.ownerDocument, text);
    };
    field.addEventListener("keydown", onKey);
    field.addEventListener("blur", onBlur);
    field.addEventListener("paste", onPaste);
    field.addEventListener("input", onInput);
    field.addEventListener("mousedown", keepRange);
    const input: PendingInput = { id: node.id, finish: (commit) => finish(commit) };
    // ルートと、文字がコメントだけのノードには、範囲の書式を出さない
    this.editing = { id: node.id, kind: "title", field, formats: !!node.parent && node.kind !== "rule" && !commentInner(node.text) };
    this.stage.editor.beginInput(input);

    field.focus({ preventScroll: true });
    // カーソルは末尾に置く。文字がコメントだけのときは、中身の末尾（閉じる記号の手前）
    const range = field.ownerDocument.createRange();
    const inner = initial === undefined && node.parent ? commentInner(node.text) : null;
    if (inner && field.firstChild) {
      range.setStart(field.firstChild, linePrefix(node).length + inner.end);
      range.collapse(true);
    } else {
      range.selectNodeContents(field);
      range.collapse(false);
    }
    const selection = this.stage.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  /** コード・引用・表を、Markdown のまま複数行の入力欄で編集する。 */
  private startBlockEdit(node: ReadonlyNode, view: NodeView, initial?: string): void {
    const area = this.stage.root.ownerDocument.createElement("textarea");
    area.className = "mind-sweeper-field mind-sweeper-block-field";
    area.value = initial ?? node.text;
    area.spellcheck = false;
    area.rows = 1;
    view.el.insertBefore(area, view.foldEl);
    view.el.classList.add("is-editing", "is-editing-block");
    // 幅は、いちばん長い行に合わせる。同じ書体の見えない写しで測る（上限と下限は CSS）
    const mirror = this.stage.root.ownerDocument.createElement("div");
    mirror.className = "mind-sweeper-block-mirror";
    view.el.insertBefore(mirror, area);
    const resize = () => {
      mirror.textContent = area.value || " ";
      const style = this.stage.win.getComputedStyle(area);
      const extra = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
      // カーソルの分として、1 文字ほどの余裕を足す
      area.style.width = Math.ceil(mirror.getBoundingClientRect().width / this.to.viewport.scale + extra + parseFloat(style.fontSize)) + "px";
      // いったん指定を外して、中身の高さを測り直す
      area.style.removeProperty("height");
      area.style.height = area.scrollHeight + 2 + "px";
    };

    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      this.editing = null;
      this.stage.editor.endInput(input);
      this.to.range.release();
      area.removeEventListener("blur", onBlur);
      const text = area.value;
      area.remove();
      mirror.remove();
      view.el.classList.remove("is-editing", "is-editing-block");
      this.stage.editor.finishBlock(node.id, { text, commit });
      this.to.map.refresh();
      this.focus();
    };
    const onBlur = () => {
      if (!this.to.range.holding) finish(true);
    };
    area.addEventListener("blur", onBlur);
    area.addEventListener("input", resize);
    area.addEventListener("mousedown", keepRangeOnRightPress);
    area.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (isImeKey(e)) return;
      if (this.to.keys.fieldKey(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Enter" && (e.altKey || e.shiftKey) && !e.ctrlKey && !e.metaKey) {
        // Alt+Enter（と Shift+Enter）はノードの中での改行
        e.preventDefault();
        insertText(area, area.selectionStart, area.selectionEnd, "\n");
        resize();
      } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Tab") {
        e.preventDefault();
        indentLines(area, e.shiftKey);
        resize();
      }
    });
    const input: PendingInput = { id: node.id, finish };
    this.editing = { id: node.id, kind: "block", field: area, formats: !isVerbatim(node) };
    this.stage.editor.beginInput(input);

    area.focus({ preventScroll: true });
    // カーソルは末尾に置く。コメントは、中身の末尾（閉じる記号の手前）
    const caret = (initial === undefined ? commentInner(area.value)?.end : undefined) ?? area.value.length;
    area.setSelectionRange(caret, caret);
    resize();
  }
}
