// Export: the steps to turn a branch into a picture (wait for things to settle, remove the selection color, decide the range, restore). The drawing tool is export-image.
import type { ReadonlyNode } from "../../domain/tree";
import type { CommandsPort, DrawnPort, EdgesPort, InputPort, LayoutPort, MapPort, NodesPort } from "../ports/parts";
import { Stage, isBoxed } from "../stage";
import { ExportImage, renderWorld } from "../widgets/export-image";

/** An export draws at most this many nodes. Above it the picture takes too long, is too small to read, or cannot be made. */
export const EXPORT_NODE_LIMIT = 2000;

/** What an export attempt gives: the picture, "too-many" when more nodes than the limit would be drawn, null when there is nothing to draw. */
export type ExportOutcome = ExportImage | "too-many" | null;

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "idle" | "place" | "schedule">;
  drawn: Pick<DrawnPort, "on" | "showAll">;
  nodes: Pick<NodesPort, "sync" | "setExporting">;
  edges: Pick<EdgesPort, "draw" | "setExportTop">;
  commands: Pick<CommandsPort, "settleInput">;
  input: Pick<InputPort, "editing">;
};

export class Exporter {
  /** Ends when the export asked for last has ended, whatever became of it. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * Turns a node and its visible descendants into a picture at 100% size. Nodes and lines outside the branch, the line coming in from the parent, and the selection color are not drawn.
   * When more nodes than `EXPORT_NODE_LIMIT` would be drawn, no picture is made and the answer is "too-many".
   * Neither the file nor the selection, zoom, position or folds change.
   * An export asked for during another one waits for it: what is changed on the map for a picture is one state of the whole map, and the
   * end of one would switch it off under the other. Each draws the map as it is when its turn comes; null when that map is gone by then.
   */
  run(node: ReadonlyNode = this.stage.editor.root): Promise<ExportOutcome> {
    // Now, and again when its turn comes (`settle`): the user can be typing again by then
    this.to.commands.settleInput("exportImage");
    const picture = this.last.then(() => this.draw(node));
    this.last = picture.catch(() => {});
    return picture;
  }

  private async draw(node: ReadonlyNode): Promise<ExportOutcome> {
    const top = this.stage.editor.node(node.id);
    if (!top || this.stage.destroyed) return null;
    await this.settle(top);
    if (this.stage.destroyed || !this.stage.editor.has(top.id)) return null;
    let ids = this.branch(top);
    if (!ids.size) return null;
    // Refused before anything on the screen is changed for the picture
    if (ids.size > EXPORT_NODE_LIMIT) return "too-many";
    if (this.to.drawn.on) {
      // On a large map most nodes are not drawn. They are drawn for the picture, and laid out once more: one can have got another size meanwhile (a theme, a font)
      this.to.drawn.showAll(true);
      this.to.layout.schedule();
      await this.settle(top);
      ids = this.stage.destroyed || !this.stage.editor.has(top.id) ? new Set() : this.branch(top);
      if (!ids.size) {
        this.to.drawn.showAll(false);
        return null;
      }
    }
    this.to.nodes.setExporting(true);
    this.to.edges.setExportTop(top.id);
    try {
      // Remove the look of the selection and put nodes that are mid-animation at their places
      for (const id of ids) this.to.nodes.sync(this.stage.editor.node(id)!, this.stage.editor.node(id)!.parent ? 1 : 0);
      this.to.layout.place(false);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const id of ids) {
        const v = this.stage.views.get(id)!;
        minX = Math.min(minX, v.x);
        minY = Math.min(minY, v.y);
        maxX = Math.max(maxX, v.x + v.w);
        maxY = Math.max(maxY, v.y + v.h);
      }
      const style = this.stage.win.getComputedStyle(this.stage.root);
      return await renderWorld(
        this.stage.world,
        { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
        style.backgroundColor,
        (el) => {
          const id = el.dataset?.id;
          if (id === undefined) return true;
          if (el.parentNode === this.stage.world) return ids.has(Number(id));
          if (el.parentNode === this.stage.svg) return ids.has(Number(id)) && (Number(id) !== top.id || !isBoxed(top));
          return true;
        },
      );
    } finally {
      this.to.nodes.setExporting(false);
      this.to.edges.setExportTop(null);
      if (!this.stage.destroyed) {
        this.to.edges.draw();
        this.to.map.refresh();
      }
      // The layout that `refresh` asked for hides again what is far from the pane
      this.to.drawn.showAll(false);
    }
  }

  /**
   * Waits until rendering and layout have settled (children just unfolded, thumbnails still loading), with no input field open: one that is
   * opened meanwhile is committed too. Once the note of the node is gone, the input field on the map is not this export's business.
   */
  private async settle(top: ReadonlyNode): Promise<void> {
    const here = () => !this.stage.destroyed && this.stage.editor.has(top.id);
    do {
      this.to.commands.settleInput("exportImage");
      await this.to.layout.idle();
    } while (here() && this.to.input.editing);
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
