// 表示位置。倍率、送る、合わせる、ホイール、外側に覚えてもらう表示の状態。
import { boundsOf } from "../../domain/layout";
import { pathOf } from "../../domain/navigation";
import { r } from "../dom";
import type { DisplayPort, LayoutPort, StorePort, ViewState, ViewportPort } from "../ports";
import { ANIMATION_MS, Stage } from "../stage";

type Needs = {
  layout: Pick<LayoutPort, "needsFit" | "animate">;
  store: Pick<StorePort, "onViewChange">;
  display: Pick<DisplayPort, "onScaleChange">;
};

export const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
/** 表示の状態が変わってから、外側に知らせるまでの待ち時間。 */
const VIEW_NOTIFY_MS = 400;
/** プレゼンに入った・終えたあと、ペーンの大きさが落ち着くまで待つ時間（全画面への切り替えは、少し遅れて大きさが変わる）。 */
const SETTLE_MS = 1500;

export class Viewport implements ViewportPort {
  tx = 0;
  ty = 0;
  scale = 1;
  private panAnimation: { start: number; fromX: number; fromY: number; toX: number; toY: number } | null = null;
  /** 中央に置いたノードを、しばらく中央に保つ（開いた先のサムネイルが読み込まれて、大きさが変わるため）。 */
  private centerKeep: { id: number; until: number } | null = null;
  /** 読み込んだあとの最初のレイアウトで当てる、前回の表示の状態。 */
  private pendingView: ViewState | null = null;
  /** 外側に知らせてある表示の状態。null は、開いた直後でまだ基準が無い。 */
  private viewKey: string | null = null;
  private viewTimer = 0;
  /** 最後にレイアウトしたときの、ペーンの大きさ。大きさが変わったら、中央に見えていた点を中央に保つ。 */
  private size: { width: number; height: number } | null = null;
  /** プレゼンに入った・終えた直後。この時刻までは、ペーンの大きさが変わるたびに、全体を合わせ直す。0 は、合わせ直さない。 */
  private refitUntil = 0;
  /** 外側に知らせてある倍率。 */
  private shownScale = 0;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /** 今の倍率・位置・選択。画面に出ていないときは null。 */
  getViewState(): ViewState | null {
    const width = this.stage.root.clientWidth;
    const height = this.stage.root.clientHeight;
    if (!width || !height || this.to.layout.needsFit) return null;
    const tx = this.panAnimation?.toX ?? this.tx;
    const ty = this.panAnimation?.toY ?? this.ty;
    return {
      scale: Math.round(this.scale * 1000) / 1000,
      x: Math.round(((width / 2 - tx) / this.scale) * 10) / 10,
      y: Math.round(((height / 2 - ty) / this.scale) * 10) / 10,
      selected: pathOf(this.stage.editor.selected),
    };
  }

  /** 別のファイルを読み込む。前のファイルの状態を、新しいファイルのものとして知らせない。view は、最初のレイアウトで戻す表示の状態。 */
  reset(view: ViewState | null): void {
    this.stage.win.clearTimeout(this.viewTimer);
    this.viewTimer = 0;
    this.viewKey = null;
    this.pendingView = view;
  }

  /** 待っている表示の状態の知らせを、今すぐ行う（閉じる前、別のファイルに切り替わる前）。 */
  flushView(): void {
    if (!this.viewTimer) return;
    this.stage.win.clearTimeout(this.viewTimer);
    this.viewTimer = 0;
    this.to.store.onViewChange();
  }

  noteView(): void {
    if (this.viewKey === null || this.stage.destroyed) return;
    const key = this.currentViewKey();
    if (key === this.viewKey) return;
    this.viewKey = key;
    this.stage.win.clearTimeout(this.viewTimer);
    this.viewTimer = this.stage.win.setTimeout(() => {
      this.viewTimer = 0;
      this.to.store.onViewChange();
    }, VIEW_NOTIFY_MS);
  }

  markBaseline(): void {
    if (this.viewKey === null) this.viewKey = this.currentViewKey();
  }

  private currentViewKey(): string {
    return `${this.scale}|${this.tx}|${this.ty}|${this.stage.editor.selectedId}`;
  }

  /** 全体を表示する。小さなマップは、ペーンに収まるまで拡大する（倍率の上限まで）。 */
  fit(): void {
    this.refitUntil = 0;
    this.fitView(MIN_SCALE, MAX_SCALE);
    this.applyTransform();
  }

  /**
   * レイアウトのたびに、ペーンの大きさを受け取る。大きさが変わっていたら、中央に見えていた点を、中央に保つ。
   * プレゼンに入った・終えた直後は、代わりに全体を合わせ直す（ペーンが広がりきった・縮みきった大きさに合わせるため）。
   */
  resized(width: number, height: number): void {
    const last = this.size;
    this.size = { width, height };
    // プレゼンに入った・終えた直後は、置き直しのたびに合わせ直す（ペーンの大きさが変わる、コメントのノードが隠れる・戻る）
    if (this.stage.now() < this.refitUntil) {
      this.fitView(MIN_SCALE, MAX_SCALE);
      return;
    }
    if (!last || (last.width === width && last.height === height)) return;
    this.refitUntil = 0;
    const dx = (width - last.width) / 2;
    const dy = (height - last.height) / 2;
    this.tx += dx;
    this.ty += dy;
    if (this.panAnimation) {
      this.panAnimation.fromX += dx;
      this.panAnimation.toX += dx;
      this.panAnimation.fromY += dy;
      this.panAnimation.toY += dy;
    }
  }

  /**
   * プレゼンに入る・終える。どちらも、全体を表示する。
   * ペーンは、このあと広がる・縮む（まわりを隠す・戻す、全画面にする・やめる）ので、しばらくは、大きさが変わるたびに合わせ直す。
   */
  fitAcrossPresentation(): void {
    this.fit();
    this.refitUntil = this.stage.now() + SETTLE_MS;
  }

  /** 本人が表示を動かした・拡大した。プレゼンに入った直後の合わせ直しをやめる。 */
  private touched(): void {
    this.refitUntil = 0;
  }

  restoreOrFit(width: number, height: number): void {
    const view = this.pendingView;
    this.pendingView = null;
    if (view) {
      // 前回の倍率と位置に戻す。画面の中央に見えていた点を、今の画面の中央に置く
      this.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale));
      this.panAnimation = null;
      this.tx = width / 2 - view.x * this.scale;
      this.ty = height / 2 - view.y * this.scale;
    } else {
      // 初めて開くノートは、100% より大きくしない（小さなマップを、開くたびに大きく拡大しない）
      this.fitView(0.5, 1);
    }
    this.size = { width, height };
  }

  follow(dx: number, dy: number): void {
    this.tx -= dx * this.scale;
    this.ty -= dy * this.scale;
  }

  moveTo(tx: number, ty: number): void {
    this.tx = tx;
    this.ty = ty;
    this.applyTransform();
  }

  stopPan(): void {
    this.panAnimation = null;
  }

  releaseCenter(): void {
    this.centerKeep = null;
    this.touched();
  }

  panBy(dx: number, dy: number): void {
    this.touched();
    if (this.stage.options.animate) {
      const toX = (this.panAnimation?.toX ?? this.tx) + dx;
      const toY = (this.panAnimation?.toY ?? this.ty) + dy;
      this.panAnimation = { start: this.stage.now(), fromX: this.tx, fromY: this.ty, toX, toY };
      this.to.layout.animate();
    } else {
      this.tx += dx;
      this.ty += dy;
      this.applyTransform();
    }
  }

  stepPan(now: number): boolean {
    const pan = this.panAnimation;
    if (!pan) return false;
    const t = Math.min(1, (now - pan.start) / ANIMATION_MS);
    const k = 1 - Math.pow(1 - t, 3);
    this.tx = pan.fromX + (pan.toX - pan.fromX) * k;
    this.ty = pan.fromY + (pan.toY - pan.fromY) * k;
    this.applyTransform();
    if (t < 1) return true;
    this.panAnimation = null;
    return false;
  }

  applyTransform(): void {
    // 100% のときは、線がにじまないように整数の位置に置く
    const snap = this.scale === 1 ? Math.round : r;
    this.stage.world.style.transform = `translate(${snap(this.tx)}px, ${snap(this.ty)}px) scale(${this.scale})`;
    const grid = 24 * this.scale;
    this.stage.root.style.backgroundSize = `${grid}px ${grid}px`;
    this.stage.root.style.backgroundPosition = `${snap(this.tx)}px ${snap(this.ty)}px`;
    if (this.scale !== this.shownScale) {
      this.shownScale = this.scale;
      this.to.display.onScaleChange(this.scale);
    }
    this.noteView();
  }

  /** 全体が収まるように表示位置と倍率を決める。収まらない場合はルートを中央に置く。 */
  private fitView(minScale: number, maxScale: number): void {
    const width = this.stage.root.clientWidth;
    const height = this.stage.root.clientHeight;
    const b = boundsOf(this.stage.pos);
    if (!width || !height || !b.w || !b.h) return;
    // ペーンの大きさをここで読んで位置を決めたので、次の resized は、この大きさと比べる
    this.size = { width, height };
    const pad = 32;
    const ideal = Math.min((width - pad * 2) / b.w, (height - pad * 2) / b.h, maxScale);
    this.scale = Math.max(minScale, ideal);
    this.panAnimation = null;
    // 全体を合わせたあとは、選んだノードを中央に保つ動き（検索やリンクで飛んだ直後）を続けない
    this.centerKeep = null;
    if (ideal >= minScale) {
      this.tx = width / 2 - (b.x + b.w / 2) * this.scale;
      this.ty = height / 2 - (b.y + b.h / 2) * this.scale;
    } else {
      // 収まらないときは、ルートを左端の中央に置く
      this.tx = pad;
      this.ty = height / 2;
    }
  }

  reveal(id: number, animate: boolean): void {
    const p = this.stage.pos.get(id);
    if (!p) return;
    const width = this.stage.root.clientWidth;
    const height = this.stage.root.clientHeight;
    const margin = 24;
    const left = this.tx + p.x * this.scale;
    const top = this.ty + p.y * this.scale;
    const w = p.w * this.scale;
    const h = p.h * this.scale;
    let dx = 0;
    let dy = 0;
    if (left < margin || w > width - margin * 2) dx = margin - left;
    else if (left + w > width - margin) dx = width - margin - (left + w);
    if (top < margin || h > height - margin * 2) dy = margin - top;
    else if (top + h > height - margin) dy = height - margin - (top + h);
    if (!dx && !dy) return;
    if (animate) {
      this.panAnimation = { start: this.stage.now(), fromX: this.tx, fromY: this.ty, toX: this.tx + dx, toY: this.ty + dy };
      this.to.layout.animate();
    } else {
      this.tx += dx;
      this.ty += dy;
    }
  }

  settleCenter(id: number | null, animate: boolean): void {
    if (id !== null) {
      this.center(id, animate);
      this.centerKeep = { id, until: this.stage.now() + 1500 };
    } else if (this.centerKeep) {
      if (this.stage.now() < this.centerKeep.until && this.centerKeep.id === this.stage.editor.selectedId) {
        this.center(this.centerKeep.id, animate);
      } else this.centerKeep = null;
    }
  }

  /** ノードを画面の中央に置く。倍率は変えない。 */
  private center(id: number, animate: boolean): void {
    const p = this.stage.pos.get(id);
    if (!p) return;
    const toX = this.stage.root.clientWidth / 2 - (p.x + p.w / 2) * this.scale;
    const toY = this.stage.root.clientHeight / 2 - (p.y + p.h / 2) * this.scale;
    if (animate) {
      this.panAnimation = { start: this.stage.now(), fromX: this.tx, fromY: this.ty, toX, toY };
      this.to.layout.animate();
    } else {
      this.panAnimation = null;
      this.tx = toX;
      this.ty = toY;
    }
  }

  private zoomAt(clientX: number, clientY: number, factor: number): void {
    const rect = this.stage.root.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, this.scale * factor));
    this.tx = px - ((px - this.tx) * next) / this.scale;
    this.ty = py - ((py - this.ty) * next) / this.scale;
    this.scale = next;
    this.panAnimation = null;
    this.applyTransform();
  }

  /** ホイール。そのままは送り、Ctrl/Cmd を押しながらは、ポインターの位置を中心にしたズーム。 */
  onWheel(e: WheelEvent): void {
    // 入力欄の中はそのままスクロールさせる
    const field = (e.target as HTMLElement).closest?.("textarea");
    if (field && field.scrollHeight > field.clientHeight) return;
    e.preventDefault();
    this.centerKeep = null;
    this.touched();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.stage.root.clientHeight : 1;
    if (e.ctrlKey || e.metaKey) {
      this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * unit * 0.0015));
      return;
    }
    this.panAnimation = null;
    if (e.shiftKey && !e.deltaX) this.tx -= e.deltaY * unit;
    else {
      this.tx -= e.deltaX * unit;
      this.ty -= e.deltaY * unit;
    }
    this.applyTransform();
  }
}
