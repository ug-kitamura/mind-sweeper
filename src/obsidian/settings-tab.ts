import { App, Plugin, PluginSettingTab, Setting } from "obsidian";
import { DEFAULT_INDENT, INDENT_UNITS } from "../domain/tree";
import { LANGUAGE_NAMES, LANGUAGE_SETTINGS } from "../ui/i18n";
import type { Translate } from "../ui/ports";
import type { PluginData } from "./stored-data";

/** What the settings tab asks of its surroundings (the plugin). */
export interface SettingsOwner {
  t: Translate;
  /** The stored data. Setting values are written here. */
  readonly data: PluginData;
  /** Writes the settings now and applies them to the open maps. */
  saveSettings(): Promise<void>;
}

// The declarative settings API (getSettingDefinitions) exists since Obsidian 1.13. The current style is kept so settings show on earlier versions too
// (the lint warning is left on purpose)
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

    // Language goes at the top so it can be found even when the current language cannot be read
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
            this.display(); // Redraw in the chosen language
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
