// レイアウト。ノードの大きさを測り、位置を決め（決まりは domain/layout）、置き、動かす。
import { DEFAULT_LAYOUT, layoutTree } from "../../domain/layout";
import { visibleKids } from "../../domain/navigation";
import type { EdgesPort, FinderPort, InputPort, LayoutPort, NodesPort, ViewportPort } from "../ports";
import { ANIMATION_MS, Stage } from "../stage";

type Needs = {
  viewport: Pick<
    ViewportPort,
    "scale" | "restoreOrFit" | "resized" | "follow" | "reveal" | "settleCenter" | "applyTransform" | "markBaseline" | "stepPan"
  >;
  nodes: Pick<NodesPort, "pending">;
  edges: Pick<EdgesPort, "draw">;
  input: Pick<InputPort, "editing">;
  finder: Pick<FinderPort, "repaint">;
};

/** これを超える数のノードが見えているときは、位置のアニメーションを省く。 */
const ANIMATION_NODE_LIMIT = 400;
/** 区切り線の長さの最小と最大（px）。同じ並びのノードが無いときの既定の長さ（144px）は、styles.css にある。 */
const RULE_MIN_WIDTH = 96;
const RULE_MAX_WIDTH = 480;

export class LayoutRunner implements LayoutPort {
  needsFit = true;
  private fitDeadline = 0;
  /** 次のレイアウトで、見える位置に入れるノード。 */
  private revealId: number | null = null;
  /** 次のレイアウトで、画面の中央に置くノード。 */
  private centerId: number | null = null;
  private layoutQueued = false;
  private tickQueued = false;
  private frame = 0;
  private animation: { start: number; from: Map<number, { x: number; y: number }> } | null = null;
  private rootObserver: ResizeObserver;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.rootObserver = new stage.win.ResizeObserver(() => this.schedule());
    this.rootObserver.observe(stage.root);
  }

  destroy(): void {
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
    this.fitDeadline = waitMs > 0 ? this.stage.now() + waitMs : 0;
  }

  schedule(): void {
    if (this.layoutQueued || this.stage.destroyed) return;
    this.layoutQueued = true;
    this.frame = this.stage.win.requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layout();
    });
  }

  idle(): Promise<void> {
    return new Promise((resolve) => {
      const started = this.stage.now();
      const check = () => {
        if (this.stage.destroyed || (this.to.nodes.pending === 0 && !this.layoutQueued) || this.stage.now() - started > 3000) resolve();
        else this.stage.win.setTimeout(check, 30);
      };
      check();
    });
  }

  private layout(): void {
    const { stage } = this;
    if (stage.destroyed) return;
    const width = stage.root.clientWidth;
    const height = stage.root.clientHeight;
    if (!width || !height) return; // 非表示のタブ。表示されたときに ResizeObserver から再実行される
    // 最初の表示は、Markdown の描画が終わってから位置を決める
    if (this.needsFit && this.to.nodes.pending > 0 && stage.now() < this.fitDeadline) return;

    // offsetWidth / offsetHeight は整数に丸まり、下線と枝の端がずれる。端数のまま測る
    const scale = this.to.viewport.scale;
    for (const view of stage.views.values()) {
      const rect = view.el.getBoundingClientRect();
      view.w = Math.round((rect.width * 1000) / scale) / 1000 || view.el.offsetWidth;
      view.h = Math.round((rect.height * 1000) / scale) / 1000 || view.el.offsetHeight;
      if (view.kind && view.kind !== "heading" && view.titleEl.classList.contains("mind-sweeper-block")) {
        const max = stage.options.bodyMaxHeight;
        const long = max > 0 && view.titleEl.scrollHeight > max + 1;
        // is-long は、開閉の印を出すかどうか。大きさは変えないので、測ったあとに付けてよい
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
    // 100% のときに下線が画面のピクセルの境目に乗るよう、左端と下端を整数にそろえる
    for (const p of stage.pos.values()) {
      p.x = Math.round(p.x);
      p.y = Math.round(p.y + p.h) - p.h;
    }

    const first = this.needsFit;
    if (first) {
      this.needsFit = false;
      this.to.viewport.restoreOrFit(width, height);
      stage.root.classList.remove("is-loading");
    } else this.to.viewport.resized(width, height);

    // 入力中のノードが画面上で動かないように、表示位置のほうをずらす
    const after = anchorId !== null ? stage.pos.get(anchorId) : undefined;
    if (before && after && !first) this.to.viewport.follow(after.x - before.x, after.y - before.y);

    const animate = stage.options.animate && !first && anchorId === null && stage.views.size <= ANIMATION_NODE_LIMIT;
    this.place(animate);

    if (this.revealId !== null) {
      this.to.viewport.reveal(this.revealId, animate);
      this.revealId = null;
    }
    this.to.viewport.settleCenter(this.centerId, animate);
    this.centerId = null;
    this.to.finder.repaint();
    this.to.viewport.applyTransform();
    // 開いた直後の表示は、基準にするだけで知らせない（開いただけのノートは保存しない）
    this.to.viewport.markBaseline();
  }

  /**
   * 区切り線の長さを、同じ親の下でいちばん幅の広いノードに合わせる。ほかにノードが無ければ、CSS の既定の長さ。
   * 短すぎる線（線に見えない）と、長すぎる線（広い表や絵に合わせて伸びる）にならないよう、最小と最大のあいだに収める。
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
    const from = new Map<number, { x: number; y: number }>();
    let moved = false;
    for (const [id, view] of stage.views) {
      const p = stage.pos.get(id);
      if (!p) continue;
      if (!view.placed) {
        // 新しく現れたノードは親の位置から広がる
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
      }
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
        view.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      }
      this.to.edges.draw();
    }
  }

  /** 動きを 1 コマ進める。ノードの移動と、表示位置の送りを、同じコマで進める。 */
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
        view.el.style.transform = `translate(${view.x}px, ${view.y}px)`;
      }
      this.to.edges.draw();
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
