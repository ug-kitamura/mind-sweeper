/** Text that is, or is about to be, code, a quote, a table or a comment: which marker opens which kind, and the delimiter row of a table. */
import { NodeKind } from "../tree";
import { TABLE_DELIMITER, commentClose, isCommentOnly, isFenceOpen } from "./line";

/** A row of a table as people write it: it starts and ends with "|". */
const TABLE_ROW = /^\|.+\|$/;

/** Whether the first line is a table row with no delimiter row (`| --- | --- |`) below it. */
function lacksDelimiter(lines: readonly string[]): boolean {
  const first = lines[0].trim();
  return TABLE_ROW.test(first) && !TABLE_DELIMITER.test(first) && !(lines.length > 1 && lines[1].includes("|") && TABLE_DELIMITER.test(lines[1]));
}

/** The kind of the block that the text starts with. null when it starts with an ordinary line. A table counts also when only its delimiter row is missing. */
export function blockKind(text: string): NodeKind | null {
  const lines = text.split("\n");
  if (isCommentOnly(text)) return "comment";
  if (isFenceOpen(lines[0])) return "code";
  if (lines[0].startsWith(">")) return "quote";
  if (lines.length > 1 && lines[0].includes("|") && lines[1].includes("|") && TABLE_DELIMITER.test(lines[1])) return "table";
  return lacksDelimiter(lines) ? "table" : null;
}

/** Adds the delimiter row to a table that has none, with as many columns as its first line. */
export function completeTable(text: string): string {
  const lines = text.split("\n");
  if (!lacksDelimiter(lines)) return text;
  const columns = (lines[0].replace(/\\\|/g, "").match(/\|/g)?.length ?? 2) - 1;
  lines.splice(1, 0, "|" + " --- |".repeat(columns));
  return lines.join("\n");
}

/** What the multi-line input starts with when a marker was typed in the one-line input. */
export interface OpenedBlock {
  kind: NodeKind;
  text: string;
  /** The place of the caret in text. */
  caret: number;
}

/**
 * Whether a line of the one-line input opens a block, and what the multi-line input then holds. caret is the caret in the line.
 * itemMarker is the marker that the input of a bullet or numbered item shows ("" for the other kinds): code, quotes and tables count right after it too.
 * A fence and a comment get their end marker. For a fence, what stands after the caret goes inside.
 */
export function openBlock(line: string, itemMarker = "", caret = line.length): OpenedBlock | null {
  const inItem = itemMarker !== "" && line.startsWith(itemMarker);
  const text = inItem ? line.slice(itemMarker.length) : line;
  const at = Math.max(0, caret - (line.length - text.length));
  const fence = isFenceOpen(text);
  if (fence) {
    const head = text.slice(0, Math.max(at, fence[1].length));
    const rest = text.slice(head.length);
    return { kind: "code", text: head + "\n" + (rest ? rest + "\n" : "") + fence[1], caret: head.length };
  }
  if (text.startsWith(">")) return { kind: "quote", text, caret: at };
  if (text.startsWith("|")) return { kind: "table", text, caret: at };
  const close = inItem ? null : commentClose(text);
  if (close === null) return null;
  if (isCommentOnly(text)) return { kind: "comment", text, caret: at };
  const head = text.slice(0, at) + (at === text.length ? " " : "");
  return { kind: "comment", text: head + text.slice(at) + " " + close, caret: head.length };
}

/** Whether the text is only the markers that open (and close) a block, with nothing written yet. */
export function isBareBlock(text: string): boolean {
  return /^(?:>|\||(`{3,}|~{3,})(?:\s*\1)?|<!--(?:\s*-->)?|%%(?:\s*%%)?)$/.test(text.trim());
}
