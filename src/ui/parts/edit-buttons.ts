// The edit button: "Edit" at the bottom left of the map, joined to the right of the history buttons, on a phone or a tablet
// (where there is no F2 key, and a finger on a node does not edit). Adding and deleting are in the menu of a long press.
import type { CommandsPort, EditBarPort, InputPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { shield } from "../widgets/dom";
import { TOOL_SVG, lineIcon, setSvg } from "../widgets/icon-svg";

type Needs = {
  commands: Pick<CommandsPort, "edit">;
  input: Pick<InputPort, "editing" | "commit">;
  t: Translate;
};

export class EditButtons implements EditBarPort {
  /** The box holding the button. null on desktop, where it does not exist. */
  private el: HTMLElement | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    if (stage.device === "desktop") return;
    const doc = stage.root.ownerDocument;
    const el = (this.el = doc.createElement("div"));
    el.className = "mind-sweeper-ui mind-sweeper-edit-buttons";
    // Pressing must not pan the map, change the selection or take the focus (an open input field stays open until the button decides)
    shield(el, true);
    const b = (this.button = doc.createElement("button"));
    b.type = "button";
    b.className = "mind-sweeper-edit-button";
    b.tabIndex = -1;
    b.dataset.key = "edit";
    b.setAttribute("aria-label", to.t("edit"));
    setSvg(b, lineIcon(TOOL_SVG.edit));
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      this.press();
    });
    el.appendChild(b);
    stage.root.appendChild(el);
    this.update();
  }

  /** Dims the button when nothing can be edited, and marks it while an input field is open. */
  update(): void {
    const b = this.button;
    if (!b) return;
    const editing = !!this.to.input.editing;
    const off = this.stage.editor.readOnly;
    b.classList.toggle("is-off", off);
    b.setAttribute("aria-disabled", String(off));
    b.classList.toggle("is-on", editing);
    b.setAttribute("aria-pressed", String(editing));
  }

  destroy(): void {
    this.el?.remove();
  }

  /** Opens the input field of the selected node. While one is open, commits it as Enter does. */
  private press(): void {
    if (this.stage.editor.readOnly) return;
    if (this.to.input.editing) this.to.input.commit();
    else this.to.commands.edit();
  }
}
