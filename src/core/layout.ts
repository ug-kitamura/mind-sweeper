import { MapNode } from "./model";

export interface Placed {
  x: number;
  y: number;
  w: number;
  h: number;
  /** ルートは 0、右側は 1、左側は -1。 */
  side: -1 | 0 | 1;
  depth: number;
  /** 第 1 階層の何番目の枝に属するか（色分け用）。 */
  branch: number;
}

export interface LayoutOptions {
  mode: "both" | "right";
  /** ルートと第 1 階層の間隔。 */
  rootGap: number;
  /** 親子の横の間隔。 */
  hgap: number;
  /** 兄弟の縦の間隔。 */
  vgap: number;
  /** 子を持つノードのまとまりの上下に足す余白。 */
  groupPad: number;
}

export const DEFAULT_LAYOUT: Omit<LayoutOptions, "mode"> = {
  rootGap: 56,
  hgap: 36,
  vgap: 10,
  groupPad: 6,
};

/**
 * FreeMind 風の横方向ツリーレイアウト。
 * ルートを原点の中心に置き、第 1 階層を左右に振り分け、子は親の高さの中央にそろえて縦に並べる。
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

  const place = (
    node: MapNode,
    edgeX: number,
    centerY: number,
    side: -1 | 1,
    depth: number,
    branch: number,
  ) => {
    const { w, h } = sizeOf(node);
    const x = side > 0 ? edgeX : edgeX - w;
    placed.set(node.id, { x, y: centerY - h / 2, w, h, side, depth, branch });
    const kids = childrenOf(node);
    let y = centerY - stackHeight(kids) / 2;
    const nextEdge = side > 0 ? x + w + opts.hgap : x - opts.hgap;
    for (const k of kids) {
      const kh = heights.get(k.id)!;
      place(k, nextEdge, y + kh / 2, side, depth + 1, branch);
      y += kh + opts.vgap;
    }
  };

  const top = childrenOf(root);
  for (const k of top) measure(k);
  const rootSize = sizeOf(root);
  placed.set(root.id, {
    x: -rootSize.w / 2,
    y: -rootSize.h / 2,
    w: rootSize.w,
    h: rootSize.h,
    side: 0,
    depth: 0,
    branch: 0,
  });

  // 第 1 階層は、文書の順序を保ったまま前半を右、後半を左に置く。
  // 高さではなく個数で分けるので、折りたたみや本文の編集でノードが反対側へ移ることはない。
  const split = opts.mode === "both" ? Math.ceil(top.length / 2) : top.length;

  const sides: [MapNode[], -1 | 1][] = [
    [top.slice(0, split), 1],
    [top.slice(split), -1],
  ];
  for (const [kids, side] of sides) {
    let y = -stackHeight(kids) / 2;
    const edge = side > 0 ? rootSize.w / 2 + opts.rootGap : -rootSize.w / 2 - opts.rootGap;
    for (const k of kids) {
      const kh = heights.get(k.id)!;
      place(k, edge, y + kh / 2, side, 1, top.indexOf(k));
      y += kh + opts.vgap;
    }
  }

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
