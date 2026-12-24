// 窓口の型。外への窓口（マップが、外側の Obsidian のビューに頼む物）と、部品どうしの窓口。
// 部品（src/ui/parts/）は、ほかの部品を import しない。相手の口は、ここの型で受け取る。
// 部品は、冒頭の Needs に「使う相手と、その中の使うメソッド」を Pick で書く。まとめ役（mind-map.ts）が、部品を作って渡す。
import type { Mark, RangeMark } from "../domain/markdown";
import type { MediaKind } from "../domain/media";
import type { Direction } from "../domain/navigation";
import type { IndentUnit, ReadonlyNode, Zone } from "../domain/tree";
import type { StringKey } from "./i18n";

// ------------------------------------------------------------------ 設定と、受け渡す値

export interface MapOptions {
  /** 1 行に収める文字数（全角）。これより長い文字はノードの中で折り返す。 */
  nodeMaxChars: number;
  /** 0 で無制限。 */
  bodyMaxHeight: number;
  animate: boolean;
  /** 道具とアイコンのパネルを開いているか。 */
  paletteOpen: boolean;
  /** 入れ子の行が無いノートで、新しく書く入れ子の行に使う字下げ。 */
  defaultIndent: IndentUnit;
}

/** ファイルごとに覚えておく、表示の状態。 */
export interface ViewState {
  scale: number;
  /** 画面の中央に見えている、マップ上の点。 */
  x: number;
  y: number;
  /** 選んでいるノード。ルートからの、子の番号の並び。 */
  selected: number[];
}

/** マップの右下に出したメッセージ。 */
export interface MapMessage {
  /** その場で文を入れ替える。ms が 0 より大きければ、その時間で消え始める。 */
  set(message: string, ms?: number): void;
  /** フェードアウトで消す。 */
  hide(): void;
}

export type EditAction = "delete" | "selectAll" | RangeMark;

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

/** 「[[」で出すリンク先の候補。 */
export interface LinkSuggestion {
  /** 一覧に見せる名前。 */
  title: string;
  /** 名前の横に薄く見せる補足（フォルダなど）。無ければ空。 */
  note: string;
  /** 選んだときに「[[」から置き換える文字（[[名前]] など）。 */
  insert: string;
}

/** ノードの中の、表示できる画像や動画 1 つ。 */
export interface MediaItem {
  url: string;
  kind: MediaKind;
  name: string;
}

/** 編集中の入力欄。 */
export interface Editing {
  readonly id: number;
  readonly kind: "title" | "block";
  readonly field: HTMLElement;
  /** 範囲の書式を使えるか（コードブロックとルートでは使えない）。 */
  readonly formats: boolean;
}

export type Translate = (key: StringKey) => string;

// ------------------------------------------------------------------ 外への窓口（目的ごと）

export interface MarkdownPort {
  /** Markdown を el の中に描画する。done は描画完了、dispose は後始末。 */
  renderMarkdown(markdown: string, el: HTMLElement): { done: Promise<unknown>; dispose: () => void };
}

export interface ResourcePort {
  /** 画像や動画の埋め込みの先から、表示に使う URL を得る。見つからなければ null。 */
  resolveMedia(link: string): string | null;
}

export interface FilePort {
  /**
   * 持ち込まれたファイルを、ノードに書く文字にして、ファイルごとに返す（画像と動画は ![[名前.png]]、ほかは [[名前.pdf]] など）。
   * 保管庫の外のファイルは、保管庫にコピーする。pasted は、クリップボードから来たかどうか（名前の付け方が変わる）。
   */
  importFiles(files: File[], pasted: boolean): Promise<string[]>;
  /**
   * Obsidian の中から運んでいる保管庫のファイル（ファイルの一覧からのドラッグなど）の、ノードに書く文字。
   * そういう物を運んでいなければ null。コピーはしない。
   */
  draggedLinks(event: DragEvent): string[] | null;
}

export interface MenuPort {
  /** ノードのメニューを、画面上の位置 at に開く。 */
  showNodeMenu(node: ReadonlyNode, at: { x: number; y: number }): void;
  /** 編集中の入力欄のメニューを、画面上の位置 at に開く。 */
  showEditMenu(menu: EditMenu, at: { x: number; y: number }): void;
}

export interface LinkPort {
  /** 「[[」の後ろに打った文字 query に合うリンク先の候補。合う順に並べて返す。 */
  suggestLinks(query: string): LinkSuggestion[];
}

/** 外側が覚えておく物。 */
export interface StorePort {
  /** 文書の内容が変わった（保存が必要）。 */
  onChange(): void;
  onFoldChange(): void;
  /** 倍率・位置・選択が変わった（少し待ってから、まとめて 1 回）。 */
  onViewChange(): void;
  /** パネルを開いた・たたんだ。 */
  onPaletteToggle(open: boolean): void;
}

export interface NotePort {
  /** ルート（ファイル名）のタイトルが編集された。 */
  renameRoot(title: string): void;
}

export interface DisplayPort {
  /** 倍率が変わった（1 が 100%）。ヘッダーの倍率の表示に使う。 */
  onScaleChange(scale: number): void;
}

export interface PresentationPort {
  /** プレゼン中に Esc が押された（終わらせてほしい）。 */
  exit(): void;
}

/** マップが外側（Obsidian のビュー）に頼む処理。 */
export interface MapHost {
  markdown: MarkdownPort;
  resources: ResourcePort;
  files: FilePort;
  menus: MenuPort;
  links: LinkPort;
  store: StorePort;
  note: NotePort;
  presentation: PresentationPort;
  display: DisplayPort;
  t: Translate;
}

// ------------------------------------------------------------------ 部品どうしの窓口

/** まとめ役。 */
export interface MapPort {
  /** 木が変わった。ノードの要素を合わせ、検索の一致を数え直し、パネルに映し、レイアウトを予約する。 */
  refresh(): void;
}

/** 表示位置（倍率、送る、合わせる）。 */
export interface ViewportPort {
  readonly tx: number;
  readonly ty: number;
  readonly scale: number;
  /** 今の倍率と位置を、画面に当てる。 */
  applyTransform(): void;
  /** 表示位置を (tx, ty) にして、画面に当てる。 */
  moveTo(tx: number, ty: number): void;
  /** 表示位置を送る（マップが dx, dy だけ動く）。 */
  panBy(dx: number, dy: number): void;
  /** 動いている途中の送りを止める。 */
  stopPan(): void;
  /** 中央に置いたノードを、中央に保つのをやめる。 */
  releaseCenter(): void;
  /** 開いた直後の最初のレイアウトで、前回の表示の状態に戻す。無ければ、全体が収まるようにする。 */
  restoreOrFit(width: number, height: number): void;
  /** レイアウトのたびに、ペーンの大きさを知らせる。大きさが変わっていたら、中央に見えていた点を、中央に保つ。 */
  resized(width: number, height: number): void;
  /** マップの上で (dx, dy) だけ動いたノードが、画面の上では動かないように、表示位置をずらす。 */
  follow(dx: number, dy: number): void;
  /** ノードが画面の外にあるとき、見える位置まで表示をずらす。 */
  reveal(id: number, animate: boolean): void;
  /** id のノードを中央に置き、しばらく保つ。id が null のときは、保っているノードを中央に置き直す。 */
  settleCenter(id: number | null, animate: boolean): void;
  /** 開いた直後の表示を、知らせの基準にする（開いただけでは、外側に知らせない）。 */
  markBaseline(): void;
  /** 送りの動きを 1 コマ進める。まだ続くなら true。 */
  stepPan(now: number): boolean;
  /** 表示の状態が、前に知らせたものから変わっていれば、少し待ってから外側に知らせる。 */
  noteView(): void;
}

/** レイアウト（測る、置く、動かす）。 */
export interface LayoutPort {
  /** 開いた直後で、まだ最初の位置を決めていない。 */
  readonly needsFit: boolean;
  /** 次の描画の前に、レイアウトをやり直す。 */
  schedule(): void;
  /** 次のレイアウトで、このノードを見える位置に入れる（予約はしない）。 */
  show(id: number): void;
  /** 次のレイアウトで、このノードを画面の中央に置く。 */
  centerOn(id: number): void;
  /** 次のレイアウトで、全体を合わせ直す。waitMs は、Markdown の描画を待つ上限（0 は待たない）。 */
  requestFit(waitMs: number): void;
  /** 動きのコマ送りを始める（ノードの移動と、表示位置の送り）。 */
  animate(): void;
  /** ノードを位置に置く。animate が false なら、その場で置く。 */
  place(animate: boolean): void;
  /** 描画の待ちと、次の配置が済むまで待つ。 */
  idle(): Promise<void>;
}

/** 線。 */
export interface EdgesPort {
  draw(): void;
  remove(id: number): void;
  /** エクスポートしている枝の先頭。その線は、親からの曲線を除いて下線だけにする。 */
  setExportTop(id: number | null): void;
}

/** ノードの要素。 */
export interface NodesPort {
  /** 描いている途中の Markdown の数。 */
  readonly pending: number;
  /** ノード 1 つの要素を、木に合わせる。 */
  sync(node: ReadonlyNode, depth: number): void;
  /** 縦に長いコード・引用・表（最大の高さを超える物）かどうか。 */
  isLong(node: ReadonlyNode): boolean;
  /** 開いているか。子のあるノードは折りたたんでいないとき、縦に長いコード・引用・表は全体を見せているとき。 */
  isOpen(node: ReadonlyNode): boolean;
  /** 縦に長いコード・引用・表の、全体を見せる。 */
  expand(id: number): void;
  /** 縦に長いコード・引用・表の、全体を見せるか最大の高さで切るかを切り替える。 */
  toggleExpanded(id: number): void;
  /** エクスポートの絵を作っている間。選択の見た目を外す。 */
  setExporting(on: boolean): void;
}

/** サムネイルと、画像と動画のモーダル。 */
export interface ThumbsPort {
  /** ノードの文字の中の、表示できる画像と動画。rest は、それを除いた文字。 */
  mediaOf(node: ReadonlyNode): { rest: string; items: MediaItem[] };
  draw(el: HTMLElement, items: MediaItem[]): void;
  /** 表と引用の中の目印を、サムネイルに差し替える。 */
  placeIn(el: HTMLElement, items: MediaItem[]): void;
  /** ノードの index 番目の画像や動画を、モーダルで開く。 */
  openViewer(node: ReadonlyNode, index?: number): void;
  readonly viewerOpen: boolean;
  /** モーダルを開いている間のキー。 */
  viewerKey(e: KeyboardEvent): boolean;
}

/** 入力欄。 */
export interface InputPort {
  readonly editing: Editing | null;
  /** マップにフォーカスを置く（編集中は、入力欄のまま）。 */
  focus(): void;
  /** 編集に入る。initial は入力欄の最初の中身。 */
  start(node: ReadonlyNode, kind: "title" | "block", initial?: string, whole?: boolean): void;
}

/** 「[[」の候補。 */
export interface SuggestPort {
  readonly isOpen: boolean;
  /** カーソルの手前に閉じていない「[[」があれば、その後ろの文字に合う候補を出す。無ければ閉じる。 */
  update(field: HTMLElement): void;
  move(delta: number): void;
  /** 選んでいる候補を入れる。 */
  acceptCurrent(field: HTMLElement): void;
  close(): void;
}

/** 入力欄の範囲と書式。 */
export interface RangePort {
  /** 入力欄のメニューを開いている間か。この間は、フォーカスが外れても確定しない。 */
  readonly holding: boolean;
  /** 入力が終わった。メニューのための覚えを捨てる。 */
  release(): void;
  setFieldRange(start: number, end: number): void;
  /** 編集中に、選んでいる範囲の書式を切り替える。 */
  formatRange(mark: RangeMark): void;
  /** 編集中の入力欄の、カーソルの位置に文字を入れる。 */
  insertText(text: string): void;
  /** 編集中の入力欄のメニューを開く。 */
  openEditMenu(at: { x: number; y: number }): void;
}

/** キー。 */
export interface KeysPort {
  /** 編集中の入力欄に届いたキーのうち、マップの側で受ける物（書式、検索）。受けたら true。 */
  fieldKey(e: KeyboardEvent): boolean;
  /** 検索のキー。受けたら true。 */
  searchKey(e: KeyboardEvent): boolean;
  /** キーから出た contextmenu。選んでいるノードのメニューを、1 回のキーにつき 1 つだけ開く。 */
  openMenuOnce(): void;
}

/** ファイルとリンクの持ち込み。 */
export interface DropPort {
  /** 持ち込まれたファイルを、ノードの子の末尾に、1 ファイル 1 ノードで足す。 */
  addFiles(files: File[], node?: ReadonlyNode, pasted?: boolean): Promise<void>;
  /** 編集中の入力欄の、カーソルの位置に、持ち込まれたファイルの埋め込みやリンクの文字を入れる。 */
  insertFiles(files: File[], pasted: boolean): Promise<void>;
}

/** 右下のメッセージ。 */
export interface MessagesPort {
  show(message: string, ms?: number): MapMessage;
}

/** 検索。 */
export interface FinderPort {
  readonly isOpen: boolean;
  /** キーの届いた先が、検索の欄の入力欄か。 */
  isField(target: EventTarget | null): boolean;
  open(): void;
  close(): void;
  /** 探して飛ぶ。0 は今の位置から、1 は次、-1 は前。 */
  run(dir: 0 | 1 | -1): void;
  /** 木が変わった。欄が出ていれば、一致を数え直す。 */
  recount(): void;
  updateCount(): void;
  /** 欄が出ていれば、見えているノードの中の一致を塗り直す。 */
  repaint(): void;
}

/** パネル。 */
export interface PanelPort {
  /** 選んでいるノードに付いているアイコンと書式を、パネルに映す。 */
  update(): void;
}

/** 画面からの命令。editor の命令に、画面の後始末（見える位置に入れる、入力を始める、知らせる）を足した物。 */
export interface CommandsPort {
  select(node: ReadonlyNode, reveal?: boolean): void;
  addChild(parent?: ReadonlyNode): void;
  addSibling(node?: ReadonlyNode, before?: boolean): void;
  edit(node?: ReadonlyNode, initial?: string): void;
  deleteSelection(): void;
  toggleFormat(mark: Mark): void;
  toggleNodeIcon(id: string): void;
  selection(): ReadonlyNode[];
  copyText(nodes?: ReadonlyNode[]): string;
  pasteText(text: string, node?: ReadonlyNode): void;
  toggleCheck(node?: ReadonlyNode): void;
  toggleFold(node?: ReadonlyNode): void;
  undo(): void;
  redo(): void;
  moveNode(node: ReadonlyNode, target: ReadonlyNode, zone: Zone, notify?: boolean): boolean;
  /** 矢印キーでの移動。 */
  navigate(dir: Direction): void;
  /** Ctrl/Cmd + 矢印: 上下は兄弟内の並べ替え、右はチャンクダウン、左はチャンクアップ。 */
  shift(dir: Direction): void;
  /** Shift+↑↓: 隣へ移り、通ったノードを選択に足す。 */
  extend(up: boolean): void;
  /** ノードへ飛ぶ。折りたたまれた先祖を開き、選び、画面の中央に置く。 */
  jumpTo(node: ReadonlyNode): void;
}
