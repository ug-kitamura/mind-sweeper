// Carrying: the pressed node (or all the selected ones) is on its way to another place. A label shows what is carried, the place a drop
// would go to is marked, and by touch the view scrolls at the edges of the map.
import type { ReadonlyNode } from "../../../domain/tree";
import type { DrawnPort, ViewportPort } from "../../ports/parts";
import {
  DropTarget, LABEL_ABOVE, LABEL_LEFT, LABEL_MARGIN, LABEL_START, RETURN_MS, dropTarget, edgeVelocity, labelHit, pointerZone,
} from "../../rules/carry";
import type { Translate } from "../../rules/i18n";
import { POINTERS, PointerKind } from "../../rules/pointer";
import type { Stage } from "../../stage";

export class Carry {
  /** The place a drop would go to now. null when it would go nowhere. */
  target: DropTarget | null = null;
  private label: HTMLElement;
  /** What differs between the mouse and touch. */
  private how: (typeof POINTERS)[PointerKind];
  /** Where the pointer is now. */
  private x = 0;
  private y = 0;
  /** The pointer has gone far enough from where it began for the label to choose a place. */
  private armed = false;
  /** The frame that scrolls the view at an edge (0: none). */
  private frame = 0;

  constructor(
    private stage: Stage,
    private to: { viewport: Pick<ViewportPort, "tx" | "ty" | "scale" | "moveTo">; drawn: Pick<DrawnPort, "draw">; t: Translate },
    private press: { readonly pointer: PointerKind; readonly id: number; readonly x: number; readonly y: number },
    /** The pressed node. The label has its name. */
    node: ReadonlyNode,
    /** All the nodes that move. */
    readonly ids: readonly number[],
    /** Whether the press is still going on. */
    private going: () => boolean,
  ) {
    this.how = POINTERS[press.pointer];
    for (const id of ids) {
      stage.views.get(id)?.el.classList.add("is-dragging");
      // Of several nodes that are carried, some can be far outside the pane
      to.drawn.draw(id);
    }
    const label = stage.root.ownerDocument.createElement("div");
    label.className = "mind-sweeper-ghost";
    label.classList.toggle("is-touch", this.how.dropBy === "label");
    // A label that chooses the place is drawn at the zoom of the map, as the nodes are
    if (this.how.dropBy === "label") label.style.setProperty("--mind-sweeper-label-scale", String(to.viewport.scale));
    label.textContent = (node.text.split("\n")[0] || to.t("untitled")) + (ids.length > 1 ? "  +" + (ids.length - 1) : "");
    stage.root.appendChild(label);
    this.label = label;
  }

  move(e: PointerEvent): void {
    this.x = e.clientX;
    this.y = e.clientY;
    if (Math.hypot(this.x - this.press.x, this.y - this.press.y) >= LABEL_START) this.armed = true;
    this.follow();
    if (this.how.scrollsAtEdge) this.scrollAtEdge();
  }

  /** The nodes were let go, or the press was dropped. `target` stays as it was. */
  end(released: boolean): void {
    this.stage.win.cancelAnimationFrame(this.frame);
    const target = this.target;
    this.mark(null);
    this.target = target;
    for (const id of this.ids) this.stage.views.get(id)?.el.classList.remove("is-dragging");
    if (released && !target && this.how.labelReturns) this.returnLabel();
    else this.label.remove();
  }

  /** Puts the label at the pointer, and marks the place a drop would go to. */
  private follow(): void {
    const rect = this.stage.root.getBoundingClientRect();
    const [x, y] = [this.x - rect.left, this.y - rect.top];
    if (this.how.dropBy === "pointer") {
      // At the lower right of the mouse
      this.label.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
      const on = this.stage.nodeFrom(this.stage.root.ownerDocument.elementFromPoint(this.x, this.y));
      const box = on && this.stage.views.get(on.id)?.el.getBoundingClientRect();
      return this.choose(on && box ? { on, zone: pointerZone(this.x, box) } : null);
    }
    // Above the finger and a little to its left (it would be hidden at the lower right), kept inside the map
    const within = (at: number, size: number, room: number) => Math.max(LABEL_MARGIN, Math.min(at, room - size - LABEL_MARGIN));
    const scale = this.to.viewport.scale;
    const [w, h] = [this.label.offsetWidth * scale, this.label.offsetHeight * scale];
    const left = within(x - LABEL_LEFT - w / 2, w, rect.width);
    const top = within(y - LABEL_ABOVE - h, h, rect.height);
    this.label.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
    const boxes = function* (views: Stage["views"]) {
      // A node that is not drawn is far outside the pane, so not under the label either
      for (const [id, view] of views) if (!view.outside) yield [id, view.el.getBoundingClientRect()] as const;
    };
    const hit = this.armed ? labelHit(this.label.getBoundingClientRect(), boxes(this.stage.views)) : null;
    const on = hit && this.stage.editor.node(hit.on);
    this.choose(hit && on ? { on, zone: hit.zone } : null);
  }

  /** The half of a node that was chosen becomes the target, if it can take the drop. */
  private choose(hit: { on: ReadonlyNode; zone: DropTarget["zone"] } | null): void {
    this.mark(hit && dropTarget(this.ids.map((id) => this.stage.editor.node(id)), hit.on, hit.zone));
  }

  private mark(target: DropTarget | null): void {
    if (this.target) this.stage.views.get(this.target.id)?.el.classList.remove("mind-sweeper-drop-before", "mind-sweeper-drop-child");
    this.target = target;
    if (target) this.stage.views.get(target.id)?.el.classList.add("mind-sweeper-drop-" + target.zone);
  }

  /** While the pointer is at an edge of the map, the view scrolls slowly at a constant speed. Stops by itself away from the edges. */
  private scrollAtEdge(): void {
    if (this.frame) return;
    let last = this.stage.now();
    const step = () => {
      this.frame = 0;
      if (!this.going()) return;
      const now = this.stage.now();
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      const { vx, vy } = edgeVelocity(this.x, this.y, this.stage.root.getBoundingClientRect());
      if (!vx && !vy) return;
      this.to.viewport.moveTo(this.to.viewport.tx + vx * dt, this.to.viewport.ty + vy * dt);
      // The map moved under the label
      this.follow();
      this.frame = this.stage.win.requestAnimationFrame(step);
    };
    this.frame = this.stage.win.requestAnimationFrame(step);
  }

  /** Dropped where it cannot go: the label goes back to the node and disappears. */
  private returnLabel(): void {
    const { label } = this;
    const view = this.stage.views.get(this.press.id);
    if (!view || !this.stage.options.animate) return label.remove();
    const root = this.stage.root.getBoundingClientRect();
    const rect = view.el.getBoundingClientRect();
    label.classList.add("is-returning");
    label.style.transform = `translate(${rect.left - root.left}px, ${rect.top - root.top}px) scale(${this.to.viewport.scale})`;
    this.stage.win.setTimeout(() => label.remove(), RETURN_MS);
  }
}
