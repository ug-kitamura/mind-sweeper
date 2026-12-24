// 入力欄の道具。日本語入力の見分け、入力欄の「元に戻す」に残る書き換え、文字数で数えた範囲。
// keyCode と execCommand を使うのは、このファイルだけ（Lint の警告を、わざと残している 3 件）。

/**
 * 日本語入力の変換中のキーか。isComposing だけでは、変換を確定する Enter を取りこぼす環境があるので、keyCode の 229 も見る。
 */
export function isImeKey(e: KeyboardEvent): boolean {
  // keyCode は非推奨だが、変換中を見分ける手がかりが、ほかに無い（Lint の警告を、わざと残している）
  return e.isComposing || e.keyCode === 229;
}

/**
 * フォーカスのある入力欄の、選んでいる範囲を text に置き換える。入力欄の「元に戻す」に残る。できなければ false。
 */
export function execInsert(doc: Document, text: string): boolean {
  // execCommand は非推奨だが、入力欄の「元に戻す」に残して書き換える API が、ほかに無い（Lint の警告を、わざと残している）
  return doc.execCommand("insertText", false, text);
}

/** フォーカスのある入力欄の、選んでいる範囲を消す。入力欄の「元に戻す」に残る。できなければ false。 */
export function execDelete(doc: Document): boolean {
  // execCommand は非推奨だが、入力欄の「元に戻す」に残して書き換える API が、ほかに無い（Lint の警告を、わざと残している）
  return doc.execCommand("delete");
}

/** 入力欄の右クリックで、選んでいる範囲を変えない。 */
export function keepRangeOnRightPress(e: MouseEvent): void {
  if (e.button === 2) e.preventDefault();
}

/** 複数行の入力欄の start から end までを、text に置き換える。 */
export function insertText(area: HTMLTextAreaElement, start: number, end: number, text: string): void {
  area.setSelectionRange(start, end);
  // execCommand は入力欄の Undo 履歴に残る。使えない環境では直接書き換える
  const doc = area.ownerDocument;
  const ok = text === "" ? start === end || execDelete(doc) : execInsert(doc, text);
  if (!ok) {
    area.setRangeText(text, start, end, "end");
  }
}

/** Tab / Shift+Tab で、選択している行を 2 文字ずつ字下げ・字上げする。 */
export function indentLines(area: HTMLTextAreaElement, outdent: boolean): void {
  const { selectionStart, selectionEnd, value } = area;
  const start = value.lastIndexOf("\n", selectionStart - 1) + 1;
  let end = value.indexOf("\n", selectionEnd);
  if (end < 0) end = value.length;
  const lines = value.slice(start, end).split("\n");
  let firstDelta = 0;
  let total = 0;
  const changed = lines.map((line, i) => {
    let next: string;
    if (outdent) next = line.replace(/^( {1,2}|\t)/, "");
    else next = "  " + line;
    const delta = next.length - line.length;
    if (i === 0) firstDelta = delta;
    total += delta;
    return next;
  });
  insertText(area, start, end, changed.join("\n"));
  area.setSelectionRange(
    Math.max(start, selectionStart + firstDelta),
    Math.max(start, selectionEnd + total),
  );
}

/** 入力欄のカーソルの位置（文字の先頭から数えた文字数）。範囲を選んでいるときや、欄の外にあるときは -1。 */
export function caretOffset(win: Window, field: HTMLElement): number {
  const selection = win.getSelection();
  const at = selection?.focusNode;
  if (!selection || !at || !selection.isCollapsed || !field.contains(at)) return -1;
  const range = field.ownerDocument.createRange();
  range.selectNodeContents(field);
  range.setEnd(at, selection.focusOffset);
  return range.toString().length;
}

/** 入力欄の start 文字目から end 文字目までの範囲。 */
export function rangeAt(field: HTMLElement, start: number, end: number): Range {
  const doc = field.ownerDocument;
  const range = doc.createRange();
  range.selectNodeContents(field);
  const texts = doc.createTreeWalker(field, 4 /* NodeFilter.SHOW_TEXT */);
  let seen = 0;
  let startSet = false;
  for (let n = texts.nextNode(); n; n = texts.nextNode()) {
    const length = (n.nodeValue ?? "").length;
    if (!startSet && start <= seen + length) {
      range.setStart(n, start - seen);
      startSet = true;
    }
    if (end <= seen + length) {
      range.setEnd(n, end - seen);
      break;
    }
    seen += length;
  }
  return range;
}
