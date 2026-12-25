import { IndentUnit, MapNode } from "../domain/tree";

/** A record for undo: the tree and the selection at that time. */
export interface Snapshot {
  root: MapNode;
  /** The indent the note uses. It changes when nested lines disappear, so it is restored together with the tree. */
  indent: IndentUnit | null;
  selectedId: number;
  picked: number[];
}

export const UNDO_LIMIT = 100;

/** The undo and redo records. */
export class History {
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];

  /** Pushes the record from before a change. Clears redo. */
  record(before: Snapshot): void {
    this.undoStack.push(before);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Takes the previous record. The current state is pushed to redo. null if there is none. */
  undo(current: () => Snapshot): Snapshot | null {
    const snap = this.undoStack.pop();
    if (!snap) return null;
    this.redoStack.push(current());
    return snap;
  }

  /** Takes the record to redo. The current state is pushed to undo. null if there is none. */
  redo(current: () => Snapshot): Snapshot | null {
    const snap = this.redoStack.pop();
    if (!snap) return null;
    this.undoStack.push(current());
    return snap;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
