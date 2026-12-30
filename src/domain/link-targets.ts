/** Which files are suggested for "[[", and in which order. The files and the match function come from outside. */

/** Just what the rule reads of a file. */
export interface LinkFile {
  /** The path in the vault. */
  path: string;
  /** The name with the extension, and without it. */
  name: string;
  basename: string;
  extension: string;
}

/** What makes a file near. */
export interface Surroundings {
  /** The path of the open note. */
  open: string;
  /** The paths of the files used recently, the last used first. */
  recent: readonly string[];
}

/** How well a text matches what was typed (higher is better). null if it does not match. */
export type Match = (text: string) => { score: number } | null;

/** The most suggestions listed at once. */
export const LINK_TARGETS = 200;

/** Compares names as a person reads them: by the rules of the language, and numbers by their value (2 before 10). */
const names = new Intl.Collator(undefined, { numeric: true });

/** Whether the file is a note. Any other file is told apart by its extension. */
export function isNote(file: LinkFile): boolean {
  return file.extension === "md";
}

/** The name a file is compared by with what is typed: a note without the extension, any other file with it. */
export function targetName(file: LinkFile): string {
  return isNote(file) ? file.basename : file.name;
}

/** The folder of a path, with a "/" at its end. Empty at the top of the vault. */
function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

/**
 * How near a file is to the open note, as one number (the smaller, the nearer): the open note itself, the files in its folder,
 * those in the folders below it, those used recently (each with a number of its own, the last used first), the rest.
 * Nothing counts as below for a note at the top of the vault, since that would be the whole vault.
 */
export function nearnessTo({ open, recent }: Surroundings): (file: LinkFile) => number {
  const home = folderOf(open);
  const used = new Map(recent.map((path, i) => [path, i]));
  return ({ path }) => {
    if (path === open) return 0;
    if (path.startsWith(home)) {
      if (!path.includes("/", home.length)) return 1;
      if (home) return 2;
    }
    return 3 + (used.get(path) ?? recent.length);
  };
}

/** The first `LINK_TARGETS` items in the order of compare. One pass with a short sorted list: the whole vault is never sorted. */
function firstOf<T>(items: Iterable<T>, compare: (a: T, b: T) => number): T[] {
  const first: T[] = [];
  for (const item of items) {
    if (first.length === LINK_TARGETS && compare(item, first[LINK_TARGETS - 1]) >= 0) continue;
    let [low, high] = [0, first.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (compare(item, first[middle]) < 0) high = middle;
      else low = middle + 1;
    }
    first.splice(low, 0, item);
    if (first.length > LINK_TARGETS) first.pop();
  }
  return first;
}

const byName = (a: LinkFile, b: LinkFile): number => names.compare(a.basename, b.basename) || names.compare(a.path, b.path);

/** The files to suggest while nothing is typed: the nearest first, and equally near ones in alphabetical order. */
export function nearestTargets<F extends LinkFile>(files: readonly F[], around: Surroundings): F[] {
  const nearness = nearnessTo(around);
  const ranked = files.map((file) => ({ file, near: nearness(file) }));
  return firstOf(ranked, (a, b) => a.near - b.near || byName(a.file, b.file)).map((hit) => hit.file);
}

/**
 * The files to suggest for the typed text: the better match first, for the same score the nearer file, then the shorter name.
 * match is made from the same query; with a "/" in it, whole paths are compared.
 */
export function matchingTargets<F extends LinkFile>(files: readonly F[], query: string, match: Match, around: Surroundings): F[] {
  const nearness = nearnessTo(around);
  const byPath = query.includes("/");
  const hits: { file: F; score: number; near: number }[] = [];
  for (const file of files) {
    const hit = match(byPath ? file.path : targetName(file));
    if (hit) hits.push({ file, score: hit.score, near: nearness(file) });
  }
  return firstOf(
    hits,
    (a, b) =>
      b.score - a.score || a.near - b.near || targetName(a.file).length - targetName(b.file).length || byName(a.file, b.file),
  ).map((hit) => hit.file);
}
