import { MarkdownView, Plugin, TFile, WorkspaceLeaf, addIcon, getLanguage, removeIcon } from "obsidian";
import { StringKey, resolveLanguage, translator } from "../ui/rules/i18n";
import { KeptHistories } from "./kept-histories";
import { NoteButtons } from "./note-buttons";
import { MindSweeperSettingTab, SettingsOwner } from "./settings-tab";
import { PluginData, StoredData } from "./stored-data";
import { HELP_ICON, MindMapView, VIEW_ICON, VIEW_TYPE, ViewOwner, helpIconSvg } from "./view";

/**
 * The plugin itself. Registers the view, the settings tab, commands and menu items with Obsidian, and
 * switches between the Markdown view and the map view. The stored data is held by `StoredData`.
 */
export default class MindSweeperPlugin extends Plugin implements ViewOwner, SettingsOwner {
  store = new StoredData(
    () => this.loadData(),
    (data) => this.saveData(data),
  );
  histories = new KeptHistories();
  /** The "Open as mind map" buttons in the headers of the note panes. */
  private noteButtons = new NoteButtons(this.app.workspace, {
    icon: VIEW_ICON,
    title: () => this.t("openAsMindmap"),
    run: (view) => {
      if (view.file) void this.showMindmap(view.leaf, view.file);
    },
  });
  /** The string table of the current language. Chosen again when the "Language" setting changes. */
  private strings = translator("en");
  /** Looks up a string. It reads the current table on every call, so the language changes without rebuilding whatever received it. */
  t = (key: StringKey): string => this.strings(key);

  /** The stored data. The settings tab and the tests read and write through here. */
  get data(): PluginData {
    return this.store.data;
  }

  async onload(): Promise<void> {
    await this.store.load();
    this.applyLanguage();

    // The picture of the help button is our own; register it before any map view is built, and take it away when disabled
    addIcon(HELP_ICON, helpIconSvg());
    this.register(() => removeIcon(HELP_ICON));
    this.registerView(VIEW_TYPE, (leaf) => new MindMapView(leaf, this));
    this.addSettingTab(new MindSweeperSettingTab(this.app, this));

    this.addRibbonIcon(VIEW_ICON, this.t("toggleView"), () => void this.toggleActive());

    this.addCommand({
      id: "toggle-view",
      name: this.t("toggleView"),
      checkCallback: (checking) => {
        const target = this.activeTarget();
        if (!target) return false;
        if (!checking) void this.toggleActive();
        return true;
      },
    });
    const viewCommand = (id: string, key: StringKey, run: (view: MindMapView) => void) =>
      this.addCommand({
        id,
        name: this.t(key),
        checkCallback: (checking) => {
          const view = this.app.workspace.getActiveViewOfType(MindMapView);
          if (!view) return false;
          if (!checking) run(view);
          return true;
        },
      });
    viewCommand("fit", "fit", (view) => view.canvas?.fit());
    viewCommand("expand-all", "expandAll", (view) => view.canvas?.expandAll());
    viewCommand("collapse-all", "collapseAll", (view) => view.canvas?.collapseAll());
    viewCommand("search", "search", (view) => view.canvas?.openSearch());
    viewCommand("toggle-presentation", "presentToggle", (view) => view.setPresenting(!view.isPresenting));

    // Add an item to the file menu and to "More options" of the Markdown view
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file, _source, leaf) => {
        if (!(file instanceof TFile) || file.extension !== "md") return;
        if (leaf?.view instanceof MindMapView) return;
        menu.addItem((item) =>
          item
            .setTitle(this.t("openAsMindmap"))
            .setIcon(VIEW_ICON)
            .onClick(() => void this.showMindmap(leaf ?? this.app.workspace.getLeaf(false), file)),
        );
      }),
    );

    // Put the "Open as mind map" button in the header of every note pane, also of the ones opened later.
    // A pane that changes its view (back from the map, a new tab, a split) comes with "layout-change";
    // a background tab becomes a real view only when it comes to the front, hence "active-leaf-change"
    const { workspace } = this.app;
    workspace.onLayoutReady(() => this.noteButtons.sync());
    this.registerEvent(workspace.on("layout-change", () => this.noteButtons.sync()));
    this.registerEvent(workspace.on("active-leaf-change", () => this.noteButtons.sync()));
    this.register(() => this.noteButtons.clear());

    // Keep the stored data in step with renames and deletions of notes
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        this.store.renamed(oldPath, file.path);
        this.histories.renamed(oldPath, file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        this.store.deleted(file.path);
        this.histories.deleted(file.path);
      }),
    );
  }

  /** Writes the settings now and applies them to the open maps. */
  async saveSettings(): Promise<void> {
    await this.store.save();
    this.applyLanguage();
    this.applyOptions();
  }

  /** Chooses the string table from the "Language" setting and Obsidian's language. */
  private applyLanguage(): void {
    this.strings = translator(resolveLanguage(this.data.language, getLanguage()));
    this.noteButtons.rename();
  }

  /** Whether the panel is open is shared by all notes. Applied to the other open maps too. */
  setPaletteOpen(open: boolean): void {
    if (this.store.setPaletteOpen(open)) this.applyOptions();
  }

  /** Applies the current settings to all open maps. */
  private applyOptions(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof MindMapView) leaf.view.canvas?.setOptions(this.data);
    }
  }

  async showMindmap(leaf: WorkspaceLeaf, file: TFile): Promise<void> {
    await leaf.setViewState({ type: VIEW_TYPE, state: { file: file.path }, active: true });
  }

  async showMarkdown(leaf: WorkspaceLeaf): Promise<void> {
    const file = leaf.view instanceof MindMapView ? leaf.view.file : null;
    if (!file) return;
    await leaf.setViewState({ type: "markdown", state: { file: file.path }, active: true });
  }

  /**
   * The target to switch. If the active pane is a note, that one.
   * After touching the sidebar (the file explorer, for example) the active pane is no longer a note,
   * so then the pane last used in the main area is the target.
   */
  private activeTarget(): { leaf: WorkspaceLeaf; file: TFile; mindmap: boolean } | null {
    const { workspace } = this.app;
    const view =
      workspace.getActiveViewOfType(MindMapView) ??
      workspace.getActiveViewOfType(MarkdownView) ??
      workspace.getMostRecentLeaf()?.view;
    if (view instanceof MindMapView && view.file) return { leaf: view.leaf, file: view.file, mindmap: true };
    if (view instanceof MarkdownView && view.file?.extension === "md") {
      return { leaf: view.leaf, file: view.file, mindmap: false };
    }
    return null;
  }

  private async toggleActive(): Promise<void> {
    const target = this.activeTarget();
    if (!target) return;
    if (target.mindmap) await this.showMarkdown(target.leaf);
    else await this.showMindmap(target.leaf, target.file);
  }
}
