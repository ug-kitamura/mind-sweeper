import { App, TFile, prepareFuzzySearch } from "obsidian";
import type { LinkSuggestion } from "../ui/ports/host";
import { folderOfFile } from "./vault-paths";

/** The number of suggestions shown at once. */
const LIMIT = 20;

/**
 * Suggestions for "[[". Returns note names in order of match to the typed text. With nothing typed, most recently opened first.
 * source is the current note's path (excluded from the suggestions and used to decide how the link is written).
 */
export function suggestLinks(app: App, source: string, query: string): LinkSuggestion[] {
  const files = app.vault.getMarkdownFiles();
  let hits: TFile[];
  const text = query.trim();
  if (!text) {
    const recent = app.workspace.getLastOpenFiles();
    const order = new Map(recent.map((path, i) => [path, i]));
    hits = files
      .filter((f) => f.path !== source)
      .sort((a, b) => (order.get(a.path) ?? Infinity) - (order.get(b.path) ?? Infinity) || b.stat.mtime - a.stat.mtime)
      .slice(0, LIMIT);
  } else {
    const search = prepareFuzzySearch(text);
    // When the text includes a folder (it has a "/"), compare against the whole path
    const byPath = text.includes("/");
    const scored: { file: TFile; score: number }[] = [];
    for (const file of files) {
      const hit = search(byPath ? file.path : file.basename);
      if (hit) scored.push({ file, score: hit.score });
    }
    hits = scored
      .sort((a, b) => b.score - a.score || a.file.basename.length - b.file.basename.length)
      .slice(0, LIMIT)
      .map((s) => s.file);
  }
  return hits.map((file) => ({
    title: file.basename,
    note: folderOfFile(file),
    // The link form ([[name]] or [name](path)) follows Obsidian's settings
    insert: app.fileManager.generateMarkdownLink(file, source),
  }));
}
