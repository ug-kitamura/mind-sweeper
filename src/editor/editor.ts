/**
 * 木を変える命令（足す、消す、貼る、書式、アイコン、チェック、動かす、入力の確定）。
 * 状態と命令の流れは `state.ts`。
 */
import { hasIcon, toggleIcon } from "../domain/icons";
import {
  hasMark,
  Mark,
  normalizeBlock,
  normalizeTitle,
  parseClipboard,
  serializeMarkdown,
  serializeNodes,
  toggleMark,
} from "../domain/markdown";
import { isSamePlace } from "../domain/navigation";
import * as ops from "../domain/operations";
import { selectionAfterRemoval } from "../domain/selection";
import { cloneTree, indexNodes, isAncestorOrSelf, isBlock, isListItem, MapNode, relink, Zone } from "../domain/tree";
import { ActionName } from "./input-rules";
import { planLine } from "./line-commit";
import { EditorState, Failure, MoveResult, NodeRef } from "./state";

export type { EditorChange, Failure, MoveResult, NodeRef, PendingInput } from "./state";

/** このマップでコピーした物。コピーした時の木のまま貼るために覚える（マップをまたいで使う）。 */
let lastCopy: { text: string; nodes: MapNode[] } | null = null;

const sameText = (a: string, b: string): boolean => a.replace(/\r\n?/g, "\n") === b.replace(/\r\n?/g, "\n");

export class Editor extends EditorState {
  // ------------------------------------------------------------------ 足す・消す・貼る

  /** 子を足して、題の入力を待つ下書きにする。コード・引用・表には足せない。 */
  addChild(ref: NodeRef): { id: number | null; failure: Failure | null } {
    const parent = this.nodes.get(ref.id);
    if (!parent || isBlock(parent)) return { id: null, failure: null };
    return this.insertDraft("addChild", ref.id, (root, opened) => ops.insertChild(root, opened));
  }

  /** 兄弟を足して、題の入力を待つ下書きにする。ルートでは子を足す。 */
  addSibling(ref: NodeRef, before = false): { id: number | null; failure: Failure | null } {
    const node = this.nodes.get(ref.id);
    if (!node) return { id: null, failure: null };
    if (!node.parent) return this.addChild(node);
    return this.insertDraft("addSibling", node.parent.id, (root) => {
      const current = this.nodes.get(ref.id);
      return current ? ops.insertSibling(root, current, before) : null;
    });
  }

  /** 空のノードを足す。確定するまでは下書きとして扱い、ファイルには書き出さない。 */
  private insertDraft(
    action: ActionName,
    openedId: number,
    insert: (root: MapNode, opened: MapNode) => MapNode | null,
  ): { id: number | null; failure: Failure | null } {
    this.settleInput(action);
    const opened = this.nodes.get(openedId);
    if (this.viewOnly || !opened) return { id: null, failure: null };
    const snap = this.snapshot();
    const node = insert(this.doc.root, opened);
    if (!node) {
      this.restore(snap);
      this.emit({ tree: true, restored: true });
      return { id: null, failure: "cannotPlace" };
    }
    for (let p = node.parent; p; p = p.parent) p.collapsed = false;
    this.nodes = indexNodes(this.doc.root);
    this.draft = { id: node.id, snapshot: snap };
    this.selId = node.id;
    this.emit({ tree: true });
    return { id: node.id, failure: null };
  }

  /**
   * ノードを子ごと取り除く。refs を渡さなければ、選んでいるノードを全部。
   * あとは、下の兄弟、無ければ上の兄弟、無ければ親を選ぶ。取り除く相手があったかを返す。
   */
  remove(refs?: readonly NodeRef[], action: "delete" | "cut" = "delete"): boolean {
    this.settleInput(action);
    const nodes = refs ? refs.map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n) : this.targets();
    const list = nodes.filter((n) => n.parent);
    if (!list.length) return false;
    const next = selectionAfterRemoval(list);
    this.mutate(() => {
      for (const n of list) ops.removeNode(n);
      this.selId = next.id;
    });
    return true;
  }

  /** クリップボードに入れる文字。ノードを子ごと Markdown にする。ルートだけのときは、その子の全部。 */
  copy(refs?: readonly NodeRef[]): string {
    const nodes = refs ? refs.map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n) : this.targets();
    const list = nodes.length === 1 && !nodes[0].parent ? nodes[0].children : nodes;
    const text = list.length ? serializeNodes(this.doc, list) : "";
    if (text) lastCopy = { text, nodes: list.map(cloneTree) };
    return text;
  }

  /** ノードをコピーして取り除き、クリップボードに入れる文字を返す。ルートは切り取れない（空の文字を返す）。 */
  cut(refs?: readonly NodeRef[]): string {
    this.settleInput("cut");
    const list = (refs ?? this.targets()).map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n);
    if (!list.length || list.some((n) => !n.parent)) return "";
    const text = this.copy(list);
    if (text) this.remove(list, "cut");
    return text;
  }

  /**
   * クリップボードの文字を、ノードの子の末尾に貼り付ける。貼ろうとしたかを返す。
   * 置けない物（子の見出しを持つ見出しに貼るコード・引用・表）があれば、何も貼らない。
   */
  paste(text: string, ref: NodeRef): boolean {
    this.settleInput("paste");
    const target = this.nodes.get(ref.id);
    if (!target || !text.trim() || isBlock(target)) return false;
    // このマップでコピーした物は、コピーした時の木のまま貼る
    const nodes = lastCopy && sameText(lastCopy.text, text) ? lastCopy.nodes : parseClipboard(text);
    if (!nodes.length) return false;
    this.mutate(() => {
      if (!ops.pasteNodes(this.doc.root, target, nodes)) return false;
      target.collapsed = false;
      this.selId = target.id;
      return true;
    });
    return true;
  }

  // ------------------------------------------------------------------ 書式・アイコン・チェック

  /**
   * 選んでいるノード（複数なら全部）の文字全体の、太字・斜体・ハイライトを切り替える。
   * 全部がその書式なら外し、そうでなければ付いていないノードに付ける。ルート、コード・引用・表、文字の無いノードは変えない。
   */
  toggleFormat(mark: Mark): void {
    this.settleInput("toggleFormat");
    const list = this.markTargets().filter((n) => n.text.trim() !== "");
    if (!list.length) return;
    const all = list.every((n) => hasMark(n.text, mark));
    this.mutate(() => {
      for (const n of list) if (all || !hasMark(n.text, mark)) n.text = toggleMark(n.text, mark);
    });
  }

  /**
   * 選んでいるノード（複数なら全部）の行頭のアイコンを切り替える。
   * 全部に同じアイコンが付いていれば外し、そうでなければ全部をそのアイコンにする。
   */
  toggleIcon(icon: string): void {
    const editingId = this.pending?.id ?? null;
    this.settleInput("toggleIcon");
    // 新しいノードを空のまま確定して消えたときは、何もしない
    if (editingId !== null && !this.nodes.has(editingId)) return;
    const list = this.markTargets();
    if (!list.length) return;
    const all = list.every((n) => hasIcon(n.text, icon));
    this.mutate(() => {
      for (const n of list) if (all || !hasIcon(n.text, icon)) n.text = toggleIcon(n.text, icon);
    });
  }

  /** チェックを切り替える。チェックの無いバレット・番号は、未チェックのチェックつきにする。 */
  toggleCheck(ref: NodeRef): void {
    this.settleInput("toggleCheck");
    const current = this.nodes.get(ref.id);
    if (!current || !current.parent || !isListItem(current)) return;
    this.mutate(() => ops.toggleCheck(current));
  }

  // ------------------------------------------------------------------ 動かす

  /** ノードを別の位置へ移す。zone は target に対して「前」「後ろ」「子の末尾」。 */
  move(ref: NodeRef, targetRef: NodeRef, zone: Zone): MoveResult {
    this.settleInput("move");
    const node = this.nodes.get(ref.id);
    const target = this.nodes.get(targetRef.id);
    return node && target ? this.moveOne(node, target, zone) : "refused";
  }

  private moveOne(node: MapNode, target: MapNode, zone: Zone, then?: () => void): MoveResult {
    if (!node.parent || isAncestorOrSelf(node, target)) return "refused";
    if (zone !== "child" && !target.parent) return "refused";
    if (zone === "child" && isBlock(target)) return "refused";
    if (isSamePlace(node, target, zone)) return "refused";
    const done = this.mutate(() => {
      if (!ops.moveNode(this.doc.root, node, target, zone)) return false;
      if (zone === "child") target.collapsed = false;
      then?.();
      return true;
    });
    return done ? "moved" : "failed";
  }

  /**
   * 複数のノードを、文書の順のまま同じ場所へ移す。1 回の「元に戻す」で戻る。
   * zone は「前」か「子の末尾」（ドラッグで落とせる場所）。「後ろ」は 1 つずつ target の直後に入るので、逆の順になる。
   * selectAfter を渡すと、1 つだけ動かしたときに、そのノードを選ぶ。
   */
  moveAll(refs: readonly NodeRef[], targetRef: NodeRef, zone: Zone, selectAfter?: number): boolean {
    this.settleInput("move");
    const nodes = refs.map((r) => this.nodes.get(r.id)).filter((n): n is MapNode => !!n);
    const target = this.nodes.get(targetRef.id);
    if (nodes.length !== refs.length || !target) return false;
    if (nodes.length === 1) {
      const pick = () => {
        if (selectAfter !== undefined) this.selId = selectAfter;
      };
      return this.moveOne(nodes[0], target, zone, pick) === "moved";
    }
    if (nodes.some((n) => !n.parent || isAncestorOrSelf(n, target))) return false;
    if (zone !== "child" && !target.parent) return false;
    if (zone === "child" && isBlock(target)) return false;
    const before = serializeMarkdown(this.doc);
    return this.mutate(() => {
      for (const node of nodes) {
        if (!ops.moveNode(this.doc.root, node, target, zone)) return false;
      }
      if (zone === "child") target.collapsed = false;
      // 動かしても同じ並びになるときは、変更として残さない
      return serializeMarkdown(this.doc) !== before;
    });
  }

  /** 兄弟の中で、1 つ上か下へ並べ替える。 */
  reorder(ref: NodeRef, delta: -1 | 1): boolean {
    this.settleInput("reorder");
    const node = this.nodes.get(ref.id);
    if (!node) return false;
    return this.mutate(() => ops.reorder(this.doc.root, node, delta));
  }

  // ------------------------------------------------------------------ 入力の確定

  /**
   * 1 行の入力を終える。shown は入力を始めたときに見せた行（記号つき）、input は入力欄の文字。
   * commit が false なら捨てる。explicit は Enter か Tab で確定したとき（記号だけの空のノードは、このときだけ作る・空にする）。
   * rename は、ルートの新しい名前（ファイル名の変更を、外側に頼む）。failure は、置けずに元へ戻した理由。
   */
  finishLine(
    id: number,
    input: { shown: string; text: string; commit: boolean; explicit: boolean },
  ): { rename: string | null; failure: Failure | null } {
    this.settleInput("finishLine");
    const node = this.nodes.get(id);
    const draft = this.draft?.id === id ? this.draft : null;
    this.draft = null;
    if (!node) return { rename: null, failure: null };
    if (!node.parent) {
      // ルートはファイル名。記号は付かない
      const text = normalizeTitle(input.text);
      return { rename: input.commit && text && text !== node.text ? text : null, failure: null };
    }
    const plan = planLine(node, input.shown, input.text, input.explicit, draft !== null);
    const apply = (): boolean | void => {
      if (plan.literal) node.text = plan.text;
      else if (!ops.applyLine(this.doc.root, node, plan.line)) return false;
      for (let p = node.parent; p; p = p.parent) p.collapsed = false;
    };
    let failure: Failure | null = null;
    if (draft) {
      // 残せる中身が無ければ、新しいノードは無かったことにする
      if (input.commit && plan.filled && apply() !== false) {
        relink(this.doc.root);
        this.commit(draft.snapshot, id);
      } else {
        this.restore(draft.snapshot);
        this.emit({ tree: true, restored: true });
        if (input.commit && plan.filled) failure = "cannotPlace";
      }
    } else if (input.commit && plan.filled && plan.changed) {
      if (!this.mutate(apply, id)) failure = "cannotPlace";
    }
    return { rename: null, failure };
  }

  /** コード・引用・表の入力を終える。前後の空行を除いた中身が、空でなく、変わっていれば書き換える。 */
  finishBlock(id: number, input: { text: string; commit: boolean }): void {
    this.settleInput("finishBlock");
    const node = this.nodes.get(id);
    const text = normalizeBlock(input.text);
    if (node && input.commit && text && text !== node.text) this.mutate(() => void (node.text = text));
  }
}
