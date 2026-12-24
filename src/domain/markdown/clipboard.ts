/** コピー・カットで書き出す文字と、貼り付ける文字の読み取り。 */
import { MapDoc, MapNode, cloneTree, createNode, levelOf } from "../tree";
import { TABLE_DELIMITER, colsOf, indentOf, isFenceOpen, matchHeading, parseItem } from "./line";
import { parseMarkdown } from "./parse";
import { serializeMarkdown } from "./serialize";

/**
 * ノードの並び（子孫ごと）だけを Markdown に書き出す。コピー・カットでクリップボードに入れる文字。
 * 見出しは元の # の数のまま、見出し以外は先頭の字下げを無くして、子孫はそこからの相対の字下げにする。
 */
export function serializeNodes(doc: MapDoc, nodes: MapNode[]): string {
  const root = createNode("", "heading");
  for (const node of nodes) {
    const copy = cloneTree(node);
    if (copy.kind === "heading") copy.skip = levelOf(node) - 1;
    copy.parent = root;
    root.children.push(copy);
  }
  const text = serializeMarkdown({ root, frontMatter: [], eol: doc.eol, endsWithNewline: false, useTab: doc.useTab }, true);
  return text.replace(/(?:\r?\n[ \t]*)+$/, "");
}

/**
 * 記号の無い、字下げだけで階層を表した文字（FreeMind からのコピーなど）を、バレットの入れ子の Markdown にする。
 * 2 行以上あり、字下げのある行を含み、どの行にも Markdown の記号が無いときだけ変換する。それ以外は null。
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
  /** 今の行までに開いている階層の、字下げの桁。 */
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

/** 貼り付ける文字を読んで、いちばん上の階層のノードの並びにする。 */
export function parseClipboard(text: string): MapNode[] {
  return parseMarkdown(outlineToMarkdown(text) ?? text, "").root.children;
}

