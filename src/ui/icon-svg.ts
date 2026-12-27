/**
 * The line drawings for the panel's tools and so on, and the function that puts a drawing on screen.
 * The line shapes come from lucide (https://lucide.dev, ISC license). Colors are set in CSS.
 */

/** Line drawings for tools and so on. */
export const TOOL_SVG = {
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  bold: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>',
  italic: '<path d="M19 4h-9"/><path d="M14 20H5"/><path d="M15 4 9 20"/>',
  highlight:
    '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  /** Collapse the panel (move it to the right). */
  close: '<path d="m9 18 6-6-6-6"/>',
  /** Open the collapsed panel (add an icon). */
  open: '<path d="M13.267 2.08a10 10 0 1 0 8.653 8.653"/><path d="M15 10V9"/><path d="M16 5h6"/><path d="M16.472 15a6 6 0 0 1-8.943 0"/><path d="M19 2v6"/><path d="M9 10V9"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
  /** The edit buttons on a phone or a tablet: edit (a pencil), a child (a branch to the right with a plus), a sibling (a line with a plus below), delete (a bin). */
  edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  addChild: '<rect x="2" y="4" width="9" height="5" rx="1.5"/><path d="M6.5 9v5a2 2 0 0 0 2 2H12"/><path d="M18 12v8"/><path d="M14 16h8"/>',
  addSibling: '<rect x="2" y="3" width="12" height="5" rx="1.5"/><path d="M8 13v8"/><path d="M4 17h8"/>',
  remove: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
};

/** Turns it into the SVG text of a line drawing. */
export function lineIcon(inner: string, className = "mind-sweeper-line-icon"): string {
  return (
    `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`
  );
}

const SVG_NS = "http://www.w3.org/2000/svg";
/** A cache of parsed drawings (SVG text → element), so the same drawing is not parsed again and again. */
const parsedSvg = new Map<string, Element>();

/**
 * Replaces the contents of el with the element built from SVG text (our own drawings). An empty string empties it.
 * Copies an element parsed as SVG, without using innerHTML.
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
