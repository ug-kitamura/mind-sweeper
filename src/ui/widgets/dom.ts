// Small screen helpers shared by the parts.

/** The attribute that tells Obsidian's mobile app not to start its own swipes (sidebars, back and forward) from inside the element. */
export const IGNORE_SWIPE = "data-ignore-swipe";

/** Rounds to 2 decimal places (numbers written into SVG and CSS). */
export const r = (n: number): number => Math.round(n * 100) / 100;

/** The files (of any kind) in a clipboard or drop. Folders are skipped. */
export function carriedFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const items = Array.from(data.items).filter((item) => item.kind === "file");
  if (!items.length) return Array.from(data.files);
  const files: File[] = [];
  for (const item of items) {
    // A folder's contents cannot be read, so it is not accepted
    if (item.webkitGetAsEntry()?.isDirectory) continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return files;
}

/**
 * Puts elements where marks stand in the texts of el. `mark` is a global pattern with a number as its first group; `fill` gives, for that
 * number, what makes the element at the end of a node, or null when the mark is to stay as it is.
 */
export function replaceMarks(el: HTMLElement, mark: RegExp, fill: (n: number) => ((parent: HTMLElement) => void) | null): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if ((n.nodeValue ?? "").search(mark) >= 0) texts.push(n as Text);
  }
  for (const text of texts) {
    const value = text.nodeValue ?? "";
    // Stands where the text was while it is filled, and gives way to what is in it
    const holder = (text.parentElement ?? el).createSpan();
    text.replaceWith(holder);
    let at = 0;
    for (const m of value.matchAll(mark)) {
      const make = fill(Number(m[1]));
      if (!make) continue;
      holder.append(value.slice(at, m.index));
      make(holder);
      at = m.index + m[0].length;
    }
    holder.append(value.slice(at));
    holder.replaceWith(...Array.from(holder.childNodes));
  }
}

/** Takes an element out of a text, and with it the line that would be left empty: its line break, or the paragraph that held nothing else. */
export function takeOut(el: HTMLElement): void {
  const near = (way: "previousSibling" | "nextSibling"): Node | null => {
    let at = el[way];
    while (at && at.nodeType === 3 && !at.nodeValue?.trim()) at = at[way];
    return at;
  };
  const breaks = (at: Node | null): at is ChildNode => at?.nodeName === "BR";
  const before = near("previousSibling");
  const after = near("nextSibling");
  const parent = el.parentElement;
  el.remove();
  if ((!before || breaks(before)) && breaks(after)) after.remove();
  else if (breaks(before) && !after) before.remove();
  else if (!before && !after && parent?.nodeName === "P") parent.remove();
}

/**
 * Keeps actions on parts laid over the map (the panel, the search bar) from moving the map or changing the selection.
 * When keepFocus is true, pressing does not move focus (the range selected in the input field being edited is kept).
 */
export function shield(el: HTMLElement, keepFocus: boolean): void {
  const stop = (e: Event) => e.stopPropagation();
  for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "dblclick", "copy", "cut", "paste"]) {
    el.addEventListener(type, stop);
  }
  el.addEventListener("contextmenu", (e) => {
    e.stopPropagation();
    e.preventDefault();
  });
  if (keepFocus) el.addEventListener("mousedown", (e) => e.preventDefault());
}
