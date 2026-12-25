// Finds differences between where a command placed nodes and where they are after re-parsing as Markdown.
// The correct tree is the one re-parsed from the written Markdown (settle). A node that did not come out where the command placed it is reported on screen.
import type { ReadonlyNode } from "./tree";

/** The number of nodes that came out under a different parent than the command placed them, after re-parsing. */
export interface Displaced {
  /** The number of rules that went into the heading just before them. */
  rules: number;
  /** The number of other nodes whose place changed. By the rules it is 0. */
  others: number;
  /** The ids of the nodes whose place changed. */
  ids: number[];
}

/** The parent id of each node. */
export function parentIds(root: ReadonlyNode): Map<number, number> {
  const out = new Map<number, number>();
  const visit = (n: ReadonlyNode): void => {
    if (n.parent) out.set(n.id, n.parent.id);
    n.children.forEach(visit);
  };
  visit(root);
  return out;
}

/**
 * Counts the nodes of the re-parsed tree (root) whose parent differs from placed (the `parentIds` of the tree before re-parsing).
 * The only nodes allowed to change place on re-parsing are rules placed after a heading (Markdown reads them as content of the heading just before.
 * A rule cannot become a heading, so its place changes instead of its kind). Anything else is counted in others (to be reported).
 */
export function displaced(placed: ReadonlyMap<number, number>, root: ReadonlyNode): Displaced {
  const out: Displaced = { rules: 0, others: 0, ids: [] };
  const visit = (n: ReadonlyNode): void => {
    const parent = n.parent;
    if (parent && placed.has(n.id) && placed.get(n.id) !== parent.id) {
      if (n.kind === "rule" && parent.kind === "heading") out.rules++;
      else out.others++;
      out.ids.push(n.id);
    }
    n.children.forEach(visit);
  };
  visit(root);
  return out;
}
