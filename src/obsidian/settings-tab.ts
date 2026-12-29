import { App, Plugin, PluginSettingTab, Setting, requireApiVersion } from "obsidian";
import type { SettingDefinitionItem } from "obsidian";
import { MEDIA_TARGETS } from "../domain/names";
import { DEFAULT_INDENT, INDENT_UNITS } from "../domain/tree";
import { EXPORT_TARGETS } from "../domain/names";
import { LANGUAGE_NAMES, LANGUAGE_SETTINGS, Translate } from "../ui/rules/i18n";
import type { PluginData } from "./stored-data";

/** What the settings tab asks of its surroundings (the plugin). */
export interface SettingsOwner {
  t: Translate;
  /** The stored data. Setting values are written here. */
  readonly data: PluginData;
  /** Writes the settings now and applies them to the open maps. */
  saveSettings(): Promise<void>;
}

const SETTING_KEYS = ["language", "nodeMaxChars", "bodyMaxHeight", "animate", "exportTo", "importMediaTo", "defaultIndent"] as const;
type SettingKey = (typeof SETTING_KEYS)[number];

/** One setting, described once. Both ways of drawing the tab are built from these rows, so they cannot fall out of step. */
type SettingRow = { key: SettingKey; name: string; desc: string } & (
  | { kind: "choice"; options: Record<string, string> }
  | { kind: "number"; min: number; max: number }
  | { kind: "toggle" }
);

// The tab is drawn in two ways from the same rows.
// Obsidian 1.13 or later draws it from getSettingDefinitions() (and so finds the settings in its settings search); it never calls display() there.
// Earlier versions know only display().
export class MindSweeperSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: Plugin & SettingsOwner,
  ) {
    super(app, plugin);
  }

  private rows(): SettingRow[] {
    const t = this.plugin.t;
    return [
      // Language goes at the top so it can be found even when the current language cannot be read
      {
        key: "language",
        name: t("settingLanguage"),
        desc: t("settingLanguageDesc"),
        kind: "choice",
        options: { auto: t("settingLanguageAuto"), en: LANGUAGE_NAMES.en, ja: LANGUAGE_NAMES.ja },
      },
      { key: "nodeMaxChars", name: t("settingWidth"), desc: t("settingWidthDesc"), kind: "number", min: 10, max: 200 },
      {
        key: "bodyMaxHeight",
        name: t("settingBodyHeight"),
        desc: t("settingBodyHeightDesc"),
        kind: "number",
        min: 0,
        max: 2000,
      },
      { key: "animate", name: t("settingAnimate"), desc: t("settingAnimateDesc"), kind: "toggle" },
      {
        key: "exportTo",
        name: t("settingExportTo"),
        desc: t("settingExportToDesc"),
        kind: "choice",
        // The order shown: the note's folder, the out folder, the dialog
        options: { note: t("settingExportToNote"), out: t("settingExportToOut"), ask: t("settingExportToAsk") },
      },
      {
        key: "importMediaTo",
        name: t("settingImportMediaTo"),
        desc: t("settingImportMediaToDesc"),
        kind: "choice",
        options: {
          note: t("settingImportMediaToNote"),
          assets: t("settingImportMediaToAssets"),
          obsidian: t("settingImportMediaToObsidian"),
        },
      },
      {
        key: "defaultIndent",
        name: t("settingIndent"),
        desc: t("settingIndentDesc"),
        kind: "choice",
        options: { tab: t("settingIndentTab"), space4: t("settingIndentSpace4"), space2: t("settingIndentSpace2") },
      },
    ];
  }

  /**
   * Puts a value from either way of drawing into the stored data and saves it.
   * An unknown choice goes back to the default, a number is rounded and kept within its range, and something that is not a number is ignored.
   * (The same rules as when `data.json` is loaded, in `stored-data.ts`.)
   */
  private async write(key: SettingKey, value: unknown): Promise<void> {
    const data = this.plugin.data;
    const row = this.rows().find((one) => one.key === key);
    if (!row) return;
    if (row.kind === "number") {
      // A number from Obsidian's number control, or the text of the input on the earlier way. An empty input changes nothing
      const typed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
      if (typeof typed !== "number" || !Number.isFinite(typed)) return;
      const rounded = Math.min(row.max, Math.max(row.min, Math.round(typed)));
      if (key === "nodeMaxChars") data.nodeMaxChars = rounded;
      else if (key === "bodyMaxHeight") data.bodyMaxHeight = rounded;
    } else if (key === "language") {
      data.language = LANGUAGE_SETTINGS.find((one) => one === value) ?? "auto";
    } else if (key === "animate") {
      data.animate = value === true;
    } else if (key === "exportTo") {
      data.exportTo = EXPORT_TARGETS.find((one) => one === value) ?? "note";
    } else if (key === "importMediaTo") {
      data.importMediaTo = MEDIA_TARGETS.find((one) => one === value) ?? "note";
    } else if (key === "defaultIndent") {
      data.defaultIndent = INDENT_UNITS.find((unit) => unit === value) ?? DEFAULT_INDENT;
    }
    await this.plugin.saveSettings();
  }

  // ---- Obsidian 1.13 or later: Obsidian draws the rows, and reads and writes values through the two methods below

  getSettingDefinitions(): SettingDefinitionItem[] {
    return this.rows().map((row) => {
      const { key, name, desc } = row;
      // Obsidian keeps a row whose id is unchanged when the tab is redrawn (the id defaults to the key), and it left the
      // "Language" row in the previous language after that row's own change (seen in Obsidian 1.16.2).
      // An id that changes with the wording makes it build the row again.
      // min and max make Obsidian refuse a number outside the range, with its own message beside the field
      const base = { id: `${key}:${name}`, name, desc };
      if (row.kind === "choice") return { ...base, control: { type: "dropdown", key, options: row.options } };
      if (row.kind === "number") return { ...base, control: { type: "number", key, min: row.min, max: row.max, step: 1 } };
      return { ...base, control: { type: "toggle", key } };
    });
  }

  /** The values are in the plugin's stored data, not in `plugin.settings` where Obsidian looks by default. */
  getControlValue(key: string): unknown {
    const known = SETTING_KEYS.find((one) => one === key);
    return known ? this.plugin.data[known] : undefined;
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const known = SETTING_KEYS.find((one) => one === key);
    if (!known) return;
    await this.write(known, value);
    // Redraw in the chosen language, after Obsidian has finished handling the change (it still is when this returns).
    // The ids of the rows change with the wording, which is what makes every row come out in the new language.
    // update() exists since Obsidian 1.13, as does the caller of this method; the check says so in a way the
    // community review can read (it reported the bare call as an API newer than minAppVersion). The check is
    // right around the call: the review did not accept one outside the timer's function
    if (known !== "language") return;
    this.containerEl.win.setTimeout(() => {
      if (requireApiVersion("1.13.0")) this.update();
    }, 0);
  }

  // ---- Obsidian before 1.13: the tab draws the rows itself

  display(): void {
    const { containerEl, plugin } = this;
    containerEl.empty();
    for (const row of this.rows()) {
      const setting = new Setting(containerEl).setName(row.name).setDesc(row.desc);
      const { key } = row;
      if (row.kind === "choice") {
        setting.addDropdown((dropdown) =>
          dropdown
            .addOptions(row.options)
            .setValue(String(plugin.data[key]))
            .onChange(async (value) => {
              await this.write(key, value);
              if (key === "language") this.display(); // Redraw in the chosen language
            }),
        );
      } else if (row.kind === "number") {
        setting.addText((text) => {
          text.inputEl.type = "number";
          text.setValue(String(plugin.data[key])).onChange((value) => this.write(key, value));
        });
      } else {
        setting.addToggle((toggle) =>
          toggle.setValue(plugin.data[key] === true).onChange((value) => this.write(key, value)),
        );
      }
    }
  }
}
