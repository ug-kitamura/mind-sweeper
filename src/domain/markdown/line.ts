/** 1 行の読み方: 見出し、項目、チェック、字下げの桁。1 行の入力から種類を読む所も、ここ。 */
import { NodeKind, ReadonlyNode, levelOf } from "../tree";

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

export function indentOf(line: string): string {
  return /^[ \t]*/.exec(line)![0];
}

/** 行頭の空白を、最大 n 桁ぶんだけ取り除く。 */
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

/** 区切り線の行（`---` `***` `___`。間に空白があってもよい）。 */
export const THEMATIC = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE_OPEN = /^(`{3,}|~{3,})(.*)$/;
export const FENCE_CLOSE = /^(`{3,}|~{3,})[ \t]*$/;
/** 項目の文字の頭にあるチェック。[ ] [x] [X] だけを読む。 */
const CHECKBOX = /^\[([ xX])\](?:[ \t]+(.*))?$/;
export const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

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

/** 入力欄の 1 行を読み分けた結果。 */
export interface LineInfo {
  kind: "heading" | "bullet" | "ordered" | "text" | "rule";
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
  // 区切り線。文字として、書いたとおりの記号を持つ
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

/** 編集中の入力欄で、文字の前に見せる記号（「## 」「- 」「3. 」「- [ ] 」）。文とルートには無い。 */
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

/** コメントの始まりと終わりの記号。HTML のコメントと、Obsidian のコメント。 */
const COMMENT_MARKS: readonly (readonly [string, string])[] = [
  ["<!--", "-->"],
  ["%%", "%%"],
];

/**
 * lines[start] の at 文字目からコメントが始まるとき、コメントが終わる行の次の番号を返す。コメントでなければ 0。
 * コメントとして読むのは、閉じていて、閉じたあとに（別のコメントのほかは）文字が続かないものだけ。
 * 閉じていないコメントで残りを全部のみ込まないため、後ろに続く文を隠さないため。
 */
export function commentEnd(lines: readonly string[], start: number, at: number): number {
  let row = start;
  let col = at;
  for (;;) {
    const mark = COMMENT_MARKS.find(([open]) => lines[row].startsWith(open, col));
    if (!mark) return 0;
    col += mark[0].length;
    for (;;) {
      const close = lines[row].indexOf(mark[1], col);
      if (close >= 0) {
        col = close + mark[1].length;
        break;
      }
      if (++row >= lines.length) return 0;
      col = 0;
    }
    const after = lines[row].slice(col);
    if (after.trim() === "") return row + 1;
    col += after.length - after.trimStart().length;
  }
}

/** 文字の全体が、コメントだけでできているか（項目や見出しの文字がコメントだけ、を見分ける）。 */
export function isCommentOnly(text: string): boolean {
  const lines = text.split("\n");
  return commentEnd(lines, 0, 0) === lines.length;
}

/**
 * コメントだけでできた文字の、記号と前後の空白を除いた中身の範囲。コメントだけでなければ null。
 * 編集に入ったときのカーソル（中身の末尾）と、長押しで選ぶ範囲（中身の全体）に使う。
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

/** リストの中で、字下げが足りなくても直前の項目の続きとして読む行かどうか。 */
export function isPlain(line: string, rest: string, cols: number): boolean {
  if (cols < 4 && matchHeading(line)) return false;
  if (isFenceOpen(rest) || rest.startsWith(">")) return false;
  if (THEMATIC.test(rest) || parseItem(rest, cols)) return false;
  return true;
}

/** 空のまま確定した文に入れる、仮の文字。特別扱いはしない、ふつうの文。 */
export const EMPTY_TEXT = "...";

