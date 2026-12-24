/** Markdown を木に読む。元の行は、変わらない所をそのまま書き戻せるように控える。 */
import { DEFAULT_INDENT, IndentUnit, MapDoc, MapNode, NodeKind, RawInfo, createNode, isContainer } from "../tree";
import {
  FENCE_CLOSE,
  TABLE_DELIMITER,
  THEMATIC,
  colsOf,
  commentEnd,
  indentOf,
  isFenceOpen,
  isPlain,
  matchHeading,
  parseItem,
  stripCols,
} from "./line";

/**
 * 入れ子の 1 行が、どの字下げの単位で書かれているか。どちらとも言えない行は null。
 * 番号つきの下では、空白 2 つの決まりでも「番号と空白の幅」まで字下げするので、その幅とちょうど同じ 4 桁以上は数えない。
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
 * 見出しやルートのすぐ下に読んだ区切り線を、「見出しどうしの切れ目」の場所へ移す。文書の順は変えない。
 * - すぐ後ろが見出しの線は、その見出しと同じ並びの、すぐ前に置く（線は、次の見出しと同じ階層の切れ目）
 * - 後ろに見出しがもう無い線のうち、ノートのいちばん最後の線は、いちばん上の並び（ルートのすぐ下）のいちばん下に置く
 * - 後ろに見出しがもう無く、線の後ろに中身がある線は、それまでに見出しを区切った線があれば、後ろの中身ごと、いちばん上の並びのいちばん下に置く
 *   （ノートの最後の「線 + 締めの文」が、いちばん上の並びに来る）
 * - それ以外（文と文の間の線など）は、読んだ場所のまま
 * 項目の中の線（字下げした線）は動かさない。続けて並んだ線は、まとめて動かす。
 */
function placeRules(root: MapNode, seq: readonly MapNode[]): void {
  const isTop = (n: MapNode) => n.kind === "rule" && isContainer(n.parent!);
  let lastHeading = -1;
  for (let i = seq.length - 1; i >= 0 && lastHeading < 0; i--) if (seq[i].kind === "heading") lastHeading = i;
  const move = (nodes: MapNode[], to: MapNode, index: number) => {
    const from = nodes[0].parent!;
    from.children.splice(from.children.indexOf(nodes[0]), nodes.length);
    to.children.splice(index, 0, ...nodes);
    for (const n of nodes) {
      n.parent = to;
      n.raw!.parentKey = to.raw!.key;
    }
    from.raw!.childKeys = from.children.map((c) => c.raw!.key);
    to.raw!.childKeys = to.children.map((c) => c.raw!.key);
  };
  /** 見出しを区切る線（すぐ後ろが見出しの線）が、ここまでにあったか。 */
  let separated = false;
  for (let i = 0; i < seq.length; i++) {
    if (!isTop(seq[i])) continue;
    const from = seq[i].parent!;
    let end = i;
    while (end + 1 < seq.length && isTop(seq[end + 1]) && seq[end + 1].parent === from) end++;
    const run = seq.slice(i, end + 1);
    const next = seq[end + 1];
    if (next && next.kind === "heading") {
      separated = true;
      if (next.parent !== from) move(run, next.parent!, next.parent!.children.indexOf(next));
    } else if (from !== root && end >= lastHeading && (separated || !next)) {
      move(from.children.slice(from.children.indexOf(run[0])), root, root.children.length);
    }
    i = end;
  }
}

/** defaultIndent は、入れ子の行が無いノートで、新しく書く入れ子の行に使う字下げ（設定の値）。 */
export function parseMarkdown(text: string, rootTitle: string, defaultIndent: IndentUnit = DEFAULT_INDENT): MapDoc {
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
  /** 読んだ順のノード（区切り線の置き場所を決めるのに使う）。 */
  const seq: MapNode[] = [];
  /**
   * すぐ下の行の「---」が、区切り線ではなく、直前の文の下線（Markdown では見出しになる書き方）として読まれる相手。
   * 直前の行が文ならその親、中身のある項目ならその項目。空行をはさむと無くなる。
   */
  let paraHost: MapNode | null = null;
  /** 入れ子の行が使っている字下げの票。数えた順は、同じ数のときに先に出たほうを選ぶため。 */
  const votes: Record<IndentUnit, number> = { tab: 0, space4: 0, space2: 0 };
  const seen: IndentUnit[] = [];

  const add = (node: MapNode, parent: MapNode, fields: Partial<RawInfo>) => {
    node.parent = parent;
    node.raw = makeRaw(node, parent, fields);
    parent.children.push(node);
    parent.raw!.childKeys.push(node.raw.key);
    last.raw!.nextKey = node.raw.key;
    last = node;
    seq.push(node);
    if (node.raw.parentCols > 0) {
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

    // コメント。ほかの読み方より先に見る（中の「# ...」や ``` を、見出しやコードの始まりにしない）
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

    // 区切り線。文のすぐ下の「---」は、Markdown では文を見出しにする下線なので、区切り線にしない（今までどおり文として読む）
    if (THEMATIC.test(rest) && !(host === parent && /^-+[ \t]*$/.test(rest))) {
      block("rule", i + 1);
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
      if (item.text) paraHost = node;
      continue;
    }

    const node = createNode(rest.trimEnd(), "text");
    add(node, parent, { lines: [line], indent, parentCols });
    prevLine = inList ? "para" : "other";
    paraHost = parent;
  }

  placeRules(root, seq);

  let indent: IndentUnit | null = null;
  for (const unit of seen) if (indent === null || votes[unit] > votes[indent]) indent = unit;
  return { root, frontMatter, eol, endsWithNewline: text === "" || text.endsWith("\n"), indent, defaultIndent };
}

