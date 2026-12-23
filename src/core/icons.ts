/**
 * ノードの行頭のアイコン（絵文字）と、パネルの道具の線画。
 * 線画の形は lucide（https://lucide.dev、ISC ライセンス）のもの。色は CSS で付ける。
 */

export interface NodeIcon {
  /** 文言の名前（i18n）と、DOM の data-icon に使う。 */
  id: IconId;
  /** Markdown に書く絵文字（異体字セレクタつきの形）。 */
  emoji: string;
  /** SVG の中身。 */
  svg: string;
}

export type IconId =
  | "idea"
  | "star"
  | "important"
  | "question"
  | "warning"
  | "check"
  | "no"
  | "good"
  | "thanks"
  | "heart"
  | "hot"
  | "flag"
  | "pin"
  | "smile"
  | "laugh"
  | "meh"
  | "frown"
  | "robot";

const FACE = '<circle cx="12" cy="12" r="10"/><path d="M9 10V9"/><path d="M15 10V9"/>';

/** パネルに並べる順。 */
export const NODE_ICONS: NodeIcon[] = [
  {
    id: "idea",
    emoji: "💡",
    svg: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  },
  {
    id: "star",
    emoji: "⭐",
    svg: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  },
  {
    id: "important",
    emoji: "❗",
    svg: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  },
  {
    id: "question",
    emoji: "❓",
    svg: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
  },
  {
    id: "warning",
    emoji: "⚠️",
    svg: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  },
  // チェックつきの項目（- [x]）の四角と紛れないよう、囲みの無いチェックにする
  { id: "check", emoji: "\u2714\uFE0F", svg: '<path d="M20 6 9 17l-5-5"/>' },
  { id: "no", emoji: "❌", svg: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>' },
  {
    id: "good",
    emoji: "👍",
    svg: '<path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88"/><path d="M7 10v12"/>',
  },
  {
    id: "thanks",
    emoji: "🙏",
    svg: '<path d="M12 14V4a2 2 0 0 0-4 0v3c0 1.5-1 3-1 4v1c0 1-.667 1.667-1 2l-3.5 3.5"/><path d="M12 4a2 2 0 0 1 4 0v3c0 1.5 1 3 1 4v1c0 1 .667 1.667 1 2l3.5 3.5"/><path d="m17.5 21.5-4.328-4.328A4 4 0 0 1 12 14.343a4 4 0 0 1-1.172 2.829L6.5 21.5"/><path d="m2 17 5 5"/><path d="m22 17-5 5"/>',
  },
  {
    id: "heart",
    emoji: "\u2764\uFE0F",
    svg: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  },
  {
    id: "hot",
    emoji: "🔥",
    svg: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
  },
  {
    id: "robot",
    emoji: "🤖",
    svg: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  },
  { id: "smile", emoji: "🙂", svg: FACE + '<path d="M16.472 15a6 6 0 0 1-8.943 0"/>' },
  {
    id: "laugh",
    emoji: "😃",
    svg: FACE + '<path d="M7.084 14.302a5.12 5.12 0 0 0 9.833 0 .24.24 0 0 0-.235-.302H7.32a.24.24 0 0 0-.235.302"/>',
  },
  { id: "meh", emoji: "😐", svg: FACE + '<path d="M8 16h8"/>' },
  { id: "frown", emoji: "😞", svg: FACE + '<path d="M9 16a5 5 0 0 1 6 0"/>' },
  {
    id: "flag",
    emoji: "🚩",
    svg: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  },
  {
    id: "pin",
    emoji: "📌",
    svg: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  },
];

/** 道具などの線画。 */
export const TOOL_SVG = {
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  bold: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>',
  italic: '<path d="M19 4h-9"/><path d="M14 20H5"/><path d="M15 4 9 20"/>',
  highlight:
    '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  /** パネルをたたむ（右へ寄せる）。 */
  close: '<path d="m9 18 6-6-6-6"/>',
  /** たたんだパネルを開く（アイコンを足す）。 */
  open: '<path d="M13.267 2.08a10 10 0 1 0 8.653 8.653"/><path d="M15 10V9"/><path d="M16 5h6"/><path d="M16.472 15a6 6 0 0 1-8.943 0"/><path d="M19 2v6"/><path d="M9 10V9"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
};

/** 線画の SVG の文字にする。 */
export function lineIcon(inner: string, className = "hmm-line-icon"): string {
  return (
    `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`
  );
}

const SVG_NS = "http://www.w3.org/2000/svg";
/** 読み込んだ線画の控え（SVG の文字 → 要素）。同じ線画を何度も読み直さない。 */
const parsedSvg = new Map<string, Element>();

/**
 * el の中身を、SVG の文字（自前の線画）から作った要素に置き換える。空の文字なら、空にする。
 * innerHTML を使わず、SVG として読んだ要素を写す。
 */
export function setSvg(el: Element, markup: string): void {
  if (!markup) return void el.replaceChildren();
  let parsed = parsedSvg.get(markup);
  if (!parsed) {
    const source = markup.includes("xmlns=") ? markup : markup.replace("<svg ", `<svg xmlns="${SVG_NS}" `);
    const Parser = el.ownerDocument.defaultView?.DOMParser ?? DOMParser;
    parsed = new Parser().parseFromString(source, "image/svg+xml").documentElement;
    parsedSvg.set(markup, parsed);
  }
  el.replaceChildren(el.ownerDocument.importNode(parsed, true));
}

const VS16 = "\uFE0F";
const bare = (emoji: string): string => emoji.replace(VS16, "");
const BY_EMOJI = new Map(NODE_ICONS.map((icon) => [bare(icon.emoji), icon]));
const BY_ID = new Map(NODE_ICONS.map((icon) => [icon.id as string, icon]));

export function iconById(id: string): NodeIcon | null {
  return BY_ID.get(id) ?? null;
}

/**
 * 文字の行頭のアイコンと、残りの文字に分ける。
 * 行頭のアイコンは、文字の先頭が決まった絵文字で、その直後が空白か行末のもの。異体字セレクタの有無は問わない。
 */
export function splitIcon(text: string): { icon: NodeIcon | null; rest: string } {
  const first = String.fromCodePoint(text.codePointAt(0) ?? 0);
  const icon = text ? BY_EMOJI.get(first) : undefined;
  if (!icon) return { icon: null, rest: text };
  let at = first.length;
  if (text[at] === VS16) at++;
  const next = text[at];
  if (next !== undefined && !/\s/.test(next)) return { icon: null, rest: text };
  return { icon, rest: text.slice(at).replace(/^\s+/, "") };
}

/** 行頭のアイコンを切り替える。同じアイコンがあれば外し、別のアイコンがあれば入れ替え、無ければ付ける。 */
export function toggleIcon(text: string, id: string): string {
  const icon = iconById(id);
  if (!icon) return text;
  const now = splitIcon(text);
  if (now.icon === icon) return now.rest;
  return now.rest ? icon.emoji + " " + now.rest : icon.emoji;
}

/** 行頭にそのアイコンが付いているか。 */
export function hasIcon(text: string, id: string): boolean {
  return splitIcon(text).icon?.id === id;
}
