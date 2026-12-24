import { App, TFile, getLinkpath } from "obsidian";

/**
 * Obsidian の中のドラッグ（ファイルの一覧からファイルを運ぶなど）で、運んでいる保管庫のファイルを読む。
 * 運んでいる物は app.dragManager が持っている。公開されている API ではないので、使う分だけ型を付け、
 * 形を 1 つずつ確かめて読む。読めなければ null を返す（呼ぶ側は、何もしない）。
 */

/** app.dragManager のうち、使う分だけ。 */
interface DragManagerLike {
  /** 今運んでいる物。 */
  draggable?: unknown;
  /** Obsidian 1.16.1 から。そのイベントのドラッグで運んでいる物（終わったばかりのドラッグも返す）。 */
  getDraggable?(event: DragEvent): unknown;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * 運んでいる保管庫のファイル。ファイルを 1 つ（type が file）、複数（files。フォルダは除く）、
 * リンク（link。リンク先のファイルが見つかるときだけ）を読む。フォルダだけ、ほかの物、何も運んでいないときは null。
 * sourcePath は、リンク先を探すときの、もとのノートの場所（運んでいる物が教えないとき）。
 */
export function draggedVaultFiles(app: App, event: DragEvent, sourcePath: string): TFile[] | null {
  const manager = (app as unknown as { dragManager?: DragManagerLike | null }).dragManager;
  if (!manager) return null;
  const draggable = record(typeof manager.getDraggable === "function" ? manager.getDraggable(event) : manager.draggable);
  if (!draggable) return null;
  const files: TFile[] = [];
  if (draggable.type === "file") {
    if (draggable.file instanceof TFile) files.push(draggable.file);
  } else if (draggable.type === "files") {
    const list: unknown[] = Array.isArray(draggable.files) ? draggable.files : [];
    for (const file of list) if (file instanceof TFile) files.push(file);
  } else if (draggable.type === "link") {
    const from = typeof draggable.sourcePath === "string" ? draggable.sourcePath : sourcePath;
    const file =
      draggable.file instanceof TFile
        ? draggable.file
        : typeof draggable.linktext === "string"
          ? app.metadataCache.getFirstLinkpathDest(getLinkpath(draggable.linktext), from)
          : null;
    if (file) files.push(file);
  }
  return files.length ? files : null;
}
