import {
  Component,
  Keymap,
  MarkdownRenderer,
  Menu,
  Modifier,
  Notice,
  Scope,
  TFile,
  TextFileView,
  WorkspaceLeaf,
  normalizePath,
  prepareFuzzySearch,
} from "obsidian";
import { CanvasHost, EditMenu, LinkSuggestion, MindMapCanvas } from "./core/canvas";
import { isBlock } from "./core/model";
import type { MapNode } from "./core/model";
import type MindSweeperPlugin from "./main";

export const VIEW_TYPE = "mind-sweeper";
export const VIEW_ICON = "network";

/** マップが使うキー。Obsidian 側の同じキーのホットキー（F2 = 名前の変更など）より優先させる。 */
const KEYS: [Modifier[], string][] = [
  [[], "Tab"],
  [[], "Insert"],
  [[], "Enter"],
  [["Shift"], "Enter"],
  [["Alt"], "Enter"],
  [[], "F2"],
  [[], " "],
  [[], "Delete"],
  [[], "Backspace"],
  [[], "ArrowLeft"],
  [[], "ArrowRight"],
  [[], "ArrowUp"],
  [[], "ArrowDown"],
  [["Shift"], "ArrowLeft"],
  [["Shift"], "ArrowRight"],
  [["Shift"], "ArrowUp"],
  [["Shift"], "ArrowDown"],
  [[], "Escape"],
  [["Mod"], "ArrowLeft"],
  [["Mod"], "ArrowRight"],
  [["Mod"], "ArrowUp"],
  [["Mod"], "ArrowDown"],
  [["Mod"], "Home"],
  [["Mod"], "End"],
  [[], "Home"],
  [[], "End"],
  [["Mod"], "l"],
  [[], "ContextMenu"],
  [["Shift"], "F10"],
  [["Mod"], "z"],
  [["Mod", "Shift"], "z"],
  [["Mod"], "y"],
  [["Mod"], "b"],
  [["Mod"], "i"],
  [["Mod"], "f"],
  [[], "F3"],
  [["Shift"], "F3"],
];

export class MindMapView extends TextFileView {
  canvas: MindMapCanvas | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: MindSweeperPlugin,
  ) {
    super(leaf);
    this.scope = new Scope(this.app.scope);
    for (const [modifiers, key] of KEYS) {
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
    const t = this.plugin.t;
    this.ensureCanvas();
    this.addAction("file-text", t("openAsMarkdown"), () => void this.plugin.showMarkdown(this.leaf));
    this.addAction("maximize", t("fit"), () => this.canvas?.fit());
    this.addAction("chevrons-down-up", t("collapseAll"), () => this.canvas?.collapseAll());
    this.addAction("chevrons-up-down", t("expandAll"), () => this.canvas?.expandAll());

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
    const canvas = this.ensureCanvas();
    // 自分が保存した内容がそのまま戻ってきた場合は何もしない
    if (!clear && data === canvas.getText()) return;
    canvas.load(data, this.file?.basename ?? "", {
      reset: clear,
      folded: clear && this.file ? this.plugin.data.folds[this.file.path] : undefined,
      view: clear && this.file ? this.plugin.data.views[this.file.path] : undefined,
    });
  }

  clear(): void {
    this.canvas?.load("", "", { reset: true });
  }

  async onRename(file: TFile): Promise<void> {
    await super.onRename(file);
    this.canvas?.setRootTitle(file.basename);
  }

  onPaneMenu(menu: Menu, source: string): void {
    menu.addItem((item) =>
      item
        .setTitle(this.plugin.t("openAsMarkdown"))
        .setIcon("file-text")
        .setSection("pane")
        .onClick(() => void this.plugin.showMarkdown(this.leaf)),
    );
    super.onPaneMenu(menu, source);
  }

  private ensureCanvas(): MindMapCanvas {
    if (this.canvas && !this.canvas.isDestroyed) return this.canvas;
    this.contentEl.classList.add("hmm-view");
    this.canvas = new MindMapCanvas(this.contentEl, this.createHost(), this.plugin.data);
    return this.canvas;
  }

  private createHost(): CanvasHost {
    // 折りたたみ状態はタイトルの並びで覚えるので、タイトルや構造が変わったときにも更新する
    const syncFolds = () => {
      if (this.file && this.canvas) this.plugin.setFolds(this.file.path, this.canvas.getFoldedPaths());
    };
    return {
      renderMarkdown: (markdown, el) => {
        const child = this.addChild(new Component());
        const done = MarkdownRenderer.render(this.app, markdown, el, this.file?.path ?? "", child);
        return { done, dispose: () => this.removeChild(child) };
      },
      onChange: () => {
        this.requestSave();
        syncFolds();
      },
      onFoldChange: syncFolds,
      onViewChange: () => {
        const view = this.file && this.canvas?.getViewState();
        if (this.file && view) this.plugin.setView(this.file.path, view);
      },
      suggestLinks: (query) => this.suggestLinks(query),
      notify: (message) => void new Notice(message),
      showNodeMenu: (node, at) => this.showNodeMenu(node, at),
      showEditMenu: (menu, at) => this.showEditMenu(menu, at),
      resolveMedia: (link) => this.resolveMedia(link),
      onPaletteToggle: (open) => this.plugin.setPaletteOpen(open),
      renameRoot: (title) => void this.renameFile(title),
      t: this.plugin.t,
    };
  }

  private showNodeMenu(node: MapNode, at: { x: number; y: number }): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const t = this.plugin.t;
    const menu = new Menu();
    const add = (title: string, icon: string, run: () => void) =>
      menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(run));
    // 複数選んでいるときは、まとめてできること（切り取り・コピー・削除）だけを出す
    const many = canvas.selection().length > 1;
    const clipboard = (this.contentEl.ownerDocument.defaultView ?? window).navigator.clipboard;
    const failed = () => void new Notice(t("clipboardFailed"));
    // メニューの相手は、選んでいるノード（複数なら全部）。キーの Ctrl+C / Ctrl+X / Ctrl+V と同じ結果にする
    const copy = async (cut: boolean) => {
      const text = canvas.copyText();
      if (!text) return;
      try {
        await clipboard.writeText(text);
      } catch {
        return failed();
      }
      if (cut) canvas.cutText();
    };
    const paste = async () => {
      let text: string;
      try {
        text = await clipboard.readText();
      } catch {
        return failed();
      }
      canvas.pasteText(text, node);
    };

    if (!many) {
      // コード・引用・表は子を持てないので、足す項目も出さない
      if (!isBlock(node)) add(t("addChild"), "plus", () => canvas.addChild(node));
      if (node.parent) add(t("addSibling"), "list-plus", () => canvas.addSibling(node));
      menu.addSeparator();
      add(t("edit"), "pencil", () => canvas.edit(node));
      if (node.children.length) {
        add(t(node.collapsed ? "unfold" : "fold"), node.collapsed ? "chevrons-up-down" : "chevrons-down-up", () =>
          canvas.toggleFold(node),
        );
      }
      menu.addSeparator();
    }
    if (node.parent) add(t("cut"), "scissors", () => void copy(true));
    add(t("copy"), "copy", () => void copy(false));
    if (!many && !isBlock(node)) add(t("paste"), "clipboard-paste", () => void paste());
    // 文字全体の書式。見出し・バレット・番号・文だけ（ルートはファイル名、コード・引用・表は中身が Markdown）
    if (many || (node.parent && !isBlock(node))) {
      menu.addSeparator();
      add(t("bold"), "bold", () => canvas.toggleFormat("bold"));
      add(t("italic"), "italic", () => canvas.toggleFormat("italic"));
      add(t("highlight"), "highlighter", () => canvas.toggleFormat("highlight"));
    }
    if (node.parent) {
      menu.addSeparator();
      add(t("remove"), "trash-2", () => canvas.deleteSelection());
    }
    menu.showAtPosition(at);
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

  /** 編集中の入力欄のメニュー。貼り付けは載せない（Ctrl+V を使う）。 */
  private showEditMenu(edit: EditMenu, at: { x: number; y: number }): void {
    const t = this.plugin.t;
    const menu = new Menu();
    const add = (title: string, icon: string, enabled: boolean, run: () => void) =>
      menu.addItem((item) => item.setTitle(title).setIcon(icon).setDisabled(!enabled).onClick(run));
    const clipboard = (this.contentEl.ownerDocument.defaultView ?? window).navigator.clipboard;
    const copy = async (cut: boolean) => {
      try {
        await clipboard.writeText(edit.selectedText);
      } catch {
        return void new Notice(t("clipboardFailed"));
      }
      if (cut) edit.run("delete");
    };
    const picked = edit.hasSelection;
    add(t("cut"), "scissors", picked, () => void copy(true));
    add(t("copy"), "copy", picked, () => void copy(false));
    if (edit.formats) {
      menu.addSeparator();
      add(t("bold"), "bold", picked, () => edit.run("bold"));
      add(t("italic"), "italic", picked, () => edit.run("italic"));
      add(t("highlight"), "highlighter", picked, () => edit.run("highlight"));
      add(t("inlineCode"), "code", picked, () => edit.run("code"));
    }
    menu.addSeparator();
    add(t("remove"), "trash-2", picked, () => edit.run("delete"));
    add(t("selectAll"), "text-select", true, () => edit.run("selectAll"));
    // 選ばずに閉じたときも、入力欄にフォーカスと範囲を戻す。項目の実行より先に呼ばれても後に呼ばれてもよい
    menu.onHide(() => window.setTimeout(() => edit.close(), 0));
    menu.showAtPosition(at);
  }

  /** 「[[」の候補。ノートの名前を、打った文字に合う順に返す。何も打っていなければ、最近開いた順。 */
  private suggestLinks(query: string): LinkSuggestion[] {
    const source = this.file?.path ?? "";
    const files = this.app.vault.getMarkdownFiles();
    const limit = 20;
    let hits: TFile[];
    const text = query.trim();
    if (!text) {
      const recent = this.app.workspace.getLastOpenFiles();
      const order = new Map(recent.map((path, i) => [path, i]));
      hits = files
        .filter((f) => f.path !== source)
        .sort((a, b) => (order.get(a.path) ?? Infinity) - (order.get(b.path) ?? Infinity) || b.stat.mtime - a.stat.mtime)
        .slice(0, limit);
    } else {
      const search = prepareFuzzySearch(text);
      // フォルダを含めて打ったとき（「/」がある）は、パス全体と比べる
      const byPath = text.includes("/");
      const scored: { file: TFile; score: number }[] = [];
      for (const file of files) {
        const hit = search(byPath ? file.path : file.basename);
        if (hit) scored.push({ file, score: hit.score });
      }
      hits = scored
        .sort((a, b) => b.score - a.score || a.file.basename.length - b.file.basename.length)
        .slice(0, limit)
        .map((s) => s.file);
    }
    return hits.map((file) => ({
      title: file.basename,
      note: file.parent && !file.parent.isRoot() ? file.parent.path : "",
      // リンクの書き方（[[名前]] か [名前](パス)）は、Obsidian の設定に従う
      insert: this.app.fileManager.generateMarkdownLink(file, source),
    }));
  }

  /** ルートのタイトルはファイル名なので、編集されたらファイル名を変更する。 */
  private async renameFile(title: string): Promise<void> {
    const file = this.file;
    if (!file) return;
    const name = title.trim();
    if (!name || /[\\/:*?"<>|#^[\]]/.test(name)) {
      new Notice(this.plugin.t("renameInvalid"));
      return;
    }
    const folder = file.parent && !file.parent.isRoot() ? file.parent.path + "/" : "";
    const path = normalizePath(`${folder}${name}.${file.extension}`);
    if (path === file.path) return;
    if (this.app.vault.getAbstractFileByPath(path)) {
      new Notice(this.plugin.t("renameExists"));
      return;
    }
    await this.app.fileManager.renameFile(file, path);
  }
}
