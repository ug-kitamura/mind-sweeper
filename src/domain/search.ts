/** 検索の一致と、次に飛ぶ一致の決まり。プレゼン中に隠しているノード（とその子）は、相手にしない。 */
import { ReadonlyNode } from "./tree";
import { docOrder } from "./navigation";

/** 検索の文字に一致するノードの id。文書の順。大文字と小文字は区別しない。空の文字は、何にも一致しない。 */
export function findMatches(root: ReadonlyNode, query: string): number[] {
  const needle = query.toLowerCase();
  return needle
    ? docOrder(root)
        .filter((n) => n.text.toLowerCase().includes(needle) && !isHidden(n))
        .map((n) => n.id)
    : [];
}

function isHidden(node: ReadonlyNode): boolean {
  for (let n: ReadonlyNode | null = node; n; n = n.parent) if (n.hidden) return true;
  return false;
}

/**
 * 次に飛ぶ一致。hits は一致（文書の順）で、1 つ以上あること。
 * dir が 0 のとき（文字を打ったとき）は、選んでいるノード自身か、それより後ろの最初の一致。
 * 1 は次、-1 は前の一致。端まで行ったら循環する。
 */
export function nextMatch(root: ReadonlyNode, hits: readonly number[], selectedId: number, dir: 0 | 1 | -1): number {
  const count = hits.length;
  const order = docOrder(root).map((n) => n.id);
  const here = order.indexOf(selectedId);
  const at = hits.indexOf(selectedId);
  if (dir === 0) return hits.find((id) => order.indexOf(id) >= here) ?? hits[0];
  if (at >= 0) return hits[(at + dir + count) % count];
  if (dir === 1) return hits.find((id) => order.indexOf(id) > here) ?? hits[0];
  return [...hits].reverse().find((id) => order.indexOf(id) < here) ?? hits[count - 1];
}
