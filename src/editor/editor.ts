/**
 * Commands that change the tree (add, remove, paste, marks, icons, checkbox, move, commit input), and those that change folds.
 * State and the flow of a command are in `state.ts`.
 */
import { hasIcon, toggleIcon } from "../domain/icons";
import {
  blockKind,
  completeTable,
  hasMark,
  isBareBlock,
  linePrefix,
  Mark,
  normalizeBlock,
  normalizeTitle,
  parseClipboard,
  parseLine,
  serializeMarkdown,
  serializeNodes,
  toggleMark,
} from "../domain/markdown";
import { isSamePlace } from "../domain/navigation";
import * as ops from "../domain/operations";
import { selectionAfterRemoval } from "../domain/selection";
import { cloneTree, indexNodes, isAncestorOrSelf, isBlock, isListItem, isMultiline, MapNode, NodeKind, relink, walk, Zone } from "../domain/tree";
import type { EditorReader, HeadingFold, InputSession } from "./access";
import type { MapView } from "./history";
import { ActionName } from "./input-rules";
import { planLine } from "./line-commit";
import { EditorState, Failure, MoveResult, NodeRef } from "./state";

export type { EditorChange, Failure, MoveResult, NodeRef, PendingInput } from "./state";

/** What was copied in this map. Remembered so it can be pasted as the tree was when copied (used across maps). */
let lastCopy: { text: string; nodes: MapNode[] } | null = null;

const sameText = (a: string, b: string): boolean => a.replace(/\r\n?/g, "\n") === b.replace(/\r\n?/g, "\n");

export class Editor extends EditorState implements EditorReader, InputSession {
  // ------------------------------------------------------------------ Folding (each command that changes a fold is one step of undo, in view-only mode too)

  /**
   * Toggles the fold of a node with children: one step of undo. If the selection is inside, it moves to that node.
   * selectedBefore (in the form of `select`): what was selected before the press that folds, when the press itself has selected already.
   */
  toggleFold(ref: NodeRef, selectedBefore: readonly number[] = []): boolean {
    this.settleInput("toggleFold");
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    const before = this.foldStep();
    if (selectedBefore.length) {
      before.selectedId = selectedBefore[selectedBefore.length - 1];
      before.picked = selectedBefore.length > 1 ? [...selectedBefore] : [];
    }
    node.collapsed = !node.collapsed;
    if (node.children.length) this.history.record(before);
    if (node.collapsed && isAncestorOrSelf(node, this.current)) this.selId = node.id;
    this.emit({ tree: true, folds: true });
    return true;
  }

  /**
   * Unfolds the folded ancestors and selects just that node. Returns whether any ancestor was unfolded.
   * remember is whether the unfolding is remembered: yes when jumping (then it is a step of undo too), no when starting to edit.
   */
  revealAndSelect(ref: NodeRef, remember: boolean): boolean {
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    const folded: MapNode[] = [];
    for (let p = node.parent; p; p = p.parent) if (p.collapsed) folded.push(p);
    const opened = folded.length > 0;
    if (remember && opened) this.history.record(this.foldStep());
    for (const p of folded) p.collapsed = false;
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

  // ------------------------------------------------------------------ Folds of headings (asked by line, for Obsidian's outline)

  headingFolds(): HeadingFold[] {
    const found: HeadingFold[] = [];
    for (const [id, line] of this.lines()) {
      const node = this.nodes.get(id);
      if (!node?.parent || node.kind !== "heading") continue;
      found.push({ line, folded: node.collapsed && node.children.length > 0, hasChildren: node.children.length > 0 });
    }
    return found;
  }

  /**
   * Folds (true) or unfolds (false) the headings that start on these lines, in one notification. Lines without a heading that has
   * children are skipped. One step of undo. The selection moves to a folded heading it was inside. Returns the first node that changed, null if none did.
   */
  setHeadingFolds(changes: ReadonlyMap<number, boolean>): number | null {
    // The lines are read before the input is settled: they are the ones the caller saw
    const asked = this.lines().filter(([, line]) => changes.has(line));
    this.settleInput("toggleFold");
    const before = this.foldStep();
    let first: number | null = null;
    for (const [id, line] of asked) {
      const node = this.nodes.get(id);
      const folded = changes.get(line);
      if (!node?.parent || node.kind !== "heading" || !node.children.length || node.collapsed === folded) continue;
      node.collapsed = !!folded;
      if (node.collapsed && isAncestorOrSelf(node, this.current)) this.selId = node.id;
      first ??= node.id;
    }
    if (first !== null) {
      this.history.record(before);
      this.emit({ tree: true, folds: true });
    }
    return first;
  }

  // ------------------------------------------------------------------ Folds of the whole map

  /**
   * Folds or unfolds everything. Even when folding, the root stays open. A step of undo only when a fold changed.
   * The screen fits the view after it, so view, where the view is just before, is handed back when the step is undone.
   */
  setAllCollapsed(collapsed: boolean, view: MapView | null = null): void {
    this.settleInput("foldAll");
    const before = this.foldStep(true, view);
    let changed = false;
    walk(this.doc.root, (n) => {
      const folded = collapsed && !!n.parent && n.children.length > 0;
      if (n.children.length > 0 && n.collapsed !== folded) changed = true;
      n.collapsed = folded;
    });
    if (collapsed) {
      let top = this.current;
      while (top.parent && top.parent.parent) top = top.parent;
      this.selId = top.id;
    }
    if (changed) this.history.record(before);
    this.emit({ tree: true, folds: true });
  }

  // ------------------------------------------------------------------ Add, remove, paste

  /** Adds a child and makes it a draft waiting for its title. Cannot be added to code, quotes or tables. */
  addChild(ref: NodeRef): { id: number | null; failure: Failure | null } {
    const parent = this.nodes.get(ref.id);
    if (!parent || isBlock(parent)) return { id: null, failure: null };
    return this.insertDraft("addChild", ref.id, (root, opened) => ops.insertChild(root, opened));
  }

  /** Adds a sibling and makes it a draft waiting for its title. On the root, adds a child. */
  addSibling(ref: NodeRef, before = false): { id: number | null; failure: Failure | null } {
    const node = this.nodes.get(ref.id);
    if (!node) return { id: null, failure: null };
    if (!node.parent) return this.addChild(node);
    return this.insertDraft("addSibling", node.parent.id, (root) => {
      const current = this.nodes.get(ref.id);
      return current ? ops.insertSibling(root, current, before) : null;
    });
  }

  /** Adds an empty node. Until committed it is a draft and is not written to the file. */
  private insertDraft(
    action: ActionName,
    openedId: number,
    insert: (root: MapNode, opened: MapNode) => MapNode | null,
  ): { id: number | null; failure: Failure | null } {
    this.settleInput(action);
    const opened = this.nodes.get(openedId);
    if (this.viewOnly || !opened) return { id: null, failure: null };
    const snap = this.snapshot();
    const node = insert(this.doc.root, opened);
    if (!node) {
      this.restore(snap);
      this.emit({ tree: true, restored: true });
      return { id: null, failure: "cannotPlace" };
    }
    for (let p = node.parent; p; p = p.parent) p.collapsed = false;
    this.nodes = indexNodes(this.doc.root);
    this.draft = { id: node.id, snapshot: snap };
    this.selId = node.id;
    this.emit({ tree: true });
    return { id: node.id, failure: null };
  }

  /**
   * Removes nodes with their children. Without refs, all selected nodes.
   * Afterward selects the sibling below, else the sibling above, else the parent. Returns whether there was anything to remove.
   */
  remove(refs?: readonly NodeRef[], action: "delete" | "cut" = "delete"): boolean {
    this.settleInput(action);
    const nodes = refs ? refs.map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n) : this.targets();
    const list = nodes.filter((n) => n.parent);
    if (!list.length) return false;
    const next = selectionAfterRemoval(list);
    this.mutate(() => {
      for (const n of list) ops.removeNode(n);
      this.selId = next.id;
    });
    return true;
  }

  /** The text to put on the clipboard: the nodes with their children as Markdown. For the root alone, all of its children. */
  copy(refs?: readonly NodeRef[]): string {
    const nodes = refs ? refs.map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n) : this.targets();
    const list = nodes.length === 1 && !nodes[0].parent ? nodes[0].children : nodes;
    const text = list.length ? serializeNodes(this.doc, list) : "";
    if (text) lastCopy = { text, nodes: list.map(cloneTree) };
    return text;
  }

  /** Copies and removes the nodes, and returns the text to put on the clipboard. The root cannot be cut (returns an empty string). */
  cut(refs?: readonly NodeRef[]): string {
    this.settleInput("cut");
    const list = (refs ?? this.targets()).map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n);
    if (!list.length || list.some((n) => !n.parent)) return "";
    const text = this.copy(list);
    if (text) this.remove(list, "cut");
    return text;
  }

  /**
   * Pastes the clipboard text as the last children of the node, or just above it (files dropped on its left half). Returns whether a paste was attempted.
   * If anything cannot be placed (code, quote or table pasted into a heading that has child headings), nothing is pasted.
   */
  paste(text: string, ref: NodeRef, zone: "before" | "child" = "child"): boolean {
    this.settleInput("paste");
    const target = this.nodes.get(ref.id);
    if (!target || !text.trim() || (zone === "child" ? isBlock(target) : !target.parent)) return false;
    // What was copied in this map is pasted as the tree was when copied
    const copied = lastCopy && sameText(lastCopy.text, text) ? lastCopy.nodes : null;
    const nodes = copied ?? parseClipboard(text);
    if (!nodes.length) return false;
    // The kind each pasted node had when it was copied or cut in a map, so a kind changed to fit the place is reported as for a move.
    // Text from another app has no node the user saw, so nothing is recorded for it
    const kinds = new Map<number, NodeKind>();
    const record = (source: MapNode, copy: MapNode): void => {
      kinds.set(copy.id, source.kind);
      source.children.forEach((child, i) => record(child, copy.children[i]));
    };
    this.mutate(
      () => {
        const added = ops.pasteNodes(this.doc.root, target, nodes, zone);
        if (!added) return false;
        if (copied) added.forEach((copy, i) => record(nodes[i], copy));
        if (zone === "child") target.collapsed = false;
        this.selId = target.id;
        return true;
      },
      null,
      kinds,
    );
    return true;
  }

  // ------------------------------------------------------------------ Marks, icons, checkbox

  /**
   * Toggles bold, italic or highlight on the whole text of the selected nodes (all of them when several).
   * Removes the mark if all have it; otherwise adds it to those without. The root, code, quotes, tables and nodes with no text are not changed.
   */
  toggleFormat(mark: Mark): void {
    this.settleInput("toggleFormat");
    const list = this.markTargets().filter((n) => n.text.trim() !== "");
    if (!list.length) return;
    const all = list.every((n) => hasMark(n.text, mark));
    this.mutate(() => {
      for (const n of list) if (all || !hasMark(n.text, mark)) n.text = toggleMark(n.text, mark);
    });
  }

  /**
   * Toggles the leading icon of the selected nodes (all of them when several).
   * Removes it if all have the same icon; otherwise sets that icon on all.
   */
  toggleIcon(icon: string): void {
    const editingId = this.pending?.id ?? null;
    this.settleInput("toggleIcon");
    // Do nothing when a new node was committed empty and disappeared
    if (editingId !== null && !this.nodes.has(editingId)) return;
    const list = this.markTargets();
    if (!list.length) return;
    const all = list.every((n) => hasIcon(n.text, icon));
    this.mutate(() => {
      for (const n of list) if (all || !hasIcon(n.text, icon)) n.text = toggleIcon(n.text, icon);
    });
  }

  /** Toggles the checkbox. A bullet or numbered item without a checkbox becomes an unchecked task item. */
  toggleCheck(ref: NodeRef): void {
    this.settleInput("toggleCheck");
    const current = this.nodes.get(ref.id);
    if (!current || !current.parent || !isListItem(current)) return;
    this.mutate(() => ops.toggleCheck(current));
  }

  // ------------------------------------------------------------------ Move

  /** Moves a node to another position. zone is "before", "after" or "last child" relative to target. */
  move(ref: NodeRef, targetRef: NodeRef, zone: Zone): MoveResult {
    this.settleInput("move");
    const node = this.nodes.get(ref.id);
    const target = this.nodes.get(targetRef.id);
    return node && target ? this.moveOne(node, target, zone) : "refused";
  }

  private moveOne(node: MapNode, target: MapNode, zone: Zone, then?: () => void): MoveResult {
    if (!node.parent || isAncestorOrSelf(node, target)) return "refused";
    if (zone !== "child" && !target.parent) return "refused";
    if (zone === "child" && isBlock(target)) return "refused";
    if (isSamePlace(node, target, zone)) return "refused";
    const done = this.mutate(() => {
      if (!ops.moveNode(this.doc.root, node, target, zone)) return false;
      if (zone === "child") target.collapsed = false;
      then?.();
      return true;
    });
    return done ? "moved" : "failed";
  }

  /**
   * Moves several nodes to the same place, keeping document order. One undo reverts it.
   * zone is "before" or "last child" (where a drag can drop). With "after" each would go right after target, reversing the order.
   * With selectAfter, when only one node moved, that node is selected.
   */
  moveAll(refs: readonly NodeRef[], targetRef: NodeRef, zone: Zone, selectAfter?: number): boolean {
    this.settleInput("move");
    const nodes = refs.map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n);
    const target = this.nodes.get(targetRef.id);
    if (nodes.length !== refs.length || !target) return false;
    if (nodes.length === 1) {
      const pick = () => {
        if (selectAfter !== undefined) this.selId = selectAfter;
      };
      return this.moveOne(nodes[0], target, zone, pick) === "moved";
    }
    if (nodes.some((n) => !n.parent || isAncestorOrSelf(n, target))) return false;
    if (zone !== "child" && !target.parent) return false;
    if (zone === "child" && isBlock(target)) return false;
    const before = serializeMarkdown(this.doc);
    return this.mutate(() => {
      for (const node of nodes) {
        if (!ops.moveNode(this.doc.root, node, target, zone)) return false;
      }
      if (zone === "child") target.collapsed = false;
      // When the move leaves the same order, it is not kept as a change
      return serializeMarkdown(this.doc) !== before;
    });
  }

  /** Reorders one up or down among siblings. */
  reorder(ref: NodeRef, delta: -1 | 1): boolean {
    this.settleInput("reorder");
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    return this.mutate(() => ops.reorder(this.doc.root, node, delta));
  }

  // ------------------------------------------------------------------ Commit input

  /**
   * Ends the input of one line. shown is the line shown when input started (with marker); input is the text of the input field.
   * Discards if commit is false. explicit means committed with Enter or Tab (only then is a marker-only empty node created or emptied).
   * rename is the root's new name (the outside is asked to rename the file). failure is why it could not be placed and was reverted.
   */
  finishLine(
    id: number,
    input: { shown: string; text: string; commit: boolean; explicit: boolean },
  ): { rename: string | null; failure: Failure | null } {
    this.settleInput("finishLine");
    const node = this.nodes.get(id);
    const draft = this.draft?.id === id ? this.draft : null;
    this.draft = null;
    if (!node) return { rename: null, failure: null };
    if (!node.parent) {
      // The root is the file name. It has no marker
      const text = normalizeTitle(input.text);
      return { rename: input.commit && text && text !== node.text ? text : null, failure: null };
    }
    const plan = planLine(node, input.shown, input.text, input.explicit, draft !== null);
    const apply = (): boolean => {
      if (plan.literal) node.text = plan.text;
      else if (!ops.applyLine(this.doc.root, node, plan.line)) return false;
      return true;
    };
    return { rename: null, failure: this.land(node, draft, input.commit && plan.filled, plan.changed, apply) };
  }

  /**
   * Ends the input of several lines: that of code, a quote, a table or a comment, or that of another node into which the marker of one was typed.
   * The content without surrounding blank lines is written if it is non-empty and changed. A table without its delimiter row gets one.
   * explicit is false when the edit was left without committing it: then a block of which only the marker was typed is dropped.
   */
  finishBlock(id: number, input: { text: string; commit: boolean; explicit?: boolean }): { failure: Failure | null } {
    this.settleInput("finishBlock");
    const { commit, explicit = true } = input;
    const node = this.nodes.get(id);
    if (!node?.parent) return { failure: null };
    const text = normalizeBlock(input.text);
    const own = isMultiline(node);
    const kind = blockKind(text);
    const written = commit && text !== "" && (own || explicit || !isBareBlock(text));
    if (!kind && !text.includes("\n") && (own ? parseLine(text).kind === "heading" : true)) {
      // One ordinary line: it is read like that of the one-line input. An item keeps the marker that was dropped when the block was opened
      const shown = own ? text : linePrefix(node) + node.text;
      const line = isListItem(node) ? linePrefix(node) + text : text;
      return { failure: this.finishLine(id, { shown, text: line, commit: written || (commit && text === ""), explicit }).failure };
    }
    const draft = this.draft?.id === id ? this.draft : null;
    this.draft = null;
    const body = completeTable(text);
    // Lines that are no block by themselves are written apart from what is around them, and read again as what they are
    const line = { ...parseLine(""), kind: kind ?? (own ? node.kind : "quote"), text: body };
    const apply = () => (own ? ((node.text = body), true) : ops.applyLine(this.doc.root, node, line));
    return { failure: this.land(node, draft, written, !own || body !== node.text, apply) };
  }

  /** Writes what was typed into the node. A new node (draft) with no content that can stay is dropped as if it never existed. Returns why it could not be placed and was reverted. */
  private land(node: MapNode, draft: EditorState["draft"], filled: boolean, changed: boolean, apply: () => boolean): Failure | null {
    const applyAndOpen = (): boolean => {
      if (!apply()) return false;
      for (let p = node.parent; p; p = p.parent) p.collapsed = false;
      return true;
    };
    if (!draft) return filled && changed && !this.mutate(applyAndOpen, node.id) ? "cannotPlace" : null;
    if (filled && applyAndOpen()) {
      relink(this.doc.root);
      this.commit(draft.snapshot, node.id);
      return null;
    }
    this.restore(draft.snapshot);
    this.emit({ tree: true, restored: true });
    return filled ? "cannotPlace" : null;
  }
}
