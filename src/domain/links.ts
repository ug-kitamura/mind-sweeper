/** Links in a node's text: bare addresses (http, https, mailto) and embeds of notes and other files shown as links, those that lead to a YouTube video, and the text of a link to a file. */
import { FENCE_CLOSE, colsOf, indentOf, isFenceOpen, parseItem } from "./markdown/line";
import { LINK_TARGET, LINK_TEXT, MediaRef, codeRanges, decoded, findEmbeds, findMedia, isEscaped, mediaName, stripMedia, youtubeVideo } from "./media";

/** Left as they are: inline code, <…>, [[…]] (a single bracket may stand in it), [text](target). */
const SKIP = /(`+)[^`]*?\1|<[^<>\n]*>|!?\[\[(?:[^[\]\n]|\[(?!\[)|\](?!\]))*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)/g;
/** An address. It runs as long as ASCII characters other than whitespace, < > " \ ` | continue (so it ends before a Japanese character). */
const ADDRESS_CHARS = String.raw`[!#-;=?-[\]-_a-{}~]+`;
const ADDRESS = new RegExp(String.raw`(^|[^A-Za-z0-9])((https?:\/\/|mailto:)${ADDRESS_CHARS})`, "gi");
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
 * What can be, or hold, a link to an outside address: comments, [[…]], [text](target) (with "!" an embed), <address>, other <…> and bare addresses.
 * Each is read whole, so that an address inside one of them is not read again.
 */
const LINK = new RegExp(
  String.raw`<!--[\s\S]*?-->|%%[\s\S]*?%%|!?\[\[(?:[^[\]\n]|\[(?!\[)|\](?!\]))*\]\]|(?<bang>!?)\[(?<text>${LINK_TEXT})\]${LINK_TARGET}` +
    String.raw`|<(?<auto>https?:\/\/[^<>\s]+)>|<[^<>\n]*>|(?<bare>https?:\/\/${ADDRESS_CHARS})`,
  "gi",
);

/** The text without the marks of inline formatting and of escaping. */
export function withoutMarks(text: string): string {
  return text
    .replace(/(\*\*|__|==|~~|`)/g, "")
    .replace(/\*([^*\s][^*]*)\*/g, "$1")
    .replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

/**
 * Returns the links to YouTube videos in the text, in the order written: addresses as they are, <address> and [text](address), but no embeds.
 * The range of each is empty and right after the link, where its thumbnail goes: nothing of the text is replaced. alt is the text of the link
 * without formatting, or null for an address. Those in inline code and in comments are not links, and are not read.
 */
export function findYouTubeLinks(text: string): MediaRef[] {
  if (!/youtu/i.test(text)) return [];
  const code = codeRanges(text);
  const refs: MediaRef[] = [];
  for (const m of text.matchAll(LINK)) {
    const { bang, text: label, angled, plain, auto, bare } = m.groups ?? {};
    const start = m.index;
    let link = angled ?? plain ?? auto ?? bare;
    if (!link || code.some(([from, to]) => from <= start && start < to)) continue;
    let end = start + m[0].length;
    if (label !== undefined) {
      // With the "!" it is an embed, unless the "!" is escaped: then a link follows it
      if (bang ? !isEscaped(text, start) : isEscaped(text, start)) continue;
      link = link.trim();
    } else if (bare) {
      // As in autolink. After "](" it is the target of a link that could not be read here, so its end is not the end of the link
      if (/[A-Za-z0-9]/.test(text[start - 1] ?? "") || text.endsWith("](", start)) continue;
      link = link.slice(0, trimmed(link));
      end = start + link.length;
    }
    if (youtubeVideo(link)) refs.push({ link, kind: "youtube", start: end, end, alt: label === undefined ? null : withoutMarks(stripMedia(label, findMedia(label))) });
  }
  return refs;
}

/** A size for an embed, between two "|" (800, 600x400). In a table a "\" stands before the next "|". */
const SIZE = /^\s*\d+(?:x\d+)?\s*\\?$/;
/** An outside address (https:, data:, …). */
const OUTSIDE = /^\(\s*<?[a-z][a-z0-9+.-]*:/i;
/** Characters that Markdown would read in the text of a link. */
const MARKS = /[\\`*_[\]<>~=|$&#%^]/g;

/** Takes the sizes off the end of the inside of an embed (target|800, target|text|600x400, in a table target\|800). */
function withoutSizes(inside: string): string {
  const parts = inside.split("|");
  let count = parts.length;
  while (count > 1 && SIZE.test(parts[count - 1])) count--;
  return count === parts.length ? inside : parts.slice(0, count).join("|").replace(/\\$/, "");
}

/** The text of an embed ![text](target), without its size. A "|" is put in front so that a text that is only a size goes too. */
export function embedText(alt: string): string {
  return withoutSizes("|" + alt).slice(1).trim();
}

/** What the link reads when an embed ![](target) has no text: the name of the file without .md, or the heading of the note itself. */
function nameOf(link: string, target: string): string {
  const name = link ? mediaName(link).replace(/\.md$/i, "") : decoded(/#([^ \t\r\n>)]*)/.exec(target)?.[1] ?? "");
  return name.replace(MARKS, "\\$&");
}

/**
 * Turns the embeds that are neither an image nor a video file into links to their targets, so that the outside does not draw the content
 * of another file, or a player, inside a node. Of the embeds of outside addresses only those of YouTube videos are; the others stay as they are.
 * Used only for rendering. The text in the file is not changed.
 */
export function embedsToLinks(text: string): string {
  let out = "";
  let at = 0;
  for (const { link, kind, start, end, alt } of findEmbeds(text)) {
    const youtube = kind === "youtube";
    if (kind && !youtube) continue;
    let shown: string;
    if (youtube && !embedText(alt ?? "")) {
      shown = "<" + link + ">";
    } else if (alt === null) {
      shown = "[[" + withoutSizes(text.slice(start + 3, end - 2)) + "]]";
    } else {
      const target = text.slice(start + alt.length + 3, end);
      if (!youtube && OUTSIDE.test(target)) continue;
      shown = "[" + (embedText(alt) || nameOf(link, target)) + "]" + target;
    }
    let before = text.slice(at, start);
    // A "!" written right before the embed would make the link an embed again
    if (before.endsWith("!") && !isEscaped(text, start - 1)) before = before.slice(0, -1) + "\\!";
    out += before + shown;
    at = end;
  }
  return out + text.slice(at);
}

/** Takes up to max quote marks (>) off the start of a line. */
function unquote(line: string, max: number): { depth: number; rest: string } {
  let depth = 0;
  let rest = line;
  for (let m; depth < max && (m = /^ {0,3}>[ \t]?/.exec(rest)); depth++) rest = rest.slice(m[0].length);
  return { depth, rest };
}

/**
 * Applies fn to the lines of a multi-line text (table, quote) that are outside code fences (``` or ~~~), also inside a quote (> ```).
 * Fences start and end as in CommonMark: a line wrongly taken for code would reach the outside as written, with its embeds.
 */
export function mapProseLines(text: string, fn: (line: string) => string): string {
  /** The open fence: its marker, and the quote (by depth) and the list item (by the column of its text) it stands in. */
  let fence: { mark: string; depth: number; item: number } | null = null;
  // The quote of the line before, and the list items that are open in it (the columns of their texts, the deepest last; 0 is no item)
  let depth = 0;
  let items = [0];
  return text
    .split("\n")
    .map((line) => {
      if (fence) {
        const inside = unquote(line, fence.depth);
        const cols = colsOf(indentOf(inside.rest));
        const body = inside.rest.trimStart();
        if (inside.depth === fence.depth && (!body || cols >= fence.item)) {
          const close = cols - fence.item < 4 ? FENCE_CLOSE.exec(body)?.[1] : undefined;
          if (close?.startsWith(fence.mark)) fence = null;
          return line;
        }
        // The quote or the list item ended, and the fence with it
        fence = null;
      }
      const quoted = unquote(line, Infinity);
      let cols = colsOf(indentOf(quoted.rest));
      let body = quoted.rest.trimStart();
      if (quoted.depth !== depth) items = [0];
      depth = quoted.depth;
      while (body && cols < items[items.length - 1]) items.pop();
      let item = items[items.length - 1];
      // A fence may start right after the marker of an item (- ```)
      for (let found; cols - item < 4 && (found = parseItem(body, cols)); body = found.text) {
        cols = item = found.contentCols;
        items.push(item);
        if (found.checked !== null) return fn(line);
      }
      const open = cols - item < 4 ? isFenceOpen(body) : null;
      if (!open) return fn(line);
      fence = { mark: open[1], depth, item };
      return line;
    })
    .join("\n");
}

/** Gives a Markdown link without a text (`[](path)`), which could not be seen in a node, the name as its text. Any other link stays as it is. */
export function namedLink(link: string, name: string): string {
  return link.startsWith("[](") ? "[" + name.replace(/[\\[\]]/g, "\\$&") + link.slice(1) : link;
}
