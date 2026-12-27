// The buttons at the bottom left of the map, on the devices that have them: the boxes of the device table (`mapButtons`), each button
// a command of the catalog. "Undo" and "Redo" are in one box, "Edit" in another, joined to its right.
import type { CommandsPort, InputPort, MapButtonsPort } from "../ports/parts";
import { COMMANDS } from "../rules/commands";
import type { Translate } from "../rules/i18n";
import type { ButtonBox, DrawnCommand } from "../rules/surfaces";
import type { Stage } from "../stage";
import { shield } from "../widgets/dom";
import { TOOL_SVG, lineIcon, setSvg } from "../widgets/icon-svg";

type Needs = {
  commands: Pick<CommandsPort, "run" | "state">;
  input: Pick<InputPort, "editing" | "commit">;
  t: Translate;
};

export class MapButtons implements MapButtonsPort {
  private boxes: HTMLElement[] = [];
  private buttons = new Map<DrawnCommand, HTMLButtonElement>();

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    for (const box of stage.profile.mapButtons) this.addBox(box);
    this.update();
  }

  private addBox(box: ButtonBox): void {
    const doc = this.stage.root.ownerDocument;
    const el = doc.createElement("div");
    el.className = "mind-sweeper-ui " + box.className;
    // Pressing must not pan the map, change the selection or take the focus (an open input field stays open until the button decides)
    shield(el, true);
    for (const command of box.commands) {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = box.buttonClass;
      b.tabIndex = -1;
      b.dataset.key = command;
      b.setAttribute("aria-label", this.to.t(this.to.commands.state(command).label));
      setSvg(b, lineIcon(TOOL_SVG[COMMANDS[command].drawing]));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.press(command);
      });
      el.appendChild(b);
      this.buttons.set(command, b);
    }
    this.stage.root.appendChild(el);
    this.boxes.push(el);
  }

  /** Dims a button whose command cannot be used now, and marks "Edit" while an input field is open. */
  update(): void {
    for (const [command, b] of this.buttons) {
      const off = !this.to.commands.state(command).enabled;
      b.classList.toggle("is-off", off);
      b.setAttribute("aria-disabled", String(off));
      if (command !== "edit") continue;
      const editing = !!this.to.input.editing;
      b.classList.toggle("is-on", editing);
      b.setAttribute("aria-pressed", String(editing));
    }
  }

  destroy(): void {
    for (const box of this.boxes) box.remove();
  }

  private press(command: DrawnCommand): void {
    if (command === "edit") {
      if (!this.to.commands.state(command).enabled) return;
      // While an input field is open, "Edit" commits it as Enter does
      if (this.to.input.editing) return this.to.input.commit();
    }
    // A dimmed "Undo" or "Redo" can still be pressed: a line being typed is not in the records until it is committed, and a
    // press commits it and then takes it back
    this.to.commands.run(command);
  }
}
