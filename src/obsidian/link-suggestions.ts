import { App, prepareFuzzySearch } from "obsidian";
import { isNote, matchingTargets, recentTargets } from "../domain/link-targets";
import type { LinkSuggestion } from "../ui/ports/host";
import { linkTo } from "./file-import";
import { folderOfFile } from "./vault-paths";

/**
 * Suggestions for "[[": every file of the vault that Obsidian knows. Which ones and in which order is in domain/link-targets.ts.
 * source is the current note's path (used to leave it out while nothing is typed, and to decide how the link is written).
 */
export function suggestLinks(app: App, source: string, query: string): LinkSuggestion[] {
  const files = app.vault.getFiles();
  const text = query.trim();
  const targets = text
    ? matchingTargets(files, text, prepareFuzzySearch(text))
    : recentTargets(files, app.workspace.getLastOpenFiles(), source);
  return targets.map((file) => ({
    title: file.basename,
    note: folderOfFile(file),
    label: isNote(file) ? "" : file.extension.toUpperCase(),
    insert: linkTo(app, file, source),
  }));
}
