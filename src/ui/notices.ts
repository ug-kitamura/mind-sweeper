// 命令のあとの知らせの文（種類が自動で変わった、区切り線の置き場所が変わった）。
import type { KindChange } from "../domain/kinds";
import type { RulePlace } from "../domain/placement";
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

const RULE_NOTICES: Record<RulePlace, StringKey> = {
  beforeHeading: "ruleMovedBeforeHeading",
  top: "ruleMovedTop",
};

/** 区切り線が、置いた所と違う場所に出た事の知らせ（出た場所ごとに 1 つ）。無ければ空。 */
export function ruleNotices(t: Translate, moved: readonly RulePlace[]): string[] {
  return [...new Set(moved)].map((place) => t(RULE_NOTICES[place]));
}

/** 区切り線の決まりのほかで、ノードの場所が変わった事の知らせ。無ければ null。 */
export function othersNotice(t: Translate, count: number): string | null {
  return count > 0 ? fill(t("othersMoved"), { n: count }) : null;
}
