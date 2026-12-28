/**
 * The icon (emoji) at the start of a node's line: the list, and reading and writing the emoji in the text.
 * The line shapes come from lucide (https://lucide.dev, ISC license). ui/widgets/icon-svg.ts puts them on screen.
 */

export interface NodeIcon {
  /** Used as the string name (i18n) and as the DOM's data-icon. */
  id: IconId;
  /** The emoji written to Markdown (the form with a variation selector). */
  emoji: string;
  /** The inside of the SVG. */
  svg: string;
}

export type IconId =
  | "idea"
  | "star"
  | "heart"
  | "question"
  | "important"
  | "warning"
  | "check"
  | "no"
  | "pencil"
  | "flag"
  | "pin"
  | "magnifier"
  | "good"
  | "thanks"
  | "hot"
  | "smile"
  | "laugh"
  | "meh"
  | "frown"
  | "robot"
  | "person";

const FACE = '<circle cx="12" cy="12" r="10"/><path d="M9 10V9"/><path d="M15 10V9"/>';

/** The order on the panel: three columns, so every three entries are one row, and a row holds one category. */
export const NODE_ICONS: NodeIcon[] = [
  // ---- Highlights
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
    id: "heart",
    emoji: "\u2764\uFE0F",
    svg: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  },
  // ---- Attention
  {
    id: "question",
    emoji: "❓",
    svg: '<path d="M12 15c0-2.48 5-2.99 5-6.5a5 4.5 0 0 0-10 0"/><path d="M12 20h.01"/>',
  },
  // The bare marks, without a circle: closer to the emoji (lucide exclamation-mark and question-mark)
  { id: "important", emoji: "❗", svg: '<path d="M12 15V4"/><path d="M12 20h.01"/>' },
  {
    id: "warning",
    emoji: "⚠️",
    svg: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  },
  // ---- Done, not done, writing
  // A check without a box, so that it is not mistaken for the box of a task item (- [x])
  { id: "check", emoji: "\u2714\uFE0F", svg: '<path d="M20 6 9 17l-5-5"/>' },
  { id: "no", emoji: "❌", svg: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>' },
  {
    id: "pencil",
    emoji: "\u270F\uFE0F",
    svg: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  },
  // ---- Places to come back to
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
  // A node icon, not the search feature (the same shape as TOOL_SVG.search in ui/widgets/icon-svg.ts)
  { id: "magnifier", emoji: "🔍", svg: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>' },
  // ---- Reactions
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
    id: "hot",
    emoji: "🔥",
    svg: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
  },
  // ---- Faces
  { id: "smile", emoji: "🙂", svg: FACE + '<path d="M16.472 15a6 6 0 0 1-8.943 0"/>' },
  {
    id: "laugh",
    emoji: "😃",
    svg: FACE + '<path d="M7.084 14.302a5.12 5.12 0 0 0 9.833 0 .24.24 0 0 0-.235-.302H7.32a.24.24 0 0 0-.235.302"/>',
  },
  { id: "meh", emoji: "😐", svg: FACE + '<path d="M8 16h8"/>' },
  // ---- The last face, the robot and the person
  { id: "frown", emoji: "😞", svg: FACE + '<path d="M9 16a5 5 0 0 1 6 0"/>' },
  {
    id: "robot",
    emoji: "🤖",
    svg: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  },
  {
    id: "person",
    emoji: "👤",
    svg: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  },
];

const VS16 = "\uFE0F";
const bare = (emoji: string): string => emoji.replace(VS16, "");
const BY_EMOJI = new Map(NODE_ICONS.map((icon) => [bare(icon.emoji), icon]));
const BY_ID = new Map(NODE_ICONS.map((icon) => [icon.id as string, icon]));

export function iconById(id: string): NodeIcon | null {
  return BY_ID.get(id) ?? null;
}

/**
 * Splits the text into the leading icon and the rest.
 * A leading icon is one of the known emoji at the start of the text, followed by a space or the end of the line. The variation selector is optional.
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

/** Toggles the leading icon: removes it when it is the same, replaces a different one, adds it when there is none. */
export function toggleIcon(text: string, id: string): string {
  const icon = iconById(id);
  if (!icon) return text;
  const now = splitIcon(text);
  if (now.icon === icon) return now.rest;
  return now.rest ? icon.emoji + " " + now.rest : icon.emoji;
}

/** Whether the line starts with that icon. */
export function hasIcon(text: string, id: string): boolean {
  return splitIcon(text).icon?.id === id;
}
