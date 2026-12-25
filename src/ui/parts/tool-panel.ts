// Panel: the tools and icons panel at the top right, and reflecting the selected nodes on it.
import { hasIcon, splitIcon } from "../../domain/icons";
import { hasMark } from "../../domain/markdown";
import { Palette, PaletteTool } from "../palette";
import type { CommandsPort, InputPort, PanelPort, RangePort, StorePort, Translate } from "../ports";
import type { Stage } from "../stage";

type Needs = {
  input: Pick<InputPort, "editing">;
  range: Pick<RangePort, "formatRange">;
  commands: Pick<CommandsPort, "toggleFormat" | "toggleNodeIcon">;
  store: Pick<StorePort, "onPaletteToggle">;
  t: Translate;
};

export class ToolPanel implements PanelPort {
  private palette: Palette;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.palette = new Palette(
      stage.root,
      {
        t: (key) => this.to.t(key),
        onTool: (tool) => this.useTool(tool),
        onIcon: (id) => this.to.commands.toggleNodeIcon(id),
        onToggle: (open) => this.to.store.onPaletteToggle(open),
      },
      stage.options.paletteOpen,
    );
  }

  destroy(): void {
    this.palette.destroy();
  }

  /** The settings changed. Open or close it to match the setting (the outside is not told). */
  syncOpen(): void {
    const open = this.stage.options.paletteOpen;
    if (this.palette.isOpen !== open) this.palette.setOpen(open, false);
  }

  /** The panel's tools. Marks apply to the selected range while editing, otherwise to the whole text. */
  private useTool(tool: PaletteTool): void {
    if (this.to.input.editing) this.to.range.formatRange(tool);
    else this.to.commands.toggleFormat(tool);
  }

  update(): void {
    const list = this.stage.editor.markable();
    const icon = list.length ? (splitIcon(list[0].text).icon?.id ?? null) : null;
    const marks: PaletteTool[] = [];
    for (const mark of ["bold", "italic", "highlight"] as const) {
      if (list.length && list.every((n) => hasMark(n.text, mark))) marks.push(mark);
    }
    this.palette.update({ icon: icon && list.every((n) => hasIcon(n.text, icon)) ? icon : null, marks });
  }
}
