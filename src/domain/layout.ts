import { NodeOf } from "./tree";

export interface Placed {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

export interface LayoutOptions {
  /** Horizontal gap between parent and child. */
  hgap: number;
  /** Vertical gap between siblings. */
  vgap: number;
  /** Vertical gap between two siblings that are both headings (their frames need a little more room than underlines do). */
  headingGap: number;
  /** Padding added above and below the group of a node that has children. */
  groupPad: number;
}

export const DEFAULT_LAYOUT: LayoutOptions = {
  // Leave enough width to draw the branch with rounded corners
  hgap: 36,
  // The author, 2026-12-29 (issue 83): 2 between all siblings looked cramped, most of all between the frames of headings
  vgap: 4,
  headingGap: 6,
  groupPad: 3,
};

/** The vertical gap between two siblings that follow each other. */
export function siblingGap(above: { kind: string }, below: { kind: string }, opts: LayoutOptions): number {
  return above.kind === "heading" && below.kind === "heading" ? opts.headingGap : opts.vgap;
}

/**
 * A horizontal tree layout in the style of FreeMind.
 * The root is on the left and children go to the right. Children are stacked vertically, centered on the parent's height.
 */
export function layoutTree<N extends NodeOf<N>>(
  root: N,
  sizeOf: (node: N) => { w: number; h: number },
  childrenOf: (node: N) => readonly N[],
  opts: LayoutOptions,
): Map<number, Placed> {
  const placed = new Map<number, Placed>();
  const heights = new Map<number, number>();

  const stackHeight = (kids: readonly N[]): number =>
    kids.reduce((sum, k, i) => sum + heights.get(k.id)! + (i > 0 ? siblingGap(kids[i - 1], k, opts) : 0), 0);

  const measure = (node: N): number => {
    const kids = childrenOf(node);
    for (const k of kids) measure(k);
    const own = sizeOf(node).h;
    const total = kids.length ? Math.max(own, stackHeight(kids) + opts.groupPad * 2) : own;
    heights.set(node.id, total);
    return total;
  };

  const place = (node: N, x: number, centerY: number, depth: number) => {
    const { w, h } = sizeOf(node);
    placed.set(node.id, { x, y: centerY - h / 2, w, h, depth });
    const kids = childrenOf(node);
    let y = centerY - stackHeight(kids) / 2;
    kids.forEach((k, i) => {
      if (i > 0) y += siblingGap(kids[i - 1], k, opts);
      const kh = heights.get(k.id)!;
      place(k, x + w + opts.hgap, y + kh / 2, depth + 1);
      y += kh;
    });
  };

  measure(root);
  place(root, 0, 0, 0);
  return placed;
}

export function boundsOf(placed: Map<number, Placed>): { x: number; y: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of placed.values()) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + p.w);
    maxY = Math.max(maxY, p.y + p.h);
  }
  if (!isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
