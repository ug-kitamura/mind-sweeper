/** Markdown の見出しは 6 段階まで。 */
export const MAX_LEVEL = 6;

/** ファイルから読み込んだ時点の元テキスト。変更のない部分をそのまま書き戻すために保持する。 */
export interface RawInfo {
  headingLine: string;
  title: string;
  level: number;
  /** この見出しから次の見出しまでの行（元のまま）。 */
  bodyLines: string[];
  /** bodyLines の前後の空行を除いて連結したもの。 */
  body: string;
}

export interface MapNode {
  id: number;
  title: string;
  /** 見出し間の内容（箇条書き・段落・コードなど）を Markdown のまま持つ。 */
  body: string;
  /** 親に対して飛ばしている見出しレベル数。「# の直下の ###」なら 1。 */
  skip: number;
  collapsed: boolean;
  children: MapNode[];
  parent: MapNode | null;
  raw: RawInfo | null;
}

export interface MapDoc {
  /** 仮想ルート。title はファイル名、body は最初の見出しより前の本文。 */
  root: MapNode;
  frontMatter: string[];
  eol: string;
  /** 元のファイルが改行で終わっていたか（空のファイルは true として扱う）。 */
  endsWithNewline: boolean;
}

let idCounter = 1;

export function newId(): number {
  return idCounter++;
}

export function createNode(title: string, parent: MapNode | null = null): MapNode {
  return {
    id: newId(),
    title,
    body: "",
    skip: 0,
    collapsed: false,
    children: [],
    parent,
    raw: null,
  };
}

/** 書き出すときの見出しレベル。仮想ルートは 0。 */
export function levelOf(node: MapNode): number {
  let level = 0;
  for (let n: MapNode = node; n.parent; n = n.parent) level += 1 + n.skip;
  return level;
}

export function depthOf(node: MapNode): number {
  let depth = 0;
  for (let n: MapNode = node; n.parent; n = n.parent) depth++;
  return depth;
}

export function walk(node: MapNode, fn: (node: MapNode) => void): void {
  fn(node);
  for (const child of node.children) walk(child, fn);
}

export function maxLevel(node: MapNode, level = 0): number {
  let max = level;
  for (const child of node.children) {
    max = Math.max(max, maxLevel(child, level + 1 + child.skip));
  }
  return max;
}

/**
 * 兄弟の見出しレベルは「後ろほど深くならない」必要がある。
 * そうでないと、書き出したテキストを読み直したときに後ろの兄弟が前の兄弟の子になってしまう。
 */
export function normalizeSkips(node: MapNode): void {
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    if (i > 0) child.skip = Math.min(child.skip, node.children[i - 1].skip);
    normalizeSkips(child);
  }
}

export function relink(node: MapNode, parent: MapNode | null = null): void {
  node.parent = parent;
  for (const child of node.children) relink(child, node);
}

/** id を保ったままツリーを複製する（Undo 用）。parent は relink で張り直す。 */
export function cloneTree(node: MapNode): MapNode {
  const copy: MapNode = { ...node, parent: null, children: node.children.map(cloneTree) };
  for (const child of copy.children) child.parent = copy;
  return copy;
}

export function isAncestorOrSelf(ancestor: MapNode, node: MapNode): boolean {
  for (let n: MapNode | null = node; n; n = n.parent) if (n === ancestor) return true;
  return false;
}

export function indexNodes(root: MapNode): Map<number, MapNode> {
  const map = new Map<number, MapNode>();
  walk(root, (n) => map.set(n.id, n));
  return map;
}

/** 折りたたみ状態の保存に使う、ルートからのタイトルの並び。 */
export function titlePath(node: MapNode): string {
  const parts: string[] = [];
  for (let n: MapNode = node; n.parent; n = n.parent) parts.unshift(n.title);
  return parts.join("\t");
}

/**
 * 再読み込みした新しいツリーに、古いツリーの id と折りたたみ状態を引き継ぐ。
 * まずタイトルが一致する子を対応させ、残りは同じ位置の子を対応させる（タイトル変更の場合）。
 */
export function reconcile(oldNode: MapNode, newNode: MapNode): void {
  newNode.id = oldNode.id;
  newNode.collapsed = oldNode.collapsed && newNode.children.length > 0;
  const used = new Set<MapNode>();
  const matches = new Map<MapNode, MapNode>();
  newNode.children.forEach((child, i) => {
    const sameIndex = oldNode.children[i];
    const hit =
      sameIndex && !used.has(sameIndex) && sameIndex.title === child.title
        ? sameIndex
        : oldNode.children.find((o) => !used.has(o) && o.title === child.title);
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
