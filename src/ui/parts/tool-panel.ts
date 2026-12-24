// パネル。右上の道具とアイコンのパネルと、選んでいるノードの映し。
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

  /** 設定が変わった。開閉を、設定に合わせる（外側には知らせない）。 */
  syncOpen(): void {
    const open = this.stage.options.paletteOpen;
    if (this.palette.isOpen !== open) this.palette.setOpen(open, false);
  }

  /** パネルの道具。書式は、編集中なら選んでいる範囲、そうでなければ文字全体。 */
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
