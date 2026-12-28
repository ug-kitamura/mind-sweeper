// Clipboard: copy, cut, paste. From the keys they come as the browser's events; from the menu the clipboard is read and written here.
import type { ReadonlyNode } from "../../domain/tree";
import type { ClipboardPort, CommandsPort, DropPort, InputPort, LayoutPort, MessagesPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { carriedFiles } from "../widgets/dom";

type Needs = {
  layout: Pick<LayoutPort, "show">;
  input: Pick<InputPort, "editing">;
  drop: DropPort;
  commands: Pick<CommandsPort, "selection" | "copyText" | "cutText" | "pasteText">;
  messages: MessagesPort;
  t: Translate;
};

export class Clipboard implements ClipboardPort {
  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /** The result is the same as Ctrl+C / Ctrl+X. The nodes of a cut are removed only after the text is on the clipboard. */
  async copySelection(cut: boolean): Promise<void> {
    const text = this.to.commands.copyText();
    if (!text) return;
    try {
      // The clipboard is per window
      await this.stage.win.navigator.clipboard.writeText(text);
    } catch {
      return this.failed();
    }
    if (cut) this.to.commands.cutText();
  }

  /** The result is the same as Ctrl+V with that node selected. */
  async pasteInto(node: ReadonlyNode): Promise<void> {
    let text: string;
    try {
      text = await this.stage.win.navigator.clipboard.readText();
    } catch {
      return this.failed();
    }
    this.to.commands.pasteText(text, node);
  }

  private failed(): void {
    this.to.messages.show(this.to.t("clipboardFailed"));
  }

  copy(e: ClipboardEvent, cut: boolean): void {
    // While editing, leave it as an operation on the input field's text
    if (this.to.input.editing || this.stage.destroyed || !e.clipboardData) return;
    if (this.stage.editor.readOnly) return void e.preventDefault();
    const nodes = this.to.commands.selection();
    e.preventDefault();
    if (cut && nodes.some((n) => !n.parent)) return; // The root cannot be cut
    const text = this.to.commands.copyText(nodes);
    if (!text) return;
    e.clipboardData.setData("text/plain", text);
    if (cut && this.stage.editor.remove(nodes)) this.to.layout.show(this.stage.editor.selectedId);
  }

  paste(e: ClipboardEvent): void {
    if (this.stage.destroyed || !e.clipboardData) return;
    if (this.stage.editor.readOnly) return void e.preventDefault();
    // If there are files, use them before text
    const files = carriedFiles(e.clipboardData);
    if (this.to.input.editing) {
      // While editing, insert the embed or link text at the caret
      if (!files.length || e.target !== this.to.input.editing.field) return;
      e.preventDefault();
      void this.to.drop.insertFiles(files, true);
      return;
    }
    e.preventDefault();
    this.stage.editor.clearPicked();
    if (files.length) void this.to.drop.addFiles(files, this.stage.editor.selected, true);
    else this.to.commands.pasteText(e.clipboardData.getData("text/plain"));
  }
}
