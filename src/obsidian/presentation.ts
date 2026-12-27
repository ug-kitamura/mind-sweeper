import { setIcon } from "obsidian";
import type { Translate } from "../ui/ports";
import { desktopWindow } from "./desktop";

/** The marker put on the ancestors from the pane up to just below body while presenting. Siblings without it are hidden by CSS. */
const PRESENT_PATH = "mind-sweeper-present-path";
/** The marker put on the presenting pane (header and map). */
const PRESENT_TARGET = "mind-sweeper-present-target";
/** The marker put on body while presenting. Used to hide the window buttons. */
const PRESENT_BODY = "mind-sweeper-presenting";
/** The marker of the buttons that stay in the header while presenting. */
const PRESENT_KEEP = "mind-sweeper-present-keep";
/** The attribute that tells Obsidian's mobile app not to start its own swipes (sidebars, back and forward) from inside the element. */
export const IGNORE_SWIPE = "data-ignore-swipe";

/**
 * The presentation screen. Shows just the pane across the whole window (hides the surroundings, goes fullscreen, changes the header buttons).
 * Whether it is presenting is not held here (the owner is the `editor`'s view-only mode; the view reads it).
 */
export class PresentationScreen {
  private button: HTMLElement | null = null;
  /** Whether this made the window fullscreen on entering the presentation (to restore it on leaving). */
  private madeFullScreen = false;
  /** The ancestors that carry the marker while presenting. Kept so they can be unmarked after the pane has been taken out of them. */
  private path: HTMLElement[] = [];

  /** pane is the outermost element of the view (header and map). touch is whether Obsidian's own swipes must be kept off the pane while presenting. */
  constructor(
    private pane: HTMLElement,
    private t: Translate,
    private touch: boolean,
  ) {}

  /** Remembers the header buttons. keep are those that stay while presenting; toggle is the one among them that starts and stops presenting. */
  setButtons(keep: HTMLElement[], toggle: HTMLElement): void {
    for (const button of keep) button.classList.add(PRESENT_KEEP);
    toggle.dataset.action = "present";
    this.button = toggle;
  }

  /**
   * Hands the duty of restoring the window's fullscreen to the next presentation in the same window (so fullscreen is not left and entered again).
   * true if handed over. After that, ending this screen does not restore fullscreen.
   */
  handOver(to: Document): boolean {
    if (!this.madeFullScreen || this.pane.ownerDocument !== to) return false;
    this.madeFullScreen = false;
    return true;
  }

  /**
   * Hides the surroundings and goes fullscreen, or restores them. Marks the ancestors from the pane up to just below body, and
   * CSS hides the siblings without the marker (sidebars, tab headers, other panes and so on). Restoring works after the pane
   * has been taken out of the window too.
   * inherited is whether the duty of restoring fullscreen was taken over from the previous presentation.
   */
  show(on: boolean, inherited: boolean): void {
    const body = this.pane.ownerDocument.body;
    // The window buttons (minimize, maximize, close) are right under body, so they are hidden with the marker on body
    body.classList.toggle(PRESENT_BODY, on);
    this.setFullScreen(on);
    if (inherited) this.madeFullScreen = true;
    this.pane.classList.toggle(PRESENT_TARGET, on);
    // On a phone or a tablet, a swipe on the header must not make Obsidian go back in the history during a presentation
    if (this.touch) {
      if (on) this.pane.setAttribute(IGNORE_SWIPE, "true");
      else this.pane.removeAttribute(IGNORE_SWIPE);
    }
    // Obsidian may have taken the pane out of its tab before the view is closed (going back in the history), so the
    // ancestors are remembered here, not looked up again from the pane
    for (const el of this.path) el.classList.remove(PRESENT_PATH);
    this.path = [];
    if (!on) return;
    for (let el = this.pane.parentElement; el && el !== body; el = el.parentElement) {
      el.classList.add(PRESENT_PATH);
      this.path.push(el);
    }
  }

  /** Changes the header button to start (▶) or stop (⏸). */
  showButton(on: boolean): void {
    const button = this.button;
    if (!button) return;
    setIcon(button, on ? "pause" : "play");
    button.setAttribute("aria-label", this.t(on ? "presentStop" : "presentStart"));
    button.dataset.presenting = String(on);
  }

  /**
   * Makes the window this pane is in fullscreen when the presentation starts, and restores it when it ends.
   * If it was already fullscreen before, it stays fullscreen after. Does nothing where the window cannot be controlled (mobile, for example).
   */
  private setFullScreen(on: boolean): void {
    try {
      const target = desktopWindow(this.pane.ownerDocument.defaultView);
      if (!target) return;
      if (on) {
        this.madeFullScreen = typeof target.isFullScreen === "function" ? !target.isFullScreen() : true;
        if (this.madeFullScreen) target.setFullScreen(true);
      } else {
        if (this.madeFullScreen) target.setFullScreen(false);
        this.madeFullScreen = false;
      }
    } catch (error) {
      console.error(error);
    }
  }
}
