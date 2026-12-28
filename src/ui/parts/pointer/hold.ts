// The hold: a node is held without moving. It is lifted (touch), or editing starts with its text selected (the mouse).
import { commentInner, linePrefix } from "../../../domain/markdown";
import type { ReadonlyNode } from "../../../domain/tree";
import type { CommandsPort, InputPort, RangePort } from "../../ports/parts";
import { HOLD_MS } from "../../rules/pointer";
import type { Stage } from "../../stage";

/** The hold of one press. */
export class Hold {
  /** Held long enough: moved from here the node is carried, released without moving it opens its menu. */
  lifted = false;
  private timer = 0;

  constructor(
    private stage: Stage,
    private id: number,
  ) {}

  /** Calls held once the node has been held long enough. */
  wait(held: () => void): void {
    this.timer = this.stage.win.setTimeout(held, HOLD_MS);
  }

  stopWaiting(): void {
    this.stage.win.clearTimeout(this.timer);
  }

  /** Marks the node as lifted. */
  lift(): void {
    this.lifted = true;
    this.stage.views.get(this.id)?.el.classList.add("is-lifted");
  }

  end(): void {
    this.stopWaiting();
    this.stage.views.get(this.id)?.el.classList.remove("is-lifted");
  }
}

/**
 * Starts editing and selects the whole text without the marker.
 * For code, quotes and tables, selects everything. For a comment, selects the content without the markers.
 */
export function editWhole(
  stage: Stage,
  to: { input: Pick<InputPort, "editing">; range: Pick<RangePort, "setFieldRange">; commands: Pick<CommandsPort, "edit"> },
  node: ReadonlyNode,
): void {
  to.commands.edit(node);
  const ed = to.input.editing;
  if (!ed || ed.id !== node.id) return;
  const value = ed.kind === "block" ? (ed.field as HTMLTextAreaElement).value : (ed.field.textContent ?? "");
  let start = ed.kind === "block" ? 0 : Math.min(linePrefix(node).length, value.length);
  let length = value.length;
  const inner = commentInner(value.slice(start));
  if (inner) {
    length = start + inner.end;
    start += inner.start;
  }
  to.range.setFieldRange(start, length);
  // It was not an input field when pressed, so mouse movement before release can disturb the range.
  // On release, select the same range again (nothing happens if typing started before that)
  let typed = false;
  const onInput = () => (typed = true);
  const release = () => {
    stage.win.removeEventListener("pointerup", release, true);
    stage.win.removeEventListener("pointercancel", release, true);
    ed.field.removeEventListener("input", onInput);
    if (to.input.editing === ed && !typed) to.range.setFieldRange(start, length);
  };
  ed.field.addEventListener("input", onInput);
  stage.win.addEventListener("pointerup", release, true);
  stage.win.addEventListener("pointercancel", release, true);
}
