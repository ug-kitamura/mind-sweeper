import { App, PluginSettingTab, Setting } from "obsidian";
import type { CanvasOptions, ViewState } from "./core/canvas";
import type MindSweeperPlugin from "./main";

export type ExportTarget = "note" | "ask";

export interface PluginData extends CanvasOptions {
  /** エクスポートの保存先。note: ノートと同じフォルダ、ask: 毎回、保存先を選ぶダイアログを出す。 */
  exportTo: ExportTarget;
  /** ファイルごとの、折りたたんでいるノードの一覧。 */
  folds: Record<string, string[]>;
  /** ファイルごとの、倍率・位置・選んでいるノード。 */
  views: Record<string, ViewState>;
}

export const DEFAULT_DATA: PluginData = {
  nodeMaxChars: 50,
  bodyMaxHeight: 220,
  animate: true,
  paletteOpen: true,
  exportTo: "note",
  folds: {},
  views: {},
};

// 宣言で書く設定の API（getSettingDefinitions）は Obsidian 1.13 から。それより前でも設定を出せるよう、今の書き方のままにする
// （Lint の警告を、わざと残している）
export class MindmapSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: MindSweeperPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl, plugin } = this;
    const t = plugin.t;
    containerEl.empty();

    const numberSetting = (
      name: string,
      desc: string,
      key: "nodeMaxChars" | "bodyMaxHeight",
      min: number,
      max: number,
    ) =>
      new Setting(containerEl)
        .setName(name)
        .setDesc(desc)
        .addText((text) => {
          text.inputEl.type = "number";
          text.setValue(String(plugin.data[key])).onChange(async (value) => {
            const n = Number(value);
            if (value.trim() === "" || !Number.isFinite(n)) return;
            plugin.data[key] = Math.min(max, Math.max(min, Math.round(n)));
            await plugin.saveSettings();
          });
        });

    numberSetting(t("settingWidth"), t("settingWidthDesc"), "nodeMaxChars", 10, 200);
    numberSetting(t("settingBodyHeight"), t("settingBodyHeightDesc"), "bodyMaxHeight", 0, 2000);

    new Setting(containerEl)
      .setName(t("settingAnimate"))
      .setDesc(t("settingAnimateDesc"))
      .addToggle((toggle) =>
        toggle.setValue(plugin.data.animate).onChange(async (value) => {
          plugin.data.animate = value;
          await plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(t("settingExportTo"))
      .setDesc(t("settingExportToDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("note", t("settingExportToNote"))
          .addOption("ask", t("settingExportToAsk"))
          .setValue(plugin.data.exportTo)
          .onChange(async (value) => {
            plugin.data.exportTo = value === "ask" ? "ask" : "note";
            await plugin.saveSettings();
          }),
      );
  }
}
