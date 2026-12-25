import { App, FileSystemAdapter, TFile, normalizePath } from "obsidian";
import { joinPath, numberedName } from "../domain/names";

/** The parts of vault locations that only Obsidian can answer. The naming rules themselves are in `domain/names.ts`. */

/** The folder of that file (path inside the vault). An empty string at the top of the vault. */
export function folderOfFile(file: TFile): string {
  return file.parent && !file.parent.isRoot() ? file.parent.path : "";
}

/** A path not yet used in that folder. If the name exists, a number is appended ("name 1.png"). */
export function freePath(app: App, folder: string, base: string, ext: string): string {
  let path = normalizePath(joinPath(folder, base + ext));
  for (let n = 1; app.vault.getAbstractFileByPath(path); n++) path = normalizePath(joinPath(folder, numberedName(base, ext, n)));
  return path;
}

/** The location of the vault folder on the computer. null where it is unknown (mobile, for example). */
export function vaultBasePath(app: App): string | null {
  const adapter = app.vault.adapter;
  return adapter instanceof FileSystemAdapter ? adapter.getBasePath() : null;
}
