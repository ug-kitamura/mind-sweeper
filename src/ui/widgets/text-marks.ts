// Rectangles of color behind stretches of text, for where the browser does not paint a CSS highlight (see `drawsTextMarks` in rules/device.ts).
// The rendered text is not touched: the rectangles are children of `holder`, in its own coordinates, so they move and scale with it.

const MARK_CLASS = "mind-sweeper-text-mark";
const HOLDER_CLASS = "mind-sweeper-has-text-marks";

/** Removes every rectangle under `root`. */
export function clearTextMarks(root: ParentNode): void {
  root.querySelectorAll("." + MARK_CLASS).forEach((mark) => mark.remove());
  root.querySelectorAll("." + HOLDER_CLASS).forEach((holder) => holder.classList.remove(HOLDER_CLASS));
}

/**
 * Draws one rectangle for each line box of the ranges. `holder` must be positioned; `clip` is the box of the text inside it, and what
 * falls outside (text cut off at a height) is not drawn.
 */
export function drawTextMarks(holder: HTMLElement, clip: HTMLElement, ranges: readonly Range[]): void {
  const base = holder.getBoundingClientRect();
  if (!holder.offsetWidth || !base.width) return;
  const zoom = base.width / holder.offsetWidth;
  const box = clip.getBoundingClientRect();
  for (const range of ranges) {
    for (const rect of Array.from(range.getClientRects())) {
      const left = Math.max(rect.left, box.left);
      const top = Math.max(rect.top, box.top);
      const right = Math.min(rect.right, box.right);
      const bottom = Math.min(rect.bottom, box.bottom);
      if (right - left < 0.5 || bottom - top < 0.5) continue;
      const mark = holder.ownerDocument.createElement("div");
      mark.className = MARK_CLASS;
      mark.style.left = `${(left - base.left) / zoom - holder.clientLeft}px`;
      mark.style.top = `${(top - base.top) / zoom - holder.clientTop}px`;
      mark.style.width = `${(right - left) / zoom}px`;
      mark.style.height = `${(bottom - top) / zoom}px`;
      holder.appendChild(mark);
      holder.classList.add(HOLDER_CLASS);
    }
  }
}
