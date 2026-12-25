/** Search matches, and which match to jump to next. Nodes hidden while presenting (and their children) are not considered. */
import { ReadonlyNode } from "./tree";
import { docOrder } from "./navigation";

/** The ids of the nodes matching the search text, in document order. Case-insensitive. An empty text matches nothing. */
export function findMatches(root: ReadonlyNode, query: string): number[] {
  const needle = query.toLowerCase();
  return needle
    ? docOrder(root)
        .filter((n) => n.text.toLowerCase().includes(needle) && !isHidden(n))
        .map((n) => n.id)
    : [];
}

function isHidden(node: ReadonlyNode): boolean {
  for (let n: ReadonlyNode | null = node; n; n = n.parent) if (n.hidden) return true;
  return false;
}

/**
 * The match to jump to next. hits is the matches (in document order) and must have at least one.
 * When dir is 0 (text was typed), the selected node itself or the first match after it.
 * 1 is the next match and -1 the previous one. It wraps around at the ends.
 */
export function nextMatch(root: ReadonlyNode, hits: readonly number[], selectedId: number, dir: 0 | 1 | -1): number {
  const count = hits.length;
  const order = docOrder(root).map((n) => n.id);
  const here = order.indexOf(selectedId);
  const at = hits.indexOf(selectedId);
  if (dir === 0) return hits.find((id) => order.indexOf(id) >= here) ?? hits[0];
  if (at >= 0) return hits[(at + dir + count) % count];
  if (dir === 1) return hits.find((id) => order.indexOf(id) > here) ?? hits[0];
  return [...hits].reverse().find((id) => order.indexOf(id) < here) ?? hits[count - 1];
}
