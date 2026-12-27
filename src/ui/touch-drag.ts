// Moving a node with a finger: the numbers, and how fast the view scrolls when the finger carries a node to an edge.

/** How far above the finger the label of the carried node is drawn (px), so the finger does not hide it. */
export const LABEL_ABOVE = 20;
/** How far to the left of the finger the middle of the label is (px): the hand comes from the lower right and hides less of it. */
export const LABEL_LEFT = 24;
/** The label is kept this far inside the edges of the map (px). */
export const LABEL_MARGIN = 6;
/** The label chooses no place until the finger has gone this far from where the drag began (px), so a finger that only slipped moves nothing. */
export const LABEL_START = 24;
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

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The node that the label carried by a finger lies on, and which half of it. The label is what the eye follows (the finger hides
 * what is under it), so the label chooses the place, not the finger: a node whose frame the label's frame overlaps takes the drop.
 * The label reaches to the right of its left edge, so when that edge is in the right half of the node only the right half is
 * covered ("child"), and otherwise the left half is ("before"). Of several nodes under the label, the one at its left end
 * (nearest to the middle of its left edge) is chosen. null when the label lies on no node.
 */
export function labelHit<T>(label: Box, nodes: Iterable<readonly [T, Box]>): { on: T; zone: "child" | "before" } | null {
  const ax = label.left;
  const ay = (label.top + label.bottom) / 2;
  let best: { on: T; zone: "child" | "before" } | null = null;
  let nearest = Infinity;
  for (const [on, box] of nodes) {
    if (box.right <= box.left || box.right <= label.left || box.left >= label.right || box.bottom <= label.top || box.top >= label.bottom) continue;
    const distance = Math.hypot(Math.max(box.left - ax, 0), Math.max(box.top - ay, ay - box.bottom, 0));
    if (distance >= nearest) continue;
    nearest = distance;
    best = { on, zone: ax >= (box.left + box.right) / 2 ? "child" : "before" };
  }
  return best;
}
