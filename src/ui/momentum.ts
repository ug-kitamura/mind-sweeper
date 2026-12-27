// Momentum: how fast a finger was going when it was lifted, and how the movement dies away afterwards.
// Pure calculations (no DOM), so that the numbers can be tested on their own.

/** Only what happened this long before the lift counts for the speed (ms). */
const WINDOW_MS = 100;
/** A finger that has not moved for this long before the lift has stopped: no momentum (ms). */
const STILL_MS = 50;

/** Reports closer together than this are one moment (ms). */
const SAME_MOMENT_MS = 4;

/** Below this speed a lifted finger leaves the view where it is (px per ms). */
export const PAN_MIN_SPEED = 0.3;
/** The fastest the view is carried on (px per ms). */
export const PAN_MAX_SPEED = 3;
/** How fast the carried-on pan dies away: the speed falls to about a third every this long (ms). */
export const PAN_DECAY_MS = 120;
/** The carried-on pan ends when it has slowed down to this (px per ms). */
export const PAN_STOP_SPEED = 0.01;
/** Below this rate a finished pinch leaves the zoom where it is (change of the logarithm of the zoom per ms: 8% in 0.1 s). */
export const ZOOM_MIN_RATE = Math.log(1.08) / 100;
/** The fastest the zoom is carried on. With ZOOM_DECAY_MS this adds at most about a sixth to the zoom. */
export const ZOOM_MAX_RATE = 0.0015;
/** How fast the carried-on zoom dies away (ms). */
export const ZOOM_DECAY_MS = 100;
/** The carried-on zoom ends when it has slowed down to this. */
export const ZOOM_STOP_RATE = 0.00005;

/** Remembers where something was over the last moments, and tells how fast it was going when it was let go. */
export class Tracker {
  private samples: { t: number; values: number[] }[] = [];

  /** The values (positions, or the logarithm of a distance) at the time t (ms). */
  add(t: number, values: number[]): void {
    // Two fingers that move together are reported one after the other: the second report replaces the first,
    // which has only one of them moved (a distance between the fingers that never was)
    const last = this.samples[this.samples.length - 1];
    if (last && t - last.t < SAME_MOMENT_MS) {
      last.values = values;
      return;
    }
    this.samples.push({ t, values });
    while (this.samples.length > 2 && t - this.samples[0].t > WINDOW_MS) this.samples.shift();
  }

  /** The change of each value per ms at the time t of the lift. null when it had stopped, or when too little is known. */
  velocity(t: number): number[] | null {
    const recent = this.samples.filter((s) => t - s.t <= WINDOW_MS);
    const last = recent[recent.length - 1];
    if (recent.length < 2 || t - last.t > STILL_MS) return null;
    const first = recent[0];
    const span = last.t - first.t;
    if (span <= 0) return null;
    return last.values.map((v, i) => (v - first.values[i]) / span);
  }
}

/** The speed the view is carried on with after a pan at (vx, vy) px per ms. null when it was too slow. */
export function panMomentum(vx: number, vy: number): { vx: number; vy: number } | null {
  const speed = Math.hypot(vx, vy);
  if (speed < PAN_MIN_SPEED) return null;
  const k = Math.min(speed, PAN_MAX_SPEED) / speed;
  return { vx: vx * k, vy: vy * k };
}

/** The rate the zoom is carried on with after a pinch that changed the logarithm of the zoom by rate per ms. 0 when it was too slow. */
export function zoomMomentum(rate: number): number {
  if (Math.abs(rate) < ZOOM_MIN_RATE) return 0;
  return Math.sign(rate) * Math.min(Math.abs(rate), ZOOM_MAX_RATE);
}

/**
 * One frame of something that dies away: how far it goes in dt ms starting at the speed v, and the speed left afterwards.
 * Over all frames the distance adds up to v × decay, however the frames are cut.
 */
export function decay(v: number, dt: number, decayMs: number): { moved: number; v: number } {
  const k = Math.exp(-dt / decayMs);
  return { moved: v * decayMs * (1 - k), v: v * k };
}
