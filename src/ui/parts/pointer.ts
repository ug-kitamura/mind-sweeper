// Pointer: press (select, fold, checkbox, edit), drag (move nodes, pan the view), long press, right-click, two fingers (pinch).
import { commentInner, linePrefix } from "../../domain/markdown";
import { ReadonlyNode, isAncestorOrSelf, isBlock } from "../../domain/tree";
import type {
  CommandsPort, InputPort, KeysPort, LayoutPort, MapPort, MenuPort, RangePort, ThumbsPort, Translate, ViewportPort,
} from "../ports";
import { Fingers } from "../fingers";
import { Tracker, panMomentum } from "../momentum";
import type { Stage } from "../stage";
import { LABEL_ABOVE, LABEL_MARGIN, LABEL_NAME, RETURN_MS, edgeVelocity } from "../touch-drag";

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
/** Holding a node without moving for this long starts editing (long press). A finger on a phone or a tablet lifts the node instead. */
const LONG_PRESS_MS = 500;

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
      /** A finger or a pen on a phone or a tablet: it selects on lifting, pans on moving, and never edits. */
      finger: boolean;
      /** The finger has held the node long enough: moved from here it drags the node, lifted without moving it opens the node's menu. */
      lifted: boolean;
      /** Where the pointer is now, and the frame that scrolls the view while a finger holds a node at an edge (0: none). */
      px: number;
      py: number;
      frame: number;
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
  private fingers: Fingers;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.fingers = new Fingers(stage, to.viewport, () => this.cancel());
  }

  down(e: PointerEvent): void {
    const target = e.target as HTMLElement;
    // The mouse "back" and "forward" buttons pass through to Obsidian untouched (blocking the default would break Obsidian's back and forward).
    // Only while presenting are they blocked, so it does not move to another note
    if (e.button === 3 || e.button === 4) {
      if (this.stage.editor.readOnly) e.preventDefault();
      return;
    }
    this.to.viewport.releaseCenter();
    if (e.pointerType === "pen") this.fingers.penAt(true);
    if (e.button === 2 || target.closest(".mind-sweeper-field, .mind-sweeper-suggest")) return;
    if (e.pointerType === "touch" && !this.fingers.down(e)) return;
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
      const finger = this.fingers.touching(e);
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
        lifted: false, px: e.clientX, py: e.clientY, frame: 0, timer: 0, ghost: null, target: null,
      };
      this.press = press;
      // A long press starts editing. The root (the file name) is F2 only. The dot and the checkbox are buttons, so a long press does nothing.
      // A finger lifts the node instead (the root too: it cannot be moved, but its menu opens the same way)
      if (!this.stage.editor.readOnly && zone !== "fold" && zone !== "check" && (finger || current.parent)) {
        press.timer = this.stage.win.setTimeout(() => (finger ? this.lift(press) : this.onLongPress(press)), LONG_PRESS_MS);
      }
      // Keep a drag from a thumbnail from becoming the browser's image drag
      if (thumb) e.preventDefault();
      return;
    }
    this.stage.editor.settleInput("pressCanvas");
    this.to.input.focus();
    this.press = {
      kind: "pan", pointerId: e.pointerId, x: e.clientX, y: e.clientY, tx: this.to.viewport.tx, ty: this.to.viewport.ty,
      track: this.fingers.tracker(e, [e.clientX, e.clientY]),
    };
    this.stage.root.setPointerCapture(e.pointerId);
    this.stage.root.classList.add("is-panning");
    this.to.viewport.stopPan();
    e.preventDefault();
  }

  /** The pointer was taken away (the system took over the touch, for example). Whatever was in progress is dropped. */
  lost(e: PointerEvent): void {
    if (e.pointerType === "pen") this.fingers.penAt(false);
    if (e.pointerType === "touch" && this.fingers.up(e, false)) return;
    if (!this.press || this.press.pointerId === e.pointerId) this.cancel();
  }

  move(e: PointerEvent): void {
    if (e.pointerType === "touch" && this.fingers.move(e)) return;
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
      if (!node.parent || this.stage.editor.readOnly || (press.finger && !press.lifted)) {
        // The root cannot be moved, so it is treated as panning the view. While presenting no node can be moved, and a finger
        // on a phone or a tablet moves one only after it has held it
        this.press = {
          kind: "pan", pointerId: e.pointerId, x: press.x, y: press.y, tx: this.to.viewport.tx, ty: this.to.viewport.ty,
          track: this.fingers.tracker(e, [e.clientX, e.clientY]),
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
      const doc = this.stage.root.ownerDocument;
      const ghost = doc.createElement("div");
      ghost.className = "mind-sweeper-ghost";
      const name = (node.text.split("\n")[0] || this.to.t("untitled")) + (press.ids.length > 1 ? "  +" + (press.ids.length - 1) : "");
      if (press.finger) {
        // A finger hides the place under it: the label also says where a drop would put the node (a second line, filled in `setDropTarget`)
        ghost.classList.add("is-touch");
        ghost.appendChild(doc.createElement("div")).textContent = name;
        ghost.appendChild(doc.createElement("div")).className = "mind-sweeper-ghost-to";
      } else ghost.textContent = name;
      this.stage.root.appendChild(ghost);
      press.ghost = ghost;
    }
    press.px = e.clientX;
    press.py = e.clientY;
    this.setDropTarget(press, this.findDropTarget(press.ids, e.clientX, e.clientY));
    this.placeLabel(press);
    if (press.finger) this.scrollAtEdge(press);
  }

  /**
   * Puts the label of the carried nodes at the pointer. It follows the mouse at its lower right; a finger would hide it there,
   * so it is centered above the finger, and kept inside the map (its words change with the place, so it is measured each time).
   */
  private placeLabel(press: Extract<Press, { kind: "node" }>): void {
    const ghost = press.ghost;
    if (!ghost) return;
    const rect = this.stage.root.getBoundingClientRect();
    const [x, y] = [press.px - rect.left, press.py - rect.top];
    if (!press.finger) return void (ghost.style.transform = `translate(${x + 12}px, ${y + 12}px)`);
    const within = (at: number, size: number, room: number) => Math.max(LABEL_MARGIN, Math.min(at, room - size - LABEL_MARGIN));
    const left = within(x - ghost.offsetWidth / 2, ghost.offsetWidth, rect.width);
    const top = within(y - LABEL_ABOVE - ghost.offsetHeight, ghost.offsetHeight, rect.height);
    ghost.style.transform = `translate(${left}px, ${top}px)`;
  }

  /** A finger has held a node without moving: the node is marked as lifted. */
  private lift(press: Extract<Press, { kind: "node" }>): void {
    if (this.press !== press || press.dragging || this.stage.destroyed || this.stage.editor.readOnly) return;
    press.lifted = true;
    this.stage.views.get(press.id)?.el.classList.add("is-lifted");
  }

  /** While a finger holds a node at an edge of the map, the view scrolls slowly at a constant speed. Stops by itself away from the edges. */
  private scrollAtEdge(press: Extract<Press, { kind: "node" }>): void {
    if (press.frame) return;
    let last = this.stage.now();
    const step = () => {
      press.frame = 0;
      if (this.press !== press || !press.dragging) return;
      const now = this.stage.now();
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      const { vx, vy } = edgeVelocity(press.px, press.py, this.stage.root.getBoundingClientRect());
      if (!vx && !vy) return;
      this.to.viewport.moveTo(this.to.viewport.tx + vx * dt, this.to.viewport.ty + vy * dt);
      // The map moved under the finger
      this.setDropTarget(press, this.findDropTarget(press.ids, press.px, press.py));
      this.placeLabel(press);
      press.frame = this.stage.win.requestAnimationFrame(step);
    };
    press.frame = this.stage.win.requestAnimationFrame(step);
  }

  /** A node carried by a finger was dropped where it cannot go: its label goes back to the node and disappears. */
  private returnLabel(ghost: HTMLElement, id: number): void {
    const view = this.stage.views.get(id);
    if (!view || !this.stage.options.animate) return ghost.remove();
    const root = this.stage.root.getBoundingClientRect();
    const rect = view.el.getBoundingClientRect();
    ghost.classList.add("is-returning");
    ghost.style.transform = `translate(${rect.left - root.left}px, ${rect.top - root.top}px)`;
    this.stage.win.setTimeout(() => ghost.remove(), RETURN_MS);
  }

  /** The click that follows a press that already did its work (a menu opened) must not open a link under it. */
  private swallowClick(): void {
    const root = this.stage.root;
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    root.addEventListener("click", stop, { capture: true, once: true });
    this.stage.win.setTimeout(() => root.removeEventListener("click", stop, true), 400);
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

  /** Where a drop would put the carried node, in words ("Child of …", "Above …"). Empty where it cannot be dropped. */
  private destination(target: DropTarget | null): string {
    const node = target && this.stage.editor.node(target.id);
    if (!target || !node) return "";
    // A long name is cut, so the words after it (what the drop does) always fit in the label
    const name = node.text.split("\n")[0] || this.to.t("untitled");
    const short = name.length > LABEL_NAME ? name.slice(0, LABEL_NAME) + "…" : name;
    return this.to.t(target.zone === "child" ? "dropChild" : "dropBefore").replace("{0}", short);
  }

  private setDropTarget(press: Extract<Press, { kind: "node" }>, target: DropTarget | null): void {
    if (press.target) this.stage.views.get(press.target.id)?.el.classList.remove("mind-sweeper-drop-before", "mind-sweeper-drop-child");
    press.target = target;
    if (target) this.stage.views.get(target.id)?.el.classList.add("mind-sweeper-drop-" + target.zone);
    const to = press.finger ? press.ghost?.querySelector(".mind-sweeper-ghost-to") : null;
    if (to) to.textContent = this.destination(target);
  }

  up(e: PointerEvent): void {
    if (e.pointerType === "pen") this.fingers.penAt(false);
    if (e.pointerType === "touch" && this.fingers.up(e, true)) return;
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    // A finger that was still panning fast when it was lifted carries the view on
    const speed = press.kind === "pan" ? press.track?.velocity(e.timeStamp) : null;
    const carry = speed ? panMomentum(speed[0], speed[1]) : null;
    const drop = press.kind === "node" && press.dragging ? press.target : null;
    const clicked = press.kind === "node" && !press.dragging ? press : null;
    const dragId = press.kind === "node" ? press.id : null;
    const dragIds = press.kind === "node" ? press.ids : [];
    // The label of a node that a finger dropped on nothing outlives the press, to go back to its node
    const label = press.kind === "node" && press.dragging && press.finger && !drop ? press.ghost : null;
    if (label && press.kind === "node") press.ghost = null;
    this.cancel();
    if (label && dragId !== null) this.returnLabel(label, dragId);
    if (carry) this.to.viewport.glide(carry.vx, carry.vy, 0, e.clientX, e.clientY);
    if (drop && dragId !== null) {
      const nodes = dragIds.map((id) => this.stage.editor.node(id)).filter((n): n is ReadonlyNode => !!n);
      const target = this.stage.editor.node(drop.id);
      // When one node moved, select it. When several moved, keep them all selected
      if (nodes.length === dragIds.length && target && this.stage.editor.moveAll(nodes, target, drop.zone, dragId)) {
        this.to.layout.show(this.stage.editor.selectedId);
        this.to.map.refresh();
      }
    } else if (clicked?.lifted) {
      // Held and lifted without moving: the menu of that node, at the finger. A finger that moved never gets here
      const node = this.stage.editor.node(clicked.id);
      if (!node) return;
      this.swallowClick();
      this.openNodeMenu(node, { x: e.clientX, y: e.clientY });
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
      this.stage.win.cancelAnimationFrame(press.frame);
      this.stage.views.get(press.id)?.el.classList.remove("is-lifted");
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
    const finger = this.fingers.askedMenu(e);
    // A node that a finger has lifted or is carrying: its menu opens when the finger is lifted without having moved, not now
    const press = this.press;
    if (finger && press?.kind === "node" && (press.lifted || press.dragging)) return void e.preventDefault();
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
      this.fingers.rest();
      this.swallowClick();
    }
    if (!node) {
      // The background: the menu of the whole map. The input is committed first, so the menu knows what can be undone.
      // The selection stays as it is
      this.stage.editor.settleInput("mapMenu");
      this.to.input.focus();
      this.to.menus.showMapMenu({ x: e.clientX, y: e.clientY });
      return;
    }
    this.openNodeMenu(node, { x: e.clientX, y: e.clientY });
  }

  private openNodeMenu(node: ReadonlyNode, at: { x: number; y: number }): void {
    this.stage.editor.settleInput("nodeMenu");
    const current = this.stage.editor.node(node.id);
    if (!current) return;
    // When one of several selected nodes is right-clicked, leave the selection as it is (so they can be copied, cut or deleted together)
    if (!this.stage.editor.picked.includes(current.id)) this.to.commands.select(current);
    this.to.input.focus();
    this.to.menus.showNodeMenu(current, at);
  }
}
