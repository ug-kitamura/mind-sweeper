import { MarkdownView, Plugin, TFile, WorkspaceLeaf, debounce } from "obsidian";
import * as obsidian from "obsidian";
import { StringKey, translator } from "./ui/i18n";
import type { ViewState } from "./ui/ports";
import { DEFAULT_DATA, MindmapSettingTab, PluginData } from "./settings";
import { MindMapView, VIEW_ICON, VIEW_TYPE } from "./view";

/** 折りたたみ状態と表示の状態を覚えておくファイル数の上限。 */
const FOLD_FILE_LIMIT = 300;

/** いちばん古いものから捨てて、上限に収める。 */
function trim(record: Record<string, unknown>): void {
  const paths = Object.keys(record);
  for (const old of paths.slice(0, Math.max(0, paths.length - FOLD_FILE_LIMIT))) delete record[old];
}

export default class MindSweeperPlugin extends Plugin {
  data: PluginData = { ...DEFAULT_DATA, folds: {}, views: {} };
  t: (key: StringKey) => string = translator("en");

  private saveSoon = debounce(() => void this.saveData(this.data), 1000, true);

  async onload(): Promise<void> {
    this.t = translator(currentLanguage());
    const stored = ((await this.loadData()) ?? {}) as Partial<PluginData>;
    this.data = {
      ...DEFAULT_DATA,
      ...stored,
      folds: { ...(stored.folds ?? {}) },
      views: { ...(stored.views ?? {}) },
    };
    // 以前の版の「ノードの展開方向」は使わない（右側だけに並べる）。最大幅は px から文字数に変えた
    delete (this.data as { layout?: unknown }).layout;
    delete (this.data as { nodeMaxWidth?: unknown }).nodeMaxWidth;

    this.registerView(VIEW_TYPE, (leaf) => new MindMapView(leaf, this));
    this.addSettingTab(new MindmapSettingTab(this.app, this));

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

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        const folds = this.data.folds[oldPath];
        const view = this.data.views[oldPath];
        if (!folds && !view) return;
        delete this.data.folds[oldPath];
        delete this.data.views[oldPath];
        if (folds) this.data.folds[file.path] = folds;
        if (view) this.data.views[file.path] = view;
        this.saveSoon();
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (!this.data.folds[file.path] && !this.data.views[file.path]) return;
        delete this.data.folds[file.path];
        delete this.data.views[file.path];
        this.saveSoon();
      }),
    );
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.data);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof MindMapView) leaf.view.canvas?.setOptions(this.data);
    }
  }

  setFolds(path: string, folds: string[]): void {
    delete this.data.folds[path];
    if (folds.length) this.data.folds[path] = folds;
    trim(this.data.folds);
    this.saveSoon();
  }

  /** パネルの開閉は、すべてのノートで共通。開いているほかのマップにも映す。 */
  setPaletteOpen(open: boolean): void {
    if (this.data.paletteOpen === open) return;
    this.data.paletteOpen = open;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof MindMapView) leaf.view.canvas?.setOptions(this.data);
    }
    this.saveSoon();
  }

  setView(path: string, view: ViewState): void {
    delete this.data.views[path];
    this.data.views[path] = view;
    trim(this.data.views);
    this.saveSoon();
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
