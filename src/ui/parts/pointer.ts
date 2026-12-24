// ポインター。押す（選ぶ、開閉、チェック、編集）、運ぶ（ノードの移動、表示位置の移動）、長押し、右クリック。
import { commentInner, linePrefix } from "../../domain/markdown";
import { ReadonlyNode, isAncestorOrSelf, isBlock } from "../../domain/tree";
import type {
  CommandsPort, InputPort, KeysPort, LayoutPort, MapPort, MenuPort, RangePort, ThumbsPort, Translate, ViewportPort,
} from "../ports";
import type { Stage } from "../stage";

type Needs = {
  map: MapPort;
  layout: Pick<LayoutPort, "show">;
  viewport: Pick<ViewportPort, "tx" | "ty" | "moveTo" | "stopPan" | "releaseCenter">;
  input: Pick<InputPort, "editing" | "focus">;
  range: Pick<RangePort, "setFieldRange" | "openEditMenu">;
  keys: Pick<KeysPort, "openMenuOnce">;
  thumbs: Pick<ThumbsPort, "openViewer">;
  commands: Pick<CommandsPort, "select" | "selection" | "edit" | "toggleCheck" | "toggleFold">;
  menus: Pick<MenuPort, "showNodeMenu">;
  t: Translate;
};

const DRAG_THRESHOLD = 6;
/** ノードを押したまま、動かさずにこの時間たつと、編集に入る（長押し）。 */
const LONG_PRESS_MS = 500;

type Press =
  | { kind: "pan"; pointerId: number; x: number; y: number; tx: number; ty: number }
  | {
      kind: "node";
      pointerId: number;
      id: number;
      x: number;
      y: number;
      dragging: boolean;
      /** ドラッグで動かすノード。複数選んでいるときは、その全部（子孫を除く、文書の順）。 */
      ids: number[];
      /** 押した時点で、すでに選ばれていたか。選ばれているノードのクリックは開閉になる。 */
      wasSelected: boolean;
      /** 複数選んでいる中の 1 つを押した。クリックなら、そのノードだけを選んだ状態に戻す。 */
      group: boolean;
      /** 押した場所。fold は右端の丸、check はチェックの四角、media は画像や動画のサムネイル。 */
      zone: "node" | "fold" | "check" | "media";
      /** 押したサムネイルの、ノードの中での番号。 */
      mediaIndex: number;
      onLink: boolean;
      /** 長押しを待つタイマー。長押しで編集に入らない所（ルート、丸、四角、プレゼン中）では 0。 */
      timer: number;
      ghost: HTMLElement | null;
      target: DropTarget | null;
    };

interface DropTarget {
  id: number;
  zone: "before" | "child";
}

export class Pointer {
  private press: Press | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  down(e: PointerEvent): void {
    const target = e.target as HTMLElement;
    // マウスの「戻る」「進む」は、何もせずに Obsidian へ通す（ふつうの動きを止めると、Obsidian の戻る・進むが動かない）。
    // プレゼン中だけは止めて、ほかのノートへ移らないようにする
    if (e.button === 3 || e.button === 4) {
      if (this.stage.editor.readOnly) e.preventDefault();
      return;
    }
    this.to.viewport.releaseCenter();
    if (e.button === 2 || target.closest(".mind-sweeper-field, .mind-sweeper-suggest")) return;
    const node = this.stage.nodeFrom(target);
    if (node && e.button === 0) {
      this.stage.editor.settleInput("pressNode");
      const current = this.stage.editor.node(node.id);
      if (!current) return;
      this.to.input.focus();
      // プレゼン中は、リンクも四角もただのノードとして扱い、複数は選ばせない
      const onLink = !this.stage.editor.readOnly && !!target.closest("a, input, button");
      if (!this.stage.editor.readOnly && !onLink && (e.shiftKey || e.ctrlKey || e.metaKey)) {
        // Shift+クリックは間をまとめて選び、Ctrl+クリックは 1 つずつ足す・外す。開閉もドラッグもしない
        if (e.shiftKey) this.stage.editor.pickRange(current);
        else this.stage.editor.togglePick(current);
        return;
      }
      // 複数選んでいる中の 1 つを押したときは、ドラッグで全部を動かせるように、選択をそのままにしておく
      const group = this.stage.editor.picked.includes(current.id);
      const wasSelected = !group && current.id === this.stage.editor.selectedId;
      if (!group) this.to.commands.select(current);
      const thumb = target.closest<HTMLElement>(".mind-sweeper-thumb");
      const zone = thumb
        ? "media"
        : target.closest(".mind-sweeper-fold, .mind-sweeper-more")
          ? "fold"
          : target.closest(".mind-sweeper-check") && !this.stage.editor.readOnly
            ? "check"
            : "node";
      const press: Extract<Press, { kind: "node" }> = {
        kind: "node", pointerId: e.pointerId, id: current.id, ids: [current.id], x: e.clientX, y: e.clientY,
        dragging: false, wasSelected, group, zone, mediaIndex: Number(thumb?.dataset.index ?? 0), onLink,
        timer: 0, ghost: null, target: null,
      };
      this.press = press;
      // 長押しで編集に入る。ルート（ファイル名）は F2 だけ。丸と四角はボタンなので、長押しでは何もしない
      if (!this.stage.editor.readOnly && current.parent && zone !== "fold" && zone !== "check") {
        press.timer = this.stage.win.setTimeout(() => this.onLongPress(press), LONG_PRESS_MS);
      }
      // サムネイルからのドラッグを、ブラウザの画像のドラッグにしない
      if (thumb) e.preventDefault();
      return;
    }
    this.stage.editor.settleInput("pressCanvas");
    this.to.input.focus();
    this.press = { kind: "pan", pointerId: e.pointerId, x: e.clientX, y: e.clientY, tx: this.to.viewport.tx, ty: this.to.viewport.ty };
    this.stage.root.setPointerCapture(e.pointerId);
    this.stage.root.classList.add("is-panning");
    this.to.viewport.stopPan();
    e.preventDefault();
  }

  move(e: PointerEvent): void {
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (press.kind === "pan") {
      this.to.viewport.moveTo(press.tx + dx, press.ty + dy);
      return;
    }
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      // 動かしたら、長押しにはしない
      this.stage.win.clearTimeout(press.timer);
      const node = this.stage.editor.node(press.id);
      if (!node || press.onLink) return this.cancel();
      if (!node.parent || this.stage.editor.readOnly) {
        // ルートは動かせないので、表示位置の移動として扱う。プレゼン中は、どのノードも動かせない
        this.press = { kind: "pan", pointerId: e.pointerId, x: press.x, y: press.y, tx: this.to.viewport.tx, ty: this.to.viewport.ty };
        this.stage.root.setPointerCapture(e.pointerId);
        this.stage.root.classList.add("is-panning");
        return;
      }
      press.dragging = true;
      if (press.group) press.ids = this.to.commands.selection().map((n) => n.id);
      this.stage.root.setPointerCapture(e.pointerId);
      this.stage.root.classList.add("is-dragging");
      for (const id of press.ids) this.stage.views.get(id)?.el.classList.add("is-dragging");
      const ghost = this.stage.root.ownerDocument.createElement("div");
      ghost.className = "mind-sweeper-ghost";
      ghost.textContent =
        (node.text.split("\n")[0] || this.to.t("untitled")) + (press.ids.length > 1 ? "  +" + (press.ids.length - 1) : "");
      this.stage.root.appendChild(ghost);
      press.ghost = ghost;
    }
    const rect = this.stage.root.getBoundingClientRect();
    press.ghost!.style.transform = `translate(${e.clientX - rect.left + 12}px, ${e.clientY - rect.top + 12}px)`;
    this.setDropTarget(press, this.findDropTarget(press.ids, e.clientX, e.clientY));
  }

  /**
   * ドロップ先。相手の右半分なら「子の末尾」、左半分なら「相手の 1 つ上」。
   * 落とせない場所（動かすノード自身、その子孫、ルートの左半分、子を持てないノードの右半分）は null。
   * 落としても場所が変わらない相手（すでに末尾の子である親の右半分など）は、色を変えるためにそのまま返す。
   */
  private findDropTarget(dragIds: number[], x: number, y: number): DropTarget | null {
    const hit = this.stage.root.ownerDocument.elementFromPoint(x, y);
    const target = this.stage.nodeFrom(hit);
    if (!target) return null;
    for (const id of dragIds) {
      const dragged = this.stage.editor.node(id);
      if (!dragged || isAncestorOrSelf(dragged, target)) return null;
    }
    const view = this.stage.views.get(target.id);
    if (!view) return null;
    const rect = view.el.getBoundingClientRect();
    const zone = x >= rect.left + rect.width / 2 ? "child" : "before";
    if (zone === "child" ? isBlock(target) : !target.parent) return null;
    return { id: target.id, zone };
  }

  private setDropTarget(press: Extract<Press, { kind: "node" }>, target: DropTarget | null): void {
    if (press.target) this.stage.views.get(press.target.id)?.el.classList.remove("mind-sweeper-drop-before", "mind-sweeper-drop-child");
    press.target = target;
    if (target) this.stage.views.get(target.id)?.el.classList.add("mind-sweeper-drop-" + target.zone);
  }

  up(e: PointerEvent): void {
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    const drop = press.kind === "node" && press.dragging ? press.target : null;
    const clicked = press.kind === "node" && !press.dragging ? press : null;
    const dragId = press.kind === "node" ? press.id : null;
    const dragIds = press.kind === "node" ? press.ids : [];
    this.cancel();
    if (drop && dragId !== null) {
      const nodes = dragIds.map((id) => this.stage.editor.node(id)).filter((n): n is ReadonlyNode => !!n);
      const target = this.stage.editor.node(drop.id);
      // 1 つ動かしたときは、そのノードを選ぶ。複数動かしたときは、動かした全部を選んだままにする
      if (nodes.length === dragIds.length && target && this.stage.editor.moveAll(nodes, target, drop.zone, dragId)) {
        this.to.layout.show(this.stage.editor.selectedId);
        this.to.map.refresh();
      }
    } else if (clicked && e.button === 0) {
      const node = this.stage.editor.node(clicked.id);
      if (!node) return;
      if (clicked.group) this.to.commands.select(node);
      // 四角のクリックはチェック、右端の丸と下の印のクリックは開閉。
      // 選んでいるノードのクリックは、子がいれば折りたたみの切り替え、いなければ編集（ルートは F2 だけ）
      if (clicked.zone === "media") this.to.thumbs.openViewer(node, clicked.mediaIndex);
      else if (clicked.zone === "check") this.to.commands.toggleCheck(node);
      else if (clicked.zone === "fold") this.to.commands.toggleFold(node);
      else if (clicked.wasSelected && !clicked.onLink) {
        if (node.children.length) this.to.commands.toggleFold(node);
        else if (node.parent) this.to.commands.edit(node);
      }
    }
  }

  /**
   * ノードを押したまま、動かさずに待った（長押し）。編集に入り、記号を除いた文字の全体を選ぶ。
   * コード・引用・表は、全体を選ぶ。コメントは、記号を除いた中身を選ぶ。ボタンを離しても、開閉などのクリックの動きは起こさない。
   */
  private onLongPress(press: Extract<Press, { kind: "node" }>): void {
    if (this.press !== press || press.dragging || this.stage.destroyed || this.stage.editor.readOnly) return;
    this.cancel();
    const node = this.stage.editor.node(press.id);
    if (!node?.parent) return;
    this.to.commands.edit(node);
    const ed = this.to.input.editing;
    if (!ed || ed.id !== node.id) return;
    const value = ed.kind === "block" ? (ed.field as HTMLTextAreaElement).value : (ed.field.textContent ?? "");
    let start = ed.kind === "block" ? 0 : Math.min(linePrefix(node).length, value.length);
    let length = value.length;
    const inner = commentInner(value.slice(start));
    if (inner) {
      length = start + inner.end;
      start += inner.start;
    }
    this.to.range.setFieldRange(start, length);
    // 押した時点では入力欄ではなかったので、離すまでのマウスの動きで範囲が崩れることがある。
    // 離したときに、同じ範囲を選び直す（その前に打ち始めていたら、何もしない）
    let typed = false;
    const onInput = () => (typed = true);
    const release = () => {
      this.stage.win.removeEventListener("pointerup", release, true);
      this.stage.win.removeEventListener("pointercancel", release, true);
      ed.field.removeEventListener("input", onInput);
      if (this.to.input.editing === ed && !typed) this.to.range.setFieldRange(start, length);
    };
    ed.field.addEventListener("input", onInput);
    this.stage.win.addEventListener("pointerup", release, true);
    this.stage.win.addEventListener("pointercancel", release, true);
  }

  /** 押している途中の物（運んでいるノードの影、長押しの待ち）を片付ける。 */
  cancel(): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (this.stage.root.hasPointerCapture(press.pointerId)) this.stage.root.releasePointerCapture(press.pointerId);
    this.stage.root.classList.remove("is-panning", "is-dragging");
    if (press.kind === "node") {
      this.stage.win.clearTimeout(press.timer);
      this.setDropTarget(press, null);
      press.ghost?.remove();
      for (const id of press.ids) this.stage.views.get(id)?.el.classList.remove("is-dragging");
    }
  }

  contextMenu(e: MouseEvent): void {
    // プレゼン中は、メニューを出さない
    if (this.stage.editor.readOnly) return void e.preventDefault();
    const target = e.target as HTMLElement;
    const field = target.closest<HTMLElement>(".mind-sweeper-field");
    if (field) {
      // 編集中の入力欄。編集を続けたまま、文字のためのメニューを開く
      e.preventDefault();
      if (this.to.input.editing?.field !== field) return;
      const rect = field.getBoundingClientRect();
      this.to.range.openEditMenu(e.button === 2 ? { x: e.clientX, y: e.clientY } : { x: rect.left + 8, y: rect.bottom + 2 });
      return;
    }
    const node = this.stage.nodeFrom(target);
    if (e.button !== 2) {
      // キーから出た contextmenu。選んでいるノードのメニューを、1 回のキーにつき 1 つだけ開く
      e.preventDefault();
      this.to.keys.openMenuOnce();
      return;
    }
    if (!node) return;
    e.preventDefault();
    this.stage.editor.settleInput("nodeMenu");
    const current = this.stage.editor.node(node.id);
    if (!current) return;
    // 複数選んでいる中の 1 つを右クリックしたときは、選択をそのままにする（まとめてコピー・カット・削除できる）
    if (!this.stage.editor.picked.includes(current.id)) this.to.commands.select(current);
    this.to.input.focus();
    this.to.menus.showNodeMenu(current, { x: e.clientX, y: e.clientY });
  }
}
