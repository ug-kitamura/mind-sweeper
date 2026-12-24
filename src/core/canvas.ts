import type { StringKey } from "../i18n";
import { DEFAULT_LAYOUT, Placed, boundsOf, layoutTree } from "../domain/layout";
import { hasIcon, splitIcon, toggleIcon } from "../domain/icons";
import { TOOL_SVG, lineIcon, setSvg } from "../ui/icon-svg";
import { MediaKind, findMedia, mediaName, stripMedia } from "../domain/media";
import { MediaViewer, ViewerItem } from "./viewer";
import {
  Mark,
  RangeMark,
  EMPTY_TEXT,
  hasMark,
  linePrefix,
  normalizeBlock,
  normalizeTitle,
  parseClipboard,
  parseLine,
  parseMarkdown,
  serializeMarkdown,
  serializeNodes,
  toggleMark,
  toggleMarkRange,
} from "../domain/markdown";
import {
  MapDoc,
  MapNode,
  NodeKind,
  cloneTree,
  depthOf,
  indexNodes,
  isAncestorOrSelf,
  isBlock,
  isListItem,
  levelOf,
  reconcile,
  relink,
  titlePath,
  walk,
} from "../domain/tree";
import * as ops from "../domain/operations";
import { Palette, PaletteTool, shield } from "./palette";
import { SearchBar } from "./search";
import { autolink, mapProseLines } from "../domain/links";
import { ExportImage, renderWorld } from "./export";

export interface CanvasOptions {
  /** 1 行に収める文字数（全角）。これより長い文字はノードの中で折り返す。 */
  nodeMaxChars: number;
  /** 0 で無制限。 */
  bodyMaxHeight: number;
  animate: boolean;
  /** 道具とアイコンのパネルを開いているか。 */
  paletteOpen: boolean;
}

/** 編集中の入力欄のメニューに渡す、今の状態と操作。 */
export interface EditMenu {
  /** 範囲を選んでいるか。選んでいなければ、「すべて選択」以外は押せない。 */
  hasSelection: boolean;
  /** 太字・斜体・ハイライト・インラインコードを出すか（コードブロックとルートでは出さない）。 */
  formats: boolean;
  /** 選んでいる文字（切り取り・コピー用）。 */
  selectedText: string;
  run(action: EditAction): void;
  /** カーソルの位置に文字を入れる（貼り付け）。 */
  insert(text: string): void;
  /** メニューが閉じた。入力欄にフォーカスと範囲を戻す。 */
  close(): void;
}

export type EditAction = "delete" | "selectAll" | RangeMark;

/** ファイルごとに覚えておく、表示の状態。 */
export interface ViewState {
  scale: number;
  /** 画面の中央に見えている、マップ上の点。 */
  x: number;
  y: number;
  /** 選んでいるノード。ルートからの、子の番号の並び。 */
  selected: number[];
}

/** 表示の状態が変わってから、外側に知らせるまでの待ち時間。 */
const VIEW_NOTIFY_MS = 400;

/** マップ本体が外側（Obsidian のビュー）に頼む処理。 */
/** マップの右下に出したメッセージ。 */
export interface MapMessage {
  /** その場で文を入れ替える。ms が 0 より大きければ、その時間で消え始める。 */
  set(message: string, ms?: number): void;
  /** フェードアウトで消す。 */
  hide(): void;
}

export interface CanvasHost {
  /** Markdown を el の中に描画する。done は描画完了、dispose は後始末。 */
  renderMarkdown(markdown: string, el: HTMLElement): { done: Promise<unknown>; dispose: () => void };
  /** 文書の内容が変わった（保存が必要）。 */
  onChange(): void;
  onFoldChange(): void;
  /** 倍率・位置・選択が変わった（少し待ってから、まとめて 1 回）。 */
  onViewChange(): void;
  notify(message: string): void;
  /** ノードのメニューを、画面上の位置 at に開く。 */
  showNodeMenu(node: MapNode, at: { x: number; y: number }): void;
  /** 編集中の入力欄のメニューを、画面上の位置 at に開く。 */
  showEditMenu(menu: EditMenu, at: { x: number; y: number }): void;
  /** 画像や動画の埋め込みの先から、表示に使う URL を得る。見つからなければ null。 */
  resolveMedia(link: string): string | null;
  /**
   * 持ち込まれたファイルを、ノードに書く文字にして、ファイルごとに返す（画像と動画は ![[名前.png]]、ほかは [[名前.pdf]] など）。
   * 保管庫の外のファイルは、保管庫にコピーする。pasted は、クリップボードから来たかどうか（名前の付け方が変わる）。
   */
  importFiles(files: File[], pasted: boolean): Promise<string[]>;
  /**
   * Obsidian の中から運んでいる保管庫のファイル（ファイルの一覧からのドラッグなど）の、ノードに書く文字。
   * そういう物を運んでいなければ null。コピーはしない。
   */
  draggedLinks?(event: DragEvent): string[] | null;
  /** パネルを開いた・たたんだ。 */
  onPaletteToggle(open: boolean): void;
  /** 「[[」の後ろに打った文字 query に合うリンク先の候補。合う順に並べて返す。 */
  suggestLinks(query: string): LinkSuggestion[];
  /** プレゼン中に Esc が押された（終わらせてほしい）。 */
  onPresentExit?(): void;
  /** ルート（ファイル名）のタイトルが編集された。 */
  renameRoot(title: string): void;
  t(key: StringKey): string;
}

/** 「[[」で出すリンク先の候補。 */
export interface LinkSuggestion {
  /** 一覧に見せる名前。 */
  title: string;
  /** 名前の横に薄く見せる補足（フォルダなど）。無ければ空。 */
  note: string;
  /** 選んだときに「[[」から置き換える文字（[[名前]] など）。 */
  insert: string;
}

interface NodeView {
  el: HTMLElement;
  labelEl: HTMLElement;
  /** チェックつきの項目の四角。 */
  checkEl: HTMLElement;
  /** 行頭のアイコンの線画。 */
  iconEl: HTMLElement;
  /** 文字を描く要素。コード・引用・表では Markdown として描いた中身が入る。 */
  titleEl: HTMLElement;
  /** 画像と動画のサムネイルを並べる要素。 */
  mediaEl: HTMLElement;
  foldEl: HTMLElement;
  text: string | null;
  kind: NodeKind | null;
  label: string | null;
  /** 四角に描いてある状態。描いていなければ null。 */
  check: boolean | null;
  /** 線画を描いてあるアイコン。描いていなければ null。 */
  icon: string | null;
  dispose: (() => void) | null;
  x: number;
  y: number;
  w: number;
  h: number;
  placed: boolean;
}

interface Snapshot {
  root: MapNode;
  /** 字下げにタブを使うか。入れ子の行が無くなると変わるので、木と一緒に戻す。 */
  useTab: boolean;
  selectedId: number;
  picked: number[];
}

interface Suggest {
  el: HTMLElement;
  items: LinkSuggestion[];
  index: number;
  /** 「[[」の位置と、カーソルの位置（入力欄の文字の先頭から数えた文字数）。 */
  start: number;
  end: number;
}

interface Editing {
  id: number;
  kind: "title" | "block";
  field: HTMLElement;
  /** 範囲の書式を使えるか（コードブロックとルートでは使えない）。 */
  formats: boolean;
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

const SVG_NS = "http://www.w3.org/2000/svg";
/** これらを含まないタイトルは Markdown の描画を通さず、そのまま文字として表示する。 */
const MARKDOWN_CHARS = /[*_`[\]<>~=$\\!|^#&%]|:\/\/|mailto:/i;

/** 表と引用の中の、サムネイルを置く場所の目印（私用領域の文字で番号を挟む）。 */
const THUMB_MARK = /\uE000(\d+)\uE001/g;

/** クリップボードやドロップの中のファイル（種類を問わない）。フォルダは除く。 */
function carriedFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const items = Array.from(data.items).filter((item) => item.kind === "file");
  if (!items.length) return Array.from(data.files);
  const files: File[] = [];
  for (const item of items) {
    // フォルダは中身を読めないので、受け取らない
    if (item.webkitGetAsEntry()?.isDirectory) continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return files;
}
const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
const UNDO_LIMIT = 100;
const DRAG_THRESHOLD = 6;
/** ノードを押したまま、動かさずにこの時間たつと、編集に入る（長押し）。 */
const LONG_PRESS_MS = 500;
const ANIMATION_MS = 180;
/** これを超える数のノードが見えているときは、位置のアニメーションを省く。 */
const ANIMATION_NODE_LIMIT = 400;
/** 矢印キーで端まで来たときに、表示を送る幅。 */
const PAN_STEP = 24;
/** メニューのキーを離してから、contextmenu が来るのを待つ時間。来なければこちらで開く。 */
const MENU_KEY_WAIT_MS = 150;
/** メニューのキーを離したあと、遅れて来る contextmenu を見張っておく時間。 */
const MENU_KEY_WATCH_MS = 600;
/** 「[[」の候補を一度に見せる数。 */
const SUGGEST_LIMIT = 8;
/** 折りたたみ状態の保存で、ルートを表す名前（ノードの文字の並びとは重ならない）。 */
const ROOT_FOLD = "\u0000";
/**
 * 日本語入力の変換中のキーか。isComposing だけでは、変換を確定する Enter を取りこぼす環境があるので、keyCode の 229 も見る。
 */
function isImeKey(e: KeyboardEvent): boolean {
  // keyCode は非推奨だが、変換中を見分ける手がかりが、ほかに無い（Lint の警告を、わざと残している）
  return e.isComposing || e.keyCode === 229;
}

/**
 * フォーカスのある入力欄の、選んでいる範囲を text に置き換える。入力欄の「元に戻す」に残る。できなければ false。
 */
function execInsert(doc: Document, text: string): boolean {
  // execCommand は非推奨だが、入力欄の「元に戻す」に残して書き換える API が、ほかに無い（Lint の警告を、わざと残している）
  return doc.execCommand("insertText", false, text);
}

/** フォーカスのある入力欄の、選んでいる範囲を消す。入力欄の「元に戻す」に残る。できなければ false。 */
function execDelete(doc: Document): boolean {
  // execCommand は非推奨だが、入力欄の「元に戻す」に残して書き換える API が、ほかに無い（Lint の警告を、わざと残している）
  return doc.execCommand("delete");
}

/** 右下のメッセージが、出てから消え始めるまでの時間と、フェードアウトの時間（styles.css の .hmm-toast.is-leaving と合わせる）。 */
const MESSAGE_MS = 5000;
const MESSAGE_FADE_MS = 400;
/** 検索のキーワードの色づけ（CSS Custom Highlight API）の名前。 */
const SEARCH_HIGHLIGHT = "hmm-search";

/** チェックの四角（lucide の square と square-check の形）。色は CSS で付ける。 */
const CHECK_SVG =
  '<svg class="hmm-check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/>' +
  '<path class="hmm-check-mark" d="m8 12 3 3 5-6"/></svg>';

/** 縦に長いコード・引用・表の開閉の印（下向きの山形。開いているときは CSS で上向きにする）。 */
/** バレットの丸。CSS の角丸の四角は、大きさが画素の端数になると楕円になるので、SVG の円で描く。 */
const DOT_SVG = '<svg class="hmm-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5"/></svg>';

const MORE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
  'stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

/**
 * 最後にコピー・カットした文字と、その時の木。同じ文字を貼り付けるときは、読み直さずにこの木を使う
 * （離れた場所から選んだノードが、文字にすると親子に読める並びになることがあるため）。
 */
let lastCopy: { text: string; nodes: MapNode[] } | null = null;

const sameText = (a: string, b: string): boolean => a.replace(/\r\n?/g, "\n") === b.replace(/\r\n?/g, "\n");

export class MindMapCanvas {
  readonly root: HTMLElement;
  private world: HTMLElement;
  private svg: SVGSVGElement;
  private doc: MapDoc;
  private nodes = new Map<number, MapNode>();
  private views = new Map<number, NodeView>();
  private edges = new Map<number, SVGPathElement>();
  private pos = new Map<number, Placed>();
  /** 最後に選んだノード。キーの操作の相手になる。 */
  private selectedId: number;
  /** 複数選んでいる間だけ持つ、選んだ順の並び（末尾が selectedId）。1 つだけ選んでいるときは空。 */
  private picked: number[] = [];

  private tx = 0;
  private ty = 0;
  private scale = 1;

  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private editing: Editing | null = null;
  /** プレゼン中。見るだけで、ファイルを変える操作は受け付けない。 */
  private presenting = false;
  /** エクスポートの絵を作っている間。選択の見た目を外す。 */
  private exporting = false;
  /** エクスポートしている枝の先頭。その線は、親からの曲線を除いて下線だけにする。 */
  private exportTop: number | null = null;
  /** 右下のメッセージの入れ物。最初に出すときに作る。 */
  private toasts: HTMLElement | null = null;
  /** 今出ている、時間で消えるメッセージ（文 → 箱）。同じ文を重ねないために覚えておく。 */
  private timedMessages = new Map<string, MapMessage & { el: HTMLElement }>();
  /** タイトル入力中の新規ノード。確定するまではファイルに書き出さない。 */
  private draft: { id: number; snapshot: Snapshot } | null = null;
  private press: Press | null = null;
  /** メニューのキー（アプリケーションキー、Shift+F10）を押してから、メニューを 1 回開くまでの見張り。 */
  private menuKey: { opened: boolean; stop: () => void } | null = null;
  /** 「[[」の候補の一覧。出ていなければ null。 */
  private suggest: Suggest | null = null;
  /** 全体を見せている、縦に長いコード・引用・表。開いている間だけ覚える。 */
  private expanded = new Set<number>();
  private palette: Palette;
  private search: SearchBar;
  private viewer: MediaViewer;
  /** 検索に一致したノード。文書の順。 */
  private hits: number[] = [];
  /** 次のレイアウトで、画面の中央に置くノード。 */
  private centerId: number | null = null;
  /** 外のファイルを運んでいる間の、落とす先のノード。 */
  private fileDropId: number | null = null;
  /** 中央に置いたノードを、しばらく中央に保つ（開いた先のサムネイルが読み込まれて、大きさが変わるため）。 */
  private centerKeep: { id: number; until: number } | null = null;
  /** 編集中の入力欄のメニューを開いている間の、入力欄の範囲。この間は、フォーカスが外れても確定しない。 */
  private editHold: { start: number; end: number } | null = null;

  private pending = 0;
  private needsFit = true;
  private fitDeadline = 0;
  /** 読み込んだあとの最初のレイアウトで当てる、前回の表示の状態。 */
  private pendingView: ViewState | null = null;
  /** 外側に知らせてある表示の状態。null は、開いた直後でまだ基準が無い。 */
  private viewKey: string | null = null;
  private viewTimer = 0;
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

    this.palette = new Palette(
      this.root,
      {
        t: (key) => this.host.t(key),
        onTool: (tool) => this.useTool(tool),
        onIcon: (id) => this.toggleNodeIcon(id),
        onToggle: (open) => this.host.onPaletteToggle(open),
      },
      options.paletteOpen,
    );

    this.viewer = new MediaViewer(doc, {
      t: (key) => this.host.t(key),
      onSwitch: (item) => {
        const node = this.nodes.get(item.nodeId);
        if (node) this.jumpTo(node);
      },
      onClose: () => this.focus(),
    });
    this.search = new SearchBar(this.root, {
      t: (key) => this.host.t(key),
      onQuery: () => this.runSearch(0),
      onStep: (dir) => this.runSearch(dir),
      onClose: () => this.closeSearch(),
      onKey: (e) => this.searchKey(e),
    });

    this.listen("keydown", (e) => {
      if (this.handleKey(e)) e.stopPropagation();
    });
    this.listen("pointerdown", (e) => this.onPointerDown(e));
    this.listen("pointermove", (e) => this.onPointerMove(e));
    this.listen("pointerup", (e) => this.onPointerUp(e));
    this.listen("pointercancel", () => this.cancelPress());
    this.listen("contextmenu", (e) => this.onContextMenu(e));
    this.listen("copy", (e) => this.onCopy(e, false));
    this.listen("cut", (e) => this.onCopy(e, true));
    this.listen("paste", (e) => this.onPaste(e));
    this.listen("dragover", (e) => this.onFileDrag(e));
    this.listen("dragleave", (e) => {
      if (!this.root.contains(e.relatedTarget as Node | null)) this.setFileDrop(null);
    });
    this.listen("drop", (e) => this.onFileDrop(e));
    this.listen("wheel", (e) => this.onWheel(e), { passive: false });
    // プレゼン中は、リンクを開かせない（CSS でもリンクを押せなくしている。これは念のため）
    const blockLink = (e: MouseEvent) => {
      if (!this.presenting || !(e.target as HTMLElement).closest?.(".hmm-node a")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    this.listen("click", blockLink, { capture: true });
    this.listen("auxclick", blockLink, { capture: true });
  }

  // ------------------------------------------------------------------ 公開 API

  /**
   * Markdown を読み込む。reset が false のときは、同じファイルが外部で書き換えられた場合の再読み込みとして、
   * 選択・折りたたみ・表示位置をできるだけ保つ。
   */
  load(
    text: string,
    rootTitle: string,
    opts: { reset?: boolean; folded?: string[]; view?: ViewState } = {},
  ): void {
    const reset = opts.reset ?? true;
    // 入力中の内容は、再読み込み後に同じノードで続けられるよう退避する
    const resume = !reset && this.editing ? this.captureEditing() : null;
    this.endEditing(false);
    this.cancelPress();
    this.viewer.close(false);

    const next = parseMarkdown(text, rootTitle);
    if (reset) {
      const folded = new Set(opts.folded ?? []);
      if (folded.size) {
        walk(next.root, (n) => {
          if (n.children.length && folded.has(foldKey(n))) n.collapsed = true;
        });
      }
      this.needsFit = true;
      this.fitDeadline = this.now() + 600;
      // 前のファイルの状態を、新しいファイルのものとして知らせない
      this.win.clearTimeout(this.viewTimer);
      this.viewTimer = 0;
      this.viewKey = null;
      this.pendingView = opts.view ?? null;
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
    if (reset) this.picked = [];
    if (reset || !this.nodes.has(this.selectedId)) this.selectedId = next.root.id;
    if (reset && this.pendingView) {
      // 前回選んでいたノード。折りたたみの中にあれば、いちばん上の折りたたんだ先祖にする
      let node = this.nodeAt(this.pendingView.selected) ?? next.root;
      for (let n = node.parent; n; n = n.parent) if (n.collapsed) node = n;
      this.selectedId = node.id;
    }
    this.refresh();

    if (resume) {
      const node = this.nodeAt(resume.path);
      if (node && (resume.kind === "block") === isBlock(node)) this.startEdit(node, resume.kind, resume.text, true);
    }
  }

  getText(): string {
    // 入力中の新しいノードは、確定するまでファイルに書き出さない
    if (this.draft) return serializeMarkdown({ ...this.doc, root: this.draft.snapshot.root });
    return serializeMarkdown(this.doc);
  }

  setRootTitle(title: string): void {
    this.doc.root.text = title;
    this.refresh();
  }

  setOptions(options: CanvasOptions): void {
    this.options = options;
    if (this.palette.isOpen !== options.paletteOpen) this.palette.setOpen(options.paletteOpen, false);
    this.applyOptions();
    this.scheduleLayout();
  }

  getFoldedPaths(): string[] {
    const paths: string[] = [];
    walk(this.doc.root, (n) => {
      if (n.collapsed && n.children.length) paths.push(foldKey(n));
    });
    return paths;
  }

  /** 今の倍率・位置・選択。画面に出ていないときは null。 */
  getViewState(): ViewState | null {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    if (!width || !height || this.needsFit) return null;
    const tx = this.panAnimation?.toX ?? this.tx;
    const ty = this.panAnimation?.toY ?? this.ty;
    return {
      scale: Math.round(this.scale * 1000) / 1000,
      x: Math.round(((width / 2 - tx) / this.scale) * 10) / 10,
      y: Math.round(((height / 2 - ty) / this.scale) * 10) / 10,
      selected: this.pathOf(this.selected),
    };
  }

  /** 待っている表示の状態の知らせを、今すぐ行う（閉じる前、別のファイルに切り替わる前）。 */
  flushView(): void {
    if (!this.viewTimer) return;
    this.win.clearTimeout(this.viewTimer);
    this.viewTimer = 0;
    this.host.onViewChange();
  }

  /** 表示の状態が、前に知らせたものから変わっていれば、少し待ってから外側に知らせる。 */
  private noteView(): void {
    if (this.viewKey === null || this.destroyed) return;
    const key = this.currentViewKey();
    if (key === this.viewKey) return;
    this.viewKey = key;
    this.win.clearTimeout(this.viewTimer);
    this.viewTimer = this.win.setTimeout(() => {
      this.viewTimer = 0;
      this.host.onViewChange();
    }, VIEW_NOTIFY_MS);
  }

  private currentViewKey(): string {
    return `${this.scale}|${this.tx}|${this.ty}|${this.selectedId}`;
  }

  get selected(): MapNode {
    return this.nodes.get(this.selectedId) ?? this.doc.root;
  }

  get isPresenting(): boolean {
    return this.presenting;
  }

  /**
   * プレゼンモードに入る・終える。プレゼン中は、選択の移動・開閉・スクロール・ズーム・検索・画像と動画のモーダルだけが働く。
   * 入るときは、編集を確定し、複数の選択を 1 つに戻す。倍率・位置・選択・開閉は変えない。
   */
  setPresenting(on: boolean): void {
    if (this.presenting === on || this.destroyed) return;
    if (on) {
      this.endEditing(true);
      this.cancelPress();
      this.menuKey?.stop();
      this.clearPicked();
      this.setFileDrop(null);
    }
    this.presenting = on;
    this.root.classList.toggle("is-presenting", on);
    this.refresh();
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

  /** そのノードだけを選ぶ。 */
  select(node: MapNode, reveal = false): void {
    this.setSelection([node.id]);
    if (reveal) {
      this.revealId = node.id;
      this.scheduleLayout();
    }
  }

  addChild(parent: MapNode = this.selected): void {
    if (isBlock(parent)) {
      return;
    }
    this.insertNew((root) => ops.insertChild(root, parent), parent);
  }

  addSibling(node: MapNode = this.selected, before = false): void {
    if (!node.parent) {
      this.addChild(node);
      return;
    }
    this.insertNew((root) => ops.insertSibling(root, node, before), node.parent);
  }

  /** 編集に入る。コード・引用・表は複数行の入力欄、ほかは 1 行の入力欄。 */
  edit(node: MapNode = this.selected, initial?: string): void {
    this.startEdit(node, isBlock(node) ? "block" : "title", initial);
  }

  deleteNode(node: MapNode = this.selected): void {
    this.endEditing(true);
    const current = this.nodes.get(node.id);
    if (current) this.removeNodes([current]);
  }

  /** 選んでいるノードを全部、子ごと削除する。 */
  deleteSelection(): void {
    this.endEditing(true);
    this.removeNodes(this.selection());
  }

  /**
   * 選んでいるノード（複数なら全部）の文字全体の、太字・斜体・ハイライトを切り替える。
   * 全部がその書式なら外し、そうでなければ付いていないノードに付ける。ルート、コード・引用・表、文字の無いノードは変えない。
   */
  toggleFormat(mark: Mark): void {
    this.endEditing(true);
    const picked = this.picked.length > 1 ? this.picked.map((id) => this.nodes.get(id)) : [this.selected];
    const list = picked.filter((n): n is MapNode => !!n && !!n.parent && !isBlock(n) && n.text.trim() !== "");
    if (!list.length) return;
    const all = list.every((n) => hasMark(n.text, mark));
    this.mutate(() => {
      for (const n of list) if (all || !hasMark(n.text, mark)) n.text = toggleMark(n.text, mark);
    });
  }

  /** 書式とアイコンの相手。選んでいるノード（複数なら全部）のうち、ルートと、コード・引用・表を除いたもの。 */
  private markable(): MapNode[] {
    const picked = this.picked.length > 1 ? this.picked.map((id) => this.nodes.get(id)) : [this.selected];
    return picked.filter((n): n is MapNode => !!n && !!n.parent && !isBlock(n));
  }

  /**
   * 選んでいるノード（複数なら全部）の行頭のアイコンを切り替える。
   * 全部に同じアイコンが付いていれば外し、そうでなければ全部をそのアイコンにする。ルート、コード・引用・表は変えない。
   * 編集中は、確定してから付ける。
   */
  toggleNodeIcon(id: string): void {
    const editingId = this.editing?.id ?? null;
    this.endEditing(true);
    // 新しいノードを空のまま確定して消えたときは、何もしない
    if (editingId !== null && !this.nodes.has(editingId)) return;
    const list = this.markable();
    if (!list.length) return;
    const all = list.every((n) => hasIcon(n.text, id));
    this.mutate(() => {
      for (const n of list) if (all || !hasIcon(n.text, id)) n.text = toggleIcon(n.text, id);
    });
  }

  /** パネルの道具。書式は、編集中なら選んでいる範囲、そうでなければ文字全体。 */
  private useTool(tool: PaletteTool): void {
    if (this.editing) this.formatRange(tool);
    else this.toggleFormat(tool);
  }

  /** 選んでいるノードに付いているアイコンと書式を、パネルに映す。 */
  private updatePalette(): void {
    const list = this.markable();
    const icon = list.length ? (splitIcon(list[0].text).icon?.id ?? null) : null;
    const marks: PaletteTool[] = [];
    for (const mark of ["bold", "italic", "highlight"] as const) {
      if (list.length && list.every((n) => hasMark(n.text, mark))) marks.push(mark);
    }
    this.palette.update({ icon: icon && list.every((n) => hasIcon(n.text, icon)) ? icon : null, marks });
  }

  /** 選んでいるノード。複数選んでいるときは、ほかの選んだノードの子孫を除いて、文書の順に並べる。 */
  selection(): MapNode[] {
    if (this.picked.length < 2) return [this.selected];
    const ids = new Set(this.picked);
    const out: MapNode[] = [];
    const visit = (node: MapNode) => {
      if (ids.has(node.id)) out.push(node);
      else for (const c of node.children) visit(c);
    };
    visit(this.doc.root);
    return out;
  }

  /** クリップボードに入れる文字。選んでいるノードを子ごと Markdown にする。ルートを選んでいるときは全部のノード。 */
  copyText(nodes: MapNode[] = this.selection()): string {
    const list = nodes.length === 1 && !nodes[0].parent ? nodes[0].children : nodes;
    const text = list.length ? serializeNodes(this.doc, list) : "";
    if (text) lastCopy = { text, nodes: list.map(cloneTree) };
    return text;
  }

  /** 選んでいるノードをコピーして取り除き、クリップボードに入れる文字を返す。ルートは切り取れない（空の文字を返す）。 */
  cutText(nodes: MapNode[] = this.selection()): string {
    this.endEditing(true);
    const list = nodes.map((n) => this.nodes.get(n.id)).filter((n): n is MapNode => !!n);
    if (!list.length || list.some((n) => !n.parent)) return "";
    const text = this.copyText(list);
    if (text) this.removeNodes(list);
    return text;
  }

  /** クリップボードの文字を、ノードの子の末尾に貼り付ける。結果は、右半分に落としたときと同じ。 */
  pasteText(text: string, node: MapNode = this.selected): void {
    this.endEditing(true);
    const target = this.nodes.get(node.id);
    if (!target || !text.trim()) return;
    if (isBlock(target)) {
      return;
    }
    // このマップでコピーした物は、コピーした時の木のまま貼る
    const nodes = lastCopy && sameText(lastCopy.text, text) ? lastCopy.nodes : parseClipboard(text);
    if (!nodes.length) return;
    // 置けない物（子の見出しを持つ見出しに貼るコード・引用・表）があれば、何も貼らない。知らせもしない
    this.mutate(() => {
      if (!ops.pasteNodes(this.doc.root, target, nodes)) return false;
      target.collapsed = false;
      this.selectedId = target.id;
      return true;
    });
    this.revealId = this.selectedId;
  }

  /** チェックを切り替える。チェックの無いバレット・番号は、未チェックのチェックつきにする。 */
  toggleCheck(node: MapNode = this.selected): void {
    this.endEditing(true);
    const current = this.nodes.get(node.id);
    if (!current || !current.parent || !isListItem(current)) return;
    this.mutate(() => ops.toggleCheck(current));
  }

  /** 縦に長いコード・引用・表（最大の高さを超える物）かどうか。 */
  private isLong(node: MapNode): boolean {
    return isBlock(node) && this.views.get(node.id)?.el.classList.contains("is-long") === true;
  }

  /** 開いているか。子のあるノードは折りたたんでいないとき、縦に長いコード・引用・表は全体を見せているとき。 */
  private isOpen(node: MapNode): boolean {
    if (node.children.length) return !node.collapsed;
    return this.isLong(node) && this.expanded.has(node.id);
  }

  /**
   * 開閉を切り替える。子のあるノードは折りたたみ、縦に長いコード・引用・表は、全体を見せるか最大の高さで切るか。
   * コード・引用・表の開閉は、開いている間だけ覚える（ファイルにもプラグインのデータにも残さない）。
   */
  toggleFold(node: MapNode = this.selected): void {
    if (!node.children.length) {
      if (!this.isLong(node)) return;
      this.endEditing(true);
      if (!this.expanded.delete(node.id)) this.expanded.add(node.id);
      this.refresh();
      this.revealId = node.id;
      return;
    }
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
    if (this.presenting) return;
    this.endEditing(true);
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.redoStack.push(this.snapshot());
    this.restore(snap);
    this.host.onChange();
  }

  redo(): void {
    if (this.presenting) return;
    this.endEditing(true);
    const snap = this.redoStack.pop();
    if (!snap) return;
    this.undoStack.push(this.snapshot());
    this.restore(snap);
    this.host.onChange();
  }

  /**
   * ノードを別の位置へ移す。zone は target に対して「前」「後ろ」「子の末尾」。
   * 置けないときは何もしない。notify は、そのときに知らせるかどうか（ドラッグでは知らせない。キーでの移動は知らせる）。
   */
  moveNode(node: MapNode, target: MapNode, zone: ops.Zone, notify = false): boolean {
    if (!node.parent || isAncestorOrSelf(node, target)) return false;
    if (zone !== "child" && !target.parent) return false;
    if (zone === "child" && isBlock(target)) {
      return false;
    }
    if (this.isSamePlace(node, target, zone)) return false;
    const done = this.mutate(() => {
      if (!ops.moveNode(this.doc.root, node, target, zone)) return false;
      if (zone === "child") target.collapsed = false;
      return true;
    });
    if (!done && notify) this.host.notify(this.host.t("cannotPlace"));
    return done;
  }

  /** 複数のノードを、文書の順のまま同じ場所へ移す。1 回の「元に戻す」で戻る。 */
  private moveNodes(nodes: MapNode[], target: MapNode, zone: ops.Zone): boolean {
    if (nodes.length === 1) return this.moveNode(nodes[0], target, zone);
    if (nodes.some((n) => !n.parent || isAncestorOrSelf(n, target))) return false;
    if (zone !== "child" && !target.parent) return false;
    if (zone === "child" && isBlock(target)) {
      return false;
    }
    const before = serializeMarkdown(this.doc);
    const done = this.mutate(() => {
      for (const node of nodes) {
        if (!ops.moveNode(this.doc.root, node, target, zone)) return false;
      }
      if (zone === "child") target.collapsed = false;
      // 動かしても同じ並びになるときは、変更として残さない
      return serializeMarkdown(this.doc) !== before;
    });
    return done;
  }

  /** 動かしても場所が変わらない移動かどうか。 */
  private isSamePlace(node: MapNode, target: MapNode, zone: ops.Zone): boolean {
    if (zone === "child") return target.children[target.children.length - 1] === node;
    if (node.parent !== target.parent) return false;
    const sibs = node.parent!.children;
    const i = sibs.indexOf(node);
    return sibs[i + (zone === "before" ? 1 : -1)] === target;
  }

  /**
   * キー操作を処理する。処理した場合は true を返す。
   * Obsidian のスコープと DOM のリスナーの両方から呼ばれても二重に処理しない。
   */
  handleKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || this.destroyed) return false;
    const target = e.target as HTMLElement | null;
    // 画像や動画のモーダルを開いている間は、マップのキー操作は働かせない
    if (this.viewer.isOpen) return this.viewer.handleKey(e);
    if (this.searchKey(e)) return true;
    // 編集中に効くのは、範囲の書式のキーだけ
    if (this.editing) return target === this.editing.field && this.formatKey(e);
    if (target && target !== this.root && target !== target.ownerDocument.body) {
      if (!this.root.contains(target)) return false;
      if (target.closest("input, textarea, select, [contenteditable]")) return false;
    }
    if (this.presenting) return this.presentKey(e);
    if (this.formatKey(e)) return true;
    const mod = e.ctrlKey || e.metaKey;
    const plain = !mod && !e.altKey && !e.shiftKey;
    const alt = e.altKey && !mod && !e.shiftKey;
    const node = this.selected;
    const line = !isBlock(node);
    const composing = isImeKey(e) || e.key === "Process";
    const menuKey = (e.key === "ContextMenu" && plain) || (e.key === "F10" && e.shiftKey && !mod && !e.altKey);
    if (menuKey) {
      // 押しっぱなしの繰り返しでは何もしない。メニューは、キーを離したときに 1 回だけ開く
      if (!e.repeat) this.watchMenuKey();
      e.preventDefault();
      return true;
    }

    if (composing) {
      // 日本語入力で打ち始めた。欄を空にしてフォーカスだけ移し、変換中の文字は欄に受け取らせる
      if (mod || e.altKey || !line || !node.parent) return false;
      this.clearPicked();
      this.edit(node, "");
      return true;
    }

    let handled = true;
    // 複数選んでいるときに、選択をそのままにするキー。ほかのキーは、最後に選んだ 1 つに戻す
    let keep = false;
    const shiftOnly = e.shiftKey && !mod && !e.altKey;
    if (e.key === "Tab" && plain) this.addChild(node);
    else if (e.key === "Insert" && plain) this.addChild(node);
    else if (e.key === "Enter" && plain) this.addSibling(node);
    else if (e.key === "Enter" && e.shiftKey && !mod && !e.altKey) this.addSibling(node, true);
    else if (e.key === "Enter" && alt) this.edit(node);
    else if (e.key === "F2" && plain) this.edit(node);
    else if (e.key === " " && plain) this.toggleFold(node);
    else if (e.key === "Delete" && plain) {
      keep = true;
      this.removeNodes(this.selection());
    } else if (e.key === "Escape" && plain && this.picked.length) this.clearPicked();
    else if (e.key === "Escape" && plain && this.search.isOpen) this.closeSearch();
    else if (e.key === "Backspace" && plain) {
      // 開いていれば閉じる。閉じていれば（子がいなければ）親へ移る
      if (this.isOpen(node)) this.toggleFold(node);
      else if (node.parent) this.navigate("Left");
    } else if (e.key.startsWith("Arrow") && plain) this.navigate(e.key.slice(5) as Direction);
    else if (e.key.startsWith("Arrow") && shiftOnly) {
      // Shift+↑↓ は選択を広げる。Shift+←→ は何もしない
      keep = true;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") this.extend(e.key === "ArrowUp");
    }
    else if (e.key.startsWith("Arrow") && mod && !e.altKey && !e.shiftKey) this.shift(e.key.slice(5) as Direction);
    else if (e.key === "Home" && mod && !e.altKey && !e.shiftKey) this.select(this.doc.root, true);
    else if (e.key === "End" && mod && !e.altKey && !e.shiftKey) this.select(this.lastVisible(), true);
    else if ((e.key === "Home" || e.key === "End") && plain) {
      // 同じ親の兄弟の中で、いちばん上・いちばん下へ
      const sibs = node.parent?.children;
      if (sibs) this.select(sibs[e.key === "Home" ? 0 : sibs.length - 1], true);
    } else if (e.key.toLowerCase() === "l" && mod && !e.altKey && !e.shiftKey) this.toggleCheck(node);
    else if (e.key.toLowerCase() === "z" && mod && !e.altKey) {
      keep = true;
      e.shiftKey ? this.redo() : this.undo();
    } else if (e.key.toLowerCase() === "y" && mod && !e.altKey && !e.shiftKey) {
      keep = true;
      this.redo();
    }
    else if (e.key.length === 1 && !mod && !e.altKey && line && node.parent) {
      // 選んだまま打ち始めたら、記号は残し、中身を打った文字に置き換えて編集に入る
      this.edit(node, e.key);
    } else handled = false;

    if (handled) e.preventDefault();
    if (handled && !keep) this.clearPicked();
    return handled;
  }

  /**
   * プレゼン中のキー。選択の移動と開閉だけが働く。
   * 編集のキー（足す、消す、動かす、書式、元に戻す、メニュー）は、何もせずに止める（Obsidian の同じキーにも渡さない）。
   */
  private presentKey(e: KeyboardEvent): boolean {
    const mod = e.ctrlKey || e.metaKey;
    const plain = !mod && !e.altKey && !e.shiftKey;
    const modOnly = mod && !e.altKey && !e.shiftKey;
    const node = this.selected;
    const key = e.key.toLowerCase();
    let handled = true;
    if (isImeKey(e) || e.key === "Process") return false;
    if (e.key === " " && plain) this.toggleFold(node);
    else if (e.key === "Escape" && plain) {
      if (this.search.isOpen) this.closeSearch();
      else this.host.onPresentExit?.();
    } else if (e.key === "Backspace" && plain) {
      if (this.isOpen(node)) this.toggleFold(node);
      else if (node.parent) this.navigate("Left");
    } else if (e.key.startsWith("Arrow") && plain) this.navigate(e.key.slice(5) as Direction);
    else if (e.key === "Home" && modOnly) this.select(this.doc.root, true);
    else if (e.key === "End" && modOnly) this.select(this.lastVisible(), true);
    else if ((e.key === "Home" || e.key === "End") && plain) {
      const sibs = node.parent?.children;
      if (sibs) this.select(sibs[e.key === "Home" ? 0 : sibs.length - 1], true);
    } else if (
      // 止めるだけのキー
      ["Tab", "Insert", "Enter", "F2", "Delete", "ContextMenu"].includes(e.key) ||
      (e.key === "F10" && e.shiftKey) ||
      e.key.startsWith("Arrow") ||
      (mod && !e.altKey && ["l", "z", "y", "b", "i"].includes(key))
    ) {
      // 何もしない
    } else handled = false;
    if (handled) e.preventDefault();
    return handled;
  }

  // ------------------------------------------------------------------ 画像と動画

  /** ノードの文字の中の、表示できる画像と動画。ルートと、コード・引用・表は対象にしない。 */
  private mediaOf(node: MapNode): { rest: string; items: { url: string; kind: MediaKind; name: string }[] } {
    if (!node.parent || node.kind === "code") return { rest: node.text, items: [] };
    const items: { url: string; kind: MediaKind; name: string }[] = [];
    if (isBlock(node)) {
      // 表と引用は、埋め込みを書いた場所に目印を置き、外側が描いたあとでサムネイルに差し替える
      const rest = mapProseLines(node.text, (line) => {
        let out = "";
        let at = 0;
        for (const ref of findMedia(line)) {
          const url = this.host.resolveMedia(ref.link);
          if (!url) continue;
          out += line.slice(at, ref.start) + "\uE000" + items.length + "\uE001";
          items.push({ url, kind: ref.kind, name: mediaName(ref.link) });
          at = ref.end;
        }
        return out + line.slice(at);
      });
      return { rest, items };
    }
    const rest = splitIcon(node.text).rest;
    // 見つからないファイルは、埋め込みとして扱わず、文字のまま描く
    const refs = findMedia(rest).filter((ref) => {
      const url = this.host.resolveMedia(ref.link);
      if (url) items.push({ url, kind: ref.kind, name: mediaName(ref.link) });
      return !!url;
    });
    return { rest: stripMedia(rest, refs), items };
  }

  /** サムネイルを描く。動画と gif は動かさず、▶ を重ねる。 */
  private drawMedia(el: HTMLElement, items: { url: string; kind: MediaKind; name: string }[]): void {
    el.textContent = "";
    items.forEach((item, i) => el.appendChild(this.makeThumb(item, i)));
  }

  /** 表と引用の中の目印を、サムネイルに差し替える。 */
  private placeThumbs(el: HTMLElement, items: { url: string; kind: MediaKind; name: string }[]): void {
    const doc = this.root.ownerDocument;
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if ((n.nodeValue ?? "").includes("\uE000")) texts.push(n as Text);
    }
    for (const text of texts) {
      const value = text.nodeValue ?? "";
      const parts = doc.createDocumentFragment();
      let at = 0;
      for (const m of value.matchAll(THUMB_MARK)) {
        const item = items[Number(m[1])];
        if (!item) continue;
        parts.append(value.slice(at, m.index), this.makeThumb(item, Number(m[1])));
        at = m.index + m[0].length;
      }
      parts.append(value.slice(at));
      text.replaceWith(parts);
    }
  }

  private makeThumb(item: { url: string; kind: MediaKind; name: string }, i: number): HTMLElement {
    const doc = this.root.ownerDocument;
    const thumb = doc.createElement("div");
    thumb.className = "hmm-thumb";
    thumb.dataset.kind = item.kind;
    thumb.dataset.index = String(i);
    thumb.setAttribute("aria-label", item.name);
    if (item.kind === "video") {
      const video = doc.createElement("video");
      video.muted = true;
      video.preload = "metadata";
      video.playsInline = true;
      // 最初のコマを見せる
      video.src = item.url + (item.url.includes("#") ? "" : "#t=0.1");
      thumb.appendChild(video);
    } else {
      const img = doc.createElement("img");
      img.alt = item.name;
      img.draggable = false;
      if (item.kind === "motion") {
        // gif は、読み込んだら 1 コマ目をキャンバスに写して、動かないサムネイルにする
        img.addEventListener("load", () => {
          const canvas = doc.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const context = canvas.getContext("2d");
          if (!context || !canvas.width || !canvas.height) return;
          try {
            context.drawImage(img, 0, 0);
          } catch {
            return;
          }
          img.replaceWith(canvas);
        });
      }
      img.src = item.url;
      thumb.appendChild(img);
    }
    if (item.kind !== "image") {
      const play = doc.createElement("span");
      play.className = "hmm-thumb-play";
      setSvg(play, lineIcon(TOOL_SVG.play));
      thumb.appendChild(play);
    }
    return thumb;
  }

  /**
   * 持ち込まれたファイルを、ノードの子の末尾に、そのファイルを指す 1 行だけのノードとして足す（1 ファイル 1 ノード）。
   * 画像と動画は埋め込み、ほかはリンクになる（文字を作るのは外側）。
   * 相手がコード・引用・表のときは、何もしない（ファイルもコピーしない）。
   */
  async addFiles(files: File[], node: MapNode = this.selected, pasted = false): Promise<void> {
    const target = this.nodes.get(node.id);
    if (!files.length || !target || isBlock(target)) return;
    this.addLinks(await this.host.importFiles(files, pasted), target);
  }

  /** ファイルを指す文字（埋め込みやリンク）を、ノードの子の末尾に、1 つずつのノードとして足す。相手がコード・引用・表のときは、何もしない。 */
  addLinks(texts: string[], node: MapNode = this.selected): void {
    const target = this.nodes.get(node.id);
    if (this.destroyed || !texts.length || !target || isBlock(target)) return;
    this.clearPicked();
    this.pasteText(texts.join("\n"), target);
  }

  /** 編集中の入力欄の、カーソルの位置に、持ち込まれたファイルの埋め込みやリンクの文字を入れる。ルート（ファイル名）には入れない。 */
  private async insertFiles(files: File[], pasted: boolean): Promise<void> {
    const ed = this.editing;
    if (!ed || !files.length || !this.nodes.get(ed.id)?.parent) return;
    const texts = await this.host.importFiles(files, pasted);
    if (this.editing === ed) this.insertLinks(texts);
  }

  /** 編集中の入力欄の、カーソルの位置に、ファイルを指す文字を、空白で区切って入れる。ルート（ファイル名）には入れない。 */
  private insertLinks(texts: string[]): void {
    const ed = this.editing;
    if (ed && texts.length && this.nodes.get(ed.id)?.parent) this.insertText(texts.join(" "));
  }

  /** 編集中の入力欄の、カーソルの位置に文字を入れる。1 行の入力欄では、改行を空白にする。 */
  private insertText(text: string): void {
    const ed = this.editing;
    if (!ed || !text) return;
    const hold = this.editHold;
    if (ed.field.ownerDocument.activeElement !== ed.field) ed.field.focus({ preventScroll: true });
    if (hold) this.setFieldRange(hold.start, hold.end);
    execInsert(ed.field.ownerDocument, ed.kind === "title" ? text.replace(/\s*[\r\n]+\s*/g, " ") : text);
    const now = this.fieldRange();
    if (this.editHold && now) this.editHold = { start: now.start, end: now.end };
  }

  /** マップ全体の画像と動画。文書の順（折りたたみの中も含む）。 */
  private allMedia(): ViewerItem[] {
    const all: ViewerItem[] = [];
    walk(this.doc.root, (n) => {
      for (const item of this.mediaOf(n).items) all.push({ ...item, nodeId: n.id });
    });
    return all;
  }

  /** ノードの index 番目の画像や動画を、モーダルで開く。 */
  openViewer(node: MapNode, index = 0): void {
    this.endEditing(true);
    const all = this.allMedia();
    const first = all.findIndex((item) => item.nodeId === node.id);
    if (first < 0) return;
    this.viewer.open(all, first + index);
  }

  // ------------------------------------------------------------------ エクスポート

  /**
   * マップの右下に、短いメッセージを出す（経過、結果、失敗の知らせ）。フェードインで出て、フェードアウトで消える。
   * ms が 0 より大きければ、その時間で消え始める。0 なら、hide を呼ぶまで出したままにする。クリックでも消える。
   * 返した物の set で、その場で文を入れ替えられる（経過を結果に変える）。
   * 時間で消える同じ文の箱が出ていれば、重ねずに、その箱の消えるまでの時間を数え直す。
   */
  showMessage(message: string, ms = MESSAGE_MS): MapMessage {
    const same = ms > 0 ? this.timedMessages.get(message) : undefined;
    if (same?.el.isConnected) {
      same.set(message, ms);
      return same;
    }
    const doc = this.root.ownerDocument;
    if (!this.toasts) {
      this.toasts = doc.createElement("div");
      this.toasts.className = "hmm-toasts";
      this.toasts.setAttribute("aria-live", "polite");
      shield(this.toasts, true);
      this.root.appendChild(this.toasts);
    }
    const el = doc.createElement("div");
    el.className = "hmm-toast";
    let timer = 0;
    let leaving = false;
    /** 時間で消える箱として覚えている文。 */
    let timed: string | null = null;
    const forget = () => {
      if (timed !== null && this.timedMessages.get(timed) === handle) this.timedMessages.delete(timed);
      timed = null;
    };
    const hide = () => {
      if (leaving) return;
      leaving = true;
      forget();
      this.win.clearTimeout(timer);
      // フェードするかどうかは、設定「アニメーション」で決める（消すときの設定を見る。OS の設定は見ない）
      if (!this.options.animate) {
        el.remove();
        return;
      }
      el.classList.add("is-fading", "is-leaving");
      // フェードアウトが終わってから外す
      this.win.setTimeout(() => el.remove(), MESSAGE_FADE_MS);
    };
    const set = (text: string, time = MESSAGE_MS) => {
      if (leaving) return;
      // 同じ文の箱がほかに出ていれば、そちらの時間を数え直して、この箱は消す
      const other = time > 0 ? this.timedMessages.get(text) : undefined;
      if (other && other !== handle && other.el.isConnected) {
        other.set(text, time);
        return hide();
      }
      if (el.textContent !== text) el.textContent = text;
      forget();
      this.win.clearTimeout(timer);
      if (time > 0) {
        timed = text;
        this.timedMessages.set(text, handle);
        timer = this.win.setTimeout(hide, time);
      }
    };
    const handle = { set, hide, el };
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      hide();
    });
    set(message, ms);
    if (this.options.animate) {
      // 透明で置いてから、次の描画で不透明にする（フェードイン）
      el.classList.add("is-fading");
      this.toasts.appendChild(el);
      this.win.requestAnimationFrame(() => this.win.requestAnimationFrame(() => el.classList.add("is-shown")));
    } else {
      // 設定「アニメーション」がオフのときは、フェードせずに、その場で出す
      el.classList.add("is-shown");
      this.toasts.appendChild(el);
    }
    return handle;
  }

  /**
   * ノードと、見えている子孫を、100% の大きさの絵にする。枝の外のノードと線、親から入ってくる線、選択の色は写さない。
   * ファイルも、選択・倍率・位置・開閉も変えない。
   */
  async exportImage(node: MapNode = this.doc.root): Promise<ExportImage | null> {
    this.endEditing(true);
    const top = this.nodes.get(node.id);
    if (!top || this.destroyed) return null;
    // 描画と配置が落ち着いてから（開いたばかりの子、読み込み中のサムネイル）
    await this.idle();
    if (this.destroyed || !this.nodes.has(top.id)) return null;
    const ids = new Set<number>();
    const visit = (n: MapNode) => {
      if (!this.views.has(n.id)) return;
      ids.add(n.id);
      if (!n.collapsed) n.children.forEach(visit);
    };
    visit(top);
    if (!ids.size) return null;
    this.exporting = true;
    this.exportTop = top.id;
    try {
      // 選択の見た目を外し、動いている途中のノードを置き場所に置く
      for (const id of ids) this.syncView(this.nodes.get(id)!, this.nodes.get(id)!.parent ? 1 : 0);
      this.place(false);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const id of ids) {
        const v = this.views.get(id)!;
        minX = Math.min(minX, v.x);
        minY = Math.min(minY, v.y);
        maxX = Math.max(maxX, v.x + v.w);
        maxY = Math.max(maxY, v.y + v.h);
      }
      const style = this.win.getComputedStyle(this.root);
      return await renderWorld(
        this.world,
        { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
        style.backgroundColor,
        (el) => {
          const id = el.dataset?.id;
          if (id === undefined) return true;
          if (el.parentNode === this.world) return ids.has(Number(id));
          if (el.parentNode === this.svg) return ids.has(Number(id)) && (Number(id) !== top.id || !isBoxed(top));
          return true;
        },
      );
    } finally {
      this.exporting = false;
      this.exportTop = null;
      if (!this.destroyed) {
        this.drawEdges();
        this.refresh();
      }
    }
  }

  /** 描画の待ちと、次の配置が済むまで待つ。 */
  private idle(): Promise<void> {
    return new Promise((resolve) => {
      const started = this.now();
      const check = () => {
        if (this.destroyed || (this.pending === 0 && !this.layoutQueued) || this.now() - started > 3000) resolve();
        else this.win.setTimeout(check, 30);
      };
      check();
    });
  }

  // ------------------------------------------------------------------ 検索

  /** 検索の欄を出して、入力欄にフォーカスを置く。編集中なら、確定してから。 */
  openSearch(): void {
    this.endEditing(true);
    this.search.open();
    if (this.search.query) this.runSearch(0);
    else this.updateSearchCount();
  }

  /** 検索の欄を閉じる。キーワードの色を消し、フォーカスをマップに戻す。選択はそのまま。 */
  closeSearch(): void {
    if (!this.search.isOpen) return;
    this.search.close();
    this.hits = [];
    this.paintHits();
    this.focus();
  }

  /**
   * 検索のキー。Ctrl+F は欄を出す。欄が出ているときは、F3 と（欄の中の）Enter で次へ、Shift を足すと前へ、
   * 欄の中の Esc で閉じる。処理したら true。
   */
  private searchKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || this.destroyed) return false;
    const target = e.target as HTMLElement | null;
    if (target && target !== target.ownerDocument.body && !this.root.contains(target)) return false;
    const mod = e.ctrlKey || e.metaKey;
    const inField = target === this.search.input;
    let handled = true;
    if (e.key.toLowerCase() === "f" && mod && !e.altKey && !e.shiftKey) this.openSearch();
    else if (!this.search.isOpen || mod || e.altKey) handled = false;
    else if (e.key === "F3") this.runSearch(e.shiftKey ? -1 : 1);
    else if (!inField) handled = false;
    else if (isImeKey(e)) return false; // 日本語入力の変換確定では飛ばない
    else if (e.key === "Enter") this.runSearch(e.shiftKey ? -1 : 1);
    else if (e.key === "Escape" && !e.shiftKey) this.closeSearch();
    else handled = false;
    if (handled) e.preventDefault();
    return handled;
  }

  /** 文書の順に並べた、全部のノード。 */
  private docOrder(): MapNode[] {
    const order: MapNode[] = [];
    walk(this.doc.root, (n) => void order.push(n));
    return order;
  }

  /** 検索の文字に一致するノードを数え直す。大文字と小文字は区別しない。 */
  private findHits(): void {
    const query = this.search.query.toLowerCase();
    this.hits = query
      ? this.docOrder()
          .filter((n) => n.text.toLowerCase().includes(query))
          .map((n) => n.id)
      : [];
  }

  /**
   * 探して飛ぶ。dir が 0 のとき（文字を打ったとき）は、選んでいるノード自身か、それより後ろの最初の一致へ。
   * 1 は次、-1 は前の一致へ。端まで行ったら循環する。
   */
  private runSearch(dir: 0 | 1 | -1): void {
    if (!this.search.isOpen) return;
    this.endEditing(true);
    this.findHits();
    const count = this.hits.length;
    if (count) {
      const order = this.docOrder().map((n) => n.id);
      const here = order.indexOf(this.selectedId);
      const at = this.hits.indexOf(this.selectedId);
      let next: number;
      if (dir === 0) next = this.hits.find((id) => order.indexOf(id) >= here) ?? this.hits[0];
      else if (at >= 0) next = this.hits[(at + dir + count) % count];
      else if (dir === 1) next = this.hits.find((id) => order.indexOf(id) > here) ?? this.hits[0];
      else next = [...this.hits].reverse().find((id) => order.indexOf(id) < here) ?? this.hits[count - 1];
      const node = this.nodes.get(next);
      if (node) this.jumpTo(node);
    }
    this.updateSearchCount();
    this.paintHits();
  }

  /** ノードへ飛ぶ。折りたたまれた先祖を開き、選び、画面の中央に置く。倍率は変えない。 */
  private jumpTo(node: MapNode): void {
    let opened = false;
    for (let p = node.parent; p; p = p.parent) {
      if (p.collapsed) opened = true;
      p.collapsed = false;
    }
    // 縦に長いコード・引用・表は、切られた先に目当てがあるかもしれないので、全体を見せる
    if (isBlock(node)) this.expanded.add(node.id);
    this.setSelection([node.id]);
    this.centerId = node.id;
    this.refresh();
    if (opened) this.host.onFoldChange();
  }

  private updateSearchCount(): void {
    if (!this.search.isOpen) return;
    const count = this.hits.length;
    const at = this.hits.indexOf(this.selectedId);
    if (!this.search.query) this.search.setCount("", false);
    else if (!count) this.search.setCount(this.host.t("searchNone"), true);
    else this.search.setCount(`${at >= 0 ? at + 1 : "-"} / ${count}`, false);
  }

  /**
   * 見えているノードの中の、検索の文字に当たる所を塗る。描いた DOM は書き換えず、CSS Custom Highlight API を使う。
   * 入力中のノードは塗らない。使えない環境では何もしない。
   */
  private paintHits(): void {
    const win = this.win as unknown as {
      CSS?: { highlights?: Map<string, unknown> };
      Highlight?: new (...ranges: Range[]) => unknown;
    };
    const registry = win.CSS?.highlights;
    if (!registry || !win.Highlight) return;
    const query = this.search.query.toLowerCase();
    if (!query || !this.hits.length) {
      registry.delete(SEARCH_HIGHLIGHT);
      return;
    }
    const doc = this.root.ownerDocument;
    const ranges: Range[] = [];
    for (const id of this.hits) {
      const view = this.views.get(id);
      if (!view || this.editing?.id === id) continue;
      const texts = doc.createTreeWalker(view.titleEl, 4 /* NodeFilter.SHOW_TEXT */);
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        const text = (n.nodeValue ?? "").toLowerCase();
        for (let at = text.indexOf(query); at >= 0; at = text.indexOf(query, at + query.length)) {
          const range = doc.createRange();
          range.setStart(n, at);
          range.setEnd(n, at + query.length);
          ranges.push(range);
        }
      }
    }
    registry.set(SEARCH_HIGHLIGHT, new win.Highlight(...ranges));
  }

  /** Ctrl+B（太字）と Ctrl+I（斜体）。編集中は選んでいる範囲、そうでなければ文字全体。 */
  private formatKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false;
    const key = e.key.toLowerCase();
    const mark = key === "b" ? "bold" : key === "i" ? "italic" : null;
    if (!mark) return false;
    if (this.editing) this.formatRange(mark);
    else this.toggleFormat(mark);
    e.preventDefault();
    return true;
  }

  /** 画面を片付ける。片付けたあとも getText() は使える（閉じる途中の保存のため）。 */
  destroy(): void {
    if (this.destroyed) return;
    this.endEditing(true); // 入力中の内容は確定してから閉じる
    this.flushView();
    this.destroyed = true;
    this.cancelPress();
    this.menuKey?.stop();
    this.palette.destroy();
    this.hits = [];
    this.paintHits();
    this.search.destroy();
    this.viewer.close(false);
    this.nodeObserver.disconnect();
    this.rootObserver.disconnect();
    this.win.cancelAnimationFrame(this.frame);
    for (const fn of this.cleanups) fn();
    for (const id of [...this.views.keys()]) this.removeView(id);
    this.root.remove();
  }

  // ------------------------------------------------------------------ 編集の共通処理

  private get win(): Window & typeof globalThis {
    return this.root.ownerDocument.defaultView ?? window;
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
    return { root: cloneTree(this.doc.root), useTab: this.doc.useTab, selectedId: this.selectedId, picked: [...this.picked] };
  }

  private restore(snap: Snapshot): void {
    this.doc.root = cloneTree(snap.root);
    this.doc.useTab = snap.useTab;
    relink(this.doc.root);
    this.nodes = indexNodes(this.doc.root);
    this.selectedId = this.nodes.has(snap.selectedId) ? snap.selectedId : this.doc.root.id;
    this.picked = [...snap.picked];
    this.refresh();
    this.revealId = this.selectedId;
  }

  // ------------------------------------------------------------------ 選択

  /** 選択を置き換える。ids は選んだ順で、末尾が最後に選んだノード。 */
  private setSelection(ids: number[]): void {
    const primary = ids[ids.length - 1];
    const now = new Set(ids);
    for (const id of [this.selectedId, ...this.picked]) {
      if (!now.has(id)) this.views.get(id)?.el.classList.remove("is-selected", "is-picked");
    }
    this.selectedId = primary;
    this.picked = ids.length > 1 ? ids : [];
    for (const id of ids) {
      const el = this.views.get(id)?.el;
      el?.classList.toggle("is-selected", id === primary);
      el?.classList.toggle("is-picked", id !== primary);
    }
    this.updatePalette();
    this.updateSearchCount();
    this.noteView();
  }

  /** 複数選んでいれば、最後に選んだ 1 つだけを選んだ状態に戻す。 */
  private clearPicked(): void {
    if (this.picked.length) this.setSelection([this.selectedId]);
  }

  /** Shift+↑↓: ↑↓ と同じ決まりで隣へ移り、通ったノードを選択に足す。来た方向へ戻ると外れる。 */
  private extend(up: boolean): void {
    const node = this.selected;
    const next = node.parent ? this.verticalNeighbour(node, up) : null;
    if (!next) return;
    const list = this.picked.length ? [...this.picked] : [node.id];
    if (list.length > 1 && list[list.length - 2] === next.id) list.pop();
    else {
      const at = list.indexOf(next.id);
      if (at >= 0) list.splice(at, 1);
      list.push(next.id);
    }
    this.setSelection(list);
    this.revealId = next.id;
    this.scheduleLayout();
  }

  /** Ctrl+クリック: 選択に足す。選んであれば外す（最後の 1 つは外さない）。ルートは複数の選択に入れない。 */
  private togglePick(node: MapNode): void {
    if (!node.parent) return this.select(node);
    const list = (this.picked.length ? [...this.picked] : [this.selectedId]).filter((id) => id !== this.doc.root.id);
    const at = list.indexOf(node.id);
    if (at < 0) list.push(node.id);
    else if (list.length > 1) list.splice(at, 1);
    this.setSelection(list);
  }

  /** Shift+クリック: 最初に選んだノードからこのノードまで、見えているノードを文書の順でまとめて選ぶ。 */
  private pickRange(node: MapNode): void {
    const order: number[] = [];
    const visit = (n: MapNode) => {
      if (n.parent) order.push(n.id);
      for (const c of this.visibleKids(n)) visit(c);
    };
    visit(this.doc.root);
    const a = order.indexOf(this.picked[0] ?? this.selectedId);
    const b = order.indexOf(node.id);
    if (a < 0 || b < 0) return this.select(node);
    this.setSelection(a <= b ? order.slice(a, b + 1) : order.slice(b, a + 1).reverse());
  }

  /** ノードを子ごと取り除く。あとは、下の兄弟、無ければ上の兄弟、無ければ親を選ぶ。 */
  private removeNodes(nodes: MapNode[]): void {
    const list = nodes.filter((n) => n.parent);
    if (!list.length) return;
    this.endEditing(true);
    const gone = new Set(list.map((n) => n.id));
    const last = list[list.length - 1];
    const sibs = last.parent!.children;
    const i = sibs.indexOf(last);
    const left = (s: MapNode) => !gone.has(s.id);
    const next = sibs.slice(i + 1).find(left) ?? sibs.slice(0, i).reverse().find(left) ?? last.parent!;
    this.mutate(() => {
      for (const n of list) ops.removeNode(n);
      this.selectedId = next.id;
    });
    this.revealId = this.selectedId;
  }

  private onCopy(e: ClipboardEvent, cut: boolean): void {
    // 編集中は入力欄の文字の操作のままにする
    if (this.editing || this.destroyed || !e.clipboardData) return;
    if (this.presenting) return void e.preventDefault();
    const nodes = this.selection();
    e.preventDefault();
    if (cut && nodes.some((n) => !n.parent)) return; // ルートはカットできない
    const text = this.copyText(nodes);
    if (!text) return;
    e.clipboardData.setData("text/plain", text);
    if (cut) this.removeNodes(nodes);
  }

  private onPaste(e: ClipboardEvent): void {
    if (this.destroyed || !e.clipboardData) return;
    if (this.presenting) return void e.preventDefault();
    // ファイルがあれば、文字より先に使う
    const files = carriedFiles(e.clipboardData);
    if (this.editing) {
      // 編集中は、カーソルの位置に埋め込みやリンクの文字を入れる
      if (!files.length || e.target !== this.editing.field) return;
      e.preventDefault();
      void this.insertFiles(files, true);
      return;
    }
    e.preventDefault();
    this.clearPicked();
    if (files.length) void this.addFiles(files, this.selected, true);
    else this.pasteText(e.clipboardData.getData("text/plain"));
  }

  /**
   * 運んでいる物のうち、Obsidian の中から運んでいる保管庫のファイルの、ノードに書く文字。無ければ空。
   * 外側が読めないとき（公開されていない所を読んでいる）も、空にする。
   */
  private draggedLinks(e: DragEvent): string[] {
    try {
      return this.host.draggedLinks?.(e) ?? [];
    } catch {
      return [];
    }
  }

  /** ファイルを運んでいる間、落とす先のノードの色を変える。 */
  private onFileDrag(e: DragEvent): void {
    if (this.destroyed || !e.dataTransfer) return;
    // Obsidian の中から運んでいるファイルを先に見る。どちらでもなければ、受け取らない
    const inside = this.draggedLinks(e).length > 0;
    if (!inside && !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    if (this.presenting) return void (e.dataTransfer.dropEffect = "none");
    // Obsidian の中のドラッグでは、運ぶ側の決めた効果に任せる（合わないと落とせなくなる）
    if (!inside) e.dataTransfer.dropEffect = "copy";
    const node = this.editing ? null : this.nodeFromEvent(e.target);
    this.setFileDrop(node && !isBlock(node) ? node.id : null);
  }

  private setFileDrop(id: number | null): void {
    if (this.fileDropId === id) return;
    if (this.fileDropId !== null) this.views.get(this.fileDropId)?.el.classList.remove("hmm-drop-child");
    this.fileDropId = id;
    if (id !== null) this.views.get(id)?.el.classList.add("hmm-drop-child");
  }

  /** ファイルを落とした。ノードの上ならその子に、ノードの無い所なら選んでいるノードの子に足す。編集中は、カーソルの位置に入れる。 */
  private onFileDrop(e: DragEvent): void {
    if (this.destroyed || !e.dataTransfer) return;
    // Obsidian の中から運んだ保管庫のファイルは、コピーせずに、そのまま指す
    const links = this.draggedLinks(e);
    if (!links.length && !Array.from(e.dataTransfer.types).includes("Files")) return;
    // ブラウザや Obsidian に開かせない
    e.preventDefault();
    e.stopPropagation();
    this.setFileDrop(null);
    if (this.presenting) return;
    const files = links.length ? [] : carriedFiles(e.dataTransfer);
    if (this.editing) {
      if (links.length) this.insertLinks(links);
      else void this.insertFiles(files, false);
      return;
    }
    if (!links.length && !files.length) return;
    const node = this.nodeFromEvent(e.target) ?? this.selected;
    this.focus();
    if (links.length) this.addLinks(links, node);
    else void this.addFiles(files, node, false);
  }

  /**
   * 文書を変更する処理を実行し、Undo に積んで保存を依頼する。
   * fn が false を返したときは、変更を取り消して false を返す。
   */
  private mutate(fn: () => boolean | void): boolean {
    // プレゼン中は、どの入り口から来ても、木を変えない
    if (this.presenting) return false;
    const snap = this.snapshot();
    if (fn() === false) {
      this.restore(snap);
      return false;
    }
    relink(this.doc.root);
    this.commit(snap);
    return true;
  }

  private commit(snap: Snapshot): void {
    // 書き出した Markdown を読み直した木に置き換える。木と Markdown が食い違ったままにならない
    this.doc = ops.settle(this.doc);
    this.undoStack.push(snap);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.nodes = indexNodes(this.doc.root);
    if (!this.nodes.has(this.selectedId)) this.selectedId = this.doc.root.id;
    this.refresh();
    this.host.onChange();
  }

  /** 空のノードを足して入力を始める。確定するまでは draft として扱い、ファイルには書き出さない。 */
  private insertNew(insert: (root: MapNode) => MapNode | null, opened: MapNode): void {
    this.endEditing(true);
    if (this.presenting || !this.nodes.has(opened.id)) return;
    const snap = this.snapshot();
    const node = insert(this.doc.root);
    if (!node) {
      this.restore(snap);
      this.host.notify(this.host.t("cannotPlace"));
      return;
    }
    for (let p = node.parent; p; p = p.parent) p.collapsed = false;
    this.nodes = indexNodes(this.doc.root);
    this.draft = { id: node.id, snapshot: snap };
    this.selectedId = node.id;
    this.refresh();
    this.startEdit(node, "title");
  }

  private setAllCollapsed(collapsed: boolean): void {
    this.endEditing(true);
    // 「すべて折りたたむ」でも、ルートは開いたままにする
    walk(this.doc.root, (n) => {
      n.collapsed = collapsed && !!n.parent && n.children.length > 0;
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

  private visibleKids(node: MapNode): MapNode[] {
    return node.collapsed ? [] : node.children;
  }

  private navigate(dir: Direction): void {
    const node = this.selected;
    let next: MapNode | null = null;

    if (dir === "Right") {
      if ((node.collapsed && node.children.length) || (this.isLong(node) && !this.isOpen(node))) {
        // 折りたたまれていれば、開くだけで選択は動かさない。最大の高さで切っているコード・引用・表は、全体を見せる
        this.toggleFold(node);
        return;
      }
      // 画面の上で縦の距離がいちばん近い子へ
      const here = this.pos.get(node.id);
      const cy = here ? here.y + here.h / 2 : 0;
      let best = Infinity;
      for (const kid of this.visibleKids(node)) {
        const p = this.pos.get(kid.id);
        const d = p ? Math.abs(p.y + p.h / 2 - cy) : Infinity;
        if (!next || d < best) {
          best = d;
          next = kid;
        }
      }
      if (!next) return this.panBy(-PAN_STEP, 0);
    } else if (dir === "Left") {
      next = node.parent;
      if (!next) return this.panBy(PAN_STEP, 0);
    } else {
      next = this.verticalNeighbour(node, dir === "Up");
      if (!next) return this.panBy(0, dir === "Up" ? PAN_STEP : -PAN_STEP);
    }
    this.select(next, true);
  }

  /**
   * 真上・真下の並びにある同じ階層のノード。親が違っていても移る。
   * その枝に同じ階層のノードが見えていなければ、見えている中のいちばん深いノード。
   */
  private verticalNeighbour(node: MapNode, up: boolean): MapNode | null {
    const depth = depthOf(node);
    for (let x = node; x.parent; x = x.parent) {
      const sibs = x.parent.children;
      const sib = sibs[sibs.indexOf(x) + (up ? -1 : 1)];
      if (!sib) continue;
      let cur = sib;
      for (let d = depthOf(sib); d < depth; d++) {
        const kids = this.visibleKids(cur);
        if (!kids.length) break;
        cur = up ? kids[kids.length - 1] : kids[0];
      }
      return cur;
    }
    return null;
  }

  /** 表示位置を送る（マップが dx, dy だけ動く）。 */
  private panBy(dx: number, dy: number): void {
    if (this.options.animate) {
      const toX = (this.panAnimation?.toX ?? this.tx) + dx;
      const toY = (this.panAnimation?.toY ?? this.ty) + dy;
      this.panAnimation = { start: this.now(), fromX: this.tx, fromY: this.ty, toX, toY };
      this.tick();
    } else {
      this.tx += dx;
      this.ty += dy;
      this.applyTransform();
    }
  }

  /** Ctrl/Cmd + 矢印: 上下は兄弟内の並べ替え、右はチャンクダウン、左はチャンクアップ。 */
  private shift(dir: Direction): void {
    const node = this.selected;
    const parent = node.parent;
    if (!parent) return;
    const sibs = parent.children;
    const i = sibs.indexOf(node);
    const id = node.id;

    if (dir === "Up" || dir === "Down") {
      const other = sibs[i + (dir === "Up" ? -1 : 1)];
      if (!other) return;
      if (!this.mutate(() => ops.reorder(this.doc.root, node, dir === "Up" ? -1 : 1))) {
        this.host.notify(this.host.t("cannotPlace"));
      }
    } else if (dir === "Right") {
      // 1 つ上の兄弟の子の末尾にする
      const prev = sibs[i - 1];
      if (!prev) return;
      this.moveNode(node, prev, "child", true);
    } else if (parent.parent) {
      // 親のすぐ下の兄弟にする
      this.moveNode(node, parent, "after", true);
    }
    this.selectedId = this.nodes.has(id) ? id : this.selectedId;
    this.revealId = this.selectedId;
    this.refresh();
  }

  /** 見えているノードのうち、いちばん下の並びのいちばん深いノード。 */
  private lastVisible(): MapNode {
    let node = this.doc.root;
    for (;;) {
      const kids = this.visibleKids(node);
      if (!kids.length) return node;
      node = kids[kids.length - 1];
    }
  }

  /** 選んでいるノードのメニューを、ノードのそばに開く（アプリケーションキー、Shift+F10）。 */
  private openMenu(): void {
    if (this.destroyed || this.editing) return;
    const node = this.selected;
    const view = this.views.get(node.id);
    if (!view) return;
    const rect = view.el.getBoundingClientRect();
    this.host.showNodeMenu(node, { x: rect.left + 8, y: rect.bottom + 2 });
  }

  /**
   * メニューのキーが押された。キーを押している間は何も開かず、離したときに 1 回だけ開く。
   * Windows では、キーを離したときにブラウザが contextmenu を出す。それを右クリックと同じ経路で受けて開く
   * （キーを押した時点で開くと、あとから来る contextmenu でメニューが閉じてしまう）。
   * contextmenu を出さない環境では、キーを離して少し待ってから開く。
   */
  private watchMenuKey(): void {
    this.menuKey?.stop();
    const doc = this.root.ownerDocument;
    const win = this.win;
    let timer = 0;
    const state = {
      opened: false,
      stop: () => {
        win.clearTimeout(timer);
        doc.removeEventListener("keyup", onKeyUp, true);
        doc.removeEventListener("contextmenu", onMenu);
        if (this.menuKey === state) this.menuKey = null;
      },
    };
    const open = () => {
      if (state.opened) return;
      state.opened = true;
      this.openMenu();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== "ContextMenu" && e.key !== "F10") return;
      doc.removeEventListener("keyup", onKeyUp, true);
      timer = win.setTimeout(() => {
        open();
        // 遅れて来る contextmenu で、もう 1 つ開かないように、しばらく見張っておく
        timer = win.setTimeout(state.stop, MENU_KEY_WATCH_MS);
      }, MENU_KEY_WAIT_MS);
    };
    // マップの外（フォーカスが body にあるとき）に届いた contextmenu も受ける。マップの中に届いた分は onContextMenu が先に受ける
    const onMenu = (e: MouseEvent) => {
      if (e.button === 2 || e.defaultPrevented) return;
      e.preventDefault();
      open();
    };
    doc.addEventListener("keyup", onKeyUp, true);
    doc.addEventListener("contextmenu", onMenu);
    this.menuKey = state;
  }

  // ------------------------------------------------------------------ 入力欄

  private captureEditing(): { path: number[]; kind: "title" | "block"; text: string } | null {
    const ed = this.editing;
    const node = ed && this.nodes.get(ed.id);
    if (!ed || !node || this.draft) return null;
    const text = ed.kind === "title" ? (ed.field.textContent ?? "") : (ed.field as HTMLTextAreaElement).value;
    return { path: this.pathOf(node), kind: ed.kind, text };
  }

  private endEditing(commit: boolean): void {
    this.editing?.finish(commit);
  }

  /**
   * initial は入力欄の最初の中身。1 行のノードでは、記号の後ろに置く文字（whole が true なら記号も含めた全体）。
   */
  private startEdit(node: MapNode, kind: "title" | "block", initial?: string, whole = false): void {
    if (this.editing?.id === node.id && this.editing.kind === kind) return;
    this.endEditing(true);
    if (this.presenting || !this.nodes.has(node.id)) return;
    // 折りたたまれた中にあるノードは表示してから編集する
    for (let p = node.parent; p; p = p.parent) p.collapsed = false;
    this.select(node);
    this.refresh();
    const view = this.views.get(node.id);
    if (!view) return;
    if (kind === "title") this.startTitleEdit(node, view, initial, whole);
    else this.startBlockEdit(node, view, initial);
    this.revealId = node.id;
    this.scheduleLayout();
  }

  private startTitleEdit(node: MapNode, view: NodeView, initial?: string, whole = false): void {
    const field = view.titleEl;
    view.dispose?.();
    view.dispose = null;
    view.text = null;
    // 記号（「## 」「- 」「3. 」「- [ ] 」）を付けた 1 行を見せる。打ち始めと Backspace でも記号は残す
    const shown = linePrefix(node) + node.text;
    field.textContent = whole ? (initial ?? shown) : linePrefix(node) + (initial ?? node.text);
    field.contentEditable = "plaintext-only";
    if (field.contentEditable !== "plaintext-only") field.contentEditable = "true";
    field.classList.add("hmm-field");
    view.el.classList.add("is-editing");

    let done = false;
    const keepRange = keepRangeOnRightPress;
    // explicit は、Enter か Tab で確定したとき。記号だけの空のノードは、このときだけ作る・空にする
    const finish = (commit: boolean, explicit = false) => {
      if (done) return;
      done = true;
      this.editing = null;
      this.editHold = null;
      this.closeSuggest();
      field.removeEventListener("mousedown", keepRange);
      field.removeEventListener("keydown", onKey);
      field.removeEventListener("blur", onBlur);
      field.removeEventListener("paste", onPaste);
      field.removeEventListener("input", onInput);
      field.contentEditable = "false";
      field.classList.remove("hmm-field");
      view.el.classList.remove("is-editing");
      const input = field.textContent ?? "";
      const draft = this.draft?.id === node.id ? this.draft : null;
      this.draft = null;

      if (!node.parent) {
        // ルートはファイル名。記号は付かない
        const text = normalizeTitle(input);
        if (commit && text && text !== node.text) this.host.renameRoot(text);
      } else {
        const before = parseLine(shown);
        const line = parseLine(input);
        // 文のノードの中身が別の記法に読める（リストの中の「# 」など）ときは、記号として扱わず文字だけを直す
        const literal = !draft && before.kind !== node.kind;
        // 文は空の行として残せないので、空のまま Enter か Tab で確定した文は、仮の文字「...」にする
        if (explicit && !literal && line.kind === "text" && line.text === "") line.text = EMPTY_TEXT;
        const text = literal ? normalizeTitle(input, "text") || (explicit ? EMPTY_TEXT : "") : line.text;
        const apply = (): boolean | void => {
          if (literal) node.text = text;
          else if (!ops.applyLine(this.doc.root, node, line)) return false;
          for (let p = node.parent; p; p = p.parent) p.collapsed = false;
        };
        // 記号だけの行（「- 」「# 」）は、文字が空でもファイルに残せる。空のノードは、Enter か Tab で確定したときだけ作る
        const filled = text !== "" || (explicit && !literal);
        const changed =
          text !== node.text ||
          (!literal &&
            (line.kind !== before.kind ||
              line.level !== before.level ||
              line.marker !== before.marker ||
              line.checked !== before.checked));
        if (draft) {
          // 残せる中身が無ければ、新しいノードは無かったことにする
          if (commit && filled && apply() !== false) {
            relink(this.doc.root);
            this.commit(draft.snapshot);
          } else {
            this.restore(draft.snapshot);
            if (commit && filled) this.host.notify(this.host.t("cannotPlace"));
          }
        } else if (commit && filled && changed) {
          if (!this.mutate(apply)) this.host.notify(this.host.t("cannotPlace"));
        }
        this.revealId = this.selectedId;
      }
      this.refresh();
      this.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (isImeKey(e)) return; // 日本語入力の変換確定は無視する
      if (this.formatKey(e) || this.searchKey(e)) return;
      if (this.suggest) {
        // 候補が出ている間は、上下で選び、Enter か Tab で入れ、Esc で候補だけを閉じる
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          this.moveSuggest(e.key === "ArrowDown" ? 1 : -1);
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          this.acceptSuggest(field, this.suggest.index);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          this.closeSuggest();
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") this.closeSuggest();
      }
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true, true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Tab") {
        e.preventDefault();
        finish(true, true);
        if (this.nodes.has(node.id)) this.addChild(this.nodes.get(node.id));
      }
    };
    // メニューを開いている間は、フォーカスが外れても確定しない
    const onBlur = () => {
      if (!this.editHold) finish(true);
    };
    // 「[[」を打ったら、リンク先の候補を出す。ルート（ファイル名）では出さない
    const onInput = () => {
      if (node.parent) this.updateSuggest(field);
    };
    const onPaste = (e: ClipboardEvent) => {
      // ファイルは、マップの側（onPaste）が取り込んで、埋め込みやリンクの文字を入れる
      if (carriedFiles(e.clipboardData).length) return;
      // 書式なしの 1 行として貼り付ける
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s*[\r\n]+\s*/g, " ");
      execInsert(field.ownerDocument, text);
    };
    field.addEventListener("keydown", onKey);
    field.addEventListener("blur", onBlur);
    field.addEventListener("paste", onPaste);
    field.addEventListener("input", onInput);
    field.addEventListener("mousedown", keepRange);
    this.editing = { id: node.id, kind: "title", field, formats: !!node.parent, finish };

    field.focus({ preventScroll: true });
    // カーソルは末尾に置く
    const range = field.ownerDocument.createRange();
    range.selectNodeContents(field);
    range.collapse(false);
    const selection = this.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  // ------------------------------------------------------------------ 「[[」の候補

  /** 入力欄のカーソルの位置（文字の先頭から数えた文字数）。範囲を選んでいるときや、欄の外にあるときは -1。 */
  private caretOffset(field: HTMLElement): number {
    const selection = this.win.getSelection();
    const at = selection?.focusNode;
    if (!selection || !at || !selection.isCollapsed || !field.contains(at)) return -1;
    const range = field.ownerDocument.createRange();
    range.selectNodeContents(field);
    range.setEnd(at, selection.focusOffset);
    return range.toString().length;
  }

  /** 入力欄の start 文字目から end 文字目までの範囲。 */
  private rangeAt(field: HTMLElement, start: number, end: number): Range {
    const doc = field.ownerDocument;
    const range = doc.createRange();
    range.selectNodeContents(field);
    const texts = doc.createTreeWalker(field, 4 /* NodeFilter.SHOW_TEXT */);
    let seen = 0;
    let startSet = false;
    for (let n = texts.nextNode(); n; n = texts.nextNode()) {
      const length = (n.nodeValue ?? "").length;
      if (!startSet && start <= seen + length) {
        range.setStart(n, start - seen);
        startSet = true;
      }
      if (end <= seen + length) {
        range.setEnd(n, end - seen);
        break;
      }
      seen += length;
    }
    return range;
  }

  /** カーソルの手前に閉じていない「[[」があれば、その後ろの文字に合う候補を出す。無ければ閉じる。 */
  private updateSuggest(field: HTMLElement): void {
    const caret = this.caretOffset(field);
    const text = field.textContent ?? "";
    const start = caret < 2 ? -1 : text.lastIndexOf("[[", caret - 2);
    const query = start < 0 ? "" : text.slice(start + 2, caret);
    // 見出し（#）、ブロック（^）、別名（|）の指定には候補を出さない
    if (start < 0 || /[[\]|#^]/.test(query)) return this.closeSuggest();
    const items = this.host.suggestLinks(query).slice(0, SUGGEST_LIMIT);
    if (!items.length) return this.closeSuggest();

    let suggest = this.suggest;
    if (!suggest) {
      const el = this.root.ownerDocument.createElement("div");
      el.className = "hmm-suggest";
      // 押しても入力欄からフォーカスを外さない
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const item = (e.target as HTMLElement).closest<HTMLElement>(".hmm-suggest-item");
        if (item) this.acceptSuggest(field, Number(item.dataset.index));
      });
      this.root.appendChild(el);
      suggest = this.suggest = { el, items, index: 0, start, end: caret };
    }
    suggest.items = items;
    suggest.index = 0;
    suggest.start = start;
    suggest.end = caret;
    this.drawSuggest();

    // 「[[」のすぐ下に置く。下に入りきらなければ上に、右に入りきらなければ左へ寄せる
    const { el } = suggest;
    const at = this.rangeAt(field, start, start + 2).getBoundingClientRect();
    const frame = this.root.getBoundingClientRect();
    const left = Math.max(4, Math.min(at.left - frame.left, frame.width - el.offsetWidth - 4));
    const below = at.bottom - frame.top + 4;
    const top = below + el.offsetHeight > frame.height - 4 ? Math.max(4, at.top - frame.top - el.offsetHeight - 4) : below;
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  private drawSuggest(): void {
    const suggest = this.suggest;
    if (!suggest) return;
    const doc = this.root.ownerDocument;
    suggest.el.textContent = "";
    suggest.items.forEach((item, i) => {
      const row = doc.createElement("div");
      row.className = "hmm-suggest-item" + (i === suggest.index ? " is-selected" : "");
      row.dataset.index = String(i);
      const title = doc.createElement("span");
      title.textContent = item.title;
      row.appendChild(title);
      if (item.note) {
        const note = doc.createElement("span");
        note.className = "hmm-suggest-note";
        note.textContent = item.note;
        row.appendChild(note);
      }
      suggest.el.appendChild(row);
    });
  }

  private moveSuggest(delta: number): void {
    const suggest = this.suggest;
    if (!suggest) return;
    const count = suggest.items.length;
    suggest.index = (suggest.index + delta + count) % count;
    this.drawSuggest();
  }

  /** 候補を選んだ。「[[」からカーソルまで（すぐ後ろに「]]」があればそれも）を、リンクに置き換える。 */
  private acceptSuggest(field: HTMLElement, index: number): void {
    const suggest = this.suggest;
    const item = suggest?.items[index];
    if (!suggest || !item) return;
    const text = field.textContent ?? "";
    const end = text.startsWith("]]", suggest.end) ? suggest.end + 2 : suggest.end;
    const range = this.rangeAt(field, suggest.start, end);
    this.closeSuggest();
    const selection = this.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    // execCommand は入力欄の Undo 履歴に残る。使えない環境では直接書き換える
    if (!execInsert(field.ownerDocument, item.insert)) {
      range.deleteContents();
      range.insertNode(field.ownerDocument.createTextNode(item.insert));
      selection?.collapseToEnd();
    }
    this.closeSuggest();
  }

  private closeSuggest(): void {
    this.suggest?.el.remove();
    this.suggest = null;
  }

  /** コード・引用・表を、Markdown のまま複数行の入力欄で編集する。 */
  private startBlockEdit(node: MapNode, view: NodeView, initial?: string): void {
    const area = this.root.ownerDocument.createElement("textarea");
    area.className = "hmm-field hmm-block-field";
    area.value = initial ?? node.text;
    area.spellcheck = false;
    area.rows = 1;
    view.el.insertBefore(area, view.foldEl);
    view.el.classList.add("is-editing", "is-editing-block");
    // 幅は、いちばん長い行に合わせる。同じ書体の見えない写しで測る（上限と下限は CSS）
    const mirror = this.root.ownerDocument.createElement("div");
    mirror.className = "hmm-block-mirror";
    view.el.insertBefore(mirror, area);
    const resize = () => {
      mirror.textContent = area.value || " ";
      const style = this.win.getComputedStyle(area);
      const extra = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
      // カーソルの分として、1 文字ほどの余裕を足す
      area.style.width = Math.ceil(mirror.getBoundingClientRect().width / this.scale + extra + parseFloat(style.fontSize)) + "px";
      // いったん指定を外して、中身の高さを測り直す
      area.style.removeProperty("height");
      area.style.height = area.scrollHeight + 2 + "px";
    };

    let done = false;
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      this.editing = null;
      this.editHold = null;
      area.removeEventListener("blur", onBlur);
      const text = normalizeBlock(area.value);
      area.remove();
      mirror.remove();
      view.el.classList.remove("is-editing", "is-editing-block");
      if (commit && text && text !== node.text) this.mutate(() => void (node.text = text));
      this.refresh();
      this.focus();
    };
    const onBlur = () => {
      if (!this.editHold) finish(true);
    };
    area.addEventListener("blur", onBlur);
    area.addEventListener("input", resize);
    area.addEventListener("mousedown", keepRangeOnRightPress);
    area.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (isImeKey(e)) return;
      if (this.formatKey(e) || this.searchKey(e)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Enter" && (e.altKey || e.shiftKey) && !e.ctrlKey && !e.metaKey) {
        // Alt+Enter（と Shift+Enter）はノードの中での改行
        e.preventDefault();
        insertText(area, area.selectionStart, area.selectionEnd, "\n");
        resize();
      } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Tab") {
        e.preventDefault();
        indentLines(area, e.shiftKey);
        resize();
      }
    });
    this.editing = { id: node.id, kind: "block", field: area, formats: node.kind !== "code", finish };

    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
    resize();
  }

  // ------------------------------------------------------------------ 入力欄の範囲と書式

  /** 入力欄の文字と、選んでいる範囲（文字の先頭から数えた文字数）。 */
  private fieldRange(): { text: string; start: number; end: number } | null {
    const ed = this.editing;
    if (!ed) return null;
    if (ed.kind === "block") {
      const area = ed.field as HTMLTextAreaElement;
      return { text: area.value, start: area.selectionStart, end: area.selectionEnd };
    }
    const text = ed.field.textContent ?? "";
    const selection = this.win.getSelection();
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !ed.field.contains(range.startContainer) || !ed.field.contains(range.endContainer)) {
      return { text, start: text.length, end: text.length };
    }
    const before = ed.field.ownerDocument.createRange();
    before.selectNodeContents(ed.field);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return { text, start, end: start + range.toString().length };
  }

  private setFieldRange(start: number, end: number): void {
    const ed = this.editing;
    if (!ed) return;
    if (ed.kind === "block") {
      (ed.field as HTMLTextAreaElement).setSelectionRange(start, end);
      return;
    }
    const selection = this.win.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(this.rangeAt(ed.field, start, end));
  }

  /** 入力欄の文字を next にして、start から end までを選ぶ。変わった所だけを打ち直すので、入力欄の「元に戻す」に残る。 */
  private replaceField(next: string, start: number, end: number): void {
    const ed = this.editing;
    const cur = this.fieldRange();
    if (!ed || !cur) return;
    const old = cur.text;
    let head = 0;
    while (head < old.length && head < next.length && old[head] === next[head]) head++;
    let tail = 0;
    while (tail < old.length - head && tail < next.length - head && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
    const insert = next.slice(head, next.length - tail);
    if (ed.kind === "block") {
      insertText(ed.field as HTMLTextAreaElement, head, old.length - tail, insert);
      ed.field.dispatchEvent(new this.win.Event("input"));
    } else if (old !== next) {
      this.setFieldRange(head, old.length - tail);
      const doc = ed.field.ownerDocument;
      const ok = insert === "" ? execDelete(doc) : execInsert(doc, insert);
      if (!ok || (ed.field.textContent ?? "") !== next) ed.field.textContent = next;
    }
    this.setFieldRange(start, end);
  }

  /** 1 行の入力欄で、行頭の記号（「- 」「## 」など）の後ろの位置。書式の記号は、これより前には入れない。 */
  private fieldTextStart(text: string): number {
    const ed = this.editing;
    const node = ed && this.nodes.get(ed.id);
    if (!ed || ed.kind !== "title" || !node?.parent) return 0;
    const line = parseLine(text);
    return text.endsWith(line.text) ? text.length - line.text.length : 0;
  }

  /** 編集中の入力欄への操作。メニューを開いている間は、開く前の範囲を相手にする。 */
  private editAction(action: EditAction): void {
    const ed = this.editing;
    if (!ed) return;
    const hold = this.editHold;
    if (ed.field.ownerDocument.activeElement !== ed.field) ed.field.focus({ preventScroll: true });
    if (hold) this.setFieldRange(hold.start, hold.end);
    const cur = this.fieldRange();
    if (!cur) return;
    if (action === "selectAll") this.setFieldRange(0, cur.text.length);
    else if (cur.end > cur.start) {
      if (action === "delete") this.replaceField(cur.text.slice(0, cur.start) + cur.text.slice(cur.end), cur.start, cur.start);
      else if (ed.formats) {
        const from = Math.max(cur.start, this.fieldTextStart(cur.text));
        const next = toggleMarkRange(cur.text, from, cur.end, action);
        if (next) this.replaceField(next.text, next.start, next.end);
      }
    }
    const now = this.fieldRange();
    if (this.editHold && now) this.editHold = { start: now.start, end: now.end };
  }

  /** 編集中に、選んでいる範囲の書式を切り替える。範囲が無いとき、コードブロックとルートでは何もしない。 */
  private formatRange(mark: RangeMark): void {
    if (this.editing?.formats) this.editAction(mark);
  }

  /** 編集中の入力欄のメニューを開く。開いている間は、フォーカスが外れても確定しない。 */
  private openEditMenu(at: { x: number; y: number }): void {
    const ed = this.editing;
    const cur = this.fieldRange();
    if (!ed || !cur) return;
    this.editHold = { start: cur.start, end: cur.end };
    this.host.showEditMenu(
      {
        hasSelection: cur.end > cur.start,
        formats: ed.formats,
        selectedText: cur.text.slice(cur.start, cur.end),
        run: (action) => this.editAction(action),
        insert: (text) => this.insertText(text),
        close: () => {
          const hold = this.editHold;
          this.editHold = null;
          const now = this.editing;
          if (!hold || !now) return;
          if (now.field.ownerDocument.activeElement !== now.field) now.field.focus({ preventScroll: true });
          this.setFieldRange(hold.start, hold.end);
        },
      },
      at,
    );
  }

  // ------------------------------------------------------------------ 描画

  private applyOptions(): void {
    // em はノードの文字の大きさが基準になる。全角 1 文字が 1em
    this.root.style.setProperty("--hmm-node-max-width", this.options.nodeMaxChars + "em");
    this.root.style.setProperty(
      "--hmm-body-max-height",
      this.options.bodyMaxHeight > 0 ? this.options.bodyMaxHeight + "px" : "none",
    );
  }

  /** 表示すべきノードと DOM 要素をそろえ、レイアウトを予約する。 */
  private refresh(): void {
    if (this.destroyed) return;
    if (this.picked.length) {
      // 選択が別のノードへ移った、選んでいたノードが無くなった、というときは複数の選択をやめる
      const kept = this.picked.filter((id) => this.nodes.has(id));
      this.picked = kept.length > 1 && kept[kept.length - 1] === this.selectedId ? kept : [];
    }
    const visible = new Set<number>();
    const visit = (node: MapNode, depth: number) => {
      visible.add(node.id);
      this.syncView(node, depth);
      if (node.collapsed) return;
      for (const c of node.children) visit(c, depth + 1);
    };
    visit(this.doc.root, 0);
    for (const id of [...this.views.keys()]) if (!visible.has(id)) this.removeView(id);
    // 検索の欄を開いたまま木が変わったら、一致を数え直す
    if (this.search.isOpen) {
      this.findHits();
      this.updateSearchCount();
    }
    this.updatePalette();
    this.scheduleLayout();
  }

  private syncView(node: MapNode, depth: number): void {
    let view = this.views.get(node.id);
    if (!view) {
      const doc = this.root.ownerDocument;
      const el = doc.createElement("div");
      el.dataset.id = String(node.id);
      const labelEl = doc.createElement("div");
      labelEl.className = "hmm-label";
      const checkEl = doc.createElement("div");
      checkEl.className = "hmm-check";
      const iconEl = doc.createElement("div");
      iconEl.className = "hmm-icon";
      const titleEl = doc.createElement("div");
      titleEl.dataset.placeholder = this.host.t("untitled");
      const mediaEl = doc.createElement("div");
      mediaEl.className = "hmm-media";
      const foldEl = doc.createElement("div");
      foldEl.className = "hmm-fold";
      // 縦に長いコード・引用・表の、下の中央に出す開閉の印
      const moreEl = doc.createElement("div");
      moreEl.className = "hmm-more";
      setSvg(moreEl, MORE_SVG);
      el.append(labelEl, checkEl, iconEl, titleEl, mediaEl, foldEl, moreEl);
      this.world.appendChild(el);
      this.nodeObserver.observe(el);
      view = {
        el, labelEl, checkEl, iconEl, titleEl, mediaEl, foldEl, text: null, kind: null, label: null, check: null, icon: null,
        dispose: null,
        x: 0, y: 0, w: 0, h: 0, placed: false,
      };
      this.views.set(node.id, view);
    }
    const { el } = view;
    const editing = this.editing?.id === node.id ? this.editing.kind : null;
    const block = isBlock(node);
    el.className =
      `hmm-node hmm-kind-${node.kind}` +
      (depth === 0 ? " hmm-root-node" : "") +
      (node.checked ? " is-checked" : "") +
      (this.exporting ? "" : node.id === this.selectedId ? " is-selected" : this.picked.includes(node.id) ? " is-picked" : "") +
      (node.children.length ? " has-children" : "") +
      (node.collapsed ? " is-collapsed" : "") +
      (block && this.expanded.has(node.id) ? " is-expanded" : "") +
      (el.classList.contains("is-long") ? " is-long" : "") +
      (editing ? " is-editing" : "") +
      (editing === "block" ? " is-editing-block" : "") +
      (el.classList.contains("is-dragging") ? " is-dragging" : "") +
      (el.classList.contains("hmm-drop-child") ? " hmm-drop-child" : "") +
      (el.classList.contains("hmm-drop-before") ? " hmm-drop-before" : "");
    el.dataset.kind = node.parent ? node.kind : "root";
    // 見出しの # の数。見た目は変えないが、外から（テーマや CSS スニペット）見分けられるようにしておく
    if (node.parent && node.kind === "heading") el.dataset.level = String(levelOf(node));
    else delete el.dataset.level;

    // 種類のラベルはバレットと番号だけ。番号は実際の数字を出す。バレットの丸は SVG の円。
    // チェックつきのバレットは四角だけにする。見出しはラベルを付けず、枠で囲む
    const label = !node.parent
      ? ""
      : node.kind === "ordered"
        ? String(node.number) + node.marker
        : node.kind === "bullet" && node.checked === null
          ? "bullet"
          : "";
    if (view.label !== label) {
      view.label = label;
      view.labelEl.dataset.label = label;
      if (label === "bullet") setSvg(view.labelEl, DOT_SVG);
      else view.labelEl.textContent = node.kind === "ordered" ? label : "";
    }

    const check = node.parent ? node.checked : null;
    if (view.check !== check) {
      view.check = check;
      view.checkEl.classList.toggle("is-on", check === true);
      if (check === null) view.checkEl.textContent = "";
      else if (!view.checkEl.firstChild) setSvg(view.checkEl, CHECK_SVG);
    }

    // 行頭のアイコン（絵文字）は、線画で見せて、文字からは除く。編集中は CSS で隠す
    const split = node.parent && !block ? splitIcon(node.text) : { icon: null, rest: node.text };
    const icon = split.icon?.id ?? null;
    if (view.icon !== icon) {
      view.icon = icon;
      view.iconEl.dataset.icon = icon ?? "";
      setSvg(view.iconEl, split.icon ? lineIcon(split.icon.svg) : "");
    }

    if (editing !== "title" && (view.text !== node.text || view.kind !== node.kind)) {
      view.dispose?.();
      view.dispose = null;
      view.text = node.text;
      view.kind = node.kind;
      view.titleEl.className = block ? "hmm-block markdown-rendered" : "hmm-title";
      view.titleEl.textContent = "";
      // 画像と動画の埋め込みは、文字から除いて、後ろにサムネイルで見せる
      const media = this.mediaOf(node);
      this.drawMedia(view.mediaEl, block ? [] : media.items);
      if (block) {
        // 表と引用は、裸のアドレスをリンクにし、埋め込みの目印をサムネイルに差し替える。コードはそのまま
        const shown = node.kind === "code" ? node.text : mapProseLines(media.rest, autolink);
        const titleEl = view.titleEl;
        view.dispose = this.render(shown, titleEl, media.items.length ? () => this.placeThumbs(titleEl, media.items) : undefined);
      } else if (MARKDOWN_CHARS.test(media.rest)) {
        // 見出しとして描画することで、行内の書式だけが解釈される。裸のアドレスは、表示だけリンクにする
        view.dispose = this.render("# " + autolink(media.rest), view.titleEl);
      } else {
        view.titleEl.textContent = media.rest;
      }
    }
  }

  /** Markdown を el に描く。after は、描き終わったあとの仕上げ（描き直しや後始末のあとには呼ばない）。 */
  private render(markdown: string, el: HTMLElement, after?: () => void): () => void {
    this.pending++;
    const { done, dispose } = this.host.renderMarkdown(markdown, el);
    let live = true;
    const settle = () => {
      this.pending--;
      if (live) after?.();
      this.scheduleLayout();
    };
    done.then(settle, settle);
    return () => {
      live = false;
      dispose();
    };
  }

  private removeView(id: number): void {
    const view = this.views.get(id);
    if (!view) return;
    view.dispose?.();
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

    // offsetWidth / offsetHeight は整数に丸まり、下線と枝の端がずれる。端数のまま測る
    for (const view of this.views.values()) {
      const rect = view.el.getBoundingClientRect();
      view.w = Math.round((rect.width * 1000) / this.scale) / 1000 || view.el.offsetWidth;
      view.h = Math.round((rect.height * 1000) / this.scale) / 1000 || view.el.offsetHeight;
      if (view.kind && view.kind !== "heading" && view.titleEl.classList.contains("hmm-block")) {
        const max = this.options.bodyMaxHeight;
        const long = max > 0 && view.titleEl.scrollHeight > max + 1;
        // is-long は、開閉の印を出すかどうか。大きさは変えないので、測ったあとに付けてよい
        view.el.classList.toggle("is-long", long);
        view.titleEl.classList.toggle("is-clamped", long && view.titleEl.scrollHeight > view.titleEl.clientHeight + 1);
      }
    }

    const anchorId = this.editing?.id ?? null;
    const before = anchorId !== null ? this.pos.get(anchorId) : undefined;

    this.pos = layoutTree(
      this.doc.root,
      (n) => this.views.get(n.id) ?? { w: 0, h: 0 },
      (n) => (n.collapsed ? [] : n.children),
      DEFAULT_LAYOUT,
    );
    // 100% のときに下線が画面のピクセルの境目に乗るよう、左端と下端を整数にそろえる
    for (const p of this.pos.values()) {
      p.x = Math.round(p.x);
      p.y = Math.round(p.y + p.h) - p.h;
    }

    const first = this.needsFit;
    if (first) {
      this.needsFit = false;
      const view = this.pendingView;
      this.pendingView = null;
      if (view) {
        // 前回の倍率と位置に戻す。画面の中央に見えていた点を、今の画面の中央に置く
        this.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale));
        this.panAnimation = null;
        this.tx = width / 2 - view.x * this.scale;
        this.ty = height / 2 - view.y * this.scale;
      } else {
        this.fitView(0.5);
      }
      this.root.classList.remove("is-loading");
    }

    // 入力中のノードが画面上で動かないように、表示位置のほうをずらす
    const after = anchorId !== null ? this.pos.get(anchorId) : undefined;
    if (before && after && !first) {
      this.tx -= (after.x - before.x) * this.scale;
      this.ty -= (after.y - before.y) * this.scale;
    }

    const animate =
      this.options.animate && !first && anchorId === null && this.views.size <= ANIMATION_NODE_LIMIT;
    this.place(animate);

    if (this.revealId !== null) {
      this.reveal(this.revealId, animate);
      this.revealId = null;
    }
    if (this.centerId !== null) {
      this.center(this.centerId, animate);
      this.centerKeep = { id: this.centerId, until: this.now() + 1500 };
      this.centerId = null;
    } else if (this.centerKeep) {
      if (this.now() < this.centerKeep.until && this.centerKeep.id === this.selectedId) this.center(this.centerKeep.id, animate);
      else this.centerKeep = null;
    }
    if (this.search.isOpen) this.paintHits();
    this.applyTransform();
    // 開いた直後の表示は、基準にするだけで知らせない（開いただけのノートは保存しない）
    if (this.viewKey === null) this.viewKey = this.currentViewKey();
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
        path.dataset.id = String(id);
        this.svg.appendChild(path);
        this.edges.set(id, path);
      }
      // 親の下線の右端から自分の下線の左端までの曲線と、自分の下線を 1 本の線として描く。
      // 別々に描くと、つなぎ目で位置や濃さがずれる。
      // 枠で囲むノード（ルートと見出し）は下線が無く、枠の左右の中央につなぐ
      const x1 = parentView.x + parentView.w;
      const y1 = isBoxed(node.parent!) ? parentView.y + parentView.h / 2 : parentView.y + parentView.h - 0.5;
      const x2 = view.x;
      const boxed = isBoxed(node);
      const y2 = boxed ? view.y + view.h / 2 : view.y + view.h - 0.5;
      // エクスポートしている枝の先頭は、親からの曲線を除いて、下線だけにする
      const lead = this.exportTop === id ? `M${r(x2)} ${r(y2)}` : curve(x1, y1, x2, y2);
      path.setAttribute("d", lead + (boxed ? "" : ` H${r(x2 + view.w)}`));
      path.setAttribute("class", "hmm-edge");
    }
    for (const [id, path] of this.edges) {
      if (!seen.has(id)) {
        path.remove();
        this.edges.delete(id);
      }
    }
  }

  private applyTransform(): void {
    // 100% のときは、線がにじまないように整数の位置に置く
    const snap = this.scale === 1 ? Math.round : r;
    this.world.style.transform = `translate(${snap(this.tx)}px, ${snap(this.ty)}px) scale(${this.scale})`;
    const grid = 24 * this.scale;
    this.root.style.backgroundSize = `${grid}px ${grid}px`;
    this.root.style.backgroundPosition = `${snap(this.tx)}px ${snap(this.ty)}px`;
    this.noteView();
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
      // 収まらないときは、ルートを左端の中央に置く
      this.tx = pad;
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

  /** ノードを画面の中央に置く。倍率は変えない。 */
  private center(id: number, animate: boolean): void {
    const p = this.pos.get(id);
    if (!p) return;
    const toX = this.root.clientWidth / 2 - (p.x + p.w / 2) * this.scale;
    const toY = this.root.clientHeight / 2 - (p.y + p.h / 2) * this.scale;
    if (animate) {
      this.panAnimation = { start: this.now(), fromX: this.tx, fromY: this.ty, toX, toY };
      this.tick();
    } else {
      this.panAnimation = null;
      this.tx = toX;
      this.ty = toY;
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
    this.centerKeep = null;
    if (e.button === 2 || target.closest(".hmm-field, .hmm-suggest")) return;
    const node = this.nodeFromEvent(target);
    if (node && e.button === 0) {
      this.endEditing(true);
      const current = this.nodes.get(node.id);
      if (!current) return;
      this.focus();
      // プレゼン中は、リンクも四角もただのノードとして扱い、複数は選ばせない
      const onLink = !this.presenting && !!target.closest("a, input, button");
      if (!this.presenting && !onLink && (e.shiftKey || e.ctrlKey || e.metaKey)) {
        // Shift+クリックは間をまとめて選び、Ctrl+クリックは 1 つずつ足す・外す。開閉もドラッグもしない
        if (e.shiftKey) this.pickRange(current);
        else this.togglePick(current);
        return;
      }
      // 複数選んでいる中の 1 つを押したときは、ドラッグで全部を動かせるように、選択をそのままにしておく
      const group = this.picked.includes(current.id);
      const wasSelected = !group && current.id === this.selectedId;
      if (!group) this.select(current);
      const thumb = target.closest<HTMLElement>(".hmm-thumb");
      const zone = thumb
        ? "media"
        : target.closest(".hmm-fold, .hmm-more")
          ? "fold"
          : target.closest(".hmm-check") && !this.presenting
            ? "check"
            : "node";
      const press: Extract<Press, { kind: "node" }> = {
        kind: "node", pointerId: e.pointerId, id: current.id, ids: [current.id], x: e.clientX, y: e.clientY,
        dragging: false, wasSelected, group, zone, mediaIndex: Number(thumb?.dataset.index ?? 0), onLink,
        timer: 0, ghost: null, target: null,
      };
      this.press = press;
      // 長押しで編集に入る。ルート（ファイル名）は F2 だけ。丸と四角はボタンなので、長押しでは何もしない
      if (!this.presenting && current.parent && zone !== "fold" && zone !== "check") {
        press.timer = this.win.setTimeout(() => this.onLongPress(press), LONG_PRESS_MS);
      }
      // サムネイルからのドラッグを、ブラウザの画像のドラッグにしない
      if (thumb) e.preventDefault();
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
      // 動かしたら、長押しにはしない
      this.win.clearTimeout(press.timer);
      const node = this.nodes.get(press.id);
      if (!node || press.onLink) return this.cancelPress();
      if (!node.parent || this.presenting) {
        // ルートは動かせないので、表示位置の移動として扱う。プレゼン中は、どのノードも動かせない
        this.press = { kind: "pan", pointerId: e.pointerId, x: press.x, y: press.y, tx: this.tx, ty: this.ty };
        this.root.setPointerCapture(e.pointerId);
        this.root.classList.add("is-panning");
        return;
      }
      press.dragging = true;
      if (press.group) press.ids = this.selection().map((n) => n.id);
      this.root.setPointerCapture(e.pointerId);
      this.root.classList.add("is-dragging");
      for (const id of press.ids) this.views.get(id)?.el.classList.add("is-dragging");
      const ghost = this.root.ownerDocument.createElement("div");
      ghost.className = "hmm-ghost";
      ghost.textContent =
        (node.text.split("\n")[0] || this.host.t("untitled")) + (press.ids.length > 1 ? "  +" + (press.ids.length - 1) : "");
      this.root.appendChild(ghost);
      press.ghost = ghost;
    }
    const rect = this.root.getBoundingClientRect();
    press.ghost!.style.transform = `translate(${e.clientX - rect.left + 12}px, ${e.clientY - rect.top + 12}px)`;
    this.setDropTarget(press, this.findDropTarget(press.ids, e.clientX, e.clientY));
  }

  /**
   * ドロップ先。相手の右半分なら「子の末尾」、左半分なら「相手の 1 つ上」。
   * 落とせない場所（動かすノード自身、その子孫、ルートの左半分、子を持てないノードの右半分）は null。
   * 落としても場所が変わらない相手（すでに末尾の子である親の右半分など）は、色を変えるためにそのまま返す。
   */
  private findDropTarget(dragIds: number[], x: number, y: number): DropTarget | null {
    const hit = this.root.ownerDocument.elementFromPoint(x, y);
    const target = this.nodeFromEvent(hit);
    if (!target) return null;
    for (const id of dragIds) {
      const dragged = this.nodes.get(id);
      if (!dragged || isAncestorOrSelf(dragged, target)) return null;
    }
    const view = this.views.get(target.id);
    if (!view) return null;
    const rect = view.el.getBoundingClientRect();
    const zone = x >= rect.left + rect.width / 2 ? "child" : "before";
    if (zone === "child" ? isBlock(target) : !target.parent) return null;
    return { id: target.id, zone };
  }

  private setDropTarget(press: Extract<Press, { kind: "node" }>, target: DropTarget | null): void {
    if (press.target) this.views.get(press.target.id)?.el.classList.remove("hmm-drop-before", "hmm-drop-child");
    press.target = target;
    if (target) this.views.get(target.id)?.el.classList.add("hmm-drop-" + target.zone);
  }

  private onPointerUp(e: PointerEvent): void {
    const press = this.press;
    if (!press || press.pointerId !== e.pointerId) return;
    const drop = press.kind === "node" && press.dragging ? press.target : null;
    const clicked = press.kind === "node" && !press.dragging ? press : null;
    const dragId = press.kind === "node" ? press.id : null;
    const dragIds = press.kind === "node" ? press.ids : [];
    this.cancelPress();
    if (drop && dragId !== null) {
      const nodes = dragIds.map((id) => this.nodes.get(id)).filter((n): n is MapNode => !!n);
      const target = this.nodes.get(drop.id);
      if (nodes.length === dragIds.length && target && this.moveNodes(nodes, target, drop.zone)) {
        // 複数動かしたときは、動かした全部を選んだままにする
        if (dragIds.length === 1) this.selectedId = dragId;
        this.revealId = this.selectedId;
        this.refresh();
      }
    } else if (clicked && e.button === 0) {
      const node = this.nodes.get(clicked.id);
      if (!node) return;
      if (clicked.group) this.select(node);
      // 四角のクリックはチェック、右端の丸と下の印のクリックは開閉。
      // 選んでいるノードのクリックは、子がいれば折りたたみの切り替え、いなければ編集（ルートは F2 だけ）
      if (clicked.zone === "media") this.openViewer(node, clicked.mediaIndex);
      else if (clicked.zone === "check") this.toggleCheck(node);
      else if (clicked.zone === "fold") this.toggleFold(node);
      else if (clicked.wasSelected && !clicked.onLink) {
        if (node.children.length) this.toggleFold(node);
        else if (node.parent) this.edit(node);
      }
    }
  }

  /**
   * ノードを押したまま、動かさずに待った（長押し）。編集に入り、記号を除いた文字の全体を選ぶ。
   * コード・引用・表は、全体を選ぶ。ボタンを離しても、開閉などのクリックの動きは起こさない。
   */
  private onLongPress(press: Extract<Press, { kind: "node" }>): void {
    if (this.press !== press || press.dragging || this.destroyed || this.presenting) return;
    this.cancelPress();
    const node = this.nodes.get(press.id);
    if (!node?.parent) return;
    this.edit(node);
    const ed = this.editing;
    if (!ed || ed.id !== node.id) return;
    const length = (ed.kind === "block" ? (ed.field as HTMLTextAreaElement).value : (ed.field.textContent ?? "")).length;
    const start = ed.kind === "block" ? 0 : Math.min(linePrefix(node).length, length);
    this.setFieldRange(start, length);
    // 押した時点では入力欄ではなかったので、離すまでのマウスの動きで範囲が崩れることがある。
    // 離したときに、同じ範囲を選び直す（その前に打ち始めていたら、何もしない）
    let typed = false;
    const onInput = () => (typed = true);
    const release = () => {
      this.win.removeEventListener("pointerup", release, true);
      this.win.removeEventListener("pointercancel", release, true);
      ed.field.removeEventListener("input", onInput);
      if (this.editing === ed && !typed) this.setFieldRange(start, length);
    };
    ed.field.addEventListener("input", onInput);
    this.win.addEventListener("pointerup", release, true);
    this.win.addEventListener("pointercancel", release, true);
  }

  private cancelPress(): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (this.root.hasPointerCapture(press.pointerId)) this.root.releasePointerCapture(press.pointerId);
    this.root.classList.remove("is-panning", "is-dragging");
    if (press.kind === "node") {
      this.win.clearTimeout(press.timer);
      this.setDropTarget(press, null);
      press.ghost?.remove();
      for (const id of press.ids) this.views.get(id)?.el.classList.remove("is-dragging");
    }
  }

  private onContextMenu(e: MouseEvent): void {
    // プレゼン中は、メニューを出さない
    if (this.presenting) return void e.preventDefault();
    const target = e.target as HTMLElement;
    const field = target.closest<HTMLElement>(".hmm-field");
    if (field) {
      // 編集中の入力欄。編集を続けたまま、文字のためのメニューを開く
      e.preventDefault();
      if (this.editing?.field !== field) return;
      const rect = field.getBoundingClientRect();
      this.openEditMenu(e.button === 2 ? { x: e.clientX, y: e.clientY } : { x: rect.left + 8, y: rect.bottom + 2 });
      return;
    }
    const node = this.nodeFromEvent(target);
    if (e.button !== 2) {
      // キーから出た contextmenu。選んでいるノードのメニューを、1 回のキーにつき 1 つだけ開く
      e.preventDefault();
      const key = this.menuKey;
      if (key?.opened) return;
      if (key) key.opened = true;
      this.openMenu();
      return;
    }
    if (!node) return;
    e.preventDefault();
    this.endEditing(true);
    const current = this.nodes.get(node.id);
    if (!current) return;
    // 複数選んでいる中の 1 つを右クリックしたときは、選択をそのままにする（まとめてコピー・カット・削除できる）
    if (!this.picked.includes(current.id)) this.select(current);
    this.focus();
    this.host.showNodeMenu(current, { x: e.clientX, y: e.clientY });
  }

  private onWheel(e: WheelEvent): void {
    // 入力欄の中はそのままスクロールさせる
    const field = (e.target as HTMLElement).closest?.("textarea");
    if (field && field.scrollHeight > field.clientHeight) return;
    e.preventDefault();
    this.centerKeep = null;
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

/**
 * 親の右端 (x1, y1) から子の左端 (x2, y2) までの枝。両端で水平になる 3 次ベジェ曲線 1 本で、下線となめらかにつながる。
 * 制御点を端から離すほど、端での曲がりがゆるくなる。上下に離れた相手ほど遠くに置いて、角を丸くする
 * （近い相手まで遠くに置くと、途中で折れたように見えるので、離れ方に合わせて変える）。
 */
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const w = x2 - x1;
  const steep = Math.abs(y2 - y1) / Math.max(1, Math.abs(w));
  const k = 0.5 + 0.28 * Math.min(1, Math.max(0, (steep - 0.5) / 2.5));
  const dx = w * k;
  return `M${r(x1)},${r(y1)} C${r(x1 + dx)},${r(y1)} ${r(x2 - dx)},${r(y2)} ${r(x2)},${r(y2)}`;
}

/** 枠で囲んで見せるノード（ルートと見出し）。下線を引かず、枝は枠の左右の中央につなぐ。 */
function isBoxed(node: MapNode): boolean {
  return !node.parent || node.kind === "heading";
}

/** 折りたたみ状態を覚えるときの、ノードの名前。 */
function foldKey(node: MapNode): string {
  return node.parent ? titlePath(node) : ROOT_FOLD;
}

const r = (n: number): number => Math.round(n * 100) / 100;

/** 入力欄の右クリックで、選んでいる範囲を変えない。 */
function keepRangeOnRightPress(e: MouseEvent): void {
  if (e.button === 2) e.preventDefault();
}

function insertText(area: HTMLTextAreaElement, start: number, end: number, text: string): void {
  area.setSelectionRange(start, end);
  // execCommand は入力欄の Undo 履歴に残る。使えない環境では直接書き換える
  const doc = area.ownerDocument;
  const ok = text === "" ? start === end || execDelete(doc) : execInsert(doc, text);
  if (!ok) {
    area.setRangeText(text, start, end, "end");
  }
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
