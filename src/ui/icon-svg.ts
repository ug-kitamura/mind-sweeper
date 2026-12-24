/**
 * パネルの道具などの線画と、線画を画面に入れる関数。
 * 線画の形は lucide（https://lucide.dev、ISC ライセンス）のもの。色は CSS で付ける。
 */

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
export function lineIcon(inner: string, className = "mind-sweeper-line-icon"): string {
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
