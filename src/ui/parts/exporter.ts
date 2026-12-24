// エクスポート。枝を絵にする段取り（落ち着くのを待つ、選択の色を外す、範囲を決める、元に戻す）。絵にする道具は export-image。
import type { ReadonlyNode } from "../../domain/tree";
import { ExportImage, renderWorld } from "../export-image";
import type { EdgesPort, LayoutPort, MapPort, NodesPort } from "../ports";
import { Stage, isBoxed } from "../stage";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "idle" | "place">;
  nodes: Pick<NodesPort, "sync" | "setExporting">;
  edges: Pick<EdgesPort, "draw" | "setExportTop">;
};

export class Exporter {
  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * ノードと、見えている子孫を、100% の大きさの絵にする。枝の外のノードと線、親から入ってくる線、選択の色は写さない。
   * ファイルも、選択・倍率・位置・開閉も変えない。
   */
  async run(node: ReadonlyNode = this.stage.editor.root): Promise<ExportImage | null> {
    this.stage.editor.settleInput("exportImage");
    const top = this.stage.editor.node(node.id);
    if (!top || this.stage.destroyed) return null;
    // 描画と配置が落ち着いてから（開いたばかりの子、読み込み中のサムネイル）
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
      // 選択の見た目を外し、動いている途中のノードを置き場所に置く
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
