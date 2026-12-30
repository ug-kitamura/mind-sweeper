// When a change of the tree is long work: how many nodes get their elements at once before the map says that it is working.
import { visibleKids } from "../../domain/navigation";
import type { ReadonlyNode } from "../../domain/tree";

/**
 * When more nodes than this need new elements at once, a spinner is shown before they are made (roughly half a second to a second of work).
 * It is about the length of one wait, not about the size of a map (`LARGE_NOTE_NODES`, `MANY_NODES`).
 */
export const BUSY_NODES = 2000;

/**
 * How many of the nodes to show have no element yet. has: whether a node has one. Nodes behind a fold, and nodes hidden while presenting,
 * are not shown. The count stops as soon as it is over limit.
 */
export function freshNodes(root: ReadonlyNode, has: (id: number) => boolean, limit: number): number {
  let count = 0;
  const visit = (node: ReadonlyNode): boolean => {
    if (!has(node.id) && ++count > limit) return false;
    return visibleKids(node).every(visit);
  };
  visit(root);
  return count;
}
