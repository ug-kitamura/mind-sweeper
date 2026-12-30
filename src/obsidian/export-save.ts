import { App, TFile, normalizePath } from "obsidian";
import { ExportTarget, exportFolder, exportName, splitExtension } from "../domain/names";
import type { ReadonlyNode } from "../domain/tree";
import type { MindMap } from "../ui/mind-map";
import type { Translate } from "../ui/rules/i18n";
import { ExportFormat, pdfBytes, pngBytes } from "../ui/widgets/export-image";
import { saveWithDialog } from "./desktop";
import { folderOfFile, freePath, vaultBasePath } from "./vault-paths";

/** What exporting needs. */
export interface ExportContext {
  app: App;
  map: MindMap;
  /** The open note. It decides the file name and the folder to save to. */
  source: TFile;
  t: Translate;
  /** The export location setting. */
  exportTo: ExportTarget;
}

/** Saves a node and its visible descendants as PNG or PDF. Progress and result are shown at the bottom right of the map. */
export async function exportNode(ctx: ExportContext, node: ReadonlyNode, format: ExportFormat): Promise<void> {
  const { map, source, t } = ctx;
  // Messages go to the bottom right of the map, not to Obsidian's notices
  // When done, the progress message is replaced in place by the result
  const message = map.showMessage(t("exporting"), 0);
  try {
    const image = await map.exportImage(node);
    if (image === "too-many") {
      message.set(t("exportTooMany"));
      return;
    }
    if (!image) {
      // The map it was asked for is gone: another note was loaded, or the view was closed (then there is no place for a message)
      if (!map.isDestroyed) message.set(t("exportFailed"));
      return;
    }
    const bytes = format === "png" ? await pngBytes(image) : await pdfBytes(image);
    const name = exportName(source.basename, node.parent ? node.text : null) + "." + format;
    const saved = await save(ctx, name, format, bytes);
    if (saved) message.set(t("exported") + saved);
    else message.hide();
  } catch (error) {
    console.error(error);
    message.set(t("exportFailed"));
  }
}

/**
 * Saves the exported file. Returns where it was saved. null when cancelled.
 * By default it is saved in the same folder as the note (a number is added for a duplicate name).
 * With "The out folder beside the note" it is saved in the folder `out` there, which is created with the first file.
 * When the setting is "Ask every time" and a save dialog is available (desktop), it is saved where the dialog says.
 */
async function save(ctx: ExportContext, name: string, format: ExportFormat, bytes: ArrayBuffer): Promise<string | null> {
  const { app, source } = ctx;
  const ask = ctx.exportTo === "ask" ? saveWithDialog() : null;
  if (ask) {
    const options = {
      defaultPath: dialogPath(app, name, source),
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    };
    return ask(options, bytes);
  }
  const { base, ext } = splitExtension(name);
  // "Ask every time" without a dialog falls back to the note's folder
  const folder = exportFolder(folderOfFile(source), ctx.exportTo);
  if (folder && !app.vault.getAbstractFileByPath(normalizePath(folder))) await app.vault.createFolder(normalizePath(folder));
  const path = freePath(app, folder, base, ext);
  await app.vault.createBinary(path, bytes);
  return path;
}

/**
 * The initial location for the save dialog: that name inside the note's folder (absolute path).
 * Where the vault's location is unknown, just the name (the OS opens the folder used last).
 */
function dialogPath(app: App, name: string, source: TFile): string {
  const base = vaultBasePath(app);
  if (base === null) return name;
  const sep = base.includes("\\") ? "\\" : "/";
  return [base.replace(/[\\/]+$/, ""), ...folderOfFile(source).split("/").filter(Boolean), name].join(sep);
}
