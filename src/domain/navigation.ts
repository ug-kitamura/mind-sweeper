/** Computes where to move on the tree. Only visible nodes (not those inside a fold) are considered. */
import { NodeOf, ReadonlyNode, Zone, depthOf, walk } from "./tree";

export type Direction = "Left" | "Right" | "Up" | "Down";

/** The visible children. Children of a folded node, and nodes hidden while presenting, are not visible. */
export function visibleKids<N extends NodeOf<N>>(node: N): readonly N[] {
  if (node.collapsed) return [];
  return node.children.some((c) => c.hidden) ? node.children.filter((c) => !c.hidden) : node.children;
}

/** The node itself, or the topmost folded ancestor when it is inside a fold: what stands for the node on the map without unfolding anything. */
export function outsideFolds<N extends NodeOf<N>>(node: N): N {
  let shown = node;
  for (let n = node.parent; n; n = n.parent) if (n.collapsed) shown = n;
  return shown;
}

/**
 * The node at the same depth in the row directly above or below. It moves even across different parents.
 * When that branch has no visible node at the same depth, the deepest visible node in it.
 */
export function verticalNeighbour<N extends NodeOf<N>>(node: N, up: boolean): N | null {
  const depth = depthOf(node);
  for (let x: N = node; x.parent; x = x.parent) {
    const sibs = visibleKids(x.parent);
    const sib = sibs[sibs.indexOf(x) + (up ? -1 : 1)];
    if (!sib) continue;
    let cur = sib;
    for (let d = depthOf(sib); d < depth; d++) {
      const kids = visibleKids(cur);
      if (!kids.length) break;
      cur = up ? kids[kids.length - 1] : kids[0];
    }
    return cur;
  }
  return null;
}

/**
 * Among the visible children, the one vertically closest on screen (where the right arrow goes).
 * pos is the placed position (top y and height h). A child with no position yet is treated as the farthest.
 */
export function nearestChild<N extends NodeOf<N>>(
  node: N,
  pos: ReadonlyMap<number, { y: number; h: number }>,
): N | null {
  const here = pos.get(node.id);
  const cy = here ? here.y + here.h / 2 : 0;
  let next: N | null = null;
  let best = Infinity;
  for (const kid of visibleKids(node)) {
    const p = pos.get(kid.id);
    const d = p ? Math.abs(p.y + p.h / 2 - cy) : Infinity;
    if (!next || d < best) {
      best = d;
      next = kid;
    }
  }
  return next;
}

/** Among the visible nodes, the deepest node in the bottom row. */
export function lastVisible<N extends NodeOf<N>>(root: N): N {
  let node: N = root;
  for (;;) {
    const kids = visibleKids(node);
    if (!kids.length) return node;
    node = kids[kids.length - 1];
  }
}

/** All nodes in document order (including those inside folds). */
export function docOrder<N extends NodeOf<N>>(root: N): N[] {
  const order: N[] = [];
  walk(root, (n) => void order.push(n));
  return order;
}

/** The visible nodes in document order. The root is not included. */
export function visibleOrder<N extends NodeOf<N>>(root: N): N[] {
  const order: N[] = [];
  const visit = (n: N) => {
    if (n.parent) order.push(n);
    for (const c of visibleKids(n)) visit(c);
  };
  visit(root);
  return order;
}

/** The path from the root (a list of child indexes). Used to remember the view state. */
export function pathOf(node: ReadonlyNode): number[] {
  const path: number[] = [];
  for (let n: ReadonlyNode = node; n.parent; n = n.parent) path.unshift(n.parent.children.indexOf(n));
  return path;
}

/** The node at the end of the path. null if there is none. */
export function nodeAt<N extends NodeOf<N>>(root: N, path: readonly number[]): N | null {
  let node: N | undefined = root;
  for (const i of path) node = node?.children[i];
  return node ?? null;
}

/** Whether the move would leave the node where it is. */
export function isSamePlace(node: ReadonlyNode, target: ReadonlyNode, zone: Zone): boolean {
  if (zone === "child") return target.children[target.children.length - 1] === node;
  if (node.parent !== target.parent) return false;
  const sibs = node.parent!.children;
  const i = sibs.indexOf(node);
  return sibs[i + (zone === "before" ? 1 : -1)] === target;
}
