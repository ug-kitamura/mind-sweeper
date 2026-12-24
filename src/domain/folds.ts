/** 折りたたみの覚え方。ノードは、ルートからの文字の並びで覚える（data.json に入る形）。 */
import { MapNode, titlePath, walk } from "./tree";

/** 折りたたみ状態の保存で、ルートを表す名前（ノードの文字の並びとは重ならない）。 */
const ROOT_FOLD = "\u0000";

/** 折りたたみ状態を覚えるときの、ノードの名前。 */
export function foldKey(node: MapNode): string {
  return node.parent ? titlePath(node) : ROOT_FOLD;
}

/** 折りたたんであるノード（子のある物だけ）の名前の並び。 */
export function foldedPaths(root: MapNode): string[] {
  const paths: string[] = [];
  walk(root, (n) => {
    if (n.collapsed && n.children.length) paths.push(foldKey(n));
  });
  return paths;
}

/** 覚えてあった名前のノード（子のある物だけ）を、折りたたむ。 */
export function applyFolds(root: MapNode, folded: readonly string[]): void {
  const names = new Set(folded);
  if (!names.size) return;
  walk(root, (n) => {
    if (n.children.length && names.has(foldKey(n))) n.collapsed = true;
  });
}
