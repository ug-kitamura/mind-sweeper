// Importing files and links: drag and drop, adding to a node, inserting into the input field.
import { ReadonlyNode, isBlock } from "../../domain/tree";
import type { FilePort } from "../ports/host";
import type { CommandsPort, DropPort, InputPort, RangePort } from "../ports/parts";
import type { Stage } from "../stage";
import { carriedFiles } from "../widgets/dom";

type Needs = {
  input: Pick<InputPort, "editing" | "focus">;
  range: Pick<RangePort, "insertText">;
  commands: Pick<CommandsPort, "pasteText">;
  files: FilePort;
};

export class FileDrop implements DropPort {
  /** The node to drop on, while outside files are being dragged. */
  private fileDropId: number | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * The text to write in a node for the vault files being dragged from inside Obsidian. Empty if there are none.
   * Also empty when the outside cannot be read (it reads something that is not public).
   */
  private draggedLinks(e: DragEvent): string[] {
    try {
      return this.to.files.draggedLinks(e) ?? [];
    } catch {
      return [];
    }
  }

  /** While presenting nothing is taken. Neither on a phone or a tablet, for now (see `No drag and drop on mobile` in the file-import spec). */
  private get closed(): boolean {
    return this.stage.editor.readOnly || this.stage.device !== "desktop";
  }

  /** Changes the color of the node to drop on while files are being dragged. */
  dragOver(e: DragEvent): void {
    if (this.stage.destroyed || !e.dataTransfer) return;
    // Check files dragged from inside Obsidian first. If neither, do not accept
    const inside = this.draggedLinks(e).length > 0;
    if (!inside && !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    if (this.closed) return void (e.dataTransfer.dropEffect = "none");
    // For a drag inside Obsidian, leave the effect to what the source decided (a mismatch would prevent the drop)
    if (!inside) e.dataTransfer.dropEffect = "copy";
    const node = this.to.input.editing ? null : this.stage.nodeFrom(e.target);
    this.setFileDrop(node && !isBlock(node) ? node.id : null);
  }

  setFileDrop(id: number | null): void {
    if (this.fileDropId === id) return;
    if (this.fileDropId !== null) this.stage.views.get(this.fileDropId)?.el.classList.remove("mind-sweeper-drop-child");
    this.fileDropId = id;
    if (id !== null) this.stage.views.get(id)?.el.classList.add("mind-sweeper-drop-child");
  }

  /** Files were dropped. On a node they become its children; on empty space, children of the selected node. While editing, they go in at the caret. */
  drop(e: DragEvent): void {
    if (this.stage.destroyed || !e.dataTransfer) return;
    // Vault files dragged from inside Obsidian are referenced as they are, without copying
    const links = this.draggedLinks(e);
    if (!links.length && !Array.from(e.dataTransfer.types).includes("Files")) return;
    // Do not let the browser or Obsidian open it
    e.preventDefault();
    e.stopPropagation();
    this.setFileDrop(null);
    if (this.closed) return;
    const files = links.length ? [] : carriedFiles(e.dataTransfer);
    if (this.to.input.editing) {
      if (links.length) this.insertLinks(links);
      else void this.insertFiles(files, false);
      return;
    }
    if (!links.length && !files.length) return;
    const node = this.stage.nodeFrom(e.target) ?? this.stage.editor.selected;
    this.to.input.focus();
    if (links.length) this.addLinks(links, node);
    else void this.addFiles(files, node, false);
  }

  /**
   * Adds the imported files as the last children of the node, each as a one-line node that refers to the file (one node per file).
   * Images and videos become embeds, others links (the outside builds the text).
   * When the target is code, a quote or a table, nothing happens (no file is copied either).
   */
  async addFiles(files: File[], node: ReadonlyNode = this.stage.editor.selected, pasted = false): Promise<void> {
    const target = this.stage.editor.node(node.id);
    if (!files.length || !target || isBlock(target)) return;
    this.addLinks(await this.to.files.importFiles(files, pasted), target);
  }

  /** Adds the texts that refer to files (embeds or links) as the last children of the node, one node each. Nothing happens when the target is code, a quote or a table. */
  addLinks(texts: string[], node: ReadonlyNode = this.stage.editor.selected): void {
    const target = this.stage.editor.node(node.id);
    if (this.stage.destroyed || !texts.length || !target || isBlock(target)) return;
    this.stage.editor.clearPicked();
    this.to.commands.pasteText(texts.join("\n"), target);
  }

  /** Inserts the embed or link text of the imported files at the caret of the input field being edited. Not into the root (the file name). */
  async insertFiles(files: File[], pasted: boolean): Promise<void> {
    const ed = this.to.input.editing;
    if (!ed || !files.length || !this.stage.editor.node(ed.id)?.parent) return;
    const texts = await this.to.files.importFiles(files, pasted);
    if (this.to.input.editing === ed) this.insertLinks(texts);
  }

  /** Inserts the texts that refer to files, separated by spaces, at the caret of the input field being edited. Not into the root (the file name). */
  private insertLinks(texts: string[]): void {
    const ed = this.to.input.editing;
    if (ed && texts.length && this.stage.editor.node(ed.id)?.parent) this.to.range.insertText(texts.join(" "));
  }
}
