import { LineInfo, parseMarkdown, seal, serializeMarkdown } from "./markdown";
import { borrowMarker, kindForChild, kindForSibling, normalizeKinds, renumberAround, setKind } from "./kinds";
import {
  MapDoc,
  MapNode,
  NodeKind,
  Zone,
  adoptIds,
  createNode,
  freshCopy,
  isAncestorOrSelf,
  isBlock,
  isContainer,
  isListItem,
  levelOf,
  reconcile,
  relink,
  sameTree,
  walk,
} from "./tree";

/** Operations that change the tree. After any of them, call settle so that the written Markdown and the tree agree. */

export type { Zone };

/** The number of the node if it is the first of a numbered run. Used as the first number when renumbering after it is removed. */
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

/**
 * Adds an empty node. It cannot be added to a parent that cannot have children (code, quote, table); returns null then.
 * like is the node whose kind was matched. If it is a task item, the new node becomes an unchecked task item too.
 */
export function insertNew(
  root: MapNode,
  parent: MapNode,
  index: number,
  kind: NodeKind,
  like: MapNode | null = null,
): MapNode | null {
  if (isBlock(parent)) return null;
  const node = createNode("", kind, parent);
  const neighbour = parent.children[index - 1] ?? parent.children[index];
  parent.children.splice(index, 0, node);
  if (kind === "heading") node.skip = neighbour && neighbour.kind === "heading" ? neighbour.skip : 0;
  if (kind === "bullet" || kind === "ordered") node.marker = borrowMarker(node, kind);
  relink(root);
  if (!normalizeKinds(root, node)) return null;
  renumberAround(parent, parent.children.indexOf(node), node);
  if (like && like.checked !== null && isListItem(like) && isListItem(node)) node.checked = false;
  return node;
}

export function insertChild(root: MapNode, parent: MapNode): MapNode | null {
  if (isBlock(parent)) return null;
  const last = parent.children[parent.children.length - 1] ?? null;
  return insertNew(root, parent, parent.children.length, kindForChild(parent), last);
}

export function insertSibling(root: MapNode, node: MapNode, before: boolean): MapNode | null {
  const parent = node.parent;
  if (!parent) return insertChild(root, node);
  const index = parent.children.indexOf(node) + (before ? 0 : 1);
  return insertNew(root, parent, index, kindForSibling(node), node);
}

export function removeNode(node: MapNode): void {
  if (!node.parent) return;
  const from = detach(node);
  renumberAround(from.parent, from.index, null, from.lead);
}

/**
 * Moves a node to another position. zone is "before", "after" or "last child" relative to target.
 * Returns false when the result cannot be written as Markdown (a block coming after a heading, for example).
 * On false the tree is partly changed, so the caller must restore it from a snapshot.
 */
export function moveNode(root: MapNode, node: MapNode, target: MapNode, zone: Zone): boolean {
  if (!node.parent || isAncestorOrSelf(node, target)) return false;
  if (zone !== "child" && !target.parent) return false;
  if (zone === "child" && isBlock(target)) return false;
  const from = detach(node);
  renumberAround(from.parent, from.index, null, from.lead);
  return attach(root, node, target, zone);
}

/**
 * Inserts a node detached from the tree "before", "after" or as the "last child" of target. Its kind is kept wherever it can be written at that place.
 * Move and paste use the same rule. kind is for a node that has none of its own to keep.
 */
function attach(root: MapNode, node: MapNode, target: MapNode, zone: Zone, kind: NodeKind = node.kind): boolean {
  const parent = zone === "child" ? target : target.parent!;
  // A node added as a child always goes last. The place wins over keeping the kind (a bullet, numbered item or text that lands after a heading becomes a heading)
  const index = zone === "child" ? parent.children.length : parent.children.indexOf(target) + (zone === "after" ? 1 : 0);
  parent.children.splice(index, 0, node);
  node.parent = parent;
  setKind(node, kind);
  if (node.kind === "heading") {
    const neighbour = [parent.children[index - 1], parent.children[index + 1]].find((s) => s && s.kind === "heading");
    node.skip = neighbour ? neighbour.skip : 0;
  }
  relink(root);
  if (!normalizeKinds(root, node)) return false;
  renumberAround(parent, parent.children.indexOf(node), node);
  return true;
}

/**
 * Adds copies of a list of nodes, in order, as the last children of target (paste) or just above it (files dropped on its left half).
 * As the last children they keep their kinds, like nodes dropped one by one on the right half. Just above target, a line of text (what refers
 * to a file) gets the kind of a new sibling of target.
 * Returns the added nodes. null when some node cannot be placed (the tree is partly changed, so the caller must restore it).
 */
export function pasteNodes(root: MapNode, target: MapNode, nodes: MapNode[], zone: "before" | "child" = "child"): MapNode[] | null {
  if (zone === "child" ? isBlock(target) : !target.parent) return null;
  const added: MapNode[] = [];
  for (const source of nodes) {
    const node = freshCopy(source);
    const kind = zone === "before" && node.kind === "text" ? kindForSibling(target) : node.kind;
    if (!attach(root, node, target, zone, kind)) return null;
    added.push(node);
  }
  return added;
}

/** Moves a node one up (delta = -1) or down (delta = 1) among its siblings. */
export function reorder(root: MapNode, node: MapNode, delta: -1 | 1): boolean {
  const parent = node.parent;
  if (!parent) return false;
  const sibs = parent.children;
  const i = sibs.indexOf(node);
  const other = sibs[i + delta];
  if (!other) return false;
  return moveNode(root, node, other, delta < 0 ? "before" : "after");
}

/** Toggles the checkbox. A bullet or numbered item without a checkbox becomes an unchecked task item. */
export function toggleCheck(node: MapNode): boolean {
  if (!node.parent || !isListItem(node)) return false;
  node.checked = node.checked === null ? false : !node.checked;
  return true;
}

/** When the sibling just above is a heading, the chain of that heading and its last-child headings (shallowest first). */
function headingChainAbove(node: MapNode): MapNode[] {
  const sibs = node.parent?.children ?? [];
  const chain: MapNode[] = [];
  let s: MapNode | undefined = sibs[sibs.indexOf(node) - 1];
  while (s && s.kind === "heading") {
    chain.push(s);
    s = s.children[s.children.length - 1];
  }
  return chain;
}

/**
 * Makes the node a heading of level, as a child of the deepest heading open at that position that is shallower than level.
 * Only this node and its descendants move.
 */
function placeHeading(node: MapNode, level: number): void {
  const path: MapNode[] = [];
  for (let p = node.parent; p; p = p.parent) path.unshift(p);
  let cut = path.findIndex((p) => !isContainer(p));
  if (cut < 0) cut = path.length;
  const containers = path.slice(0, cut);
  // Among the last children of containers, the branch that leads to this node (it can be this node itself)
  const branch = cut < path.length ? path[cut] : node;
  const chain = branch === node ? headingChainAbove(node) : [];

  const open = [...containers, ...chain];
  let at = 0;
  for (let i = 0; i < open.length; i++) if (levelOf(open[i]) < level) at = i;
  const target = open[at];
  const below = at + 1 < containers.length ? containers[at + 1] : branch;

  const from = detach(node);
  renumberAround(from.parent, from.index, null, from.lead);
  setKind(node, "heading");
  const kids = target.children;
  const contents = kids.filter((k) => k.kind !== "heading").length;
  let index: number;
  if (at >= containers.length) index = kids.length;
  else if (below === node) index = Math.max(from.index, contents);
  else index = Math.max(kids.indexOf(below) + 1, contents);
  // When headings with deeper skipped levels follow, put it after them (putting it before would change their levels)
  const skip = level - levelOf(target) - 1;
  while (index < kids.length && kids[index].kind === "heading" && kids[index].skip > skip) index++;
  kids.splice(index, 0, node);
  node.parent = target;
  node.skip = skip;
}

/**
 * Applies what was written by editing to the node: one line, or a whole block (its kind and its lines as text). If the marker changed, the kind changes and the place follows.
 * Only this node and its descendants move; the parents of other nodes do not change.
 * Returns false when the result cannot be written as Markdown (the tree is partly changed, so the caller must restore it).
 */
export function applyLine(root: MapNode, node: MapNode, line: LineInfo): boolean {
  if (!node.parent) return false;
  node.text = line.text;

  if (line.kind === "heading") {
    if (node.kind !== "heading" || levelOf(node) !== line.level) placeHeading(node, line.level);
    relink(root);
    return normalizeKinds(root, node);
  }

  const wasOrdered = node.kind === "ordered";
  if (node.kind === "heading" || (node.kind === "rule" && line.kind !== "rule")) {
    // To the end of the children of the heading this line belongs to in Markdown (the deepest heading in the branch of the sibling just above)
    const chain = headingChainAbove(node);
    if (chain.length) {
      const from = detach(node);
      const target = chain[chain.length - 1];
      target.children.push(node);
      node.parent = target;
      renumberAround(from.parent, from.index, null, from.lead);
    }
  }
  const lead = leadNumber(node);
  node.kind = line.kind;
  node.skip = 0;
  node.marker = line.marker;
  node.checked = line.checked;
  // Rewriting the number of an item that stays numbered keeps the order of the run
  if (line.kind === "ordered" && !wasOrdered) node.number = line.number;
  relink(root);
  if (!normalizeKinds(root, node)) return false;

  const parent = node.parent;
  const index = parent.children.indexOf(node);
  if (node.kind === "ordered" && !wasOrdered) {
    const sibs = parent.children;
    const joins = sibs[index - 1]?.kind === "ordered" || sibs[index + 1]?.kind === "ordered";
    // When no neighbor is numbered, start from the number typed
    renumberAround(parent, index, node, joins ? undefined : node.number);
  } else if (node.kind !== "ordered" && wasOrdered) {
    renumberAround(parent, index);
    renumberAround(parent, index + 1, null, lead);
  }
  return true;
}

/**
 * Hands the previous id and fold state to a node (a rule) whose parent changed on re-parsing.
 * Nodes for which the per-parent matching (reconcile) found no partner are paired, in document order, with ones of the same kind and text.
 */
function adoptMoved(oldRoot: MapNode, newRoot: MapNode): void {
  const kept = new Set<number>();
  walk(newRoot, (n) => void kept.add(n.id));
  const before = new Set<number>();
  const lost = new Map<string, MapNode[]>();
  walk(oldRoot, (n) => {
    before.add(n.id);
    if (kept.has(n.id)) return;
    const key = n.kind + "\n" + n.text;
    lost.set(key, [...(lost.get(key) ?? []), n]);
  });
  walk(newRoot, (n) => {
    if (before.has(n.id)) return;
    const old = lost.get(n.kind + "\n" + n.text)?.shift();
    if (!old) return;
    n.id = old.id;
    n.collapsed = old.collapsed && n.children.length > 0;
  });
}

/**
 * Replaces the tree with the one re-parsed from the written Markdown. Code and comments left open are closed first, so that they do not take in what follows.
 * From here on, "output the original lines as they are" is judged against the current text.
 * When the written result disagrees with the tree (a text node given text starting with "- ", for example),
 * the shape read as Markdown is taken as the correct one.
 */
export function settle(doc: MapDoc): MapDoc {
  seal(doc);
  const next = parseMarkdown(serializeMarkdown(doc), doc.root.text, doc.defaultIndent);
  if (sameTree(doc.root, next.root)) adoptIds(doc.root, next.root);
  else {
    reconcile(doc.root, next.root);
    adoptMoved(doc.root, next.root);
  }
  return next;
}
