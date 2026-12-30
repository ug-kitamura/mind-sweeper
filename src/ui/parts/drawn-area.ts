// What is drawn: on a large map, only the nodes and lines near the pane (openspec/specs/map-appearance). The others keep their elements,
// with `display: none`, so the browser neither lays them out, paints them nor looks for the pointer in them.
import type { DrawnPort, EdgesPort, FinderPort, InputPort, ViewportPort } from "../ports/parts";
import { DRAW_MARGIN, MANY_NODES, drawnArea, touches } from "../rules/camera";
import { NodeView, Stage, writePlace } from "../stage";

type Needs = {
  viewport: Pick<ViewportPort, "tx" | "ty" | "scale">;
  edges: Pick<EdgesPort, "drawIn">;
  input: Pick<InputPort, "editing">;
  finder: Pick<FinderPort, "drawnAgain">;
};

/** The class of a node and of a line that is not drawn (styles.css). */
const OUTSIDE = "is-outside";

export class DrawnArea implements DrawnPort {
  /** The pane's size, as last read by the layout. null before that. */
  private pane: { width: number; height: number } | null = null;
  /** Something may be hidden: the last `update` was for a large map. */
  private hiding = false;
  /** Everything is drawn, for an export to copy it. */
  private all = false;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  get on(): boolean {
    return !this.all && this.stage.views.size > MANY_NODES;
  }

  /** It runs on every step of the view, over every node: it compares numbers of the records and reads nothing from the page. */
  update(pane?: { width: number; height: number }): void {
    if (pane) this.pane = pane;
    const { stage } = this;
    if (!this.on) return this.drawAll();
    if (!this.pane) return;
    this.hiding = true;
    const area = drawnArea(this.to.viewport, this.pane.width, this.pane.height, DRAW_MARGIN);
    const editing = this.to.input.editing?.id;
    const selected = stage.editor.selectedId;
    // A link in a node can have the focus. Hidden, it would lose it, and with it the map would lose the keys
    const focused = stage.nodeFrom(stage.root.ownerDocument.activeElement)?.id;
    const again: number[] = [];
    for (const [id, view] of stage.views) {
      const keep =
        touches(view, area) || view.unmeasured || view.hasMedia || id === selected || id === editing || id === focused ||
        // It was drawn when it was picked up. The page is asked last, and not for the thousands of nodes that are hidden already
        (!view.outside && view.el.classList.contains("is-dragging"));
      if (keep) {
        if (view.outside) again.push(id);
        this.show(view);
      } else if (!view.outside) {
        view.outside = true;
        view.el.classList.add(OUTSIDE);
      }
    }
    this.to.edges.drawIn(area);
    if (again.length) this.to.finder.drawnAgain(again);
  }

  draw(id: number): void {
    const view = this.stage.views.get(id);
    if (!view?.outside) return;
    this.show(view);
    // The next `update` finds it drawn already
    this.to.finder.drawnAgain([id]);
  }

  showAll(on: boolean): void {
    this.all = on;
    if (on) this.drawAll();
  }

  private drawAll(): void {
    if (!this.hiding) return;
    this.hiding = false;
    const again: number[] = [];
    for (const [id, view] of this.stage.views) {
      if (view.outside) again.push(id);
      this.show(view);
    }
    this.to.edges.drawIn(null);
    if (again.length) this.to.finder.drawnAgain(again);
  }

  private show(view: NodeView): void {
    // A node that is not placed yet gets its place from the layout first
    if (view.placed) writePlace(view);
    if (!view.outside) return;
    view.outside = false;
    view.el.classList.remove(OUTSIDE);
  }
}
