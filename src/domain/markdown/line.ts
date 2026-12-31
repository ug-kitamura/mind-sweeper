/** How one line is read: heading, list item, checkbox, indent column. Reading the kind from one line of input is here too. */
import { NodeKind, ReadonlyNode, levelOf } from "../tree";

/**
 * Only ATX headings (# to ######) are treated as headings.
 * Something with no space right after the #, like "#tag", is not a heading.
 */
export function matchHeading(line: string): { level: number; title: string } | null {
  const m = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
  if (!m) return null;
  let title = (m[2] ?? "").trimEnd();
  // Remove a closing sequence like "## Title ##"
  title = title.replace(/(?:^|[ \t]+)#+$/, "");
  return { level: m[1].length, title: title.trim() };
}

/** Normalizes one line of input to the form it would have after being written out and re-parsed. */
export function normalizeTitle(input: string, kind: NodeKind = "heading"): string {
  const oneLine = input.replace(/\s*[\r\n]+\s*/g, " ").trim();
  if (kind !== "heading") return oneLine;
  return matchHeading("# " + oneLine)?.title ?? oneLine;
}

/** Normalizes the line breaks of a block and removes blank lines around it. */
export function normalizeBlock(input: string): string {
  const lines = input.replace(/\r/g, "").split("\n");
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  return lines
    .slice(start, end)
    .map((l) => l.trimEnd())
    .join("\n");
}

// ---------------------------------------------------------------- Reading a line

const TAB = 4;

/** The column reached by advancing the whitespace ws from column start. A tab advances to the next multiple of 4. */
function advance(start: number, ws: string): number {
  let col = start;
  for (const ch of ws) col = ch === "\t" ? col + TAB - (col % TAB) : col + 1;
  return col;
}

export function colsOf(indent: string): number {
  return advance(0, indent);
}

export function indentOf(line: string): string {
  return /^[ \t]*/.exec(line)![0];
}

/** Removes up to n columns of leading whitespace. */
export function stripCols(line: string, n: number): string {
  let col = 0;
  let i = 0;
  while (i < line.length && col < n) {
    const ch = line[i];
    if (ch === " ") col++;
    else if (ch === "\t") col = col + TAB - (col % TAB);
    else break;
    i++;
  }
  return line.slice(i);
}

/**
 * How many lines from the top the front matter takes: from a first line `---` to the next line `---`. 0 when there is none.
 * The writer asks this too, so that what it writes never gains front matter when read back.
 */
export function frontMatterEnd(lines: readonly string[]): number {
  if (!lines.length || lines[0].trimEnd() !== "---") return 0;
  return lines.findIndex((line, i) => i > 0 && line.trimEnd() === "---") + 1;
}

/** A rule line (`---` `***` `___`; spaces in between are allowed). */
export const THEMATIC = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE_OPEN = /^(`{3,}|~{3,})(.*)$/;
export const FENCE_CLOSE = /^(`{3,}|~{3,})[ \t]*$/;
/** The checkbox at the start of a list item's text. Only [ ] [x] [X] are read. */
const CHECKBOX = /^\[([ xX])\](?:[ \t]+(.*))?$/;
export const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

interface Item {
  ordered: boolean;
  marker: string;
  number: number;
  /** The state of a task item ([ ] / [x]). null when there is no checkbox. */
  checked: boolean | null;
  text: string;
  /** The column where the item's text starts. A line indented this far or more is a child of this item. */
  contentCols: number;
}

/** Reads the line rest, with its indent removed (it starts at column cols), as a list item. */
export function parseItem(rest: string, cols: number): Item | null {
  if (THEMATIC.test(rest)) return null;
  let width: number;
  let marker: string;
  let number = 1;
  let ordered = false;
  let spaces: string | undefined;
  let content: string | undefined;
  const bullet = /^([-*+])(?:([ \t]+)(.*))?$/.exec(rest);
  if (bullet) {
    marker = bullet[1];
    width = 1;
    spaces = bullet[2];
    content = bullet[3];
  } else {
    const num = /^(\d{1,9})([.)])(?:([ \t]+)(.*))?$/.exec(rest);
    if (!num) return null;
    ordered = true;
    number = Number(num[1]);
    marker = num[2];
    width = num[1].length + 1;
    spaces = num[3];
    content = num[4];
  }
  let contentCols = cols + width + 1;
  if (content) {
    const at = advance(cols + width, spaces ?? " ");
    if (at - (cols + width) <= 4) contentCols = at;
  }
  let text = (content ?? "").trimEnd();
  let checked: boolean | null = null;
  const box = CHECKBOX.exec(text);
  if (box) {
    checked = box[1] !== " ";
    text = box[2] ?? "";
  }
  return { ordered, marker, number, checked, text, contentCols };
}

/** The result of reading one line of the input field. `parseLine` answers a line that opens a block as text; what commits it sets the kind of the block (`blocks.ts`). */
export interface LineInfo {
  kind: NodeKind;
  /** Heading level. 0 for non-headings. */
  level: number;
  marker: string;
  number: number;
  checked: boolean | null;
  text: string;
}

/** Reads one line of the input field into "kind, marker, text" by the same rules as reading a file. */
export function parseLine(input: string): LineInfo {
  const line = input.replace(/\s*[\r\n]+\s*/g, " ").trim();
  const heading = matchHeading(line);
  if (heading) return { kind: "heading", level: heading.level, marker: "", number: 1, checked: null, text: heading.title };
  // A rule. Its text holds the marker exactly as written
  if (THEMATIC.test(line)) return { kind: "rule", level: 0, marker: "", number: 1, checked: null, text: line };
  const item = parseItem(line, 0);
  if (item) {
    return {
      kind: item.ordered ? "ordered" : "bullet",
      level: 0,
      marker: item.marker,
      number: item.number,
      checked: item.checked,
      text: item.text,
    };
  }
  return { kind: "text", level: 0, marker: "", number: 1, checked: null, text: line };
}

/** The marker shown before the text in the input field while editing ("## ", "- ", "3. ", "- [ ] "). Text nodes and the root have none. */
export function linePrefix(node: ReadonlyNode): string {
  if (!node.parent) return "";
  if (node.kind === "heading") return "#".repeat(levelOf(node)) + " ";
  const box = node.checked === null ? "" : node.checked ? "[x] " : "[ ] ";
  if (node.kind === "bullet") return node.marker + " " + box;
  if (node.kind === "ordered") return String(node.number) + node.marker + " " + box;
  return "";
}

export function isFenceOpen(rest: string): RegExpExecArray | null {
  const m = FENCE_OPEN.exec(rest);
  return m && !(m[1][0] === "`" && m[2].includes("`")) ? m : null;
}

/**
 * The line after the last one of the code whose opening fence (the match of `isFenceOpen`) is lines[start].
 * parentCols is where the text of the item that holds the code starts (0 when none does). Code that is not closed goes on to the end of that item, or of the note.
 * A closing fence is accepted also where the lines are indented too little for the item. shared: the code starts on the item's own line, and there
 * the search ends at the next item or heading, so that a text that merely starts with ``` does not take in the items below it.
 */
export function fenceEnd(
  lines: readonly string[],
  start: number,
  fence: RegExpExecArray,
  parentCols = 0,
  shared = false,
): { end: number; closed: boolean } {
  let left = -1;
  for (let i = start + 1; i < lines.length; i++) {
    const rest = lines[i].trimStart();
    const close = FENCE_CLOSE.exec(rest);
    if (close && close[1][0] === fence[1][0] && close[1].length >= fence[1].length) return { end: i + 1, closed: true };
    const cols = colsOf(indentOf(lines[i]));
    if (rest === "" || cols >= parentCols) continue;
    if (left < 0) left = i;
    if (shared && (parseItem(rest, cols) || matchHeading(lines[i]))) break;
  }
  if (left < 0) return { end: lines.length, closed: false };
  while (left > start + 1 && lines[left - 1].trim() === "") left--;
  return { end: left, closed: false };
}

/** The opening and closing markers of comments: HTML comments and Obsidian comments. */
const COMMENT_MARKS: readonly (readonly [string, string])[] = [
  ["<!--", "-->"],
  ["%%", "%%"],
];

/**
 * When a comment starts at character at of lines[start], returns the number of the line after the one where it ends. 0 if it is not a comment.
 * Only a comment that is closed, with no text after the close (other than another comment), is read as a comment.
 * This keeps an unclosed comment from swallowing everything after it, and keeps text after a comment from being hidden.
 */
export function commentEnd(lines: readonly string[], start: number, at: number): number {
  return readComment(lines, start, at).end;
}

/** Like `commentEnd`, with the closing marker that is missing when a comment starts there and is not closed (open). */
export function readComment(lines: readonly string[], start: number, at: number): { end: number; open: string | null } {
  let row = start;
  let col = at;
  for (;;) {
    const mark = COMMENT_MARKS.find(([open]) => lines[row].startsWith(open, col));
    if (!mark) return { end: 0, open: null };
    col += mark[0].length;
    for (;;) {
      const close = lines[row].indexOf(mark[1], col);
      if (close >= 0) {
        col = close + mark[1].length;
        break;
      }
      if (++row >= lines.length) return { end: 0, open: mark[1] };
      col = 0;
    }
    const after = lines[row].slice(col);
    if (after.trim() === "") return { end: row + 1, open: null };
    col += after.length - after.trimStart().length;
  }
}

/** The closing marker of the comment that the text starts with. null when it starts with none. */
export function commentClose(text: string): string | null {
  return COMMENT_MARKS.find(([open]) => text.startsWith(open))?.[1] ?? null;
}

/** Whether the whole text consists of comments only (to recognize a list item or heading whose text is only a comment). */
export function isCommentOnly(text: string): boolean {
  const lines = text.split("\n");
  return commentEnd(lines, 0, 0) === lines.length;
}

/**
 * The range of the content of a comment-only text, without the markers and surrounding whitespace. null if it is not comment-only.
 * Used for the caret when editing starts (end of the content) and for the range selected by a long press (the whole content).
 */
export function commentInner(text: string): { start: number; end: number } | null {
  if (!isCommentOnly(text)) return null;
  const body = text.trimEnd();
  let start = COMMENT_MARKS.find(([open]) => body.startsWith(open))![0].length;
  let end = Math.max(start, body.length - COMMENT_MARKS.find(([, close]) => body.endsWith(close))![1].length);
  while (start < end && /\s/.test(body[start])) start++;
  while (end > start && /\s/.test(body[end - 1])) end--;
  return { start, end };
}

/** Whether a line inside a list is read as a continuation of the previous item even though it is not indented enough. */
export function isPlain(line: string, rest: string, cols: number): boolean {
  if (cols < 4 && matchHeading(line)) return false;
  if (isFenceOpen(rest) || rest.startsWith(">")) return false;
  if (THEMATIC.test(rest) || parseItem(rest, cols)) return false;
  return true;
}

/** The placeholder text put into a text node committed empty. It is ordinary text with no special handling. */
export const EMPTY_TEXT = "...";

