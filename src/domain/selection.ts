/**
 * 複数の選択の並びの計算。
 * 並びは選んだ順の id で、末尾が最後に選んだノード。1 つだけ選んでいるときの並びは空（picked が空）。
 */
import { MapNode } from "./tree";
import { visibleOrder } from "./navigation";

/** 今の選択を、選んだ順の並びにする。 */
function listOf(picked: readonly number[], selectedId: number): number[] {
  return picked.length ? [...picked] : [selectedId];
}

/**
 * Shift+↑↓ で隣（nextId）へ移ったあとの並び。通ったノードを選択に足す。
 * 1 つ前に選んだノードへ戻ったときは、今のノードを選択から外す。
 */
export function extendSelection(picked: readonly number[], selectedId: number, nextId: number): number[] {
  const list = listOf(picked, selectedId);
  if (list.length > 1 && list[list.length - 2] === nextId) list.pop();
  else {
    const at = list.indexOf(nextId);
    if (at >= 0) list.splice(at, 1);
    list.push(nextId);
  }
  return list;
}

/**
 * Ctrl+クリックのあとの並び。選択に足す。選んであれば外す（最後の 1 つは外さない）。
 * ルートは複数の選択に入れない。
 */
export function toggleSelection(picked: readonly number[], selectedId: number, rootId: number, id: number): number[] {
  const list = listOf(picked, selectedId).filter((x) => x !== rootId);
  const at = list.indexOf(id);
  if (at < 0) list.push(id);
  else if (list.length > 1) list.splice(at, 1);
  return list;
}

/**
 * Shift+クリックのあとの並び。最初に選んだノードからそのノードまで、見えているノードを文書の順でまとめて選ぶ。
 * どちらかが見えているノードの中に無いとき（ルートなど）は null。
 */
export function rangeSelection(
  root: MapNode,
  picked: readonly number[],
  selectedId: number,
  id: number,
): number[] | null {
  const order = visibleOrder(root).map((n) => n.id);
  const a = order.indexOf(picked[0] ?? selectedId);
  const b = order.indexOf(id);
  if (a < 0 || b < 0) return null;
  return a <= b ? order.slice(a, b + 1) : order.slice(b, a + 1).reverse();
}

/**
 * 操作の相手にするノード。複数選んでいるときは、ほかの選んだノードの子孫を除いて、文書の順に並べる。
 * 1 つだけのときは、そのノード。
 */
export function selectedTops(root: MapNode, picked: readonly number[], selected: MapNode): MapNode[] {
  if (picked.length < 2) return [selected];
  const ids = new Set(picked);
  const out: MapNode[] = [];
  const visit = (node: MapNode) => {
    if (ids.has(node.id)) out.push(node);
    else for (const c of node.children) visit(c);
  };
  visit(root);
  return out;
}

/**
 * ノードを取り除いたあとに選ぶノード。
 * 最後のノードの下の兄弟、無ければ上の兄弟（取り除く物を除く）、無ければ親。nodes は、親のあるノードだけ。
 */
export function selectionAfterRemoval(nodes: readonly MapNode[]): MapNode {
  const gone = new Set(nodes.map((n) => n.id));
  const last = nodes[nodes.length - 1];
  const sibs = last.parent!.children;
  const i = sibs.indexOf(last);
  const left = (s: MapNode) => !gone.has(s.id);
  return sibs.slice(i + 1).find(left) ?? sibs.slice(0, i).reverse().find(left) ?? last.parent!;
}

/**
 * 木や選択が変わったあとに残す、複数の選択の並び。
 * 選んでいたノードが無くなった、選択が別のノードへ移った、というときは、複数の選択をやめる（空を返す）。
 */
export function keptSelection(picked: readonly number[], selectedId: number, has: (id: number) => boolean): number[] {
  const kept = picked.filter(has);
  return kept.length > 1 && kept[kept.length - 1] === selectedId ? kept : [];
}
