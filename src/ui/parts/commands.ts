// 画面からの命令。editor の命令に、画面の後始末（見える位置に入れる、入力を始める、知らせる）を足した物。
// キー、ポインター、メニュー、パネル、Obsidian のコマンドが、同じ命令を呼ぶ。
import type { Mark } from "../../domain/markdown";
import { Direction, nearestChild, verticalNeighbour } from "../../domain/navigation";
import { ReadonlyNode, Zone, isMultiline } from "../../domain/tree";
import type { Failure } from "../../editor/editor";
import type { CommandsPort, InputPort, LayoutPort, MapPort, MessagesPort, NodesPort, Translate, ViewportPort } from "../ports";
import type { Stage } from "../stage";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "show" | "centerOn" | "schedule" | "requestFit">;
  viewport: Pick<ViewportPort, "panBy">;
  nodes: Pick<NodesPort, "isLong" | "isOpen" | "expand" | "toggleExpanded">;
  input: Pick<InputPort, "start">;
  messages: MessagesPort;
  t: Translate;
};

/** 矢印キーで端まで来たときに、表示を送る幅。 */
const PAN_STEP = 24;

export class Commands implements CommandsPort {
  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /** そのノードだけを選ぶ。 */
  select(node: ReadonlyNode, reveal = false): void {
    this.stage.editor.select([node.id]);
    if (reveal) {
      this.to.layout.show(node.id);
      this.to.layout.schedule();
    }
  }

  addChild(parent: ReadonlyNode = this.stage.editor.selected): void {
    this.startDraft(this.stage.editor.addChild(parent));
  }

  addSibling(node: ReadonlyNode = this.stage.editor.selected, before = false): void {
    this.startDraft(this.stage.editor.addSibling(node, before));
  }

  /** 足した空のノードで、題の入力を始める。置けなかったときは知らせる。 */
  private startDraft(added: { id: number | null; failure: Failure | null }): void {
    if (added.failure) this.to.messages.show(this.to.t(added.failure));
    const node = added.id === null ? undefined : this.stage.editor.node(added.id);
    if (node) this.to.input.start(node, "title");
  }

  /** 編集に入る。コード・引用・表・コメントは複数行の入力欄、ほか（区切り線も）は 1 行の入力欄。 */
  edit(node: ReadonlyNode = this.stage.editor.selected, initial?: string): void {
    this.to.input.start(node, isMultiline(node) ? "block" : "title", initial);
  }

  /** 選んでいるノードを全部、子ごと削除する。 */
  deleteSelection(): void {
    if (this.stage.editor.remove()) this.to.layout.show(this.stage.editor.selectedId);
  }

  /** 選んでいるノード（複数なら全部）の文字全体の、太字・斜体・ハイライトを切り替える。決まりは `Editor.toggleFormat`。 */
  toggleFormat(mark: Mark): void {
    this.stage.editor.toggleFormat(mark);
  }

  /** 選んでいるノード（複数なら全部）の行頭のアイコンを切り替える。編集中は、確定してから付ける。決まりは `Editor.toggleIcon`。 */
  toggleNodeIcon(id: string): void {
    this.stage.editor.toggleIcon(id);
  }

  /** 選んでいるノード。複数選んでいるときは、ほかの選んだノードの子孫を除いて、文書の順に並べる。 */
  selection(): ReadonlyNode[] {
    return this.stage.editor.selection();
  }

  /** クリップボードに入れる文字。選んでいるノードを子ごと Markdown にする。ルートを選んでいるときは全部のノード。 */
  copyText(nodes?: ReadonlyNode[]): string {
    return this.stage.editor.copy(nodes);
  }

  /** 選んでいるノードをコピーして取り除き、クリップボードに入れる文字を返す。ルートは切り取れない（空の文字を返す）。 */
  cutText(nodes?: ReadonlyNode[]): string {
    const text = this.stage.editor.cut(nodes);
    if (text) this.to.layout.show(this.stage.editor.selectedId);
    return text;
  }

  /** クリップボードの文字を、ノードの子の末尾に貼り付ける。結果は、右半分に落としたときと同じ。 */
  pasteText(text: string, node: ReadonlyNode = this.stage.editor.selected): void {
    if (this.stage.editor.paste(text, node)) this.to.layout.show(this.stage.editor.selectedId);
  }

  /** チェックを切り替える。チェックの無いバレット・番号は、未チェックのチェックつきにする。 */
  toggleCheck(node: ReadonlyNode = this.stage.editor.selected): void {
    this.stage.editor.toggleCheck(node);
  }

  /**
   * 開閉を切り替える。子のあるノードは折りたたみ、縦に長いコード・引用・表は、全体を見せるか最大の高さで切るか。
   * コード・引用・表の開閉は、開いている間だけ覚える（ファイルにもプラグインのデータにも残さない）。
   */
  toggleFold(node: ReadonlyNode = this.stage.editor.selected): void {
    if (!node.children.length) {
      if (!this.to.nodes.isLong(node)) return;
      this.stage.editor.settleInput("showWholeBlock");
      this.to.nodes.toggleExpanded(node.id);
      this.to.map.refresh();
      this.to.layout.show(node.id);
      return;
    }
    this.stage.editor.toggleFold(node);
    this.to.layout.show(node.id);
  }

  expandAll(): void {
    this.setAllCollapsed(false);
  }

  collapseAll(): void {
    this.setAllCollapsed(true);
  }

  private setAllCollapsed(collapsed: boolean): void {
    this.stage.editor.settleInput("foldAll");
    this.to.layout.requestFit(0);
    this.stage.editor.setAllCollapsed(collapsed);
  }

  undo(): void {
    this.stage.editor.undo();
  }

  redo(): void {
    this.stage.editor.redo();
  }

  /**
   * ノードを別の位置へ移す。zone は target に対して「前」「後ろ」「子の末尾」。
   * 置けないときは何もしない。notify は、そのときに知らせるかどうか（ドラッグでは知らせない。キーでの移動は知らせる）。
   */
  moveNode(node: ReadonlyNode, target: ReadonlyNode, zone: Zone, notify = false): boolean {
    const result = this.stage.editor.move(node, target, zone);
    if (result === "failed" && notify) this.to.messages.show(this.to.t("cannotPlace"));
    return result === "moved";
  }

  /** ノードへ飛ぶ。折りたたまれた先祖を開き、選び、画面の中央に置く。倍率は変えない。 */
  jumpTo(node: ReadonlyNode): void {
    // 縦に長いコード・引用・表は、切られた先に目当てがあるかもしれないので、全体を見せる
    if (isMultiline(node)) this.to.nodes.expand(node.id);
    this.to.layout.centerOn(node.id);
    this.stage.editor.revealAndSelect(node, true);
  }

  /** Shift+↑↓: ↑↓ と同じ決まりで隣へ移り、通ったノードを選択に足す。来た方向へ戻ると外れる。 */
  extend(up: boolean): void {
    const next = this.stage.editor.extendSelection(up);
    if (next === null) return;
    this.to.layout.show(next);
    this.to.layout.schedule();
  }

  navigate(dir: Direction): void {
    const node = this.stage.editor.selected;
    let next: ReadonlyNode | null = null;

    if (dir === "Right") {
      if ((node.collapsed && node.children.length) || (this.to.nodes.isLong(node) && !this.to.nodes.isOpen(node))) {
        // 折りたたまれていれば、開くだけで選択は動かさない。最大の高さで切っているコード・引用・表は、全体を見せる
        this.toggleFold(node);
        return;
      }
      // 画面の上で縦の距離がいちばん近い子へ
      next = nearestChild(node, this.stage.pos);
      if (!next) return this.to.viewport.panBy(-PAN_STEP, 0);
    } else if (dir === "Left") {
      next = node.parent;
      if (!next) return this.to.viewport.panBy(PAN_STEP, 0);
    } else {
      next = verticalNeighbour(node, dir === "Up");
      if (!next) return this.to.viewport.panBy(0, dir === "Up" ? PAN_STEP : -PAN_STEP);
    }
    this.select(next, true);
  }

  /** Ctrl/Cmd + 矢印: 上下は兄弟内の並べ替え、右はチャンクダウン、左はチャンクアップ。 */
  shift(dir: Direction): void {
    const node = this.stage.editor.selected;
    const parent = node.parent;
    if (!parent) return;
    const sibs = parent.children;
    const i = sibs.indexOf(node);

    if (dir === "Up" || dir === "Down") {
      const other = sibs[i + (dir === "Up" ? -1 : 1)];
      if (!other) return;
      if (!this.stage.editor.reorder(node, dir === "Up" ? -1 : 1)) this.to.messages.show(this.to.t("cannotPlace"));
    } else if (dir === "Right") {
      // 1 つ上の兄弟の子の末尾にする
      const prev = sibs[i - 1];
      if (!prev) return;
      this.moveNode(node, prev, "child", true);
    } else if (parent.parent) {
      // 親のすぐ下の兄弟にする
      this.moveNode(node, parent, "after", true);
    }
    this.to.layout.show(this.stage.editor.selectedId);
    this.to.map.refresh();
  }
}
