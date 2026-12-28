// Small screen helpers shared by the parts.

export const SVG_NS = "http://www.w3.org/2000/svg";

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
