// Lines: the curve from the right end of the parent's underline to the left end of the child's underline, and the child's underline.
import type { DrawnPort, EdgesPort } from "../ports/parts";
import { Box, branchBox, touches } from "../rules/camera";
import { Stage, isBoxed } from "../stage";
import { r } from "../widgets/dom";

type Needs = {
  drawn: Pick<DrawnPort, "on">;
};

/** The numbers and the kind a line is drawn from. */
interface Shape {
  /** The right end of the parent's underline. null for the head of the branch being exported: the underline only, without the curve from the parent. */
  from: { x: number; y: number } | null;
  x: number;
  y: number;
  /** The right end of its own underline. null for a boxed node, which has none. */
  end: number | null;
  rule: boolean;
}

/** One line, and what is drawn of it. */
interface Edge {
  path: SVGPathElement;
  shape: Shape;
  /** The part of the map it reaches over. */
  box: Box;
  /** The path on the page is behind the shape. */
  stale: boolean;
  /** Not drawn, because it does not reach near the pane of a large map. */
  outside: boolean;
}

const sameShape = (a: Shape, b: Shape): boolean =>
  a.x === b.x && a.y === b.y && a.end === b.end && a.rule === b.rule && a.from?.x === b.from?.x && a.from?.y === b.from?.y;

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

/** Writes the shape of a line to its path. What did not change is not written again. */
function write(edge: Edge): void {
  if (!edge.stale) return;
  edge.stale = false;
  const { from, x, y, end, rule } = edge.shape;
  const lead = from ? curve(from.x, from.y, x, y) : `M${r(x)} ${r(y)}`;
  edge.path.setAttribute("d", lead + (end === null ? "" : ` H${r(end)}`));
  // A rule is drawn as a line continuing from the branch (the branch and the rule are one dotted line of the same thickness)
  edge.path.classList.toggle("is-rule", rule);
}

export class Edges implements EdgesPort {
  private edges = new Map<number, Edge>();
  /** The head of the branch being exported. Its line is the underline only, without the curve from the parent. */
  private exportTop: number | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  setExportTop(id: number | null): void {
    this.exportTop = id;
  }

  remove(id: number): void {
    this.edges.get(id)?.path.remove();
    this.edges.delete(id);
  }

  draw(): void {
    const { stage } = this;
    // On a large map the paths are written by `drawIn`, when it is known which of them are drawn
    const later = this.to.drawn.on;
    const seen = new Set<number>();
    for (const [id, view] of stage.views) {
      const node = stage.editor.node(id);
      const p = stage.pos.get(id);
      const parentView = node?.parent ? stage.views.get(node.parent.id) : undefined;
      if (!node || !p || !parentView) continue;
      seen.add(id);
      // Draws the curve from the right end of the parent's underline to the left end of its own underline, and its own underline, as one line.
      // Drawn separately, position and darkness would be off at the joint.
      // Boxed nodes (the root and headings) have no underline and connect at the middle of the box's left and right sides
      const boxed = isBoxed(node);
      const rule = node.kind === "rule";
      const shape: Shape = {
        from:
          this.exportTop === id
            ? null
            : {
                x: parentView.x + parentView.w,
                y: isBoxed(node.parent!) ? parentView.y + parentView.h / 2 : parentView.y + parentView.h - 0.5,
              },
        x: view.x,
        y: boxed ? view.y + view.h / 2 : view.y + view.h - 0.5,
        end: boxed && !rule ? null : view.x + view.w,
        rule,
      };
      const box = branchBox(parentView, view);
      let edge = this.edges.get(id);
      if (!edge) {
        // One class only: Obsidian's createSvg throws on a space (docs/design-notes.md, "How elements are made")
        const path = stage.svg.createSvg("path", "mind-sweeper-edge");
        path.classList.toggle("is-outside", later);
        path.dataset.id = String(id);
        edge = { path, shape, box, stale: true, outside: later };
        this.edges.set(id, edge);
      } else {
        if (!sameShape(edge.shape, shape)) edge.stale = true;
        edge.shape = shape;
        edge.box = box;
      }
      if (!later) write(edge);
    }
    for (const [id, edge] of this.edges) {
      if (!seen.has(id)) {
        edge.path.remove();
        this.edges.delete(id);
      }
    }
  }

  drawIn(area: Box | null): void {
    for (const edge of this.edges.values()) {
      const outside = area !== null && !touches(edge.box, area);
      if (!outside) write(edge);
      if (outside === edge.outside) continue;
      edge.outside = outside;
      edge.path.classList.toggle("is-outside", outside);
    }
  }
}
