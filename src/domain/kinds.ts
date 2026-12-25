/** 種類の決まり: 足すノードの種類、置き場所に合わせた変換、番号の振り直し。 */
import { THEMATIC } from "./markdown/line";
import { MAX_LEVEL, MapNode, NodeKind, ReadonlyNode, isBlock, isContainer, isListItem, levelOf } from "./tree";

/** 隣の兄弟から、バレットの記号や番号の区切りを借りる。 */
export function borrowMarker(node: MapNode, kind: "bullet" | "ordered"): string {
  const sibs = node.parent?.children ?? [];
  const i = sibs.indexOf(node);
  for (const s of [sibs[i - 1], sibs[i + 1], node.parent]) {
    if (s && s !== node && s.parent && s.kind === kind && s.marker) return s.marker;
  }
  return kind === "bullet" ? "-" : ".";
}

/**
 * ノードの種類を変える。記号や飛び階層など、種類に付随する値も整える。
 * バレットにすると「- ---」のように区切り線として読まれる文字のノードは、区切り線にする
 * （バレットとして書くと、読み直したときに別の物になり、子がよその親の下に出てしまう）。
 */
export function setKind(node: MapNode, kind: NodeKind): void {
  if (node.kind === kind) return;
  if (kind === "bullet") {
    const marker = borrowMarker(node, kind);
    if (THEMATIC.test(`${marker} ${node.text}`)) kind = "rule";
  }
  if (kind === "bullet" || kind === "ordered") node.marker = borrowMarker(node, kind);
  else {
    node.marker = "";
    node.checked = null;
  }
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

/**
 * 合わせる相手がいないときの、新しいノードの種類。ルートと見出しの下では文、項目の下ではバレット。
 * （項目の下の字下げした文は、Markdown では親の文の続きとして読まれるので、子の既定にはしない）
 */
function defaultKind(parent: MapNode | null): NodeKind {
  return !parent || isContainer(parent) ? "text" : "bullet";
}

/** 新しく足すノードの種類: 兄弟として足すときは元のノードに、子として足すときは末尾の子に合わせる。 */
export function kindForSibling(node: MapNode): NodeKind {
  return isBlock(node) ? defaultKind(node.parent) : node.kind;
}

export function kindForChild(parent: MapNode): NodeKind {
  const last = parent.children[parent.children.length - 1];
  if (!last || isBlock(last)) return defaultKind(parent);
  if (last.kind === "heading") {
    return levelOf(parent) + 1 + last.skip > MAX_LEVEL ? "bullet" : "heading";
  }
  return last.kind;
}

/**
 * 木を Markdown として書ける形に整える。木を変える操作のあとに必ず通す。
 * 動かしたノードや貼り付けたノードの種類は、書ける限り元のまま保つ（隣の兄弟には合わせない）。変えるのは次のときだけ。
 * - 見出しはルートか見出しの子にしかなれず、7 段目以降にもなれない。なれない見出しはバレットにする
 * - 見出しの子の並びは「見出し以外が先、見出しが後」。崩れた所は moved（今動かしたノード）の種類を変えて直す。
 *   区切り線は、見出しになれないので、ここでは直さない（書き出して読み直すと、すぐ前の見出しの中に入る）
 * - 文は子を持てない。子ができたらバレットにする
 * - 項目や文の子になるよう動かした文（moved）は、項目にする
 * 直せない形（ブロックが見出しの後ろにある、ブロックに子がある）が残ったら false を返す。
 */
export function normalizeKinds(root: MapNode, moved: MapNode | null = null): boolean {
  let ok = true;
  if (moved && moved.kind === "text" && moved.parent && !isContainer(moved.parent)) {
    // 動かした文が、項目や文の子になった。そこに文のまま置くと、Markdown では親の文の続きとして読まれるので、項目にする。
    // すでに文が並んでいる所（項目の続きの行）に入れたときは、そのまま
    const sibs = moved.parent.children;
    const i = sibs.indexOf(moved);
    const near = [sibs[i - 1], sibs[i + 1]].filter((s): s is MapNode => !!s);
    if (!near.some((s) => s.kind === "text")) setKind(moved, near.find(isListItem)?.kind ?? "bullet");
  }
  const visit = (parent: MapNode, level: number) => {
    const kids = parent.children;
    if (kids.length) {
      if (isBlock(parent)) ok = false;
      else if (parent.kind === "text" && parent.parent) {
        setKind(parent, "bullet");
        // バレットにできない文字（区切り線として読まれる）のノードは、子を持てない
        if (isBlock(parent)) ok = false;
      }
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
          if (kids[i].kind !== "heading" && kids[i].kind !== "rule") {
            lastContent = i;
            break;
          }
        }
        const movedIndex = moved ? kids.indexOf(moved) : -1;
        // 区切り線も数に入れた、いちばん後ろの見出し以外
        let lastAny = kids.length - 1;
        while (lastAny > firstHeading && kids[lastAny].kind === "heading") lastAny--;
        if (moved && movedIndex >= 0 && moved.kind === "heading" && movedIndex < lastAny) {
          // 動かした見出しが、見出し以外より前に入った。隣の種類に合わせる
          // （後ろが区切り線だけでも同じ。見出しのままにすると、後ろの線が、この見出しの中に入ってしまう）
          const neighbour = [kids[movedIndex - 1], kids[movedIndex + 1]].find(
            (s) => s && s.kind !== "heading" && !isBlock(s),
          );
          const kind = neighbour ? neighbour.kind : "bullet";
          setKind(moved, kind === "text" && moved.children.length ? "bullet" : kind);
          continue;
        }
        if (lastContent < 0) break;
        // 見出しの後ろにある見出し以外を、見出しにする
        const k = kids[lastContent];
        if (isBlock(k) || level + 1 > MAX_LEVEL) {
          ok = false;
          break;
        }
        // レベルは、すぐ前の見出しに合わせる（間の区切り線は飛ばす）
        let before = lastContent - 1;
        while (before > firstHeading && kids[before].kind === "rule") before--;
        const prev = kids[before];
        k.kind = "heading";
        k.marker = "";
        k.checked = null;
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

/** 命令の前後で、種類が変わったノードの数（変わり方ごと）。 */
export interface KindChange {
  from: NodeKind;
  to: NodeKind;
  count: number;
}

/**
 * 2 つの木を id で比べて、種類が変わったノードを、変わり方ごとに数える（多い順）。
 * 置いた場所に合わせて、種類が自動で変わった事を、画面で知らせるため。except は、本人が書き直したノード（数えない）。
 */
export function kindChanges(before: ReadonlyNode, after: ReadonlyNode, except: number | null = null): KindChange[] {
  const was = new Map<number, NodeKind>();
  const collect = (n: ReadonlyNode): void => {
    if (n.parent) was.set(n.id, n.kind);
    n.children.forEach(collect);
  };
  collect(before);
  const counts = new Map<string, KindChange>();
  const compare = (n: ReadonlyNode): void => {
    const from = n.parent && n.id !== except ? was.get(n.id) : undefined;
    if (from !== undefined && from !== n.kind) {
      const key = `${from}>${n.kind}`;
      const hit = counts.get(key);
      if (hit) hit.count++;
      else counts.set(key, { from, to: n.kind, count: 1 });
    }
    n.children.forEach(compare);
  };
  compare(after);
  return [...counts.values()].sort((a, b) => b.count - a.count);
}
