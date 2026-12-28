// Lines: the curve from the right end of the parent's underline to the left end of the child's underline, and the child's underline.
import type { EdgesPort } from "../ports/parts";
import { Stage, isBoxed } from "../stage";
import { SVG_NS, r } from "../widgets/dom";

/**
 * The branch from the parent's right end (x1, y1) to the child's left end (x2, y2). One cubic Bézier curve, horizontal at both ends, joins the underlines smoothly.
 * The farther the control points are from the ends, the gentler the bend there. They are placed farther for nodes farther apart vertically, to round the corner
 * (placing them far for near nodes too would look like a kink midway, so it varies with the distance).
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
  /** The head of the branch being exported. Its line is the underline only, without the curve from the parent. */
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
      // Draws the curve from the right end of the parent's underline to the left end of its own underline, and its own underline, as one line.
      // Drawn separately, position and darkness would be off at the joint.
      // Boxed nodes (the root and headings) have no underline and connect at the middle of the box's left and right sides
      const x1 = parentView.x + parentView.w;
      const y1 = isBoxed(node.parent!) ? parentView.y + parentView.h / 2 : parentView.y + parentView.h - 0.5;
      const x2 = view.x;
      const boxed = isBoxed(node);
      const y2 = boxed ? view.y + view.h / 2 : view.y + view.h - 0.5;
      // The head of the branch being exported gets the underline only, without the curve from the parent
      const lead = this.exportTop === id ? `M${r(x2)} ${r(y2)}` : curve(x1, y1, x2, y2);
      // A rule is drawn as a line continuing from the branch (the branch and the rule are one dotted line of the same thickness)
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
