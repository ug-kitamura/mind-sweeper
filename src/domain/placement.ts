// 命令が置いた場所と、Markdown として読み直した場所の食い違いを調べる。
// 木は、書き出した Markdown を読み直した形が正しい（settle）。命令が置いたとおりの場所に出なかったノードは、画面で知らせる。
import type { ReadonlyNode } from "./tree";

/** 置き直された区切り線が、どこに出たか。次の見出しの手前、いちばん上の並びの最後。 */
export type RulePlace = "beforeHeading" | "top";

/** 読み直しで、命令が置いた所と違う親の下に出たノード。 */
export interface Displaced {
  /** 区切り線が、どこに出たか（線ごとに 1 つ）。 */
  rules: readonly RulePlace[];
  /** 区切り線の決まり（見出しの手前、いちばん上の並びの最後）のほかで、場所が変わったノードの数。 */
  others: number;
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
 * 読み直しで場所が変わってよいのは、区切り線だけ（すぐ後ろが見出しなら、その手前。ノートの最後なら、いちばん上の並びの最後）。
 * それ以外が 1 つでもあれば、others に数える（知らせるため。決まりの上では、起きない）。
 */
export function displaced(placed: ReadonlyMap<number, number>, root: ReadonlyNode): Displaced {
  const rules: RulePlace[] = [];
  let others = 0;
  const visit = (n: ReadonlyNode): void => {
    const parent = n.parent;
    if (parent && placed.has(n.id) && placed.get(n.id) !== parent.id) {
      const next = parent.children.slice(parent.children.indexOf(n) + 1).find((s) => s.kind !== "rule");
      if (n.kind === "rule" && next?.kind === "heading") rules.push("beforeHeading");
      else if (n.kind === "rule" && !next && !parent.parent) rules.push("top");
      else others++;
    }
    n.children.forEach(visit);
  };
  visit(root);
  return { rules, others };
}
