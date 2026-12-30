// Pointer: receives the events of the pointer, gathers the facts, asks the rules (rules/pointer.ts) and carries out what they answer.
// The files beside this one do the things that go on for a while: the pan (pan.ts), the hold (hold.ts), carrying nodes (carry.ts) and
// what several fingers do (touches.ts). This file owns the press: there is one at a time, and `end` cleans up whatever it had started.
import type { ReadonlyNode } from "../../../domain/tree";
import type { MenuPort } from "../../ports/host";
import type { CommandsPort, DrawnPort, InputPort, KeysPort, NodesPort, RangePort, ThumbsPort, ViewportPort } from "../../ports/parts";
import type { Translate } from "../../rules/i18n";
import { MOVE_START, NodePlace, PointerKind, ReleaseStep, menuSelects, onFirstMove, onHold, onMenuRequest, onNodePress, onPress, onRelease } from "../../rules/pointer";
import type { Stage } from "../../stage";
import { Carry } from "./carry";
import { Hold, editWhole } from "./hold";
import { Pan } from "./pan";
import { Touches } from "./touches";

type Needs = {
  viewport: Pick<ViewportPort, "tx" | "ty" | "scale" | "moveTo" | "stopPan" | "releaseCenter" | "pinch" | "glide">;
  input: Pick<InputPort, "editing" | "focus">;
  drawn: Pick<DrawnPort, "draw">;
  range: Pick<RangePort, "setFieldRange" | "openEditMenu">;
  keys: Pick<KeysPort, "openMenuOnce">;
  thumbs: Pick<ThumbsPort, "openViewer">;
  nodes: Pick<NodesPort, "isLong">;
  commands: Pick<
    CommandsPort,
    "run" | "settleInput" | "select" | "restoreSelection" | "pickRange" | "togglePick" | "selection" | "edit" | "moveNodes" | "toggleFold"
  >;
  menus: Pick<MenuPort, "showNodeMenu" | "showMapMenu">;
  t: Translate;
};

/** How long the click that follows a press is waited for (ms). */
const CLICK_WAIT_MS = 400;

/** A node was pressed, and it is not decided yet, or the node is being carried. */
interface NodePress {
  readonly kind: "node";
  readonly pointerId: number;
  readonly pointer: PointerKind;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Where the press landed, and whether on a link, as the rules count it. */
  readonly place: NodePlace;
  readonly onLink: boolean;
  /** The index, within the node, of the thumbnail pressed. */
  readonly mediaIndex: number;
  /** Whether it was already the selected node when pressed. */
  readonly wasSelected: boolean;
  /** Whether it was one of several selected nodes when pressed. */
  readonly group: boolean;
  /** What was selected when it was pressed, in the order selected. The undo of a fold made with the dot brings it back. */
  readonly selectedBefore: readonly number[];
  readonly hold: Hold;
  /** The nodes on their way to another place. null until the press has moved. */
  carry: Carry | null;
}

export class Pointer {
  private press: Pan | NodePress | null = null;
  private touches: Touches;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.touches = new Touches(stage, to.viewport, to.commands, () => this.cancel());
  }

  // ------------------------------------------------------------------ The events

  down(e: PointerEvent): void {
    const target = e.target as HTMLElement;
    const field = target.closest(".mind-sweeper-field, .mind-sweeper-suggest");
    const node = field ? null : this.stage.nodeFrom(target);
    const place = field ? "field" : node ? "node" : "background";
    const does = onPress({ button: e.button, place, presenting: this.stage.editor.readOnly });
    // Blocking the default of a press that is Obsidian's would break its back and forward, so nothing at all is done to it
    if (does === "pass") return;
    if (does === "block") return e.preventDefault();
    this.to.viewport.releaseCenter();
    this.touches.penAt(e, true);
    if (does === "nothing" || !this.touches.down(e)) return;
    if (node && does === "node") return this.pressNode(e, target, node.id);
    this.to.commands.settleInput("pressCanvas");
    this.to.input.focus();
    this.startPan(e, { x: e.clientX, y: e.clientY });
    this.to.viewport.stopPan();
    e.preventDefault();
  }

  move(e: PointerEvent): void {
    if (this.touches.move(e)) return;
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    if (press.kind === "pan") return press.move(e);
    if (!press.carry) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < MOVE_START) return;
      this.firstMove(e, press);
    }
    press.carry?.move(e);
  }

  up(e: PointerEvent): void {
    this.touches.penAt(e, false);
    if (this.touches.up(e, true)) return;
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    this.end(true);
    if (press.kind === "pan") {
      const speed = press.momentum(e.timeStamp);
      if (speed) this.to.viewport.glide(speed.vx, speed.vy, 0, e.clientX, e.clientY);
    } else if (press.carry) this.drop(press, press.carry);
    else this.release(e, press);
  }

  /** The pointer was taken away (the system took over the touch, for example). Whatever was in progress is dropped. */
  lost(e: PointerEvent): void {
    this.touches.penAt(e, false);
    if (this.touches.up(e, false)) return;
    if (this.press?.pointerId === e.pointerId) this.cancel();
  }

  contextMenu(e: MouseEvent): void {
    e.preventDefault();
    const target = e.target as HTMLElement;
    const field = target.closest<HTMLElement>(".mind-sweeper-field");
    const node = field ? null : this.stage.nodeFrom(target);
    const press = this.press;
    const answer = onMenuRequest({
      pointer: this.touches.menuFrom(e),
      button: e.button,
      place: field ? "field" : node ? "node" : "background",
      presenting: this.stage.editor.readOnly,
      held: press?.kind === "node" && (press.hold.lifted || press.carry !== null),
    });
    switch (answer.menu) {
      case "none":
        return;
      case "text": {
        // Editing continues while the menu is open
        if (!field || this.to.input.editing?.field !== field) return;
        const rect = field.getBoundingClientRect();
        this.to.range.openEditMenu(answer.at === "pointer" ? { x: e.clientX, y: e.clientY } : { x: rect.left + 8, y: rect.bottom + 2 });
        return;
      }
      case "selectedNode":
        // Just one per key press
        return this.to.keys.openMenuOnce();
    }
    if (answer.endsPress) {
      this.cancel();
      this.touches.rest();
      this.swallowClick();
    }
    if (node) return this.openNodeMenu(node, { x: e.clientX, y: e.clientY });
    // The input is committed first, so the menu knows what can be undone. The selection stays as it is
    this.to.commands.settleInput("mapMenu");
    this.to.input.focus();
    this.to.menus.showMapMenu({ x: e.clientX, y: e.clientY });
  }

  /** Drops what is in progress while pressed (the wait for a hold, the label of the carried nodes). */
  cancel(): void {
    this.end(false);
  }

  /** The map takes no input for a while (the spinner). What is in progress is dropped, and fingers that stay on the map do nothing until they are lifted. */
  interrupt(): void {
    this.cancel();
    this.touches.rest();
  }

  // ------------------------------------------------------------------ The press

  private pressNode(e: PointerEvent, target: HTMLElement, id: number): void {
    const { editor } = this.stage;
    this.to.commands.settleInput("pressNode");
    // Settling can remove the node (a new one without a title)
    const node = editor.node(id);
    if (!node) return;
    this.to.input.focus();
    const thumb = target.closest<HTMLElement>(".mind-sweeper-thumb");
    const pointer = this.touches.kindOf(e);
    const group = editor.picked.includes(node.id);
    const wasSelected = !group && node.id === editor.selectedId;
    const selectedBefore = editor.picked.length ? [...editor.picked] : [editor.selectedId];
    const answer = onNodePress({
      pointer,
      place: thumb
        ? "media"
        : target.closest(".mind-sweeper-fold, .mind-sweeper-more")
          ? "fold"
          : target.closest(".mind-sweeper-check")
            ? "check"
            : "node",
      onLink: !!target.closest("a, input, button"),
      shift: e.shiftKey,
      ctrl: e.ctrlKey || e.metaKey,
      presenting: editor.readOnly,
      root: !node.parent,
      group,
    });
    if (answer.do === "pickRange") return this.to.commands.pickRange(node);
    if (answer.do === "togglePick") return this.to.commands.togglePick(node);
    if (answer.selects) this.to.commands.select(node);
    const press: NodePress = {
      kind: "node", pointerId: e.pointerId, pointer, id: node.id, x: e.clientX, y: e.clientY, place: answer.place, onLink: answer.onLink,
      mediaIndex: Number(thumb?.dataset.index ?? 0), wasSelected, group, selectedBefore, hold: new Hold(this.stage, node.id), carry: null,
    };
    this.press = press;
    if (answer.hold !== "nothing") press.hold.wait(() => this.held(press));
    // Keep a drag from a thumbnail from becoming the browser's image drag
    if (thumb) e.preventDefault();
  }

  /** The node was held without moving. */
  private held(press: NodePress): void {
    if (this.press !== press || this.stage.destroyed) return;
    const node = this.stage.editor.node(press.id);
    const does = onHold({ pointer: press.pointer, place: press.place, root: !!node && !node.parent, presenting: this.stage.editor.readOnly });
    if (does === "lift") press.hold.lift();
    if (does !== "edit") return;
    // Releasing the button does not trigger what a click does, such as folding
    this.cancel();
    if (node) editWhole(this.stage, this.to, node);
  }

  /** The press has moved far enough: it is neither a click nor a hold any more. */
  private firstMove(e: PointerEvent, press: NodePress): void {
    press.hold.stopWaiting();
    const node = this.stage.editor.node(press.id);
    if (!node) return this.cancel();
    const does = onFirstMove({
      pointer: press.pointer,
      onLink: press.onLink,
      root: !node.parent,
      presenting: this.stage.editor.readOnly,
      lifted: press.hold.lifted,
    });
    if (does === "stop") return this.cancel();
    if (does === "pan") {
      // The press stops being a press on a node here, so its hold ends too: a lifted root must not stay marked while the view pans
      press.hold.end();
      return this.startPan(e, press);
    }
    // With several selected, all of them move (without descendants, in document order)
    const ids = press.group ? this.to.commands.selection().map((n) => n.id) : [node.id];
    this.grab(e, "is-dragging");
    press.carry = new Carry(this.stage, this.to, press, node, ids, () => this.press === press);
  }

  /** The view follows the pointer from here on. from is where the press began. */
  private startPan(e: PointerEvent, from: { x: number; y: number }): void {
    this.press = new Pan(this.to.viewport, e.pointerId, from, this.touches.tracker(e, [e.clientX, e.clientY]));
    this.grab(e, "is-panning");
  }

  /** The events of the pointer come to the map also when it leaves it, until `end`. */
  private grab(e: PointerEvent, look: "is-panning" | "is-dragging"): void {
    this.stage.root.setPointerCapture(e.pointerId);
    this.stage.root.classList.add(look);
  }

  /** Ends the press and cleans up. released: the pointer was lifted; otherwise the press is dropped. */
  private end(released: boolean): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    const { root } = this.stage;
    if (root.hasPointerCapture(press.pointerId)) root.releasePointerCapture(press.pointerId);
    root.classList.remove("is-panning", "is-dragging");
    if (press.kind === "pan") return;
    press.hold.end();
    if (press.carry) press.carry.end(released);
    // A press that took the place of another one (a second pointer) takes the mark the other had left on the same node
    else this.stage.views.get(press.id)?.el.classList.remove("is-dragging");
  }

  // ------------------------------------------------------------------ The release

  /** Carried nodes were let go. */
  private drop(press: NodePress, carry: Carry): void {
    if (!carry.target) return;
    const nodes = carry.ids.map((id) => this.stage.editor.node(id)).filter((n): n is ReadonlyNode => !!n);
    const target = this.stage.editor.node(carry.target.id);
    // When one node moved, select it. When several moved, keep them all selected
    if (nodes.length === carry.ids.length && target) this.to.commands.moveNodes(nodes, target, carry.target.zone, press.id);
  }

  /** A node was released without having moved. */
  private release(e: PointerEvent, press: NodePress): void {
    const node = this.stage.editor.node(press.id);
    if (!node) return;
    const steps = onRelease({
      pointer: press.pointer,
      button: e.button,
      place: press.place,
      onLink: press.onLink,
      wasSelected: press.wasSelected,
      group: press.group,
      hasChildren: node.children.length > 0,
      tall: this.to.nodes.isLong(node),
      presenting: this.stage.editor.readOnly,
      root: !node.parent,
      lifted: press.hold.lifted,
    });
    for (const step of steps) this.carryOut(step, node, press, e);
  }

  private carryOut(step: ReleaseStep, node: ReadonlyNode, press: NodePress, e: PointerEvent): void {
    switch (step) {
      case "select":
        return this.to.commands.select(node);
      case "openViewer":
        return this.to.thumbs.openViewer(node, press.mediaIndex);
      case "openNodeMenu":
        this.swallowClick();
        return this.openNodeMenu(node, { x: e.clientX, y: e.clientY });
      case "toggleFold":
        return this.to.commands.toggleFold(node, press.selectedBefore);
      default:
        this.to.commands.run(step, node);
    }
  }

  private openNodeMenu(node: ReadonlyNode, at: { x: number; y: number }): void {
    this.to.commands.settleInput("nodeMenu");
    const current = this.stage.editor.node(node.id);
    if (!current) return;
    if (menuSelects({ group: this.stage.editor.picked.includes(current.id) })) this.to.commands.select(current);
    this.to.input.focus();
    this.to.menus.showNodeMenu(current, at);
  }

  /** The click that follows a press that already did its work (a menu opened) must not open a link under it. */
  private swallowClick(): void {
    const root = this.stage.root;
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    root.addEventListener("click", stop, { capture: true, once: true });
    this.stage.win.setTimeout(() => root.removeEventListener("click", stop, true), CLICK_WAIT_MS);
  }
}
