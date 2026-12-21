import { parseMarkdown, serializeMarkdown } from "./markdown";
import {
  LINE_KINDS,
  MapDoc,
  MapNode,
  NodeKind,
  adaptKind,
  adoptIds,
  borrowMarker,
  canSetKind,
  createNode,
  isAncestorOrSelf,
  isBlock,
  kindForChild,
  kindForSibling,
  normalizeKinds,
  reconcile,
  relink,
  renumberAround,
  sameTree,
  setKind,
} from "./model";

/** 木を変える操作。どれも呼んだあとに settle を通して、書き出した Markdown と木をそろえる。 */

export type Zone = "before" | "after" | "child";

/** そのノードが番号つきの並びの先頭なら、その番号。取り除いたあとの振り直しで先頭の番号として使う。 */
function leadNumber(node: MapNode): number | undefined {
  if (node.kind !== "ordered" || !node.parent) return undefined;
  const sibs = node.parent.children;
  const prev = sibs[sibs.indexOf(node) - 1];
  return prev && prev.kind === "ordered" ? undefined : node.number;
}

function detach(node: MapNode): { parent: MapNode; index: number; lead: number | undefined } {
  const parent = node.parent!;
  const index = parent.children.indexOf(node);
  const lead = leadNumber(node);
  parent.children.splice(index, 1);
  return { parent, index, lead };
}

/** 空のノードを足す。子を持てない親（コード・引用・表）には足せず、null を返す。 */
export function insertNew(root: MapNode, parent: MapNode, index: number, kind: NodeKind): MapNode | null {
  if (isBlock(parent)) return null;
  const node = createNode("", kind, parent);
  const neighbour = parent.children[index - 1] ?? parent.children[index];
  parent.children.splice(index, 0, node);
  if (kind === "heading") node.skip = neighbour && neighbour.kind === "heading" ? neighbour.skip : 0;
  if (kind === "bullet" || kind === "ordered") node.marker = borrowMarker(node, kind);
  relink(root);
  if (!normalizeKinds(root, node)) return null;
  renumberAround(parent, parent.children.indexOf(node), node);
  return node;
}

export function insertChild(root: MapNode, parent: MapNode): MapNode | null {
  if (isBlock(parent)) return null;
  return insertNew(root, parent, parent.children.length, kindForChild(parent));
}

export function insertSibling(root: MapNode, node: MapNode, before: boolean): MapNode | null {
  const parent = node.parent;
  if (!parent) return insertChild(root, node);
  const index = parent.children.indexOf(node) + (before ? 0 : 1);
  return insertNew(root, parent, index, kindForSibling(node));
}

export function removeNode(node: MapNode): void {
  if (!node.parent) return;
  const from = detach(node);
  renumberAround(from.parent, from.index, null, from.lead);
}

/**
 * ノードを別の位置へ移す。zone は target に対して「前」「後ろ」「子の末尾」。
 * Markdown として書けない形になるとき（ブロックが見出しの後ろに来る、など）は false を返す。
 * false のときは木が途中まで変わっているので、呼び出し側でスナップショットから戻すこと。
 */
export function moveNode(root: MapNode, node: MapNode, target: MapNode, zone: Zone): boolean {
  if (!node.parent || isAncestorOrSelf(node, target)) return false;
  if (zone !== "child" && !target.parent) return false;
  if (zone === "child" && isBlock(target)) return false;
  const from = detach(node);
  renumberAround(from.parent, from.index, null, from.lead);
  const parent = zone === "child" ? target : target.parent!;
  const index = zone === "child" ? parent.children.length : parent.children.indexOf(target) + (zone === "after" ? 1 : 0);
  parent.children.splice(index, 0, node);
  node.parent = parent;
  if (node.kind === "heading") {
    const neighbour = [parent.children[index - 1], parent.children[index + 1]].find((s) => s && s.kind === "heading");
    node.skip = neighbour ? neighbour.skip : 0;
  }
  adaptKind(node);
  relink(root);
  if (!normalizeKinds(root, node)) return false;
  renumberAround(parent, parent.children.indexOf(node), node);
  return true;
}

/** 兄弟の中で 1 つ上（delta = -1）・下（delta = 1）へ動かす。 */
export function reorder(root: MapNode, node: MapNode, delta: -1 | 1): boolean {
  const parent = node.parent;
  if (!parent) return false;
  const sibs = parent.children;
  const i = sibs.indexOf(node);
  const other = sibs[i + delta];
  if (!other) return false;
  return moveNode(root, node, other, delta < 0 ? "before" : "after");
}

export function changeKind(root: MapNode, node: MapNode, kind: NodeKind): boolean {
  if (!node.parent || !canSetKind(node, kind) || node.kind === kind) return false;
  const parent = node.parent;
  const index = parent.children.indexOf(node);
  const lead = leadNumber(node);
  setKind(node, kind);
  if (!normalizeKinds(root, null)) return false;
  if (node.kind === "ordered") renumberAround(parent, index, node);
  else {
    renumberAround(parent, index);
    renumberAround(parent, index + 1, null, lead);
  }
  return true;
}

/** 種類の切り替えで次に取れる種類。取れない種類は飛ばす。無ければ null。 */
export function nextKind(node: MapNode, delta: -1 | 1): NodeKind | null {
  const at = LINE_KINDS.indexOf(node.kind);
  if (at < 0 || !node.parent) return null;
  for (let step = 1; step < LINE_KINDS.length; step++) {
    const n = LINE_KINDS.length;
    const kind = LINE_KINDS[(((at + delta * step) % n) + n) % n];
    if (canSetKind(node, kind)) return kind;
  }
  return null;
}

/**
 * 書き出した Markdown を読み直した木に置き換える。
 * 以後の「元の行をそのまま出す」判定は、今のテキストが基準になる。
 * 書き出した結果が木と食い違うとき（文のノードに「- 」で始まる文字を入れた、など）は、
 * Markdown として読んだ形が正しいものとして採用する。
 */
export function settle(doc: MapDoc): MapDoc {
  const next = parseMarkdown(serializeMarkdown(doc), doc.root.text);
  if (sameTree(doc.root, next.root)) adoptIds(doc.root, next.root);
  else reconcile(doc.root, next.root);
  return next;
}
