/**
 * 開いているノートの状態の持ち主と、命令の流れ。
 *
 * 持っている物: 文書（木と字下げの種類）、ノードの索引、選択、元に戻す記録、下書き、見るだけのモード。
 * 木・選択・折りたたみを変える道は、このクラスと、これを継ぐ `Editor`（`editor.ts`）の命令だけ。命令は次の順で流れる:
 * 入力中の欄を片付ける → 見るだけのモードなら断る → 記録を取る → 木の操作 → Markdown と合わせる →
 * 元に戻す記録に積む → 知らせる（1 回）。
 */
import { hidesWhenPresenting } from "../domain/comments";
import { applyFolds, foldedPaths } from "../domain/folds";
import { KindChange, kindChanges } from "../domain/kinds";
import { displaced, parentIds } from "../domain/placement";
import { isCommentOnly, parseMarkdown, serializeMarkdown } from "../domain/markdown";
import { nodeAt, verticalNeighbour } from "../domain/navigation";
import * as ops from "../domain/operations";
import { extendSelection, keptSelection, rangeSelection, selectedTops, toggleSelection } from "../domain/selection";
import {
  cloneTree,
  indexNodes,
  isAncestorOrSelf,
  IndentUnit,
  isBlock,
  MapDoc,
  MapNode,
  ReadonlyNode,
  reconcile,
  relink,
  walk,
} from "../domain/tree";
import { History, Snapshot } from "./history";
import { ActionName, INPUT_RULES } from "./input-rules";

/** 命令が断られた理由の名前。文言にするのは画面の側。 */
export type Failure = "cannotPlace";

/** 命令のあとの知らせ。1 つの命令につき 1 回。 */
export interface EditorChange {
  /** 木の形・中身・折りたたみ・モードが変わった（画面のノードを合わせ直す）。 */
  tree: boolean;
  /** ファイルに書く中身が変わった（保存を頼む）。 */
  content: boolean;
  /** 折りたたみが変わった（覚える）。 */
  folds: boolean;
  /** 記録の状態に戻した（元に戻す、やり直す、断られた命令、下書きの取り消し）。 */
  restored: boolean;
  /** 選択を置き換えた。その前に選んでいたノード。置き換えていなければ null。 */
  selectionBefore: readonly number[] | null;
  /** 置いた場所に合わせて、種類が自動で変わったノード（変わり方ごとの数）。無ければ空。 */
  converted: readonly KindChange[];
  /** 見出しの後ろに置かれて、すぐ前の見出しの中へ入った区切り線の数。 */
  rulesMoved: number;
  /** そのほかで、命令が置いた所と違う場所に出たノードの数。ふつうは 0。 */
  othersMoved: number;
}

/** 画面の側の、入力中の欄。 */
export interface PendingInput {
  /** 入力しているノード。 */
  readonly id: number;
  /** 入力を終える。commit が false なら捨てる。 */
  finish(commit: boolean): void;
}

/** 動かす命令の結果。refused は条件に合わず何もしなかった、failed は置けずに元へ戻した。 */
export type MoveResult = "moved" | "refused" | "failed";

/** ノードを指す物。命令は、番号で今の木のノードを引き直す。 */
export type NodeRef = { readonly id: number };

export abstract class EditorState {
  protected doc: MapDoc;
  protected nodes: Map<number, MapNode>;
  /** 最後に選んだノード。キーの操作の相手になる。 */
  protected selId: number;
  /** 複数選んでいる間だけ持つ、選んだ順の並び（末尾が selId）。1 つだけ選んでいるときは空。 */
  protected pickedIds: number[] = [];
  private history = new History();
  /** 題を入力中の新しいノード。確定するまではファイルに書き出さない。 */
  protected draft: { id: number; snapshot: Snapshot } | null = null;
  /** 見るだけのモード（プレゼン中）。木を変える命令を断る。 */
  protected viewOnly = false;
  protected pending: PendingInput | null = null;

  constructor(private readonly listener: (change: EditorChange) => void) {
    this.doc = parseMarkdown("", "");
    this.nodes = indexNodes(this.doc.root);
    this.selId = this.doc.root.id;
  }

  // ------------------------------------------------------------------ 読む（外へは、書き換えられない型で見せる）

  get root(): ReadonlyNode {
    return this.doc.root;
  }

  node(id: number): ReadonlyNode | undefined {
    return this.nodes.get(id);
  }

  has(id: number): boolean {
    return this.nodes.has(id);
  }

  get selectedId(): number {
    return this.selId;
  }

  get selected(): ReadonlyNode {
    return this.current;
  }

  /** 最後に選んだノード（命令の中で使う、書き換えられる形）。 */
  protected get current(): MapNode {
    return this.nodes.get(this.selId) ?? this.doc.root;
  }

  get picked(): readonly number[] {
    return this.pickedIds;
  }

  get readOnly(): boolean {
    return this.viewOnly;
  }

  /**
   * 設定「既定の字下げ」を受け取る。入れ子の行が無いノートで、新しく書く入れ子の行に使う。
   * 開いている文書にもすぐ効く（ファイルは、次に木を変えるまで書き換えない）。
   */
  setDefaultIndent(unit: IndentUnit): void {
    this.doc.defaultIndent = unit;
  }

  /** 題を入力中の新しいノードがあるか。 */
  get hasDraft(): boolean {
    return this.draft !== null;
  }

  /** ファイルに書く Markdown。入力中の新しいノードは、確定するまで書き出さない。 */
  text(): string {
    if (this.draft) return serializeMarkdown({ ...this.doc, root: this.draft.snapshot.root });
    return serializeMarkdown(this.doc);
  }

  foldedPaths(): string[] {
    return foldedPaths(this.doc.root);
  }

  /** 操作の相手にするノード。複数選んでいるときは、ほかの選んだノードの子孫を除いて、文書の順に並べる。 */
  selection(): ReadonlyNode[] {
    return this.targets();
  }

  /** 書式とアイコンの相手。選んでいるノード（複数なら全部）のうち、ルートと、コード・引用・表を除いたもの。 */
  markable(): ReadonlyNode[] {
    return this.markTargets();
  }

  protected targets(): MapNode[] {
    return selectedTops(this.doc.root, this.pickedIds, this.current);
  }

  protected markTargets(): MapNode[] {
    const picked = this.pickedIds.length > 1 ? this.pickedIds.map((id) => this.nodes.get(id)) : [this.current];
    // 文字がコメントだけのノードは除く（書式やアイコンを付けると、コメントでなくなって見えなくなる）
    return picked.filter((n): n is MapNode => !!n && !!n.parent && !isBlock(n) && !isCommentOnly(n.text));
  }

  // ------------------------------------------------------------------ 入力中の欄

  /** 画面の側が、入力を始めたことを届ける。 */
  beginInput(input: PendingInput): void {
    this.pending = input;
  }

  /** 画面の側が、入力を終えたことを届ける（片付けの最初に呼ぶ）。 */
  endInput(input: PendingInput): void {
    if (this.pending === input) this.pending = null;
  }

  /** 入力中の欄を、表（`INPUT_RULES`）のとおりに片付ける。命令と、画面だけの動きの、最初に通る 1 か所。 */
  settleInput(action: ActionName): void {
    const rule = INPUT_RULES[action];
    if (rule !== "keep") this.pending?.finish(rule === "commit");
  }

  // ------------------------------------------------------------------ 読み込みとモード

  /**
   * Markdown を読み込む。reset が false のときは、外で書き換えられたファイルの読み直しとして、ノードの番号・選択・折りたたみを保つ。
   * selectedPath は、前回選んでいたノード（reset のときだけ使う）。
   */
  load(
    text: string,
    rootTitle: string,
    opts: { reset: boolean; folded?: readonly string[]; selectedPath?: number[] | null },
  ): void {
    this.settleInput("load");
    const next = parseMarkdown(text, rootTitle, this.doc.defaultIndent);
    if (opts.reset) applyFolds(next.root, opts.folded ?? []);
    else reconcile(this.doc.root, next.root);
    this.doc = next;
    this.nodes = indexNodes(next.root);
    this.history.clear();
    this.draft = null;
    if (opts.reset) this.pickedIds = [];
    if (opts.reset || !this.nodes.has(this.selId)) this.selId = next.root.id;
    if (opts.reset && opts.selectedPath) {
      // 前回選んでいたノード。折りたたみの中にあれば、いちばん上の折りたたんだ先祖にする
      let node = nodeAt(next.root, opts.selectedPath) ?? next.root;
      for (let n = node.parent; n; n = n.parent) if (n.collapsed) node = n;
      this.selId = node.id;
    }
    if (this.viewOnly) this.markHidden();
    this.emit({ tree: true });
  }

  /** ルートの名前（ファイル名）を合わせる。ファイルの中身は変わらない。 */
  setRootTitle(title: string): void {
    this.doc.root.text = title;
    this.emit({ tree: true });
  }

  /** 見るだけのモードに入る・終える。 */
  setReadOnly(on: boolean): void {
    if (on) this.settleInput("present");
    this.viewOnly = on;
    this.markHidden();
    this.emit({ tree: true });
  }

  /**
   * 見るだけのモードの間は、コメントのノードを隠す。出たら、戻す。
   * 選んでいるノードが隠れるときは、見えているいちばん近い先祖を選ぶ。
   */
  private markHidden(): void {
    walk(this.doc.root, (n) => void (n.hidden = this.viewOnly && hidesWhenPresenting(n)));
    let shown = this.current;
    for (let n: MapNode | null = this.current; n; n = n.parent) if (n.hidden && n.parent) shown = n.parent;
    this.selId = shown.id;
  }

  // ------------------------------------------------------------------ 選択

  /** 選択を置き換える。ids は選んだ順で、末尾が最後に選んだノード。 */
  select(ids: readonly number[]): void {
    this.settleInput("select");
    const before = [this.selId, ...this.pickedIds];
    this.selId = ids[ids.length - 1];
    this.pickedIds = ids.length > 1 ? [...ids] : [];
    this.emit({ selectionBefore: before });
  }

  /** 複数選んでいれば、最後に選んだ 1 つだけを選んだ状態に戻す。 */
  clearPicked(): void {
    if (this.pickedIds.length) this.select([this.selId]);
  }

  /** ↑↓ と同じ決まりで隣へ移り、通ったノードを選択に足す。来た方向へ戻ると外れる。移った先を返す（無ければ null）。 */
  extendSelection(up: boolean): number | null {
    const node = this.current;
    const next = node.parent ? verticalNeighbour(node, up) : null;
    if (!next) return null;
    this.select(extendSelection(this.pickedIds, node.id, next.id));
    return next.id;
  }

  /** 選択に足す。選んであれば外す（最後の 1 つは外さない）。ルートは複数の選択に入れない。 */
  togglePick(ref: NodeRef): void {
    const node = this.nodes.get(ref.id);
    if (!node) return;
    if (!node.parent) return this.select([node.id]);
    this.select(toggleSelection(this.pickedIds, this.selId, this.doc.root.id, node.id));
  }

  /** 最初に選んだノードからこのノードまで、見えているノードを文書の順でまとめて選ぶ。 */
  pickRange(ref: NodeRef): void {
    const range = rangeSelection(this.doc.root, this.pickedIds, this.selId, ref.id);
    this.select(range ?? [ref.id]);
  }

  // ------------------------------------------------------------------ 折りたたみ

  /** 子のあるノードの折りたたみを切り替える。選択がその中にあれば、そのノードへ移す。 */
  toggleFold(ref: NodeRef): boolean {
    this.settleInput("toggleFold");
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    node.collapsed = !node.collapsed;
    if (node.collapsed && isAncestorOrSelf(node, this.current)) this.selId = node.id;
    this.emit({ tree: true, folds: true });
    return true;
  }

  /** 全部を折りたたむ・開く。折りたたむときも、ルートは開いたままにする。 */
  setAllCollapsed(collapsed: boolean): void {
    this.settleInput("foldAll");
    walk(this.doc.root, (n) => {
      n.collapsed = collapsed && !!n.parent && n.children.length > 0;
    });
    if (collapsed) {
      let top = this.current;
      while (top.parent && top.parent.parent) top = top.parent;
      this.selId = top.id;
    }
    this.emit({ tree: true, folds: true });
  }

  /**
   * 折りたたまれた先祖を開いて、そのノードだけを選ぶ。開いた先祖があったかを返す。
   * remember は、開いたことを覚えるか（検索で飛ぶときは覚え、編集に入るときは覚えない。今の動きのまま）。
   */
  revealAndSelect(ref: NodeRef, remember: boolean): boolean {
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    let opened = false;
    for (let p = node.parent; p; p = p.parent) {
      if (p.collapsed) opened = true;
      p.collapsed = false;
    }
    const before = [this.selId, ...this.pickedIds];
    this.selId = node.id;
    this.pickedIds = [];
    this.emit({ tree: true, folds: remember && opened, selectionBefore: before });
    return opened;
  }

  /** 編集に入る前の用意。ほかのノードの入力を確定し、先祖を開いて、そのノードを選ぶ。入れないときは false。 */
  prepareEdit(ref: NodeRef): boolean {
    this.settleInput("edit");
    if (this.viewOnly || !this.nodes.has(ref.id)) return false;
    this.revealAndSelect(ref, false);
    return true;
  }

  // ------------------------------------------------------------------ 元に戻す

  undo(): void {
    if (this.viewOnly) return;
    this.settleInput("undo");
    const snap = this.history.undo(() => this.snapshot());
    if (!snap) return;
    this.restore(snap);
    this.emit({ tree: true, restored: true, content: true });
  }

  redo(): void {
    if (this.viewOnly) return;
    this.settleInput("redo");
    const snap = this.history.redo(() => this.snapshot());
    if (!snap) return;
    this.restore(snap);
    this.emit({ tree: true, restored: true, content: true });
  }

  // ------------------------------------------------------------------ 命令の流れ

  protected snapshot(): Snapshot {
    return { root: cloneTree(this.doc.root), indent: this.doc.indent, selectedId: this.selId, picked: [...this.pickedIds] };
  }

  protected restore(snap: Snapshot): void {
    this.doc.root = cloneTree(snap.root);
    this.doc.indent = snap.indent;
    relink(this.doc.root);
    this.nodes = indexNodes(this.doc.root);
    this.selId = this.nodes.has(snap.selectedId) ? snap.selectedId : this.doc.root.id;
    this.pickedIds = [...snap.picked];
  }

  /**
   * 木を変える処理を実行し、元に戻す記録に積んで知らせる。
   * fn が false を返したときは、変更を取り消して false を返す。見るだけのモードでは、何もせずに false を返す。
   */
  protected mutate(fn: () => boolean | void, typedId: number | null = null): boolean {
    // 見るだけのモードでは、どの入り口から来ても、木を変えない
    if (this.viewOnly) return false;
    const snap = this.snapshot();
    if (fn() === false) {
      this.restore(snap);
      this.emit({ tree: true, restored: true });
      return false;
    }
    relink(this.doc.root);
    this.commit(snap, typedId);
    return true;
  }

  /** typedId は、本人が行を書き直したノード（種類が変わっても、自動の変換として知らせない）。 */
  protected commit(before: Snapshot, typedId: number | null = null): void {
    const placed = parentIds(this.doc.root);
    // 書き出した Markdown を読み直した木に置き換える。木と Markdown が食い違ったままにならない
    this.doc = ops.settle(this.doc);
    this.history.record(before);
    this.nodes = indexNodes(this.doc.root);
    if (!this.nodes.has(this.selId)) this.selId = this.doc.root.id;
    const moved = displaced(placed, this.doc.root);
    // 置いた所と違う場所に出たノードが、たたんだ枝の中に隠れないように、そこまでを開く
    let opened = false;
    for (const id of moved.ids) {
      for (let p = this.nodes.get(id)?.parent; p; p = p.parent) {
        opened ||= p.collapsed;
        p.collapsed = false;
      }
    }
    this.emit({
      tree: true,
      content: true,
      folds: opened,
      converted: kindChanges(before.root, this.doc.root, typedId),
      rulesMoved: moved.rules,
      othersMoved: moved.others,
    });
  }

  protected emit(change: Partial<EditorChange>): void {
    if (change.tree && this.pickedIds.length) {
      // 選択が別のノードへ移った、選んでいたノードが無くなった、というときは複数の選択をやめる
      this.pickedIds = keptSelection(this.pickedIds, this.selId, (id) => this.nodes.has(id));
    }
    this.listener({
      tree: change.tree ?? false,
      content: change.content ?? false,
      folds: change.folds ?? false,
      restored: change.restored ?? false,
      selectionBefore: change.selectionBefore ?? null,
      converted: change.converted ?? [],
      rulesMoved: change.rulesMoved ?? 0,
      othersMoved: change.othersMoved ?? 0,
    });
  }
}
