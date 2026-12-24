/** 木の上の移動先の計算。見えているノード（折りたたまれた中を除く）だけを相手にする。 */
import { MapNode, Zone, depthOf, walk } from "./tree";

export type Direction = "Left" | "Right" | "Up" | "Down";

/** 見えている子。折りたたんだノードの子は、見えていない。 */
export function visibleKids(node: MapNode): MapNode[] {
  return node.collapsed ? [] : node.children;
}

/**
 * 真上・真下の並びにある同じ階層のノード。親が違っていても移る。
 * その枝に同じ階層のノードが見えていなければ、見えている中のいちばん深いノード。
 */
export function verticalNeighbour(node: MapNode, up: boolean): MapNode | null {
  const depth = depthOf(node);
  for (let x = node; x.parent; x = x.parent) {
    const sibs = x.parent.children;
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
 * 見えている子のうち、画面の上で縦の距離がいちばん近い子（右矢印の移動先）。
 * pos は、置いてある位置（上の端 y と高さ h）。位置がまだ無い子は、いちばん遠いものとして扱う。
 */
export function nearestChild(node: MapNode, pos: ReadonlyMap<number, { y: number; h: number }>): MapNode | null {
  const here = pos.get(node.id);
  const cy = here ? here.y + here.h / 2 : 0;
  let next: MapNode | null = null;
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

/** 見えているノードのうち、いちばん下の並びのいちばん深いノード。 */
export function lastVisible(root: MapNode): MapNode {
  let node = root;
  for (;;) {
    const kids = visibleKids(node);
    if (!kids.length) return node;
    node = kids[kids.length - 1];
  }
}

/** 文書の順に並べた、全部のノード（折りたたまれた中も含む）。 */
export function docOrder(root: MapNode): MapNode[] {
  const order: MapNode[] = [];
  walk(root, (n) => void order.push(n));
  return order;
}

/** 見えているノードを文書の順に並べたもの。ルートは入れない。 */
export function visibleOrder(root: MapNode): MapNode[] {
  const order: MapNode[] = [];
  const visit = (n: MapNode) => {
    if (n.parent) order.push(n);
    for (const c of visibleKids(n)) visit(c);
  };
  visit(root);
  return order;
}

/** ルートからの道筋（子の番号の並び）。表示の状態を覚えるのに使う。 */
export function pathOf(node: MapNode): number[] {
  const path: number[] = [];
  for (let n = node; n.parent; n = n.parent) path.unshift(n.parent.children.indexOf(n));
  return path;
}

/** 道筋の先のノード。無ければ null。 */
export function nodeAt(root: MapNode, path: number[]): MapNode | null {
  let node: MapNode | undefined = root;
  for (const i of path) node = node?.children[i];
  return node ?? null;
}

/** 動かしても場所が変わらない移動かどうか。 */
export function isSamePlace(node: MapNode, target: MapNode, zone: Zone): boolean {
  if (zone === "child") return target.children[target.children.length - 1] === node;
  if (node.parent !== target.parent) return false;
  const sibs = node.parent!.children;
  const i = sibs.indexOf(node);
  return sibs[i + (zone === "before" ? 1 : -1)] === target;
}
