import {
  Component,
  Keymap,
  MarkdownRenderer,
  Menu,
  setIcon,
  Modifier,
  Notice,
  Scope,
  TFile,
  TextFileView,
  WorkspaceLeaf,
  normalizePath,
} from "obsidian";
import { CanvasHost, MindMapCanvas } from "./core/canvas";
import type { MapNode, NodeKind } from "./core/model";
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
  [["Mod"], "ArrowLeft"],
  [["Mod"], "ArrowRight"],
  [["Mod"], "ArrowUp"],
  [["Mod"], "ArrowDown"],
  [["Alt"], "ArrowUp"],
  [["Alt"], "ArrowDown"],
  [["Mod"], "z"],
  [["Mod", "Shift"], "z"],
  [["Mod"], "y"],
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
      icon: (name, el) => {
        setIcon(el, name);
        return el.childElementCount > 0;
      },
      notify: (message) => void new Notice(message),
      showNodeMenu: (node, evt) => this.showNodeMenu(node, evt),
      renameRoot: (title) => void this.renameFile(title),
      t: this.plugin.t,
    };
  }

  private showNodeMenu(node: MapNode, evt: MouseEvent): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const t = this.plugin.t;
    const menu = new Menu();
    const add = (title: string, icon: string, run: () => void) =>
      menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(run));

    add(t("addChild"), "plus", () => canvas.addChild(node));
    if (node.parent) add(t("addSibling"), "list-plus", () => canvas.addSibling(node));
    menu.addSeparator();
    add(t("edit"), "pencil", () => canvas.edit(node));
    const kinds: [NodeKind, "toHeading" | "toBullet" | "toOrdered" | "toText", string][] = [
      ["heading", "toHeading", "heading"],
      ["bullet", "toBullet", "list"],
      ["ordered", "toOrdered", "list-ordered"],
      ["text", "toText", "pilcrow"],
    ];
    const available = canvas.availableKinds(node);
    if (available.length) menu.addSeparator();
    for (const [kind, key, icon] of kinds) {
      if (available.includes(kind)) add(t(key), icon, () => canvas.setKind(node, kind));
    }
    if (node.parent && node.children.length) {
      add(t(node.collapsed ? "unfold" : "fold"), node.collapsed ? "chevrons-up-down" : "chevrons-down-up", () =>
        canvas.toggleFold(node),
      );
    }
    if (node.parent) {
      menu.addSeparator();
      add(t("remove"), "trash-2", () => canvas.deleteNode(node));
    }
    menu.showAtMouseEvent(evt);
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
