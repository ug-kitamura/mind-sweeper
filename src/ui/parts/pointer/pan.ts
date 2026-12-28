// The pan: the view follows the pointer, and is carried on when it was still moving fast as it was lifted.
import type { ViewportPort } from "../../ports/parts";
import { Tracker, panMomentum } from "../../rules/momentum";

export class Pan {
  readonly kind = "pan";
  /** Where the view was when the pan began. */
  private tx: number;
  private ty: number;

  constructor(
    private viewport: Pick<ViewportPort, "tx" | "ty" | "moveTo">,
    readonly pointerId: number,
    /** Where the press began. */
    private from: { x: number; y: number },
    /** How fast the pointer is going. null for a kind of pointer without momentum. */
    private track: Tracker | null,
  ) {
    this.tx = viewport.tx;
    this.ty = viewport.ty;
  }

  move(e: PointerEvent): void {
    this.viewport.moveTo(this.tx + (e.clientX - this.from.x), this.ty + (e.clientY - this.from.y));
    this.track?.add(e.timeStamp, [e.clientX, e.clientY]);
  }

  /** The speed the view is carried on with when the pointer is lifted at the time t. null when it had slowed down or stopped. */
  momentum(t: number): { vx: number; vy: number } | null {
    const speed = this.track?.velocity(t);
    return speed ? panMomentum(speed[0], speed[1]) : null;
  }
}
