/** Closes code and comments that are not closed inside their own node, so that they do not take in the nodes after them. */
import { MapDoc, MapNode, NodeKind, isMultiline, walk } from "../tree";
import { fenceEnd, indentOf, isFenceOpen, readComment } from "./line";
import { nodeLines, serializeMarkdown } from "./serialize";

/** A node whose text holds none of these at the start of a line cannot leave anything open. */
const OPENERS = /^[ \t]*(?:`{3}|~{3}|<!--|%%)/m;

/** What has to be closed: the kind of the block and its end marker. */
interface Unclosed {
  kind: NodeKind;
  close: string;
}

/**
 * Reads the lines from start to end (those of one node) as the parser does, and returns the first block that is not closed before end.
 * always: a fence is reported also when nothing but blank lines follows. alone: a comment is reported also when nothing further down closes it.
 */
function firstUnclosed(lines: readonly string[], start: number, end: number, always: boolean, alone = false): Unclosed | null {
  let i = start;
  while (i < end) {
    const at = indentOf(lines[i]).length;
    const comment = readComment(lines, i, at);
    if (comment.end > end || (alone && comment.open)) {
      const close = comment.open ?? readComment(lines.slice(0, end), i, at).open;
      return close ? { kind: "comment", close } : null;
    }
    const fence = comment.end ? null : isFenceOpen(lines[i].slice(at));
    if (!fence) {
      i = comment.end || i + 1;
      continue;
    }
    const code = fenceEnd(lines, i, fence);
    const runsOver = lines.slice(end, code.end).some((line) => line.trim() !== "");
    if (runsOver || (always && !code.closed)) return { kind: "code", close: fence[1] };
    i = code.end;
  }
  return null;
}

function closed(text: string, { kind, close }: Unclosed): string {
  if (kind === "code") return text.trimEnd() + "\n" + close;
  return text + (text.includes("\n") ? "\n" : " ") + close;
}

/**
 * Closes, in the tree, every fence and comment that would run over its own node when the tree is written.
 * A fence of a node that was changed is closed also at the end of the note; one that was not changed stays open there.
 * A comment is closed only when an end marker further down would close it (otherwise it is not read as a comment).
 */
export function seal(doc: MapDoc): void {
  const suspects: MapNode[] = [];
  walk(doc.root, (n) => {
    if (!n.parent || !(n.kind === "text" || isMultiline(n)) || !OPENERS.test(n.text)) return;
    const own = n.text.split("\n");
    if (firstUnclosed(own, 0, own.length, true, true)) suspects.push(n);
  });
  for (const node of suspects) {
    const changed = !node.raw || node.raw.kind !== node.kind || node.raw.text !== node.text;
    // Closing one block can bring to light another one behind it in the same text
    for (let guard = 0; guard < 8; guard++) {
      const lines = serializeMarkdown(doc).split(doc.eol);
      const start = nodeLines(doc).find(([id]) => id === node.id)![1];
      const open = firstUnclosed(lines, start, start + node.text.split("\n").length, changed);
      if (!open) break;
      node.text = closed(node.text, open);
      // Text of one line that is now a block is written as one, with blank lines around it
      if (node.kind === "text") node.kind = open.kind;
    }
  }
}
