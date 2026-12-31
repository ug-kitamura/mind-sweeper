// Importing files and links: drag and drop, adding to a node, inserting into the input field.
import type { ReadonlyNode } from "../../domain/tree";
import type { FilePort } from "../ports/host";
import type { CommandsPort, DropPort, InputPort, RangePort } from "../ports/parts";
import { DropTarget, DropZone, fileDropTarget, labelHit, pointerZone } from "../rules/carry";
import { POINTERS } from "../rules/pointer";
import type { Stage } from "../stage";
import { carriedFiles } from "../widgets/dom";

type Needs = {
  input: Pick<InputPort, "editing" | "focus">;
  range: Pick<RangePort, "insertText">;
  commands: Pick<CommandsPort, "pasteText" | "clearPicked">;
  files: FilePort;
};

export class FileDrop implements DropPort {
  /** The place a drop would go to, while files are being dragged over the map. */
  private target: DropTarget | null = null;
  /** The label of the outside that chooses the place by touch, while it is over the map. */
  private label: HTMLElement | null = null;
  /** Where the pointer was at the last event over the map. */
  private last: { x: number; y: number } | null = null;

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

  /** While presenting nothing is taken, and on a phone or a tablet nothing from outside Obsidian. */
  private refuses(inside: boolean): boolean {
    return this.stage.editor.readOnly || (!inside && this.stage.profile.acceptsDrops !== "all");
  }

  /**
   * Tells the browser whether the files under the pointer are taken. It asks on `dragenter`, for every element the files come onto, and
   * then on `dragover`; where the first is not answered the pointer shows "not allowed" until the second.
   */
  accept(e: DragEvent): boolean {
    if (this.stage.destroyed || !e.dataTransfer) return false;
    // Check files dragged from inside Obsidian first. If neither, do not accept
    const inside = this.draggedLinks(e).length > 0;
    if (!inside && !Array.from(e.dataTransfer.types).includes("Files")) return false;
    e.preventDefault();
    const taken = !this.refuses(inside);
    if (!taken) e.dataTransfer.dropEffect = "none";
    // For a drag inside Obsidian, leave the effect to what the source decided (a mismatch would prevent the drop)
    else if (!inside) e.dataTransfer.dropEffect = "copy";
    return taken;
  }

  /** Changes the color of the node to drop on while files are being dragged. */
  dragOver(e: DragEvent): void {
    if (!this.accept(e)) return;
    const hit = this.to.input.editing ? null : this.hit(e);
    this.mark(hit && fileDropTarget(hit.on, hit.zone));
    // From here on the label shows the color of the node under it
    if (this.label) this.label.classList.add("mind-sweeper-file-label");
    this.last = { x: e.clientX, y: e.clientY };
  }

  /** The files left the map, or it takes none any more. */
  leave(): void {
    this.mark(null);
    this.label?.classList.remove("mind-sweeper-file-label");
    this.label = null;
  }

  /**
   * The half of a node the files are on. null when they are on none. As when a node is carried, the pointer chooses on desktop, and by
   * touch the label above the finger does (the one of the outside here), because the finger hides what is under it.
   */
  private hit(e: DragEvent): { on: ReadonlyNode; zone: DropZone } | null {
    this.label = POINTERS[this.stage.profile.touch ? "touch" : "mouse"].dropBy === "label" ? this.to.files.draggedLabel() : null;
    if (this.label && this.last) {
      // The outside moves its label after this event, so the frame is still the one of the event before
      const [dx, dy] = [e.clientX - this.last.x, e.clientY - this.last.y];
      const { left, top, right, bottom } = this.label.getBoundingClientRect();
      const found = labelHit({ left: left + dx, top: top + dy, right: right + dx, bottom: bottom + dy }, this.stage.frames());
      const on = found && this.stage.editor.node(found.on);
      return found && on ? { on, zone: found.zone } : null;
    }
    const on = this.stage.nodeFrom(e.target);
    const box = on && this.stage.views.get(on.id)?.el.getBoundingClientRect();
    return on && box ? { on, zone: pointerZone(e.clientX, box) } : null;
  }

  private mark(target: DropTarget | null): void {
    if (this.target?.id === target?.id && this.target?.zone === target?.zone) return;
    if (this.target) this.stage.views.get(this.target.id)?.el.classList.remove("mind-sweeper-drop-before", "mind-sweeper-drop-child");
    this.target = target;
    if (target) this.stage.views.get(target.id)?.el.classList.add("mind-sweeper-drop-" + target.zone);
  }

  /**
   * Files were dropped. On the right half of a node they become its last children, on the left half they go just above it; on empty space
   * they become children of the selected node. While editing, they go in at the caret.
   */
  drop(e: DragEvent): void {
    if (this.stage.destroyed || !e.dataTransfer) return;
    // Vault files dragged from inside Obsidian are referenced as they are, without copying
    const links = this.draggedLinks(e);
    if (!links.length && !Array.from(e.dataTransfer.types).includes("Files")) return;
    // Do not let the browser or Obsidian open it
    e.preventDefault();
    e.stopPropagation();
    const hit = this.to.input.editing ? null : this.hit(e);
    this.leave();
    this.last = null;
    if (this.refuses(links.length > 0)) return;
    const files = links.length ? [] : carriedFiles(e.dataTransfer);
    if (this.to.input.editing) {
      if (links.length) this.insertLinks(links);
      else void this.insertFiles(files, false);
      return;
    }
    if (!links.length && !files.length) return;
    this.to.input.focus();
    const target = hit ? fileDropTarget(hit.on, hit.zone) : fileDropTarget(this.stage.editor.selected, "child");
    if (!target) return;
    if (links.length) this.addLinks(links, target);
    else void this.addTo(files, target, false);
  }

  /** Pasted files: added as the last children of the node. */
  async addFiles(files: File[], node: ReadonlyNode = this.stage.editor.selected, pasted = false): Promise<void> {
    const target = fileDropTarget(node, "child");
    if (target) await this.addTo(files, target, pasted);
  }

  /**
   * Adds the imported files at the target, each as a one-line node that refers to the file (one node per file).
   * Images and videos become embeds, others links (the outside builds the text).
   */
  private async addTo(files: File[], target: DropTarget, pasted: boolean): Promise<void> {
    if (files.length) this.addLinks(await this.to.files.importFiles(files, pasted), target);
  }

  /** Adds the texts that refer to files (embeds or links) at the target, one node each. Nothing happens when the node is gone or takes none any more (importing takes time). */
  private addLinks(texts: string[], { id, zone }: DropTarget): void {
    const node = this.stage.editor.node(id);
    if (this.stage.destroyed || !texts.length || !node || !fileDropTarget(node, zone)) return;
    this.to.commands.clearPicked();
    this.to.commands.pasteText(texts.join("\n"), node, zone);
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
