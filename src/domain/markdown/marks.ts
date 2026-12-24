/** 太字・斜体・ハイライト・コードの書式。文字全体と、選んだ範囲。 */
import { splitIcon } from "../icons";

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
  return peelMarks(splitIcon(text.trim()).rest.trim()).marks.has(mark);
}

/**
 * 文字全体の太字・斜体・ハイライトを切り替える。全体がその書式で囲まれていれば外し、そうでなければ全体を囲む。
 * 囲むときは、中に同じ書式の記号があれば取り除く（二重にすると崩れるため）。文字が無ければ何もしない。
 */
export function toggleMark(text: string, mark: Mark): string {
  // 行頭のアイコンはよけて、残りの文字を全体として扱う（記号はアイコンの後ろに入る）
  const iconLead = /^\s*/.exec(text)![0];
  const split = splitIcon(text.slice(iconLead.length));
  if (split.icon) {
    if (!split.rest.trim()) return text;
    return iconLead + split.icon.emoji + " " + toggleMark(split.rest, mark);
  }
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

// ---------------------------------------------------------------- 範囲の書式

export type RangeMark = Mark | "code";

const RANGE_TOKEN: Record<RangeMark, string> = { bold: "**", italic: "*", highlight: "==", code: "`" };

/**
 * 文字の start から end までの範囲の書式を切り替える。新しい文字と、記号を除いた同じ文字の範囲を返す。
 * 範囲の端の空白は記号の外に出す。範囲がすでにその記号で囲まれていれば（記号が範囲のすぐ外側にある、
 * または範囲の内側の両端にある）、その記号を取り除く。空白だけの範囲では null を返す。
 */
export function toggleMarkRange(
  text: string,
  start: number,
  end: number,
  mark: RangeMark,
): { text: string; start: number; end: number } | null {
  let a = Math.max(0, Math.min(start, end));
  let b = Math.min(text.length, Math.max(start, end));
  while (a < b && /\s/.test(text[a])) a++;
  while (b > a && /\s/.test(text[b - 1])) b--;
  if (a >= b) return null;
  const token = RANGE_TOKEN[mark];
  const n = token.length;
  const tokens = mark === "bold" ? ["**", "__"] : mark === "italic" ? ["*", "_"] : [token];
  // 斜体の * が、太字の ** の一部でないこと（* の並びの長さが 1 か 3）
  const runOk = (at: number, dir: 1 | -1, t: string): boolean => {
    if (mark !== "italic") return true;
    let count = 0;
    for (let i = at; i >= 0 && i < text.length && text[i] === t; i += dir) count++;
    for (let i = at - dir; i >= 0 && i < text.length && text[i] === t; i -= dir) count++;
    return count === 1 || count === 3;
  };
  for (const t of tokens) {
    const m = t.length;
    // 記号が範囲のすぐ外側にある
    if (a >= m && text.slice(a - m, a) === t && text.slice(b, b + m) === t && runOk(a - 1, -1, t[0]) && runOk(b, 1, t[0])) {
      return { text: text.slice(0, a - m) + text.slice(a, b) + text.slice(b + m), start: a - m, end: b - m };
    }
    // 記号ごと選んでいる
    if (b - a > m * 2 && text.slice(a, a + m) === t && text.slice(b - m, b) === t && runOk(a, 1, t[0]) && runOk(b - 1, -1, t[0])) {
      return { text: text.slice(0, a) + text.slice(a + m, b - m) + text.slice(b), start: a, end: b - m * 2 };
    }
  }
  return { text: text.slice(0, a) + token + text.slice(a, b) + token + text.slice(b), start: a + n, end: b + n };
}

