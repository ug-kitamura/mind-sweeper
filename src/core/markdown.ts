import { MapDoc, MapNode, createNode } from "./model";

/**
 * ATX 見出し（# 〜 ######）だけを見出しとして扱う。
 * 「#タグ」のように # の直後に空白がないものは見出しではない。
 */
export function matchHeading(line: string): { level: number; title: string } | null {
  const m = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
  if (!m) return null;
  let title = (m[2] ?? "").trimEnd();
  // 「## タイトル ##」のような閉じ記号を取り除く
  title = title.replace(/(?:^|[ \t]+)#+$/, "");
  return { level: m[1].length, title: title.trim() };
}

/** 入力されたタイトルを、見出しとして書き出して読み直したときと同じ形にそろえる。 */
export function normalizeTitle(input: string): string {
  const oneLine = input.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return matchHeading("# " + oneLine)?.title ?? oneLine;
}

/** 本文の改行をそろえ、前後の空行を取り除く。 */
export function normalizeBody(input: string): string {
  return trimBlankEdges(input.replace(/\r/g, "").split("\n")).join("\n");
}

function trimBlankEdges(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  return lines.slice(start, end);
}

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

  const root = createNode(rootTitle);
  const stack: { node: MapNode; level: number }[] = [{ node: root, level: 0 }];
  let current = root;
  let currentLevel = 0;
  let headingLine = "";
  let bodyLines: string[] = [];
  let fence: { char: string; length: number } | null = null;

  const finish = () => {
    const body = trimBlankEdges(bodyLines).join("\n");
    current.body = body;
    current.raw = { headingLine, title: current.title, level: currentLevel, bodyLines, body };
  };

  for (; i < lines.length; i++) {
    const line = lines[i];

    // コードブロック内の「# ...」は見出しではない
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) fence = null;
      bodyLines.push(line);
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open && !(open[1][0] === "`" && open[2].includes("`"))) {
      fence = { char: open[1][0], length: open[1].length };
      bodyLines.push(line);
      continue;
    }

    const heading = matchHeading(line);
    if (!heading) {
      bodyLines.push(line);
      continue;
    }

    finish();
    while (stack[stack.length - 1].level >= heading.level) stack.pop();
    const parent = stack[stack.length - 1];
    const node = createNode(heading.title, parent.node);
    node.skip = heading.level - parent.level - 1;
    parent.node.children.push(node);
    stack.push({ node, level: heading.level });

    current = node;
    currentLevel = heading.level;
    headingLine = line;
    bodyLines = [];
  }
  finish();

  return { root, frontMatter, eol, endsWithNewline: text === "" || text.endsWith("\n") };
}

/**
 * ツリーを Markdown に書き出す。
 * タイトルもレベルも本文も変わっていないノードは元の行をそのまま出力するので、
 * 編集していない部分の書式は変わらない。
 */
export function serializeMarkdown(doc: MapDoc, skipId?: number): string {
  const out: string[] = [...doc.frontMatter];
  const { root } = doc;

  if (root.raw && root.body === root.raw.body) {
    out.push(...root.raw.bodyLines);
  } else if (root.body === "") {
    if (doc.frontMatter.length) out.push("");
  } else {
    if (doc.frontMatter.length) out.push("");
    out.push(...root.body.split("\n"), "");
  }

  const emit = (node: MapNode, level: number) => {
    if (node.id === skipId) return;
    const raw = node.raw;
    if (raw && raw.title === node.title && raw.level === level) {
      out.push(raw.headingLine);
    } else {
      out.push("#".repeat(level) + (node.title ? " " + node.title : ""));
    }
    if (raw && raw.body === node.body) {
      out.push(...raw.bodyLines);
    } else if (node.body === "") {
      out.push("");
    } else {
      out.push("", ...node.body.split("\n"), "");
    }
    for (const child of node.children) emit(child, level + 1 + child.skip);
  };
  for (const child of root.children) emit(child, 1 + child.skip);

  // ノードの移動で末尾の改行がなくならないようにする
  if (doc.endsWithNewline && out.length && out[out.length - 1] !== "") out.push("");

  return out.join(doc.eol);
}

/** 2 つのツリーが同じ構造・同じ内容かどうか。 */
export function sameTree(a: MapNode, b: MapNode, isRoot = true): boolean {
  if (!isRoot && (a.title !== b.title || a.skip !== b.skip)) return false;
  if (a.body !== b.body || a.children.length !== b.children.length) return false;
  return a.children.every((child, i) => sameTree(child, b.children[i], false));
}
