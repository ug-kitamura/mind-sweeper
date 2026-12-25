/** How comments (<!-- --> and %% %%) are shown: finding comments inside a line, and the nodes hidden while presenting. */
import { isCommentOnly } from "./markdown/line";
import { ReadonlyNode } from "./tree";

/** Inline code (a comment inside it is not a comment), or a closed comment. */
const CODE_OR_COMMENT = /(`+)[^`]*?\1|<!--[\s\S]*?-->|%%[\s\S]*?%%/g;

/** Placeholder that replaces a comment inside the text (numbered in the order found). After rendering, it is swapped for dimmed text. */
export const COMMENT_MARK = /\uE002(\d+)\uE003/g;

/**
 * Replaces the closed comments inside the text with placeholders. Each comment found is pushed to found.
 * Used only for rendering (rendered as Markdown, the comments would disappear). The text in the file is not changed.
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
 * Nodes hidden while presenting: comment nodes, and list items and headings whose text is only a comment and that have no visible child.
 * Even when the text is only a comment, the node stays if it has a visible child (the child shows under a node with no text;
 * this keeps non-comment children from disappearing unnoticed).
 * For a comment inside a line, the node is shown and only the comment part is hidden (CSS).
 */
export function hidesWhenPresenting(node: ReadonlyNode): boolean {
  if (!node.parent) return false;
  if (node.kind === "comment") return true;
  return isCommentOnly(node.text) && node.children.every(hidesWhenPresenting);
}
