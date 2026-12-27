// Moving a node with a finger: the numbers, and how fast the view scrolls when the finger carries a node to an edge.

/** How far above the finger the label of the carried node is drawn (px), so the finger does not hide it. */
export const LABEL_ABOVE = 20;
/** The label is kept this far inside the edges of the map (px). */
export const LABEL_MARGIN = 6;
/** How many characters of the name of the node under the finger the label shows before cutting it. */
export const LABEL_NAME = 12;
/** The finger is "at an edge" within this distance of it (px). */
export const EDGE = 56;
/** How fast the view scrolls while the finger is at an edge (px per second): slow and constant, so a node is not carried away. */
export const EDGE_SPEED = 260;
/** How long the label takes to go back to its node when it is dropped where it cannot go (ms). */
export const RETURN_MS = 200;

/**
 * The speed of the view (px per second, added to its translation) for a finger at (x, y) carrying a node inside `rect`.
 * At the right edge the map moves left, so that what lies beyond comes in. 0 away from the edges.
 */
export function edgeVelocity(
  x: number,
  y: number,
  rect: { left: number; top: number; right: number; bottom: number },
  edge = EDGE,
  speed = EDGE_SPEED,
): { vx: number; vy: number } {
  const along = (at: number, low: number, high: number) => (at < low + edge ? speed : at > high - edge ? -speed : 0);
  return { vx: along(x, rect.left, rect.right), vy: along(y, rect.top, rect.bottom) };
}
