// Export: the steps to turn a branch into a picture (wait for things to settle, decide the range, copy the branch, draw the copy). The drawing tool is export-image.
import type { ReadonlyNode } from "../../domain/tree";
import type { CommandsPort, DrawnPort, EdgesPort, InputPort, LayoutPort } from "../ports/parts";
import { Stage, isBoxed } from "../stage";
import { ExportImage, renderWorld, stillCopy } from "../widgets/export-image";

/** An export draws at most this many nodes. Above it the picture takes too long, is too small to read, or cannot be made. */
export const EXPORT_NODE_LIMIT = 2000;

/** What an export attempt gives: the picture, "too-many" when more nodes than the limit would be drawn, null when there is nothing to draw. */
export type ExportOutcome = ExportImage | "too-many" | null;

type Needs = {
  layout: Pick<LayoutPort, "idle" | "place" | "schedule">;
  drawn: Pick<DrawnPort, "on" | "showAll" | "update">;
  edges: Pick<EdgesPort, "draw" | "setExportTop">;
  commands: Pick<CommandsPort, "settleInput">;
  input: Pick<InputPort, "editing">;
};

/** What a node or the root looks like only for a while. It does not belong to the picture. */
const PASSING = [
  "is-selected", "is-picked", "is-dragging", "is-lifted", "mind-sweeper-drop-child", "mind-sweeper-drop-before", "is-outside",
  "is-loading", "is-waiting",
];

/** The copy of a branch that the picture is made from. */
interface BranchCopy {
  /** The copy of the root element. It is on the page until the export ends. */
  root: HTMLElement;
  world: HTMLElement;
  /** The part of the world that the branch takes up. */
  box: { x: number; y: number; w: number; h: number };
}

export class Exporter {
  /** Ends when the export asked for last has ended, whatever became of it. */
  private last: Promise<unknown> = Promise.resolve();
  /** Ends the wait for the pane to be shown. null when no export waits for that. */
  private stopWaiting: (() => void) | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * Turns a node and its visible descendants into a picture at 100% size. Nodes and lines outside the branch, the line coming in from the parent, and the selection color are not drawn.
   * When more nodes than `EXPORT_NODE_LIMIT` would be drawn, no picture is made and the answer is "too-many".
   * Neither the file nor the selection, zoom, position or folds change.
   * The picture is made from a copy of the branch, so what is done on the map after the copying does not reach it.
   * An export asked for during another one waits for it: what is changed on the map for the copying is one state of the whole map, and
   * drawing takes all the time the page has. Each draws the map as it is when its turn comes; null when that map is gone by then.
   * While the pane is not shown the export waits. null too when the view is closed before the copy has been read.
   */
  run(node: ReadonlyNode = this.stage.editor.root): Promise<ExportOutcome> {
    // Now, and again when its turn comes (`settle`): the user can be typing again by then
    this.to.commands.settleInput("exportImage");
    const picture = this.last.then(() => this.draw(node));
    this.last = picture.catch(() => {});
    return picture;
  }

  /** The view is closed: an export that waits for the pane to be shown ends. One that reads its copy finds out by itself (`shown`). */
  destroy(): void {
    this.stopWaiting?.();
  }

  private async draw(node: ReadonlyNode): Promise<ExportOutcome> {
    const top = this.stage.editor.node(node.id);
    if (!top || !(await this.settle(top))) return null;
    let ids = this.branch(top);
    if (!ids.size) return null;
    // Refused before anything on the screen is changed for the picture
    if (ids.size > EXPORT_NODE_LIMIT) return "too-many";
    let copy: BranchCopy;
    try {
      if (this.to.drawn.on) {
        // On a large map most nodes are not drawn. They are drawn for the copy, and laid out once more: one can have got another size meanwhile (a theme, a font)
        this.to.drawn.showAll(true);
        this.to.layout.schedule();
        ids = (await this.settle(top)) ? this.branch(top) : new Set();
        if (!ids.size) return null;
      }
      copy = this.copy(top, ids);
    } finally {
      this.to.drawn.showAll(false);
      // What is far from the pane is hidden again before the next frame is painted
      if (!this.stage.destroyed) this.to.drawn.update();
    }
    try {
      const background = this.stage.win.getComputedStyle(this.stage.root).backgroundColor;
      for (;;) {
        const image = await renderWorld(copy.world, copy.box, background, () => this.shown);
        if (image) return image;
        // The pane was hidden while the copy was read: the sizes read since then are wrong
        if (!(await this.untilShown())) return null;
      }
    } finally {
      copy.root.remove();
    }
  }

  /**
   * Copies the branch as it is now, at 100% size, and leaves the map as it was. It is one step: nothing is painted and nothing is done on
   * the map in between. The copy lies behind the root in the same container, so that every rule of the theme and of styles.css that goes
   * by the elements around the map applies to it too.
   */
  private copy(top: ReadonlyNode, ids: ReadonlySet<number>): BranchCopy {
    const { stage } = this;
    const root = stage.root.cloneNode(false) as HTMLElement;
    const world = stage.world.cloneNode(false) as HTMLElement;
    const lines = stage.svg.cloneNode(false) as SVGSVGElement;
    this.to.edges.setExportTop(top.id);
    try {
      // Nodes that are mid-animation go to their places
      this.to.layout.place(false);
      for (const line of Array.from(stage.svg.children) as SVGElement[]) {
        const id = Number(line.dataset.id);
        // A boxed node has no underline, so nothing is left of the line at the head of the branch
        if (ids.has(id) && (id !== top.id || !isBoxed(top))) lines.appendChild(line.cloneNode(true));
      }
    } finally {
      this.to.edges.setExportTop(null);
      this.to.edges.draw();
    }
    world.appendChild(lines);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [id, v] of stage.views) {
      if (!ids.has(id)) continue;
      const el = stillCopy(v.el);
      el.classList.remove(...PASSING);
      world.appendChild(el);
      minX = Math.min(minX, v.x);
      minY = Math.min(minY, v.y);
      maxX = Math.max(maxX, v.x + v.w);
      maxY = Math.max(maxY, v.y + v.h);
    }
    // The zoom and the position of the view
    world.style.removeProperty("transform");
    root.classList.remove(...PASSING);
    root.classList.add("mind-sweeper-export-copy");
    // Neither the keyboard nor a screen reader comes to it
    root.removeAttribute("tabindex");
    root.setAttribute("aria-hidden", "true");
    root.inert = true;
    root.appendChild(world);
    stage.root.after(root);
    return { root, world, box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
  }

  /**
   * Waits until the pane is shown and rendering and layout have settled (children just unfolded, thumbnails still loading), with no input
   * field open: one that is opened meanwhile is committed too. false once the node is gone (another note, a closed view); then the input
   * field on the map is not this export's business.
   */
  private async settle(top: ReadonlyNode): Promise<boolean> {
    const here = () => !this.stage.destroyed && this.stage.editor.has(top.id);
    do {
      if (!this.shown) {
        await this.untilShown();
        if (!here()) return false;
        // Nothing is laid out in a hidden pane
        this.to.layout.schedule();
      }
      this.to.commands.settleInput("exportImage");
      await this.to.layout.idle();
    } while (here() && (this.to.input.editing || !this.shown));
    return here();
  }

  /** Whether the pane is on the page with a size. In a tab behind another one, and after closing, the browser gives no sizes. */
  private get shown(): boolean {
    return this.stage.root.clientWidth > 0 && this.stage.root.clientHeight > 0;
  }

  /** Waits until the pane is shown. false when the view is closed. */
  private async untilShown(): Promise<boolean> {
    if (!this.shown && !this.stage.destroyed) {
      await new Promise<void>((resolve) => {
        const observer = new this.stage.win.ResizeObserver(() => {
          if (this.shown) this.stopWaiting?.();
        });
        this.stopWaiting = () => {
          this.stopWaiting = null;
          observer.disconnect();
          resolve();
        };
        observer.observe(this.stage.root);
      });
    }
    return !this.stage.destroyed;
  }

  /** The ids of a node and its visible descendants. */
  private branch(top: ReadonlyNode): Set<number> {
    const ids = new Set<number>();
    const visit = (n: ReadonlyNode) => {
      if (!this.stage.views.has(n.id)) return;
      ids.add(n.id);
      if (!n.collapsed) n.children.forEach(visit);
    };
    visit(top);
    return ids;
  }
}
