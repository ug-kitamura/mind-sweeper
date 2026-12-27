import { NODE_ICONS } from "../../domain/icons";
import type { StringKey } from "../rules/i18n";
import { shield } from "./dom";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";

export type PaletteTool = "bold" | "italic" | "highlight";

const TOOLS: PaletteTool[] = ["bold", "italic", "highlight"];

export interface PaletteHost {
  t(key: StringKey): string;
  onTool(tool: PaletteTool): void;
  onIcon(id: string): void;
  onToggle(open: boolean): void;
}

/** The state of the selected nodes, reflected on the panel. */
export interface PaletteState {
  /** The icon that all selected nodes have. null if none. */
  icon: string | null;
  /** The marks that the whole text of all selected nodes has. */
  marks: PaletteTool[];
}

/** The panel of tools and icons at the top right of the map. */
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
    this.el.className = "mind-sweeper-ui mind-sweeper-palette";
    shield(this.el, true);

    const button = (key: string, svg: string, label: string, run: () => void): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "mind-sweeper-palette-button";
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
    this.toggleEl.classList.add("mind-sweeper-palette-toggle");
    this.el.appendChild(this.toggleEl);

    const body = doc.createElement("div");
    body.className = "mind-sweeper-palette-body";
    const tools = doc.createElement("div");
    tools.className = "mind-sweeper-palette-grid mind-sweeper-palette-tools";
    for (const tool of TOOLS) {
      const b = button(tool, TOOL_SVG[tool], host.t(tool), () => host.onTool(tool));
      this.buttons.set(tool, b);
      tools.appendChild(b);
    }
    const icons = doc.createElement("div");
    icons.className = "mind-sweeper-palette-grid mind-sweeper-palette-icons";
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

  /** Reflects the icons and marks of the selected nodes in the look of the buttons. */
  update(state: PaletteState): void {
    for (const [key, b] of this.buttons) {
      b.classList.toggle("is-active", key === state.icon || state.marks.includes(key as PaletteTool));
    }
  }

  destroy(): void {
    this.el.remove();
  }
}
