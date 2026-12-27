// Panel: the tools and icons panel at the top right, and reflecting the selected nodes on it.
import { hasIcon, splitIcon } from "../../domain/icons";
import { hasMark } from "../../domain/markdown";
import type { StorePort } from "../ports/host";
import type { CommandsPort, InputPort, PanelPort, RangePort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { Palette, PaletteTool } from "../widgets/palette";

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
        onTool: (tool) => {
          this.useTool(tool);
          this.pressOutside();
        },
        onIcon: (id) => {
          this.to.commands.toggleNodeIcon(id);
          this.pressOutside();
        },
        // On a phone the panel opens only while it is used, so the remembered state (shared with other devices) is left alone
        onToggle: (open) => {
          if (!this.temporary) this.to.store.onPaletteToggle(open);
        },
      },
      stage.device !== "phone" && stage.options.paletteOpen,
    );
  }

  /** On a phone the panel would cover the map, so it starts collapsed and collapses again after one use. */
  private get temporary(): boolean {
    return this.stage.device === "phone";
  }

  pressOutside(): void {
    if (this.temporary && this.palette.isOpen) this.palette.setOpen(false, false);
  }

  destroy(): void {
    this.palette.destroy();
  }

  /** The settings changed. Open or close it to match the setting (the outside is not told). */
  syncOpen(): void {
    if (this.temporary) return;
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
