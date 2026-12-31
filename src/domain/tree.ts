/** Markdown headings have at most 6 levels. */
export const MAX_LEVEL = 6;

/**
 * The kind of a node.
 * heading / bullet / ordered / text are one node per line. code / quote / table / comment are one node per block.
 * rule is one line of a rule (`---` and so on). Like a block, it cannot have children and is written with blank lines around it.
 */
export type NodeKind = "heading" | "bullet" | "ordered" | "text" | "code" | "quote" | "table" | "comment" | "rule";

/** The original lines as read from the file. Kept to write unchanged parts back as they are. Never rewritten. */
export interface RawInfo {
  /** A number unique within one parse. Unlike id, it is not reassigned by undo or reload. */
  key: number;
  kind: NodeKind;
  text: string;
  /** The node's own lines (one line for headings, items and text; the whole thing for a block). */
  lines: string[];
  /** The blank lines that follow its own lines (as in the original). */
  blanks: string[];
  /** Heading level. 0 for non-headings. */
  level: number;
  /** The leading indent (the original characters). */
  indent: string;
  /** The parent's "column where children start". 0 under a heading or the root. */
  parentCols: number;
  marker: string;
  number: number;
  checked: boolean | null;
  parentKey: number;
  /** The node that comes next in document order. -1 for the last node. */
  nextKey: number;
  childKeys: number[];
  /**
   * Set on an item with code that starts on the item's own line (`` - ```js ``), and on that code. The item's line then ends before the fence,
   * and the first line of the code has an indent in place of the marker.
   */
  shared: boolean;
}

/** The content of a node (everything but the links to parent and children). */
interface NodeFields {
  id: number;
  kind: NodeKind;
  /** One line of text without the marker. For a block, the whole Markdown without the indent. For the root, the file name. */
  text: string;
  /** The number of levels a heading skips relative to its parent. 1 for "### right under #". */
  skip: number;
  /** The bullet marker (- * +) or the number delimiter (. )). */
  marker: string;
  /** The number of a numbered item. */
  number: number;
  /** The state of a task item (- [ ] / - [x]). null for a node with no checkbox. */
  checked: boolean | null;
  collapsed: boolean;
  /** A node not shown in view-only mode (presentation). The editor sets and clears it when entering and leaving the mode. It has nothing to do with the file. */
  hidden: boolean;
  raw: RawInfo | null;
}

export interface MapNode extends NodeFields {
  children: MapNode[];
  parent: MapNode | null;
}

/**
 * A node that cannot be modified. Outside the editor layer (the screen, the Obsidian glue), the tree is read through this type.
 * `node.text = …` and `node.children.push(…)` are stopped by the type checker. Only the editor's commands change the tree.
 */
export interface ReadonlyNode extends Readonly<NodeFields> {
  readonly children: readonly ReadonlyNode[];
  readonly parent: ReadonlyNode | null;
}

/**
 * The shape taken by functions that only read the tree. N is the type of parent and children (`MapNode` or `ReadonlyNode`).
 * Read-only functions are written as `<N extends NodeOf<N>>` so that they return nodes in the type they received.
 */
export interface NodeOf<N> extends Readonly<NodeFields> {
  readonly children: readonly N[];
  readonly parent: N | null;
}

/** The indent unit of nested lines: tab, 4 spaces, 2 spaces. */
export type IndentUnit = "tab" | "space4" | "space2";

export const INDENT_UNITS: readonly IndentUnit[] = ["tab", "space4", "space2"];

/** The initial value of the "Default indentation" setting. */
export const DEFAULT_INDENT: IndentUnit = "tab";

export interface MapDoc {
  /** The virtual root. text is the file name. */
  root: MapNode;
  frontMatter: string[];
  eol: string;
  /** Whether the original file ended with a newline (an empty file counts as true). */
  endsWithNewline: boolean;
  /** The indent the note uses. null when it has no nested lines yet. */
  indent: IndentUnit | null;
  /** The indent used for newly written nested lines when indent is null (the "Default indentation" setting). */
  defaultIndent: IndentUnit;
}

/** The position, relative to a target node, to move or add to: before, after, last child. */
export type Zone = "before" | "after" | "child";

let idCounter = 1;

export function newId(): number {
  return idCounter++;
}

export function createNode(text: string, kind: NodeKind = "heading", parent: MapNode | null = null): MapNode {
  return {
    id: newId(),
    kind,
    text,
    skip: 0,
    marker: kind === "ordered" ? "." : kind === "bullet" ? "-" : "",
    number: 1,
    checked: null,
    collapsed: false,
    hidden: false,
    children: [],
    parent,
    raw: null,
  };
}

/** Nodes that cannot have children and are written with blank lines around them (code, quote, table, comment, and rule). */
export function isBlock(node: Pick<ReadonlyNode, "kind">): boolean {
  return isMultiline(node) || node.kind === "rule";
}

/** Blocks that can span several lines (code, quote, table, comment). Written in a multi-line input field. A rule is one line, so it is not included. */
export function isMultiline(node: Pick<ReadonlyNode, "kind">): boolean {
  return node.kind === "code" || node.kind === "quote" || node.kind === "table" || node.kind === "comment";
}

/** Blocks whose text is not rendered as Markdown (code and comment). Embeds and marks are not read in them. */
export function isVerbatim(node: Pick<ReadonlyNode, "kind">): boolean {
  return node.kind === "code" || node.kind === "comment";
}

export function isListItem(node: Pick<ReadonlyNode, "kind">): boolean {
  return node.kind === "bullet" || node.kind === "ordered";
}

/** Heading level. 0 for the virtual root. Meaningless for non-headings. */
export function levelOf(node: ReadonlyNode): number {
  let level = 0;
  for (let n: ReadonlyNode = node; n.parent; n = n.parent) level += 1 + n.skip;
  return level;
}

export function depthOf(node: ReadonlyNode): number {
  let depth = 0;
  for (let n: ReadonlyNode = node; n.parent; n = n.parent) depth++;
  return depth;
}

export function walk<N extends NodeOf<N>>(node: N, fn: (node: N) => void): void {
  fn(node);
  for (const child of node.children) walk(child, fn);
}

export function relink(node: MapNode, parent: MapNode | null = null): void {
  node.parent = parent;
  for (const child of node.children) relink(child, node);
}

/** Clones the tree keeping the ids (for undo). raw is never rewritten, so it is shared. */
export function cloneTree(node: MapNode): MapNode {
  const copy: MapNode = { ...node, parent: null, children: node.children.map(cloneTree) };
  for (const child of copy.children) child.parent = copy;
  return copy;
}

/** Makes a copy with new ids (for paste). The original lines (raw) are not carried over. */
export function freshCopy(node: MapNode): MapNode {
  const copy: MapNode = { ...node, id: newId(), parent: null, raw: null, children: node.children.map(freshCopy) };
  for (const child of copy.children) child.parent = copy;
  return copy;
}

export function isAncestorOrSelf(ancestor: ReadonlyNode, node: ReadonlyNode): boolean {
  for (let n: ReadonlyNode | null = node; n; n = n.parent) if (n === ancestor) return true;
  return false;
}

export function indexNodes(root: MapNode): Map<number, MapNode> {
  const map = new Map<number, MapNode>();
  walk(root, (n) => map.set(n.id, n));
  return map;
}

/** The texts from the root, used to save fold state. */
export function titlePath(node: ReadonlyNode): string {
  const parts: string[] = [];
  for (let n: ReadonlyNode = node; n.parent; n = n.parent) parts.unshift(n.text);
  return parts.join("\t");
}

/** Whether two trees have the same structure, kinds and content. The root's text (the file name) is not compared. */
export function sameTree(a: MapNode, b: MapNode, isRoot = true): boolean {
  if (!isRoot) {
    if (a.kind !== b.kind || a.text !== b.text) return false;
    if (a.kind === "heading" && a.skip !== b.skip) return false;
    if (a.kind === "ordered" && a.number !== b.number) return false;
    if (a.checked !== b.checked) return false;
  }
  if (a.children.length !== b.children.length) return false;
  return a.children.every((child, i) => sameTree(child, b.children[i], false));
}

/** Carries only the ids over by position between two trees of the same shape (the folds of the new tree are left as they are). */
export function adoptNumbers(oldNode: MapNode, newNode: MapNode): void {
  newNode.id = oldNode.id;
  newNode.children.forEach((child, i) => adoptNumbers(oldNode.children[i], child));
}

/** Carries ids and fold state over by position between two trees of the same shape. */
export function adoptIds(oldNode: MapNode, newNode: MapNode): void {
  newNode.id = oldNode.id;
  newNode.collapsed = oldNode.collapsed && newNode.children.length > 0;
  newNode.children.forEach((child, i) => adoptIds(oldNode.children[i], child));
}

/**
 * Carries the ids and fold state of the old tree over to a newly re-parsed tree.
 * Children with matching text are paired first; the rest are paired by position (for when the text changed).
 */
export function reconcile(oldNode: MapNode, newNode: MapNode): void {
  newNode.id = oldNode.id;
  newNode.collapsed = oldNode.collapsed && newNode.children.length > 0;
  const used = new Set<MapNode>();
  const matches = new Map<MapNode, MapNode>();
  newNode.children.forEach((child, i) => {
    const sameIndex = oldNode.children[i];
    const hit =
      sameIndex && !used.has(sameIndex) && sameIndex.text === child.text
        ? sameIndex
        : oldNode.children.find((o) => !used.has(o) && o.text === child.text);
    if (hit) {
      used.add(hit);
      matches.set(child, hit);
    }
  });
  newNode.children.forEach((child, i) => {
    if (matches.has(child)) return;
    const sameIndex = oldNode.children[i];
    if (sameIndex && !used.has(sameIndex)) {
      used.add(sameIndex);
      matches.set(child, sameIndex);
    }
  });
  for (const [child, old] of matches) reconcile(old, child);
}

/** Nodes that can have headings as children (the root and headings). Text under them can stay text without becoming a list item. */
export function isContainer(node: MapNode): boolean {
  return !node.parent || node.kind === "heading";
}
