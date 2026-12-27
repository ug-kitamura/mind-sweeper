// Edit buttons: "Edit", "Add child node", "Add sibling node" and "Delete" at the bottom left of the map, right of the
// history buttons, on a phone or a tablet (where there is no F2, Tab or Delete key, and a finger on a node does not edit).
import { isBlock } from "../../domain/tree";
import { shield } from "../dom";
import { TOOL_SVG, lineIcon, setSvg } from "../icon-svg";
import type { CommandsPort, EditBarPort, InputPort, Translate } from "../ports";
import type { Stage } from "../stage";

type Needs = {
  commands: Pick<CommandsPort, "edit" | "addChild" | "addSibling" | "deleteSelection">;
  input: Pick<InputPort, "editing" | "commit">;
  t: Translate;
};

const KEYS = ["edit", "addChild", "addSibling", "remove"] as const;
type Key = (typeof KEYS)[number];

export class EditButtons implements EditBarPort {
  /** The box holding the buttons. null on desktop, where they do not exist. */
  private el: HTMLElement | null = null;
  private buttons = new Map<Key, HTMLButtonElement>();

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
    for (const key of KEYS) {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "mind-sweeper-edit-button";
      b.tabIndex = -1;
      b.dataset.key = key;
      b.setAttribute("aria-label", to.t(key));
      setSvg(b, lineIcon(TOOL_SVG[key]));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.press(key);
      });
      el.appendChild(b);
      this.buttons.set(key, b);
    }
    stage.root.appendChild(el);
    this.update();
  }

  /** Dims what cannot be done to the selected node, and marks "Edit" while an input field is open. */
  update(): void {
    if (!this.el) return;
    const editing = !!this.to.input.editing;
    for (const key of KEYS) {
      const b = this.buttons.get(key)!;
      const off = !this.can(key);
      b.classList.toggle("is-off", off);
      b.setAttribute("aria-disabled", String(off));
    }
    const edit = this.buttons.get("edit")!;
    edit.classList.toggle("is-on", editing);
    edit.setAttribute("aria-pressed", String(editing));
  }

  destroy(): void {
    this.el?.remove();
  }

  /** The root cannot be deleted, code, quotes and tables have no children, and nothing is deleted while typing (the keyboard deletes letters). */
  private can(key: Key): boolean {
    const { editor } = this.stage;
    if (editor.readOnly) return false;
    const node = editor.selected;
    if (key === "addChild") return !isBlock(node);
    if (key === "remove") return !this.to.input.editing && (editor.picked.length > 1 || !!node.parent);
    return true;
  }

  private press(key: Key): void {
    if (!this.can(key)) return;
    const editing = this.to.input.editing;
    if (editing) {
      // An open input field is committed first, as Enter does. "Edit" stops there
      this.to.input.commit();
      if (key === "edit" || !this.stage.editor.node(editing.id)) return;
    }
    if (key === "edit") this.to.commands.edit();
    else if (key === "addChild") this.to.commands.addChild();
    else if (key === "addSibling") this.to.commands.addSibling();
    else this.to.commands.deleteSelection();
  }
}
