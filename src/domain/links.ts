/** Links in a node's text: bare addresses (http, https, mailto) shown as links, and the text of a link to a file. */

/** Left as they are: inline code, <…>, [[…]], [text](target). */
const SKIP = /(`+)[^`]*?\1|<[^<>\n]*>|!?\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)/g;
/** An address. It runs as long as ASCII characters other than whitespace, < > " \ ` | continue (so it ends before a Japanese character). */
const ADDRESS = /(^|[^A-Za-z0-9])((https?:\/\/|mailto:)[!#-;=?-[\]-_a-{}~]+)/gi;
/** Characters that are not part of the address even at its end. */
const TAIL = ".,;:!?'*_~=";

/** The length of the address without trailing punctuation and unmatched closing brackets. */
function trimmed(url: string): number {
  let end = url.length;
  const count = (ch: string) => url.slice(0, end).split(ch).length - 1;
  for (;;) {
    const last = url[end - 1];
    if (TAIL.includes(last)) end--;
    else if (last === ")" && count(")") > count("(")) end--;
    else if (last === "]" && count("]") > count("[")) end--;
    else return end;
  }
}

function wrap(text: string): string {
  // An address right after an alphanumeric character is part of another word, so it is left alone.
  // Lookbehind ((?<!…)) does not work before iOS 16.4, so the preceding character is captured and put back
  return text.replace(ADDRESS, (_match: string, before: string, url: string, scheme: string) => {
    const end = trimmed(url);
    return before + (end > scheme.length ? "<" + url.slice(0, end) + ">" + url.slice(end) : url);
  });
}

/**
 * Turns bare http://… https://… mailto:… in a line of text into Markdown autolinks (<…>).
 * Used only for rendering. The text in the file is not changed.
 */
export function autolink(text: string): string {
  if (!/https?:\/\/|mailto:/i.test(text)) return text;
  let out = "";
  let at = 0;
  for (const m of text.matchAll(SKIP)) {
    out += wrap(text.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return out + wrap(text.slice(at));
}

/**
 * Applies fn to the lines of a multi-line text (table, quote) that are outside code fences (``` or ~~~).
 * Fences inside a quote (> ```) are recognized too.
 */
export function mapProseLines(text: string, fn: (line: string) => string): string {
  let fence: string | null = null;
  return text
    .split("\n")
    .map((line) => {
      const mark = /^(?:\s*>)*\s*(```+|~~~+)/.exec(line)?.[1];
      if (mark) {
        if (!fence) fence = mark[0];
        else if (mark[0] === fence) fence = null;
        return line;
      }
      return fence ? line : fn(line);
    })
    .join("\n");
}

/** Gives a Markdown link without a text (`[](path)`), which could not be seen in a node, the name as its text. Any other link stays as it is. */
export function namedLink(link: string, name: string): string {
  return link.startsWith("[](") ? "[" + name.replace(/[\\[\]]/g, "\\$&") + link.slice(1) : link;
}
