// The messages after a command (a kind changed automatically, a node came out somewhere other than where it was placed).
import type { KindChange } from "../domain/kinds";
import type { NodeKind } from "../domain/tree";
import type { StringKey } from "./i18n";
import type { Translate } from "./ports";

const KIND_NAMES: Record<NodeKind, StringKey> = {
  heading: "kindHeading",
  bullet: "kindBullet",
  ordered: "kindOrdered",
  text: "kindText",
  code: "kindCode",
  quote: "kindQuote",
  table: "kindTable",
  comment: "kindComment",
  rule: "kindRule",
};

const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));

/** The message that kinds changed to fit the place. null if nothing changed. */
export function kindNotice(t: Translate, converted: readonly KindChange[]): string | null {
  if (!converted.length) return null;
  const total = converted.reduce((sum, c) => sum + c.count, 0);
  if (converted.length > 1) return fill(t("kindChangedMixed"), { n: total });
  const { from, to, count } = converted[0];
  const names = { from: t(KIND_NAMES[from]), to: t(KIND_NAMES[to]), n: count };
  return fill(t(count > 1 ? "kindChangedMany" : "kindChanged"), names);
}

/** The message that a rule placed after a heading went into the heading just before. null if none. */
export function ruleNotice(t: Translate, count: number): string | null {
  return count > 0 ? t("ruleMovedInside") : null;
}

/** The message that other nodes changed place. null if none. */
export function othersNotice(t: Translate, count: number): string | null {
  return count > 0 ? fill(t("othersMoved"), { n: count }) : null;
}
