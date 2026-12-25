// 命令が置いた場所と、Markdown として読み直した場所の食い違いを調べる。
// 木は、書き出した Markdown を読み直した形が正しい（settle）。命令が置いたとおりの場所に出なかったノードは、画面で知らせる。
import type { ReadonlyNode } from "./tree";

/** 読み直しで、命令が置いた所と違う親の下に出たノードの数。 */
export interface Displaced {
  /** すぐ前の見出しの中へ入った区切り線の数。 */
  rules: number;
  /** そのほかの、場所が変わったノードの数。決まりの上では 0。 */
  others: number;
  /** 場所が変わったノードの id。 */
  ids: number[];
}

/** ノードごとの、親の id。 */
export function parentIds(root: ReadonlyNode): Map<number, number> {
  const out = new Map<number, number>();
  const visit = (n: ReadonlyNode): void => {
    if (n.parent) out.set(n.id, n.parent.id);
    n.children.forEach(visit);
  };
  visit(root);
  return out;
}

/**
 * 読み直した木（root）で、親が placed（読み直す前の木の `parentIds`）と違うノードを数える。
 * 読み直しで場所が変わってよいのは、見出しの後ろに置かれた区切り線だけ（Markdown では、すぐ前の見出しの中身として読まれる。
 * 区切り線は見出しになれないので、種類ではなく場所が変わる）。それ以外が 1 つでもあれば、others に数える（知らせるため）。
 */
export function displaced(placed: ReadonlyMap<number, number>, root: ReadonlyNode): Displaced {
  const out: Displaced = { rules: 0, others: 0, ids: [] };
  const visit = (n: ReadonlyNode): void => {
    const parent = n.parent;
    if (parent && placed.has(n.id) && placed.get(n.id) !== parent.id) {
      if (n.kind === "rule" && parent.kind === "heading") out.rules++;
      else out.others++;
      out.ids.push(n.id);
    }
    n.children.forEach(visit);
  };
  visit(root);
  return out;
}
