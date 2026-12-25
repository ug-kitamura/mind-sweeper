/** How folds are remembered. A node is remembered by the texts on the path from the root (the form stored in data.json). */
import { MapNode, titlePath, walk } from "./tree";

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
