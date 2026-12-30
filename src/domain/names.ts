/** Rules for file names. */
import { splitIcon } from "./icons";
import { embedsToLinks } from "./links";
import { findMedia, stripMedia } from "./media";

/** Characters that cannot be used in a file name. Characters that cannot be written in an Obsidian link are avoided too. */
const BAD_CHARS = /[\\/:*?"<>|#^[\]]/g;

/** Whether the name contains characters that cannot be used in a file name. */
export function hasBadNameChars(name: string): boolean {
  return name.search(BAD_CHARS) >= 0;
}

/** Replaces characters that cannot be used in a file name with `_`. */
export function replaceBadNameChars(name: string): string {
  return name.replace(BAD_CHARS, "_");
}

/** Replaces characters that cannot be used in a file name, and control characters (U+0000 to U+001F), with `_`. */
function safeName(text: string): string {
  return Array.from(replaceBadNameChars(text), (ch) => (ch.charCodeAt(0) < 0x20 ? "_" : ch)).join("");
}

/** The path joining a folder and a name. At the top of the vault (empty string), just the name. */
export function joinPath(folder: string, name: string): string {
  return folder ? `${folder}/${name}` : name;
}

/** Splits a name into the part before the extension and the extension (from the dot on). A name that starts with a dot, or has no dot, is all "before". */
export function splitExtension(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? { base: name.slice(0, dot), ext: name.slice(dot) } : { base: name, ext: "" };
}

/** The n-th name to try when the same name exists ("name 1.png", "name 2.png", …). */
export function numberedName(base: string, ext: string, n: number): string {
  return `${base} ${n}${ext}`;
}

/** Year, month, day, hour, minute and second written together (20261223125000). */
export function timestamp(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}

/**
 * The name for an imported file placed in the vault. Characters that cannot be written in a link become `_`. image.png when there is no name.
 * A clipboard image (one named image, such as a screenshot) gets "Pasted image YYYYMMDDHHmmss", the same as Obsidian.
 */
export function importName(name: string, pasted: boolean, now: Date): { base: string; ext: string } {
  const split = splitExtension(replaceBadNameChars(name || "image.png"));
  if (pasted && /^image$/i.test(split.base)) split.base = "Pasted image " + timestamp(now);
  return split;
}

/** Where imported images and videos are saved. note: the same folder as the note; assets: the folder `assets` beside the note; obsidian: where Obsidian puts new attachments. */
export const MEDIA_TARGETS = ["note", "assets", "obsidian"] as const;
export type MediaTarget = (typeof MEDIA_TARGETS)[number];

/** The name of the folder beside the note that the choice "assets" saves to. */
export const MEDIA_FOLDER = "assets";

/**
 * The folder an imported file is copied to. Only images and videos follow the setting; every other file goes to the note's folder.
 * null means "ask Obsidian" (its setting for new attachments decides).
 */
export function importFolder(noteFolder: string, media: boolean, target: MediaTarget): string | null {
  if (!media || target === "note") return noteFolder;
  return target === "assets" ? joinPath(noteFolder, MEDIA_FOLDER) : null;
}
const NAME_LIMIT = 40;

/**
 * The name of an exported file (without extension). The whole map uses the note's name; a branch uses "note name - node text".
 * Icons, embeds of images and videos, and formatting markers are removed from the node's text. Links, and other embeds, leave their text.
 */
export function exportName(note: string, nodeText: string | null): string {
  const base = safeName(note).trim() || "mindmap";
  if (nodeText === null) return base;
  const rest = splitIcon(nodeText.split("\n")[0]).rest;
  const plain = embedsToLinks(stripMedia(rest, findMedia(rest)))
    // The leading markers of quotes, tables and code
    .replace(/^[>|`~\s]+/, "")
    .replace(/\[\[(.*?)\]\]/g, (_match, inside: string) => inside.slice(inside.indexOf("|") + 1))
    .replace(/\[((?:\\.|[^\\\]])*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/(\*\*|__|==|~~|`)/g, "")
    .replace(/\*([^*\s][^*]*)\*/g, "$1")
    // Escaped characters
    .replace(/\\([!-/:-@[-`{-~])/g, "$1");
  const text = safeName(plain).replace(/\s+/g, " ").trim();
  const short = Array.from(text).slice(0, NAME_LIMIT).join("").trim();
  return short ? `${base} - ${short}` : base;
}

/** Where exported files are saved. note: the same folder as the note; out: the folder `out` beside the note; ask: where a save dialog says. */
export const EXPORT_TARGETS = ["note", "out", "ask"] as const;
export type ExportTarget = (typeof EXPORT_TARGETS)[number];

/** The name of the folder beside the note that the choice "out" saves to. */
export const EXPORT_FOLDER = "out";

/**
 * The folder inside the vault an exported file is saved to when no dialog decides the place.
 * Only "out" leaves the note's folder ("ask" falls back to the note's folder where no dialog is available).
 */
export function exportFolder(noteFolder: string, target: ExportTarget): string {
  return target === "out" ? joinPath(noteFolder, EXPORT_FOLDER) : noteFolder;
}
