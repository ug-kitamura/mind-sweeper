/** Closes code and comments that are not closed inside their own node, so that they do not take in the nodes after them. */
import { MapDoc, MapNode, NodeKind, createNode, isListItem, isMultiline, walk } from "../tree";
import { colsOf, fenceEnd, indentOf, isFenceOpen, parseItem, readComment } from "./line";
import { nodeLines, serializeMarkdown } from "./serialize";

/** A node whose text holds none of these at the start of a line cannot leave anything open. */
const OPENERS = /^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t].*)?(?:`{3}|~{3}|<!--|%%)/m;

/** What has to be closed: the kind of the block and its end marker. */
interface Unclosed {
  kind: NodeKind;
  close: string;
}

/**
 * Reads the lines from start to end (those of one node) as the parser does, and returns the first block that is not closed before end.
 * always: a fence is reported also when nothing but blank lines follows. alone: a comment is reported also when nothing further down closes it.
 * parentCols and shared are those of `fenceEnd`.
 */
function firstUnclosed(
  lines: readonly string[],
  start: number,
  end: number,
  { always = false, alone = false, parentCols = 0, shared = false },
): Unclosed | null {
  let i = start;
  while (i < end) {
    const at = indentOf(lines[i]).length;
    const comment = readComment(lines, i, at);
    if (comment.end > end || (alone && comment.open)) {
      const close = comment.open ?? readComment(lines.slice(0, end), i, at).open;
      return close ? { kind: "comment", close } : null;
    }
    // A fence on the line of an item, in text of several lines, belongs to that item
    const item = comment.end ? null : parseItem(lines[i].slice(at), colsOf(lines[i].slice(0, at)));
    const fence = comment.end ? null : isFenceOpen(item ? item.text : lines[i].slice(at));
    if (!fence) {
      i = comment.end || i + 1;
      continue;
    }
    const code = fenceEnd(lines, i, fence, item?.contentCols ?? parentCols, item !== null || (shared && i === start));
    const runsOver = lines.slice(end, code.end).some((line) => line.trim() !== "");
    // Lines of a node that was moved into an item can be indented too little for it, and end the code too early
    const cutOff = !code.closed && !item && lines.slice(code.end, end).some((line) => line.trim() !== "");
    if (runsOver || cutOff || (always && !code.closed)) {
      const indent = item ? item.contentCols - colsOf(indentOf(lines[start])) : 0;
      return { kind: "code", close: " ".repeat(Math.max(0, indent)) + fence[1] };
    }
    i = code.end;
  }
  return null;
}

function closed(text: string, { kind, close }: Unclosed): string {
  if (kind === "code") return text.trimEnd() + "\n" + close;
  return text + (text.includes("\n") ? "\n" : " ") + close;
}

/** An item whose text opens a fence would be read as an item with code. It becomes one here, with the fence closed, before its children go inside the code. */
function fenceToChild(node: MapNode): void {
  const fence = isListItem(node) ? isFenceOpen(node.text) : null;
  if (!fence) return;
  node.children.unshift(createNode(node.text + "\n" + fence[1], "code", node));
  node.text = "";
}

function contentCols(line: string): number {
  const indent = indentOf(line);
  return parseItem(line.slice(indent.length), colsOf(indent))?.contentCols ?? 0;
}

/**
 * Closes, in the tree, every fence and comment that would run over its own node when the tree is written.
 * A fence of a node that was changed is closed also at the end of the note; one that was not changed stays open there.
 * A comment is closed only when an end marker further down would close it (otherwise it is not read as a comment).
 */
export function seal(doc: MapDoc): void {
  walk(doc.root, fenceToChild);
  const suspects: MapNode[] = [];
  walk(doc.root, (n) => {
    if (!n.parent || !(n.kind === "text" || isMultiline(n)) || !OPENERS.test(n.text)) return;
    const own = n.text.split("\n");
    if (firstUnclosed(own, 0, own.length, { always: true, alone: true })) suspects.push(n);
  });
  // From the last one up: the end marker that one gets could close another one above it
  for (const node of suspects.reverse()) {
    const changed = !node.raw || node.raw.kind !== node.kind || node.raw.text !== node.text;
    // Closing one block can bring to light another one behind it in the same text
    for (let guard = 0; guard < 8; guard++) {
      const lines = serializeMarkdown(doc).split(doc.eol);
      const starts = new Map(nodeLines(doc));
      const start = starts.get(node.id)!;
      // Where the text of the item above starts. Code on the line of that item is read without its marker
      const above = isListItem(node.parent!) ? starts.get(node.parent!.id)! : null;
      const parentCols = above === null ? 0 : contentCols(lines[above]);
      const shared = above === start;
      if (shared) lines[start] = " ".repeat(parentCols) + node.text.split("\n")[0];
      const open = firstUnclosed(lines, start, start + node.text.split("\n").length, { always: changed, parentCols, shared });
      if (!open) break;
      node.text = closed(node.text, open);
      // Text of one line that is now a block is written as one, with blank lines around it
      if (node.kind === "text") node.kind = open.kind;
    }
  }
}
