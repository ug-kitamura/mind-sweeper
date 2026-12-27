// Viewport: zoom, pan, fit, the wheel, and the view state the outside remembers.
import { boundsOf } from "../../domain/layout";
import { pathOf } from "../../domain/navigation";
import type { DisplayPort, StorePort, ViewState } from "../ports/host";
import type { LayoutPort, ViewportPort } from "../ports/parts";
import { PAN_DECAY_MS, PAN_STOP_SPEED, ZOOM_DECAY_MS, ZOOM_STOP_RATE, decay } from "../rules/momentum";
import { ANIMATION_MS, Stage } from "../stage";
import { r } from "../widgets/dom";

type Needs = {
  layout: Pick<LayoutPort, "needsFit" | "animate">;
  store: Pick<StorePort, "onViewChange">;
  display: Pick<DisplayPort, "onScaleChange">;
};

export const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
/** How long after the view state changes before the outside is told. */
const VIEW_NOTIFY_MS = 400;
/** How long the map is kept fitted after entering or leaving the presentation (switching to fullscreen changes the pane's size a little later) and after "Expand all" (unfolded nodes render a little later). */
const SETTLE_MS = 1500;

export class Viewport implements ViewportPort {
  tx = 0;
  ty = 0;
  scale = 1;
  private panAnimation: { start: number; fromX: number; fromY: number; toX: number; toY: number } | null = null;
  /** What is carried on after a fast swipe or pinch: the speeds left (px per ms, logarithm of the zoom per ms) and the client point the zoom goes around. */
  private gliding: { last: number; vx: number; vy: number; zoom: number; x: number; y: number } | null = null;
  /** Keep a centered node centered for a while (thumbnails loading at the destination change sizes). */
  private centerKeep: { id: number; until: number } | null = null;
  /** The previous view state, applied on the first layout after loading. */
  private pendingView: ViewState | null = null;
  /** The view state the outside has been told. null right after opening, when there is no baseline yet. */
  private viewKey: string | null = null;
  private viewTimer = 0;
  /** The pane's size at the last layout. If the size changes, the point seen at the center stays at the center. */
  private size: { width: number; height: number } | null = null;
  /** Right after entering or leaving the presentation, or after "Expand all". Until this time, the whole map is fitted again on every layout. 0 means no refit. */
  private refitUntil = 0;
  /** The zoom the outside has been told. */
  private shownScale = 0;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /** The current zoom, position and selection. null when not on screen. */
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

  /** Another file is loaded. The previous file's state is not reported as the new file's. view is the view state to restore on the first layout. */
  reset(view: ViewState | null): void {
    this.stage.win.clearTimeout(this.viewTimer);
    this.viewTimer = 0;
    this.viewKey = null;
    this.pendingView = view;
    this.gliding = null;
    // The new file is not kept fitted for what was asked on the previous one
    this.refitUntil = 0;
  }

  /** Sends the pending view-state notification right now (before closing, before switching to another file). */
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

  /** Fits the whole map. A small map is enlarged until it fills the pane (up to the zoom limit). */
  fit(): void {
    this.refitUntil = 0;
    this.fitView(MIN_SCALE, MAX_SCALE);
    this.applyTransform();
  }

  /**
   * Receives the pane's size on every layout. If the size changed, the point seen at the center stays at the center.
   * Right after entering or leaving the presentation or after "Expand all", the whole map is fitted again instead (to match the pane once fully grown or shrunk, and the nodes once rendered).
   */
  resized(width: number, height: number): void {
    const last = this.size;
    this.size = { width, height };
    // While settling, refit on every re-placement (the pane's size changes, comment nodes hide or come back, unfolded nodes finish rendering)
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
   * Enters or leaves the presentation. Either way, fits the whole map.
   * The pane is about to grow or shrink (hiding or restoring the surroundings, entering or leaving fullscreen), so for a while refit on every layout.
   */
  fitAcrossPresentation(): void {
    this.fit();
    this.fitOnLayout(true);
  }

  /**
   * Decides how the fit that was requested for the next layout (`LayoutPort.requestFit`) fits.
   * whole: the whole map like "Fit to view", and again on every layout for a while, since nodes that have just appeared
   * change size a little later (rendering, thumbnails loading). For "Expand all".
   * Not whole: like a note opened for the first time, once. For "Collapse all".
   * Nothing is fitted here: the positions are still the ones from before the change, and fitting to them would show a wrong zoom for a frame.
   */
  fitOnLayout(whole: boolean): void {
    this.refitUntil = whole ? this.stage.now() + SETTLE_MS : 0;
  }

  /** The user panned or zoomed, or the tree changed (a fold, an edit). Stop refitting, so the view does not jump under the user's hands. */
  stopRefit(): void {
    this.refitUntil = 0;
  }

  restoreOrFit(width: number, height: number): void {
    const view = this.pendingView;
    this.pendingView = null;
    if (view) {
      // Restore the previous zoom and position: put the point that was at the center of the screen at the center of the current screen
      this.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale));
      this.panAnimation = null;
      this.gliding = null;
      this.tx = width / 2 - view.x * this.scale;
      this.ty = height / 2 - view.y * this.scale;
    } else if (this.stage.now() < this.refitUntil) {
      // "Expand all" asked for the whole map, the same way as "Fit to view"
      this.fitView(MIN_SCALE, MAX_SCALE);
    } else {
      // A note opened for the first time is not enlarged beyond 100% (so a small map is not blown up every time it opens).
      // On a phone it is not shrunk below 100% either: the text would be too small to read, and a pinch shows the rest
      this.fitView(this.stage.device === "phone" ? 1 : 0.5, 1);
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
    this.gliding = null;
  }

  releaseCenter(): void {
    this.centerKeep = null;
    this.gliding = null;
    this.stopRefit();
  }

  glide(vx: number, vy: number, zoom: number, clientX: number, clientY: number): void {
    if (!this.stage.options.animate) return;
    this.panAnimation = null;
    this.gliding = { last: this.stage.now(), vx, vy, zoom, x: clientX, y: clientY };
    this.to.layout.animate();
  }

  /** One frame of what is carried on after a swipe or pinch. Anything else that moves the view ends it. */
  private stepGlide(now: number): boolean {
    const g = this.gliding;
    if (!g || this.panAnimation) {
      this.gliding = null;
      return false;
    }
    const dt = now - g.last;
    g.last = now;
    const x = decay(g.vx, dt, PAN_DECAY_MS);
    const y = decay(g.vy, dt, PAN_DECAY_MS);
    const zoom = decay(g.zoom, dt, ZOOM_DECAY_MS);
    g.vx = x.v;
    g.vy = y.v;
    g.zoom = zoom.v;
    this.tx += x.moved;
    this.ty += y.moved;
    const scale = this.scale;
    if (zoom.moved) {
      this.zoomAt(g.x, g.y, Math.exp(zoom.moved));
      // At the zoom limit there is nothing left to carry on
      if (this.scale === scale) g.zoom = 0;
    } else this.applyTransform();
    if (Math.hypot(g.vx, g.vy) >= PAN_STOP_SPEED || Math.abs(g.zoom) >= ZOOM_STOP_RATE) return true;
    this.gliding = null;
    return false;
  }

  panBy(dx: number, dy: number): void {
    this.stopRefit();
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
    if (this.stepGlide(now)) return true;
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
    // At 100%, place at integer positions so lines do not blur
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

  /** Decides the position and zoom so that everything fits. If it does not fit at minScale, see below. */
  private fitView(minScale: number, maxScale: number): void {
    const width = this.stage.root.clientWidth;
    const height = this.stage.root.clientHeight;
    const b = boundsOf(this.stage.pos);
    if (!width || !height || !b.w || !b.h) return;
    // The pane's size was read here to decide the position, so the next resized compares against this size
    this.size = { width, height };
    const pad = 32;
    const ideal = Math.min((width - pad * 2) / b.w, (height - pad * 2) / b.h, maxScale);
    this.scale = Math.max(minScale, ideal);
    this.panAnimation = null;
    this.gliding = null;
    // After fitting everything, stop keeping the selected node centered (as right after a jump from search or a link)
    this.centerKeep = null;
    // Each direction is decided on its own: centered where the map fits. Where it does not fit even at the lowest zoom,
    // the root goes to the left edge (the root is the leftmost node) or to the middle height (the root's center is y = 0)
    const fitsAcross = b.w * this.scale <= width - pad * 2 + 0.5;
    const fitsDown = b.h * this.scale <= height - pad * 2 + 0.5;
    this.tx = fitsAcross ? width / 2 - (b.x + b.w / 2) * this.scale : pad - b.x * this.scale;
    this.ty = fitsDown ? height / 2 - (b.y + b.h / 2) * this.scale : height / 2;
  }

  /**
   * The height of the pane that can be seen. Less than the pane's own height while the on-screen keyboard of a phone or a tablet
   * covers its lower part (the page keeps its size there; only the visual viewport shrinks).
   */
  private visibleHeight(): number {
    const height = this.stage.root.clientHeight;
    const seen = this.stage.win.visualViewport;
    if (!seen || this.stage.device === "desktop") return height;
    const visible = seen.offsetTop + seen.height - this.stage.root.getBoundingClientRect().top;
    // A sliver is not a place to show a node in: then the pane is treated as it is
    return visible < 80 ? height : Math.min(height, visible);
  }

  reveal(id: number, animate: boolean): void {
    const p = this.stage.pos.get(id);
    if (!p) return;
    const width = this.stage.root.clientWidth;
    const height = this.visibleHeight();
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

  /** Centers a node on screen. The zoom does not change. */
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
      this.gliding = null;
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

  /** Two fingers moved. The point of the map between them stays between them: first follow that point, then zoom around it. */
  pinch(clientX: number, clientY: number, factor: number, dx: number, dy: number): void {
    this.gliding = null;
    this.centerKeep = null;
    this.stopRefit();
    this.tx += dx;
    this.ty += dy;
    this.zoomAt(clientX, clientY, factor);
  }

  /** The wheel. Plain scrolls; with Ctrl/Cmd it zooms around the pointer. */
  onWheel(e: WheelEvent): void {
    // Inside an input field, let it scroll as usual
    const field = (e.target as HTMLElement).closest?.("textarea");
    if (field && field.scrollHeight > field.clientHeight) return;
    e.preventDefault();
    this.gliding = null;
    this.centerKeep = null;
    this.stopRefit();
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
