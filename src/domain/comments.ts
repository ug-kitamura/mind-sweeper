/** コメント（<!-- --> と %% %%）の見せ方の決まり: 文の途中のコメントの見分けと、プレゼン中に隠すノード。 */
import { isCommentOnly } from "./markdown/line";
import { ReadonlyNode } from "./tree";

/** 行内のコード（中のコメントは、コメントにしない）か、閉じているコメント。 */
const CODE_OR_COMMENT = /(`+)[^`]*?\1|<!--[\s\S]*?-->|%%[\s\S]*?%%/g;

/** 文字の中のコメントを置き換えた目印（番号は、見つけた順）。描いたあとで、薄い色の文字に差し替える。 */
export const COMMENT_MARK = /\uE002(\d+)\uE003/g;

/**
 * 文字の中の、閉じているコメントを目印に置き換える。見つけたコメントは found に足す。
 * 描くときにだけ使う（Markdown として描くと、コメントは消えてしまうため）。ファイルの文字は変えない。
 */
export function markComments(text: string, found: string[]): string {
  if (!text.includes("<!--") && !text.includes("%%")) return text;
  return text.replace(CODE_OR_COMMENT, (match: string, ticks: string | undefined) => {
    if (ticks) return match;
    found.push(match);
    return "\uE002" + (found.length - 1) + "\uE003";
  });
}

/**
 * プレゼン中に見せないノード: コメントのノードと、文字がコメントだけで、見せる子の無い項目・見出し。
 * 文字がコメントだけでも、見せる子があれば、ノードは残す（文字の無いノードの下に、子が見える。
 * コメントでない子が、知らないうちに見えなくなるのを避ける）。
 * 文の途中のコメントは、ノードは見せて、コメントの所だけを隠す（CSS）。
 */
export function hidesWhenPresenting(node: ReadonlyNode): boolean {
  if (!node.parent) return false;
  if (node.kind === "comment") return true;
  return isCommentOnly(node.text) && node.children.every(hidesWhenPresenting);
}
