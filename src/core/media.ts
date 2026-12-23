/** ノードの文字の中の、画像と動画の埋め込み。 */

/** image は止まった絵、motion は gif（動く絵）、video は動画。 */
export type MediaKind = "image" | "motion" | "video";

export interface MediaRef {
  /** 埋め込みの先（保管庫の中のパスや名前、または http(s) の URL）。 */
  link: string;
  kind: MediaKind;
  /** 文字の中での、埋め込みの記法の範囲。 */
  start: number;
  end: number;
}

const KINDS: Record<string, MediaKind> = {
  png: "image", jpg: "image", jpeg: "image", webp: "image", svg: "image", bmp: "image", avif: "image",
  gif: "motion",
  mp4: "video", webm: "video", mov: "video", m4v: "video", ogv: "video",
};

/** リンクの拡張子から種類を決める。画像でも動画でもなければ null。 */
export function mediaKind(link: string): MediaKind | null {
  const path = /^https?:\/\//i.test(link) ? link.replace(/[?#].*$/, "") : link;
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1].toLowerCase();
  return (ext && KINDS[ext]) || null;
}

/**
 * 文字の中の、画像と動画の埋め込みを、書いた順に返す。
 * 読むのは、Obsidian の埋め込み（![[パス]]、![[パス|幅]]）と、Markdown の画像（![文字](パス)、![文字](<パス> "題")）。
 * 行内のコード（`…`）の中の物は読まない。
 */
export function findMedia(text: string): MediaRef[] {
  if (!text.includes("![")) return [];
  const code: [number, number][] = [];
  for (const m of text.matchAll(/(`+)[^`]*?\1/g)) code.push([m.index, m.index + m[0].length]);
  const refs: MediaRef[] = [];
  const pattern = /!\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]|!\[[^\]\n]*\]\((?:<([^>\n]+)>|([^)\s]+))(?:\s+"[^"\n]*")?\)/g;
  for (const m of text.matchAll(pattern)) {
    // 表の中では「|」を「\|」と書くので、パスの末尾の「\」は除く
    const link = (m[1] ?? m[2] ?? m[3]).trim().replace(/\\$/, "");
    const kind = mediaKind(link);
    const start = m.index;
    if (!kind || code.some(([a, b]) => start >= a && start < b)) continue;
    refs.push({ link, kind, start, end: start + m[0].length });
  }
  return refs;
}

/** 埋め込みの記法を除いた文字。除いた所の前後の空白は 1 つにまとめる。 */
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

/** 見せるときの名前（パスの最後の部分）。 */
export function mediaName(link: string): string {
  const path = link.replace(/[?#].*$/, "");
  let name = path.slice(path.lastIndexOf("/") + 1);
  try {
    name = decodeURIComponent(name);
  } catch {
    // そのまま見せる
  }
  return name;
}
