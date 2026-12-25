/** Image and video embeds in a node's text. */

/** image is a still picture, motion is a gif (a moving picture), video is a video. */
export type MediaKind = "image" | "motion" | "video";

export interface MediaRef {
  /** The target of the embed (a path or name in the vault, or an http(s) URL). */
  link: string;
  kind: MediaKind;
  /** The range of the embed syntax in the text. */
  start: number;
  end: number;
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
 * Returns the image and video embeds in the text, in the order written.
 * Reads Obsidian embeds (![[path]], ![[path|width]]) and Markdown images (![text](path), ![text](<path> "title")).
 * Those inside inline code (`…`) are not read.
 */
export function findMedia(text: string): MediaRef[] {
  if (!text.includes("![")) return [];
  const code: [number, number][] = [];
  for (const m of text.matchAll(/(`+)[^`]*?\1/g)) code.push([m.index, m.index + m[0].length]);
  const refs: MediaRef[] = [];
  const pattern = /!\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]|!\[[^\]\n]*\]\((?:<([^>\n]+)>|([^)\s]+))(?:\s+"[^"\n]*")?\)/g;
  for (const m of text.matchAll(pattern)) {
    // Inside a table "|" is written as "\|", so a trailing "\" of the path is dropped
    const link = (m[1] ?? m[2] ?? m[3]).trim().replace(/\\$/, "");
    const kind = mediaKind(link);
    const start = m.index;
    if (!kind || code.some(([a, b]) => start >= a && start < b)) continue;
    refs.push({ link, kind, start, end: start + m[0].length });
  }
  return refs;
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

/** The name to show (the last part of the path). */
export function mediaName(link: string): string {
  const path = link.replace(/[?#].*$/, "");
  let name = path.slice(path.lastIndexOf("/") + 1);
  try {
    name = decodeURIComponent(name);
  } catch {
    // Shown as it is
  }
  return name;
}
