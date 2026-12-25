// マップ本体のまとめ役。部品（parts/）を作ってつなぎ、根の要素のイベントを部品に配り、
// editor の知らせを画面と外側へ渡す。外向きの口（Obsidian のビューが呼ぶ物）も、ここ。
import type { Mark } from "../domain/markdown";
import { nodeAt } from "../domain/navigation";
import { ReadonlyNode, isMultiline } from "../domain/tree";
import { Editor, EditorChange } from "../editor/editor";
import type { ExportImage } from "./export-image";
import { HelpDialog } from "./help";
import { Clipboard } from "./parts/clipboard";
import { Commands } from "./parts/commands";
import { Edges } from "./parts/edges";
import { Exporter } from "./parts/exporter";
import { FieldRange } from "./parts/field-range";
import { FileDrop } from "./parts/file-drop";
import { InlineEditor } from "./parts/inline-editor";
import { Keyboard } from "./parts/keyboard";
import { LayoutRunner } from "./parts/layout-runner";
import { LinkSuggest } from "./parts/link-suggest";
import { Messages } from "./parts/messages";
import { NodeMedia } from "./parts/node-media";
import { NodeRenderer } from "./parts/node-renderer";
import { Pointer } from "./parts/pointer";
import { SearchController } from "./parts/search-controller";
import { ToolPanel } from "./parts/tool-panel";
import { Viewport } from "./parts/viewport";
import type { MapHost, MapMessage, MapOptions, MapPort, ViewState } from "./ports";
import { kindNotice, othersNotice, ruleNotices } from "./notices";
import { Stage } from "./stage";

/** 部品と、外への窓口を並べた表。どの部品にも、この表を渡す（部品は、自分の Needs に書いた分だけが見える）。 */
type Wiring = MapHost & {
  map: MapPort;
  viewport: Viewport;
  layout: LayoutRunner;
  edges: Edges;
  nodes: NodeRenderer;
  thumbs: NodeMedia;
  input: InlineEditor;
  suggest: LinkSuggest;
  range: FieldRange;
  keys: Keyboard;
  pointer: Pointer;
  clipboard: Clipboard;
  drop: FileDrop;
  messages: Messages;
  finder: SearchController;
  exporter: Exporter;
  commands: Commands;
  panel: ToolPanel;
};

export class MindMap implements MapPort {
  readonly root: HTMLElement;
  /** 開いているノートの状態と、それを変える命令。木・選択・折りたたみを変えるのは、ここだけ。 */
  private editor: Editor;
  private stage: Stage;
  private parts: Wiring;
  private help: HelpDialog;

  constructor(container: HTMLElement, host: MapHost, options: MapOptions) {
    this.editor = new Editor((change) => this.onEditorChange(change));
    this.editor.setDefaultIndent(options.defaultIndent);
    const stage = (this.stage = new Stage(container, this.editor, options));
    this.root = stage.root;

    // 表は、部品を作りながら埋める。部品が相手を呼ぶのは、作り終わったあと（イベントや命令が来たとき）なので、
    // 作る順で決まるのは、根の要素に足す順だけ（パネル → 検索の欄）。
    const p = (this.parts = { ...host, map: this } as Partial<Wiring> as Wiring);
    p.nodes = new NodeRenderer(stage, p);
    p.layout = new LayoutRunner(stage, p);
    p.viewport = new Viewport(stage, p);
    p.edges = new Edges(stage);
    p.panel = new ToolPanel(stage, p);
    p.thumbs = new NodeMedia(stage, p);
    p.finder = new SearchController(stage, p);
    p.messages = new Messages(stage);
    p.commands = new Commands(stage, p);
    p.input = new InlineEditor(stage, p);
    p.suggest = new LinkSuggest(stage, p);
    p.range = new FieldRange(stage, p);
    p.keys = new Keyboard(stage, p);
    p.pointer = new Pointer(stage, p);
    p.clipboard = new Clipboard(stage, p);
    p.drop = new FileDrop(stage, p);
    p.exporter = new Exporter(stage, p);

    this.help = new HelpDialog(stage.root.ownerDocument, { t: host.t, onClose: () => this.focus() });

    // 根の要素のイベントを、部品に配る
    stage.listen("keydown", (e) => {
      if (p.keys.handle(e)) e.stopPropagation();
    });
    stage.listen("pointerdown", (e) => p.pointer.down(e));
    stage.listen("pointermove", (e) => p.pointer.move(e));
    stage.listen("pointerup", (e) => p.pointer.up(e));
    stage.listen("pointercancel", () => p.pointer.cancel());
    stage.listen("contextmenu", (e) => p.pointer.contextMenu(e));
    stage.listen("copy", (e) => p.clipboard.copy(e, false));
    stage.listen("cut", (e) => p.clipboard.copy(e, true));
    stage.listen("paste", (e) => p.clipboard.paste(e));
    stage.listen("dragover", (e) => p.drop.dragOver(e));
    stage.listen("dragleave", (e) => {
      if (!stage.root.contains(e.relatedTarget as Node | null)) p.drop.setFileDrop(null);
    });
    stage.listen("drop", (e) => p.drop.drop(e));
    stage.listen("wheel", (e) => p.viewport.onWheel(e), { passive: false });
    // プレゼン中は、リンクを開かせない（CSS でもリンクを押せなくしている。これは念のため）
    const blockLink = (e: MouseEvent) => {
      if (!this.editor.readOnly || !(e.target as HTMLElement).closest?.(".mind-sweeper-node a")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    stage.listen("click", blockLink, { capture: true });
    stage.listen("auxclick", blockLink, { capture: true });
  }

  // ------------------------------------------------------------------ editor の知らせ

  /** editor の知らせを受けて、画面を合わせ、外側へ渡す。順は、画面、保存、折りたたみ。 */
  private onEditorChange(change: EditorChange): void {
    const p = this.parts;
    if (change.selectionBefore) {
      // 選択が置き換わった。ノードの印、パネル、検索の件数を合わせ、表示の状態が変わったことを覚える
      p.nodes.paintSelection(change.selectionBefore);
      p.panel.update();
      p.finder.updateCount();
      p.viewport.noteView();
    }
    if (change.tree) this.refresh();
    if (change.restored) p.layout.show(this.editor.selectedId);
    if (change.content) p.store.onChange();
    if (change.folds) p.store.onFoldChange();
    const notice = kindNotice(p.t, change.converted);
    if (notice) p.messages.show(notice);
    for (const text of ruleNotices(p.t, change.rulesMoved)) p.messages.show(text);
    const others = othersNotice(p.t, change.othersMoved);
    if (others) p.messages.show(others);
  }

  refresh(): void {
    if (this.stage.destroyed) return;
    const p = this.parts;
    p.nodes.syncAll();
    p.finder.recount();
    p.panel.update();
    p.layout.schedule();
  }

  // ------------------------------------------------------------------ ノートと設定

  /**
   * Markdown を読み込む。reset が false のときは、同じファイルが外部で書き換えられた場合の再読み込みとして、
   * 選択・折りたたみ・表示位置をできるだけ保つ。
   */
  load(
    text: string,
    rootTitle: string,
    opts: { reset?: boolean; folded?: string[]; view?: ViewState } = {},
  ): void {
    const p = this.parts;
    const reset = opts.reset ?? true;
    // 入力中の内容は、再読み込み後に同じノードで続けられるよう退避する
    const resume = !reset && p.input.editing ? p.input.capture() : null;
    this.editor.settleInput("load");
    p.pointer.cancel();
    p.thumbs.closeViewer();
    this.help.close(false);

    if (reset) {
      p.layout.requestFit(600);
      p.viewport.reset(opts.view ?? null);
      this.stage.win.setTimeout(() => p.layout.schedule(), 650);
      this.root.classList.add("is-loading");
    }
    this.editor.load(text, rootTitle, { reset, folded: opts.folded, selectedPath: opts.view?.selected });

    if (resume) {
      const node = nodeAt(this.editor.root, resume.path);
      if (node && (resume.kind === "block") === isMultiline(node)) p.input.start(node, resume.kind, resume.text, true);
    }
  }

  getText(): string {
    return this.editor.text();
  }

  setRootTitle(title: string): void {
    this.editor.setRootTitle(title);
  }

  setOptions(options: MapOptions): void {
    this.stage.options = options;
    this.editor.setDefaultIndent(options.defaultIndent);
    this.parts.panel.syncOpen();
    this.parts.nodes.applyOptions();
    this.parts.layout.schedule();
  }

  getFoldedPaths(): string[] {
    return this.editor.foldedPaths();
  }

  /** 今の倍率・位置・選択。画面に出ていないときは null。 */
  getViewState(): ViewState | null {
    return this.parts.viewport.getViewState();
  }

  /** 待っている表示の状態の知らせを、今すぐ行う（閉じる前、別のファイルに切り替わる前）。 */
  flushView(): void {
    this.parts.viewport.flushView();
  }

  /**
   * プレゼンモードに入る・終える。プレゼン中は、選択の移動・開閉・スクロール・ズーム・検索・画像と動画のモーダルだけが働く。
   * 入るときは、編集を確定し、複数の選択を 1 つに戻す。選択・開閉は変えない。
   */
  setPresenting(on: boolean): void {
    if (this.editor.readOnly === on || this.stage.destroyed) return;
    if (on) {
      this.help.close(false);
      this.editor.settleInput("present");
      this.parts.pointer.cancel();
      this.parts.keys.stopMenuKey();
      this.editor.clearPicked();
      this.parts.drop.setFileDrop(null);
    }
    this.root.classList.toggle("is-presenting", on);
    this.editor.setReadOnly(on);
    // 入るときも終えるときも、全体を表示する
    this.parts.viewport.fitAcrossPresentation();
    this.parts.layout.schedule();
  }

  /** 画面を片付ける。片付けたあとも getText() は使える（閉じる途中の保存のため）。 */
  destroy(): void {
    const p = this.parts;
    if (this.stage.destroyed) return;
    this.editor.settleInput("close"); // 入力中の内容は確定してから閉じる
    p.viewport.flushView();
    this.stage.destroyed = true;
    p.pointer.cancel();
    p.keys.stopMenuKey();
    p.panel.destroy();
    p.finder.destroy();
    p.thumbs.closeViewer();
    this.help.close(false);
    p.nodes.destroy();
    p.layout.destroy();
    this.stage.unlisten();
    p.nodes.removeAll();
    this.root.remove();
  }

  // ------------------------------------------------------------------ 状態

  get selected(): ReadonlyNode {
    return this.editor.selected;
  }

  get isPresenting(): boolean {
    return this.editor.readOnly;
  }

  get isEditing(): boolean {
    return this.parts.input.editing !== null;
  }

  get isDestroyed(): boolean {
    return this.stage.destroyed;
  }

  /** 選んでいるノード。複数選んでいるときは、ほかの選んだノードの子孫を除いて、文書の順に並べる。 */
  selection(): ReadonlyNode[] {
    return this.parts.commands.selection();
  }

  // ------------------------------------------------------------------ 操作（キー、メニュー、コマンドから）

  /** キー操作を処理する。処理した場合は true を返す。 */
  handleKey(e: KeyboardEvent): boolean {
    // ショートカットキーの表を開いている間は、マップのキー操作は働かせない
    if (this.help.isOpen) return this.help.handleKey(e);
    return this.parts.keys.handle(e);
  }

  focus(): void {
    this.parts.input.focus();
  }

  addChild(parent?: ReadonlyNode): void {
    this.parts.commands.addChild(parent);
  }

  addSibling(node?: ReadonlyNode, before = false): void {
    this.parts.commands.addSibling(node, before);
  }

  /** 編集に入る。コード・引用・表は複数行の入力欄、ほかは 1 行の入力欄。 */
  edit(node?: ReadonlyNode, initial?: string): void {
    this.parts.commands.edit(node, initial);
  }

  /** 選んでいるノードを全部、子ごと削除する。 */
  deleteSelection(): void {
    this.parts.commands.deleteSelection();
  }

  /** 選んでいるノード（複数なら全部）の文字全体の、太字・斜体・ハイライトを切り替える。 */
  toggleFormat(mark: Mark): void {
    this.parts.commands.toggleFormat(mark);
  }

  /** クリップボードに入れる文字。選んでいるノードを子ごと Markdown にする。ルートを選んでいるときは全部のノード。 */
  copyText(nodes?: ReadonlyNode[]): string {
    return this.parts.commands.copyText(nodes);
  }

  /** 選んでいるノードをコピーして取り除き、クリップボードに入れる文字を返す。ルートは切り取れない（空の文字を返す）。 */
  cutText(nodes?: ReadonlyNode[]): string {
    return this.parts.commands.cutText(nodes);
  }

  /** クリップボードの文字を、ノードの子の末尾に貼り付ける。結果は、右半分に落としたときと同じ。 */
  pasteText(text: string, node?: ReadonlyNode): void {
    this.parts.commands.pasteText(text, node);
  }

  /** 開閉を切り替える。子のあるノードは折りたたみ、縦に長いコード・引用・表は、全体を見せるか最大の高さで切るか。 */
  toggleFold(node?: ReadonlyNode): void {
    this.parts.commands.toggleFold(node);
  }

  expandAll(): void {
    this.parts.commands.expandAll();
  }

  collapseAll(): void {
    this.parts.commands.collapseAll();
  }

  /** 全体を表示する。 */
  fit(): void {
    this.parts.viewport.fit();
  }

  /** 検索の欄を出して、入力欄にフォーカスを置く。編集中なら、確定してから。 */
  openSearch(): void {
    this.parts.finder.open();
  }

  /** ショートカットキーの表を出す。出ていれば閉じる。見るだけのモード（プレゼン）では出さない。 */
  toggleHelp(mac = false): void {
    if (this.help.isOpen) this.help.close();
    else if (!this.editor.readOnly && !this.stage.destroyed) {
      this.editor.settleInput("openHelp");
      this.help.open(mac);
    }
  }

  /**
   * マップの右下に、短いメッセージを出す（経過、結果、失敗の知らせ）。
   * ms が 0 より大きければ、その時間で消え始める。0 なら、hide を呼ぶまで出したままにする。
   */
  showMessage(message: string, ms?: number): MapMessage {
    return this.parts.messages.show(message, ms);
  }

  /**
   * ノードと、見えている子孫を、100% の大きさの絵にする。枝の外のノードと線、親から入ってくる線、選択の色は写さない。
   * ファイルも、選択・倍率・位置・開閉も変えない。
   */
  exportImage(node?: ReadonlyNode): Promise<ExportImage | null> {
    return this.parts.exporter.run(node);
  }
}
