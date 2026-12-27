import { IGNORE_SWIPE } from "./dom";
import type { StringKey } from "./i18n";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";
import type { Device } from "./ports";

/** One row of the table: the keys shown on the left (a list separated by " / "; null means a non-key word taken from text) and the description on the right. */
type HelpRow = readonly [keys: string | null, text: StringKey, label?: StringKey];

interface HelpSection {
  title: StringKey;
  rows: readonly HelpRow[];
}

/** What a finger does on a phone and a tablet: only what cannot be guessed by touching the map. The rules themselves are in parts/pointer.ts. */
export const GESTURE_SECTIONS: readonly HelpSection[] = [
  {
    title: "touchView",
    rows: [
      [null, "touchSelect", "touchTap"],
      [null, "touchFold", "touchTapAgain"],
      [null, "touchPan", "touchSwipe"],
      [null, "touchZoom", "touchPinch"],
    ],
  },
  {
    title: "touchWrite",
    rows: [
      [null, "touchEdit", "touchPencil"],
      [null, "touchNodeMenu", "touchHold"],
      [null, "touchMapMenu", "touchHoldBackground"],
    ],
  },
  {
    title: "touchMove",
    rows: [
      [null, "touchCarry", "touchHoldAndMove"],
      [null, "touchDropChild", "touchOnRight"],
      [null, "touchDropBefore", "touchOnLeft"],
    ],
  },
];

/** The contents of the keyboard shortcut table, section by section from the top. The key rules themselves are in keymap.ts. */
export const HELP_SECTIONS: readonly HelpSection[] = [
  {
    title: "helpMove",
    rows: [
      ["↑ / ↓", "helpUpDown"],
      ["→ / ←", "helpRightLeft"],
      ["Home / End", "helpHomeEnd"],
      ["Ctrl+Home / Ctrl+End", "helpRootLast"],
    ],
  },
  {
    title: "helpWrite",
    rows: [
      ["Enter / Shift+Enter", "helpSibling"],
      ["Tab / Insert", "helpChild"],
      [null, "helpTypeOver", "helpTyping"],
      ["F2", "helpEdit"],
      ["Delete", "helpDelete"],
    ],
  },
  {
    title: "helpArrange",
    rows: [
      ["Ctrl+↑ / Ctrl+↓", "helpReorder"],
      ["Ctrl+→ / Ctrl+←", "helpShift"],
      ["Space", "helpFold"],
      ["Backspace", "helpFoldOrParent"],
    ],
  },
  {
    title: "helpSelect",
    rows: [
      ["Shift+↑ / Shift+↓", "helpExtend"],
      ["Ctrl+C / Ctrl+X", "helpCopyCut"],
      ["Ctrl+V", "helpPaste"],
      ["Ctrl+Z / Ctrl+Shift+Z", "helpUndo"],
    ],
  },
  {
    title: "helpFormat",
    rows: [
      ["Ctrl+B / Ctrl+I", "helpBoldItalic"],
      ["Ctrl+L", "helpCheck"],
      ["Ctrl+F", "helpSearch"],
      ["Shift+F10", "helpMenu"],
    ],
  },
  {
    title: "helpEditing",
    rows: [
      ["Enter", "helpCommit"],
      ["Tab", "helpCommitChild"],
      ["Esc", "helpCancel"],
      ["Alt+Enter", "helpNewline"],
      ["[[", "helpLink"],
    ],
  },
];

/** What the help shows on a device. A tablet may have a keyboard, so the keys follow the finger operations there. */
export function helpSections(device: Device): readonly HelpSection[] {
  if (device === "desktop") return HELP_SECTIONS;
  return device === "phone" ? GESTURE_SECTIONS : [...GESTURE_SECTIONS, ...HELP_SECTIONS];
}

/** The name of the help on a device: its title, its button and its item in the menu. */
export function helpName(device: Device): StringKey {
  return device === "desktop" ? "helpTitle" : "helpControls";
}

export interface HelpHost {
  readonly device: Device;
  t(key: StringKey): string;
  onClose(): void;
}

/** The keyboard shortcut table (on a phone and a tablet, the table of finger operations). Shown in the middle of the window over a very faint backdrop. */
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
    const { device } = this.host;
    const name = t(helpName(device));
    const el = make("div", "mind-sweeper-help");
    if (device !== "desktop") {
      el.classList.add("is-touch");
      // A finger that moves on the table must not open Obsidian's sidebars
      el.setAttribute(IGNORE_SWIPE, "true");
    }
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
    for (const section of helpSections(device)) {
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
      body.append(box);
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
