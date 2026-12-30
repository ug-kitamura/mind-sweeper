import { IndentUnit, MapNode, walk } from "../domain/tree";

/** Where the view of the map was: the zoom, and the point of the map at the center of the pane. The editor only carries it for the screen and never reads it. */
export interface MapView {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** The record of a change of the note: the whole tree and the selection at that time. */
export interface Snapshot {
  root: MapNode;
  /** The indent the note uses. It changes when nested lines disappear, so it is restored together with the tree. */
  indent: IndentUnit | null;
  selectedId: number;
  picked: number[];
}

/**
 * The record of a step that changes folds alone. It holds no tree: such a step leaves the tree as it is, and every other record
 * brings its own tree with its own node numbers. So when this record is the next one to go back to, the tree is the one it was taken on.
 */
export interface FoldStep {
  /** The folded nodes that have children. */
  folded: readonly number[];
  selectedId: number;
  picked: readonly number[];
  /** The step fits the view itself ("Expand all", "Collapse all"). It says something about the step, not about this state. */
  fitted: boolean;
  /** Where the view was at that time. Only for a step that fits the view. null when it is not known. */
  view: MapView | null;
}

export type UndoRecord = Snapshot | FoldStep;

export const isFoldStep = (record: UndoRecord): record is FoldStep => "folded" in record;

/** The numbers of the folded nodes that have children. */
export function foldedIds(root: MapNode): number[] {
  const ids: number[] = [];
  walk(root, (n) => void (n.collapsed && n.children.length && ids.push(n.id)));
  return ids;
}

/** Folds exactly the nodes with these numbers. A number that is not in the tree is skipped. */
export function foldOnly(root: MapNode, ids: readonly number[]): void {
  const folded = new Set(ids);
  walk(root, (n) => void (n.collapsed = n.children.length > 0 && folded.has(n.id)));
}

/**
 * The undo and redo records of a note, taken out to be kept while the map shows something else.
 * The outside holds it without looking inside, and hands it back when the same note is loaded again.
 */
export interface KeptHistory {
  /** The Markdown of the note when the records were taken out. They fit only a note with exactly this text. */
  readonly text: string;
  /**
   * The tree of the note at that time. A load that uses the records gives its nodes the same numbers, so that the records and
   * the screen go on referring to the same nodes (otherwise the first undo would rebuild every node on screen).
   */
  readonly root: MapNode;
  readonly undo: readonly UndoRecord[];
  readonly redo: readonly UndoRecord[];
}

/** How many changes of the note can be undone. */
export const UNDO_LIMIT = 100;
/** How many steps can be undone in all, the steps of folds alone included. */
export const STEP_LIMIT = 500;

/** The undo and redo records. */
export class History {
  private undoStack: UndoRecord[] = [];
  private redoStack: UndoRecord[] = [];
  /** How many records have been pushed so far (it only grows; used to tell whether a step recorded anything). */
  recorded = 0;

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Pushes the record from before a change. Clears redo. */
  record(before: UndoRecord): void {
    this.undoStack.push(before);
    this.recorded++;
    let changes = this.undoStack.filter((r) => !isFoldStep(r)).length;
    while (changes > UNDO_LIMIT || this.undoStack.length > STEP_LIMIT) {
      const oldest = this.undoStack.shift();
      if (oldest && !isFoldStep(oldest)) changes--;
    }
    this.redoStack = [];
  }

  /** Takes the previous record. The current state, which current gives in the form of the record taken, is pushed to redo. null if there is none. */
  undo(current: (taken: UndoRecord) => UndoRecord): UndoRecord | null {
    const taken = this.undoStack.pop();
    if (!taken) return null;
    this.redoStack.push(current(taken));
    return taken;
  }

  /** Takes the record to redo. The current state is pushed to undo, as in `undo`. null if there is none. */
  redo(current: (taken: UndoRecord) => UndoRecord): UndoRecord | null {
    const taken = this.redoStack.pop();
    if (!taken) return null;
    this.undoStack.push(current(taken));
    return taken;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  /** The records to keep, for a note whose Markdown is text and whose tree is root. null when there is nothing to undo or redo. */
  keep(text: string, root: MapNode): KeptHistory | null {
    if (!this.undoStack.length && !this.redoStack.length) return null;
    return { text, root, undo: [...this.undoStack], redo: [...this.redoStack] };
  }

  /** Replaces the records with kept ones. */
  adopt(kept: KeptHistory): void {
    this.undoStack = [...kept.undo];
    this.redoStack = [...kept.redo];
  }
}
