/** Markdown の見出しは 6 段階まで。 */
export const MAX_LEVEL = 6;

/**
 * ノードの種類。
 * heading / bullet / ordered / text は 1 行が 1 ノード。code / quote / table / comment はブロック全体で 1 ノード。
 * rule は区切り線（`---` など）の 1 行。子を持てず、前後を空行で区切って書く点はブロックと同じ。
 */
export type NodeKind = "heading" | "bullet" | "ordered" | "text" | "code" | "quote" | "table" | "comment" | "rule";

/** ファイルから読み込んだ時点の元の行。変更のない部分をそのまま書き戻すために保持する。書き換えない。 */
export interface RawInfo {
  /** 同じ解析の中で一意な番号。id と違い、Undo や再読み込みで付け替えない。 */
  key: number;
  kind: NodeKind;
  text: string;
  /** このノード自身の行（見出し・項目・文は 1 行、ブロックは全体）。 */
  lines: string[];
  /** 自身の行の後ろに続く空行（元のまま）。 */
  blanks: string[];
  /** 見出しのレベル。見出し以外は 0。 */
  level: number;
  /** 行頭の字下げ（元の文字のまま）。 */
  indent: string;
  /** 親の「子が始まる桁」。見出しやルートの下なら 0。 */
  parentCols: number;
  marker: string;
  number: number;
  checked: boolean | null;
  parentKey: number;
  /** 文書の順で次に来るノード。最後のノードは -1。 */
  nextKey: number;
  childKeys: number[];
}

/** ノードの中身（親と子のつながりを除いた物）。 */
interface NodeFields {
  id: number;
  kind: NodeKind;
  /** 記号を除いた 1 行の文字。ブロックは字下げを除いた全体の Markdown。ルートはファイル名。 */
  text: string;
  /** 見出しが親に対して飛ばしているレベル数。「# の直下の ###」なら 1。 */
  skip: number;
  /** バレットの記号（- * +）または番号の区切り（. )）。 */
  marker: string;
  /** 番号つきの項目の番号。 */
  number: number;
  /** チェックつきの項目（- [ ] / - [x]）の状態。チェックの無いノードは null。 */
  checked: boolean | null;
  collapsed: boolean;
  /** 見るだけのモード（プレゼン）の間、見せないノード。editor が、モードの出入りで付け外しする。ファイルには関わらない。 */
  hidden: boolean;
  raw: RawInfo | null;
}

export interface MapNode extends NodeFields {
  children: MapNode[];
  parent: MapNode | null;
}

/**
 * 書き換えられないノード。editor の層の外（画面、Obsidian との接続）は、木をこの型で読む。
 * `node.text = …` や `node.children.push(…)` は、型検査で止まる。木を変えるのは、editor の命令だけ。
 */
export interface ReadonlyNode extends Readonly<NodeFields> {
  readonly children: readonly ReadonlyNode[];
  readonly parent: ReadonlyNode | null;
}

/**
 * 木を読むだけの関数が受け取る形。N は、親と子の型（`MapNode` か `ReadonlyNode`）。
 * 受け取った型のままノードを返せるように、読むだけの関数は `<N extends NodeOf<N>>` と書く。
 */
export interface NodeOf<N> extends Readonly<NodeFields> {
  readonly children: readonly N[];
  readonly parent: N | null;
}

/** 入れ子の行の字下げの単位: タブ、空白 4 つ、空白 2 つ。 */
export type IndentUnit = "tab" | "space4" | "space2";

export const INDENT_UNITS: readonly IndentUnit[] = ["tab", "space4", "space2"];

/** 設定「既定の字下げ」の、最初の値。 */
export const DEFAULT_INDENT: IndentUnit = "tab";

export interface MapDoc {
  /** 仮想ルート。text はファイル名。 */
  root: MapNode;
  frontMatter: string[];
  eol: string;
  /** 元のファイルが改行で終わっていたか（空のファイルは true として扱う）。 */
  endsWithNewline: boolean;
  /** そのノートが使っている字下げ。入れ子の行がまだ無ければ null。 */
  indent: IndentUnit | null;
  /** indent が null のときに、新しく書く入れ子の行に使う字下げ（設定の「既定の字下げ」）。 */
  defaultIndent: IndentUnit;
}

/** 動かす先・足す先の、相手のノードに対する位置: 前、後ろ、子の末尾。 */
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

/** 子を持てず、前後を空行で区切って書くノード（コード・引用・表・コメントと、区切り線）。 */
export function isBlock(node: Pick<ReadonlyNode, "kind">): boolean {
  return isMultiline(node) || node.kind === "rule";
}

/** 複数行になれるブロック（コード・引用・表・コメント）。複数行の入力欄で書く。区切り線は 1 行なので入らない。 */
export function isMultiline(node: Pick<ReadonlyNode, "kind">): boolean {
  return node.kind === "code" || node.kind === "quote" || node.kind === "table" || node.kind === "comment";
}

/** 中の文字を Markdown として描かないブロック（コードとコメント）。埋め込みや書式を読まない。 */
export function isVerbatim(node: Pick<ReadonlyNode, "kind">): boolean {
  return node.kind === "code" || node.kind === "comment";
}

export function isListItem(node: Pick<ReadonlyNode, "kind">): boolean {
  return node.kind === "bullet" || node.kind === "ordered";
}

/** 見出しのレベル。仮想ルートは 0。見出し以外では意味を持たない。 */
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

/** id を保ったままツリーを複製する（Undo 用）。raw は書き換えないので共有する。 */
export function cloneTree(node: MapNode): MapNode {
  const copy: MapNode = { ...node, parent: null, children: node.children.map(cloneTree) };
  for (const child of copy.children) child.parent = copy;
  return copy;
}

/** 新しい id を付けた複製を作る（貼り付け用）。元の行（raw）は引き継がない。 */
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

/** 折りたたみ状態の保存に使う、ルートからの文字の並び。 */
export function titlePath(node: ReadonlyNode): string {
  const parts: string[] = [];
  for (let n: ReadonlyNode = node; n.parent; n = n.parent) parts.unshift(n.text);
  return parts.join("\t");
}

/** 2 つのツリーが同じ構造・同じ種類・同じ内容かどうか。ルートの文字（ファイル名）は比べない。 */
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

/** 同じ形の 2 つのツリーの間で、id と折りたたみ状態を位置で引き継ぐ。 */
export function adoptIds(oldNode: MapNode, newNode: MapNode): void {
  newNode.id = oldNode.id;
  newNode.collapsed = oldNode.collapsed && newNode.children.length > 0;
  newNode.children.forEach((child, i) => adoptIds(oldNode.children[i], child));
}

/**
 * 再読み込みした新しいツリーに、古いツリーの id と折りたたみ状態を引き継ぐ。
 * まず文字が一致する子を対応させ、残りは同じ位置の子を対応させる（文字を変えた場合）。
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

/** 子に見出しを持てるノード（ルートと見出し）。この下の文は、項目にしなくても置ける。 */
export function isContainer(node: MapNode): boolean {
  return !node.parent || node.kind === "heading";
}
