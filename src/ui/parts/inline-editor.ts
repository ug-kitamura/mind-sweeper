// Input fields: the one-line field (headings, list items, text, the root) and the multi-line field (code, quotes, tables, comments).
// Typing the marker of a block in the one-line field opens the multi-line field in its place, and deleting it goes back.
// What gets written back is decided by the editor (finishLine, finishBlock). This part shows the field, takes keys and cleans up.
import { OpenedBlock, commentInner, linePrefix, openBlock } from "../../domain/markdown";
import { pathOf } from "../../domain/navigation";
import { ReadonlyNode, isListItem, isMultiline, isVerbatim } from "../../domain/tree";
import type { InputSession } from "../../editor/access";
import type { PendingInput } from "../../editor/editor";
import type { NotePort } from "../ports/host";
import type {
  BusyPort, CommandsPort, Editing, InputPort, KeysPort, LayoutPort, MapButtonsPort, MapPort, MessagesPort, RangePort, SuggestPort, ViewportPort,
} from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { NodeView, Stage } from "../stage";
import { carriedFiles } from "../widgets/dom";
import { caretOffset, execInsert, indentLines, insertText, isImeKey, keepRangeOnRightPress, rangeAt } from "../widgets/text-field";

type Needs = {
  map: MapPort;
  busy: Pick<BusyPort, "flush">;
  layout: Pick<LayoutPort, "show" | "schedule">;
  viewport: Pick<ViewportPort, "scale">;
  range: Pick<RangePort, "holding" | "release">;
  suggest: SuggestPort;
  keys: Pick<KeysPort, "fieldKey">;
  commands: Pick<CommandsPort, "addChild">;
  buttons: MapButtonsPort;
  messages: MessagesPort;
  note: NotePort;
  t: Translate;
};

export class InlineEditor implements InputPort {
  editing: Editing | null = null;
  /** Commits the open input field as Enter does (for the "Edit" button on a phone or a tablet). */
  private commitOpen: (() => void) | null = null;
  /** Breaks the line at the caret of the open multi-line field. */
  private breakLine: (() => void) | null = null;

  constructor(
    private stage: Stage,
    /** The entry points of an input: this part owns the field, so what is typed goes to the editor from here and not through the commands part. */
    private session: InputSession,
    private to: Needs,
  ) {}

  focus(): void {
    if (!this.editing) this.stage.root.focus({ preventScroll: true });
  }

  commit(): void {
    this.commitOpen?.();
  }

  /** The input in progress. Set aside when the same file is changed outside, to continue on the same node after the reload. */
  capture(): { path: number[]; kind: "title" | "block"; multiline: boolean; text: string } | null {
    const ed = this.editing;
    const node = ed && this.stage.editor.node(ed.id);
    if (!ed || !node || this.stage.editor.hasDraft) return null;
    const text = ed.kind === "title" ? (ed.field.textContent ?? "") : (ed.field as HTMLTextAreaElement).value;
    return { path: pathOf(node), kind: ed.kind, multiline: isMultiline(node), text };
  }

  /**
   * initial is the field's initial content. For a one-line node, the text placed after the marker (the whole line including the marker if whole is true).
   */
  start(target: ReadonlyNode, kind: "title" | "block", initial?: string, whole = false): void {
    if (this.editing?.id === target.id && this.editing.kind === kind) return;
    // Commit the input of another node, reveal the node if it is inside a fold, and select it
    if (!this.session.prepareEdit(target)) return;
    // The field is opened in the node's element: thousands of nodes that came with it are not waited for
    this.to.busy.flush();
    const node = this.stage.editor.node(target.id);
    const view = this.stage.views.get(target.id);
    if (!node || !view) return;
    if (kind === "title") this.startTitleEdit(node, view, initial, whole);
    else this.startBlockEdit(node, view, initial);
    this.to.buttons.update();
    this.to.layout.show(node.id);
    this.to.layout.schedule();
  }

  /** Opens the other kind of field in the place of the one just closed (`leave`), on the same node. Nothing is handed to the editor in between. */
  private swap(open: () => void): void {
    open();
    this.to.buttons.update();
    this.to.layout.schedule();
  }

  private startTitleEdit(node: ReadonlyNode, view: NodeView, initial?: string, whole = false, at?: number): void {
    const field = view.titleEl;
    view.dispose?.();
    view.dispose = null;
    view.text = null;
    // Show one line with its marker ("## ", "- ", "3. ", "- [ ] "). The marker stays on type-over and on Backspace too
    const shown = linePrefix(node) + node.text;
    field.textContent = whole ? (initial ?? shown) : linePrefix(node) + (initial ?? node.text);
    field.contentEditable = "plaintext-only";
    if (field.contentEditable !== "plaintext-only") field.contentEditable = "true";
    field.classList.add("mind-sweeper-field");
    view.el.classList.add("is-editing");

    let done = false;
    const keepRange = keepRangeOnRightPress;
    /** Closes the field. What was typed is still to be handed to the editor, or to the other field. */
    const leave = () => {
      done = true;
      this.editing = null;
      this.commitOpen = null;
      this.session.endInput(input);
      this.to.range.release();
      this.to.suggest.close();
      field.removeEventListener("mousedown", keepRange);
      field.removeEventListener("keydown", onKey);
      field.removeEventListener("blur", onBlur);
      field.removeEventListener("paste", onPaste);
      field.removeEventListener("input", onInput);
      field.removeEventListener("compositionend", toBlock);
      field.contentEditable = "false";
      field.classList.remove("mind-sweeper-field");
      view.el.classList.remove("is-editing");
    };
    // explicit means committed with Enter or Tab. Only then is a marker-only empty node created or emptied
    const finish = (commit: boolean, explicit = false) => {
      if (done) return;
      leave();
      const result = this.session.finishLine(node.id, { shown, text: field.textContent ?? "", commit, explicit });
      if (result.rename !== null) this.to.note.renameRoot(result.rename);
      if (result.failure) this.to.messages.show(this.to.t(result.failure));
      if (node.parent) this.to.layout.show(this.stage.editor.selectedId);
      this.to.map.refresh();
      this.focus();
    };
    // The marker of code, a quote, a table or a comment at the head of the line. A block cannot have children, and the root is the file name
    const opened = (caret?: number): OpenedBlock | null =>
      node.parent && !node.children.length ? openBlock(field.textContent ?? "", isListItem(node) ? linePrefix(node) : "", caret) : null;
    /** Whether the line started with such a marker before the last change. Only a marker that is new there opens the multi-line field. */
    let marked = (initial === undefined || whole) && opened() !== null;
    /** Goes on in the multi-line field if the marker was just typed, or, for a line break, if there is one. Returns whether it did. */
    const toBlock = (e?: Event, lineBreak = false): boolean => {
      if (done || (e as InputEvent | undefined)?.isComposing) return false;
      const caret = caretOffset(this.stage.win, field);
      const block = opened(caret < 0 ? undefined : caret);
      const open = block !== null && (lineBreak || !marked);
      marked = block !== null;
      if (!open) return false;
      leave();
      this.swap(() => this.startBlockEdit(node, view, block.text, block));
      return true;
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (isImeKey(e)) return; // Ignore the Enter that confirms an IME conversion
      if (this.to.keys.fieldKey(e)) return;
      if (this.to.suggest.isOpen) {
        // While suggestions are showing, up and down choose, Enter or Tab inserts, and Esc closes just the suggestions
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
      if (e.key === "Enter" && (e.altKey || e.shiftKey) && !e.ctrlKey && !e.metaKey && toBlock(undefined, true)) {
        // A line break is only possible in the multi-line field
        e.preventDefault();
        this.breakLine?.();
      } else if (e.key === "Enter") {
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
    // While the menu is open, losing focus does not commit
    const onBlur = () => {
      if (!this.to.range.holding) finish(true);
    };
    // Typing "[[" shows link target suggestions. Not on the root (the file name)
    const onInput = (e: Event) => {
      if (!toBlock(e) && node.parent) this.to.suggest.update(field);
    };
    const onPaste = (e: ClipboardEvent) => {
      // Files are imported by the map side (the clipboard part), which inserts the embed or link text
      if (carriedFiles(e.clipboardData).length) return;
      // Paste as one line of plain text
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s*[\r\n]+\s*/g, " ");
      execInsert(field.ownerDocument, text);
    };
    field.addEventListener("keydown", onKey);
    field.addEventListener("blur", onBlur);
    field.addEventListener("paste", onPaste);
    field.addEventListener("input", onInput);
    field.addEventListener("compositionend", toBlock);
    field.addEventListener("mousedown", keepRange);
    const input: PendingInput = { id: node.id, finish: (commit) => finish(commit) };
    // Range marks are not offered on the root or on nodes whose text is only a comment
    this.editing = { id: node.id, kind: "title", field, formats: !!node.parent && node.kind !== "rule" && !commentInner(node.text) };
    this.commitOpen = () => finish(true, true);
    this.session.beginInput(input);

    field.focus({ preventScroll: true });
    // The caret goes at the end. When the text is only a comment, at the end of the content (before the closing marker)
    let range = field.ownerDocument.createRange();
    const inner = initial === undefined && node.parent ? commentInner(node.text) : null;
    if (inner && field.firstChild) {
      range.setStart(field.firstChild, linePrefix(node).length + inner.end);
      range.collapse(true);
    } else if (at !== undefined && field.firstChild) {
      range = rangeAt(field, at, at);
    } else {
      range.selectNodeContents(field);
      range.collapse(false);
    }
    const selection = this.stage.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    // Typing over a selected node can start with the marker itself
    if (initial !== undefined && !whole) toBlock();
  }

  /**
   * Edits code, a quote, a table or a comment as Markdown in a multi-line input field.
   * opened is what a marker typed in the one-line field opened: the node still has its own kind then.
   */
  private startBlockEdit(node: ReadonlyNode, view: NodeView, initial?: string, opened?: OpenedBlock): void {
    /** The marker of the item, dropped while the field holds a block. */
    const itemMarker = isListItem(node) ? linePrefix(node) : "";
    const kind = opened?.kind ?? (isMultiline(node) ? node.kind : (openBlock(initial ?? node.text)?.kind ?? "quote"));
    const area = view.el.createEl("textarea", "mind-sweeper-field mind-sweeper-block-field");
    view.el.insertBefore(area, view.foldEl);
    area.classList.toggle("is-code", kind === "code");
    area.value = initial ?? node.text;
    area.spellcheck = false;
    area.rows = 1;
    view.el.classList.add("is-editing", "is-editing-block");
    // The width follows the longest line, measured with an invisible copy in the same font (upper and lower limits are in CSS)
    const mirror = view.el.createDiv("mind-sweeper-block-mirror");
    mirror.classList.toggle("is-code", kind === "code");
    view.el.insertBefore(mirror, area);
    const resize = () => {
      mirror.textContent = area.value || " ";
      const style = this.stage.win.getComputedStyle(area);
      const extra = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
      // Add about one character of room for the caret
      area.style.width = Math.ceil(mirror.getBoundingClientRect().width / this.to.viewport.scale + extra + parseFloat(style.fontSize)) + "px";
      // Clear the height first and measure the content's height again
      area.style.removeProperty("height");
      area.style.height = area.scrollHeight + 2 + "px";
    };

    const enterBreaks = this.stage.profile.enterInMultiline === "newline";
    let done = false;
    /** Closes the field and returns what it held. That is still to be handed to the editor, or to the other field. */
    const leave = (): string => {
      done = true;
      this.editing = null;
      this.commitOpen = null;
      this.breakLine = null;
      this.session.endInput(input);
      this.to.range.release();
      area.removeEventListener("blur", onBlur);
      const text = area.value;
      area.remove();
      mirror.remove();
      view.el.classList.remove("is-editing", "is-editing-block");
      return text;
    };
    const finish = (commit: boolean, explicit = false) => {
      if (done) return;
      const { failure } = this.session.finishBlock(node.id, { text: leave(), commit, explicit });
      if (failure) this.to.messages.show(this.to.t(failure));
      this.to.map.refresh();
      this.focus();
    };
    const onBlur = () => {
      if (!this.to.range.holding) finish(true);
    };
    /** A line break inside the node. */
    const breakLine = () => {
      insertText(area, area.selectionStart, area.selectionEnd, "\n");
      resize();
    };
    // The marker typed by mistake was deleted: one ordinary line goes back to the one-line field
    const toTitle = (e: Event) => {
      if (done || isMultiline(node) || (e as InputEvent).isComposing || area.value.includes("\n") || openBlock(area.value)) return;
      const caret = itemMarker.length + area.selectionEnd;
      const line = itemMarker + leave();
      this.swap(() => this.startTitleEdit(node, view, line, true, caret));
    };
    area.addEventListener("blur", onBlur);
    area.addEventListener("input", resize);
    area.addEventListener("input", toTitle);
    area.addEventListener("compositionend", toTitle);
    area.addEventListener("mousedown", keepRangeOnRightPress);
    area.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (isImeKey(e)) return;
      if (this.to.keys.fieldKey(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Enter" && (e.altKey || e.shiftKey || enterBreaks) && !e.ctrlKey && !e.metaKey) {
        // Alt+Enter (and Shift+Enter) is a line break inside the node. Where the device says so plain Enter is too,
        // and the "Edit" button commits
        e.preventDefault();
        breakLine();
      } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        finish(true, true);
      } else if (e.key === "Tab") {
        e.preventDefault();
        indentLines(area, e.shiftKey);
        resize();
      }
    });
    const input: PendingInput = { id: node.id, finish: (commit) => finish(commit) };
    this.editing = { id: node.id, kind: "block", field: area, formats: !isVerbatim({ kind }) };
    this.commitOpen = () => finish(true, true);
    this.breakLine = breakLine;
    this.session.beginInput(input);

    area.focus({ preventScroll: true });
    // The caret goes at the end. For a comment, at the end of the content (before the closing marker)
    const caret = opened?.caret ?? (initial === undefined ? commentInner(area.value)?.end : undefined) ?? area.value.length;
    area.setSelectionRange(caret, caret);
    resize();
  }
}
