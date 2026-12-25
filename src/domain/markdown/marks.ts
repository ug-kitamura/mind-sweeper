/** Bold, italic, highlight and code marks: on the whole text, and on a selected range. */
import { splitIcon } from "../icons";

// ---------------------------------------------------------------- Marks on the whole text

export type Mark = "bold" | "italic" | "highlight";

/** Strips the marks that wrap the whole text, from the outside in. */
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

/** Whether the whole text is wrapped in that mark. */
export function hasMark(text: string, mark: Mark): boolean {
  return peelMarks(splitIcon(text.trim()).rest.trim()).marks.has(mark);
}

/**
 * Toggles bold, italic or highlight on the whole text: unwraps when the whole text is wrapped in the mark, otherwise wraps it.
 * When wrapping, the same marker inside the text is removed (doubling it would break). Does nothing when there is no text.
 */
export function toggleMark(text: string, mark: Mark): string {
  // Skip the leading icon and treat the rest as the whole text (the marker goes after the icon)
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
  // The italic marker is _ when the text contains * (so it does not mix with the ** of bold)
  if (marks.has("italic")) out = core.includes("*") && !core.includes("_") ? "_" + out + "_" : "*" + out + "*";
  if (marks.has("bold")) out = "**" + out + "**";
  if (marks.has("highlight")) out = "==" + out + "==";
  return lead + out;
}

// ---------------------------------------------------------------- Marks on a range

export type RangeMark = Mark | "code";

const RANGE_TOKEN: Record<RangeMark, string> = { bold: "**", italic: "*", highlight: "==", code: "`" };

/**
 * Toggles a mark on the range from start to end of the text. Returns the new text and the range of the same characters without the markers.
 * Whitespace at the ends of the range is moved outside the markers. If the range is already wrapped in the marker (the marker is just outside the range,
 * or at both ends inside it), the marker is removed. Returns null for a whitespace-only range.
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
  // The * of italic is not part of the ** of bold (the run of * has length 1 or 3)
  const runOk = (at: number, dir: 1 | -1, t: string): boolean => {
    if (mark !== "italic") return true;
    let count = 0;
    for (let i = at; i >= 0 && i < text.length && text[i] === t; i += dir) count++;
    for (let i = at - dir; i >= 0 && i < text.length && text[i] === t; i -= dir) count++;
    return count === 1 || count === 3;
  };
  for (const t of tokens) {
    const m = t.length;
    // The marker is just outside the range
    if (a >= m && text.slice(a - m, a) === t && text.slice(b, b + m) === t && runOk(a - 1, -1, t[0]) && runOk(b, 1, t[0])) {
      return { text: text.slice(0, a - m) + text.slice(a, b) + text.slice(b + m), start: a - m, end: b - m };
    }
    // The selection includes the markers
    if (b - a > m * 2 && text.slice(a, a + m) === t && text.slice(b - m, b) === t && runOk(a, 1, t[0]) && runOk(b - 1, -1, t[0])) {
      return { text: text.slice(0, a) + text.slice(a + m, b - m) + text.slice(b), start: a, end: b - m * 2 };
    }
  }
  return { text: text.slice(0, a) + token + text.slice(a, b) + token + text.slice(b), start: a + n, end: b + n };
}

