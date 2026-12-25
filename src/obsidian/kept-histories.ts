import type { KeptHistory } from "../editor/history";

/** The maximum number of notes whose undo history is kept after the map left them. */
export const KEPT_HISTORY_LIMIT = 20;

/**
 * The undo histories of notes the map has left (another note opened in the same tab, switched to the Markdown view, tab closed),
 * per file path. In memory only: nothing is written to disk, and it is gone when Obsidian is closed or reloaded.
 * Whether a kept history still fits the note is decided by the editor when it loads (`EditorState.load`).
 */
export class KeptHistories {
  /** In the order they were left; the first is the oldest. */
  private kept = new Map<string, KeptHistory>();

  /** Keeps the history of the note that was just left. */
  keep(path: string, history: KeptHistory): void {
    this.kept.delete(path);
    this.kept.set(path, history);
    for (const old of [...this.kept.keys()].slice(0, Math.max(0, this.kept.size - KEPT_HISTORY_LIMIT))) this.kept.delete(old);
  }

  /** Hands the history over to the map that opens the note. It is no longer kept here; the map gives it back when it leaves. */
  take(path: string): KeptHistory | null {
    const history = this.kept.get(path) ?? null;
    this.kept.delete(path);
    return history;
  }

  /** When a note is renamed or moved, the history follows it. */
  renamed(oldPath: string, newPath: string): void {
    const history = this.kept.get(oldPath);
    if (!history) return;
    this.kept.delete(oldPath);
    this.kept.set(newPath, history);
  }

  /** When a note is deleted, its history is dropped. */
  deleted(path: string): void {
    this.kept.delete(path);
  }
}
