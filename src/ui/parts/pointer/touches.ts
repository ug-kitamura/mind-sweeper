// The fingers and the pen on the map, and which kind of pointer an event comes from. Two fingers pinch; after a pinch the finger that
// stays does nothing until all are lifted; a menu asked for while a finger or a pen is down (or was a moment ago) comes from it.
import type { CommandsPort, ViewportPort } from "../../ports/parts";
import { Tracker, zoomMomentum } from "../../rules/momentum";
import { PointerKind, TOUCH_MENU_MS, carriesOn, pointerKind } from "../../rules/pointer";
import type { Stage } from "../../stage";

export class Touches {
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

  /** Whose rules the pointer follows. Only here (and in `menuFrom`) is that told from an event. */
  kindOf(e: PointerEvent): PointerKind {
    return pointerKind(e.pointerType, this.stage.profile.touch);
  }

  /** A pointer landed on or left the map. Only a pen is remembered here. */
  penAt(e: PointerEvent, down: boolean): void {
    if (e.pointerType !== "pen") return;
    this.pen = down;
    this.last = this.stage.now();
  }

  /** Starts measuring a speed. null for a pointer that does not carry the view on after it is lifted (the mouse, a pen, a finger on desktop). */
  tracker(e: PointerEvent, values: number[]): Tracker | null {
    if (!carriesOn(e.pointerType, this.stage.profile.touch)) return null;
    const tracker = new Tracker();
    tracker.add(e.timeStamp, values);
    return tracker;
  }

  /** The press or the pinch ended while a finger is still down (a menu opened, the spinner appeared): it does nothing more until it is lifted. */
  rest(): void {
    this.pinching = this.pinchTrack = null;
    this.idle = this.at.size > 0;
  }

  /**
   * A pointer landed. false when it must not start a press of its own: it is the second finger (a pinch starts,
   * and what the first finger had started is undone), a third one, or one that landed before all were lifted after a pinch.
   */
  down(e: PointerEvent): boolean {
    if (e.pointerType !== "touch") return true;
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

  /** Whose rules a request for a menu follows. Under the rules of touch it comes from a finger or a pen (a long press) when one is on the map, or was a moment ago. */
  menuFrom(e: MouseEvent): PointerKind {
    const near = (e as PointerEvent).pointerType === "touch" || this.at.size > 0 || this.pen || this.stage.now() - this.last < TOUCH_MENU_MS;
    return pointerKind(near ? "touch" : "mouse", this.stage.profile.touch);
  }

  /** A pointer moved. true when the move was a pinch or must be ignored (not a press of its own). */
  move(e: PointerEvent): boolean {
    // Only fingers are in the table. A mouse or a pen is not looked up, even with the id of a finger left over from an earlier touch
    if (e.pointerType !== "touch") return false;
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

  /** A pointer was lifted (or lost: then nothing is carried on). true when it was part of a pinch or was being ignored. */
  up(e: PointerEvent, lifted: boolean): boolean {
    if (e.pointerType !== "touch" || !this.at.delete(e.pointerId)) return false;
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
