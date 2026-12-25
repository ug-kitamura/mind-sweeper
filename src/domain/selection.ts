/**
 * Computes the order of a multiple selection.
 * The order is ids in the order selected, the last being the node selected last. With only one node selected the order is empty (picked is empty).
 */
import { MapNode } from "./tree";
import { visibleOrder } from "./navigation";

/** Turns the current selection into the order selected. */
function listOf(picked: readonly number[], selectedId: number): number[] {
  return picked.length ? [...picked] : [selectedId];
}

/**
 * The order after moving to the neighbor (nextId) with Shift+↑↓. Nodes passed are added to the selection.
 * Going back to the node selected just before removes the current node from the selection.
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
 * The order after Ctrl+click. Adds to the selection; removes if already selected (the last one is not removed).
 * The root is never part of a multiple selection.
 */
export function toggleSelection(picked: readonly number[], selectedId: number, rootId: number, id: number): number[] {
  const list = listOf(picked, selectedId).filter((x) => x !== rootId);
  const at = list.indexOf(id);
  if (at < 0) list.push(id);
  else if (list.length > 1) list.splice(at, 1);
  return list;
}

/**
 * The order after Shift+click. Selects the visible nodes from the first selected node to that node, in document order.
 * null when either is not among the visible nodes (the root, for example).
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
 * The nodes an operation acts on. With several selected, descendants of other selected nodes are dropped and the rest are in document order.
 * With only one, that node.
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
 * The node to select after nodes are removed.
 * The sibling below the last node, else the sibling above (not counting those removed), else the parent. nodes holds only nodes with a parent.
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
 * The multiple-selection order to keep after the tree or the selection changed.
 * When a selected node is gone, or the selection moved to another node, the multiple selection ends (returns empty).
 */
export function keptSelection(picked: readonly number[], selectedId: number, has: (id: number) => boolean): number[] {
  const kept = picked.filter(has);
  return kept.length > 1 && kept[kept.length - 1] === selectedId ? kept : [];
}
