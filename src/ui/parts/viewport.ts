// Viewport: zoom, pan, fit, the wheel, and the view state the outside remembers. It holds where the view is and the motions in progress.
// The computations, and what stops which motion, are in rules/camera.ts.
import { boundsOf } from "../../domain/layout";
import { pathOf } from "../../domain/navigation";
import type { MapView } from "../../editor/history";
import type { DisplayPort, StorePort, ViewState } from "../ports/host";
import type { DrawnPort, LayoutPort, SuggestPort, ViewportPort } from "../ports/parts";
import {
  CENTER_KEEP_MS, FIT_PAD, MAX_SCALE, MIN_SCALE, MIN_VISIBLE_HEIGHT, PanAnimation, REVEAL_MARGIN, SETTLE_MS, STOPS, StopEvent,
  VIEW_NOTIFY_MS, View, centerPosition, fitTransform, panFrame, revealShift, visibleHeight, zoomAround,
} from "../rules/camera";
import { PAN_DECAY_MS, PAN_STOP_SPEED, ZOOM_DECAY_MS, ZOOM_STOP_RATE, decay } from "../rules/momentum";
import { ANIMATION_MS, Stage } from "../stage";
import { r } from "../widgets/dom";

type Needs = {
  layout: Pick<LayoutPort, "needsFit" | "animate">;
  drawn: Pick<DrawnPort, "update">;
  suggest: Pick<SuggestPort, "place">;
  store: Pick<StorePort, "onViewChange">;
  display: Pick<DisplayPort, "onScaleChange">;
};

export class Viewport implements ViewportPort {
  tx = 0;
  ty = 0;
  scale = 1;
  private panAnimation: PanAnimation | null = null;
  /** What is carried on after a fast swipe or pinch: the speeds left (px per ms, logarithm of the zoom per ms) and the client point the zoom goes around. */
  private gliding: { last: number; vx: number; vy: number; zoom: number; x: number; y: number } | null = null;
  /** Keep a centered node centered for a while (thumbnails loading at the destination change sizes). */
  private centerKeep: { id: number; until: number } | null = null;
  /** The previous view state, applied on the first layout after loading. */
  private pendingView: MapView | null = null;
  /** The view handed back by undoing or redoing "Expand all" or "Collapse all", applied on the next fitting layout (before pendingView). */
  private handedBack: MapView | null = null;
  /** The view state the outside has been told. null right after opening, when there is no baseline yet. */
  private viewKey: string | null = null;
  private viewTimer = 0;
  /** The pane's size at the last layout. If the size changes, the point seen at the center stays at the center. */
  private size: { width: number; height: number } | null = null;
  /** Right after entering or leaving the presentation, or after "Expand all". Until this time, the whole map is fitted again on every layout. 0 means no refit. */
  private refitUntil = 0;
  /** The fit requested for the next layout is of the whole map, like "Fit to view" (`fitOnLayout`). A change of the tree before that layout does not take it back. */
  private fitWhole = false;
  /** The zoom the outside has been told. */
  private shownScale = 0;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * Stops the motions that the table `STOPS` lists for what happened. Only here is a motion stopped; the other places that write these
   * fields start one, or move one that is going.
   */
  private stop(what: StopEvent): void {
    for (const motion of STOPS[what]) {
      switch (motion) {
        case "pan": this.panAnimation = null; break;
        case "glide": this.gliding = null; break;
        case "centerKeep": this.centerKeep = null; break;
        case "refit": this.refitUntil = 0; break;
        default:
          // A motion added to the table without a case here fails the type check
          motion satisfies never;
      }
    }
  }

  /** The current zoom, position and selection. null when not on screen, and while a fit is waiting (a view that is about to be put back counts as the current one). */
  getViewState(): ViewState | null {
    const width = this.stage.root.clientWidth;
    const height = this.stage.root.clientHeight;
    if (!width || !height) return null;
    const selected = pathOf(this.stage.editor.selected);
    if (this.to.layout.needsFit) {
      const waiting = this.handedBack ?? this.pendingView;
      return waiting && { ...waiting, selected };
    }
    const tx = this.panAnimation?.toX ?? this.tx;
    const ty = this.panAnimation?.toY ?? this.ty;
    return {
      scale: Math.round(this.scale * 1000) / 1000,
      x: Math.round(((width / 2 - tx) / this.scale) * 10) / 10,
      y: Math.round(((height / 2 - ty) / this.scale) * 10) / 10,
      selected,
    };
  }

  /** Another file is loaded. The previous file's state is not reported as the new file's. view is the view state to restore on the first layout. */
  reset(view: ViewState | null): void {
    this.stage.win.clearTimeout(this.viewTimer);
    this.viewTimer = 0;
    this.viewKey = null;
    this.pendingView = view;
    this.handedBack = null;
    this.fitWhole = false;
    this.stop("noteLoaded");
  }

  /** Undoing or redoing "Expand all" or "Collapse all": the view of that moment is put back on the next fitting layout. null: it is not known. */
  returnTo(view: MapView | null): void {
    this.handedBack = view;
    // The fit that "Expand all" asked for and that is still waiting belongs to the state just left
    this.fitWhole = false;
    if (view) this.stop("viewHandedBack");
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

  reportFirstView(): void {
    // No view has this key, so the first one after the layout is a change
    this.viewKey ??= "";
  }

  private currentViewKey(): string {
    return `${this.scale}|${this.tx}|${this.ty}|${this.stage.editor.selectedId}`;
  }

  /** Fits the whole map. A small map is enlarged until it fills the pane (up to the zoom limit). */
  fit(): void {
    this.stop("fitAsked");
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
    this.stop("paneResized");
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
    // What was still waiting is out of date now: a view handed back by an undo just before, and the remembered view of a note that is not
    // laid out yet. This is what the user wants
    this.pendingView = this.handedBack = null;
    this.fitWhole = whole;
    if (whole) this.refitUntil = this.stage.now() + SETTLE_MS;
    else this.stop("fitOnceAsked");
  }

  extendRefit(ms: number): void {
    if (this.refitUntil) this.refitUntil += ms;
  }

  /** The tree changed (a fold, an edit). Stop refitting, so the view does not jump under the user's hands. */
  stopRefit(): void {
    this.stop("treeChanged");
  }

  restoreOrFit(width: number, height: number): void {
    const view = this.handedBack ?? this.pendingView;
    const whole = this.fitWhole;
    this.pendingView = this.handedBack = null;
    this.fitWhole = false;
    if (view) {
      // Restore the previous zoom and position: put the point that was at the center of the screen at the center of the current screen
      this.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale));
      this.stop("viewRestored");
      this.tx = width / 2 - view.x * this.scale;
      this.ty = height / 2 - view.y * this.scale;
    } else if (whole) {
      // "Expand all" asked for the whole map, the same way as "Fit to view". Making and measuring thousands of nodes can take longer than the
      // time of the refitting: the whole map is fitted all the same, and that time starts here (unless the refitting has been stopped)
      if (this.refitUntil && this.stage.now() >= this.refitUntil) this.refitUntil = this.stage.now() + SETTLE_MS;
      this.fitView(MIN_SCALE, MAX_SCALE);
    } else {
      // A note opened for the first time is not enlarged beyond 100% (so a small map is not blown up every time it opens),
      // nor shrunk below what can be read on the device
      this.fitView(this.stage.profile.firstFitMin, 1);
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
    this.stop("grabbed");
  }

  releaseCenter(): void {
    this.stop("pressed");
  }

  glide(vx: number, vy: number, zoom: number, clientX: number, clientY: number): void {
    if (!this.stage.options.animate) return;
    this.stop("glideStarts");
    this.gliding = { last: this.stage.now(), vx, vy, zoom, x: clientX, y: clientY };
    this.to.layout.animate();
  }

  /** One frame of what is carried on after a swipe or pinch. Anything else that moves the view ends it. */
  private stepGlide(now: number): boolean {
    const g = this.gliding;
    if (!g || this.panAnimation) {
      this.stop("panTakesOver");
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
    this.stop("glideEnded");
    return false;
  }

  panBy(dx: number, dy: number): void {
    this.stop("keyPanned");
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
    const { tx, ty, last } = panFrame(pan, now, ANIMATION_MS);
    this.tx = tx;
    this.ty = ty;
    this.applyTransform();
    if (last) this.stop("panEnded");
    return !last;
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
    // In the same task, so nothing that comes near the pane is seen to arrive late
    this.to.drawn.update();
    // The node being typed in has moved under the open list
    this.to.suggest.place();
    this.noteView();
  }

  /** Decides the position and zoom so that everything fits, between the two zooms. */
  private fitView(minScale: number, maxScale: number): void {
    const width = this.stage.root.clientWidth;
    const height = this.stage.root.clientHeight;
    const view = fitTransform(boundsOf(this.stage.pos), width, height, minScale, maxScale, FIT_PAD);
    if (!view) return;
    // The pane's size was read here to decide the position, so the next resized compares against this size
    this.size = { width, height };
    this.stop("fitted");
    this.setView(view);
  }

  private setView(view: View): void {
    this.tx = view.tx;
    this.ty = view.ty;
    this.scale = view.scale;
  }

  /** The pane's size. During a layout it is the one the layout has read; reading it again after the nodes were placed would lay out the page. */
  private paneSize(): { width: number; height: number } {
    return this.size ?? { width: this.stage.root.clientWidth, height: this.stage.root.clientHeight };
  }

  visibleHeight(): number {
    const seen = this.stage.win.visualViewport;
    if (!seen || !this.stage.profile.screenKeyboard) return this.paneSize().height;
    const height = this.stage.root.clientHeight;
    return visibleHeight(height, this.stage.root.getBoundingClientRect().top, seen, MIN_VISIBLE_HEIGHT);
  }

  reveal(id: number, animate: boolean): void {
    const p = this.stage.pos.get(id);
    if (!p) return;
    const { dx, dy } = revealShift(p, this, this.paneSize().width, this.visibleHeight(), REVEAL_MARGIN);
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
      this.centerKeep = { id, until: this.stage.now() + CENTER_KEEP_MS };
    } else if (this.centerKeep) {
      if (this.stage.now() < this.centerKeep.until && this.centerKeep.id === this.stage.editor.selectedId) {
        this.center(this.centerKeep.id, animate);
      } else this.stop("centerKeepEnded");
    }
  }

  /** Centers a node on screen. The zoom does not change. */
  private center(id: number, animate: boolean): void {
    const p = this.stage.pos.get(id);
    if (!p) return;
    const { width, height } = this.paneSize();
    const { tx: toX, ty: toY } = centerPosition(p, this.scale, width, height);
    if (animate) {
      this.panAnimation = { start: this.stage.now(), fromX: this.tx, fromY: this.ty, toX, toY };
      this.to.layout.animate();
    } else {
      this.stop("centered");
      this.tx = toX;
      this.ty = toY;
    }
  }

  private zoomAt(clientX: number, clientY: number, factor: number): void {
    const rect = this.stage.root.getBoundingClientRect();
    this.setView(zoomAround(this, clientX - rect.left, clientY - rect.top, factor, MIN_SCALE, MAX_SCALE));
    this.stop("zoomed");
    this.applyTransform();
  }

  /** Two fingers moved. The point of the map between them stays between them: first follow that point, then zoom around it. */
  pinch(clientX: number, clientY: number, factor: number, dx: number, dy: number): void {
    this.stop("pinched");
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
    this.stop("wheelTurned");
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.stage.root.clientHeight : 1;
    if (e.ctrlKey || e.metaKey) {
      this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * unit * 0.0015));
      return;
    }
    this.stop("wheelScrolled");
    if (e.shiftKey && !e.deltaX) this.tx -= e.deltaY * unit;
    else {
      this.tx -= e.deltaX * unit;
      this.ty -= e.deltaY * unit;
    }
    this.applyTransform();
  }
}
