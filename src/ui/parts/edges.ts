// 線。親の下線の右端から、子の下線の左端までの曲線と、子の下線。
import { SVG_NS, r } from "../dom";
import type { EdgesPort } from "../ports";
import { Stage, isBoxed } from "../stage";

/**
 * 親の右端 (x1, y1) から子の左端 (x2, y2) までの枝。両端で水平になる 3 次ベジェ曲線 1 本で、下線となめらかにつながる。
 * 制御点を端から離すほど、端での曲がりがゆるくなる。上下に離れた相手ほど遠くに置いて、角を丸くする
 * （近い相手まで遠くに置くと、途中で折れたように見えるので、離れ方に合わせて変える）。
 */
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const w = x2 - x1;
  const steep = Math.abs(y2 - y1) / Math.max(1, Math.abs(w));
  const k = 0.5 + 0.28 * Math.min(1, Math.max(0, (steep - 0.5) / 2.5));
  const dx = w * k;
  return `M${r(x1)},${r(y1)} C${r(x1 + dx)},${r(y1)} ${r(x2 - dx)},${r(y2)} ${r(x2)},${r(y2)}`;
}

export class Edges implements EdgesPort {
  private edges = new Map<number, SVGPathElement>();
  /** エクスポートしている枝の先頭。その線は、親からの曲線を除いて下線だけにする。 */
  private exportTop: number | null = null;

  constructor(private stage: Stage) {}

  setExportTop(id: number | null): void {
    this.exportTop = id;
  }

  remove(id: number): void {
    this.edges.get(id)?.remove();
    this.edges.delete(id);
  }

  draw(): void {
    const { stage } = this;
    const seen = new Set<number>();
    for (const [id, view] of stage.views) {
      const node = stage.editor.node(id);
      const p = stage.pos.get(id);
      const parentView = node?.parent ? stage.views.get(node.parent.id) : undefined;
      if (!node || !p || !parentView) continue;
      seen.add(id);
      let path = this.edges.get(id);
      if (!path) {
        path = stage.root.ownerDocument.createElementNS(SVG_NS, "path");
        path.dataset.id = String(id);
        stage.svg.appendChild(path);
        this.edges.set(id, path);
      }
      // 親の下線の右端から自分の下線の左端までの曲線と、自分の下線を 1 本の線として描く。
      // 別々に描くと、つなぎ目で位置や濃さがずれる。
      // 枠で囲むノード（ルートと見出し）は下線が無く、枠の左右の中央につなぐ
      const x1 = parentView.x + parentView.w;
      const y1 = isBoxed(node.parent!) ? parentView.y + parentView.h / 2 : parentView.y + parentView.h - 0.5;
      const x2 = view.x;
      const boxed = isBoxed(node);
      const y2 = boxed ? view.y + view.h / 2 : view.y + view.h - 0.5;
      // エクスポートしている枝の先頭は、親からの曲線を除いて、下線だけにする
      const lead = this.exportTop === id ? `M${r(x2)} ${r(y2)}` : curve(x1, y1, x2, y2);
      // 区切り線は、枝の先に、そのまま線を引く（枝と線を、同じ太さの 1 本の点線にする）
      const rule = node.kind === "rule";
      path.setAttribute("d", lead + (boxed && !rule ? "" : ` H${r(x2 + view.w)}`));
      path.setAttribute("class", rule ? "mind-sweeper-edge is-rule" : "mind-sweeper-edge");
    }
    for (const [id, path] of this.edges) {
      if (!seen.has(id)) {
        path.remove();
        this.edges.delete(id);
      }
    }
  }
}
