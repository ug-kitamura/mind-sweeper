import { MapDoc, MapNode, NodeKind, RawInfo, cloneTree, createNode, isBlock, isListItem, levelOf } from "./model";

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

/** 入力された 1 行の文字を、書き出して読み直したときと同じ形にそろえる。 */
export function normalizeTitle(input: string, kind: NodeKind = "heading"): string {
  const oneLine = input.replace(/\s*[\r\n]+\s*/g, " ").trim();
  if (kind !== "heading") return oneLine;
  return matchHeading("# " + oneLine)?.title ?? oneLine;
}

/** ブロックの改行をそろえ、前後の空行を取り除く。 */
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

// ---------------------------------------------------------------- 行の読み方

const TAB = 4;

/** 桁 start から空白の並び ws を進めた先の桁。タブは 4 桁ごとの位置まで進む。 */
function advance(start: number, ws: string): number {
  let col = start;
  for (const ch of ws) col = ch === "\t" ? col + TAB - (col % TAB) : col + 1;
  return col;
}

export function colsOf(indent: string): number {
  return advance(0, indent);
}

function indentOf(line: string): string {
  return /^[ \t]*/.exec(line)![0];
}

/** 行頭の空白を、最大 n 桁ぶんだけ取り除く。 */
function stripCols(line: string, n: number): string {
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

const THEMATIC = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE_OPEN = /^(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^(`{3,}|~{3,})[ \t]*$/;
/** 項目の文字の頭にあるチェック。[ ] [x] [X] だけを読む。 */
const CHECKBOX = /^\[([ xX])\](?:[ \t]+(.*))?$/;
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

interface Item {
  ordered: boolean;
  marker: string;
  number: number;
  /** チェックつきの項目（[ ] / [x]）の状態。チェックが無ければ null。 */
  checked: boolean | null;
  text: string;
  /** 項目の文字が始まる桁。これ以上に字下げされた行は、この項目の子になる。 */
  contentCols: number;
}

/** 字下げを除いた行 rest（桁 cols から始まる）を、リストの項目として読む。 */
function parseItem(rest: string, cols: number): Item | null {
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

/** 入力欄の 1 行を読み分けた結果。 */
export interface LineInfo {
  kind: "heading" | "bullet" | "ordered" | "text";
  /** 見出しのレベル。見出し以外は 0。 */
  level: number;
  marker: string;
  number: number;
  checked: boolean | null;
  text: string;
}

/** 入力欄の 1 行を、ファイルを読むときと同じ決まりで「種類・記号・文字」に読み分ける。 */
export function parseLine(input: string): LineInfo {
  const line = input.replace(/\s*[\r\n]+\s*/g, " ").trim();
  const heading = matchHeading(line);
  if (heading) return { kind: "heading", level: heading.level, marker: "", number: 1, checked: null, text: heading.title };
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

/** 編集中の入力欄で、文字の前に見せる記号（「## 」「- 」「3. 」「- [ ] 」）。文とルートには無い。 */
export function linePrefix(node: MapNode): string {
  if (!node.parent) return "";
  if (node.kind === "heading") return "#".repeat(levelOf(node)) + " ";
  const box = node.checked === null ? "" : node.checked ? "[x] " : "[ ] ";
  if (node.kind === "bullet") return node.marker + " " + box;
  if (node.kind === "ordered") return String(node.number) + node.marker + " " + box;
  return "";
}

function isFenceOpen(rest: string): RegExpExecArray | null {
  const m = FENCE_OPEN.exec(rest);
  return m && !(m[1][0] === "`" && m[2].includes("`")) ? m : null;
}

/** リストの中で、字下げが足りなくても直前の項目の続きとして読む行かどうか。 */
function isPlain(line: string, rest: string, cols: number): boolean {
  if (cols < 4 && matchHeading(line)) return false;
  if (isFenceOpen(rest) || rest.startsWith(">")) return false;
  if (THEMATIC.test(rest) || parseItem(rest, cols)) return false;
  return true;
}

/** 空のまま確定した文に入れる、仮の文字。特別扱いはしない、ふつうの文。 */
export const EMPTY_TEXT = "...";

// ---------------------------------------------------------------- 文字全体の書式

export type Mark = "bold" | "italic" | "highlight";

/** 文字全体を囲んでいる書式を外側から順にはがす。 */
function peelMarks(input: string): { core: string; marks: Set<Mark> } {
  let core = input;
  const marks = new Set<Mark>();
  for (;;) {
    const wrapped = (open: string, close = open) =>
      core.length > open.length + close.length && core.startsWith(open) && core.endsWith(close);
    const inner = (n: number) => core.slice(n, core.length - n);
    if (!marks.has("highlight") && wrapped("==") && !inner(2).includes("==")) {
      marks.add("highlight");
      core = inner(2);
    } else if (!marks.has("bold") && (wrapped("**") || wrapped("__")) && !inner(2).includes(core.slice(0, 2))) {
      marks.add("bold");
      core = inner(2);
    } else if (!marks.has("italic") && (wrapped("*") || wrapped("_")) && !inner(1).includes(core[0]) && !/^\s|\s$/.test(inner(1))) {
      marks.add("italic");
      core = inner(1);
    } else break;
  }
  return { core, marks };
}

/** 文字全体が、その書式で囲まれているか。 */
export function hasMark(text: string, mark: Mark): boolean {
  return peelMarks(text.trim()).marks.has(mark);
}

/**
 * 文字全体の太字・斜体・ハイライトを切り替える。全体がその書式で囲まれていれば外し、そうでなければ全体を囲む。
 * 囲むときは、中に同じ書式の記号があれば取り除く（二重にすると崩れるため）。文字が無ければ何もしない。
 */
export function toggleMark(text: string, mark: Mark): string {
  const lead = /^\s*/.exec(text)![0];
  const body = text.slice(lead.length).trimEnd();
  if (!body) return text;
  const { core: peeled, marks } = peelMarks(body);
  let core = peeled;
  if (marks.has(mark)) marks.delete(mark);
  else {
    marks.add(mark);
    if (mark === "bold") core = core.replace(/\*\*|__/g, "");
    if (mark === "highlight") core = core.replace(/==/g, "");
  }
  if (!core.trim()) return text;
  let out = core;
  // 斜体の記号は、中に * があれば _ を使う（太字の ** と混ざらないように）
  if (marks.has("italic")) out = core.includes("*") && !core.includes("_") ? "_" + out + "_" : "*" + out + "*";
  if (marks.has("bold")) out = "**" + out + "**";
  if (marks.has("highlight")) out = "==" + out + "==";
  return lead + out;
}

// ---------------------------------------------------------------- 解析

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
  /**
   * 今の行までに開いている、子を持てる行（項目と文）。cols は「子が始まる桁」で、これ以上に字下げされた行が子になる。
   * 項目は文字が始まる桁、文は自分の字下げより 2 桁深い所から。
   */
  let lists: { node: MapNode; cols: number; text: boolean }[] = [];
  let last = root;
  let prevLine: "blank" | "item" | "para" | "other" = "other";
  let sawTab = false;
  let sawSpace = false;

  const add = (node: MapNode, parent: MapNode, fields: Partial<RawInfo>) => {
    node.parent = parent;
    node.raw = makeRaw(node, parent, fields);
    parent.children.push(node);
    parent.raw!.childKeys.push(node.raw.key);
    last.raw!.nextKey = node.raw.key;
    last = node;
    if (node.raw.parentCols > 0 && node.raw.indent) {
      if (node.raw.indent.includes("\t")) sawTab = true;
      else sawSpace = true;
    }
  };

  for (; i < lines.length; i++) {
    const line = lines[i];
    // 空白だけの行は、ノードにしない（ほかの道具が残した字下げだけの行で、空のノードが並ばないように）
    if (line.trim() === "") {
      last.raw!.blanks.push(line);
      prevLine = "blank";
      continue;
    }
    const top = () => lists[lists.length - 1];
    const indent = indentOf(line);
    const cols = colsOf(indent);
    const rest = line.slice(indent.length);

    // 文の子になれない桁まで戻った行は、その文の外に出る（項目と違い、字下げが足りない行を続きとして読まない）
    while (lists.length && top().text && cols < top().cols) lists.pop();
    // 項目のすぐ後ろの、字下げが足りない行は、その項目の続きとして読む（Markdown の決まり）。
    // ただし、字下げが外側の行の子の桁に届いているときは、字下げのとおり、その外側の行の子にする
    const lazy =
      lists.length > 0 &&
      (prevLine === "item" || prevLine === "para") &&
      cols < top().cols &&
      !lists.some((l) => l.cols <= cols) &&
      isPlain(line, rest, cols);
    if (!lazy) while (lists.length && cols < top().cols) lists.pop();

    if (!lists.some((l) => !l.text)) {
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
    const inList = lists.some((l) => !l.text);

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
      lists.push({ node, cols: item.contentCols, text: false });
      prevLine = "item";
      continue;
    }

    const node = createNode(rest.trimEnd(), "text");
    add(node, parent, { lines: [line], indent, parentCols });
    // 項目の続きとして読んだ、字下げの足りない行は、子を持たない（後ろの行は項目の子になる）
    if (!lazy) lists.push({ node, cols: cols + 2, text: true });
    prevLine = inList ? "para" : "other";
  }

  // 新しく書く入れ子の字下げはタブ。空白で字下げしているノートでは、それに合わせる
  const useTab = sawTab || !sawSpace;
  return { root, frontMatter, eol, endsWithNewline: text === "" || text.endsWith("\n"), useTab };
}

// ---------------------------------------------------------------- 書き戻し

function isContainer(node: MapNode): boolean {
  return !node.parent || node.kind === "heading";
}

/** 兄弟の項目どうしが空行で区切られているリストかどうか。 */
function isLoose(parent: MapNode): boolean {
  const kids = parent.children;
  for (let i = 0; i + 1 < kids.length; i++) {
    const a = kids[i];
    const b = kids[i + 1];
    const wasItem = (n: MapNode) => n.raw !== null && (n.raw.kind === "bullet" || n.raw.kind === "ordered");
    if (wasItem(a) && wasItem(b) && a.raw!.kind === b.raw!.kind && isListItem(a) && isListItem(b) && a.raw!.nextKey === b.raw!.key && a.raw!.blanks.length) {
      return true;
    }
  }
  return false;
}

/**
 * ツリーを Markdown に書き出す。
 * 文字も種類も位置も変わっていないノードは元の行をそのまま出力するので、
 * 編集していない部分の書式は変わらない。
 * detached は、木の一部だけを仮のルートの下に並べて書き出すとき（コピー）。ルートの直下のノードは、元の親を問わない。
 */
export function serializeMarkdown(doc: MapDoc, detached = false): string {
  const out: string[] = [...doc.frontMatter];
  let prev: MapNode = doc.root;
  /** 直前に書いたノードの字下げが、元の行のままだったか。 */
  let prevKept = true;

  /** 文書の順で a の次に b を書くとき、間に空行が必要かどうか。 */
  const needBlank = (a: MapNode, b: MapNode): boolean => {
    if (!a.parent) return doc.frontMatter.length > 0;
    if (b.parent === a) {
      if (isBlock(b)) return true;
      if (a.kind !== "heading") return false;
      // 見出しのすぐ下に空行なしで中身を書いているノートでは、それに合わせる
      const raw = a.raw;
      if (raw && raw.kind === "heading" && !raw.blanks.length) {
        const first = a.children.find((c) => c.raw !== null && c.raw.key === raw.nextKey);
        if (first && first.raw!.parentKey === raw.key && first.raw!.kind !== "heading") return false;
      }
      return true;
    }
    if (b.kind === "heading") return true;
    let s = a;
    /** a から、b の兄弟である先祖までの間に、項目があるか。 */
    let throughItem = isListItem(a);
    while (s.parent && s.parent !== b.parent) {
      s = s.parent;
      if (isListItem(s)) throughItem = true;
    }
    if (isBlock(a) || isBlock(b)) return true;
    // 項目の後ろに続く、字下げの無い文は、空行が無いと、読み直したときに直前の項目の続きになる。
    // 字下げした並びの中では、字下げで親が決まるので空行は要らない
    if (b.kind === "text") return throughItem && isContainer(b.parent!);
    // 字下げした並びの中では、種類が変わっても空行を入れない
    if (s.kind !== b.kind && isContainer(b.parent!)) return true;
    return b.parent ? isLoose(b.parent) : false;
  };

  /** 種類も親も、読み込んだときのままかどうか。 */
  const inPlace = (n: MapNode): boolean => {
    if (!n.raw || n.kind !== n.raw.kind) return false;
    const p = n.parent;
    if (!p || (detached && !p.parent)) return true;
    return p.raw !== null && n.raw.parentKey === p.raw.key && p.kind === p.raw.kind;
  };

  /**
   * a のすぐ後ろに、字下げの無い文 b を空行なしで書くと、読み直したときに b が直前の項目の続きになるかどうか。
   * 元の行のままでも、上の行が項目に変わると起きる。
   */
  const captured = (a: MapNode, b: MapNode): boolean => {
    if (b.kind !== "text" || !b.parent || !isContainer(b.parent)) return false;
    // 続きとして読まれるのは、項目の行か、項目の中の文の行のすぐ後ろだけ
    if (isBlock(a) || a.kind === "heading") return false;
    let through = false;
    for (let s: MapNode = a; s.parent && s !== b.parent; s = s.parent) if (isListItem(s)) through = true;
    return through && isPlain(b.text, b.text, 0);
  };

  const separator = (b: MapNode): string[] => {
    const a = prev;
    if (a.raw && b.raw && a.raw.nextKey === b.raw.key && inPlace(a) && inPlace(b)) {
      return a.raw.blanks.length === 0 && captured(a, b) ? [""] : a.raw.blanks;
    }
    return needBlank(a, b) ? [""] : [];
  };

  const ownLines = (k: MapNode, indent: string): string[] => {
    const raw = k.raw;
    // チェックの有無が変わったときは行を作り直す。状態だけ変わったときは、元の行の 1 文字だけを書き換える
    const same =
      raw !== null && raw.kind === k.kind && raw.text === k.text && (raw.checked === null) === (k.checked === null);
    if (same) {
      const markerSame = !isListItem(k) || (raw.marker === k.marker && (k.kind !== "ordered" || raw.number === k.number));
      if (raw.indent === indent && markerSame && raw.checked === k.checked) return raw.lines;
      if (isBlock(k)) {
        const n = colsOf(raw.indent);
        return raw.lines.map((l) => (l.trim() === "" ? l : indent + stripCols(l, n)));
      }
      let rest = raw.lines[0].slice(raw.indent.length);
      if (k.kind === "ordered") rest = rest.replace(/^\d+[.)]/, String(k.number) + k.marker);
      else if (k.kind === "bullet") rest = k.marker + rest.slice(1);
      if (raw.checked !== k.checked) {
        rest = rest.replace(/^((?:[-*+]|\d+[.)])[ \t]+\[)[ xX]\]/, "$1" + (k.checked ? "x" : " ") + "]");
      }
      return [indent + rest];
    }
    if (isBlock(k)) return k.text.split("\n").map((l) => (l === "" ? "" : indent + l));
    const box = k.checked === null ? "" : k.checked ? " [x]" : " [ ]";
    if (k.kind === "bullet") return [indent + k.marker + box + (k.text ? " " + k.text : "")];
    if (k.kind === "ordered") return [indent + String(k.number) + k.marker + box + (k.text ? " " + k.text : "")];
    // 文字の無い文は行として残せない（空白だけの行は空行として読む）ので、仮の文字にする
    return [indent + (k.text || EMPTY_TEXT)];
  };

  const emitKids = (parent: MapNode, level: number, ctx: { cols: number; indent: string }) => {
    const kids = parent.children;
    const praw = parent.raw;
    const container = isContainer(parent);
    const valid = (k: MapNode): boolean =>
      praw !== null && k.raw !== null && k.raw.parentKey === praw.key && k.raw.parentCols === ctx.cols;

    // 兄弟の字下げの基準。そろっていない兄弟を動かすと、読み直したときに親子が変わるので、
    // 基準と違う字下げは「直前の行とのつながりが元のまま」のときだけ残す
    let base = ctx.indent;
    if (!container) {
      // そろっていないときは、いちばん浅い字下げを基準にする（深い方に合わせると、足した行が上の兄弟の子になる）
      let lead: MapNode | null = null;
      for (const k of kids) {
        if (!valid(k) || colsOf(k.raw!.indent) < ctx.cols) continue;
        if (!lead || colsOf(k.raw!.indent) < colsOf(lead.raw!.indent)) lead = k;
      }
      if (lead) base = lead.raw!.indent;
    }

    for (const k of kids) {
      if (k.kind === "heading") {
        const lv = level + 1 + k.skip;
        const raw = k.raw;
        const line =
          raw && raw.kind === "heading" && raw.text === k.text && raw.level === lv
            ? raw.lines[0]
            : "#".repeat(lv) + (k.text ? " " + k.text : "");
        out.push(...separator(k), line);
        prev = k;
        prevKept = true;
        emitKids(k, lv, { cols: 0, indent: "" });
        continue;
      }
      let indent = base;
      if (valid(k) && k.raw!.indent !== base) {
        const a = prev;
        // 直前の行の字下げを直したときは、この行だけ元の字下げを残すと親子が変わるので、基準にそろえる
        // 字下げの足りない行に子ができたときも、基準にそろえる（そのままでは子を持てない）
        const under = k.children.length > 0 && colsOf(k.raw!.indent) < ctx.cols;
        if (a.raw !== null && a.raw.nextKey === k.raw!.key && inPlace(a) && inPlace(k) && prevKept && !under) indent = k.raw!.indent;
      }
      const lines = ownLines(k, indent);
      out.push(...separator(k), ...lines);
      prev = k;
      prevKept = k.raw !== null && k.raw.indent === indent;
      if (k.children.length) {
        const item = parseItem(lines[0].slice(indent.length), colsOf(indent));
        const cols = item ? item.contentCols : colsOf(indent) + 2;
        const width = k.kind === "ordered" ? String(k.number).length + 2 : 2;
        let childIndent = indent + (doc.useTab ? "\t" : " ".repeat(width));
        while (colsOf(childIndent) < cols) childIndent += doc.useTab ? "\t" : " ";
        emitKids(k, 0, { cols, indent: childIndent });
      }
    }
  };

  emitKids(doc.root, 0, { cols: 0, indent: "" });

  const tail = prev;
  if (tail.raw && tail.raw.nextKey === -1 && inPlace(tail)) out.push(...tail.raw.blanks);
  // ノードの移動で末尾の改行がなくならないようにする
  if (doc.endsWithNewline && out.length && out[out.length - 1] !== "") out.push("");

  return out.join(doc.eol);
}

// ---------------------------------------------------------------- クリップボード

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
 * 記号の無い、字下げだけで階層を表した文字（FreeMind からのコピーなど）を、タブで字下げした文の入れ子にそろえる。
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
    out.push("\t".repeat(open.length) + line.slice(indent.length).trimEnd());
    open.push(cols);
  }
  return out.join("\n");
}

/** 貼り付ける文字を読んで、いちばん上の階層のノードの並びにする。 */
export function parseClipboard(text: string): MapNode[] {
  return parseMarkdown(outlineToMarkdown(text) ?? text, "").root.children;
}
