// History buttons: "Undo" and "Redo" at the bottom left of the map, on a phone or a tablet (where there is no Ctrl+Z).
import type { CommandsPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { shield } from "../widgets/dom";
import { TOOL_SVG, lineIcon, setSvg } from "../widgets/icon-svg";

type Needs = {
  commands: Pick<CommandsPort, "undo" | "redo">;
  t: Translate;
};

export class HistoryButtons {
  /** The box holding the two buttons. null on desktop, where they do not exist. */
  private el: HTMLElement | null = null;
  private undoEl: HTMLButtonElement | null = null;
  private redoEl: HTMLButtonElement | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    if (stage.device === "desktop") return;
    const doc = stage.root.ownerDocument;
    const el = (this.el = doc.createElement("div"));
    el.className = "mind-sweeper-ui mind-sweeper-history";
    // Pressing must not pan the map, change the selection or take the focus
    shield(el, true);
    const button = (key: "undo" | "redo", run: () => void): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "mind-sweeper-history-button";
      b.tabIndex = -1;
      b.dataset.key = key;
      b.setAttribute("aria-label", to.t(key));
      setSvg(b, lineIcon(TOOL_SVG[key]));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
      });
      el.appendChild(b);
      return b;
    };
    this.undoEl = button("undo", () => this.to.commands.undo());
    this.redoEl = button("redo", () => this.to.commands.redo());
    stage.root.appendChild(el);
    this.update();
  }

  /**
   * Dims a button that has nothing to undo or to redo. A dimmed button can still be pressed: a line being typed is not in the
   * records until it is committed, and a press commits it and then takes it back.
   */
  update(): void {
    const { editor } = this.stage;
    this.dim(this.undoEl, !editor.canUndo);
    this.dim(this.redoEl, !editor.canRedo);
  }

  destroy(): void {
    this.el?.remove();
  }

  private dim(button: HTMLButtonElement | null, off: boolean): void {
    button?.classList.toggle("is-off", off);
    button?.setAttribute("aria-disabled", String(off));
  }
}
