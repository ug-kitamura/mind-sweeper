import { App, PluginSettingTab, Setting } from "obsidian";
import type { CanvasOptions } from "./core/canvas";
import type HeadingMindmapPlugin from "./main";

export interface PluginData extends CanvasOptions {
  /** ファイルごとの、折りたたんでいるノードの一覧。 */
  folds: Record<string, string[]>;
}

export const DEFAULT_DATA: PluginData = {
  layout: "both",
  nodeMaxWidth: 300,
  bodyMaxHeight: 220,
  animate: true,
  folds: {},
};

export class MindmapSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: HeadingMindmapPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl, plugin } = this;
    const t = plugin.t;
    containerEl.empty();

    new Setting(containerEl)
      .setName(t("settingLayout"))
      .setDesc(t("settingLayoutDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("both", t("layoutBoth"))
          .addOption("right", t("layoutRight"))
          .setValue(plugin.data.layout)
          .onChange(async (value) => {
            plugin.data.layout = value === "right" ? "right" : "both";
            await plugin.saveSettings();
          }),
      );

    const numberSetting = (
      name: string,
      desc: string,
      key: "nodeMaxWidth" | "bodyMaxHeight",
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

    numberSetting(t("settingWidth"), t("settingWidthDesc"), "nodeMaxWidth", 120, 800);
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
  }
}
