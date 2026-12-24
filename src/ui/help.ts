import type { StringKey } from "./i18n";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";

/** 表の 1 行: 左に出すキー（「 / 」で区切った並び。null は、キーではない言葉を text から出す）と、右に出す説明。 */
type HelpRow = readonly [keys: string | null, text: StringKey, label?: StringKey];

/** ショートカットキーの表の中身。まとまりごとに、上から並べる。キーの決まりそのものは keymap.ts。 */
export const HELP_SECTIONS: readonly { title: StringKey; rows: readonly HelpRow[] }[] = [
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

export interface HelpHost {
  t(key: StringKey): string;
  onClose(): void;
}

/** ショートカットキーの表。ウィンドウの中央に、ごく薄い幕の上に出す。 */
export class HelpDialog {
  private el: HTMLElement | null = null;

  constructor(
    private doc: Document,
    private host: HelpHost,
  ) {}

  get isOpen(): boolean {
    return this.el !== null;
  }

  /** mac は、Ctrl の代わりに ⌘ と書くかどうか。 */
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
    const el = make("div", "mind-sweeper-help");
    el.tabIndex = -1;
    const panel = make("div", "mind-sweeper-help-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", t("helpTitle"));
    const head = make("div", "mind-sweeper-help-head");
    const close = doc.createElement("button");
    close.type = "button";
    close.className = "mind-sweeper-help-close";
    close.setAttribute("aria-label", t("viewerClose"));
    setSvg(close, lineIcon(TOOL_SVG.x));
    close.addEventListener("click", () => this.close());
    head.append(make("div", "mind-sweeper-help-title", t("helpTitle")), close);
    const body = make("div", "mind-sweeper-help-body");
    for (const section of HELP_SECTIONS) {
      const box = make("div", "mind-sweeper-help-section");
      const table = doc.createElement("table");
      for (const [keys, text, label] of section.rows) {
        const row = doc.createElement("tr");
        const left = doc.createElement("th");
        left.scope = "row";
        if (keys === null) left.textContent = t(label ?? text);
        else {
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
    // 表の外側（幕）のクリックと Esc で閉じる。開いている間は、裏のマップにキーもホイールも届けない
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

  /** 開いている間のキー。Esc で閉じる。ほかのキーは、何もしない（裏のマップにも渡さない）。 */
  handleKey(e: KeyboardEvent): boolean {
    if (!this.el || e.defaultPrevented || e.key !== "Escape") return false;
    e.preventDefault();
    this.close();
    return true;
  }

  /** 閉じる。notify が false のときは、外側に知らせない（フォーカスを動かさない）。 */
  close(notify = true): void {
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    if (notify) this.host.onClose();
  }
}
