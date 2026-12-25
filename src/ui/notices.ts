// 命令のあとの知らせの文（種類が自動で変わった、置いた所と違う場所にノードが出た）。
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

/** 置いた場所に合わせて種類が変わった事の知らせ。変わっていなければ null。 */
export function kindNotice(t: Translate, converted: readonly KindChange[]): string | null {
  if (!converted.length) return null;
  const total = converted.reduce((sum, c) => sum + c.count, 0);
  if (converted.length > 1) return fill(t("kindChangedMixed"), { n: total });
  const { from, to, count } = converted[0];
  const names = { from: t(KIND_NAMES[from]), to: t(KIND_NAMES[to]), n: count };
  return fill(t(count > 1 ? "kindChangedMany" : "kindChanged"), names);
}

/** 見出しの後ろに置いた区切り線が、すぐ前の見出しの中へ入った事の知らせ。無ければ null。 */
export function ruleNotice(t: Translate, count: number): string | null {
  return count > 0 ? t("ruleMovedInside") : null;
}

/** そのほかで、ノードの場所が変わった事の知らせ。無ければ null。 */
export function othersNotice(t: Translate, count: number): string | null {
  return count > 0 ? fill(t("othersMoved"), { n: count }) : null;
}
