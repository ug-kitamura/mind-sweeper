import { App, TFile, getLinkpath, normalizePath } from "obsidian";
import { namedLink } from "../domain/links";
import { mediaKind } from "../domain/media";
import { MediaTarget, importFolder, importName } from "../domain/names";
import type { MapMessage } from "../ui/ports/host";
import type { Translate } from "../ui/rules/i18n";
import { droppedFilePath } from "./desktop";
import { folderOfFile, freePath, vaultBasePath } from "./vault-paths";

/**
 * Importing files. A file outside the vault is copied to the note's folder (an image or a video to the place the setting names).
 * A file inside the vault is referenced without copying.
 * Either way the result is the text to write in a node (an embed or a link).
 */

/** How long after a copy starts before "Copying…" is shown. If it finishes sooner, nothing is shown. */
const COPYING_WAIT_MS = 500;

/** What importing needs. */
export interface ImportContext {
  app: App;
  /** The open note. It decides the folder to copy to and how links are written. */
  source: TFile;
  /** Where images and videos are copied to (the setting). */
  mediaTo: MediaTarget;
  t: Translate;
  /** Shows a message at the bottom right of the map (Obsidian's notices are not used). With ms 0 it stays. */
  show(text: string, ms?: number): MapMessage | null;
}

/** Turns imported files into the text to write in a node, one per file. Those that could not be imported are skipped and reported. */
export async function importFiles(ctx: ImportContext, files: File[], pasted: boolean): Promise<string[]> {
  const { app, source, t } = ctx;
  const links: string[] = [];
  /** The names of the files created by copying, and of the files that could not be imported. */
  const copied: string[] = [];
  const failed: string[] = [];
  // Show progress only when the copy takes time (showing it for a quick copy would only flicker)
  let progress: MapMessage | null = null;
  let waiting = 0;
  for (const file of files) {
    try {
      // A file inside the vault is referenced as it is, without copying
      let target = vaultFileOf(app, file);
      if (!target) {
        if (!waiting && !progress) {
          waiting = window.setTimeout(() => (progress = ctx.show(t("copying"), 0)), COPYING_WAIT_MS);
        }
        target = await copyIntoVault(app, file, source, pasted, ctx.mediaTo);
        copied.push(target.name);
      }
      links.push(linkTo(app, target, source.path));
    } catch (error) {
      console.error(error);
      failed.push(file.name);
    }
  }
  window.clearTimeout(waiting);
  // The names for the message: the first name and the count of the rest (photo.png and 2 more)
  const namesOf = (names: string[]) =>
    names[0] + (names.length > 1 ? t("andMore").replace("{n}", String(names.length - 1)) : "");
  // One message per import (none if nothing was copied)
  const shown = progress as MapMessage | null;
  if (copied.length) {
    const text = t("copied") + namesOf(copied);
    if (shown) shown.set(text);
    else ctx.show(text);
  } else shown?.hide();
  if (failed.length) ctx.show(t("importFailed") + namesOf(failed));
  return links;
}

/** The text to write in a node for vault files dragged from inside Obsidian (from the file explorer, for example). Nothing is copied. */
export function draggedLinks(app: App, event: DragEvent, source: TFile): string[] | null {
  const files = draggedVaultFiles(app, event, source.path);
  return files ? files.map((file) => linkTo(app, file, source.path)) : null;
}

/** The text that refers to a file. Images and videos are embeds (![[name]]), others are links ([[name]]), never without a text. The form follows Obsidian's settings. source is the path of the note it is written in. */
export function linkTo(app: App, file: TFile, source: string): string {
  // generateMarkdownLink returns a "!" for anything that is not a note, so remove it first and add it only for images and videos
  const link = app.fileManager.generateMarkdownLink(file, source).replace(/^!/, "");
  return mediaKind(file.name) !== null ? "!" + link : namedLink(link, file.name);
}

/**
 * Copies into the vault: to the note's folder, or for an image or a video to the place the setting names.
 * If the name exists, a number is appended.
 */
async function copyIntoVault(app: App, file: File, source: TFile, pasted: boolean, mediaTo: MediaTarget): Promise<TFile> {
  const { base, ext } = importName(file.name, pasted, new Date());
  const folder = importFolder(folderOfFile(source), mediaKind(base + ext) !== null, mediaTo);
  // Obsidian's own place for new attachments: it creates the folder and numbers a duplicate name itself
  if (folder === null) {
    const path = await app.fileManager.getAvailablePathForAttachment(base + ext, source.path);
    return app.vault.createBinary(path, await file.arrayBuffer());
  }
  // The folder beside the note is created the first time something is saved there
  if (folder && !app.vault.getAbstractFileByPath(normalizePath(folder))) await app.vault.createFolder(normalizePath(folder));
  return app.vault.createBinary(freePath(app, folder, base, ext), await file.arrayBuffer());
}

/** The vault file, if the dropped file is inside the vault. null if unknown. */
function vaultFileOf(app: App, file: File): TFile | null {
  const root = vaultBasePath(app);
  if (root === null) return null;
  // If the original location is unknown, copy
  const full = droppedFilePath(file);
  if (!full) return null;
  const slash = (path: string) => path.replace(/\\/g, "/");
  const base = slash(root).replace(/\/$/, "") + "/";
  const path = slash(full);
  // Windows is case-insensitive
  if (!path.toLowerCase().startsWith(base.toLowerCase())) return null;
  const found = app.vault.getAbstractFileByPath(normalizePath(path.slice(base.length)));
  return found instanceof TFile ? found : null;
}

/**
 * Reads the vault files being dragged inside Obsidian (a file from the file explorer, for example).
 * What is being dragged is held by app.dragManager. It is not a public API, so only the parts used are typed,
 * and each shape is checked before reading. Returns null if it cannot be read (the caller then does nothing).
 */

/** Just the parts of app.dragManager that are used. */
interface DragManagerLike {
  /** What is being dragged now. */
  draggable?: unknown;
  /** Since Obsidian 1.16.1. What that event's drag carries (a drag that has just ended is returned too). */
  getDraggable?(event: DragEvent): unknown;
  /** The label shown at the pointer (on mobile, centered above the finger). Made for each drag, and moved after the map has seen the event. */
  ghostEl?: unknown;
}

const dragManagerOf = (app: App) => (app as unknown as { dragManager?: DragManagerLike | null }).dragManager;

/** The label Obsidian shows while something is dragged inside it. null if there is none on screen. */
export function draggedLabel(app: App): HTMLElement | null {
  const label = dragManagerOf(app)?.ghostEl as HTMLElement | null | undefined;
  return label?.isConnected && typeof label.getBoundingClientRect === "function" ? label : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * The vault files being dragged. Reads one file (type is file), several (files; folders are skipped),
 * or a link (link; only when the target file is found). null for folders only, other things, or nothing being dragged.
 * sourcePath is the source note's location for resolving a link target (when the dragged item does not say).
 */
function draggedVaultFiles(app: App, event: DragEvent, sourcePath: string): TFile[] | null {
  const manager = dragManagerOf(app);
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
