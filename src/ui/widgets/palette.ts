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
    this.open = open;
    this.el = parent.createDiv("mind-sweeper-ui mind-sweeper-palette");
    shield(this.el, true);

    const button = (box: HTMLElement, key: string, svg: string, label: string, run: () => void): HTMLButtonElement => {
      const b = box.createEl("button", "mind-sweeper-palette-button");
      b.type = "button";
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

    this.toggleEl = button(this.el, "toggle", "", "", () => this.setOpen(!this.open, true));
    this.toggleEl.classList.add("mind-sweeper-palette-toggle");

    const body = this.el.createDiv("mind-sweeper-palette-body");
    const tools = body.createDiv("mind-sweeper-palette-grid mind-sweeper-palette-tools");
    for (const tool of TOOLS) {
      this.buttons.set(tool, button(tools, tool, TOOL_SVG[tool], host.t(tool), () => host.onTool(tool)));
    }
    const icons = body.createDiv("mind-sweeper-palette-grid mind-sweeper-palette-icons");
    for (const icon of NODE_ICONS) {
      const b = button(icons, icon.id, icon.svg, host.t(("icon_" + icon.id) as StringKey), () => host.onIcon(icon.id));
      b.dataset.icon = icon.id;
      this.buttons.set(icon.id, b);
    }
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
