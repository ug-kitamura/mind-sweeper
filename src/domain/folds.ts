/** How folds are remembered. A node is remembered by the texts on the path from the root (the form stored in data.json). */
import { MapNode, depthOf, titlePath, walk } from "./tree";

/** The name that stands for the root when saving folds (it never collides with a path of node texts). */
const ROOT_FOLD = "\u0000";

/** The name of a node when remembering folds. */
export function foldKey(node: MapNode): string {
  return node.parent ? titlePath(node) : ROOT_FOLD;
}

/** The names of the folded nodes (only those with children). */
export function foldedPaths(root: MapNode): string[] {
  const paths: string[] = [];
  walk(root, (n) => {
    if (n.collapsed && n.children.length) paths.push(foldKey(n));
  });
  return paths;
}

/** Folds the nodes with the remembered names (only those with children). */
export function applyFolds(root: MapNode, folded: readonly string[]): void {
  const names = new Set(folded);
  if (!names.size) return;
  walk(root, (n) => {
    if (n.children.length && names.has(foldKey(n))) n.collapsed = true;
  });
}

/** A note with more nodes than this (the root not counted) is not opened fully unfolded the first time (the author, 2026-12-29). */
export const LARGE_NOTE_NODES = 1000;

/** How many levels below the root a large note shows when it is opened for the first time. */
export const FIRST_OPENING_LEVELS = 2;

/**
 * A note that has no folds remembered is opened as a map. A large one is unfolded only down to the second level below the root:
 * every deeper node with children is folded, so that unfolding a branch shows one more level and not thousands of nodes.
 * Returns whether anything was folded.
 */
export function foldForFirstOpening(root: MapNode): boolean {
  let count = -1;
  walk(root, () => void count++);
  if (count <= LARGE_NOTE_NODES) return false;
  let folded = false;
  walk(root, (n) => {
    if (!n.children.length || depthOf(n) < FIRST_OPENING_LEVELS) return;
    n.collapsed = true;
    folded = true;
  });
  return folded;
}
