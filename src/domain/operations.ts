import { LineInfo, parseMarkdown, serializeMarkdown } from "./markdown";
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
  isMultiline,
  isContainer,
  isListItem,
  levelOf,
  reconcile,
  relink,
  sameTree,
  walk,
} from "./tree";

/** 木を変える操作。どれも呼んだあとに settle を通して、書き出した Markdown と木をそろえる。 */

export type { Zone };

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

/**
 * 空のノードを足す。子を持てない親（コード・引用・表）には足せず、null を返す。
 * like は種類を合わせた相手。チェックつきなら、新しいノードも未チェックのチェックつきにする。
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
  if (node.kind === "rule") absorbTail(from.parent, from.index);
}

/**
 * 見出しのすぐ後ろにあった区切り線が、index の位置から無くなった（消した、動かした、線でなくなった）あとの後始末。
 * 線の後ろに続いていた見出し以外の中身は、Markdown の読み方どおり、すぐ上の見出しの枝のいちばん深い見出しの下に入れる
 * （そのままにすると、見出しの後ろの中身として、見出しに変えられてしまう）。
 */
function absorbTail(parent: MapNode, index: number): void {
  const kids = parent.children;
  const above = kids[index - 1];
  if (!isContainer(parent) || !above || above.kind !== "heading") return;
  let end = index;
  while (end < kids.length && kids[end].kind !== "heading" && kids[end].kind !== "rule") end++;
  if (end === index) return;
  let target = above;
  for (let last = target.children[target.children.length - 1]; last && last.kind === "heading"; last = target.children[target.children.length - 1]) target = last;
  const moved = kids.splice(index, end - index);
  for (const n of moved) n.parent = target;
  target.children.push(...moved);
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
  if (node.kind === "rule" && !(zone !== "child" && target.parent === from.parent)) absorbTail(from.parent, from.index);
  return attach(root, node, target, zone);
}

/**
 * 木から外してあるノードを、target に対して「前」「後ろ」「子の末尾」に入れる。種類は、その場所に書ける限り元のまま保つ。
 * 移動と貼り付けで同じ決まりを使う。
 */
function attach(root: MapNode, node: MapNode, target: MapNode, zone: Zone): boolean {
  const parent = zone === "child" ? target : target.parent!;
  // 子として足すときは、必ず末尾。置く場所は、種類を保つことより優先する（見出しの後ろに来たバレット・番号・文は、見出しになる）
  const index = zone === "child" ? parent.children.length : parent.children.indexOf(target) + (zone === "after" ? 1 : 0);
  parent.children.splice(index, 0, node);
  node.parent = parent;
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
 * ノードの並びの複製を、target の子の末尾に順に足す（貼り付け）。結果は、1 つずつ右半分に落としたときと同じ。
 * 足したノードを返す。置けないノードがあるときは null（木は途中まで変わっているので、呼び出し側で戻すこと）。
 */
export function pasteNodes(root: MapNode, target: MapNode, nodes: MapNode[]): MapNode[] | null {
  if (isBlock(target)) return null;
  const added: MapNode[] = [];
  for (const source of nodes) {
    const node = freshCopy(source);
    if (!attach(root, node, target, "child")) return null;
    added.push(node);
  }
  return added;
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

/** チェックを切り替える。チェックの無いバレット・番号は、未チェックのチェックつきにする。 */
export function toggleCheck(node: MapNode): boolean {
  if (!node.parent || !isListItem(node)) return false;
  node.checked = node.checked === null ? false : !node.checked;
  return true;
}

/** すぐ上の兄弟が見出しのとき、その見出しと、末尾の見出しをたどった連なり（浅い順）。 */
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
 * ノードを level の見出しにして、その位置で開いている見出しのうち level より浅いいちばん深い見出しの子にする。
 * 動くのはこのノードと子孫だけ。
 */
function placeHeading(node: MapNode, level: number): void {
  const path: MapNode[] = [];
  for (let p = node.parent; p; p = p.parent) path.unshift(p);
  let cut = path.findIndex((p) => !isContainer(p));
  if (cut < 0) cut = path.length;
  const containers = path.slice(0, cut);
  // containers の末尾の子のうち、このノードへ続く枝（このノード自身のこともある）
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
  // 後ろに、より深い飛び階層の見出しが続くときは、その後ろに置く（前に置くと、それらのレベルが変わってしまう）
  const skip = level - levelOf(target) - 1;
  while (index < kids.length && kids[index].kind === "heading" && kids[index].skip > skip) index++;
  kids.splice(index, 0, node);
  node.parent = target;
  node.skip = skip;
}

/**
 * 編集で書き換えた 1 行を、ノードに反映する。記号が変わっていれば種類が変わり、置き場所もそれに合わせる。
 * 動くのはこのノードと子孫だけで、ほかのノードの親は変えない。
 * Markdown として書けない形になるときは false を返す（木は途中まで変わっているので、呼び出し側で戻すこと）。
 */
export function applyLine(root: MapNode, node: MapNode, line: LineInfo): boolean {
  if (!node.parent || isMultiline(node)) return false;
  node.text = line.text;

  if (line.kind === "heading") {
    if (node.kind !== "heading" || levelOf(node) !== line.level) placeHeading(node, line.level);
    relink(root);
    return normalizeKinds(root, node);
  }

  const wasOrdered = node.kind === "ordered";
  if (node.kind === "heading" || (node.kind === "rule" && line.kind !== "rule")) {
    // Markdown でこの行が属する見出し（すぐ上の兄弟の枝のいちばん深い見出し）の子の末尾へ
    const chain = headingChainAbove(node);
    if (chain.length) {
      const wasRule = node.kind === "rule";
      const from = detach(node);
      const target = chain[chain.length - 1];
      target.children.push(node);
      node.parent = target;
      renumberAround(from.parent, from.index, null, from.lead);
      // 線でなくなったら、線の後ろに続いていた中身も、同じ見出しの下に入る
      if (wasRule) absorbTail(from.parent, from.index);
    }
  }
  const lead = leadNumber(node);
  node.kind = line.kind;
  node.skip = 0;
  node.marker = line.marker;
  node.checked = line.checked;
  // 同じ番号つきのまま番号を書き換えても、並びの順のままにする
  if (line.kind === "ordered" && !wasOrdered) node.number = line.number;
  relink(root);
  if (!normalizeKinds(root, node)) return false;

  const parent = node.parent;
  const index = parent.children.indexOf(node);
  if (node.kind === "ordered" && !wasOrdered) {
    const sibs = parent.children;
    const joins = sibs[index - 1]?.kind === "ordered" || sibs[index + 1]?.kind === "ordered";
    // 隣に番号つきが無ければ、打った番号から始める
    renumberAround(parent, index, node, joins ? undefined : node.number);
  } else if (node.kind !== "ordered" && wasOrdered) {
    renumberAround(parent, index);
    renumberAround(parent, index + 1, null, lead);
  }
  return true;
}

/**
 * 読み直したら親が変わったノード（区切り線と、その後ろの中身）に、前の id と折りたたみを引き継ぐ。
 * 親ごとの照らし合わせ（reconcile）で相手が見つからなかったノードどうしを、種類と文字が同じ物の、文書の順で対応させる。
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
 * 書き出した Markdown を読み直した木に置き換える。
 * 以後の「元の行をそのまま出す」判定は、今のテキストが基準になる。
 * 書き出した結果が木と食い違うとき（文のノードに「- 」で始まる文字を入れた、など）は、
 * Markdown として読んだ形が正しいものとして採用する。
 */
export function settle(doc: MapDoc): MapDoc {
  const next = parseMarkdown(serializeMarkdown(doc), doc.root.text, doc.defaultIndent);
  if (sameTree(doc.root, next.root)) adoptIds(doc.root, next.root);
  else {
    reconcile(doc.root, next.root);
    adoptMoved(doc.root, next.root);
  }
  return next;
}
