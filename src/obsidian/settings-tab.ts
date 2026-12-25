import { App, Plugin, PluginSettingTab, Setting } from "obsidian";
import { DEFAULT_INDENT, INDENT_UNITS } from "../domain/tree";
import { LANGUAGE_NAMES, LANGUAGE_SETTINGS } from "../ui/i18n";
import type { Translate } from "../ui/ports";
import type { PluginData } from "./stored-data";

/** 設定の画面が、まわり（プラグイン）に頼む事。 */
export interface SettingsOwner {
  t: Translate;
  /** 覚えておく物の中身。設定の値を、ここに書く。 */
  readonly data: PluginData;
  /** 設定を今すぐ書き、開いているマップに映す。 */
  saveSettings(): Promise<void>;
}

// 宣言で書く設定の API（getSettingDefinitions）は Obsidian 1.13 から。それより前でも設定を出せるよう、今の書き方のままにする
// （Lint の警告を、わざと残している）
export class MindSweeperSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: Plugin & SettingsOwner,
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

    // 言語は、読めない言語のときでも見つけられるよう、いちばん上に置く
    new Setting(containerEl)
      .setName(t("settingLanguage"))
      .setDesc(t("settingLanguageDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("auto", t("settingLanguageAuto"))
          .addOption("en", LANGUAGE_NAMES.en)
          .addOption("ja", LANGUAGE_NAMES.ja)
          .setValue(plugin.data.language)
          .onChange(async (value) => {
            plugin.data.language = LANGUAGE_SETTINGS.find((one) => one === value) ?? "auto";
            await plugin.saveSettings();
            this.display(); // 選んだ言語で描き直す
          }),
      );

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

    new Setting(containerEl)
      .setName(t("settingIndent"))
      .setDesc(t("settingIndentDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("tab", t("settingIndentTab"))
          .addOption("space4", t("settingIndentSpace4"))
          .addOption("space2", t("settingIndentSpace2"))
          .setValue(plugin.data.defaultIndent)
          .onChange(async (value) => {
            plugin.data.defaultIndent = INDENT_UNITS.find((unit) => unit === value) ?? DEFAULT_INDENT;
            await plugin.saveSettings();
          }),
      );
  }
}
