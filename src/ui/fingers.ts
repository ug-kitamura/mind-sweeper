// Fingers: the fingers and the pen on the map. Two fingers pinch; after a pinch the finger that stays does nothing until all are
// lifted; a menu asked for while a finger or a pen is down (or was a moment ago) comes from it. Used by the pointer part.
import type { CommandsPort, ViewportPort } from "./ports/parts";
import { Tracker, zoomMomentum } from "./rules/momentum";
import type { Stage } from "./stage";

/** A menu asked for within this long after a finger left the map still comes from that finger (some systems ask on lifting). */
const FINGER_MENU_MS = 700;

export class Fingers {
  /** The fingers on the map (pointer id → client position). The mouse and the pen are not kept here. */
  private at = new Map<number, { x: number; y: number }>();
  /** The two fingers of the pinch in progress. */
  private pinching: [number, number] | null = null;
  /** How fast the pinch is changing the zoom (the logarithm of the distance between the fingers), and the point between the fingers. */
  private pinchTrack: { tracker: Tracker; x: number; y: number } | null = null;
  /** When a finger or a pen last landed on or left the map. A menu asked for right after that comes from it. */
  private last = -Infinity;
  /** A pen is on the map. */
  private pen = false;
  /** After a pinch (or a menu), fingers do nothing until all of them have been lifted (so the one that stays does not pan or select). */
  private idle = false;
  /** The selection before the first finger landed, in the order selected. A second finger puts it back. */
  private selectionBefore: number[] = [];

  /** undoPress: drops what the first finger had started (a long press, a drag). */
  constructor(
    private stage: Stage,
    private viewport: Pick<ViewportPort, "pinch" | "glide" | "stopPan">,
    private commands: Pick<CommandsPort, "restoreSelection">,
    private undoPress: () => void,
  ) {}

  /** Whether the pointer is a finger or a pen that follows the rules of touch (touching the screen only looks). */
  touching(e: PointerEvent): boolean {
    return e.pointerType !== "mouse" && this.stage.profile.touch;
  }

  /** A pen landed on or left the map. */
  penAt(down: boolean): void {
    this.pen = down;
    this.last = this.stage.now();
  }

  /** Starts measuring a speed. Only a finger or a pen that follows the rules of touch carries the view on after it is lifted. */
  tracker(e: PointerEvent, values: number[]): Tracker | null {
    if (!this.touching(e)) return null;
    const tracker = new Tracker();
    tracker.add(e.timeStamp, values);
    return tracker;
  }

  /** The press ended while a finger is still down (a menu opened): it does nothing more until it is lifted. */
  rest(): void {
    this.idle = this.at.size > 0;
  }

  /**
   * A finger landed. false when it must not start a press of its own: it is the second finger (a pinch starts,
   * and what the first finger had started is undone), a third one, or one that landed before all were lifted after a pinch.
   */
  down(e: PointerEvent): boolean {
    // The first finger of a new touch. Anything left over (a lift that never arrived) is forgotten
    if (e.isPrimary) {
      this.at.clear();
      this.pinching = null;
      this.idle = false;
    }
    this.at.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.last = this.stage.now();
    if (this.idle || this.at.size > 2) return false;
    if (this.at.size === 1) {
      const picked = this.stage.editor.picked;
      this.selectionBefore = picked.length ? [...picked] : [this.stage.editor.selectedId];
      return true;
    }
    // The second finger: the long press, the drag and the selection of the first one are undone
    this.undoPress();
    const before = this.selectionBefore.filter((id) => this.stage.editor.node(id));
    if (before.length) this.commands.restoreSelection(before);
    const [first, second] = [...this.at.keys()];
    this.pinching = [first, second];
    const [a, b] = [...this.at.values()];
    const tracker = this.tracker(e, [Math.log(Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)))]);
    this.pinchTrack = tracker && { tracker, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.viewport.stopPan();
    e.preventDefault();
    return false;
  }

  /** Whether a request for a menu comes from a finger that follows the rules of touch (a long press): one is on the map, or was a moment ago. */
  askedMenu(e: MouseEvent): boolean {
    if (!this.stage.profile.touch) return false;
    if ((e as PointerEvent).pointerType === "touch" || this.at.size > 0 || this.pen) return true;
    return this.stage.now() - this.last < FINGER_MENU_MS;
  }

  /** A finger moved. true when the move was a pinch or must be ignored (not a press of its own). */
  move(e: PointerEvent): boolean {
    const at = this.at.get(e.pointerId);
    if (!at) return false;
    const pinch = this.pinching;
    if (!pinch || !pinch.includes(e.pointerId)) {
      at.x = e.clientX;
      at.y = e.clientY;
      return this.idle;
    }
    const other = this.at.get(pinch[0] === e.pointerId ? pinch[1] : pinch[0]);
    if (!other) return true;
    const before = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2, span: Math.hypot(at.x - other.x, at.y - other.y) };
    at.x = e.clientX;
    at.y = e.clientY;
    const x = (at.x + other.x) / 2;
    const y = (at.y + other.y) / 2;
    const span = Math.hypot(at.x - other.x, at.y - other.y);
    // Fingers that touch each other give no usable ratio
    const factor = before.span > 1 && span > 1 ? span / before.span : 1;
    this.viewport.pinch(x, y, factor, x - before.x, y - before.y);
    if (this.pinchTrack && span > 1) {
      this.pinchTrack.tracker.add(e.timeStamp, [Math.log(span)]);
      this.pinchTrack.x = x;
      this.pinchTrack.y = y;
    }
    return true;
  }

  /** A finger was lifted (or lost: then nothing is carried on). true when it was part of a pinch or was being ignored. */
  up(e: PointerEvent, lifted: boolean): boolean {
    if (!this.at.delete(e.pointerId)) return false;
    this.last = this.stage.now();
    const ignored = this.idle || !!this.pinching;
    if (this.pinching?.includes(e.pointerId)) {
      this.pinching = null;
      // A pinch that was still changing the zoom fast when it ended carries the zoom on a little
      const track = this.pinchTrack;
      const rate = lifted && track ? zoomMomentum(track.tracker.velocity(e.timeStamp)?.[0] ?? 0) : 0;
      if (track && rate) this.viewport.glide(0, 0, rate, track.x, track.y);
      this.pinchTrack = null;
    }
    this.idle = ignored && this.at.size > 0;
    return ignored;
  }
}
