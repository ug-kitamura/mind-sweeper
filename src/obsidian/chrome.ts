import type { Menu } from "obsidian";
import { NODE_ICONS } from "../domain/icons";
import type { MindMap } from "../ui/mind-map";
import type { ShownCommand } from "../ui/rules/commands";
import { DEVICES } from "../ui/rules/device";
import type { Translate } from "../ui/rules/i18n";
import { KEPT_WHILE_PRESENTING } from "../ui/rules/surfaces";
import { currentDevice } from "./device";
import { addCommands } from "./menus";
import type { PresentationScreen } from "./presentation";

/**
 * The picture of the help button (`HELP_ICON`): a bare "?", the same drawing as the ❓ of the nodes. It is our own icon, not one of
 * Obsidian's, because older versions of Obsidian do not have the bare mark. Obsidian draws custom icons in a 100 x 100
 * box, so the 24 x 24 drawing is scaled; the stroke width is left to Obsidian, to match the buttons next to it.
 */
export function helpIconSvg(): string {
  const mark = NODE_ICONS.find((icon) => icon.id === "question")?.svg ?? "";
  return `<g transform="scale(${100 / 24})" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${mark}</g>`;
}

/** What the header and the pane's menu need of the view. */
export interface ChromeContext {
  t: Translate;
  screen: PresentationScreen;
  /** The map of the pane right now. null before the view has opened. */
  map(): MindMap | null;
  /** Adds a button to the header, to the left of the ones added before (`ItemView.addAction`). */
  addAction(icon: string, title: string, run: () => void): HTMLElement;
}

/** What the map shows outside itself: the buttons and the zoom in the header of the pane, and its items in the pane's menu. The lists are in the device table. */
export class PaneChrome {
  /** The zoom display in the header, and the current zoom (1 is 100%). */
  private zoomEl: HTMLElement | null = null;
  private scale = 1;

  constructor(private ctx: ChromeContext) {}

  /** Puts the buttons (and the zoom) in the header. Called once, when the view opens and the map is there. */
  buildHeader(): void {
    const { t, screen } = this.ctx;
    const map = this.ctx.map();
    if (!map) return;
    const { header, headerZoom } = DEVICES[currentDevice()];
    const buttons = new Map<ShownCommand, HTMLElement>();
    // Buttons added later sit further left
    for (const command of [...header].reverse()) {
      const { icon, label } = map.state(command);
      buttons.set(command, this.ctx.addAction(icon, t(label), () => this.ctx.map()?.run(command)));
    }
    const keep = header.filter((command) => KEPT_WHILE_PRESENTING.has(command)).map((command) => buttons.get(command)!);
    if (headerZoom) {
      // Show the current zoom to the left of the buttons (not clickable; it does not overlap the map)
      const first = buttons.get(header[0])!;
      const zoom = (this.zoomEl = first.ownerDocument.createElement("span"));
      zoom.className = "mind-sweeper-zoom";
      zoom.setAttribute("aria-label", t("zoom"));
      first.parentElement?.prepend(zoom);
      this.showScale(this.scale);
      keep.push(zoom);
    }
    // While presenting, only these stay in the header
    screen.setButtons(keep, buttons.get("present")!);
  }

  /** Syncs the zoom display in the header. */
  showScale(scale: number): void {
    this.scale = scale;
    if (this.zoomEl) this.zoomEl.textContent = `${Math.round(scale * 100)}%`;
  }

  /** Adds the map's items to the pane's menu ("More options"). */
  addPaneItems(menu: Menu): void {
    const map = this.ctx.map();
    if (map) addCommands(menu, { map, t: this.ctx.t }, [DEVICES[currentDevice()].paneMenu], { section: "pane" });
  }
}
