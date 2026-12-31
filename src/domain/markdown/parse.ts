/** Reads Markdown into a tree. The original lines are kept so that unchanged parts can be written back as they are. */
import { DEFAULT_INDENT, IndentUnit, MapDoc, MapNode, NodeKind, RawInfo, createNode } from "../tree";
import {
  TABLE_DELIMITER,
  THEMATIC,
  colsOf,
  commentEnd,
  fenceEnd,
  frontMatterEnd,
  indentOf,
  isFenceOpen,
  isPlain,
  matchHeading,
  parseItem,
  stripCols,
} from "./line";

/**
 * Which indent unit a nested line is written with. null for a line that could be either.
 * Under a numbered item, even the 2-space convention indents to "the width of the number and the space", so exactly that width, when it is 4 columns or more, is not counted.
 */
function unitOfLine(node: MapNode, parent: MapNode): IndentUnit | null {
  const raw = node.raw!;
  if (raw.indent.includes("\t")) return "tab";
  const delta = colsOf(raw.indent) - colsOf(parent.raw!.indent);
  if (delta < 4) return "space2";
  if (parent.kind === "ordered" && colsOf(raw.indent) === raw.parentCols) return null;
  return "space4";
}

/**
 * defaultIndent is the indent used for newly written nested lines in a note that has none (the setting's value).
 * isFile is false for a piece of text (what is pasted). Only a file has front matter; in a piece a `---` at the top is a rule.
 */
export function parseMarkdown(text: string, rootTitle: string, defaultIndent: IndentUnit = DEFAULT_INDENT, isFile = true): MapDoc {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text === "" ? [] : text.split(/\r?\n/);

  let i = isFile ? frontMatterEnd(lines) : 0;
  const frontMatter = lines.slice(0, i);

  let keyCounter = 0;
  const makeRaw = (node: MapNode, parent: MapNode | null, fields: Partial<RawInfo>): RawInfo => ({
    key: keyCounter++,
    kind: node.kind,
    text: node.text,
    lines: [],
    blanks: [],
    level: 0,
    indent: "",
    parentCols: 0,
    marker: node.marker,
    number: node.number,
    checked: node.checked,
    parentKey: parent?.raw ? parent.raw.key : -1,
    nextKey: -1,
    childKeys: [],
    shared: false,
    ...fields,
  });

  const root = createNode(rootTitle, "heading");
  root.raw = makeRaw(root, null, {});
  const headings: { node: MapNode; level: number }[] = [{ node: root, level: 0 }];
  let lists: { node: MapNode; cols: number }[] = [];
  let last = root;
  let prevLine: "blank" | "item" | "para" | "other" = "other";
  /**
   * The node for which a "---" on the next line is read not as a rule but as an underline of the preceding text (which makes a heading in Markdown).
   * It is the parent when the previous line is text, or the item when it is a list item with content. A blank line in between clears it.
   */
  let paraHost: MapNode | null = null;
  /** Votes for the indent used by nested lines. The order of counting is kept so that on a tie the one seen first wins. */
  const votes: Record<IndentUnit, number> = { tab: 0, space4: 0, space2: 0 };
  const seen: IndentUnit[] = [];

  const add = (node: MapNode, parent: MapNode, fields: Partial<RawInfo>) => {
    node.parent = parent;
    node.raw = makeRaw(node, parent, fields);
    parent.children.push(node);
    parent.raw!.childKeys.push(node.raw.key);
    last.raw!.nextKey = node.raw.key;
    last = node;
    if (node.raw.parentCols > 0 && !(node.raw.shared && node.kind === "code")) {
      const unit = unitOfLine(node, parent);
      if (unit) {
        if (!votes[unit]) seen.push(unit);
        votes[unit]++;
      }
    }
  };

  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") {
      last.raw!.blanks.push(line);
      prevLine = "blank";
      paraHost = null;
      continue;
    }
    const host: MapNode | null = paraHost;
    paraHost = null;
    const indent = indentOf(line);
    const cols = colsOf(indent);
    const rest = line.slice(indent.length);

    // Comments. Checked before every other reading (a "# ..." or ``` inside must not start a heading or a code block)
    const comment = commentEnd(lines, i, indent.length);

    const top = () => lists[lists.length - 1];
    const lazy =
      !comment &&
      lists.length > 0 &&
      (prevLine === "item" || prevLine === "para") &&
      cols < top().cols &&
      isPlain(line, rest, cols);
    if (!lazy) while (lists.length && cols < top().cols) lists.pop();

    if (!lists.length) {
      const heading = matchHeading(line);
      if (heading) {
        while (headings[headings.length - 1].level >= heading.level) headings.pop();
        const parent = headings[headings.length - 1];
        const node = createNode(heading.title, "heading");
        node.skip = heading.level - parent.level - 1;
        add(node, parent.node, { lines: [line], level: heading.level });
        headings.push({ node, level: heading.level });
        lists = [];
        prevLine = "other";
        continue;
      }
    }

    const parent = lists.length ? top().node : headings[headings.length - 1].node;
    const parentCols = lists.length ? top().cols : 0;
    const inList = lists.length > 0;

    const block = (kind: NodeKind, end: number) => {
      const own = lines.slice(i, end);
      const node = createNode(own.map((l) => stripCols(l, cols).trimEnd()).join("\n"), kind);
      add(node, parent, { lines: own, indent, parentCols });
      i = end - 1;
      prevLine = "other";
    };

    if (comment) {
      block("comment", comment);
      continue;
    }

    // Code blocks. A "# ..." or "- ..." inside is not a heading or a list item
    const fence = isFenceOpen(rest);
    if (fence) {
      block("code", fenceEnd(lines, i, fence, parentCols).end);
      continue;
    }

    if (rest.startsWith(">")) {
      let end = i + 1;
      while (end < lines.length && lines[end].trimStart().startsWith(">") && colsOf(indentOf(lines[end])) >= parentCols) end++;
      block("quote", end);
      continue;
    }

    if (rest.includes("|") && i + 1 < lines.length && lines[i + 1].includes("|") && TABLE_DELIMITER.test(lines[i + 1])) {
      let end = i + 2;
      while (
        end < lines.length &&
        lines[end].trim() !== "" &&
        lines[end].includes("|") &&
        colsOf(indentOf(lines[end])) >= parentCols
      ) {
        end++;
      }
      block("table", end);
      continue;
    }

    // Rules. A "---" right below text is an underline that makes the text a heading in Markdown, so it is not a rule (it is read as text, as before)
    if (THEMATIC.test(rest) && !(host === parent && /^-+[ \t]*$/.test(rest))) {
      block("rule", i + 1);
      continue;
    }

    const item = parseItem(rest, cols);
    if (item) {
      // Code that starts right after the marker is a child of the item, whose own text is empty
      const inner = isFenceOpen(item.text);
      const node = createNode(inner ? "" : item.text, item.ordered ? "ordered" : "bullet");
      node.marker = item.marker;
      node.number = item.number;
      node.checked = item.checked;
      const at = inner ? line.trimEnd().length - item.text.length : line.length;
      add(node, parent, { lines: [line.slice(0, at)], indent, parentCols, shared: inner !== null });
      lists.push({ node, cols: item.contentCols });
      if (inner) {
        const end = fenceEnd(lines, i, inner, item.contentCols, true).end;
        const codeIndent = indent + " ".repeat(item.contentCols - cols);
        const own = [codeIndent + line.slice(at), ...lines.slice(i + 1, end)];
        const code = createNode(own.map((l) => stripCols(l, item.contentCols).trimEnd()).join("\n"), "code");
        add(code, node, { lines: own, indent: codeIndent, parentCols: item.contentCols, shared: true });
        i = end - 1;
        prevLine = "other";
        continue;
      }
      prevLine = "item";
      if (item.text) paraHost = node;
      continue;
    }

    const node = createNode(rest.trimEnd(), "text");
    add(node, parent, { lines: [line], indent, parentCols });
    prevLine = inList ? "para" : "other";
    paraHost = parent;
  }

  let indent: IndentUnit | null = null;
  for (const unit of seen) if (indent === null || votes[unit] > votes[indent]) indent = unit;
  return { root, frontMatter, eol, endsWithNewline: text === "" || text.endsWith("\n"), indent, defaultIndent };
}

