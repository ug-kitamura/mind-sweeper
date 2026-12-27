// Pointer: press (select, fold, checkbox, edit), drag (move nodes, pan the view), long press, right-click, two fingers (pinch).
import { commentInner, linePrefix } from "../../domain/markdown";
import { ReadonlyNode, isAncestorOrSelf, isBlock } from "../../domain/tree";
import type {
  CommandsPort, InputPort, KeysPort, LayoutPort, MapPort, MenuPort, RangePort, ThumbsPort, Translate, ViewportPort,
} from "../ports";
import { Tracker, panMomentum, zoomMomentum } from "../momentum";
import type { Stage } from "../stage";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "show">;
  viewport: Pick<ViewportPort, "tx" | "ty" | "moveTo" | "stopPan" | "releaseCenter" | "pinch" | "glide">;
  input: Pick<InputPort, "editing" | "focus">;
  range: Pick<RangePort, "setFieldRange" | "openEditMenu">;
  keys: Pick<KeysPort, "openMenuOnce">;
  thumbs: Pick<ThumbsPort, "openViewer">;
  commands: Pick<CommandsPort, "select" | "selection" | "edit" | "toggleCheck" | "toggleFold">;
  menus: Pick<MenuPort, "showNodeMenu" | "showMapMenu">;
  t: Translate;
};

const DRAG_THRESHOLD = 6;
/** Holding a node without moving for this long starts editing (long press). */
const LONG_PRESS_MS = 500;
/** A menu asked for within this long after a finger left the map still comes from that finger (some systems ask on lifting). */
const FINGER_MENU_MS = 700;

type Press =
  | {
      kind: "pan"; pointerId: number; x: number; y: number; tx: number; ty: number;
      /** How fast the finger is going, to carry the view on when it is lifted. null where there is no momentum (the mouse, the pen, desktop). */
      track: Tracker | null;
    }
  | {
      kind: "node";
      pointerId: number;
      id: number;
      x: number;
      y: number;
      dragging: boolean;
      /** The nodes moved by the drag. With several selected, all of them (without descendants, in document order). */
      ids: number[];
      /** Whether it was already selected when pressed. A click on a selected node toggles the fold. */
      wasSelected: boolean;
      /** One of several selected nodes was pressed. On a click, go back to only that node being selected. */
      group: boolean;
      /** Where the press landed. fold is the dot at the right end, check is the checkbox, media is an image or video thumbnail. */
      zone: "node" | "fold" | "check" | "media";
      /** The index, within the node, of the thumbnail pressed. */
      mediaIndex: number;
      onLink: boolean;
      /** A finger on a phone or a tablet: it selects on lifting, pans on moving, and never edits or moves a node. */
      finger: boolean;
      /** The timer waiting for a long press. 0 where a long press does not start editing (the root, the dot, the checkbox, while presenting). */
      timer: number;
      ghost: HTMLElement | null;
      target: DropTarget | null;
    };

interface DropTarget {
  id: number;
  zone: "before" | "child";
}

export class Pointer {
  private press: Press | null = null;
  /** The fingers on the map (pointer id → client position). The mouse and the pen are not kept here. */
  private fingers = new Map<number, { x: number; y: number }>();
  /** The two fingers of the pinch in progress. */
  private pinching: [number, number] | null = null;
  /** How fast the pinch is changing the zoom (the logarithm of the distance between the fingers), and the point between the fingers. */
  private pinchTrack: { tracker: Tracker; x: number; y: number } | null = null;
  /** When a finger or a pen last landed on or left the map. A menu asked for right after that comes from it. */
  private lastFinger = -Infinity;
  /** A pen is on the map. */
  private pen = false;
  /** After a pinch, fingers do nothing until all of them have been lifted (so the one that stays does not pan or select). */
  private idle = false;
  /** The selection before the first finger landed, in the order selected. A second finger puts it back. */
  private selectionBefore: number[] = [];

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  down(e: PointerEvent): void {
    const target = e.target as HTMLElement;
    // The mouse "back" and "forward" buttons pass through to Obsidian untouched (blocking the default would break Obsidian's back and forward).
    // Only while presenting are they blocked, so it does not move to another note
    if (e.button === 3 || e.button === 4) {
      if (this.stage.editor.readOnly) e.preventDefault();
      return;
    }
    this.to.viewport.releaseCenter();
    if (e.pointerType === "pen") this.penAt(true);
    if (e.button === 2 || target.closest(".mind-sweeper-field, .mind-sweeper-suggest")) return;
    if (e.pointerType === "touch" && !this.fingerDown(e)) return;
    const node = this.stage.nodeFrom(target);
    if (node && e.button === 0) {
      this.stage.editor.settleInput("pressNode");
      const current = this.stage.editor.node(node.id);
      if (!current) return;
      this.to.input.focus();
      // While presenting, links and checkboxes are treated as plain nodes, and multiple selection is not allowed
      const onLink = !this.stage.editor.readOnly && !!target.closest("a, input, button");
      if (!this.stage.editor.readOnly && !onLink && (e.shiftKey || e.ctrlKey || e.metaKey)) {
        // Shift+click selects everything in between; Ctrl+click adds or removes one at a time. Neither folds nor drags
        if (e.shiftKey) this.stage.editor.pickRange(current);
        else this.stage.editor.togglePick(current);
        return;
      }
      // When one of several selected nodes is pressed, leave the selection as it is so that a drag can move them all
      const group = this.stage.editor.picked.includes(current.id);
      const wasSelected = !group && current.id === this.stage.editor.selectedId;
      // On a phone or a tablet a finger only looks: it selects when lifted (a drag from a node pans, and must not change
      // the selection), and it neither edits nor moves a node. A pen there follows the same rules; only a mouse does not
      const finger = this.touching(e);
      if (!group && !finger) this.to.commands.select(current);
      const thumb = target.closest<HTMLElement>(".mind-sweeper-thumb");
      const zone = thumb
        ? "media"
        : target.closest(".mind-sweeper-fold, .mind-sweeper-more")
          ? "fold"
          : target.closest(".mind-sweeper-check") && !this.stage.editor.readOnly
            ? "check"
            : "node";
      const press: Extract<Press, { kind: "node" }> = {
        kind: "node", pointerId: e.pointerId, id: current.id, ids: [current.id], x: e.clientX, y: e.clientY,
        dragging: false, wasSelected, group, zone, mediaIndex: Number(thumb?.dataset.index ?? 0), onLink, finger,
        timer: 0, ghost: null, target: null,
      };
      this.press = press;
      // A long press starts editing. The root (the file name) is F2 only. The dot and the checkbox are buttons, so a long press does nothing
      if (!this.stage.editor.readOnly && !finger && current.parent && zone !== "fold" && zone !== "check") {
        press.timer = this.stage.win.setTimeout(() => this.onLongPress(press), LONG_PRESS_MS);
      }
      // Keep a drag from a thumbnail from becoming the browser's image drag
      if (thumb) e.preventDefault();
      return;
    }
    this.stage.editor.settleInput("pressCanvas");
    this.to.input.focus();
    this.press = {
      kind: "pan", pointerId: e.pointerId, x: e.clientX, y: e.clientY, tx: this.to.viewport.tx, ty: this.to.viewport.ty,
      track: this.tracker(e, [e.clientX, e.clientY]),
    };
    this.stage.root.setPointerCapture(e.pointerId);
    this.stage.root.classList.add("is-panning");
    this.to.viewport.stopPan();
    e.preventDefault();
  }

  /** Whether the pointer is a finger or a pen on a phone or a tablet, where touching the screen only looks. */
  private touching(e: PointerEvent): boolean {
    return e.pointerType !== "mouse" && this.stage.device !== "desktop";
  }

  /** A pen landed on or left the map. A menu asked for while it is down, or right after, comes from it. */
  private penAt(down: boolean): void {
    this.pen = down;
    this.lastFinger = this.stage.now();
  }

  /** Starts measuring a speed. Only a finger or a pen on a phone or a tablet carries the view on after it is lifted. */
  private tracker(e: PointerEvent, values: number[]): Tracker | null {
    if (!this.touching(e)) return null;
    const tracker = new Tracker();
    tracker.add(e.timeStamp, values);
    return tracker;
  }

  /**
   * A finger landed. false when it must not start a press of its own: it is the second finger (a pinch starts,
   * and what the first finger had started is undone), a third one, or one that landed before all were lifted after a pinch.
   */
  private fingerDown(e: PointerEvent): boolean {
    // The first finger of a new touch. Anything left over (a lift that never arrived) is forgotten
    if (e.isPrimary) {
      this.fingers.clear();
      this.pinching = null;
      this.idle = false;
    }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.lastFinger = this.stage.now();
    if (this.idle || this.fingers.size > 2) return false;
    if (this.fingers.size === 1) {
      const picked = this.stage.editor.picked;
      this.selectionBefore = picked.length ? [...picked] : [this.stage.editor.selectedId];
      return true;
    }
    // The second finger: the long press, the drag and the selection of the first one are undone
    this.cancel();
    const before = this.selectionBefore.filter((id) => this.stage.editor.node(id));
    if (before.length) this.stage.editor.select(before);
    const [first, second] = [...this.fingers.keys()];
    this.pinching = [first, second];
    const [a, b] = [...this.fingers.values()];
    const tracker = this.tracker(e, [Math.log(Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)))]);
    this.pinchTrack = tracker && { tracker, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.to.viewport.stopPan();
    e.preventDefault();
    return false;
  }

  /** Whether a request for a menu comes from a finger on a phone or a tablet (a long press): one is on the map, or was a moment ago. */
  private fromFinger(e: MouseEvent): boolean {
    if (this.stage.device === "desktop") return false;
    if ((e as PointerEvent).pointerType === "touch" || this.fingers.size > 0 || this.pen) return true;
    return this.stage.now() - this.lastFinger < FINGER_MENU_MS;
  }

  /** A finger moved. true when the move was a pinch or must be ignored (not a press of its own). */
  private fingerMove(e: PointerEvent): boolean {
    const at = this.fingers.get(e.pointerId);
    if (!at) return false;
    const pinch = this.pinching;
    if (!pinch || !pinch.includes(e.pointerId)) {
      at.x = e.clientX;
      at.y = e.clientY;
      return this.idle;
    }
    const other = this.fingers.get(pinch[0] === e.pointerId ? pinch[1] : pinch[0]);
    if (!other) return true;
    const before = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2, span: Math.hypot(at.x - other.x, at.y - other.y) };
    at.x = e.clientX;
    at.y = e.clientY;
    const x = (at.x + other.x) / 2;
    const y = (at.y + other.y) / 2;
    const span = Math.hypot(at.x - other.x, at.y - other.y);
    // Fingers that touch each other give no usable ratio
    const factor = before.span > 1 && span > 1 ? span / before.span : 1;
    this.to.viewport.pinch(x, y, factor, x - before.x, y - before.y);
    if (this.pinchTrack && span > 1) {
      this.pinchTrack.tracker.add(e.timeStamp, [Math.log(span)]);
      this.pinchTrack.x = x;
      this.pinchTrack.y = y;
    }
    return true;
  }

  /** A finger was lifted (or lost: then nothing is carried on). true when it was part of a pinch or was being ignored. */
  private fingerUp(e: PointerEvent, lifted: boolean): boolean {
    if (!this.fingers.delete(e.pointerId)) return false;
    this.lastFinger = this.stage.now();
    const ignored = this.idle || !!this.pinching;
    if (this.pinching?.includes(e.pointerId)) {
      this.pinching = null;
      // A pinch that was still changing the zoom fast when it ended carries the zoom on a little
      const track = this.pinchTrack;
      const rate = lifted && track ? zoomMomentum(track.tracker.velocity(e.timeStamp)?.[0] ?? 0) : 0;
      if (track && rate) this.to.viewport.glide(0, 0, rate, track.x, track.y);
      this.pinchTrack = null;
    }
    this.idle = ignored && this.fingers.size > 0;
    return ignored;
  }

  /** The pointer was taken away (the system took over the touch, for example). Whatever was in progress is dropped. */
  lost(e: PointerEvent): void {
    if (e.pointerType === "pen") this.penAt(false);
    if (e.pointerType === "touch" && this.fingerUp(e, false)) return;
    if (!this.press || this.press.pointerId === e.pointerId) this.cancel();
  }

  move(e: PointerEvent): void {
    if (e.pointerType === "touch" && this.fingerMove(e)) return;
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (press.kind === "pan") {
      this.to.viewport.moveTo(press.tx + dx, press.ty + dy);
      press.track?.add(e.timeStamp, [e.clientX, e.clientY]);
      return;
    }
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      // Once it moves, it is not a long press
      this.stage.win.clearTimeout(press.timer);
      const node = this.stage.editor.node(press.id);
      if (!node || (press.onLink && !press.finger)) return this.cancel();
      if (!node.parent || this.stage.editor.readOnly || press.finger) {
        // The root cannot be moved, so it is treated as panning the view. While presenting, and with a finger on a phone or a tablet, no node can be moved
        this.press = {
          kind: "pan", pointerId: e.pointerId, x: press.x, y: press.y, tx: this.to.viewport.tx, ty: this.to.viewport.ty,
          track: this.tracker(e, [e.clientX, e.clientY]),
        };
        this.stage.root.setPointerCapture(e.pointerId);
        this.stage.root.classList.add("is-panning");
        return;
      }
      press.dragging = true;
      if (press.group) press.ids = this.to.commands.selection().map((n) => n.id);
      this.stage.root.setPointerCapture(e.pointerId);
      this.stage.root.classList.add("is-dragging");
      for (const id of press.ids) this.stage.views.get(id)?.el.classList.add("is-dragging");
      const ghost = this.stage.root.ownerDocument.createElement("div");
      ghost.className = "mind-sweeper-ghost";
      ghost.textContent =
        (node.text.split("\n")[0] || this.to.t("untitled")) + (press.ids.length > 1 ? "  +" + (press.ids.length - 1) : "");
      this.stage.root.appendChild(ghost);
      press.ghost = ghost;
    }
    const rect = this.stage.root.getBoundingClientRect();
    press.ghost!.style.transform = `translate(${e.clientX - rect.left + 12}px, ${e.clientY - rect.top + 12}px)`;
    this.setDropTarget(press, this.findDropTarget(press.ids, e.clientX, e.clientY));
  }

  /**
   * The drop target. The right half of a node means "last child", the left half means "just above it".
   * null for places that cannot take a drop (the moved node itself, its descendants, the left half of the root, the right half of a node that cannot have children).
   * A target where a drop changes nothing (the right half of the parent of a node that is already its last child, for example) is returned as it is, to change its color.
   */
  private findDropTarget(dragIds: number[], x: number, y: number): DropTarget | null {
    const hit = this.stage.root.ownerDocument.elementFromPoint(x, y);
    const target = this.stage.nodeFrom(hit);
    if (!target) return null;
    for (const id of dragIds) {
      const dragged = this.stage.editor.node(id);
      if (!dragged || isAncestorOrSelf(dragged, target)) return null;
    }
    const view = this.stage.views.get(target.id);
    if (!view) return null;
    const rect = view.el.getBoundingClientRect();
    const zone = x >= rect.left + rect.width / 2 ? "child" : "before";
    if (zone === "child" ? isBlock(target) : !target.parent) return null;
    return { id: target.id, zone };
  }

  private setDropTarget(press: Extract<Press, { kind: "node" }>, target: DropTarget | null): void {
    if (press.target) this.stage.views.get(press.target.id)?.el.classList.remove("mind-sweeper-drop-before", "mind-sweeper-drop-child");
    press.target = target;
    if (target) this.stage.views.get(target.id)?.el.classList.add("mind-sweeper-drop-" + target.zone);
  }

  up(e: PointerEvent): void {
    if (e.pointerType === "pen") this.penAt(false);
    if (e.pointerType === "touch" && this.fingerUp(e, true)) return;
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    // A finger that was still panning fast when it was lifted carries the view on
    const speed = press.kind === "pan" ? press.track?.velocity(e.timeStamp) : null;
    const carry = speed ? panMomentum(speed[0], speed[1]) : null;
    const drop = press.kind === "node" && press.dragging ? press.target : null;
    const clicked = press.kind === "node" && !press.dragging ? press : null;
    const dragId = press.kind === "node" ? press.id : null;
    const dragIds = press.kind === "node" ? press.ids : [];
    this.cancel();
    if (carry) this.to.viewport.glide(carry.vx, carry.vy, 0, e.clientX, e.clientY);
    if (drop && dragId !== null) {
      const nodes = dragIds.map((id) => this.stage.editor.node(id)).filter((n): n is ReadonlyNode => !!n);
      const target = this.stage.editor.node(drop.id);
      // When one node moved, select it. When several moved, keep them all selected
      if (nodes.length === dragIds.length && target && this.stage.editor.moveAll(nodes, target, drop.zone, dragId)) {
        this.to.layout.show(this.stage.editor.selectedId);
        this.to.map.refresh();
      }
    } else if (clicked && e.button === 0) {
      const node = this.stage.editor.node(clicked.id);
      if (!node) return;
      if (clicked.group || clicked.finger) this.to.commands.select(node);
      // A click on the checkbox toggles it; a click on the dot at the right end or the mark below toggles open and closed.
      // A click on a selected node toggles the fold if it has children, and edits otherwise (the root is F2 only)
      if (clicked.zone === "media") this.to.thumbs.openViewer(node, clicked.mediaIndex);
      else if (clicked.zone === "check") this.to.commands.toggleCheck(node);
      else if (clicked.zone === "fold") this.to.commands.toggleFold(node);
      else if (clicked.wasSelected && !clicked.onLink) {
        if (node.children.length) this.to.commands.toggleFold(node);
        else if (node.parent && !clicked.finger) this.to.commands.edit(node);
      }
    }
  }

  /**
   * A node was held without moving (long press). Start editing and select the whole text without the marker.
   * For code, quotes and tables, select everything. For a comment, select the content without the markers. Releasing the button does not trigger click actions such as folding.
   */
  private onLongPress(press: Extract<Press, { kind: "node" }>): void {
    if (this.press !== press || press.dragging || this.stage.destroyed || this.stage.editor.readOnly) return;
    this.cancel();
    const node = this.stage.editor.node(press.id);
    if (!node?.parent) return;
    this.to.commands.edit(node);
    const ed = this.to.input.editing;
    if (!ed || ed.id !== node.id) return;
    const value = ed.kind === "block" ? (ed.field as HTMLTextAreaElement).value : (ed.field.textContent ?? "");
    let start = ed.kind === "block" ? 0 : Math.min(linePrefix(node).length, value.length);
    let length = value.length;
    const inner = commentInner(value.slice(start));
    if (inner) {
      length = start + inner.end;
      start += inner.start;
    }
    this.to.range.setFieldRange(start, length);
    // It was not an input field when pressed, so mouse movement before release can disturb the range.
    // On release, select the same range again (nothing happens if typing started before that)
    let typed = false;
    const onInput = () => (typed = true);
    const release = () => {
      this.stage.win.removeEventListener("pointerup", release, true);
      this.stage.win.removeEventListener("pointercancel", release, true);
      ed.field.removeEventListener("input", onInput);
      if (this.to.input.editing === ed && !typed) this.to.range.setFieldRange(start, length);
    };
    ed.field.addEventListener("input", onInput);
    this.stage.win.addEventListener("pointerup", release, true);
    this.stage.win.addEventListener("pointercancel", release, true);
  }

  /** Cleans up what is in progress while pressed (the ghost of the dragged nodes, the long-press wait). */
  cancel(): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (this.stage.root.hasPointerCapture(press.pointerId)) this.stage.root.releasePointerCapture(press.pointerId);
    this.stage.root.classList.remove("is-panning", "is-dragging");
    if (press.kind === "node") {
      this.stage.win.clearTimeout(press.timer);
      this.setDropTarget(press, null);
      press.ghost?.remove();
      for (const id of press.ids) this.stage.views.get(id)?.el.classList.remove("is-dragging");
    }
  }

  contextMenu(e: MouseEvent): void {
    // While presenting, no menu is shown
    if (this.stage.editor.readOnly) return void e.preventDefault();
    // On a phone or a tablet Obsidian asks for a menu when a finger is held (with no button, like a key): it is the menu of
    // what is under the finger, as a right-click there
    const finger = this.fromFinger(e);
    const target = e.target as HTMLElement;
    const field = target.closest<HTMLElement>(".mind-sweeper-field");
    if (field) {
      // The input field being edited. Open the text menu while editing continues
      e.preventDefault();
      if (this.to.input.editing?.field !== field) return;
      const rect = field.getBoundingClientRect();
      this.to.range.openEditMenu(e.button === 2 ? { x: e.clientX, y: e.clientY } : { x: rect.left + 8, y: rect.bottom + 2 });
      return;
    }
    const node = this.stage.nodeFrom(target);
    if (e.button !== 2 && !finger) {
      // A contextmenu fired by a key. Open the menu of the selected node, just one per key press
      e.preventDefault();
      this.to.keys.openMenuOnce();
      return;
    }
    e.preventDefault();
    if (finger) {
      // The press ends with the menu: lifting the finger must not select, open a link or pan
      this.cancel();
      this.idle = this.fingers.size > 0;
    }
    if (!node) {
      // The background: the menu of the whole map. The input is committed first, so the menu knows what can be undone.
      // The selection stays as it is
      this.stage.editor.settleInput("mapMenu");
      this.to.input.focus();
      this.to.menus.showMapMenu({ x: e.clientX, y: e.clientY });
      return;
    }
    this.stage.editor.settleInput("nodeMenu");
    const current = this.stage.editor.node(node.id);
    if (!current) return;
    // When one of several selected nodes is right-clicked, leave the selection as it is (so they can be copied, cut or deleted together)
    if (!this.stage.editor.picked.includes(current.id)) this.to.commands.select(current);
    this.to.input.focus();
    this.to.menus.showNodeMenu(current, { x: e.clientX, y: e.clientY });
  }
}
