import { App, TFile, prepareFuzzySearch } from "obsidian";
import { isNote, matchingTargets, nearestTargets } from "../domain/link-targets";
import type { LinkSuggestion } from "../ui/ports/host";
import { linkTo } from "./file-import";
import { folderOfFile } from "./vault-paths";

/** How a file is named in a row. The one place that decides how the extension of a file that is not a note is shown. */
function rowName(file: TFile): Pick<LinkSuggestion, "title" | "label"> {
  return { title: file.basename, label: isNote(file) ? "" : file.extension.toUpperCase() };
}

/**
 * Suggestions for "[[": every file of the vault that Obsidian knows. Which ones and in which order is in domain/link-targets.ts.
 * source is the current note's path (used to tell which files are near, and to decide how the link is written).
 */
export function suggestLinks(app: App, source: string, query: string): LinkSuggestion[] {
  const files = app.vault.getFiles();
  const text = query.trim();
  const around = { open: source, recent: app.workspace.getLastOpenFiles() };
  const targets = text
    ? matchingTargets(files, text, prepareFuzzySearch(text), around)
    : nearestTargets(files, around).map((file) => ({ file, matches: [] }));
  return targets.map(({ file, matches }) => {
    const folder = folderOfFile(file);
    return { ...rowName(file), matches, note: folder && folder + "/", insert: () => linkTo(app, file, source) };
  });
}
