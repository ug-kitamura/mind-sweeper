import {
  Component,
  FileSystemAdapter,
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
  setIcon,
} from "obsidian";
import { CanvasHost, EditMenu, LinkSuggestion, MindMapCanvas } from "./core/canvas";
import { ExportFormat, exportName, pdfBytes, pngBytes } from "./core/export";
import { isBlock } from "./core/model";
import type { MapNode } from "./core/model";
import type MindSweeperPlugin from "./main";

export const VIEW_TYPE = "mind-sweeper";

/** 年月日時分秒を続けて書いた文字（20261223125000）。 */
function timestamp(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}
export const VIEW_ICON = "network";

/** プレゼン中に、ペーンから body の手前までの先祖に付ける目印。目印の無い兄弟は CSS で隠す。 */
const PRESENT_PATH = "hmm-present-path";
/** プレゼン中のペーン（ヘッダーとマップ）に付ける目印。 */
const PRESENT_TARGET = "hmm-present-target";
/** プレゼン中の body に付ける目印。ウィンドウのボタンを隠すのに使う。 */
const PRESENT_BODY = "hmm-presenting";
/** プレゼン中もヘッダーに残すボタンの目印。 */
const PRESENT_KEEP = "hmm-present-keep";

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
  private presenting = false;
  private presentButton: HTMLElement | null = null;
  /** プレゼンに入るときに、こちらでウィンドウを全画面にしたか（終えるときに戻すため）。 */
  private madeFullScreen = false;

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
    // あとに足したボタンほど左に並ぶ。左から、検索、プレゼン、すべて展開、すべて折りたたむ、全体を表示、Markdown
    this.addAction("file-text", t("openAsMarkdown"), () => void this.plugin.showMarkdown(this.leaf));
    const keep = [
      this.addAction("maximize", t("fit"), () => this.canvas?.fit()),
      this.addAction("chevrons-down-up", t("collapseAll"), () => this.canvas?.collapseAll()),
      this.addAction("chevrons-up-down", t("expandAll"), () => this.canvas?.expandAll()),
      (this.presentButton = this.addAction("play", t("presentStart"), () => this.setPresenting(!this.presenting))),
      this.addAction("search", t("search"), () => this.canvas?.openSearch()),
    ];
    // プレゼン中は、このボタンだけをヘッダーに残す
    for (const button of keep) button.classList.add(PRESENT_KEEP);
    this.presentButton.dataset.action = "present";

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

  get isPresenting(): boolean {
    return this.presenting;
  }

  /**
   * プレゼンモードに入る・終える。このペーンだけをウィンドウいっぱいに見せ、マップを見るだけにする。
   * ペーンから body の手前までの先祖に目印を付け、目印の無い兄弟（サイドバー、タブの見出し、ほかのペーンなど）を CSS で隠す。
   */
  setPresenting(on: boolean): void {
    if (this.presenting === on) return;
    let inherited = false;
    if (on) {
      // 同じウィンドウでプレゼン中のマップがあれば、先に終える
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        const other = leaf.view;
        if (!(other instanceof MindMapView) || other === this || !other.presenting) continue;
        // 同じウィンドウなら、全画面を一度やめてまた入ることはせず、戻す役目だけを引き継ぐ
        if (other.madeFullScreen && other.containerEl.ownerDocument === this.containerEl.ownerDocument) {
          other.madeFullScreen = false;
          inherited = true;
        }
        other.setPresenting(false);
      }
    }
    this.presenting = on;
    const body = this.containerEl.ownerDocument.body;
    // ウィンドウのボタン（最小化、最大化、閉じる）は body の直下にあるので、body の目印で隠す
    body.classList.toggle(PRESENT_BODY, on);
    this.setFullScreen(on);
    if (inherited) this.madeFullScreen = true;
    this.containerEl.classList.toggle(PRESENT_TARGET, on);
    for (let el = this.containerEl.parentElement; el && el !== body; el = el.parentElement) {
      el.classList.toggle(PRESENT_PATH, on);
    }
    this.canvas?.setPresenting(on);
    const button = this.presentButton;
    if (button) {
      const label = this.plugin.t(on ? "presentStop" : "presentStart");
      setIcon(button, on ? "pause" : "play");
      button.setAttribute("aria-label", label);
      button.dataset.presenting = String(on);
    }
    this.canvas?.focus();
  }

  /**
   * プレゼンに入るときに、このペーンのいるウィンドウを全画面にし、終えるときに戻す。
   * 入る前から全画面だったときは、終えても全画面のまま。ウィンドウを操作できない環境（モバイルなど）では何もしない。
   */
  private setFullScreen(on: boolean): void {
    try {
      const win = this.containerEl.ownerDocument.defaultView as unknown as {
        electronWindow?: any;
        require?: (name: string) => any;
      } | null;
      const main = window as unknown as { require?: (name: string) => any };
      const require = win?.require ?? main.require;
      const target = win?.electronWindow ?? (require?.("electron")?.remote ?? require?.("@electron/remote"))?.getCurrentWindow?.();
      if (typeof target?.setFullScreen !== "function") return;
      if (on) {
        this.madeFullScreen = typeof target.isFullScreen === "function" ? !target.isFullScreen() : true;
        if (this.madeFullScreen) target.setFullScreen(true);
      } else {
        if (this.madeFullScreen) target.setFullScreen(false);
        this.madeFullScreen = false;
      }
    } catch (error) {
      console.error(error);
    }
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
    this.canvas.setPresenting(this.presenting);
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
      importMedia: (files, pasted) => this.importMedia(files, pasted),
      onPaletteToggle: (open) => this.plugin.setPaletteOpen(open),
      onPresentExit: () => this.setPresenting(false),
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
    if (!many) {
      // ルートは全体、ほかはそのノードから下。PNG と PDF は項目を分ける（1 回で選べるように）
      menu.addSeparator();
      add(t(node.parent ? "exportBranchPng" : "exportAllPng"), "image-down", () => void this.exportNode(node, "png"));
      add(t(node.parent ? "exportBranchPdf" : "exportAllPdf"), "file-down", () => void this.exportNode(node, "pdf"));
    }
    if (node.parent) {
      menu.addSeparator();
      add(t("remove"), "trash-2", () => canvas.deleteSelection());
    }
    menu.showAtPosition(at);
  }

  /** ノードと見えている子孫を、PNG か PDF にして保存する。 */
  async exportNode(node: MapNode, format: ExportFormat): Promise<void> {
    const canvas = this.canvas;
    const file = this.file;
    if (!canvas || !file) return;
    const t = this.plugin.t;
    // メッセージは、Obsidian の通知ではなく、マップの右下に出す
    const hideProgress = canvas.showMessage(t("exporting"), 0);
    try {
      const image = await canvas.exportImage(node);
      if (!image) throw new Error("nothing to export");
      const bytes = format === "png" ? await pngBytes(image) : await pdfBytes(image);
      const name = exportName(file.basename, node.parent ? node.text : null) + "." + format;
      const saved = await this.saveExport(name, format, bytes, file);
      hideProgress();
      if (saved) canvas.showMessage(t("exported") + saved);
    } catch (error) {
      console.error(error);
      hideProgress();
      canvas.showMessage(t("exportFailed"));
    }
  }

  /**
   * エクスポートしたファイルを保存する。保存した場所を返す。取り消したときは null。
   * 既定は、ノートと同じフォルダに保存する（同じ名前は番号を付ける）。
   * 設定が「毎回選ぶ」で、保存先を選ぶダイアログを出せる環境（デスクトップ）では、ダイアログで選んだ場所に保存する。
   */
  private async saveExport(name: string, format: ExportFormat, bytes: ArrayBuffer, source: TFile): Promise<string | null> {
    const dialog = this.plugin.data.exportTo === "ask" ? this.saveDialog() : null;
    if (dialog) {
      const picked = await dialog(this.dialogPath(name, source), format);
      if (!picked) return null;
      const fs = (window as unknown as { require: (name: string) => any }).require("fs");
      await fs.promises.writeFile(picked, new Uint8Array(bytes));
      return picked;
    }
    const folder = source.parent && !source.parent.isRoot() ? source.parent.path + "/" : "";
    const dot = name.lastIndexOf(".");
    let path = normalizePath(folder + name);
    for (let n = 1; this.app.vault.getAbstractFileByPath(path); n++) {
      path = normalizePath(`${folder}${name.slice(0, dot)} ${n}${name.slice(dot)}`);
    }
    await this.app.vault.createBinary(path, bytes);
    return path;
  }

  /**
   * 保存先を選ぶダイアログに最初に入れる場所。ノートのあるフォルダの中の、その名前（絶対パス）。
   * 保管庫の場所が分からない環境では、名前だけ（OS が、前に使ったフォルダを開く）。
   */
  private dialogPath(name: string, source: TFile): string {
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) return name;
    const base = adapter.getBasePath();
    const sep = base.includes("\\") ? "\\" : "/";
    const folder = source.parent && !source.parent.isRoot() ? source.parent.path : "";
    return [base.replace(/[\\/]+$/, ""), ...folder.split("/").filter(Boolean), name].join(sep);
  }

  /** 保存先を選ぶダイアログ（Electron）。使えない環境では null。 */
  private saveDialog(): ((name: string, format: ExportFormat) => Promise<string | null>) | null {
    try {
      const require = (window as unknown as { require?: (name: string) => any }).require;
      const remote = require?.("electron")?.remote ?? require?.("@electron/remote");
      const show = remote?.dialog?.showSaveDialog;
      if (typeof show !== "function" || typeof require?.("fs")?.promises?.writeFile !== "function") return null;
      return async (name, format) => {
        const options = { defaultPath: name, filters: [{ name: format.toUpperCase(), extensions: [format] }] };
        const owner = remote.getCurrentWindow?.();
        const result = owner ? await remote.dialog.showSaveDialog(owner, options) : await remote.dialog.showSaveDialog(options);
        return result.canceled || !result.filePath ? null : (result.filePath as string);
      };
    } catch {
      return null;
    }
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

  /** 外の画像や動画のファイルを、ノートと同じフォルダに取り込み、ファイルごとの埋め込みの文字を返す。 */
  private async importMedia(files: File[], pasted: boolean): Promise<string[]> {
    const source = this.file;
    if (!source) return [];
    const links: string[] = [];
    for (const file of files) {
      try {
        // 保管庫の中のファイルは、コピーせずにそのまま指す
        const target = this.vaultFileOf(file) ?? (await this.copyIntoVault(file, source, pasted));
        const link = this.app.fileManager.generateMarkdownLink(target, source.path);
        links.push(link.startsWith("!") ? link : "!" + link);
      } catch (error) {
        console.error(error);
        new Notice(this.plugin.t("importFailed") + file.name);
      }
    }
    return links;
  }

  /** ノートと同じフォルダにコピーする。同じ名前があれば、後ろに番号を付ける。 */
  private async copyIntoVault(file: File, source: TFile, pasted: boolean): Promise<TFile> {
    const folder = source.parent && !source.parent.isRoot() ? source.parent.path + "/" : "";
    // リンクに書けない文字は、名前から除く
    const name = (file.name || "image.png").replace(/[\\/:*?"<>|#^[\]]/g, "_");
    const dot = name.lastIndexOf(".");
    let base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    // クリップボードの画像（画面写しなど）は、Obsidian と同じ名前の付け方にする
    if (pasted && /^image$/i.test(base)) base = "Pasted image " + timestamp(new Date());
    let path = normalizePath(folder + base + ext);
    for (let n = 1; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}${base} ${n}${ext}`);
    return this.app.vault.createBinary(path, await file.arrayBuffer());
  }

  /** 落としたファイルが保管庫の中にあれば、そのファイル。分からなければ null。 */
  private vaultFileOf(file: File): TFile | null {
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) return null;
    let full = "";
    try {
      const electron = (window as unknown as { require?: (name: string) => any }).require?.("electron");
      full = (file as unknown as { path?: string }).path || electron?.webUtils?.getPathForFile(file) || "";
    } catch {
      // 元の場所が分からなければ、コピーする
    }
    if (!full) return null;
    const slash = (path: string) => path.replace(/\\/g, "/");
    const base = slash(adapter.getBasePath()).replace(/\/$/, "") + "/";
    const path = slash(full);
    // Windows は大文字と小文字を区別しない
    if (!path.toLowerCase().startsWith(base.toLowerCase())) return null;
    const found = this.app.vault.getAbstractFileByPath(normalizePath(path.slice(base.length)));
    return found instanceof TFile ? found : null;
  }

  /** 編集中の入力欄のメニュー。貼り付けは、範囲を選んでいないときだけ押せる。 */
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
    // 貼り付けは、範囲を選んでいないときだけ（本人の指定）
    add(t("paste"), "clipboard-paste", !picked, async () => {
      try {
        edit.insert(await clipboard.readText());
      } catch {
        new Notice(t("clipboardFailed"));
      }
    });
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
