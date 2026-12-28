// Export: the steps to turn a branch into a picture (wait for things to settle, remove the selection color, decide the range, restore). The drawing tool is export-image.
import type { ReadonlyNode } from "../../domain/tree";
import type { CommandsPort, EdgesPort, LayoutPort, MapPort, NodesPort } from "../ports/parts";
import { Stage, isBoxed } from "../stage";
import { ExportImage, renderWorld } from "../widgets/export-image";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "idle" | "place">;
  nodes: Pick<NodesPort, "sync" | "setExporting">;
  edges: Pick<EdgesPort, "draw" | "setExportTop">;
  commands: Pick<CommandsPort, "settleInput">;
};

export class Exporter {
  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * Turns a node and its visible descendants into a picture at 100% size. Nodes and lines outside the branch, the line coming in from the parent, and the selection color are not drawn.
   * Neither the file nor the selection, zoom, position or folds change.
   */
  async run(node: ReadonlyNode = this.stage.editor.root): Promise<ExportImage | null> {
    this.to.commands.settleInput("exportImage");
    const top = this.stage.editor.node(node.id);
    if (!top || this.stage.destroyed) return null;
    // After rendering and layout have settled (children just unfolded, thumbnails still loading)
    await this.to.layout.idle();
    if (this.stage.destroyed || !this.stage.editor.has(top.id)) return null;
    const ids = new Set<number>();
    const visit = (n: ReadonlyNode) => {
      if (!this.stage.views.has(n.id)) return;
      ids.add(n.id);
      if (!n.collapsed) n.children.forEach(visit);
    };
    visit(top);
    if (!ids.size) return null;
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
    }
  }
}
