import type { StringKey } from "../i18n";
import { DEFAULT_LAYOUT, Placed, boundsOf, layoutTree } from "./layout";
import { normalizeBody, normalizeTitle, parseMarkdown, sameTree, serializeMarkdown } from "./markdown";
import {
  MAX_LEVEL,
  MapDoc,
  MapNode,
  cloneTree,
  createNode,
  indexNodes,
  isAncestorOrSelf,
  maxLevel,
  normalizeSkips,
  reconcile,
  relink,
  titlePath,
  walk,
} from "./model";

export interface CanvasOptions {
  layout: "both" | "right";
  nodeMaxWidth: number;
  /** 0 で無制限。 */
  bodyMaxHeight: number;
  animate: boolean;
}

/** マップ本体が外側（Obsidian のビュー）に頼む処理。 */
export interface CanvasHost {
  /** Markdown を el の中に描画する。done は描画完了、dispose は後始末。 */
  renderMarkdown(markdown: string, el: HTMLElement): { done: Promise<unknown>; dispose: () => void };
  /** 文書の内容が変わった（保存が必要）。 */
  onChange(): void;
  onFoldChange(): void;
  notify(message: string): void;
  showNodeMenu(node: MapNode, evt: MouseEvent): void;
  /** ルート（ファイル名）のタイトルが編集された。 */
  renameRoot(title: string): void;
  t(key: StringKey): string;
}

interface NodeView {
  el: HTMLElement;
  titleEl: HTMLElement;
  bodyEl: HTMLElement | null;
  foldEl: HTMLElement;
  title: string | null;
  body: string | null;
  titleDispose: (() => void) | null;
  bodyDispose: (() => void) | null;
  x: number;
  y: number;
  w: number;
  h: number;
  placed: boolean;
}

interface Snapshot {
  root: MapNode;
  selectedId: number;
}

interface Editing {
  id: number;
  kind: "title" | "body";
  field: HTMLElement;
  finish: (commit: boolean) => void;
}

type Press =
  | { kind: "pan"; pointerId: number; x: number; y: number; tx: number; ty: number }
  | {
      kind: "node";
      pointerId: number;
      id: number;
      x: number;
      y: number;
      dragging: boolean;
      ghost: HTMLElement | null;
      target: { id: number; zone: "before" | "after" | "child" } | null;
    };

const SVG_NS = "http://www.w3.org/2000/svg";
const BRANCH_COLORS = [
  "var(--color-blue)",
  "var(--color-orange)",
  "var(--color-green)",
  "var(--color-purple)",
  "var(--color-red)",
  "var(--color-cyan)",
  "var(--color-yellow)",
  "var(--color-pink)",
];
/** これらを含まないタイトルは Markdown の描画を通さず、そのまま文字として表示する。 */
const MARKDOWN_CHARS = /[*_`[\]<>~=$\\!|^#&%]|:\/\//;
const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
const UNDO_LIMIT = 100;
const DRAG_THRESHOLD = 6;
const ANIMATION_MS = 180;
/** これを超える数のノードが見えているときは、位置のアニメーションを省く。 */
const ANIMATION_NODE_LIMIT = 400;

export class MindMapCanvas {
  readonly root: HTMLElement;
  private world: HTMLElement;
  private svg: SVGSVGElement;
  private doc: MapDoc;
  private nodes = new Map<number, MapNode>();
  private views = new Map<number, NodeView>();
  private edges = new Map<number, SVGPathElement>();
  private pos = new Map<number, Placed>();
  private selectedId: number;

  private tx = 0;
  private ty = 0;
  private scale = 1;

  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private editing: Editing | null = null;
  /** タイトル入力中の新規ノード。確定するまではファイルに書き出さない。 */
  private draft: { id: number; snapshot: Snapshot } | null = null;
  private press: Press | null = null;

  private pending = 0;
  private needsFit = true;
  private fitDeadline = 0;
  private revealId: number | null = null;
  private layoutQueued = false;
  private tickQueued = false;
  private frame = 0;
  private animation: { start: number; from: Map<number, { x: number; y: number }> } | null = null;
  private panAnimation: { start: number; fromX: number; fromY: number; toX: number; toY: number } | null = null;
  private nodeObserver: ResizeObserver;
  private rootObserver: ResizeObserver;
  private destroyed = false;
  private cleanups: (() => void)[] = [];

  constructor(
    container: HTMLElement,
    private host: CanvasHost,
    private options: CanvasOptions,
  ) {
    const doc = container.ownerDocument;
    this.root = doc.createElement("div");
    this.root.className = "hmm-root is-loading";
    this.root.tabIndex = 0;
    this.world = doc.createElement("div");
    this.world.className = "hmm-world";
    this.svg = doc.createElementNS(SVG_NS, "svg");
    this.svg.classList.add("hmm-edges");
    this.world.appendChild(this.svg);
    this.root.appendChild(this.world);
    container.appendChild(this.root);

    this.doc = parseMarkdown("", "");
    this.selectedId = this.doc.root.id;
    this.applyOptions();

    const RO = this.win.ResizeObserver;
    this.nodeObserver = new RO(() => this.scheduleLayout());
    this.rootObserver = new RO(() => this.scheduleLayout());
    this.rootObserver.observe(this.root);

    this.listen("keydown", (e) => {
      if (this.handleKey(e)) e.stopPropagation();
    });
    this.listen("pointerdown", (e) => this.onPointerDown(e));
    this.listen("pointermove", (e) => this.onPointerMove(e));
    this.listen("pointerup", (e) => this.onPointerUp(e));
    this.listen("pointercancel", () => this.cancelPress());
    this.listen("click", (e) => this.onClick(e));
    this.listen("dblclick", (e) => this.onDoubleClick(e));
    this.listen("contextmenu", (e) => this.onContextMenu(e));
    this.listen("wheel", (e) => this.onWheel(e), { passive: false });
  }

  // ------------------------------------------------------------------ 公開 API

  /**
   * Markdown を読み込む。reset が false のときは、同じファイルが外部で書き換えられた場合の再読み込みとして、
   * 選択・折りたたみ・表示位置をできるだけ保つ。
   */
  load(text: string, rootTitle: string, opts: { reset?: boolean; folded?: string[] } = {}): void {
    const reset = opts.reset ?? true;
    // 入力中の内容は、再読み込み後に同じノードで続けられるよう退避する
    const resume = !reset && this.editing ? this.captureEditing() : null;
    this.endEditing(false);
    this.cancelPress();

    const next = parseMarkdown(text, rootTitle);
    if (reset) {
      const folded = new Set(opts.folded ?? []);
      if (folded.size) {
        walk(next.root, (n) => {
          if (n.parent && n.children.length && folded.has(titlePath(n))) n.collapsed = true;
        });
      }
      this.needsFit = true;
      this.fitDeadline = this.now() + 600;
      this.win.setTimeout(() => this.scheduleLayout(), 650);
      this.root.classList.add("is-loading");
    } else {
      reconcile(this.doc.root, next.root);
    }
    this.doc = next;
    this.nodes = indexNodes(next.root);
    this.undoStack = [];
    this.redoStack = [];
    this.draft = null;
    if (reset || !this.nodes.has(this.selectedId)) this.selectedId = next.root.id;
    this.refresh();

    if (resume) {
      const node = this.nodeAt(resume.path);
      if (node) this.startEdit(node, resume.kind, resume.text);
    }
  }

  getText(): string {
    return serializeMarkdown(this.doc, this.draft?.id);
  }

  setRootTitle(title: string): void {
    this.doc.root.title = title;
    this.refresh();
  }

  setOptions(options: CanvasOptions): void {
    this.options = options;
    this.applyOptions();
    this.scheduleLayout();
  }

  getFoldedPaths(): string[] {
    const paths: string[] = [];
    walk(this.doc.root, (n) => {
      if (n.parent && n.collapsed && n.children.length) paths.push(titlePath(n));
    });
    return paths;
  }

  get selected(): MapNode {
    return this.nodes.get(this.selectedId) ?? this.doc.root;
  }

  get isEditing(): boolean {
    return this.editing !== null;
  }

  get isDestroyed(): boolean {
    return this.destroyed;
  }

  focus(): void {
    if (!this.editing) this.root.focus({ preventScroll: true });
  }

  select(node: MapNode, reveal = false): void {
    if (this.selectedId !== node.id) {
      this.views.get(this.selectedId)?.el.classList.remove("is-selected");
      this.selectedId = node.id;
      this.views.get(node.id)?.el.classList.add("is-selected");
    }
    if (reveal) {
      this.revealId = node.id;
      this.scheduleLayout();
    }
  }

  addChild(parent: MapNode = this.selected): void {
    this.insertNew(parent, parent.children.length);
  }

  addSibling(node: MapNode = this.selected, before = false): void {
    if (!node.parent) {
      this.addChild(node);
      return;
    }
    this.insertNew(node.parent, node.parent.children.indexOf(node) + (before ? 0 : 1));
  }

  editTitle(node: MapNode = this.selected): void {
    this.startEdit(node, "title");
  }

  editBody(node: MapNode = this.selected): void {
    this.startEdit(node, "body");
  }

  deleteNode(node: MapNode = this.selected): void {
    const parent = node.parent;
    if (!parent) return;
    this.endEditing(true);
    const index = parent.children.indexOf(node);
    const next = parent.children[index + 1] ?? parent.children[index - 1] ?? parent;
    this.mutate(() => {
      parent.children.splice(index, 1);
      this.selectedId = next.id;
    });
    this.select(next, true);
  }

  toggleFold(node: MapNode = this.selected): void {
    if (!node.parent || !node.children.length) return;
    this.endEditing(true);
    node.collapsed = !node.collapsed;
    if (node.collapsed && isAncestorOrSelf(node, this.selected)) this.selectedId = node.id;
    this.refresh();
    this.revealId = node.id;
    this.host.onFoldChange();
  }

  expandAll(): void {
    this.setAllCollapsed(false);
  }

  collapseAll(): void {
    this.setAllCollapsed(true);
  }

  fit(): void {
    this.fitView(MIN_SCALE);
    this.applyTransform();
  }

  undo(): void {
    this.endEditing(true);
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.redoStack.push(this.snapshot());
    this.restore(snap);
    this.host.onChange();
  }

  redo(): void {
    this.endEditing(true);
    const snap = this.redoStack.pop();
    if (!snap) return;
    this.undoStack.push(this.snapshot());
    this.restore(snap);
    this.host.onChange();
  }

  /** ノードを別の位置へ移す。zone は target に対して「前」「後ろ」「子として」。 */
  moveNode(node: MapNode, target: MapNode, zone: "before" | "after" | "child"): boolean {
    if (!node.parent || isAncestorOrSelf(node, target)) return false;
    if (zone !== "child" && !target.parent) return false;
    return this.mutate(() => {
      const from = node.parent!;
      from.children.splice(from.children.indexOf(node), 1);
      if (zone === "child") {
        this.insertInto(target, target.children.length, node);
        target.collapsed = false;
      } else {
        const parent = target.parent!;
        this.insertInto(parent, parent.children.indexOf(target) + (zone === "after" ? 1 : 0), node);
      }
    });
  }

  /**
   * キー操作を処理する。処理した場合は true を返し、既定の動作を止める。
   * Obsidian のスコープと DOM のリスナーの両方から呼ばれても二重に処理しない。
   */
  handleKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || this.editing || this.destroyed) return false;
    const target = e.target as HTMLElement | null;
    if (target && target !== this.root && target !== target.ownerDocument.body) {
      if (!this.root.contains(target)) return false;
      if (target.closest("input, textarea, select, [contenteditable]")) return false;
    }
    const mod = e.ctrlKey || e.metaKey;
    const plain = !mod && !e.altKey && !e.shiftKey;
    const node = this.selected;
    let handled = true;

    if (e.key === "Tab" && plain) this.addChild(node);
    else if (e.key === "Insert" && plain) this.addChild(node);
    else if (e.key === "Enter" && plain) this.addSibling(node);
    else if (e.key === "Enter" && e.shiftKey && !mod && !e.altKey) this.addSibling(node, true);
    else if (e.key === "Enter" && e.altKey && !mod && !e.shiftKey) this.editBody(node);
    else if (e.key === "F2" && plain) this.editTitle(node);
    else if (e.key === " " && plain) this.toggleFold(node);
    else if ((e.key === "Delete" || e.key === "Backspace") && plain) this.deleteNode(node);
    else if (e.key.startsWith("Arrow") && plain) this.navigate(e.key.slice(5) as Direction);
    else if (e.key.startsWith("Arrow") && mod && !e.altKey && !e.shiftKey) this.shift(e.key.slice(5) as Direction);
    else if (e.key.toLowerCase() === "z" && mod && !e.altKey) e.shiftKey ? this.redo() : this.undo();
    else if (e.key.toLowerCase() === "y" && mod && !e.altKey && !e.shiftKey) this.redo();
    else handled = false;

    if (handled) e.preventDefault();
    return handled;
  }

  /** 画面を片付ける。片付けたあとも getText() は使える（閉じる途中の保存のため）。 */
  destroy(): void {
    if (this.destroyed) return;
    this.endEditing(true); // 入力中の内容は確定してから閉じる
    this.destroyed = true;
    this.cancelPress();
    this.nodeObserver.disconnect();
    this.rootObserver.disconnect();
    this.win.cancelAnimationFrame(this.frame);
    for (const fn of this.cleanups) fn();
    for (const id of [...this.views.keys()]) this.removeView(id);
    this.root.remove();
  }

  // ------------------------------------------------------------------ 編集の共通処理

  private get win(): Window & typeof globalThis {
    return (this.root.ownerDocument.defaultView ?? window) as Window & typeof globalThis;
  }

  private now(): number {
    return this.win.performance.now();
  }

  private listen<K extends keyof HTMLElementEventMap>(
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    this.root.addEventListener(type, fn, opts);
    this.cleanups.push(() => this.root.removeEventListener(type, fn, opts));
  }

  private snapshot(): Snapshot {
    return { root: cloneTree(this.doc.root), selectedId: this.selectedId };
  }

  private restore(snap: Snapshot): void {
    this.doc.root = cloneTree(snap.root);
    relink(this.doc.root);
    this.nodes = indexNodes(this.doc.root);
    this.selectedId = this.nodes.has(snap.selectedId) ? snap.selectedId : this.doc.root.id;
    this.refresh();
    this.revealId = this.selectedId;
  }

  /**
   * 文書を変更する処理を実行し、Undo に積んで保存を依頼する。
   * 変更後に見出しが 6 段階を超える場合は取り消す。
   */
  private mutate(fn: () => void): boolean {
    const snap = this.snapshot();
    fn();
    relink(this.doc.root);
    normalizeSkips(this.doc.root);
    if (maxLevel(this.doc.root) > MAX_LEVEL) {
      this.restore(snap);
      this.host.notify(this.host.t("depthLimit"));
      return false;
    }
    this.commit(snap);
    return true;
  }

  private commit(snap: Snapshot): void {
    this.undoStack.push(snap);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.nodes = indexNodes(this.doc.root);
    this.refresh();
    this.host.onChange();
  }

  /** 挿入先の隣の兄弟と同じ見出しレベルになるように skip を決めて挿入する。 */
  private insertInto(parent: MapNode, index: number, node: MapNode): void {
    const neighbour = parent.children[index - 1] ?? parent.children[index];
    node.skip = neighbour ? neighbour.skip : 0;
    node.parent = parent;
    parent.children.splice(index, 0, node);
  }

  private insertNew(parent: MapNode, index: number): void {
    this.endEditing(true);
    if (!this.nodes.has(parent.id)) return;
    const snap = this.snapshot();
    const node = createNode("");
    this.insertInto(parent, index, node);
    relink(this.doc.root);
    normalizeSkips(this.doc.root);
    if (maxLevel(this.doc.root) > MAX_LEVEL) {
      this.restore(snap);
      this.host.notify(this.host.t("depthLimit"));
      return;
    }
    parent.collapsed = false;
    this.nodes = indexNodes(this.doc.root);
    this.draft = { id: node.id, snapshot: snap };
    this.selectedId = node.id;
    this.refresh();
    this.startEdit(node, "title");
  }

  private setAllCollapsed(collapsed: boolean): void {
    this.endEditing(true);
    walk(this.doc.root, (n) => {
      if (n.parent) n.collapsed = collapsed && n.children.length > 0;
    });
    if (collapsed) {
      let top = this.selected;
      while (top.parent && top.parent.parent) top = top.parent;
      this.selectedId = top.id;
    }
    this.refresh();
    this.needsFit = true;
    this.fitDeadline = 0;
    this.host.onFoldChange();
  }

  private pathOf(node: MapNode): number[] {
    const path: number[] = [];
    for (let n = node; n.parent; n = n.parent) path.unshift(n.parent.children.indexOf(n));
    return path;
  }

  private nodeAt(path: number[]): MapNode | null {
    let node: MapNode | undefined = this.doc.root;
    for (const i of path) node = node?.children[i];
    return node ?? null;
  }

  // ------------------------------------------------------------------ キーボードでの移動

  private navigate(dir: Direction): void {
    const node = this.selected;
    const here = this.pos.get(node.id);
    if (!here) return;
    let next: MapNode | null = null;

    if (dir === "Left" || dir === "Right") {
      const want = dir === "Right" ? 1 : -1;
      if (!node.parent) {
        next = node.children.find((c) => this.pos.get(c.id)?.side === want) ?? null;
      } else if (here.side === want) {
        if (node.children.length) {
          if (node.collapsed) this.toggleFold(node);
          next = node.children[0];
        }
      } else {
        next = node.parent;
      }
    } else {
      // 同じ側・同じ深さで、上下に最も近いノードへ
      const cy = here.y + here.h / 2;
      let best = Infinity;
      for (const [id, p] of this.pos) {
        if (id === node.id || p.side !== here.side || p.depth !== here.depth) continue;
        const d = p.y + p.h / 2 - cy;
        if (dir === "Up" ? d >= 0 : d <= 0) continue;
        if (Math.abs(d) < best) {
          best = Math.abs(d);
          next = this.nodes.get(id) ?? null;
        }
      }
    }
    if (next) this.select(next, true);
  }

  /** Ctrl/Cmd + 矢印: 上下は兄弟内の並べ替え、左右は階層の上げ下げ。 */
  private shift(dir: Direction): void {
    const node = this.selected;
    const parent = node.parent;
    const here = this.pos.get(node.id);
    if (!parent || !here) return;
    const sibs = parent.children;
    const i = sibs.indexOf(node);

    if (dir === "Up" || dir === "Down") {
      const j = dir === "Up" ? i - 1 : i + 1;
      if (j < 0 || j >= sibs.length) return;
      this.mutate(() => {
        sibs.splice(i, 1);
        sibs.splice(j, 0, node);
      });
    } else {
      const outward = (dir === "Right" ? 1 : -1) === here.side;
      if (outward) {
        // 直前の兄弟の子にする
        const prev = sibs[i - 1];
        if (!prev) return;
        this.moveNode(node, prev, "child");
      } else if (parent.parent) {
        // 親の次の兄弟にする
        this.moveNode(node, parent, "after");
      }
    }
    this.revealId = node.id;
  }

  // ------------------------------------------------------------------ 入力欄

  private captureEditing(): { path: number[]; kind: "title" | "body"; text: string } | null {
    const ed = this.editing;
    const node = ed && this.nodes.get(ed.id);
    if (!ed || !node || this.draft) return null;
    const text = ed.kind === "title" ? (ed.field.textContent ?? "") : (ed.field as HTMLTextAreaElement).value;
    return { path: this.pathOf(node), kind: ed.kind, text };
  }

  private endEditing(commit: boolean): void {
    this.editing?.finish(commit);
  }

  private startEdit(node: MapNode, kind: "title" | "body", initial?: string): void {
    if (this.editing?.id === node.id && this.editing.kind === kind) return;
    this.endEditing(true);
    if (!this.nodes.has(node.id)) return;
    // 折りたたまれた中にあるノードは表示してから編集する
    for (let p = node.parent; p; p = p.parent) p.collapsed = false;
    this.select(node);
    this.refresh();
    const view = this.views.get(node.id);
    if (!view) return;
    if (kind === "title") this.startTitleEdit(node, view, initial);
    else this.startBodyEdit(node, view, initial);
    this.revealId = node.id;
    this.scheduleLayout();
  }

  private startTitleEdit(node: MapNode, view: NodeView, initial?: string): void {
    const field = view.titleEl;
    view.titleDispose?.();
    view.titleDispose = null;
    view.title = null;
    field.textContent = initial ?? node.title;
    field.contentEditable = "plaintext-only";
    if (field.contentEditable !== "plaintext-only") field.contentEditable = "true";
    field.classList.add("hmm-field");
    view.el.classList.add("is-editing");

    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      this.editing = null;
      field.removeEventListener("keydown", onKey);
      field.removeEventListener("blur", onBlur);
      field.removeEventListener("paste", onPaste);
      field.contentEditable = "false";
      field.classList.remove("hmm-field");
      view.el.classList.remove("is-editing");
      const text = normalizeTitle(field.textContent ?? "");
      const draft = this.draft?.id === node.id ? this.draft : null;
      this.draft = null;

      if (draft) {
        if (commit && text) {
          node.title = text;
          this.commit(draft.snapshot);
        } else {
          this.restore(draft.snapshot);
        }
      } else if (commit && text && text !== node.title) {
        if (node.parent) this.mutate(() => void (node.title = text));
        else this.host.renameRoot(text);
      }
      this.refresh();
      this.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return; // 日本語入力の変換確定は無視する
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Tab") {
        e.preventDefault();
        finish(true);
        if (this.nodes.has(node.id)) this.addChild(this.nodes.get(node.id)!);
      }
    };
    const onBlur = () => finish(true);
    const onPaste = (e: ClipboardEvent) => {
      // 書式なしの 1 行として貼り付ける
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s*[\r\n]+\s*/g, " ");
      field.ownerDocument.execCommand("insertText", false, text);
    };
    field.addEventListener("keydown", onKey);
    field.addEventListener("blur", onBlur);
    field.addEventListener("paste", onPaste);
    this.editing = { id: node.id, kind: "title", field, finish };

    field.focus({ preventScroll: true });
    const range = field.ownerDocument.createRange();
    range.selectNodeContents(field);
    if (initial !== undefined) range.collapse(false);
    const selection = this.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  private startBodyEdit(node: MapNode, view: NodeView, initial?: string): void {
    const area = this.root.ownerDocument.createElement("textarea");
    area.className = "hmm-field hmm-body-field";
    area.value = initial ?? node.body;
    area.placeholder = this.host.t("bodyPlaceholder");
    area.spellcheck = false;
    area.rows = 1;
    if (view.bodyEl) view.bodyEl.style.display = "none";
    view.el.insertBefore(area, view.foldEl);
    view.el.classList.add("is-editing", "is-editing-body");
    const resize = () => {
      area.style.height = "auto";
      area.style.height = area.scrollHeight + 2 + "px";
    };

    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      this.editing = null;
      area.removeEventListener("blur", onBlur);
      const text = normalizeBody(area.value);
      area.remove();
      if (view.bodyEl) view.bodyEl.style.display = "";
      view.el.classList.remove("is-editing", "is-editing-body");
      if (commit && text !== node.body) this.changeBody(node, text);
      this.refresh();
      this.focus();
    };
    const onBlur = () => finish(true);
    area.addEventListener("blur", onBlur);
    area.addEventListener("input", resize);
    area.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
        if (continueList(area)) {
          e.preventDefault();
          resize();
        }
      } else if (e.key === "Tab") {
        e.preventDefault();
        indentLines(area, e.shiftKey);
        resize();
      }
    });
    this.editing = { id: node.id, kind: "body", field: area, finish };

    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
    resize();
  }

  private changeBody(node: MapNode, text: string): void {
    const snap = this.snapshot();
    node.body = text;
    // 本文に見出し行や閉じていないコードブロックが入力されると、構造が変わる。
    // その場合はファイルを読み直したときと同じツリーに作り直す。
    const reparsed = parseMarkdown(serializeMarkdown(this.doc), this.doc.root.title);
    if (!sameTree(this.doc.root, reparsed.root)) {
      reconcile(this.doc.root, reparsed.root);
      this.doc = reparsed;
      if (maxLevel(this.doc.root) > MAX_LEVEL) {
        this.restore(snap);
        return;
      }
    }
    this.commit(snap);
    if (!this.nodes.has(this.selectedId)) this.selectedId = this.doc.root.id;
  }

  // ------------------------------------------------------------------ 描画

  private applyOptions(): void {
    this.root.style.setProperty("--hmm-node-max-width", this.options.nodeMaxWidth + "px");
    this.root.style.setProperty(
      "--hmm-body-max-height",
      this.options.bodyMaxHeight > 0 ? this.options.bodyMaxHeight + "px" : "none",
    );
  }

  /** 表示すべきノードと DOM 要素をそろえ、レイアウトを予約する。 */
  private refresh(): void {
    if (this.destroyed) return;
    const visible = new Set<number>();
    const visit = (node: MapNode, depth: number, branch: number) => {
      visible.add(node.id);
      this.syncView(node, depth, branch);
      if (node.collapsed && node.parent) return;
      node.children.forEach((c, i) => visit(c, depth + 1, depth === 0 ? i : branch));
    };
    visit(this.doc.root, 0, 0);
    for (const id of [...this.views.keys()]) if (!visible.has(id)) this.removeView(id);
    this.scheduleLayout();
  }

  private syncView(node: MapNode, depth: number, branch: number): void {
    let view = this.views.get(node.id);
    if (!view) {
      const doc = this.root.ownerDocument;
      const el = doc.createElement("div");
      el.dataset.id = String(node.id);
      const titleEl = doc.createElement("div");
      titleEl.className = "hmm-title";
      titleEl.dataset.placeholder = this.host.t("untitled");
      const foldEl = doc.createElement("div");
      foldEl.className = "hmm-fold";
      el.append(titleEl, foldEl);
      this.world.appendChild(el);
      this.nodeObserver.observe(el);
      view = {
        el, titleEl, foldEl, bodyEl: null, title: null, body: null,
        titleDispose: null, bodyDispose: null, x: 0, y: 0, w: 0, h: 0, placed: false,
      };
      this.views.set(node.id, view);
    }
    const { el } = view;
    const editing = this.editing?.id === node.id ? this.editing.kind : null;
    const depthClass = depth === 0 ? "hmm-root-node" : depth === 1 ? "hmm-main-node" : "hmm-sub-node";
    el.className =
      `hmm-node ${depthClass}` +
      (node.id === this.selectedId ? " is-selected" : "") +
      (node.children.length ? " has-children" : "") +
      (node.collapsed && node.parent ? " is-collapsed" : "") +
      (editing ? " is-editing" : "") +
      (editing === "body" ? " is-editing-body" : "") +
      (el.classList.contains("hmm-left") ? " hmm-left" : "") +
      (el.classList.contains("is-dragging") ? " is-dragging" : "");
    el.style.setProperty("--hmm-branch", depth === 0 ? "var(--interactive-accent)" : BRANCH_COLORS[branch % BRANCH_COLORS.length]);
    view.foldEl.textContent = node.collapsed && node.parent ? String(node.children.length) : "";

    if (editing !== "title" && view.title !== node.title) {
      view.titleDispose?.();
      view.titleDispose = null;
      view.title = node.title;
      view.titleEl.textContent = "";
      if (MARKDOWN_CHARS.test(node.title)) {
        // 見出しとして描画することで、行内の書式だけが解釈される
        view.titleDispose = this.render("# " + node.title, view.titleEl);
      } else {
        view.titleEl.textContent = node.title;
      }
    }

    if (view.body !== node.body) {
      view.bodyDispose?.();
      view.bodyDispose = null;
      view.body = node.body;
      if (node.body) {
        if (!view.bodyEl) {
          view.bodyEl = this.root.ownerDocument.createElement("div");
          view.bodyEl.className = "hmm-body markdown-rendered";
          if (editing === "body") view.bodyEl.style.display = "none";
          view.titleEl.after(view.bodyEl);
        }
        view.bodyEl.textContent = "";
        view.bodyDispose = this.render(node.body, view.bodyEl);
      } else {
        view.bodyEl?.remove();
        view.bodyEl = null;
      }
    }
  }

  private render(markdown: string, el: HTMLElement): () => void {
    this.pending++;
    const { done, dispose } = this.host.renderMarkdown(markdown, el);
    const settle = () => {
      this.pending--;
      this.scheduleLayout();
    };
    done.then(settle, settle);
    return dispose;
  }

  private removeView(id: number): void {
    const view = this.views.get(id);
    if (!view) return;
    view.titleDispose?.();
    view.bodyDispose?.();
    this.nodeObserver.unobserve(view.el);
    view.el.remove();
    this.views.delete(id);
    this.edges.get(id)?.remove();
    this.edges.delete(id);
  }

  private scheduleLayout(): void {
    if (this.layoutQueued || this.destroyed) return;
    this.layoutQueued = true;
    this.frame = this.win.requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layout();
    });
  }

  private layout(): void {
    if (this.destroyed) return;
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    if (!width || !height) return; // 非表示のタブ。表示されたときに ResizeObserver から再実行される
    // 最初の表示は、Markdown の描画が終わってから位置を決める
    if (this.needsFit && this.pending > 0 && this.now() < this.fitDeadline) return;

    for (const view of this.views.values()) {
      view.w = view.el.offsetWidth;
      view.h = view.el.offsetHeight;
      if (view.bodyEl) {
        view.bodyEl.classList.toggle("is-clamped", view.bodyEl.scrollHeight > view.bodyEl.clientHeight + 1);
      }
    }

    const anchorId = this.editing?.id ?? null;
    const before = anchorId !== null ? this.pos.get(anchorId) : undefined;

    this.pos = layoutTree(
      this.doc.root,
      (n) => this.views.get(n.id) ?? { w: 0, h: 0 },
      (n) => (n.collapsed && n.parent ? [] : n.children),
      { mode: this.options.layout, ...DEFAULT_LAYOUT },
    );
    for (const [id, p] of this.pos) this.views.get(id)?.el.classList.toggle("hmm-left", p.side < 0);

    const first = this.needsFit;
    if (first) {
      this.needsFit = false;
      this.fitView(0.5);
      this.root.classList.remove("is-loading");
    }

    // 入力中のノードが画面上で動かないように、表示位置のほうをずらす
    const after = anchorId !== null ? this.pos.get(anchorId) : undefined;
    if (before && after && !first) {
      const bx = before.side < 0 ? before.x + before.w : before.x;
      const ax = after.side < 0 ? after.x + after.w : after.x;
      this.tx -= (ax - bx) * this.scale;
      this.ty -= (after.y - before.y) * this.scale;
    }

    const animate =
      this.options.animate && !first && anchorId === null && this.views.size <= ANIMATION_NODE_LIMIT;
    this.place(animate);

    if (this.revealId !== null) {
      this.reveal(this.revealId, animate);
      this.revealId = null;
    }
    this.applyTransform();
  }

  private place(animate: boolean): void {
    const from = new Map<number, { x: number; y: number }>();
    let moved = false;
    for (const [id, view] of this.views) {
      const p = this.pos.get(id);
      if (!p) continue;
      if (!view.placed) {
        // 新しく現れたノードは親の位置から広がる
        const node = this.nodes.get(id);
        const parentView = node?.parent ? this.views.get(node.parent.id) : undefined;
        if (animate && parentView?.placed) {
          view.x = parentView.x + (parentView.w - p.w) / 2;
          view.y = parentView.y + (parentView.h - p.h) / 2;
        } else {
          view.x = p.x;
          view.y = p.y;
        }
        view.placed = true;
      }
      from.set(id, { x: view.x, y: view.y });
      if (Math.abs(view.x - p.x) > 0.5 || Math.abs(view.y - p.y) > 0.5) moved = true;
    }
    if (animate && moved) {
      this.animation = { start: this.now(), from };
      this.tick();
    } else {
      this.animation = null;
      for (const [id, view] of this.views) {
        const p = this.pos.get(id);
        if (!p) continue;
        view.x = p.x;
        view.y = p.y;
        view.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      }
      this.drawEdges();
    }
  }

  private tick = (): void => {
    if (this.destroyed) return;
    const now = this.now();
    let running = false;

    const anim = this.animation;
    if (anim) {
      const t = Math.min(1, (now - anim.start) / ANIMATION_MS);
      const k = 1 - Math.pow(1 - t, 3);
      for (const [id, view] of this.views) {
        const p = this.pos.get(id);
        const f = anim.from.get(id);
        if (!p) continue;
        view.x = f ? f.x + (p.x - f.x) * k : p.x;
        view.y = f ? f.y + (p.y - f.y) * k : p.y;
        view.el.style.transform = `translate(${view.x}px, ${view.y}px)`;
      }
      this.drawEdges();
      if (t < 1) running = true;
      else this.animation = null;
    }

    const pan = this.panAnimation;
    if (pan) {
      const t = Math.min(1, (now - pan.start) / ANIMATION_MS);
      const k = 1 - Math.pow(1 - t, 3);
      this.tx = pan.fromX + (pan.toX - pan.fromX) * k;
      this.ty = pan.fromY + (pan.toY - pan.fromY) * k;
      this.applyTransform();
      if (t < 1) running = true;
      else this.panAnimation = null;
    }

    if (running && !this.tickQueued) {
      this.tickQueued = true;
      this.win.requestAnimationFrame(() => {
        this.tickQueued = false;
        this.tick();
      });
    }
  };

  private drawEdges(): void {
    const seen = new Set<number>();
    for (const [id, view] of this.views) {
      const node = this.nodes.get(id);
      const p = this.pos.get(id);
      const parentView = node?.parent ? this.views.get(node.parent.id) : undefined;
      if (!node || !p || !parentView) continue;
      seen.add(id);
      let path = this.edges.get(id);
      if (!path) {
        path = this.root.ownerDocument.createElementNS(SVG_NS, "path");
        this.svg.appendChild(path);
        this.edges.set(id, path);
      }
      const right = p.side > 0;
      const x1 = right ? parentView.x + parentView.w : parentView.x;
      const y1 = parentView.y + parentView.h / 2;
      const x2 = right ? view.x : view.x + view.w;
      const y2 = view.y + view.h / 2;
      const dx = (x2 - x1) / 2;
      path.setAttribute("d", `M${r(x1)},${r(y1)} C${r(x1 + dx)},${r(y1)} ${r(x2 - dx)},${r(y2)} ${r(x2)},${r(y2)}`);
      path.setAttribute("class", p.depth === 1 ? "hmm-edge hmm-edge-main" : "hmm-edge");
      path.style.setProperty("--hmm-branch", view.el.style.getPropertyValue("--hmm-branch"));
    }
    for (const [id, path] of this.edges) {
      if (!seen.has(id)) {
        path.remove();
        this.edges.delete(id);
      }
    }
  }

  private applyTransform(): void {
    this.world.style.transform = `translate(${r(this.tx)}px, ${r(this.ty)}px) scale(${this.scale})`;
    const grid = 24 * this.scale;
    this.root.style.backgroundSize = `${grid}px ${grid}px`;
    this.root.style.backgroundPosition = `${r(this.tx)}px ${r(this.ty)}px`;
  }

  /** 全体が収まるように表示位置と倍率を決める。収まらない場合はルートを中央に置く。 */
  private fitView(minScale: number): void {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    const b = boundsOf(this.pos);
    if (!width || !height || !b.w || !b.h) return;
    const pad = 32;
    const ideal = Math.min((width - pad * 2) / b.w, (height - pad * 2) / b.h, 1);
    this.scale = Math.max(minScale, ideal);
    this.panAnimation = null;
    if (ideal >= minScale) {
      this.tx = width / 2 - (b.x + b.w / 2) * this.scale;
      this.ty = height / 2 - (b.y + b.h / 2) * this.scale;
    } else {
      this.tx = width / 2;
      this.ty = height / 2;
    }
  }

  /** ノードが画面の外にあるとき、見える位置まで表示をずらす。 */
  private reveal(id: number, animate: boolean): void {
    const p = this.pos.get(id);
    if (!p) return;
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    const margin = 24;
    const left = this.tx + p.x * this.scale;
    const top = this.ty + p.y * this.scale;
    const w = p.w * this.scale;
    const h = p.h * this.scale;
    let dx = 0;
    let dy = 0;
    if (left < margin || w > width - margin * 2) dx = margin - left;
    else if (left + w > width - margin) dx = width - margin - (left + w);
    if (top < margin || h > height - margin * 2) dy = margin - top;
    else if (top + h > height - margin) dy = height - margin - (top + h);
    if (!dx && !dy) return;
    if (animate) {
      this.panAnimation = { start: this.now(), fromX: this.tx, fromY: this.ty, toX: this.tx + dx, toY: this.ty + dy };
      this.tick();
    } else {
      this.tx += dx;
      this.ty += dy;
    }
  }

  private zoomAt(clientX: number, clientY: number, factor: number): void {
    const rect = this.root.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, this.scale * factor));
    this.tx = px - ((px - this.tx) * next) / this.scale;
    this.ty = py - ((py - this.ty) * next) / this.scale;
    this.scale = next;
    this.panAnimation = null;
    this.applyTransform();
  }

  // ------------------------------------------------------------------ マウス操作

  private nodeFromEvent(target: EventTarget | null): MapNode | null {
    const el = (target as HTMLElement | null)?.closest?.<HTMLElement>(".hmm-node");
    return el ? (this.nodes.get(Number(el.dataset.id)) ?? null) : null;
  }

  private onPointerDown(e: PointerEvent): void {
    const target = e.target as HTMLElement;
    if (e.button === 2 || target.closest(".hmm-field")) return;
    const node = this.nodeFromEvent(target);
    if (node && e.button === 0) {
      if (target.closest(".hmm-fold")) return;
      this.endEditing(true);
      const current = this.nodes.get(node.id);
      if (!current) return;
      this.select(current);
      this.focus();
      if (!target.closest("a, input, button")) {
        this.press = {
          kind: "node", pointerId: e.pointerId, id: current.id, x: e.clientX, y: e.clientY,
          dragging: false, ghost: null, target: null,
        };
      }
      return;
    }
    this.endEditing(true);
    this.focus();
    this.press = { kind: "pan", pointerId: e.pointerId, x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
    this.root.setPointerCapture(e.pointerId);
    this.root.classList.add("is-panning");
    this.panAnimation = null;
    e.preventDefault();
  }

  private onPointerMove(e: PointerEvent): void {
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (press.kind === "pan") {
      this.tx = press.tx + dx;
      this.ty = press.ty + dy;
      this.applyTransform();
      return;
    }
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      const node = this.nodes.get(press.id);
      if (!node) return this.cancelPress();
      if (!node.parent) {
        // ルートは動かせないので、表示位置の移動として扱う
        this.press = { kind: "pan", pointerId: e.pointerId, x: press.x, y: press.y, tx: this.tx, ty: this.ty };
        this.root.setPointerCapture(e.pointerId);
        this.root.classList.add("is-panning");
        return;
      }
      press.dragging = true;
      this.root.setPointerCapture(e.pointerId);
      this.root.classList.add("is-dragging");
      const view = this.views.get(press.id);
      view?.el.classList.add("is-dragging");
      const ghost = this.root.ownerDocument.createElement("div");
      ghost.className = "hmm-ghost";
      ghost.textContent = node.title || this.host.t("untitled");
      this.root.appendChild(ghost);
      press.ghost = ghost;
    }
    const rect = this.root.getBoundingClientRect();
    press.ghost!.style.transform = `translate(${e.clientX - rect.left + 12}px, ${e.clientY - rect.top + 12}px)`;
    this.setDropTarget(press, this.findDropTarget(press.id, e.clientX, e.clientY));
  }

  private findDropTarget(dragId: number, x: number, y: number): { id: number; zone: "before" | "after" | "child" } | null {
    const dragged = this.nodes.get(dragId);
    const hit = this.root.ownerDocument.elementFromPoint(x, y);
    const target = this.nodeFromEvent(hit);
    if (!dragged || !target || isAncestorOrSelf(dragged, target)) return null;
    const view = this.views.get(target.id);
    if (!view) return null;
    const rect = view.el.getBoundingClientRect();
    const edge = Math.max(6, Math.min(rect.height * 0.28, 16));
    let zone: "before" | "after" | "child" = "child";
    if (target.parent) {
      if (y < rect.top + edge) zone = "before";
      else if (y > rect.bottom - edge) zone = "after";
    }
    return { id: target.id, zone };
  }

  private setDropTarget(
    press: Extract<Press, { kind: "node" }>,
    target: { id: number; zone: "before" | "after" | "child" } | null,
  ): void {
    if (press.target) {
      this.views.get(press.target.id)?.el.classList.remove("hmm-drop-before", "hmm-drop-after", "hmm-drop-child");
    }
    press.target = target;
    if (target) this.views.get(target.id)?.el.classList.add("hmm-drop-" + target.zone);
  }

  private onPointerUp(e: PointerEvent): void {
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    const drop = press.kind === "node" && press.dragging ? press.target : null;
    const dragId = press.kind === "node" ? press.id : null;
    this.cancelPress();
    if (drop && dragId !== null) {
      const node = this.nodes.get(dragId);
      const target = this.nodes.get(drop.id);
      if (node && target && this.moveNode(node, target, drop.zone)) this.revealId = node.id;
    }
  }

  private cancelPress(): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (this.root.hasPointerCapture(press.pointerId)) this.root.releasePointerCapture(press.pointerId);
    this.root.classList.remove("is-panning", "is-dragging");
    if (press.kind === "node") {
      this.setDropTarget(press, null);
      press.ghost?.remove();
      this.views.get(press.id)?.el.classList.remove("is-dragging");
    }
  }

  private onClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    if (!target.closest(".hmm-fold")) return;
    const node = this.nodeFromEvent(target);
    if (node) {
      this.toggleFold(node);
      this.focus();
    }
  }

  private onDoubleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    if (target.closest(".hmm-field, .hmm-fold, a, input, button")) return;
    const node = this.nodeFromEvent(target);
    if (!node) return;
    e.preventDefault();
    this.startEdit(node, target.closest(".hmm-body") ? "body" : "title");
  }

  private onContextMenu(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    if (target.closest(".hmm-field")) return;
    const node = this.nodeFromEvent(target);
    if (!node) return;
    e.preventDefault();
    this.endEditing(true);
    const current = this.nodes.get(node.id);
    if (!current) return;
    this.select(current);
    this.host.showNodeMenu(current, e);
  }

  private onWheel(e: WheelEvent): void {
    // 入力欄の中はそのままスクロールさせる
    const field = (e.target as HTMLElement).closest?.("textarea");
    if (field && field.scrollHeight > field.clientHeight) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.root.clientHeight : 1;
    if (e.ctrlKey || e.metaKey) {
      this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * unit * 0.0015));
      return;
    }
    this.panAnimation = null;
    if (e.shiftKey && !e.deltaX) this.tx -= e.deltaY * unit;
    else {
      this.tx -= e.deltaX * unit;
      this.ty -= e.deltaY * unit;
    }
    this.applyTransform();
  }
}

type Direction = "Left" | "Right" | "Up" | "Down";

const r = (n: number): number => Math.round(n * 100) / 100;

function insertText(area: HTMLTextAreaElement, start: number, end: number, text: string): void {
  area.setSelectionRange(start, end);
  // execCommand は入力欄の Undo 履歴に残る。使えない環境では直接書き換える
  const doc = area.ownerDocument;
  const ok = text === "" ? start === end || doc.execCommand("delete") : doc.execCommand("insertText", false, text);
  if (!ok) {
    area.setRangeText(text, start, end, "end");
  }
}

/**
 * 箇条書きの行で Enter を押したとき、次の行にも同じ記号を付ける。
 * 中身が空の項目で押した場合は、その記号を消して箇条書きを終える。
 */
function continueList(area: HTMLTextAreaElement): boolean {
  const { selectionStart: at, selectionEnd, value } = area;
  if (at !== selectionEnd) return false;
  const lineStart = value.lastIndexOf("\n", at - 1) + 1;
  const m = /^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?(.*)$/.exec(value.slice(lineStart, at));
  if (!m) return false;
  const [, indent, bullet, num, delim, space, task, rest] = m;
  if (rest === "") {
    insertText(area, lineStart, at, "");
    return true;
  }
  const marker = bullet ?? String(Number(num) + 1) + delim;
  insertText(area, at, at, "\n" + indent + marker + space + (task ? "[ ] " : ""));
  return true;
}

/** Tab / Shift+Tab で、選択している行を 2 文字ずつ字下げ・字上げする。 */
function indentLines(area: HTMLTextAreaElement, outdent: boolean): void {
  const { selectionStart, selectionEnd, value } = area;
  const start = value.lastIndexOf("\n", selectionStart - 1) + 1;
  let end = value.indexOf("\n", selectionEnd);
  if (end < 0) end = value.length;
  const lines = value.slice(start, end).split("\n");
  let firstDelta = 0;
  let total = 0;
  const changed = lines.map((line, i) => {
    let next: string;
    if (outdent) next = line.replace(/^( {1,2}|\t)/, "");
    else next = "  " + line;
    const delta = next.length - line.length;
    if (i === 0) firstDelta = delta;
    total += delta;
    return next;
  });
  insertText(area, start, end, changed.join("\n"));
  area.setSelectionRange(
    Math.max(start, selectionStart + firstDelta),
    Math.max(start, selectionEnd + total),
  );
}
