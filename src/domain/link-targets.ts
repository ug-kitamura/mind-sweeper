/** Which files are suggested for "[[", and in which order. The files and the match function come from outside. */

/** Just what the rule reads of a file. */
export interface LinkFile {
  /** The path in the vault. */
  path: string;
  /** The name with the extension, and without it. */
  name: string;
  basename: string;
  extension: string;
  stat: { mtime: number };
}

/** How well a text matches what was typed (higher is better). null if it does not match. */
export type Match = (text: string) => { score: number } | null;

/** The number of suggestions shown at once. */
export const LINK_TARGETS = 8;

/** Of these, the places kept for notes while nothing is typed. The rest is for other files. */
const NOTE_PLACES = 5;

/** Whether the file is a note. Any other file is told apart by its extension. */
export function isNote(file: LinkFile): boolean {
  return file.extension === "md";
}

/** The name a file is compared by with what is typed: a note without the extension, any other file with it. */
export function targetName(file: LinkFile): string {
  return isNote(file) ? file.basename : file.name;
}

/**
 * The files to suggest while nothing is typed: notes, then other files. Places one group cannot fill go to the other.
 * In each group the recently opened come first (recent: paths, the last opened first), then the recently changed.
 * open is the path of the open note, which is left out.
 */
export function recentTargets<F extends LinkFile>(files: readonly F[], recent: readonly string[], open: string): F[] {
  const opened = new Map(recent.map((path, i) => [path, i]));
  const place = (file: F) => opened.get(file.path) ?? recent.length;
  const sorted = files
    .filter((file) => file.path !== open)
    .sort((a, b) => place(a) - place(b) || b.stat.mtime - a.stat.mtime);
  const notes = sorted.filter(isNote);
  const others = sorted.filter((file) => !isNote(file));
  const noteCount = Math.max(NOTE_PLACES, LINK_TARGETS - others.length);
  const shown = notes.slice(0, noteCount);
  return [...shown, ...others.slice(0, LINK_TARGETS - shown.length)];
}

/**
 * The files to suggest for the typed text, notes and other files in one ranking: the better match first, and for the same
 * score notes first, then the shorter name. match is made from the same query; with a "/" in it, whole paths are compared.
 */
export function matchingTargets<F extends LinkFile>(files: readonly F[], query: string, match: Match): F[] {
  const byPath = query.includes("/");
  const hits: { file: F; score: number }[] = [];
  for (const file of files) {
    const hit = match(byPath ? file.path : targetName(file));
    if (hit) hits.push({ file, score: hit.score });
  }
  return hits
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(isNote(b.file)) - Number(isNote(a.file)) ||
        targetName(a.file).length - targetName(b.file).length,
    )
    .slice(0, LINK_TARGETS)
    .map((hit) => hit.file);
}
