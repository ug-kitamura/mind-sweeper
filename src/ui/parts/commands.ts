// Commands from the screen: the editor's commands plus the screen's follow-up (bring into view, start input, notify).
// Keys, the pointer, menus, the panel and Obsidian commands all call the same commands.
import type { Mark } from "../../domain/markdown";
import { Direction, nearestChild, verticalNeighbour } from "../../domain/navigation";
import { ReadonlyNode, Zone, isMultiline } from "../../domain/tree";
import type { Failure } from "../../editor/editor";
import type { CommandsPort, InputPort, LayoutPort, MapPort, MessagesPort, NodesPort, Translate, ViewportPort } from "../ports";
import type { Stage } from "../stage";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "show" | "centerOn" | "schedule" | "requestFit">;
  viewport: Pick<ViewportPort, "panBy" | "fitOnLayout">;
  nodes: Pick<NodesPort, "isLong" | "isOpen" | "expand" | "toggleExpanded">;
  input: Pick<InputPort, "start">;
  messages: MessagesPort;
  t: Translate;
};

/** How far the view scrolls when an arrow key reaches the edge. */
const PAN_STEP = 24;
/** The longest "Expand all" waits for the unfolded nodes to be rendered before it places and fits them. */
const EXPAND_RENDER_WAIT_MS = 300;

export class Commands implements CommandsPort {
  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /** Selects just that node. */
  select(node: ReadonlyNode, reveal = false): void {
    this.stage.editor.select([node.id]);
    if (reveal) {
      this.to.layout.show(node.id);
      this.to.layout.schedule();
    }
  }

  addChild(parent: ReadonlyNode = this.stage.editor.selected): void {
    this.startDraft(this.stage.editor.addChild(parent));
  }

  addSibling(node: ReadonlyNode = this.stage.editor.selected, before = false): void {
    this.startDraft(this.stage.editor.addSibling(node, before));
  }

  /** Starts typing the title in the empty node just added. Reports when it could not be placed. */
  private startDraft(added: { id: number | null; failure: Failure | null }): void {
    if (added.failure) this.to.messages.show(this.to.t(added.failure));
    const node = added.id === null ? undefined : this.stage.editor.node(added.id);
    if (node) this.to.input.start(node, "title");
  }

  /** Starts editing. A multi-line input field for code, quotes, tables and comments; a one-line field for the rest (rules too). */
  edit(node: ReadonlyNode = this.stage.editor.selected, initial?: string): void {
    this.to.input.start(node, isMultiline(node) ? "block" : "title", initial);
  }

  /** Deletes all selected nodes with their children. */
  deleteSelection(): void {
    if (this.stage.editor.remove()) this.to.layout.show(this.stage.editor.selectedId);
  }

  /** Toggles bold, italic or highlight on the whole text of the selected nodes (all of them when several). The rule is in `Editor.toggleFormat`. */
  toggleFormat(mark: Mark): void {
    this.stage.editor.toggleFormat(mark);
  }

  /** Toggles the leading icon of the selected nodes (all of them when several). If editing, commits first. The rule is in `Editor.toggleIcon`. */
  toggleNodeIcon(id: string): void {
    this.stage.editor.toggleIcon(id);
  }

  /** The selected nodes. With several selected, descendants of other selected nodes are dropped and the rest are in document order. */
  selection(): ReadonlyNode[] {
    return this.stage.editor.selection();
  }

  /** The text to put on the clipboard: the selected nodes with their children as Markdown. All nodes when the root is selected. */
  copyText(nodes?: ReadonlyNode[]): string {
    return this.stage.editor.copy(nodes);
  }

  /** Copies and removes the selected nodes, and returns the text to put on the clipboard. The root cannot be cut (returns an empty string). */
  cutText(nodes?: ReadonlyNode[]): string {
    const text = this.stage.editor.cut(nodes);
    if (text) this.to.layout.show(this.stage.editor.selectedId);
    return text;
  }

  /** Pastes the clipboard text as the last children of the node. The result is the same as dropping on the right half. */
  pasteText(text: string, node: ReadonlyNode = this.stage.editor.selected): void {
    if (this.stage.editor.paste(text, node)) this.to.layout.show(this.stage.editor.selectedId);
  }

  /** Toggles the checkbox. A bullet or numbered item without a checkbox becomes an unchecked task item. */
  toggleCheck(node: ReadonlyNode = this.stage.editor.selected): void {
    this.stage.editor.toggleCheck(node);
  }

  /**
   * Toggles open and closed. A node with children folds; tall code, quotes and tables switch between showing everything and cutting at the maximum height.
   * Whether code, a quote or a table is expanded is remembered only while open (stored neither in the file nor in the plugin data).
   */
  toggleFold(node: ReadonlyNode = this.stage.editor.selected): void {
    if (!node.children.length) {
      if (!this.to.nodes.isLong(node)) return;
      this.stage.editor.settleInput("showWholeBlock");
      this.to.nodes.toggleExpanded(node.id);
      this.to.map.refresh();
      this.to.layout.show(node.id);
      return;
    }
    this.stage.editor.toggleFold(node);
    this.to.layout.show(node.id);
  }

  /** Unfolds everything and fits the whole map, the same way as "Fit to view". */
  expandAll(): void {
    this.setAllCollapsed(false);
  }

  /** Folds everything but the root and shows what remains like a note opened for the first time (never enlarged beyond 100%). */
  collapseAll(): void {
    this.setAllCollapsed(true);
  }

  private setAllCollapsed(collapsed: boolean): void {
    this.stage.editor.settleInput("foldAll");
    // Unfolded nodes are rendered a moment later. Fitting before that would show one zoom and then another
    this.to.layout.requestFit(collapsed ? 0 : EXPAND_RENDER_WAIT_MS);
    this.stage.editor.setAllCollapsed(collapsed);
    // After the change of the tree, which ends an earlier refitting
    this.to.viewport.fitOnLayout(!collapsed);
    // When nothing was folded or unfolded, nothing asks for a layout, and the view would not be fitted
    this.to.layout.schedule();
  }

  undo(): void {
    this.stage.editor.undo();
  }

  redo(): void {
    this.stage.editor.redo();
  }

  /**
   * Moves a node to another position. zone is "before", "after" or "last child" relative to target.
   * Does nothing when it cannot be placed. notify is whether to report that (not for drags; yes for moves by key).
   */
  moveNode(node: ReadonlyNode, target: ReadonlyNode, zone: Zone, notify = false): boolean {
    const result = this.stage.editor.move(node, target, zone);
    if (result === "failed" && notify) this.to.messages.show(this.to.t("cannotPlace"));
    return result === "moved";
  }

  /** Jumps to a node: unfolds its folded ancestors, selects it and centers it on screen. The zoom does not change. */
  jumpTo(node: ReadonlyNode): void {
    // Tall code, quotes and tables are shown in full, since the target may be in the part cut off
    if (isMultiline(node)) this.to.nodes.expand(node.id);
    this.to.layout.centerOn(node.id);
    this.stage.editor.revealAndSelect(node, true);
  }

  /** Shift+↑↓: moves to the neighbor by the same rule as ↑↓ and adds the nodes passed to the selection. Going back the way it came removes them. */
  extend(up: boolean): void {
    const next = this.stage.editor.extendSelection(up);
    if (next === null) return;
    this.to.layout.show(next);
    this.to.layout.schedule();
  }

  navigate(dir: Direction): void {
    const node = this.stage.editor.selected;
    let next: ReadonlyNode | null = null;

    if (dir === "Right") {
      if ((node.collapsed && node.children.length) || (this.to.nodes.isLong(node) && !this.to.nodes.isOpen(node))) {
        // If folded, just unfold without moving the selection. Code, quotes and tables cut at the maximum height are shown in full
        this.toggleFold(node);
        return;
      }
      // To the child vertically closest on screen
      next = nearestChild(node, this.stage.pos);
      if (!next) return this.to.viewport.panBy(-PAN_STEP, 0);
    } else if (dir === "Left") {
      next = node.parent;
      if (!next) return this.to.viewport.panBy(PAN_STEP, 0);
    } else {
      next = verticalNeighbour(node, dir === "Up");
      if (!next) return this.to.viewport.panBy(0, dir === "Up" ? PAN_STEP : -PAN_STEP);
    }
    this.select(next, true);
  }

  /**
   * Ctrl/Cmd + arrows: up and down reorder among siblings, right moves a level down, left moves a level up.
   * Up at the top and down at the bottom of the siblings move out of the parent, just above or just below it.
   */
  shift(dir: Direction): void {
    const node = this.stage.editor.selected;
    const parent = node.parent;
    if (!parent) return;
    const sibs = parent.children;
    const i = sibs.indexOf(node);

    if (dir === "Up" || dir === "Down") {
      const up = dir === "Up";
      if (sibs[i + (up ? -1 : 1)]) {
        if (!this.stage.editor.reorder(node, up ? -1 : 1)) this.to.messages.show(this.to.t("cannotPlace"));
      } else if (parent.parent) {
        // At the top or bottom of its siblings: out of the parent, just above or just below it (down is the same as left)
        this.moveNode(node, parent, up ? "before" : "after", true);
      }
    } else if (dir === "Right") {
      // Make it the last child of the sibling above
      const prev = sibs[i - 1];
      if (!prev) return;
      this.moveNode(node, prev, "child", true);
    } else if (parent.parent) {
      // Make it the sibling right below the parent
      this.moveNode(node, parent, "after", true);
    }
    this.to.layout.show(this.stage.editor.selectedId);
    this.to.map.refresh();
  }
}
