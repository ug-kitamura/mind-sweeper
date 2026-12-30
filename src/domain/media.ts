/** Image and video embeds in a node's text. */

/** image is a still picture, motion is a gif (a moving picture), video is a video. */
export type MediaKind = "image" | "motion" | "video";

/** An embed of any file, in the form ![[target|text]] or ![text](target). */
export interface EmbedRef {
  /** The path or name in the vault without what follows "#" (empty for a part of the note itself), or a whole outside address. */
  link: string;
  /** null when it is neither an image nor a video. */
  kind: MediaKind | null;
  /** The range of the embed syntax in the text. */
  start: number;
  end: number;
  /** What is written between "![" and "]" in the form ![text](target). null in the form ![[target]]. */
  alt: string | null;
}

export interface MediaRef extends EmbedRef {
  kind: MediaKind;
}

const KINDS: Record<string, MediaKind> = {
  png: "image", jpg: "image", jpeg: "image", webp: "image", svg: "image", bmp: "image", avif: "image",
  gif: "motion",
  mp4: "video", webm: "video", mov: "video", m4v: "video", ogv: "video",
};

/** Decides the kind from the link's extension. null if it is neither an image nor a video. */
export function mediaKind(link: string): MediaKind | null {
  const path = /^https?:\/\//i.test(link) ? link.replace(/[?#].*$/, "") : link;
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1].toLowerCase();
  return (ext && KINDS[ext]) || null;
}

/**
 * The only pattern for embeds: ![[target]], ![[target|text]], ![text](target), ![text](<target> "title").
 * Between [[ and ]] a single bracket may stand. In the other form the text may hold a pair of brackets and the target a pair of
 * parentheses, and only the white space of Markdown ends the target (\s is also the full-width space of a file name).
 */
const EMBED =
  /!\[\[((?:[^[\]|\n]|\[(?!\[)|\](?!\]))+)(?:\|(?:[^[\]\n]|\[(?!\[)|\](?!\]))*)?\]\]|!\[((?:\\.|[^\\[\]\n]|\[[^[\]\n]*\])*)\]\([ \t\r\n]*(?:<([^<>\n]+)>|((?:[^() \t\r\n]|\([^() \t\r\n]*\))+))(?:[ \t\r\n]+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?[ \t\r\n]*\)/g;

/** Whether the character at that place has an odd number of backslashes before it. */
export function isEscaped(text: string, at: number): boolean {
  let from = at;
  while (text[from - 1] === "\\") from--;
  return (at - from) % 2 === 1;
}

/** The ranges of inline code: from a run of backticks to the next run of the same length. An escaped backtick starts none. */
function codeRanges(text: string): [number, number][] {
  const runs = Array.from(text.matchAll(/`+/g), (m) => ({ at: m.index, length: m[0].length }));
  const ranges: [number, number][] = [];
  /** The lengths that no later run has, so that a long text is not looked through again for each. */
  const alone = new Set<number>();
  for (let i = 0; i < runs.length; i++) {
    const escaped = isEscaped(text, runs[i].at) ? 1 : 0;
    const length = runs[i].length - escaped;
    if (!length || alone.has(length)) continue;
    let close = i + 1;
    while (close < runs.length && runs[close].length !== length) close++;
    if (close === runs.length) {
      alone.add(length);
      continue;
    }
    ranges.push([runs[i].at + escaped, runs[close].at + length]);
    i = close;
  }
  return ranges;
}

/** Returns every embed in the text, in the order written. Those inside inline code (`…`) and those with an escaped "!" are not read. */
export function findEmbeds(text: string): EmbedRef[] {
  if (!text.includes("![")) return [];
  const code = codeRanges(text);
  let next = 0;
  const refs: EmbedRef[] = [];
  for (const m of text.matchAll(EMBED)) {
    const start = m.index;
    while (next < code.length && code[next][1] <= start) next++;
    if (isEscaped(text, start) || (next < code.length && code[next][0] <= start)) continue;
    // Inside a table "|" is written as "\|", so a trailing "\" of the path is dropped
    const target = (m[1] ?? m[3] ?? m[4]).trim().replace(/\\$/, "");
    const link = /^https?:\/\//i.test(target) ? target : target.replace(/#.*$/, "").trimEnd();
    refs.push({ link, kind: mediaKind(link), start, end: start + m[0].length, alt: m[2] ?? null });
  }
  return refs;
}

/** Returns the image and video embeds in the text, in the order written. */
export function findMedia(text: string): MediaRef[] {
  return findEmbeds(text).filter((ref): ref is MediaRef => ref.kind !== null);
}

/** The text without the embed syntax. Whitespace around a removed part is collapsed to one space. */
export function stripMedia(text: string, refs: MediaRef[]): string {
  let out = "";
  let at = 0;
  for (const ref of refs) {
    out += text.slice(at, ref.start);
    at = ref.end;
  }
  out += text.slice(at);
  return refs.length ? out.replace(/[ \t]{2,}/g, " ").trim() : text;
}

/** The text of a part of an address (%20 and the like). As it is when it cannot be read. */
export function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The name to show (the last part of the path). */
export function mediaName(link: string): string {
  const path = link.replace(/[?#].*$/, "");
  return decoded(path.slice(path.lastIndexOf("/") + 1));
}
