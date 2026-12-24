import { IndentUnit, MapNode } from "../domain/tree";

/** 元に戻すための記録。木と、そのときの選択。 */
export interface Snapshot {
  root: MapNode;
  /** ノートが使っている字下げ。入れ子の行が無くなると変わるので、木と一緒に戻す。 */
  indent: IndentUnit | null;
  selectedId: number;
  picked: number[];
}

export const UNDO_LIMIT = 100;

/** 元に戻す・やり直すの記録。 */
export class History {
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];

  /** 変更の前の記録を積む。やり直しは空にする。 */
  record(before: Snapshot): void {
    this.undoStack.push(before);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  /** 1 つ前の記録を取り出す。今の状態は、やり直しに積む。無ければ null。 */
  undo(current: () => Snapshot): Snapshot | null {
    const snap = this.undoStack.pop();
    if (!snap) return null;
    this.redoStack.push(current());
    return snap;
  }

  /** やり直す記録を取り出す。今の状態は、元に戻す記録に積む。無ければ null。 */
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
