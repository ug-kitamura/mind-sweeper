// The messages at the bottom right (progress, a result, a failure).
import type { MapMessage } from "../ports/host";
import type { MessagesPort } from "../ports/parts";
import type { Stage } from "../stage";
import { shield } from "../widgets/dom";

/** How long a bottom-right message stays before it starts to disappear, and the fade-out time (keep in step with .mind-sweeper-toast.is-leaving in styles.css). */
const MESSAGE_MS = 5000;
const MESSAGE_FADE_MS = 400;

export class Messages implements MessagesPort {
  /** The container of the bottom-right messages. Created when the first one is shown. */
  private toasts: HTMLElement | null = null;
  /** The timed messages showing now (text → box). Remembered so the same text is not stacked. */
  private timedMessages = new Map<string, MapMessage & { el: HTMLElement }>();

  constructor(private stage: Stage) {}

  /**
   * Shows a short message at the bottom right of the map (progress, a result, a failure). It fades in and fades out.
   * If ms is greater than 0, it starts to disappear after that time. If 0, it stays until its work ends (`hide`, or `set` with a time), with a spinner before the text. A click dismisses it too.
   * The returned object's set replaces the text in place (to turn progress into a result).
   * If a timed box with the same text is showing, it is not stacked; that box's remaining time restarts.
   */
  show(message: string, ms = MESSAGE_MS): MapMessage {
    const same = ms > 0 ? this.timedMessages.get(message) : undefined;
    if (same?.el.isConnected) {
      same.set(message, ms);
      return same;
    }
    const doc = this.stage.root.ownerDocument;
    if (!this.toasts) {
      this.toasts = doc.createElement("div");
      this.toasts.className = "mind-sweeper-toasts";
      this.toasts.setAttribute("aria-live", "polite");
      shield(this.toasts, true);
      this.stage.root.appendChild(this.toasts);
    }
    const el = doc.createElement("div");
    el.className = "mind-sweeper-toast";
    let timer = 0;
    let leaving = false;
    /** The text under which it is remembered as a timed box. */
    let timed: string | null = null;
    const forget = () => {
      if (timed !== null && this.timedMessages.get(timed) === handle) this.timedMessages.delete(timed);
      timed = null;
    };
    const hide = () => {
      if (leaving) return;
      leaving = true;
      forget();
      this.stage.win.clearTimeout(timer);
      // Whether to fade is decided by the "Animation" setting (read when dismissing; the OS setting is not consulted)
      if (!this.stage.options.animate) {
        el.remove();
        return;
      }
      el.classList.add("is-fading", "is-leaving");
      // Remove after the fade-out ends
      this.stage.win.setTimeout(() => el.remove(), MESSAGE_FADE_MS);
    };
    const set = (text: string, time = MESSAGE_MS) => {
      if (leaving) return;
      // If another box with the same text is showing, restart its time and remove this box
      const other = time > 0 ? this.timedMessages.get(text) : undefined;
      if (other && other !== handle && other.el.isConnected) {
        other.set(text, time);
        return hide();
      }
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("is-busy", time <= 0);
      forget();
      this.stage.win.clearTimeout(timer);
      if (time > 0) {
        timed = text;
        this.timedMessages.set(text, handle);
        timer = this.stage.win.setTimeout(hide, time);
      }
    };
    const handle = { set, hide, el };
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      hide();
    });
    set(message, ms);
    if (this.stage.options.animate) {
      // Place it transparent, then make it opaque on the next frame (fade-in)
      el.classList.add("is-fading");
      this.toasts.appendChild(el);
      this.stage.win.requestAnimationFrame(() => this.stage.win.requestAnimationFrame(() => el.classList.add("is-shown")));
    } else {
      // When the "Animation" setting is off, show it at once without fading
      el.classList.add("is-shown");
      this.toasts.appendChild(el);
    }
    return handle;
  }
}
