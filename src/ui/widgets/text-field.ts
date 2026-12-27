// Input field helpers: recognizing IME input, rewrites that stay in the field's undo history, and ranges counted in characters.
// Only this file uses keyCode and execCommand (the 3 lint warnings left on purpose).

/**
 * Whether the key belongs to an IME composition. isComposing alone misses the confirming Enter in some environments, so keyCode 229 is checked too.
 */
export function isImeKey(e: KeyboardEvent): boolean {
  // keyCode is deprecated, but there is no other clue for recognizing composition (the lint warning is left on purpose)
  return e.isComposing || e.keyCode === 229;
}

/**
 * Replaces the selected range of the focused input field with text. It stays in the field's undo history. false if it cannot.
 */
export function execInsert(doc: Document, text: string): boolean {
  // execCommand is deprecated, but there is no other API that rewrites while staying in the field's undo history (the lint warning is left on purpose)
  return doc.execCommand("insertText", false, text);
}

/** Deletes the selected range of the focused input field. It stays in the field's undo history. false if it cannot. */
export function execDelete(doc: Document): boolean {
  // execCommand is deprecated, but there is no other API that rewrites while staying in the field's undo history (the lint warning is left on purpose)
  return doc.execCommand("delete");
}

/** Keeps a right-click on the input field from changing the selected range. */
export function keepRangeOnRightPress(e: MouseEvent): void {
  if (e.button === 2) e.preventDefault();
}

/** Replaces from start to end of a multi-line input field with text. */
export function insertText(area: HTMLTextAreaElement, start: number, end: number, text: string): void {
  area.setSelectionRange(start, end);
  // execCommand stays in the field's undo history. Where it is unavailable, rewrite directly
  const doc = area.ownerDocument;
  const ok = text === "" ? start === end || execDelete(doc) : execInsert(doc, text);
  if (!ok) {
    area.setRangeText(text, start, end, "end");
  }
}

/** Tab / Shift+Tab indents or outdents the selected lines by 2 characters. */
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

/** The caret position of the input field (in characters from the start of the text). -1 when a range is selected or it is outside the field. */
export function caretOffset(win: Window, field: HTMLElement): number {
  const selection = win.getSelection();
  const at = selection?.focusNode;
  if (!selection || !at || !selection.isCollapsed || !field.contains(at)) return -1;
  const range = field.ownerDocument.createRange();
  range.selectNodeContents(field);
  range.setEnd(at, selection.focusOffset);
  return range.toString().length;
}

/** The range from character start to character end of the input field. */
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
