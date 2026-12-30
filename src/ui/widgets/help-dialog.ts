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

  constructor(
    private doc: Document,
    private host: HelpHost,
  ) {}

  get isOpen(): boolean {
    return this.el !== null;
  }

  /** mac is whether to write ⌘ instead of Ctrl. */
  open(mac = false): void {
    if (this.el) return;
    const { doc } = this;
    const t = (key: StringKey): string => this.host.t(key);
    const make = (tag: string, cls: string, text?: string): HTMLElement => {
      const node = doc.createElement(tag);
      node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const { profile } = this.host;
    const name = t(profile.helpName);
    const el = make("div", "mind-sweeper-help");
    if (profile.touch) el.classList.add("is-touch");
    // A finger that moves on the table must not open Obsidian's sidebars
    if (profile.keepsSwipesOff) el.setAttribute(IGNORE_SWIPE, "true");
    el.tabIndex = -1;
    const panel = make("div", "mind-sweeper-help-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", name);
    const head = make("div", "mind-sweeper-help-head");
    const close = doc.createElement("button");
    close.type = "button";
    close.className = "mind-sweeper-help-close";
    close.setAttribute("aria-label", t("viewerClose"));
    setSvg(close, lineIcon(TOOL_SVG.x));
    close.addEventListener("click", () => this.close());
    head.append(make("div", "mind-sweeper-help-title", name), close);
    const body = make("div", "mind-sweeper-help-body");
    // Two columns side by side when there is room, one above the other when there is not (styles.css)
    for (const sections of helpColumns(helpSections(profile.help))) {
      const column = make("div", "mind-sweeper-help-column");
      for (const section of sections) {
        const box = make("div", "mind-sweeper-help-section");
        const table = doc.createElement("table");
        for (const [keys, text, label] of section.rows) {
          const row = doc.createElement("tr");
          const left = doc.createElement("th");
          left.scope = "row";
          if (keys === null) {
            left.className = "mind-sweeper-help-words";
            left.textContent = t(label ?? text);
          } else {
            keys.split(" / ").forEach((key, i) => {
              if (i) left.append(" / ");
              left.append(make("kbd", "mind-sweeper-help-key", mac ? key.replace("Ctrl+", "⌘") : key));
            });
          }
          const right = doc.createElement("td");
          right.textContent = t(text);
          row.append(left, right);
          table.append(row);
        }
        box.append(make("div", "mind-sweeper-help-heading", t(section.title)), table);
        column.append(box);
      }
      body.append(column);
    }
    panel.append(head, body);
    el.append(panel);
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
    doc.body.appendChild(el);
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
