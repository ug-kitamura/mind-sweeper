import { EMPTY_TEXT, LineInfo, normalizeTitle, parseLine } from "../domain/markdown";
import { MapNode } from "../domain/tree";

/** 1 行の入力を、ノードにどう反映するかの判断。 */
export interface LinePlan {
  /** 記号として読まず、文字だけを直す（文のノードの中身が別の記法に読めるとき）。 */
  literal: boolean;
  /** 入力した行を読んだ結果。 */
  line: LineInfo;
  /** ノードに入れる文字。 */
  text: string;
  /** ファイルに残せる中身があるか。 */
  filled: boolean;
  /** 文字か記号が、入力の前から変わったか。 */
  changed: boolean;
}

/**
 * 入力した 1 行を読み、ノードへの反映を決める。
 * shown は入力を始めたときに見せた行（記号つき）、explicit は Enter か Tab で確定したか、isDraft は足したばかりのノードか。
 */
export function planLine(
  node: Pick<MapNode, "kind" | "text">,
  shown: string,
  input: string,
  explicit: boolean,
  isDraft: boolean,
): LinePlan {
  const before = parseLine(shown);
  const line = parseLine(input);
  // 文のノードの中身が別の記法に読める（リストの中の「# 」など）ときは、記号として扱わず文字だけを直す
  const literal = !isDraft && before.kind !== node.kind;
  // 文は空の行として残せないので、空のまま Enter か Tab で確定した文は、仮の文字「...」にする
  if (explicit && !literal && line.kind === "text" && line.text === "") line.text = EMPTY_TEXT;
  const text = literal ? normalizeTitle(input, "text") || (explicit ? EMPTY_TEXT : "") : line.text;
  // 記号だけの行（「- 」「# 」）は、文字が空でもファイルに残せる。空のノードは、Enter か Tab で確定したときだけ作る
  const filled = text !== "" || (explicit && !literal);
  const changed =
    text !== node.text ||
    (!literal &&
      (line.kind !== before.kind ||
        line.level !== before.level ||
        line.marker !== before.marker ||
        line.checked !== before.checked));
  return { literal, line, text, filled, changed };
}
