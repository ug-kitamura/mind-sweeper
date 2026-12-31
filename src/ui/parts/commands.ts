// Commands from the screen: the editor's commands plus the screen's follow-up (bring into view, start input, notify).
// `run` is the one way a command of the catalog (rules/commands.ts) is carried out, and `state` tells a menu or a button how it stands.
// Keys, menus, buttons and Obsidian commands all go through them; the pointer, the panel and the other parts call the functions here.
// This is the only part that holds the whole editor: the others see it as something to read (the input field part also has `InputSession`).
import type { Mark } from "../../domain/markdown";
import { Direction, lastVisible, nearestChild, verticalNeighbour } from "../../domain/navigation";
import { ReadonlyNode, Zone, isMultiline } from "../../domain/tree";
import type { Editor, Failure } from "../../editor/editor";
import type { ActionName } from "../../editor/input-rules";
import type { HostCommandPort, PresentationPort } from "../ports/host";
import type {
  BusyPort, ClipboardPort, CommandsPort, FinderPort, InputPort, LayoutPort, MapPort, MessagesPort, NodesPort, RangePort, ViewportPort,
} from "../ports/parts";
import { UNFOLD_RENDER_WAIT_MS } from "../rules/camera";
import { CommandName, CommandState, ShownCommand, commandState, isHostCommand } from "../rules/commands";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";

type Needs = {
  map: MapPort;
  busy: Pick<BusyPort, "blocks">;
  layout: Pick<LayoutPort, "needsFit" | "show" | "centerOn" | "schedule" | "requestFit">;
  viewport: Pick<ViewportPort, "panBy" | "fit" | "fitOnLayout" | "getViewState">;
  nodes: Pick<NodesPort, "isLong" | "isOpen" | "expand" | "toggleExpanded">;
  input: Pick<InputPort, "editing" | "start">;
  range: Pick<RangePort, "formatRange">;
  finder: Pick<FinderPort, "isOpen" | "open" | "close" | "run">;
  clipboard: ClipboardPort;
  messages: MessagesPort;
  presentation: PresentationPort;
  hostCommands: HostCommandPort;
  t: Translate;
};

/** How far the view scrolls when an arrow key reaches the edge. */
const PAN_STEP = 24;

export class Commands implements CommandsPort {
  constructor(
    private stage: Stage,
    private editor: Editor,
    private to: Needs,
  ) {}

  /**
   * Carries out a command of the catalog. target is the node a menu was opened on; without it the command acts on the selected node.
   * Returns false when there was nothing to do and the key should go on (Esc with nothing to clear or close).
   */
  run(command: CommandName, target?: ReadonlyNode): boolean {
    const { editor } = this;
    const { finder } = this.to;
    const node = target ?? editor.selected;
    if (isHostCommand(command)) {
      this.to.hostCommands.run(command, node);
      return true;
    }
    // While editing, a key marks the selected range. The node menu always marks the whole text
    const mark = (name: Mark) => {
      if (this.to.input.editing && !target) this.to.range.formatRange(name);
      else this.toggleFormat(name);
    };
    const sibling = (last: boolean) => {
      // To the top or bottom among the siblings of the same parent
      const sibs = node.parent?.children;
      if (sibs) this.select(sibs[last ? sibs.length - 1 : 0], true);
    };
    switch (command) {
      case "addChild": this.addChild(node); break;
      case "addSibling": this.addSibling(node); break;
      case "addSiblingBefore": this.addSibling(node, true); break;
      case "edit": this.edit(node); break;
      case "toggleFold": this.toggleFold(node); break;
      case "delete": this.deleteNodes(); break;
      case "cut": void this.to.clipboard.copySelection(true); break;
      case "copy": void this.to.clipboard.copySelection(false); break;
      case "paste": void this.to.clipboard.pasteInto(node); break;
      case "escape":
        if (editor.picked.length) editor.clearPicked();
        else if (finder.isOpen) finder.close();
        else return false;
        break;
      case "closeOrParent":
        if (this.to.nodes.isOpen(node)) this.toggleFold(node);
        else if (node.parent) this.navigate("Left");
        break;
      case "left": this.navigate("Left"); break;
      case "right": this.navigate("Right"); break;
      case "up": this.navigate("Up"); break;
      case "down": this.navigate("Down"); break;
      case "extendUp": this.extend(true); break;
      case "extendDown": this.extend(false); break;
      case "shiftLeft": this.shift("Left"); break;
      case "shiftRight": this.shift("Right"); break;
      case "shiftUp": this.shift("Up"); break;
      case "shiftDown": this.shift("Down"); break;
      case "selectRoot": this.select(editor.root, true); break;
      case "selectLast": this.select(lastVisible(editor.root), true); break;
      case "firstSibling": sibling(false); break;
      case "lastSibling": sibling(true); break;
      case "toggleCheck": this.toggleCheck(node); break;
      case "undo": editor.undo(this.to.viewport.getViewState()); break;
      case "redo": editor.redo(this.to.viewport.getViewState()); break;
      case "bold": mark("bold"); break;
      case "italic": mark("italic"); break;
      case "highlight": mark("highlight"); break;
      case "openSearch": finder.open(); break;
      case "searchNext": finder.run(1); break;
      case "searchPrev": finder.run(-1); break;
      case "closeSearch": finder.close(); break;
      case "expandAll": this.expandAll(); break;
      case "collapseAll": this.collapseAll(); break;
      case "fit": this.fit(); break;
      case "exitPresent":
        if (finder.isOpen) finder.close();
        else this.to.presentation.exit();
        break;
      case "menu": // Works only in the normal context (the keyboard part starts the key watch)
      case "block":
        break;
      default:
        // A command added to the catalog without a case here fails the type check
        command satisfies never;
    }
    return true;
  }

  /** How a command stands right now: whether it is offered and enabled, its wording and its icon. target as in `run`. */
  state(command: ShownCommand, target?: ReadonlyNode): CommandState {
    const { editor } = this;
    return commandState(command, {
      node: target ?? editor.selected,
      many: editor.selection().length > 1,
      presenting: editor.readOnly,
      canUndo: editor.canUndo,
      canRedo: editor.canRedo,
      editing: !!this.to.input.editing,
      profile: this.stage.profile,
    });
  }

  /**
   * Settles the open input field before something that is not a command of the editor (a press, a menu, the search, an export).
   * action is the name of that in the table (`INPUT_RULES`). The editor's commands settle it by themselves.
   */
  settleInput(action: ActionName): void {
    this.editor.settleInput(action);
  }

  /** Selects just that node. */
  select(node: ReadonlyNode, reveal = false): void {
    this.editor.select([node.id]);
    if (reveal) {
      this.to.layout.show(node.id);
      this.to.layout.schedule();
    }
  }

  /** Puts back a selection from before, in the order selected (a pinch began: what its first finger selected is undone). */
  restoreSelection(ids: readonly number[]): void {
    this.editor.select(ids);
  }

  /** Selects the visible nodes from the first selected node to this node. */
  pickRange(node: ReadonlyNode): void {
    this.editor.pickRange(node);
  }

  /** Adds the node to the selection, or removes it. */
  togglePick(node: ReadonlyNode): void {
    this.editor.togglePick(node);
  }

  /** If several are selected, goes back to only the last one being selected. */
  clearPicked(): void {
    this.editor.clearPicked();
  }

  addChild(parent: ReadonlyNode = this.editor.selected): void {
    this.startDraft(this.editor.addChild(parent));
  }

  private addSibling(node: ReadonlyNode, before = false): void {
    this.startDraft(this.editor.addSibling(node, before));
  }

  /** Starts typing the title in the empty node just added. Reports when it could not be placed. */
  private startDraft(added: { id: number | null; failure: Failure | null }): void {
    if (added.failure) this.to.messages.show(this.to.t(added.failure));
    const node = added.id === null ? undefined : this.editor.node(added.id);
    if (node) this.to.input.start(node, "title");
  }

  /** Starts editing. A multi-line input field for code, quotes, tables and comments; a one-line field for the rest (rules too). */
  edit(node: ReadonlyNode = this.editor.selected, initial?: string): void {
    this.to.input.start(node, isMultiline(node) ? "block" : "title", initial);
  }

  /** Deletes the nodes with their children. Without nodes, all selected nodes. */
  deleteNodes(nodes?: ReadonlyNode[]): void {
    if (this.editor.remove(nodes)) this.to.layout.show(this.editor.selectedId);
  }

  /** Toggles bold, italic or highlight on the whole text of the selected nodes (all of them when several). The rule is in `Editor.toggleFormat`. */
  toggleFormat(mark: Mark): void {
    this.editor.toggleFormat(mark);
  }

  /** Toggles the leading icon of the selected nodes (all of them when several). If editing, commits first. The rule is in `Editor.toggleIcon`. */
  toggleNodeIcon(id: string): void {
    this.editor.toggleIcon(id);
  }

  /** The selected nodes. With several selected, descendants of other selected nodes are dropped and the rest are in document order. */
  selection(): ReadonlyNode[] {
    return this.editor.selection();
  }

  /** The text to put on the clipboard: the selected nodes with their children as Markdown. All nodes when the root is selected. */
  copyText(nodes?: ReadonlyNode[]): string {
    return this.editor.copy(nodes);
  }

  /** Copies and removes the selected nodes, and returns the text to put on the clipboard. The root cannot be cut (returns an empty string). */
  cutText(nodes?: ReadonlyNode[]): string {
    const text = this.editor.cut(nodes);
    if (text) this.to.layout.show(this.editor.selectedId);
    return text;
  }

  /** Pastes the clipboard text as the last children of the node, or just above it. The result is the same as dropping on its right or left half. */
  pasteText(text: string, node: ReadonlyNode = this.editor.selected, zone: "before" | "child" = "child"): void {
    if (this.editor.paste(text, node, zone)) this.to.layout.show(this.editor.selectedId);
  }

  /** Toggles the checkbox. A bullet or numbered item without a checkbox becomes an unchecked task item. */
  toggleCheck(node: ReadonlyNode = this.editor.selected): void {
    this.editor.toggleCheck(node);
  }

  /**
   * Toggles open and closed. A node with children folds; tall code, quotes and tables switch between showing everything and cutting at the maximum height.
   * Whether code, a quote or a table is expanded is remembered only while open (stored neither in the file nor in the plugin data).
   */
  toggleFold(node: ReadonlyNode = this.editor.selected, selectedBefore?: readonly number[]): void {
    if (!node.children.length) {
      if (!this.to.nodes.isLong(node)) return;
      this.editor.settleInput("showWholeBlock");
      this.to.nodes.toggleExpanded(node.id);
      this.to.map.refresh();
      this.to.layout.show(node.id);
      return;
    }
    this.editor.toggleFold(node, selectedBefore);
    this.to.layout.show(node.id);
  }

  /** A fold asked from outside the map (Obsidian's outline), by the line each heading starts on. The first heading that changed is shown, as after a fold on the map. */
  foldHeadings(changes: ReadonlyMap<number, boolean>): void {
    const first = this.editor.setHeadingFolds(changes);
    if (first !== null) this.to.layout.show(first);
  }

  /**
   * "Fit to view". From the header it can come while the spinner shows. The nodes to fit are not placed yet then, so the next layout fits
   * the whole map with them (fitting the old ones now would also end the fit that "Expand all" has asked for).
   */
  private fit(): void {
    if (!this.to.busy.blocks(null)) return this.to.viewport.fit();
    if (!this.to.layout.needsFit) this.to.layout.requestFit(0);
    this.to.viewport.fitOnLayout(true);
    this.to.layout.schedule();
  }

  /** Unfolds everything and fits the whole map, the same way as "Fit to view". */
  private expandAll(): void {
    this.setAllCollapsed(false);
  }

  /** Folds everything but the root and shows what remains like a note opened for the first time (never enlarged beyond 100%). */
  private collapseAll(): void {
    this.setAllCollapsed(true);
  }

  private setAllCollapsed(collapsed: boolean): void {
    this.editor.settleInput("foldAll");
    // Read before the fit is asked for: from then on the view is the one of the command. The view of a presentation is not for the
    // normal pane, where the step will be undone
    const view = this.editor.readOnly ? null : this.to.viewport.getViewState();
    // Unfolded nodes are rendered a moment later. Fitting before that would show one zoom and then another
    this.to.layout.requestFit(collapsed ? 0 : UNFOLD_RENDER_WAIT_MS);
    this.editor.setAllCollapsed(collapsed, view);
    // After the change of the tree, which ends an earlier refitting
    this.to.viewport.fitOnLayout(!collapsed);
    // When nothing was folded or unfolded, nothing asks for a layout, and the view would not be fitted
    this.to.layout.schedule();
  }

  /**
   * Moves a node to another position. zone is "before", "after" or "last child" relative to target.
   * Does nothing when it cannot be placed. notify is whether to report that (not for drags; yes for moves by key).
   */
  private moveNode(node: ReadonlyNode, target: ReadonlyNode, zone: Zone, notify = false): boolean {
    const result = this.editor.move(node, target, zone);
    if (result === "failed" && notify) this.to.messages.show(this.to.t("cannotPlace"));
    return result === "moved";
  }

  /**
   * Moves the nodes that were dragged, together. zone is relative to target. When one node moved, selectAfter is selected; when several moved, they all stay selected.
   * Says nothing when they cannot be placed.
   */
  moveNodes(nodes: ReadonlyNode[], target: ReadonlyNode, zone: Zone, selectAfter: number): void {
    if (!this.editor.moveAll(nodes, target, zone, selectAfter)) return;
    this.to.layout.show(this.editor.selectedId);
    this.to.map.refresh();
  }

  /** Jumps to a node: unfolds its folded ancestors, selects it and centers it on screen. The zoom does not change. */
  jumpTo(node: ReadonlyNode): void {
    // Tall code, quotes and tables are shown in full, since the target may be in the part cut off
    if (isMultiline(node)) this.to.nodes.expand(node.id);
    this.to.layout.centerOn(node.id);
    this.editor.revealAndSelect(node, true);
  }

  /** Shift+↑↓: moves to the neighbor by the same rule as ↑↓ and adds the nodes passed to the selection. Going back the way it came removes them. */
  private extend(up: boolean): void {
    const next = this.editor.extendSelection(up);
    if (next === null) return;
    this.to.layout.show(next);
    this.to.layout.schedule();
  }

  private navigate(dir: Direction): void {
    const node = this.editor.selected;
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

  /** Ctrl/Cmd + arrows: up and down reorder among siblings, right moves a level down, left moves a level up. */
  private shift(dir: Direction): void {
    const node = this.editor.selected;
    const parent = node.parent;
    if (!parent) return;
    const sibs = parent.children;
    const i = sibs.indexOf(node);

    if (dir === "Up" || dir === "Down") {
      const other = sibs[i + (dir === "Up" ? -1 : 1)];
      if (!other) return;
      if (!this.editor.reorder(node, dir === "Up" ? -1 : 1)) this.to.messages.show(this.to.t("cannotPlace"));
    } else if (dir === "Right") {
      // Make it the last child of the sibling above
      const prev = sibs[i - 1];
      if (!prev) return;
      this.moveNode(node, prev, "child", true);
    } else if (parent.parent) {
      // Make it the sibling right below the parent
      this.moveNode(node, parent, "after", true);
    }
    this.to.layout.show(this.editor.selectedId);
    this.to.map.refresh();
  }
}
