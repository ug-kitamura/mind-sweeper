import type { StringKey } from "../i18n";
import { NODE_ICONS } from "../domain/icons";
import { TOOL_SVG, lineIcon, setSvg } from "../ui/icon-svg";

export type PaletteTool = "bold" | "italic" | "highlight";

const TOOLS: PaletteTool[] = ["bold", "italic", "highlight"];

export interface PaletteHost {
  t(key: StringKey): string;
  onTool(tool: PaletteTool): void;
  onIcon(id: string): void;
  onToggle(open: boolean): void;
}

/** パネルに映す、選んでいるノードの状態。 */
export interface PaletteState {
  /** 選んでいるノードの全部に付いているアイコン。無ければ null。 */
  icon: string | null;
  /** 選んでいるノードの全部の、文字全体に付いている書式。 */
  marks: PaletteTool[];
}

/**
 * マップの上に重ねる部品（パネル、検索の欄）の上での操作を、マップの移動や選択にしない。
 * keepFocus が true のときは、押してもフォーカスを動かさない（編集中の入力欄の範囲の選択を残す）。
 */
export function shield(el: HTMLElement, keepFocus: boolean): void {
  const stop = (e: Event) => e.stopPropagation();
  for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "dblclick", "copy", "cut", "paste"]) {
    el.addEventListener(type, stop);
  }
  el.addEventListener("contextmenu", (e) => {
    e.stopPropagation();
    e.preventDefault();
  });
  if (keepFocus) el.addEventListener("mousedown", (e) => e.preventDefault());
}

/** マップの右上の、道具とアイコンのパネル。 */
export class Palette {
  readonly el: HTMLElement;
  private toggleEl: HTMLButtonElement;
  private buttons = new Map<string, HTMLButtonElement>();
  private open: boolean;

  constructor(
    parent: HTMLElement,
    private host: PaletteHost,
    open: boolean,
  ) {
    const doc = parent.ownerDocument;
    this.open = open;
    this.el = doc.createElement("div");
    this.el.className = "hmm-ui hmm-palette";
    shield(this.el, true);

    const button = (key: string, svg: string, label: string, run: () => void): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "hmm-palette-button";
      b.tabIndex = -1;
      b.dataset.key = key;
      b.setAttribute("aria-label", label);
      setSvg(b, lineIcon(svg));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
      });
      return b;
    };

    this.toggleEl = button("toggle", "", "", () => this.setOpen(!this.open, true));
    this.toggleEl.classList.add("hmm-palette-toggle");
    this.el.appendChild(this.toggleEl);

    const body = doc.createElement("div");
    body.className = "hmm-palette-body";
    const tools = doc.createElement("div");
    tools.className = "hmm-palette-grid hmm-palette-tools";
    for (const tool of TOOLS) {
      const b = button(tool, TOOL_SVG[tool], host.t(tool), () => host.onTool(tool));
      this.buttons.set(tool, b);
      tools.appendChild(b);
    }
    const icons = doc.createElement("div");
    icons.className = "hmm-palette-grid hmm-palette-icons";
    for (const icon of NODE_ICONS) {
      const b = button(icon.id, icon.svg, host.t(("icon_" + icon.id) as StringKey), () => host.onIcon(icon.id));
      b.dataset.icon = icon.id;
      this.buttons.set(icon.id, b);
      icons.appendChild(b);
    }
    body.append(tools, icons);
    this.el.appendChild(body);
    parent.appendChild(this.el);
    this.setOpen(open, false);
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean, notify: boolean): void {
    this.open = open;
    this.el.classList.toggle("is-closed", !open);
    setSvg(this.toggleEl, lineIcon(open ? TOOL_SVG.close : TOOL_SVG.open));
    this.toggleEl.setAttribute("aria-label", this.host.t(open ? "paletteClose" : "paletteOpen"));
    if (notify) this.host.onToggle(open);
  }

  /** 選んでいるノードに付いているアイコンと書式を、ボタンの見た目に映す。 */
  update(state: PaletteState): void {
    for (const [key, b] of this.buttons) {
      b.classList.toggle("is-active", key === state.icon || state.marks.includes(key as PaletteTool));
    }
  }

  destroy(): void {
    this.el.remove();
  }
}
