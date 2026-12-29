/**
 * The owner of the open note's state, and the flow of a command.
 *
 * It holds: the document (the tree and the indent kind), the node index, the selection, the undo records, the draft, and the view-only mode.
 * The only ways to change the tree, selection and folds are the commands of this class and of `Editor` (`editor.ts`), which extends it. A command flows in this order:
 * settle the open input field → refuse in view-only mode → take a record → operate on the tree → reconcile with Markdown →
 * push to the undo records → notify (once).
 * Selecting and folding skip the middle: they work in view-only mode and take no record. Only "Expand all" and "Collapse all"
 * (`Editor.setAllCollapsed`) take one, marked as a step of folds alone: undoing it says that the folds changed, not the content.
 */
import { hidesWhenPresenting } from "../domain/comments";
import { applyFolds, foldForFirstOpening, foldedPaths } from "../domain/folds";
import { KindChange, kindChanges } from "../domain/kinds";
import { displaced, parentIds } from "../domain/placement";
import { isCommentOnly, nodeLines, parseMarkdown, serializeMarkdown } from "../domain/markdown";
import { nodeAt, verticalNeighbour } from "../domain/navigation";
import * as ops from "../domain/operations";
import { extendSelection, keptSelection, rangeSelection, selectedTops, toggleSelection } from "../domain/selection";
import {
  adoptNumbers,
  cloneTree,
  indexNodes,
  isAncestorOrSelf,
  IndentUnit,
  isBlock,
  MapDoc,
  MapNode,
  NodeKind,
  ReadonlyNode,
  reconcile,
  relink,
  sameTree,
  walk,
} from "../domain/tree";
import { History, KeptHistory, MapView, Snapshot } from "./history";
import { ActionName, INPUT_RULES } from "./input-rules";

/** The name of the reason a command was refused. The screen side turns it into a message. */
export type Failure = "cannotPlace";

/** The notification after a command. Once per command. */
export interface EditorChange {
  /** The shape, content, folds or mode of the tree changed (re-sync the nodes on screen). */
  tree: boolean;
  /** The content to write to the file changed (ask for a save). */
  content: boolean;
  /** Folds changed (remember them). */
  folds: boolean;
  /** Went back to a recorded state (undo, redo, a refused command, a cancelled draft). */
  restored: boolean;
  /** Where the view was in the state gone back to: only after undoing or redoing "Expand all" or "Collapse all", and only if it was known. */
  view: MapView | null;
  /** The selection was replaced: the node selected before. null if it was not replaced. */
  selectionBefore: readonly number[] | null;
  /** Nodes whose kind changed automatically to fit the place (count per kind of change). Empty if none. */
  converted: readonly KindChange[];
  /** The number of rules placed after a heading that went into the heading just before. */
  rulesMoved: number;
  /** The number of other nodes that came out somewhere other than where the command placed them. Normally 0. */
  othersMoved: number;
}

/** The open input field on the screen side. */
export interface PendingInput {
  /** The node being edited. */
  readonly id: number;
  /** Ends the input. Discards if commit is false. */
  finish(commit: boolean): void;
}

/** The result of a move command. refused: conditions not met, nothing done. failed: could not be placed and was reverted. */
export type MoveResult = "moved" | "refused" | "failed";

/** Something that refers to a node. Commands look up the node of the current tree again by its number. */
export type NodeRef = { readonly id: number };

export abstract class EditorState {
  protected doc: MapDoc;
  protected nodes: Map<number, MapNode>;
  /** The node selected last. It is the target of key operations. */
  protected selId: number;
  /** The order of selection, kept only while several are selected (the last is selId). Empty when only one is selected. */
  protected pickedIds: number[] = [];
  protected history = new History();
  /** The new node whose title is being typed. Not written to the file until committed. */
  protected draft: { id: number; snapshot: Snapshot } | null = null;
  /** View-only mode (while presenting). Commands that change the tree are refused. */
  protected viewOnly = false;
  protected pending: PendingInput | null = null;

  constructor(private readonly listener: (change: EditorChange) => void) {
    this.doc = parseMarkdown("", "");
    this.nodes = indexNodes(this.doc.root);
    this.selId = this.doc.root.id;
  }

  // ------------------------------------------------------------------ Read (shown to the outside as read-only types)

  get root(): ReadonlyNode {
    return this.doc.root;
  }

  node(id: number): ReadonlyNode | undefined {
    return this.nodes.get(id);
  }

  has(id: number): boolean {
    return this.nodes.has(id);
  }

  get selectedId(): number {
    return this.selId;
  }

  get selected(): ReadonlyNode {
    return this.current;
  }

  /** The node selected last (the modifiable form, for use inside commands). */
  protected get current(): MapNode {
    return this.nodes.get(this.selId) ?? this.doc.root;
  }

  get picked(): readonly number[] {
    return this.pickedIds;
  }

  get readOnly(): boolean {
    return this.viewOnly;
  }

  /**
   * Receives the "Default indentation" setting. Used for newly written nested lines in a note that has none.
   * It takes effect on the open document at once (the file is not rewritten until the tree next changes).
   */
  setDefaultIndent(unit: IndentUnit): void {
    this.doc.defaultIndent = unit;
  }

  /** Whether there is a new node whose title is being typed. */
  get hasDraft(): boolean {
    return this.draft !== null;
  }

  /** The Markdown to write to the file. A new node being typed is not written until committed. */
  text(): string {
    if (this.draft) return serializeMarkdown({ ...this.doc, root: this.draft.snapshot.root });
    return serializeMarkdown(this.doc);
  }

  /** The node written on a line of the file as `text()` gives it (0-based): the last one that starts at or before the line. null before the first node. */
  nodeAtLine(line: number): ReadonlyNode | null {
    let found: number | null = null;
    for (const [id, start] of this.lines()) {
      if (start > line) break;
      found = id;
    }
    return found === null ? null : (this.nodes.get(found) ?? null);
  }

  /** The first line of the heading a node is under (its own when it is a heading). null when it is under none. */
  headingLine(ref: NodeRef): number | null {
    let node = this.nodes.get(ref.id) ?? null;
    while (node && (node.kind !== "heading" || !node.parent)) node = node.parent;
    const id = node?.id;
    return this.lines().find((entry) => entry[0] === id)?.[1] ?? null;
  }

  protected lines(): [id: number, line: number][] {
    return nodeLines(this.draft ? { ...this.doc, root: this.draft.snapshot.root } : this.doc);
  }

  foldedPaths(): string[] {
    return foldedPaths(this.doc.root);
  }

  /** The nodes an operation acts on. With several selected, descendants of other selected nodes are dropped and the rest are in document order. */
  selection(): ReadonlyNode[] {
    return this.targets();
  }

  /** The targets of marks and icons: the selected nodes (all of them when several), except the root, code, quotes and tables. */
  markable(): ReadonlyNode[] {
    return this.markTargets();
  }

  protected targets(): MapNode[] {
    return selectedTops(this.doc.root, this.pickedIds, this.current);
  }

  protected markTargets(): MapNode[] {
    const picked = this.pickedIds.length > 1 ? this.pickedIds.map((id) => this.nodes.get(id)) : [this.current];
    // Nodes whose text is only a comment are skipped (a mark or icon would stop it from being a comment, and it would disappear)
    return picked.filter((n): n is MapNode => !!n && !!n.parent && !isBlock(n) && !isCommentOnly(n.text));
  }

  // ------------------------------------------------------------------ The open input field

  /** The screen side reports that input started. */
  beginInput(input: PendingInput): void {
    this.pending = input;
  }

  /** The screen side reports that input ended (called first when settling). */
  endInput(input: PendingInput): void {
    if (this.pending === input) this.pending = null;
  }

  /** Settles the open input field as the table (`INPUT_RULES`) says. The one place every command and screen-only action goes through first. */
  settleInput(action: ActionName): void {
    const rule = INPUT_RULES[action];
    if (rule !== "keep") this.pending?.finish(rule === "commit");
  }

  // ------------------------------------------------------------------ Loading and modes

  /**
   * Loads Markdown. When reset is false it is a reload of a file changed outside, and node numbers, selection and folds are kept.
   * selectedPath is the node selected last time (used only on reset).
   * history is the undo records kept when the map last left this note. They are used only on reset and only when the text is
   * exactly what the note had then; otherwise undo starts empty.
   * Without folded on a reset, the note is opened for the first time: a large one is folded by its size, and true is returned.
   */
  load(
    text: string,
    rootTitle: string,
    opts: { reset: boolean; folded?: readonly string[]; selectedPath?: number[] | null; history?: KeptHistory | null },
  ): boolean {
    this.settleInput("load");
    const next = parseMarkdown(text, rootTitle, this.doc.defaultIndent);
    if (opts.reset && opts.folded) applyFolds(next.root, opts.folded);
    else if (!opts.reset) reconcile(this.doc.root, next.root);
    const foldedBySize = opts.reset && !opts.folded && foldForFirstOpening(next.root);
    this.history.clear();
    if (opts.reset && opts.history && opts.history.text === text) {
      this.history.adopt(opts.history);
      // The same text gives the same tree. Give it the node numbers from before leaving, so that the first undo
      // moves the nodes already on screen instead of building all of them again
      if (sameTree(opts.history.root, next.root)) adoptNumbers(opts.history.root, next.root);
    }
    this.doc = next;
    this.nodes = indexNodes(next.root);
    this.draft = null;
    if (opts.reset) this.pickedIds = [];
    if (opts.reset || !this.nodes.has(this.selId)) this.selId = next.root.id;
    if (opts.reset && opts.selectedPath) {
      // The node selected last time. If it is inside a fold, use the topmost folded ancestor
      let node = nodeAt(next.root, opts.selectedPath) ?? next.root;
      for (let n = node.parent; n; n = n.parent) if (n.collapsed) node = n;
      this.selId = node.id;
    }
    if (this.viewOnly) this.markHidden();
    this.emit({ tree: true });
    return foldedBySize;
  }

  /** Syncs the root's name (the file name). The file content does not change. */
  setRootTitle(title: string): void {
    this.doc.root.text = title;
    this.emit({ tree: true });
  }

  /** Enters or leaves view-only mode. */
  setReadOnly(on: boolean): void {
    if (on) this.settleInput("present");
    this.viewOnly = on;
    this.markHidden();
    this.emit({ tree: true });
  }

  /**
   * Comment nodes are hidden during view-only mode, and restored on leaving.
   * When the selected node gets hidden, the nearest visible ancestor is selected.
   */
  private markHidden(): void {
    walk(this.doc.root, (n) => void (n.hidden = this.viewOnly && hidesWhenPresenting(n)));
    let shown = this.current;
    for (let n: MapNode | null = this.current; n; n = n.parent) if (n.hidden && n.parent) shown = n.parent;
    this.selId = shown.id;
  }

  // ------------------------------------------------------------------ Selection

  /** Replaces the selection. ids is in the order selected, the last being the node selected last. */
  select(ids: readonly number[]): void {
    this.settleInput("select");
    const before = [this.selId, ...this.pickedIds];
    this.selId = ids[ids.length - 1];
    this.pickedIds = ids.length > 1 ? [...ids] : [];
    this.emit({ selectionBefore: before });
  }

  /** If several are selected, goes back to only the last one being selected. */
  clearPicked(): void {
    if (this.pickedIds.length) this.select([this.selId]);
  }

  /** Moves to the neighbor by the same rule as ↑↓ and adds the nodes passed to the selection. Going back the way it came removes them. Returns the destination (null if none). */
  extendSelection(up: boolean): number | null {
    const node = this.current;
    const next = node.parent ? verticalNeighbour(node, up) : null;
    if (!next) return null;
    this.select(extendSelection(this.pickedIds, node.id, next.id));
    return next.id;
  }

  /** Adds to the selection; removes if already selected (the last one is not removed). The root is never part of a multiple selection. */
  togglePick(ref: NodeRef): void {
    const node = this.nodes.get(ref.id);
    if (!node) return;
    if (!node.parent) return this.select([node.id]);
    this.select(toggleSelection(this.pickedIds, this.selId, this.doc.root.id, node.id));
  }

  /** Selects the visible nodes from the first selected node to this node, in document order. */
  pickRange(ref: NodeRef): void {
    const range = rangeSelection(this.doc.root, this.pickedIds, this.selId, ref.id);
    this.select(range ?? [ref.id]);
  }

  // ------------------------------------------------------------------ Folding

  /** Toggles the fold of a node with children. If the selection is inside, it moves to that node. */
  toggleFold(ref: NodeRef): boolean {
    this.settleInput("toggleFold");
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    node.collapsed = !node.collapsed;
    if (node.collapsed && isAncestorOrSelf(node, this.current)) this.selId = node.id;
    this.emit({ tree: true, folds: true });
    return true;
  }

  /**
   * Unfolds the folded ancestors and selects just that node. Returns whether any ancestor was unfolded.
   * remember is whether the unfolding is remembered (yes when jumping from search, no when starting to edit; as it behaves today).
   */
  revealAndSelect(ref: NodeRef, remember: boolean): boolean {
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    let opened = false;
    for (let p = node.parent; p; p = p.parent) {
      if (p.collapsed) opened = true;
      p.collapsed = false;
    }
    const before = [this.selId, ...this.pickedIds];
    this.selId = node.id;
    this.pickedIds = [];
    this.emit({ tree: true, folds: remember && opened, selectionBefore: before });
    return opened;
  }

  /** Preparation before editing: commits the input of another node, unfolds ancestors and selects the node. false when editing cannot start. */
  prepareEdit(ref: NodeRef): boolean {
    this.settleInput("edit");
    if (this.viewOnly || !this.nodes.has(ref.id)) return false;
    this.revealAndSelect(ref, false);
    return true;
  }

  // ------------------------------------------------------------------ Undo

  /**
   * The undo and redo records, to be kept by the outside while the map shows another note and handed back to `load`.
   * null when there is nothing to undo or redo. An input in progress is not part of it (like `text()`).
   */
  keepHistory(): KeptHistory | null {
    return this.history.keep(this.text(), cloneTree(this.draft ? this.draft.snapshot.root : this.doc.root));
  }

  /** Whether "Undo" would change something: there is a record, or a new node is waiting for its title. Never in view-only mode. */
  get canUndo(): boolean {
    return !this.viewOnly && (this.history.canUndo || this.draft !== null);
  }

  get canRedo(): boolean {
    return !this.viewOnly && this.history.canRedo;
  }

  /** view is where the view is now. It is kept with the state that is left, for the way back. The same for `redo`. */
  undo(view: MapView | null = null): void {
    if (this.viewOnly) return;
    const drafting = this.draft !== null;
    const recorded = this.history.recorded;
    this.settleInput("undo");
    // A new node still without a title was thrown away by settling, and nothing was recorded: that was the undo.
    // (With a title it was committed, and the record taken below removes it.)
    if (drafting && !this.draft && this.history.recorded === recorded) return;
    this.goBackTo(this.history.undo(() => this.snapshot(view)));
  }

  redo(view: MapView | null = null): void {
    if (this.viewOnly) return;
    this.settleInput("redo");
    this.goBackTo(this.history.redo(() => this.snapshot(view)));
  }

  private goBackTo(snap: Snapshot | null): void {
    if (!snap) return;
    this.restore(snap);
    // A step of folds alone left the note as it is: the folds are remembered, and no save is asked
    if (snap.foldsOnly) this.emit({ tree: true, restored: true, folds: true, view: snap.view });
    else this.emit({ tree: true, restored: true, content: true });
  }

  // ------------------------------------------------------------------ The flow of a command

  protected snapshot(view: MapView | null = null): Snapshot {
    const { root, indent } = this.doc;
    return { root: cloneTree(root), indent, selectedId: this.selId, picked: [...this.pickedIds], foldsOnly: false, view };
  }

  protected restore(snap: Snapshot): void {
    const title = this.doc.root.text;
    this.doc.root = cloneTree(snap.root);
    this.doc.root.text = title; // The file name: never from a record, because the file may have been renamed since
    this.doc.indent = snap.indent;
    relink(this.doc.root);
    this.nodes = indexNodes(this.doc.root);
    this.selId = this.nodes.has(snap.selectedId) ? snap.selectedId : this.doc.root.id;
    this.pickedIds = [...snap.picked];
    // A record of "Expand all" or "Collapse all" taken in view-only mode has the comments hidden
    this.markHidden();
  }

  /**
   * Runs the code that changes the tree, pushes to the undo records and notifies.
   * When fn returns false, the change is reverted and false is returned. In view-only mode, does nothing and returns false.
   */
  protected mutate(
    fn: () => boolean | void,
    typedId: number | null = null,
    pasted: ReadonlyMap<number, NodeKind> | null = null,
  ): boolean {
    // In view-only mode the tree is not changed, whatever the entry point
    if (this.viewOnly) return false;
    const snap = this.snapshot();
    if (fn() === false) {
      this.restore(snap);
      this.emit({ tree: true, restored: true });
      return false;
    }
    relink(this.doc.root);
    this.commit(snap, typedId, pasted);
    return true;
  }

  /**
   * typedId is the node whose line the user rewrote (even if its kind changed, it is not reported as an automatic conversion).
   * pasted is the kind each pasted node had when it was copied (a pasted node whose kind changed is reported like a moved one).
   */
  protected commit(
    before: Snapshot,
    typedId: number | null = null,
    pasted: ReadonlyMap<number, NodeKind> | null = null,
  ): void {
    const placed = parentIds(this.doc.root);
    // Replace the tree with the one re-parsed from the written Markdown, so the tree and the Markdown never stay out of sync
    this.doc = ops.settle(this.doc);
    this.history.record(before);
    this.nodes = indexNodes(this.doc.root);
    if (!this.nodes.has(this.selId)) this.selId = this.doc.root.id;
    const moved = displaced(placed, this.doc.root);
    // Unfold down to any node that came out somewhere other than where it was placed, so it is not hidden in a folded branch
    let opened = false;
    for (const id of moved.ids) {
      for (let p = this.nodes.get(id)?.parent; p; p = p.parent) {
        opened ||= p.collapsed;
        p.collapsed = false;
      }
    }
    this.emit({
      tree: true,
      content: true,
      folds: opened,
      converted: kindChanges(before.root, this.doc.root, typedId, pasted),
      rulesMoved: moved.rules,
      othersMoved: moved.others,
    });
  }

  protected emit(change: Partial<EditorChange>): void {
    if (change.tree && this.pickedIds.length) {
      // When the selection moved to another node, or a selected node is gone, the multiple selection ends
      this.pickedIds = keptSelection(this.pickedIds, this.selId, (id) => this.nodes.has(id));
    }
    this.listener({
      tree: change.tree ?? false,
      content: change.content ?? false,
      folds: change.folds ?? false,
      restored: change.restored ?? false,
      view: change.view ?? null,
      selectionBefore: change.selectionBefore ?? null,
      converted: change.converted ?? [],
      rulesMoved: change.rulesMoved ?? 0,
      othersMoved: change.othersMoved ?? 0,
    });
  }
}
