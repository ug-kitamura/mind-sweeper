// The spinner while many nodes are prepared: it is on the screen before the work that blocks the page starts, and until the result is placed.
import type { BusyPort, FinderPort, LayoutPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { shield } from "../widgets/dom";

type Needs = {
  layout: Pick<LayoutPort, "hold" | "idle">;
  finder: Pick<FinderPort, "isField">;
  t: Translate;
};

/** How long a frame is waited for. A window that is not shown gets none, and the work must not wait for it. */
const FRAME_WAIT_MS = 100;
/**
 * What does nothing on the map while the spinner shows. The end of a press is not here: a press that began before was dropped when the wait
 * started, and one that began under the spinner is unknown to the pointer part.
 */
const INPUTS = ["keydown", "pointerdown", "wheel", "contextmenu", "copy", "cut", "paste", "dragover", "drop"] as const;

export class Busy implements BusyPort {
  /** The spinner, while it shows. */
  private el: HTMLElement | null = null;
  /** What is done once the spinner has been painted. */
  private work: (() => void) | null = null;
  private frame = 0;
  private timer = 0;
  /** Counts what was started and ended, so that a wait for the layout knows that it is out of date. */
  private turn = 0;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    // Before anything under it gets the event. The spinner covers the pane, but keys, and a menu asked for by a key, go to the element with the focus
    const drop = (e: Event) => {
      if (!this.blocks(e.target)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    for (const type of INPUTS) stage.listen(type, drop, { capture: true, passive: false });
  }

  get waiting(): boolean {
    return this.work !== null;
  }

  blocks(target: EventTarget | null): boolean {
    return this.el !== null && !this.to.finder.isField(target);
  }

  run(work: () => void): void {
    this.stopWaiting();
    this.work = work;
    this.to.layout.hold(true);
    this.show();
    // The first frame puts the spinner on the page. When the second one comes, the first has been painted.
    // The work is a task after that frame, not part of it: the frame would otherwise go through all the new nodes once before they are placed
    this.afterFrames(2, () => {
      this.timer = this.stage.win.setTimeout(() => void this.workAndSettle(), 0);
    });
  }

  flush(): void {
    try {
      this.build();
    } finally {
      this.end();
    }
  }

  end(): void {
    this.stopWaiting();
    this.work = null;
    this.el?.remove();
    this.el = null;
    this.to.layout.hold(false);
  }

  /** Does the work, and takes the spinner away when the result is on the screen. */
  private async workAndSettle(): Promise<void> {
    const { turn } = this;
    try {
      this.build();
      await this.to.layout.idle();
      if (turn === this.turn) this.afterFrames(1, () => this.end());
    } catch (error) {
      this.end();
      throw error;
    }
  }

  private build(): void {
    const { work } = this;
    this.work = null;
    try {
      work?.();
    } finally {
      this.to.layout.hold(false);
    }
  }

  private show(): void {
    if (this.el) return;
    const doc = this.stage.root.ownerDocument;
    this.el = doc.createElement("div");
    this.el.className = "mind-sweeper-busy";
    this.el.setAttribute("role", "status");
    this.el.setAttribute("aria-label", this.to.t("busy"));
    const ring = doc.createElement("div");
    ring.className = "mind-sweeper-busy-ring";
    this.el.appendChild(ring);
    // The press that lands on it does not take the focus from the map either
    shield(this.el, true);
    this.stage.root.appendChild(this.el);
  }

  private stopWaiting(): void {
    this.turn++;
    this.stage.win.cancelAnimationFrame(this.frame);
    this.stage.win.clearTimeout(this.timer);
  }

  /** Calls fn after so many animation frames, or as soon as one does not come. */
  private afterFrames(count: number, fn: () => void): void {
    const { win } = this.stage;
    this.frame = win.requestAnimationFrame(() => {
      win.clearTimeout(this.timer);
      if (count > 1) this.afterFrames(count - 1, fn);
      else fn();
    });
    this.timer = win.setTimeout(() => {
      win.cancelAnimationFrame(this.frame);
      fn();
    }, FRAME_WAIT_MS);
  }
}
