/** Markdown の見出しは 6 段階まで。 */
export const MAX_LEVEL = 6;

/**
 * ノードの種類。
 * heading / bullet / ordered / text は 1 行が 1 ノード。code / quote / table はブロック全体で 1 ノード。
 */
export type NodeKind = "heading" | "bullet" | "ordered" | "text" | "code" | "quote" | "table";

export const LINE_KINDS: readonly NodeKind[] = ["heading", "bullet", "ordered", "text"];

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
  parentKey: number;
  /** 文書の順で次に来るノード。最後のノードは -1。 */
  nextKey: number;
  childKeys: number[];
}

export interface MapNode {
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
  collapsed: boolean;
  children: MapNode[];
  parent: MapNode | null;
  raw: RawInfo | null;
}

export interface MapDoc {
  /** 仮想ルート。text はファイル名。 */
  root: MapNode;
  frontMatter: string[];
  eol: string;
  /** 元のファイルが改行で終わっていたか（空のファイルは true として扱う）。 */
  endsWithNewline: boolean;
  /** 新しく書く入れ子の字下げにタブを使うか。 */
  useTab: boolean;
}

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
    collapsed: false,
    children: [],
    parent,
    raw: null,
  };
}

export function isBlock(node: MapNode): boolean {
  return node.kind === "code" || node.kind === "quote" || node.kind === "table";
}

export function isListItem(node: MapNode): boolean {
  return node.kind === "bullet" || node.kind === "ordered";
}

/** 見出しのレベル。仮想ルートは 0。見出し以外では意味を持たない。 */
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

export function isAncestorOrSelf(ancestor: MapNode, node: MapNode): boolean {
  for (let n: MapNode | null = node; n; n = n.parent) if (n === ancestor) return true;
  return false;
}

export function indexNodes(root: MapNode): Map<number, MapNode> {
  const map = new Map<number, MapNode>();
  walk(root, (n) => map.set(n.id, n));
  return map;
}

/** 折りたたみ状態の保存に使う、ルートからの文字の並び。 */
export function titlePath(node: MapNode): string {
  const parts: string[] = [];
  for (let n: MapNode = node; n.parent; n = n.parent) parts.unshift(n.text);
  return parts.join("\t");
}

/** 2 つのツリーが同じ構造・同じ種類・同じ内容かどうか。ルートの文字（ファイル名）は比べない。 */
export function sameTree(a: MapNode, b: MapNode, isRoot = true): boolean {
  if (!isRoot) {
    if (a.kind !== b.kind || a.text !== b.text) return false;
    if (a.kind === "heading" && a.skip !== b.skip) return false;
    if (a.kind === "ordered" && a.number !== b.number) return false;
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

// ---------------------------------------------------------------- 種類の決まり

function isContainer(node: MapNode): boolean {
  return !node.parent || node.kind === "heading";
}

/** 隣の兄弟から、バレットの記号や番号の区切りを借りる。 */
export function borrowMarker(node: MapNode, kind: "bullet" | "ordered"): string {
  const sibs = node.parent?.children ?? [];
  const i = sibs.indexOf(node);
  for (const s of [sibs[i - 1], sibs[i + 1], node.parent]) {
    if (s && s !== node && s.parent && s.kind === kind && s.marker) return s.marker;
  }
  return kind === "bullet" ? "-" : ".";
}

/** ノードの種類を変える。記号や飛び階層など、種類に付随する値も整える。 */
export function setKind(node: MapNode, kind: NodeKind): void {
  if (node.kind === kind) return;
  if (kind === "bullet" || kind === "ordered") node.marker = borrowMarker(node, kind);
  else node.marker = "";
  node.kind = kind;
  if (kind === "heading") {
    const sibs = node.parent?.children ?? [];
    const i = sibs.indexOf(node);
    const neighbour = [sibs[i - 1], sibs[i + 1]].find((s) => s && s.kind === "heading");
    node.skip = neighbour ? neighbour.skip : 0;
  } else {
    node.skip = 0;
  }
}

/** 新しく足すノードの種類: 兄弟として足すときは元のノードに、子として足すときは末尾の子に合わせる。 */
export function kindForSibling(node: MapNode): NodeKind {
  return isBlock(node) ? "bullet" : node.kind;
}

export function kindForChild(parent: MapNode): NodeKind {
  const last = parent.children[parent.children.length - 1];
  if (!last || isBlock(last)) return "bullet";
  if (last.kind === "heading") {
    return levelOf(parent) + 1 + last.skip > MAX_LEVEL ? "bullet" : "heading";
  }
  return last.kind;
}

/**
 * 動かしたノードの種類を、移動先の隣の兄弟に合わせる。
 * バレット・番号・文どうしは隣（上、無ければ下）の種類になる。隣に同じ種類があれば変えない。見出しとブロックはここでは変えない。
 */
export function adaptKind(node: MapNode): void {
  if (node.kind === "heading" || isBlock(node)) return;
  const sibs = node.parent?.children ?? [];
  const i = sibs.indexOf(node);
  // 上か下に同じ種類の兄弟がいれば、その並びに入っただけなので変えない（リストの先頭へ動かした項目など）
  if (sibs[i - 1]?.kind === node.kind || sibs[i + 1]?.kind === node.kind) return;
  const neighbour = sibs[i - 1] ?? sibs[i + 1];
  if (!neighbour || neighbour.kind === "heading" || isBlock(neighbour)) return;
  const kind = neighbour.kind === "text" && node.children.length ? "bullet" : neighbour.kind;
  setKind(node, kind);
}

/**
 * 木を Markdown として書ける形に整える。木を変える操作のあとに必ず通す。
 * - 見出しはルートか見出しの子にしかなれず、7 段目以降にもなれない。なれない見出しはバレットにする
 * - 見出しの子の並びは「見出し以外が先、見出しが後」。崩れた所は moved（今動かしたノード）の種類を変えて直す
 * - 文は子を持てない。子ができたらバレットにする
 * 直せない形（ブロックが見出しの後ろにある、ブロックに子がある）が残ったら false を返す。
 */
export function normalizeKinds(root: MapNode, moved: MapNode | null = null): boolean {
  let ok = true;
  const visit = (parent: MapNode, level: number) => {
    const kids = parent.children;
    if (kids.length) {
      if (isBlock(parent)) ok = false;
      else if (parent.kind === "text" && parent.parent) setKind(parent, "bullet");
    }
    const container = isContainer(parent);
    for (const k of kids) {
      if (k.kind !== "heading") continue;
      if (!container || level + 1 + k.skip > MAX_LEVEL) {
        // 飛び階層を詰めれば 6 段に収まるなら見出しのまま残す
        if (container && level + 1 <= MAX_LEVEL) k.skip = MAX_LEVEL - level - 1;
        else setKind(k, "bullet");
      }
    }
    if (container) {
      // 見出しより後ろに見出し以外があれば直す
      for (let guard = 0; guard < kids.length + 1; guard++) {
        const firstHeading = kids.findIndex((k) => k.kind === "heading");
        if (firstHeading < 0) break;
        let lastContent = -1;
        for (let i = kids.length - 1; i > firstHeading; i--) {
          if (kids[i].kind !== "heading") {
            lastContent = i;
            break;
          }
        }
        if (lastContent < 0) break;
        const movedIndex = moved ? kids.indexOf(moved) : -1;
        if (moved && movedIndex >= 0 && moved.kind === "heading" && movedIndex < lastContent) {
          // 動かした見出しが、見出し以外より前に入った。隣の種類に合わせる
          const neighbour = [kids[movedIndex - 1], kids[movedIndex + 1]].find(
            (s) => s && s.kind !== "heading" && !isBlock(s),
          );
          const kind = neighbour ? neighbour.kind : "bullet";
          setKind(moved, kind === "text" && moved.children.length ? "bullet" : kind);
          continue;
        }
        // 見出しの後ろにある見出し以外を、見出しにする
        const k = kids[lastContent];
        if (isBlock(k) || level + 1 > MAX_LEVEL) {
          ok = false;
          break;
        }
        const prev = kids[lastContent - 1];
        k.kind = "heading";
        k.marker = "";
        k.skip = prev && prev.kind === "heading" ? prev.skip : 0;
        if (level + 1 + k.skip > MAX_LEVEL) k.skip = 0;
      }
      // 兄弟の見出しレベルは「後ろほど深くならない」必要がある。
      // そうでないと、読み直したときに後ろの兄弟が前の兄弟の子になってしまう。
      let prevSkip = Infinity;
      for (const k of kids) {
        if (k.kind !== "heading") continue;
        k.skip = Math.min(k.skip, prevSkip);
        prevSkip = k.skip;
      }
    }
    for (const k of kids) visit(k, k.kind === "heading" && container ? level + 1 + k.skip : level);
  };
  visit(root, 0);
  return ok;
}

/**
 * index の位置（とその 1 つ前）を含む番号つきの並びを、連番に振り直す。
 * 先頭の番号は、並びの中のいちばん小さい番号。skip（今足した・動かしたノード）は数えない。
 * lead は、並びの先頭だったノードを index から取り除いたときの、そのノードの番号。
 */
export function renumberAround(
  parent: MapNode,
  index: number,
  skip: MapNode | null = null,
  lead?: number,
): void {
  const kids = parent.children;
  for (const at of [index - 1, index]) {
    if (at < 0 || at >= kids.length || kids[at].kind !== "ordered") continue;
    let start = at;
    while (start > 0 && kids[start - 1].kind === "ordered") start--;
    let end = at;
    while (end + 1 < kids.length && kids[end + 1].kind === "ordered") end++;
    const run = kids.slice(start, end + 1);
    const others = run.filter((k) => k !== skip);
    let n = others.length ? Math.min(...others.map((k) => k.number)) : 1;
    if (lead !== undefined && start === index) n = lead;
    const like = others.find((k) => k.marker);
    for (const k of run) {
      k.number = n++;
      if (!k.marker || k === skip) k.marker = like ? like.marker : k.marker || ".";
    }
  }
}

/** 種類の切り替えで取れる種類かどうか。 */
export function canSetKind(node: MapNode, kind: NodeKind): boolean {
  const parent = node.parent;
  if (!parent || isBlock(node) || !LINE_KINDS.includes(kind)) return false;
  if (kind === node.kind) return true;
  const sibs = parent.children;
  const i = sibs.indexOf(node);
  if (kind === "heading") {
    if (!isContainer(parent)) return false;
    if (levelOf(parent) + 1 > MAX_LEVEL) return false;
    // 後ろの兄弟がすべて見出しでないと、見出しより後ろに見出し以外が残る
    return sibs.slice(i + 1).every((s) => s.kind === "heading");
  }
  if (kind === "text" && node.children.length) return false;
  // 見出しをやめるときは、前の兄弟に見出しがあると順番が崩れる
  if (node.kind === "heading") return sibs.slice(0, i).every((s) => s.kind !== "heading");
  return true;
}
