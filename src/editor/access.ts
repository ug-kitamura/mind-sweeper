/**
 * The narrower forms in which the screen side gets the editor.
 *
 * `Editor` satisfies both. The whole of it is held only by the coordinator and the commands part of the screen
 * (`npm run check:structure`), so a part that calls something else than what is written here fails the type check.
 */
import type { ReadonlyNode } from "../domain/tree";
import type { Failure, NodeRef, PendingInput } from "./state";

/** A heading of the note as Obsidian's outline pairs with it: by the line it starts on in the Markdown as `text()` gives it (0-based). */
export interface HeadingFold {
  line: number;
  folded: boolean;
  hasChildren: boolean;
}

/** What can be read of the open note. Nothing here changes the note, the selection, the folds or the undo records, and nothing notifies. */
export interface EditorReader {
  readonly root: ReadonlyNode;
  node(id: number): ReadonlyNode | undefined;
  has(id: number): boolean;
  /** The node selected last. It is the target of key operations. */
  readonly selectedId: number;
  readonly selected: ReadonlyNode;
  /** The order of selection, only while several are selected (the last is selectedId). Empty when only one is selected. */
  readonly picked: readonly number[];
  /** The nodes an operation acts on. With several selected, descendants of other selected nodes are dropped and the rest are in document order. */
  selection(): ReadonlyNode[];
  /** The targets of marks and icons: the selected nodes (all of them when several), except the root, code, quotes and tables. */
  markable(): ReadonlyNode[];
  /** View-only mode (while presenting). */
  readonly readOnly: boolean;
  /** Whether there is a new node whose title is being typed. */
  readonly hasDraft: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The Markdown to write to the file. */
  text(): string;
  /** The node written on a line of that Markdown (0-based). null for a line before the first node. */
  nodeAtLine(line: number): ReadonlyNode | null;
  /** The first line of the heading a node is under (its own when it is a heading). null when it is under none. */
  headingLine(ref: NodeRef): number | null;
  foldedPaths(): string[];
  /** Every heading of the note in document order: the line it starts on, whether its node is folded, whether it has children. */
  headingFolds(): HeadingFold[];
}

/** The session of an open input field: from the preparation to the commit. Only the input field part gets it, because it owns the field. */
export interface InputSession {
  /** Preparation before editing: commits the input of another node, unfolds ancestors and selects the node. false when editing cannot start. */
  prepareEdit(ref: NodeRef): boolean;
  /** Input started. */
  beginInput(input: PendingInput): void;
  /** Input ended (called before what was typed is handed over). */
  endInput(input: PendingInput): void;
  /** Hands over what was typed in a one-line field. rename is the root's new name; failure is why it could not be placed and was reverted. */
  finishLine(
    id: number,
    input: { shown: string; text: string; commit: boolean; explicit: boolean },
  ): { rename: string | null; failure: Failure | null };
  /** Hands over what was typed in a field of several lines. failure as above. */
  finishBlock(id: number, input: { text: string; commit: boolean; explicit?: boolean }): { failure: Failure | null };
}
