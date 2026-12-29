import { debounce } from "obsidian";
import { MEDIA_TARGETS, MediaTarget } from "../domain/names";
import { DEFAULT_INDENT, INDENT_UNITS } from "../domain/tree";
import { EXPORT_TARGETS, ExportTarget } from "../domain/names";
import type { MapOptions, ViewState } from "../ui/ports/host";
import { LANGUAGE_SETTINGS, LanguageSetting } from "../ui/rules/i18n";

/** The export location. note: the same folder as the note; ask: show a save dialog every time. */

/** What is remembered in `data.json`. The names and shapes of the fields stay the same as in earlier versions of `data.json`. */
export interface PluginData extends MapOptions {
  exportTo: ExportTarget;
  /** Where images and videos brought in from outside the vault are saved. */
  importMediaTo: MediaTarget;
  /** The language of the strings. auto follows Obsidian's language. */
  language: LanguageSetting;
  /** The folded nodes, per file. A file that was opened as a map has an entry, empty when nothing is folded. */
  folds: Record<string, string[]>;
  /** The zoom, position and selected node, per file. */
  views: Record<string, ViewState>;
}

export const DEFAULT_DATA: PluginData = {
  nodeMaxChars: 50,
  bodyMaxHeight: 220,
  animate: true,
  paletteOpen: true,
  defaultIndent: DEFAULT_INDENT,
  exportTo: "note",
  importMediaTo: "note",
  language: "auto",
  folds: {},
  views: {},
};

/** The maximum number of files whose fold and view state are remembered. */
const FILE_LIMIT = 300;

/** Drops the oldest ones to fit the limit. */
function trim(record: Record<string, unknown>): void {
  const paths = Object.keys(record);
  for (const old of paths.slice(0, Math.max(0, paths.length - FILE_LIMIT))) delete record[old];
}

/**
 * The owner of the stored data (settings, and per-file fold and view state).
 * The means of reading and writing (Obsidian's loadData and saveData) are received on construction.
 */
export class StoredData {
  data: PluginData = { ...DEFAULT_DATA, folds: {}, views: {} };

  /** For things that change in quick succession (folds, view position), wait 1 second and write them together. */
  private saveSoon: () => void;

  constructor(
    private read: () => Promise<unknown>,
    private write: (data: PluginData) => Promise<void>,
  ) {
    this.saveSoon = debounce(() => void this.write(this.data), 1000, true);
  }

  /** Reads `data.json`. Missing fields are filled with defaults. */
  async load(): Promise<void> {
    const stored = ((await this.read()) ?? {}) as Partial<PluginData>;
    this.data = {
      ...DEFAULT_DATA,
      ...stored,
      folds: { ...(stored.folds ?? {}) },
      views: { ...(stored.views ?? {}) },
    };
    // An unknown indent (from a hand-edited data.json, for example) goes back to the default
    if (!INDENT_UNITS.includes(this.data.defaultIndent)) this.data.defaultIndent = DEFAULT_INDENT;
    // An unknown export location goes back to the note's folder
    if (!EXPORT_TARGETS.includes(this.data.exportTo)) this.data.exportTo = "note";
    // An unknown language goes back to "Follow Obsidian"
    if (!LANGUAGE_SETTINGS.includes(this.data.language)) this.data.language = "auto";
    // An unknown place for imported images and videos goes back to the note's folder
    if (!MEDIA_TARGETS.includes(this.data.importMediaTo)) this.data.importMediaTo = "note";
    // The "node direction" of earlier versions is not used (nodes go to the right only). The maximum width changed from px to characters
    delete (this.data as { layout?: unknown }).layout;
    delete (this.data as { nodeMaxWidth?: unknown }).nodeMaxWidth;
  }

  /** Writes now (when a value changed in the settings tab). */
  save(): Promise<void> {
    return this.write(this.data);
  }

  /**
   * Remembers the folded nodes of that note. An empty list is remembered too: a note with no entry was never opened as a map,
   * and only such a note is folded by its size when it is opened.
   */
  setFolds(path: string, folds: string[]): void {
    delete this.data.folds[path];
    this.data.folds[path] = folds;
    trim(this.data.folds);
    this.saveSoon();
  }

  /** Remembers the zoom, position and selected node of that note. */
  setView(path: string, view: ViewState): void {
    delete this.data.views[path];
    this.data.views[path] = view;
    trim(this.data.views);
    this.saveSoon();
  }

  /** Remembers whether the panel is open. true if it changed. */
  setPaletteOpen(open: boolean): boolean {
    if (this.data.paletteOpen === open) return false;
    this.data.paletteOpen = open;
    this.saveSoon();
    return true;
  }

  /** When a note is renamed or moved, moves what is remembered to the new path. */
  renamed(oldPath: string, newPath: string): void {
    const folds = this.data.folds[oldPath];
    const view = this.data.views[oldPath];
    if (!folds && !view) return;
    delete this.data.folds[oldPath];
    delete this.data.views[oldPath];
    if (folds) this.data.folds[newPath] = folds;
    if (view) this.data.views[newPath] = view;
    this.saveSoon();
  }

  /** When a note is deleted, drops what is remembered too. */
  deleted(path: string): void {
    if (!this.data.folds[path] && !this.data.views[path]) return;
    delete this.data.folds[path];
    delete this.data.views[path];
    this.saveSoon();
  }
}
