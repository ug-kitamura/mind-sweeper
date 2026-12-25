import { MarkdownView, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import * as obsidian from "obsidian";
import { StringKey, resolveLanguage, translator } from "../ui/i18n";
import { MindSweeperSettingTab, SettingsOwner } from "./settings-tab";
import { PluginData, StoredData } from "./stored-data";
import { MindMapView, VIEW_ICON, VIEW_TYPE, ViewOwner } from "./view";

/**
 * プラグインの本体。ビュー、設定の画面、コマンド、メニューの項目を Obsidian に登録し、
 * Markdown の表示とマップの表示を切り替える。覚えておく物の中身は `StoredData` が持つ。
 */
export default class MindSweeperPlugin extends Plugin implements ViewOwner, SettingsOwner {
  store = new StoredData(
    () => this.loadData(),
    (data) => this.saveData(data),
  );
  /** 今の言語の文言の表。設定「言語」を変えると、選び直す。 */
  private strings = translator("en");
  /** 文言を引く。渡した先を作り直さなくても言語が変わるよう、呼ばれるたびに今の表を見る。 */
  t = (key: StringKey): string => this.strings(key);

  /** 覚えておく物の中身。設定の画面とテストが、ここから読み書きする。 */
  get data(): PluginData {
    return this.store.data;
  }

  async onload(): Promise<void> {
    await this.store.load();
    this.applyLanguage();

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

    // ファイルのメニューと、Markdown 表示の「その他のオプション」に項目を足す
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

    // ノートの名前の変更と削除に、覚えている物を合わせる
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => this.store.renamed(oldPath, file.path)));
    this.registerEvent(this.app.vault.on("delete", (file) => this.store.deleted(file.path)));
  }

  /** 設定を今すぐ書き、開いているマップに映す。 */
  async saveSettings(): Promise<void> {
    await this.store.save();
    this.applyLanguage();
    this.applyOptions();
  }

  /** 設定「言語」と Obsidian の言語から、文言の表を選ぶ。 */
  private applyLanguage(): void {
    this.strings = translator(resolveLanguage(this.data.language, currentLanguage()));
  }

  /** パネルの開閉は、すべてのノートで共通。開いているほかのマップにも映す。 */
  setPaletteOpen(open: boolean): void {
    if (this.store.setPaletteOpen(open)) this.applyOptions();
  }

  /** 開いているマップの全部に、今の設定を映す。 */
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
   * 切り替える相手。操作中のペーンがノートならそれ。
   * サイドバー（ファイルの一覧など）を触ったあとは操作中のペーンがノートでなくなるので、
   * そのときは、ノートを並べる領域で最後に使っていたペーンを相手にする。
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

function currentLanguage(): string {
  // getLanguage は Obsidian 1.8 以降。それより前は保存されている言語設定を読む
  const getLanguage = (obsidian as { getLanguage?: () => string }).getLanguage;
  if (typeof getLanguage === "function") return getLanguage();
  return window.localStorage.getItem("language") ?? "en";
}
