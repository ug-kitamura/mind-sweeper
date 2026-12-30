/** The text written out by copy and cut, and reading the text to paste. */
import { DEFAULT_INDENT, MapDoc, MapNode, cloneTree, createNode, levelOf } from "../tree";
import { TABLE_DELIMITER, colsOf, indentOf, isFenceOpen, matchHeading, parseItem } from "./line";
import { parseMarkdown } from "./parse";
import { serializeMarkdown } from "./serialize";

/**
 * Writes just a list of nodes (with their descendants) as Markdown. This is the text put on the clipboard by copy and cut.
 * Headings keep their number of #; non-headings lose their leading indent, and descendants are indented relative to them.
 */
export function serializeNodes(doc: MapDoc, nodes: MapNode[]): string {
  const root = createNode("", "heading");
  for (const node of nodes) {
    const copy = cloneTree(node);
    if (copy.kind === "heading") copy.skip = levelOf(node) - 1;
    copy.parent = root;
    root.children.push(copy);
  }
  const text = serializeMarkdown({ ...doc, root, frontMatter: [], endsWithNewline: false }, true);
  return text.replace(/(?:\r?\n[ \t]*)+$/, "");
}

/**
 * Turns text whose hierarchy is expressed by indentation alone, without markers (copied from FreeMind, for example), into nested Markdown bullets.
 * Converts only when there are two or more lines, some line is indented, and no line has a Markdown marker. Otherwise null.
 */
export function outlineToMarkdown(text: string): string | null {
  const lines = text.split(/\r\n?|\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return null;
  let indented = false;
  for (const line of lines) {
    const indent = indentOf(line);
    const rest = line.slice(indent.length);
    if (indent) indented = true;
    if (matchHeading(rest) || parseItem(rest, 0) || isFenceOpen(rest) || rest.startsWith(">")) return null;
    if (line.includes("|") && TABLE_DELIMITER.test(line)) return null;
  }
  if (!indented) return null;
  const out: string[] = [];
  /** The indent columns of the levels open up to the current line. */
  const open: number[] = [];
  for (const line of lines) {
    const indent = indentOf(line);
    const cols = colsOf(indent);
    while (open.length && cols <= open[open.length - 1]) open.pop();
    out.push("  ".repeat(open.length) + "- " + line.slice(indent.length).trimEnd());
    open.push(cols);
  }
  return out.join("\n");
}

/** Reads the text to paste into a list of top-level nodes. It is a piece of text, not a file, so it has no front matter. */
export function parseClipboard(text: string): MapNode[] {
  return parseMarkdown(outlineToMarkdown(text) ?? text, "", DEFAULT_INDENT, false).root.children;
}

