import { MapNode } from "./model";

export interface Placed {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

export interface LayoutOptions {
  /** 親子の横の間隔。 */
  hgap: number;
  /** 兄弟の縦の間隔。 */
  vgap: number;
  /** 子を持つノードのまとまりの上下に足す余白。 */
  groupPad: number;
}

export const DEFAULT_LAYOUT: LayoutOptions = {
  // 枝の角を丸く描けるだけの幅を取る
  hgap: 36,
  vgap: 2,
  groupPad: 3,
};

/**
 * FreeMind 風の横方向ツリーレイアウト。
 * ルートを左に置き、子を右へ並べる。子は親の高さの中央にそろえて縦に並べる。
 */
export function layoutTree(
  root: MapNode,
  sizeOf: (node: MapNode) => { w: number; h: number },
  childrenOf: (node: MapNode) => MapNode[],
  opts: LayoutOptions,
): Map<number, Placed> {
  const placed = new Map<number, Placed>();
  const heights = new Map<number, number>();

  const stackHeight = (kids: MapNode[]): number =>
    kids.reduce((sum, k) => sum + heights.get(k.id)!, 0) + opts.vgap * Math.max(0, kids.length - 1);

  const measure = (node: MapNode): number => {
    const kids = childrenOf(node);
    for (const k of kids) measure(k);
    const own = sizeOf(node).h;
    const total = kids.length ? Math.max(own, stackHeight(kids) + opts.groupPad * 2) : own;
    heights.set(node.id, total);
    return total;
  };

  const place = (node: MapNode, x: number, centerY: number, depth: number) => {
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
