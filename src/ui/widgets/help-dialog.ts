import type { DeviceProfile } from "../rules/device";
import { helpColumns, helpSections } from "../rules/help";
import type { StringKey } from "../rules/i18n";
import { IGNORE_SWIPE } from "./dom";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";

export interface HelpHost {
  readonly profile: DeviceProfile;
  t(key: StringKey): string;
  onClose(): void;
}

/** The help: the table of keyboard shortcuts, of finger operations, or both. Shown in the middle of the window over a very faint backdrop. */
export class HelpDialog {
  private el: HTMLElement | null = null;

  /** near: an element of the map. The help is shown in the window it is in when the help is opened. */
  constructor(
    private near: Element,
    private host: HelpHost,
  ) {}

  get isOpen(): boolean {
    return this.el !== null;
  }

  /** mac is whether to write ⌘ instead of Ctrl. */
  open(mac = false): void {
    if (this.el) return;
    const t = (key: StringKey): string => this.host.t(key);
    const { profile } = this.host;
    const name = t(profile.helpName);
    const el = this.near.ownerDocument.body.createDiv("mind-sweeper-help");
    if (profile.touch) el.classList.add("is-touch");
    // A finger that moves on the table must not open Obsidian's sidebars
    if (profile.keepsSwipesOff) el.setAttribute(IGNORE_SWIPE, "true");
    el.tabIndex = -1;
    const panel = el.createDiv({ cls: "mind-sweeper-help-panel", attr: { role: "dialog", "aria-label": name } });
    const head = panel.createDiv("mind-sweeper-help-head");
    head.createDiv({ cls: "mind-sweeper-help-title", text: name });
    const close = head.createEl("button", "mind-sweeper-help-close");
    close.type = "button";
    close.setAttribute("aria-label", t("viewerClose"));
    setSvg(close, lineIcon(TOOL_SVG.x));
    close.addEventListener("click", () => this.close());
    const body = panel.createDiv("mind-sweeper-help-body");
    // Two columns side by side when there is room, one above the other when there is not (styles.css)
    for (const sections of helpColumns(helpSections(profile.help))) {
      const column = body.createDiv("mind-sweeper-help-column");
      for (const section of sections) {
        const box = column.createDiv("mind-sweeper-help-section");
        box.createDiv({ cls: "mind-sweeper-help-heading", text: t(section.title) });
        const table = box.createEl("table");
        for (const [keys, text, label] of section.rows) {
          const row = table.createEl("tr");
          const left = row.createEl("th");
          left.scope = "row";
          if (keys === null) {
            left.className = "mind-sweeper-help-words";
            left.textContent = t(label ?? text);
          } else {
            keys.split(" / ").forEach((key, i) => {
              if (i) left.append(" / ");
              left.createEl("kbd", { cls: "mind-sweeper-help-key", text: mac ? key.replace("Ctrl+", "⌘") : key });
            });
          }
          row.createEl("td", { text: t(text) });
        }
      }
    }
    // Closes on a click outside the table (on the backdrop) and on Esc. While open, neither keys nor the wheel reach the map behind
    el.addEventListener("click", (e) => {
      if (e.target === el) this.close();
    });
    el.addEventListener("keydown", (e) => {
      e.stopPropagation();
      this.handleKey(e);
    });
    el.addEventListener("wheel", (e) => e.stopPropagation());
    el.addEventListener("contextmenu", (e) => e.stopPropagation());
    this.el = el;
    el.focus({ preventScroll: true });
  }

  /** Keys while open. Esc closes. Other keys do nothing (and are not passed to the map behind). */
  handleKey(e: KeyboardEvent): boolean {
    if (!this.el || e.defaultPrevented || e.key !== "Escape") return false;
    e.preventDefault();
    this.close();
    return true;
  }

  /** Closes. When notify is false, the outside is not told (focus is not moved). */
  close(notify = true): void {
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    if (notify) this.host.onClose();
  }
}
