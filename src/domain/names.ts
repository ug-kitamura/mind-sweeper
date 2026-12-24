/** ファイルの名前の決まり。 */
import { splitIcon } from "./icons";
import { findMedia, stripMedia } from "./media";

/** ファイル名に使えない文字。Obsidian のリンクに書けない文字も避ける。 */
const BAD_CHARS = /[\\/:*?"<>|#^[\]]/g;

/** ファイル名に使えない文字が入っているか。 */
export function hasBadNameChars(name: string): boolean {
  return name.search(BAD_CHARS) >= 0;
}

/** ファイル名に使えない文字を `_` にする。 */
export function replaceBadNameChars(name: string): string {
  return name.replace(BAD_CHARS, "_");
}

/** ファイル名に使えない文字と、制御文字（U+0000〜U+001F）を `_` にする。 */
function safeName(text: string): string {
  return Array.from(replaceBadNameChars(text), (ch) => (ch.charCodeAt(0) < 0x20 ? "_" : ch)).join("");
}

/** フォルダと名前をつないだパス。保管庫の直下（空の文字）なら、名前だけ。 */
export function joinPath(folder: string, name: string): string {
  return folder ? `${folder}/${name}` : name;
}

/** 名前を、拡張子の前と、拡張子（点から後ろ）に分ける。点で始まる名前と、点の無い名前は、全部が前。 */
export function splitExtension(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? { base: name.slice(0, dot), ext: name.slice(dot) } : { base: name, ext: "" };
}

/** 同じ名前があるときに試す、n 番目の名前（「名前 1.png」「名前 2.png」…）。 */
export function numberedName(base: string, ext: string, n: number): string {
  return `${base} ${n}${ext}`;
}

/** 年月日時分秒を続けて書いた文字（20261223125000）。 */
export function timestamp(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}

/**
 * 持ち込んだファイルを保管庫に置くときの名前。リンクに書けない文字は `_` にする。名前が無ければ image.png。
 * クリップボードの画像（名前が image の物。画面写しなど）は、Obsidian と同じ「Pasted image 年月日時分秒」にする。
 */
export function importName(name: string, pasted: boolean, now: Date): { base: string; ext: string } {
  const split = splitExtension(replaceBadNameChars(name || "image.png"));
  if (pasted && /^image$/i.test(split.base)) split.base = "Pasted image " + timestamp(now);
  return split;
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
