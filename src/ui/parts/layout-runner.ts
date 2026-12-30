// Layout: measures node sizes, decides positions (the rules are in domain/layout), places and animates them.
import { DEFAULT_LAYOUT, layoutTree } from "../../domain/layout";
import { visibleKids } from "../../domain/navigation";
import type { DrawnPort, EdgesPort, FinderPort, InputPort, LayoutPort, NodesPort, ViewportPort } from "../ports/parts";
import { MANY_NODES } from "../rules/camera";
import { ANIMATION_MS, Stage, writePlace } from "../stage";

type Needs = {
  viewport: Pick<
    ViewportPort,
    "scale" | "restoreOrFit" | "resized" | "follow" | "reveal" | "settleCenter" | "applyTransform" | "markBaseline" | "stepPan" | "extendRefit"
  >;
  nodes: Pick<NodesPort, "pending" | "sizesDiffer" | "measureAll">;
  edges: Pick<EdgesPort, "draw">;
  drawn: Pick<DrawnPort, "on" | "update">;
  input: Pick<InputPort, "editing">;
  finder: Pick<FinderPort, "repaint">;
};

/** The minimum and maximum length of a rule (px). The default length when there is no node in the same column (144px) is in styles.css. */
const RULE_MIN_WIDTH = 96;
const RULE_MAX_WIDTH = 480;
/**
 * How finely sizes are measured: steps per px. Read at another zoom, the same size comes out about a thousandth of a pixel different, and
 * that can move nodes by a whole pixel. On a large map each layout measures other nodes, so there sizes are rounded to the 64ths the browser
 * cuts them to, and a size does not depend on when it was measured.
 */
const SIZE_STEPS = 1000;
const SIZE_STEPS_MANY = 64;

export class LayoutRunner implements LayoutPort {
  needsFit = true;
  private fitDeadline = 0;
  /** How long the requested fit waits for rendering (ms), to start that wait again after a hold. */
  private fitWait = 0;
  /** The node to bring into view on the next layout. */
  private revealId: number | null = null;
  /** The node to center on screen on the next layout. */
  private centerId: number | null = null;
  /** Since when nothing is laid out, because nodes are waiting for their elements (`hold`). null when it is not held. */
  private heldSince: number | null = null;
  /** When the last hold ended. */
  private releasedAt = 0;
  private layoutQueued = false;
  /** Whether the queued layout was asked for by something other than a style change that Obsidian reported. */
  private layoutAsked = false;
  /** Obsidian reported a style change, and the next layout looks whether it changed the size of the nodes. */
  private styleChange = false;
  private tickQueued = false;
  private frame = 0;
  private animation: { start: number; from: Map<number, { x: number; y: number }> } | null = null;
  private rootObserver: ResizeObserver;
  /** The part of the page that can be seen (the visual viewport). null where there is no on-screen keyboard and where the browser has none. */
  private seen: VisualViewport | null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.rootObserver = new stage.win.ResizeObserver(this.onPaneResize);
    this.rootObserver.observe(stage.root);
    // The on-screen keyboard shrinks only the visual viewport. The node being edited is then brought back into what can still be seen
    this.seen = stage.profile.screenKeyboard ? (stage.win.visualViewport ?? null) : null;
    this.seen?.addEventListener("resize", this.onSeenResize);
  }

  private onPaneResize = (): void => {
    // On a large map a pane that has grown shows places where nothing is drawn yet. They are drawn before this frame is painted; the layout is a frame later
    const { clientWidth: width, clientHeight: height } = this.stage.root;
    if (width && height && this.to.drawn.on) this.to.drawn.update({ width, height });
    this.schedule();
  };

  private onSeenResize = (): void => {
    const editing = this.to.input.editing;
    if (!editing) return;
    this.revealId = editing.id;
    this.schedule();
  };

  destroy(): void {
    this.seen?.removeEventListener("resize", this.onSeenResize);
    this.rootObserver.disconnect();
    this.stage.win.cancelAnimationFrame(this.frame);
  }

  show(id: number): void {
    this.revealId = id;
  }

  centerOn(id: number): void {
    this.centerId = id;
  }

  requestFit(waitMs: number): void {
    this.needsFit = true;
    this.fitWait = waitMs;
    this.fitDeadline = waitMs > 0 ? this.stage.now() + waitMs : 0;
    // While waiting, nodes that are not placed yet are not shown (they would sit at the root's place)
    this.stage.root.classList.toggle("is-waiting", waitMs > 0);
    // When rendering finishes it schedules a layout itself. This one is for rendering that takes longer than the wait
    if (waitMs > 0) this.stage.win.setTimeout(() => this.schedule(), waitMs + 50);
  }

  schedule(): void {
    this.layoutAsked = true;
    this.queue();
  }

  /** The look of the app changed (a theme, a CSS snippet, a font). Everything is laid out again only if that changed the size of a node. */
  styleChanged(): void {
    this.styleChange = true;
    this.queue();
  }

  private queue(): void {
    if (this.layoutQueued || this.stage.destroyed) return;
    this.layoutQueued = true;
    this.frame = this.stage.win.requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layout();
    });
  }

  hold(on: boolean): void {
    if (on === (this.heldSince !== null)) return;
    const now = this.stage.now();
    if (on) {
      this.heldSince = now;
      return;
    }
    const held = now - this.heldSince!;
    this.heldSince = null;
    this.releasedAt = now;
    // Making the nodes can have used up the time in which they are rendered, and the time in which the whole map is fitted
    if (this.needsFit && this.fitWait > 0) this.requestFit(this.fitWait);
    this.to.viewport.extendRefit(held);
    this.schedule();
  }

  idle(): Promise<void> {
    return new Promise((resolve) => {
      const started = this.stage.now();
      const check = () => {
        const settled = this.heldSince === null && this.to.nodes.pending === 0 && !this.layoutQueued;
        // A hold always ends, and it can end long after it began. The longest wait is counted from there
        const late = this.heldSince === null && this.stage.now() - Math.max(started, this.releasedAt) > 3000;
        if (this.stage.destroyed || settled || late) resolve();
        else this.stage.win.setTimeout(check, 30);
      };
      check();
    });
  }

  private layout(): void {
    const { stage } = this;
    if (stage.destroyed || this.heldSince !== null) return;
    const width = stage.root.clientWidth;
    const height = stage.root.clientHeight;
    if (!width || !height) return; // A hidden tab. It runs again from the ResizeObserver when shown
    // On first display, positions are decided after the Markdown rendering finishes
    if (this.needsFit && this.to.nodes.pending > 0 && stage.now() < this.fitDeadline) return;

    // Looked at before anything is measured: afterwards the nodes that are drawn have their new sizes. On a map that is drawn in full
    // the layout measures every node anyway
    if (this.styleChange && (stage.views.size <= MANY_NODES || this.to.nodes.sizesDiffer(this.to.viewport.scale))) {
      this.to.nodes.measureAll();
      this.layoutAsked = true;
    }
    this.styleChange = false;
    if (!this.layoutAsked && !this.needsFit) return;
    this.layoutAsked = false;

    // A node with new content must be drawn to be measured, and when few nodes are left all of them are drawn
    this.to.drawn.update({ width, height });

    // offsetWidth / offsetHeight round to integers, which misaligns the underline and the branch ends. Measure with fractions
    const scale = this.to.viewport.scale;
    const steps = stage.views.size > MANY_NODES ? SIZE_STEPS_MANY : SIZE_STEPS;
    for (const view of stage.views.values()) {
      // A node that is not drawn has no size on the page. It keeps the one measured last
      if (view.outside) continue;
      if (!view.rendering) view.unmeasured = false;
      const rect = view.el.getBoundingClientRect();
      view.w = Math.round((rect.width * steps) / scale) / steps || view.el.offsetWidth;
      view.h = Math.round((rect.height * steps) / scale) / steps || view.el.offsetHeight;
      if (view.kind && view.kind !== "heading" && view.titleEl.classList.contains("mind-sweeper-block")) {
        const max = stage.options.bodyMaxHeight;
        const long = max > 0 && view.titleEl.scrollHeight > max + 1;
        // is-long decides whether the expand mark is shown. It does not change the size, so it can be set after measuring
        view.el.classList.toggle("is-long", long);
        view.titleEl.classList.toggle("is-clamped", long && view.titleEl.scrollHeight > view.titleEl.clientHeight + 1);
      }
    }

    this.sizeRules();

    const anchorId = this.to.input.editing?.id ?? null;
    const before = anchorId !== null ? stage.pos.get(anchorId) : undefined;

    stage.pos = layoutTree(
      stage.editor.root,
      (n) => stage.views.get(n.id) ?? { w: 0, h: 0 },
      visibleKids,
      DEFAULT_LAYOUT,
    );
    // Align the left and bottom edges to integers so that at 100% the underline sits on a pixel boundary
    for (const p of stage.pos.values()) {
      p.x = Math.round(p.x);
      p.y = Math.round(p.y + p.h) - p.h;
    }

    const first = this.needsFit;
    if (first) {
      this.needsFit = false;
      this.to.viewport.restoreOrFit(width, height);
      stage.root.classList.remove("is-loading", "is-waiting");
    } else this.to.viewport.resized(width, height);

    // Shift the view so that the node being edited does not move on screen
    const after = anchorId !== null ? stage.pos.get(anchorId) : undefined;
    if (before && after && !first) this.to.viewport.follow(after.x - before.x, after.y - before.y);

    const animate = stage.options.animate && !first && anchorId === null && stage.views.size <= MANY_NODES;
    this.place(animate);

    if (this.revealId !== null) {
      this.to.viewport.reveal(this.revealId, animate);
      this.revealId = null;
    }
    this.to.viewport.settleCenter(this.centerId, animate);
    this.centerId = null;
    this.to.finder.repaint();
    this.to.viewport.applyTransform();
    // The view right after opening is only a baseline and is not reported (a note that was merely opened is not saved)
    this.to.viewport.markBaseline();
  }

  /**
   * Matches the length of a rule to the widest node under the same parent. If there is no other node, the default length from CSS.
   * It is clamped between the minimum and maximum so the line is neither too short (not looking like a line) nor too long (stretched to a wide table or picture).
   */
  private sizeRules(): void {
    const { stage } = this;
    const editingId = this.to.input.editing?.id ?? null;
    for (const [id, view] of stage.views) {
      if (view.kind !== "rule") continue;
      let widest = 0;
      for (const sibling of stage.editor.node(id)?.parent?.children ?? []) {
        if (sibling.kind !== "rule") widest = Math.max(widest, stage.views.get(sibling.id)?.w ?? 0);
      }
      if (widest > 0) widest = Math.min(RULE_MAX_WIDTH, Math.max(RULE_MIN_WIDTH, widest));
      if (widest > 0) view.el.style.setProperty("--mind-sweeper-rule-width", `${widest}px`);
      else view.el.style.removeProperty("--mind-sweeper-rule-width");
      if (widest > 0 && id !== editingId) view.w = widest;
    }
  }

  place(animate: boolean): void {
    const { stage } = this;
    // Where the nodes start from. Kept only for an animation
    const from = new Map<number, { x: number; y: number }>();
    let moved = false;
    for (const [id, view] of stage.views) {
      const p = stage.pos.get(id);
      if (!p) continue;
      if (!view.placed) {
        // Newly appearing nodes spread out from the parent's position
        const node = stage.editor.node(id);
        const parentView = node?.parent ? stage.views.get(node.parent.id) : undefined;
        if (animate && parentView?.placed) {
          view.x = parentView.x + (parentView.w - p.w) / 2;
          view.y = parentView.y + (parentView.h - p.h) / 2;
        } else {
          view.x = p.x;
          view.y = p.y;
        }
        view.placed = true;
        view.el.classList.remove("is-unplaced");
      }
      if (!animate) continue;
      from.set(id, { x: view.x, y: view.y });
      if (Math.abs(view.x - p.x) > 0.5 || Math.abs(view.y - p.y) > 0.5) moved = true;
    }
    if (animate && moved) {
      this.animation = { start: stage.now(), from };
      this.animate();
    } else {
      this.animation = null;
      for (const [id, view] of stage.views) {
        const p = stage.pos.get(id);
        if (!p) continue;
        view.x = p.x;
        view.y = p.y;
        // On a large map `DrawnPort.update` writes the places, of the nodes that are drawn
        if (!this.to.drawn.on) writePlace(view);
      }
      this.to.edges.draw();
    }
  }

  /** Advances the animation one frame. Node movement and view scrolling advance in the same frame. */
  animate = (): void => {
    const { stage } = this;
    if (stage.destroyed) return;
    const now = stage.now();
    let running = false;

    const anim = this.animation;
    if (anim) {
      const t = Math.min(1, (now - anim.start) / ANIMATION_MS);
      const k = 1 - Math.pow(1 - t, 3);
      for (const [id, view] of stage.views) {
        const p = stage.pos.get(id);
        const f = anim.from.get(id);
        if (!p) continue;
        view.x = f ? f.x + (p.x - f.x) * k : p.x;
        view.y = f ? f.y + (p.y - f.y) * k : p.y;
        writePlace(view);
      }
      this.to.edges.draw();
      // Many nodes can have been unfolded while a smaller map was still moving
      if (this.to.drawn.on) this.to.drawn.update();
      if (t < 1) running = true;
      else this.animation = null;
    }

    if (this.to.viewport.stepPan(now)) running = true;

    if (running && !this.tickQueued) {
      this.tickQueued = true;
      stage.win.requestAnimationFrame(() => {
        this.tickQueued = false;
        this.animate();
      });
    }
  };
}
