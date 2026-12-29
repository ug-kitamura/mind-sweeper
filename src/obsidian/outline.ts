import { App, TFile, resolveSubpath } from "obsidian";

/** The type of Obsidian's outline view (a core plugin). */
export const OUTLINE_VIEW_TYPE = "outline";
/** How long after the last reason the mark is set again (ms). The outline rebuilds its list 10 ms after the file's cache changes. */
const MARK_WAIT_MS = 100;

/**
 * The line (0-based) of the place Obsidian asks a view to show. The outline passes `line`; a link to a heading or a block
 * passes `subpath`, which is looked up in the file's cache. null when the state names no place (a restored pane, history).
 */
export function placeLine(app: App, file: TFile | null, state: unknown): number | null {
  if (!state || typeof state !== "object") return null;
  const { line, subpath } = state as { line?: unknown; subpath?: unknown };
  if (typeof line === "number" && Number.isFinite(line)) return line;
  if (typeof subpath !== "string" || !file) return null;
  const cache = app.metadataCache.getFileCache(file);
  return (cache && resolveSubpath(cache, subpath)?.start.line) ?? null;
}

// What is used of the outline view. None of it is public API, so every part is looked for before it is used.
type OutlineItem = {
  heading?: { position?: { start?: { line?: unknown } } };
  selfEl?: unknown;
  vChildren?: { children?: unknown };
};
type OutlineView = { file?: unknown; tree?: { root?: OutlineItem }; setHighlightedItem?: unknown };

function findItem(parent: OutlineItem | undefined, line: number): OutlineItem | undefined {
  const kids = parent?.vChildren?.children;
  if (!Array.isArray(kids)) return undefined;
  for (const kid of kids as OutlineItem[]) {
    if (kid.heading?.position?.start?.line === line) return kid.selfEl ? kid : undefined;
    const found = findItem(kid, line);
    if (found) return found;
  }
  return undefined;
}

/**
 * Marks, in every outline that shows this file, the heading that starts on the line (null removes the mark).
 * The outline marks headings only for the Markdown view, and offers no public way to set its mark; this calls its own
 * method. When the outline is not of the shape known here, nothing happens.
 */
export function markOutlineHeading(app: App, file: TFile, line: number | null): void {
  try {
    for (const leaf of app.workspace.getLeavesOfType(OUTLINE_VIEW_TYPE)) {
      const view = leaf.view as unknown as OutlineView;
      if (view.file !== file || typeof view.setHighlightedItem !== "function") continue;
      const item = line === null ? undefined : findItem(view.tree?.root, line);
      (view.setHighlightedItem as (item?: OutlineItem) => void).call(view, item);
    }
  } catch {
    // An outline of another shape. The mark is not shown
  }
}

/** Sets the mark a little later, once for several reasons in a row (the selection moved, the outline rebuilt its list). */
export class OutlineMark {
  private timer = 0;

  constructor(private mark: () => void) {}

  schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.mark(), MARK_WAIT_MS);
  }

  stop(): void {
    window.clearTimeout(this.timer);
  }
}
