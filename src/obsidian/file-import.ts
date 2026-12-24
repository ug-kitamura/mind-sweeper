import { App, TFile, getLinkpath, normalizePath } from "obsidian";
import { mediaKind } from "../domain/media";
import { importName } from "../domain/names";
import type { MapMessage, Translate } from "../ui/ports";
import { droppedFilePath } from "./desktop";
import { folderOfFile, freePath, vaultBasePath } from "./vault-paths";

/**
 * ファイルの持ち込み。保管庫の外のファイルは、ノートと同じフォルダにコピーする。保管庫の中のファイルは、コピーせずに指す。
 * どちらも、ノードに書く文字（埋め込みかリンク）にして返す。
 */

/** コピーを始めてから「コピーしています…」を出すまでの待ち時間。これより早く終われば出さない。 */
const COPYING_WAIT_MS = 500;

/** 持ち込みに要る物。 */
export interface ImportContext {
  app: App;
  /** 開いているノート。コピー先のフォルダと、リンクの書き方を決める。 */
  source: TFile;
  t: Translate;
  /** マップの右下に知らせを出す（Obsidian の通知は使わない）。ms が 0 なら、出したままにする。 */
  show(text: string, ms?: number): MapMessage | null;
}

/** 持ち込まれたファイルを、ノードに書く文字にして、ファイルごとに返す。取り込めなかった物は、飛ばして知らせる。 */
export async function importFiles(ctx: ImportContext, files: File[], pasted: boolean): Promise<string[]> {
  const { app, source, t } = ctx;
  const links: string[] = [];
  /** コピーしてできたファイルの名前と、取り込めなかったファイルの名前。 */
  const copied: string[] = [];
  const failed: string[] = [];
  // コピーに時間がかかるときだけ、経過を出す（すぐ終わるときに出すと、ちらつくだけ）
  let progress: MapMessage | null = null;
  let waiting = 0;
  for (const file of files) {
    try {
      // 保管庫の中のファイルは、コピーせずにそのまま指す
      let target = vaultFileOf(app, file);
      if (!target) {
        if (!waiting && !progress) {
          waiting = window.setTimeout(() => (progress = ctx.show(t("copying"), 0)), COPYING_WAIT_MS);
        }
        target = await copyIntoVault(app, file, source, pasted);
        copied.push(target.name);
      }
      links.push(linkTo(app, target, source));
    } catch (error) {
      console.error(error);
      failed.push(file.name);
    }
  }
  window.clearTimeout(waiting);
  // 知らせに書く名前の並び。最初の名前と、残りの数（写真.png、ほか 2 個）
  const namesOf = (names: string[]) =>
    names[0] + (names.length > 1 ? t("andMore").replace("{n}", String(names.length - 1)) : "");
  // 知らせは、1 回の持ち込みにつき 1 つ（コピーした物が無ければ、出さない）
  const shown = progress as MapMessage | null;
  if (copied.length) {
    const text = t("copied") + namesOf(copied);
    if (shown) shown.set(text);
    else ctx.show(text);
  } else shown?.hide();
  if (failed.length) ctx.show(t("importFailed") + namesOf(failed));
  return links;
}

/** Obsidian の中から運んでいる保管庫のファイル（ファイルの一覧からのドラッグなど）の、ノードに書く文字。コピーはしない。 */
export function draggedLinks(app: App, event: DragEvent, source: TFile): string[] | null {
  const files = draggedVaultFiles(app, event, source.path);
  return files ? files.map((file) => linkTo(app, file, source)) : null;
}

/** ファイルを指す文字。画像と動画は埋め込み（![[名前]]）、ほかはリンク（[[名前]]）。書き方は Obsidian の設定に従う。 */
function linkTo(app: App, file: TFile, source: TFile): string {
  // generateMarkdownLink は、ノート以外には「!」を付けて返すので、いったん除いて、画像と動画にだけ付ける
  const link = app.fileManager.generateMarkdownLink(file, source.path).replace(/^!/, "");
  return mediaKind(file.name) !== null ? "!" + link : link;
}

/** ノートと同じフォルダにコピーする。同じ名前があれば、後ろに番号を付ける。 */
async function copyIntoVault(app: App, file: File, source: TFile, pasted: boolean): Promise<TFile> {
  const { base, ext } = importName(file.name, pasted, new Date());
  return app.vault.createBinary(freePath(app, folderOfFile(source), base, ext), await file.arrayBuffer());
}

/** 落としたファイルが保管庫の中にあれば、そのファイル。分からなければ null。 */
function vaultFileOf(app: App, file: File): TFile | null {
  const root = vaultBasePath(app);
  if (root === null) return null;
  // 元の場所が分からなければ、コピーする
  const full = droppedFilePath(file);
  if (!full) return null;
  const slash = (path: string) => path.replace(/\\/g, "/");
  const base = slash(root).replace(/\/$/, "") + "/";
  const path = slash(full);
  // Windows は大文字と小文字を区別しない
  if (!path.toLowerCase().startsWith(base.toLowerCase())) return null;
  const found = app.vault.getAbstractFileByPath(normalizePath(path.slice(base.length)));
  return found instanceof TFile ? found : null;
}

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
function draggedVaultFiles(app: App, event: DragEvent, sourcePath: string): TFile[] | null {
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
