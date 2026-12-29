import { IndentUnit, MapNode } from "../domain/tree";

/** Where the view of the map was: the zoom, and the point of the map at the center of the pane. The editor only carries it for the screen and never reads it. */
export interface MapView {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** A record for undo: the tree and the selection at that time. */
export interface Snapshot {
  root: MapNode;
  /** The indent the note uses. It changes when nested lines disappear, so it is restored together with the tree. */
  indent: IndentUnit | null;
  selectedId: number;
  picked: number[];
  /**
   * The step changes folds alone ("Expand all", "Collapse all"), not the note. It says something about the step, not about this state,
   * so undo and redo pass it on to the record they push on the other side.
   */
  foldsOnly: boolean;
  /** Where the view was at that time. Used only for a step of folds alone. null when it is not known. */
  view: MapView | null;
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
  readonly undo: readonly Snapshot[];
  readonly redo: readonly Snapshot[];
}

export const UNDO_LIMIT = 100;

/** The undo and redo records. */
export class History {
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  /** How many records have been pushed so far (it only grows; used to tell whether a step recorded anything). */
  recorded = 0;

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Pushes the record from before a change. Clears redo. */
  record(before: Snapshot): void {
    this.undoStack.push(before);
    this.recorded++;
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Takes the previous record. The current state is pushed to redo. null if there is none. */
  undo(current: () => Snapshot): Snapshot | null {
    const snap = this.undoStack.pop();
    if (!snap) return null;
    this.redoStack.push({ ...current(), foldsOnly: snap.foldsOnly });
    return snap;
  }

  /** Takes the record to redo. The current state is pushed to undo. null if there is none. */
  redo(current: () => Snapshot): Snapshot | null {
    const snap = this.redoStack.pop();
    if (!snap) return null;
    this.undoStack.push({ ...current(), foldsOnly: snap.foldsOnly });
    return snap;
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
