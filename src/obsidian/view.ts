import {
  Component,
  Keymap,
  MarkdownRenderer,
  Menu,
  Platform,
  Scope,
  TFile,
  TextFileView,
  WorkspaceLeaf,
  getIcon,
  normalizePath,
} from "obsidian";
import { hasBadNameChars, joinPath } from "../domain/names";
import type { ReadonlyNode } from "../domain/tree";
import type { ExportFormat } from "../ui/export-image";
import { registeredKeys } from "../ui/keymap";
import { MindMap } from "../ui/mind-map";
import type { MapHost, Translate } from "../ui/ports";
import { exportNode } from "./export-save";
import { draggedLinks, importFiles } from "./file-import";
import { suggestLinks } from "./link-suggestions";
import { MenuContext, showEditMenu, showNodeMenu } from "./menus";
import { PresentationScreen } from "./presentation";
import type { StoredData } from "./stored-data";
import { folderOfFile } from "./vault-paths";

export const VIEW_TYPE = "mind-sweeper";
export const VIEW_ICON = "network";

/** ビューが、まわり（プラグイン）に頼む事。ビューは、プラグインの本体を知らない。 */
export interface ViewOwner {
  t: Translate;
  /** 覚えておく物（設定、ファイルごとの折りたたみと表示の状態）。 */
  store: StoredData;
  /** パネルの開閉が変わった。開いているほかのマップにも映して、覚える。 */
  setPaletteOpen(open: boolean): void;
  /** そのペーンを、Markdown の表示に切り替える。 */
  showMarkdown(leaf: WorkspaceLeaf): Promise<void>;
}

/**
 * ヘルプのボタンの絵。丸の中の「?」。Obsidian に入っているアイコンの名前は版で変わってきたので、ある物を使う。
 */
function helpIcon(): string {
  return ["circle-question-mark", "circle-help", "help-circle"].find((id) => getIcon(id) !== null) ?? "help";
}

/**
 * マップのビュー。Obsidian のビューの決まり事（開く、閉じる、読む、書く、名前の変更）と、
 * マップ（`ui` の `MindMap`）への窓口をつなぐ所だけを持つ。メニュー、取り込み、保存などの中身は、同じ層の別のファイル。
 */
export class MindMapView extends TextFileView {
  /** マップの本体。名前は、操作テストが読むので、前のまま。 */
  canvas: MindMap | null = null;
  private screen: PresentationScreen;
  /** ヘッダーの倍率の表示と、今の倍率（1 が 100%）。 */
  private zoomEl: HTMLElement | null = null;
  private scale = 1;

  constructor(
    leaf: WorkspaceLeaf,
    private owner: ViewOwner,
  ) {
    super(leaf);
    this.screen = new PresentationScreen(this.containerEl, owner.t);
    this.scope = new Scope(this.app.scope);
    // マップが使うキーを、Obsidian 側の同じキーのホットキー（F2 = 名前の変更など）より優先させる。キーの一覧は、キーの表から作る
    for (const [modifiers, key] of registeredKeys()) {
      this.scope.register(modifiers, key, (evt) => (this.canvas?.handleKey(evt) ? false : undefined));
    }
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getIcon(): string {
    return VIEW_ICON;
  }

  canAcceptExtension(extension: string): boolean {
    return extension === "md";
  }

  protected async onOpen(): Promise<void> {
    await super.onOpen();
    const t = this.owner.t;
    this.ensureMap();
    // あとに足したボタンほど左に並ぶ。左から、検索、プレゼン、すべて展開、すべて折りたたむ、全体を表示、Markdown、ヘルプ
    this.addAction(helpIcon(), t("help"), () => this.canvas?.toggleHelp(Platform.isMacOS));
    this.addAction("file-text", t("openAsMarkdown"), () => void this.owner.showMarkdown(this.leaf));
    const fit = this.addAction("maximize", t("fit"), () => this.canvas?.fit());
    const collapse = this.addAction("chevrons-down-up", t("collapseAll"), () => this.canvas?.collapseAll());
    const expand = this.addAction("chevrons-up-down", t("expandAll"), () => this.canvas?.expandAll());
    const present = this.addAction("play", t("presentStart"), () => this.setPresenting(!this.isPresenting));
    const search = this.addAction("search", t("search"), () => this.canvas?.openSearch());
    // ボタンの列の左に、今の倍率を出す（押せない。マップの上には重ねない）
    const zoom = (this.zoomEl = search.ownerDocument.createElement("span"));
    zoom.className = "mind-sweeper-zoom";
    zoom.setAttribute("aria-label", t("zoom"));
    search.parentElement?.prepend(zoom);
    this.showScale(this.scale);
    // プレゼン中は、これだけをヘッダーに残す
    this.screen.setButtons([fit, collapse, expand, present, search, zoom], present);

    // 本文中の内部リンクをクリックで開けるようにする
    this.registerDomEvent(this.contentEl, "click", (evt) => {
      const link = (evt.target as HTMLElement).closest?.("a.internal-link");
      if (!link || !this.file) return;
      evt.preventDefault();
      const href = link.getAttribute("data-href") ?? link.getAttribute("href") ?? "";
      void this.app.workspace.openLinkText(href, this.file.path, Keymap.isModEvent(evt));
    });
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf === this.leaf) this.canvas?.focus();
      }),
    );
  }

  protected async onClose(): Promise<void> {
    // 入力中の内容を確定し、閉じるときの保存に含める。
    // canvas は破棄後もテキストを返せるので、保存がこの後に行われても内容は失われない。
    this.setPresenting(false);
    this.canvas?.destroy();
    await super.onClose();
  }

  async onUnloadFile(file: TFile): Promise<void> {
    // 別のファイルに切り替わる前に、待っている表示の状態を、今のファイルの名前で残す
    this.canvas?.flushView();
    await super.onUnloadFile(file);
  }

  getViewData(): string {
    return this.canvas ? this.canvas.getText() : this.data;
  }

  setViewData(data: string, clear: boolean): void {
    const canvas = this.ensureMap();
    // 自分が保存した内容がそのまま戻ってきた場合は何もしない
    if (!clear && data === canvas.getText()) return;
    canvas.load(data, this.file?.basename ?? "", {
      reset: clear,
      folded: clear && this.file ? this.owner.store.data.folds[this.file.path] : undefined,
      view: clear && this.file ? this.owner.store.data.views[this.file.path] : undefined,
    });
  }

  clear(): void {
    this.canvas?.load("", "", { reset: true });
  }

  async onRename(file: TFile): Promise<void> {
    await super.onRename(file);
    this.canvas?.setRootTitle(file.basename);
  }

  /** プレゼン中か。持ち主は、マップ（`editor` の見るだけのモード）。ここでは、別に持たない。 */
  get isPresenting(): boolean {
    return this.canvas?.isPresenting ?? false;
  }

  /** プレゼンモードに入る・終える。このペーンだけをウィンドウいっぱいに見せ、マップを見るだけにする。 */
  setPresenting(on: boolean): void {
    if (this.isPresenting === on) return;
    let inherited = false;
    if (on) {
      // 同じウィンドウでプレゼン中のマップがあれば、先に終える
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        const other = leaf.view;
        if (!(other instanceof MindMapView) || other === this || !other.isPresenting) continue;
        // 同じウィンドウなら、全画面を一度やめてまた入ることはせず、戻す役目だけを引き継ぐ
        if (other.screen.handOver(this.containerEl.ownerDocument)) inherited = true;
        other.setPresenting(false);
      }
    }
    this.screen.show(on, inherited);
    this.ensureMap().setPresenting(on);
    this.screen.showButton(on);
    this.canvas?.focus();
  }

  onPaneMenu(menu: Menu, source: string): void {
    menu.addItem((item) =>
      item
        .setTitle(this.owner.t("openAsMarkdown"))
        .setIcon("file-text")
        .setSection("pane")
        .onClick(() => void this.owner.showMarkdown(this.leaf)),
    );
    super.onPaneMenu(menu, source);
  }

  private ensureMap(): MindMap {
    if (this.canvas && !this.canvas.isDestroyed) return this.canvas;
    this.contentEl.classList.add("mind-sweeper-view");
    this.canvas = new MindMap(this.contentEl, this.createHost(), this.owner.store.data);
    return this.canvas;
  }

  /** マップが外に頼む事（`MapHost`）を、Obsidian と、同じ層のファイルにつなぐ。 */
  private createHost(): MapHost {
    const { store, t } = this.owner;
    // 折りたたみ状態はタイトルの並びで覚えるので、タイトルや構造が変わったときにも更新する
    const syncFolds = () => {
      if (this.file && this.canvas) store.setFolds(this.file.path, this.canvas.getFoldedPaths());
    };
    const show = (text: string, ms?: number) => this.canvas?.showMessage(text, ms) ?? null;
    const menus = (): MenuContext | null => {
      const map = this.canvas;
      if (!map) return null;
      const win = this.contentEl.ownerDocument.defaultView ?? window;
      return { map, t, win, exportNode: (node, format) => void this.exportNode(node, format) };
    };
    return {
      markdown: {
        renderMarkdown: (markdown, el) => {
          const child = this.addChild(new Component());
          const done = MarkdownRenderer.render(this.app, markdown, el, this.file?.path ?? "", child);
          return { done, dispose: () => this.removeChild(child) };
        },
      },
      resources: { resolveMedia: (link) => this.resolveMedia(link) },
      files: {
        importFiles: async (files, pasted) => {
          const source = this.file;
          return source ? importFiles({ app: this.app, source, t, show }, files, pasted) : [];
        },
        draggedLinks: (event) => (this.file ? draggedLinks(this.app, event, this.file) : null),
      },
      menus: {
        showNodeMenu: (node, at) => {
          const ctx = menus();
          if (ctx) showNodeMenu(ctx, node, at);
        },
        showEditMenu: (edit, at) => {
          const ctx = menus();
          if (ctx) showEditMenu(ctx, edit, at);
        },
      },
      links: { suggestLinks: (query) => suggestLinks(this.app, this.file?.path ?? "", query) },
      store: {
        onChange: () => {
          this.requestSave();
          syncFolds();
        },
        onFoldChange: syncFolds,
        onViewChange: () => {
          const view = this.file && this.canvas?.getViewState();
          if (this.file && view) store.setView(this.file.path, view);
        },
        onPaletteToggle: (open) => this.owner.setPaletteOpen(open),
      },
      note: { renameRoot: (title) => void this.renameFile(title) },
      presentation: { exit: () => this.setPresenting(false) },
      display: { onScaleChange: (scale) => this.showScale(scale) },
      t,
    };
  }

  /** ヘッダーの倍率の表示を合わせる。 */
  private showScale(scale: number): void {
    this.scale = scale;
    if (this.zoomEl) this.zoomEl.textContent = `${Math.round(scale * 100)}%`;
  }

  /** ノードと見えている子孫を、PNG か PDF にして保存する。 */
  async exportNode(node: ReadonlyNode, format: ExportFormat): Promise<void> {
    const map = this.canvas;
    const source = this.file;
    if (!map || !source) return;
    await exportNode({ app: this.app, map, source, t: this.owner.t, exportTo: this.owner.store.data.exportTo }, node, format);
  }

  /** 画像や動画の埋め込みの先から、表示に使う URL を得る。保管庫に無ければ null。 */
  private resolveMedia(link: string): string | null {
    if (/^https?:\/\//i.test(link)) return link;
    let path = link;
    try {
      path = decodeURIComponent(link);
    } catch {
      // そのまま探す
    }
    const file = this.app.metadataCache.getFirstLinkpathDest(path, this.file?.path ?? "");
    return file ? this.app.vault.getResourcePath(file) : null;
  }

  /** ルートのタイトルはファイル名なので、編集されたらファイル名を変更する。 */
  private async renameFile(title: string): Promise<void> {
    const file = this.file;
    if (!file) return;
    const t = this.owner.t;
    const name = title.trim();
    if (!name || hasBadNameChars(name)) {
      this.canvas?.showMessage(t("renameInvalid"));
      return;
    }
    const path = normalizePath(joinPath(folderOfFile(file), `${name}.${file.extension}`));
    if (path === file.path) return;
    if (this.app.vault.getAbstractFileByPath(path)) {
      this.canvas?.showMessage(t("renameExists"));
      return;
    }
    await this.app.fileManager.renameFile(file, path);
  }
}
