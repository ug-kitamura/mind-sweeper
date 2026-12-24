import { App, FileSystemAdapter, TFile, normalizePath } from "obsidian";
import { joinPath, numberedName } from "../domain/names";

/** 保管庫の中の場所の、Obsidian に聞かないと決まらない所。名前の決まりそのものは `domain/names.ts`。 */

/** そのファイルのあるフォルダ（保管庫の中のパス）。保管庫の直下なら、空の文字。 */
export function folderOfFile(file: TFile): string {
  return file.parent && !file.parent.isRoot() ? file.parent.path : "";
}

/** そのフォルダで、まだ使われていないパス。同じ名前があれば、後ろに番号を付ける（「名前 1.png」）。 */
export function freePath(app: App, folder: string, base: string, ext: string): string {
  let path = normalizePath(joinPath(folder, base + ext));
  for (let n = 1; app.vault.getAbstractFileByPath(path); n++) path = normalizePath(joinPath(folder, numberedName(base, ext, n)));
  return path;
}

/** 保管庫のフォルダの、PC の上での場所。分からない環境（モバイルなど）では null。 */
export function vaultBasePath(app: App): string | null {
  const adapter = app.vault.adapter;
  return adapter instanceof FileSystemAdapter ? adapter.getBasePath() : null;
}
