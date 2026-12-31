/** Image and video embeds in a node's text. */

/** image is a still picture, motion is a gif (a moving picture), video is a video file, youtube is a video at YouTube. */
export type MediaKind = "image" | "motion" | "video" | "youtube";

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

/** A video at YouTube: its id, and where it starts (seconds; 0 when the address does not say). */
export interface YouTubeVideo {
  id: string;
  start: number;
}

const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"];
/** The scheme, the host, the path, the query and what follows "#". (`URL` belongs to the screen, which this layer does not use.) */
const ADDRESS = /^https?:\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i;
/** The id goes into other addresses, so nothing but these characters may be in it. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
/** Words that stand where an id would, with the length of one: the players of a playlist and of a channel. */
const NOT_IDS = ["videoseries", "live_stream"];

/** Reads the address of a YouTube video. null for any other address, also a channel or a playlist at YouTube. */
export function youtubeVideo(link: string): YouTubeVideo | null {
  const address = ADDRESS.exec(link);
  if (!address) return null;
  const host = address[1].toLowerCase();
  const path = address[2].replace(/\/$/, "");
  const values = [...(address[3] ?? "").split("&"), ...(address[4] ?? "").split("&")];
  const value = (...names: string[]) => values.find((v) => names.some((name) => v.startsWith(name + "=")))?.replace(/^[^=]*=/, "");
  let id: string | undefined;
  if (host === "youtu.be") id = path.slice(1);
  else if (YOUTUBE_HOSTS.includes(host)) id = path === "/watch" ? value("v") : /^\/(?:shorts|live|embed)\/([^/]*)$/.exec(path)?.[1];
  if (!id || !YOUTUBE_ID.test(id) || NOT_IDS.includes(id)) return null;
  // 90, 90s, 1m30s, 1h2m3s
  const time = /^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(value("t", "start") ?? "");
  const [hours, minutes, seconds] = [1, 2, 3].map((i) => Number(time?.[i] ?? 0));
  return { id, start: hours * 3600 + minutes * 60 + seconds };
}

/** Decides the kind from the address (a YouTube video) or the link's extension. null if it is neither an image nor a video. */
export function mediaKind(link: string): MediaKind | null {
  if (youtubeVideo(link)) return "youtube";
  const path = /^https?:\/\//i.test(link) ? link.replace(/[?#].*$/, "") : link;
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1].toLowerCase();
  return (ext && KINDS[ext]) || null;
}

/** What stands between "[" and "]" in the form [text](target): it may hold a pair of brackets. */
export const LINK_TEXT = String.raw`(?:\\.|[^\\[\]\n]|\[[^[\]\n]*\])*`;
/**
 * What follows it: (target) or (<target> "title"), with the target as the group angled or plain. The target may hold a pair of parentheses,
 * and only the white space of Markdown ends it (\s is also the full-width space of a file name).
 */
export const LINK_TARGET = String.raw`\([ \t\r\n]*(?:<(?<angled>[^<>\n]+)>|(?<plain>(?:[^() \t\r\n]|\([^() \t\r\n]*\))+))(?:[ \t\r\n]+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?[ \t\r\n]*\)`;
/**
 * The only pattern for embeds: ![[target]], ![[target|text]], ![text](target), ![text](<target> "title").
 * Between [[ and ]] a single bracket may stand.
 */
const EMBED = new RegExp(
  String.raw`!\[\[((?:[^[\]|\n]|\[(?!\[)|\](?!\]))+)(?:\|(?:[^[\]\n]|\[(?!\[)|\](?!\]))*)?\]\]|!\[(${LINK_TEXT})\]${LINK_TARGET}`,
  "g",
);

/** Whether the character at that place has an odd number of backslashes before it. */
export function isEscaped(text: string, at: number): boolean {
  let from = at;
  while (text[from - 1] === "\\") from--;
  return (at - from) % 2 === 1;
}

/** The ranges of inline code: from a run of backticks to the next run of the same length. An escaped backtick starts none. */
export function codeRanges(text: string): [number, number][] {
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
    const target = (m[1] ?? m.groups?.angled ?? m.groups?.plain ?? "").trim().replace(/\\$/, "");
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
