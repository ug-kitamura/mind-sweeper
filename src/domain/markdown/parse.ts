/** Markdown を木に読む。元の行は、変わらない所をそのまま書き戻せるように控える。 */
import { MapDoc, MapNode, NodeKind, RawInfo, createNode } from "../tree";
import {
  FENCE_CLOSE,
  TABLE_DELIMITER,
  colsOf,
  indentOf,
  isFenceOpen,
  isPlain,
  matchHeading,
  parseItem,
  stripCols,
} from "./line";

export function parseMarkdown(text: string, rootTitle: string): MapDoc {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text === "" ? [] : text.split(/\r?\n/);

  let i = 0;
  let frontMatter: string[] = [];
  if (lines.length > 1 && lines[0].trimEnd() === "---") {
    for (let j = 1; j < lines.length; j++) {
      if (lines[j].trimEnd() === "---") {
        frontMatter = lines.slice(0, j + 1);
        i = j + 1;
        break;
      }
    }
  }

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
    ...fields,
  });

  const root = createNode(rootTitle, "heading");
  root.raw = makeRaw(root, null, {});
  const headings: { node: MapNode; level: number }[] = [{ node: root, level: 0 }];
  let lists: { node: MapNode; cols: number }[] = [];
  let last = root;
  let prevLine: "blank" | "item" | "para" | "other" = "other";
  let useTab = false;

  const add = (node: MapNode, parent: MapNode, fields: Partial<RawInfo>) => {
    node.parent = parent;
    node.raw = makeRaw(node, parent, fields);
    parent.children.push(node);
    parent.raw!.childKeys.push(node.raw.key);
    last.raw!.nextKey = node.raw.key;
    last = node;
    if (node.raw.parentCols > 0 && node.raw.indent.includes("\t")) useTab = true;
  };

  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") {
      last.raw!.blanks.push(line);
      prevLine = "blank";
      continue;
    }
    const indent = indentOf(line);
    const cols = colsOf(indent);
    const rest = line.slice(indent.length);

    const top = () => lists[lists.length - 1];
    const lazy =
      lists.length > 0 && (prevLine === "item" || prevLine === "para") && cols < top().cols && isPlain(line, rest, cols);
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

    // コードブロック。中の「# ...」や「- ...」は見出しや項目にしない
    const fence = isFenceOpen(rest);
    if (fence) {
      let end = i + 1;
      for (; end < lines.length; end++) {
        const close = FENCE_CLOSE.exec(lines[end].trimStart());
        if (close && close[1][0] === fence[1][0] && close[1].length >= fence[1].length) {
          end++;
          break;
        }
      }
      block("code", end);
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

    const item = parseItem(rest, cols);
    if (item) {
      const node = createNode(item.text, item.ordered ? "ordered" : "bullet");
      node.marker = item.marker;
      node.number = item.number;
      node.checked = item.checked;
      add(node, parent, { lines: [line], indent, parentCols });
      lists.push({ node, cols: item.contentCols });
      prevLine = "item";
      continue;
    }

    const node = createNode(rest.trimEnd(), "text");
    add(node, parent, { lines: [line], indent, parentCols });
    prevLine = inList ? "para" : "other";
  }

  return { root, frontMatter, eol, endsWithNewline: text === "" || text.endsWith("\n"), useTab };
}

