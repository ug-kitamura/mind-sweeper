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
  /** Padding added above and below the group of a node that has children. */
  groupPad: number;
}

export const DEFAULT_LAYOUT: LayoutOptions = {
  // Leave enough width to draw the branch with rounded corners
  hgap: 36,
  vgap: 2,
  groupPad: 3,
};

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
    kids.reduce((sum, k) => sum + heights.get(k.id)!, 0) + opts.vgap * Math.max(0, kids.length - 1);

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
    for (const k of kids) {
      const kh = heights.get(k.id)!;
      place(k, x + w + opts.hgap, y + kh / 2, depth + 1);
      y += kh + opts.vgap;
    }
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
