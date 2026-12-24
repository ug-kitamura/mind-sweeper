/** ファイルの名前の決まり。 */
import { splitIcon } from "./icons";
import { findMedia, stripMedia } from "./media";

/** ファイル名に使えない文字。Obsidian のリンクに書けない文字も避ける。 */
const BAD_CHARS = /[\\/:*?"<>|#^[\]]/g;
/** ファイル名に使えない文字と、制御文字（U+0000〜U+001F）を `_` にする。 */
function safeName(text: string): string {
  return Array.from(text.replace(BAD_CHARS, "_"), (ch) => (ch.charCodeAt(0) < 0x20 ? "_" : ch)).join("");
}
const NAME_LIMIT = 40;

/**
 * エクスポートするファイルの名前（拡張子なし）。全体はノートの名前、枝は「ノートの名前 - ノードの文字」。
 * ノードの文字からは、アイコン、埋め込み、書式の記号を除く。
 */
export function exportName(note: string, nodeText: string | null): string {
  const base = safeName(note).trim() || "mindmap";
  if (nodeText === null) return base;
  const rest = splitIcon(nodeText.split("\n")[0]).rest;
  const plain = stripMedia(rest, findMedia(rest))
    // 引用・表・コードの先頭の記号
    .replace(/^[>|`~\s]+/, "")
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|==|~~|`)/g, "")
    .replace(/\*([^*\s][^*]*)\*/g, "$1");
  const text = safeName(plain).replace(/\s+/g, " ").trim();
  const short = Array.from(text).slice(0, NAME_LIMIT).join("").trim();
  return short ? `${base} - ${short}` : base;
}
