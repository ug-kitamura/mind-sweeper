// Telling a two-finger swipe from a two-finger pan or a pinch. Decided once, when a finger is lifted.

/** Two fingers at one moment: the point between them (client coordinates), how far apart they are, and the time in ms. */
export interface TwoFingers {
  x: number;
  y: number;
  span: number;
  time: number;
}

export type Swipe = "left" | "right";

/** The longest a swipe takes, from the second finger landing to a finger lifting. */
const SWIPE_MS = 500;
/** The shortest sideways travel of the point between the fingers. */
const SWIPE_PX = 60;
/** How many times further sideways than up or down the point must travel. */
const SWIPE_SLOPE = 2;
/** The distance between the fingers must change by less than this share (otherwise it is a pinch). */
const SWIPE_SPAN = 0.25;

/** The direction of the swipe that two fingers made between from and to, or null when it was a pan or a pinch. */
export function swipeDirection(from: TwoFingers, to: TwoFingers): Swipe | null {
  if (to.time - from.time > SWIPE_MS) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * SWIPE_SLOPE) return null;
  if (from.span <= 0 || Math.abs(to.span / from.span - 1) >= SWIPE_SPAN) return null;
  return dx > 0 ? "right" : "left";
}
