// Port types: the ports to the outside (what the map asks of the Obsidian view around it) and the ports between parts.
// Parts (src/ui/parts/) do not import other parts. They receive the other side through the types here.
// Each part writes, in its Needs at the top, "who it uses and which of their methods" with Pick. The coordinator (mind-map.ts) creates the parts and passes them.
import type { Mark, RangeMark } from "../domain/markdown";
import type { MediaKind } from "../domain/media";
import type { Direction } from "../domain/navigation";
import type { IndentUnit, ReadonlyNode, Zone } from "../domain/tree";
import type { StringKey } from "./i18n";

// ------------------------------------------------------------------ Settings and values passed around

export interface MapOptions {
  /** The number of characters per line (full-width). Longer text wraps inside the node. */
  nodeMaxChars: number;
  /** 0 means no limit. */
  bodyMaxHeight: number;
  animate: boolean;
  /** Whether the tools and icons panel is open. */
  paletteOpen: boolean;
  /** The indent used for newly written nested lines in a note that has none. */
  defaultIndent: IndentUnit;
}

/**
 * The kind of device. `tablet` and `phone` are Obsidian's mobile app, where a finger is the main input.
 * It is not part of the options because it is not a setting (the options are stored as they are).
 */
export type Device = "desktop" | "tablet" | "phone";

/** The view state remembered per file. */
export interface ViewState {
  scale: number;
  /** The point on the map seen at the center of the screen. */
  x: number;
  y: number;
  /** The selected node: the list of child indexes from the root. */
  selected: number[];
}

/** A message shown at the bottom right of the map. */
export interface MapMessage {
  /** Replaces the text in place. If ms is greater than 0, it starts to disappear after that time. */
  set(message: string, ms?: number): void;
  /** Dismisses it with a fade-out. */
  hide(): void;
}

export type EditAction = "delete" | "selectAll" | RangeMark;

/** The current state and operations passed to the menu of the input field being edited. */
export interface EditMenu {
  /** Whether a range is selected. If not, only "Select all" is enabled. */
  hasSelection: boolean;
  /** Whether bold, italic, highlight and inline code are offered (not in code blocks or on the root). */
  formats: boolean;
  /** The selected text (for cut and copy). */
  selectedText: string;
  run(action: EditAction): void;
  /** Inserts text at the caret (paste). */
  insert(text: string): void;
  /** The menu closed. Return focus and the range to the input field. */
  close(): void;
}

/** A link target suggested for "[[". */
export interface LinkSuggestion {
  /** The name shown in the list. */
  title: string;
  /** The dimmed note shown next to the name (a folder, for example). Empty if none. */
  note: string;
  /** The text that replaces from "[[" when chosen ([[name]] and so on). */
  insert: string;
}

/** One displayable image or video in a node. */
export interface MediaItem {
  /** The target as written in the embed (a link text or a path). */
  link: string;
  url: string;
  kind: MediaKind;
  name: string;
}

/** The input field being edited. */
export interface Editing {
  readonly id: number;
  readonly kind: "title" | "block";
  readonly field: HTMLElement;
  /** Whether range marks can be used (not in code blocks or on the root). */
  readonly formats: boolean;
}

export type Translate = (key: StringKey) => string;

// ------------------------------------------------------------------ Ports to the outside (by purpose)

export interface MarkdownPort {
  /** Renders Markdown into el. done resolves when rendering finishes; dispose cleans up. */
  renderMarkdown(markdown: string, el: HTMLElement): { done: Promise<unknown>; dispose: () => void };
}

export interface ResourcePort {
  /** Gets the URL used to display the target of an image or video embed. null if not found. */
  resolveMedia(link: string): string | null;
  /** Reads the image file an embed points to, to make the reduced copy kept for its thumbnail. null for outside addresses and files not found. */
  readMedia(link: string): Promise<ArrayBuffer | null>;
}

export interface FilePort {
  /**
   * Turns imported files into the text to write in a node, one per file (![[name.png]] for images and videos, [[name.pdf]] and the like for others).
   * Files outside the vault are copied into the vault. pasted is whether they came from the clipboard (the naming differs).
   */
  importFiles(files: File[], pasted: boolean): Promise<string[]>;
  /**
   * The text to write in a node for vault files dragged from inside Obsidian (from the file explorer, for example).
   * null if nothing like that is being dragged. Nothing is copied.
   */
  draggedLinks(event: DragEvent): string[] | null;
}

export interface MenuPort {
  /** Opens the node menu at the screen position at. */
  showNodeMenu(node: ReadonlyNode, at: { x: number; y: number }): void;
  /** Opens the menu of the whole map (undo, redo, search, fit, folds, presentation, Markdown) at the screen position at. */
  showMapMenu(at: { x: number; y: number }): void;
  /** Opens the menu of the input field being edited at the screen position at. */
  showEditMenu(menu: EditMenu, at: { x: number; y: number }): void;
}

export interface LinkPort {
  /** Link targets matching query, the text typed after "[[". Returned best match first. */
  suggestLinks(query: string): LinkSuggestion[];
}

/** What the outside remembers. */
export interface StorePort {
  /** The document's content changed (a save is needed). */
  onChange(): void;
  onFoldChange(): void;
  /** The zoom, position or selection changed (once, batched after a short wait). */
  onViewChange(): void;
  /** The panel was opened or collapsed. */
  onPaletteToggle(open: boolean): void;
}

export interface NotePort {
  /** The title of the root (the file name) was edited. */
  renameRoot(title: string): void;
}

export interface DisplayPort {
  /** The zoom changed (1 is 100%). Used for the zoom display in the header. */
  onScaleChange(scale: number): void;
}

export interface PresentationPort {
  /** Esc was pressed while presenting (please end it). */
  exit(): void;
}

/** What the map asks the outside (the Obsidian view) to do. */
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
  device: Device;
  t: Translate;
}

// ------------------------------------------------------------------ Ports between parts

/** The coordinator. */
export interface MapPort {
  /** The tree changed. Sync the node elements, count search matches again, reflect on the panel and schedule a layout. */
  refresh(): void;
}

/** Viewport (zoom, pan, fit). */
export interface ViewportPort {
  readonly tx: number;
  readonly ty: number;
  readonly scale: number;
  /** Applies the current zoom and position to the screen. */
  applyTransform(): void;
  /** Sets the position to (tx, ty) and applies it to the screen. */
  moveTo(tx: number, ty: number): void;
  /** Pans the view (the map moves by dx, dy). */
  panBy(dx: number, dy: number): void;
  /** Two fingers moved: zooms by factor around the point between them (client coordinates), after moving the view by (dx, dy). */
  pinch(clientX: number, clientY: number, factor: number, dx: number, dy: number): void;
  /**
   * Decides how the fit requested for the next layout fits. whole: the whole map like "Fit to view", and again on every layout
   * for a while, until the user pans or zooms. Not whole: like a note opened for the first time, once.
   */
  fitOnLayout(whole: boolean): void;
  /**
   * Carries the view on after a fast swipe or pinch: it keeps moving at (vx, vy) px per ms and zooming at zoom
   * (change of the logarithm of the zoom per ms) around a client point, more and more slowly, until it stops.
   */
  glide(vx: number, vy: number, zoom: number, clientX: number, clientY: number): void;
  /** Stops a pan that is in motion (animated, or carried on after a swipe or pinch). */
  stopPan(): void;
  /** Stops keeping the centered node centered. */
  releaseCenter(): void;
  /** On the first layout after opening or after a requested fit, restores the previous view state. If there is none, fits everything. */
  restoreOrFit(width: number, height: number): void;
  /** Reports the pane's size on every layout. If the size changed, the point seen at the center stays at the center. */
  resized(width: number, height: number): void;
  /** Shifts the view so that a node that moved by (dx, dy) on the map does not move on screen. */
  follow(dx: number, dy: number): void;
  /** When a node is off screen, shifts the view until it is visible. */
  reveal(id: number, animate: boolean): void;
  /** Centers the node id and keeps it there for a while. When id is null, re-centers the node being kept. */
  settleCenter(id: number | null, animate: boolean): void;
  /** Makes the view right after opening the baseline for notifications (merely opening does not notify the outside). */
  markBaseline(): void;
  /** Advances the pan animation and what is carried on after a swipe or pinch one frame. true if either continues. */
  stepPan(now: number): boolean;
  /** If the view state differs from what was last reported, tells the outside after a short wait. */
  noteView(): void;
}

/** Layout (measure, place, animate). */
export interface LayoutPort {
  /** Right after opening, before the first positions are decided. */
  readonly needsFit: boolean;
  /** Runs the layout again before the next paint. */
  schedule(): void;
  /** Brings this node into view on the next layout (does not schedule one). */
  show(id: number): void;
  /** Centers this node on screen on the next layout. */
  centerOn(id: number): void;
  /** Fits everything again on the next layout. waitMs is the longest to wait for Markdown rendering (0 does not wait). */
  requestFit(waitMs: number): void;
  /** Starts the animation frames (node movement and view panning). */
  animate(): void;
  /** Places a node at its position. If animate is false, at once. */
  place(animate: boolean): void;
  /** Waits for pending rendering and for the next placement to finish. */
  idle(): Promise<void>;
}

/** Lines. */
export interface EdgesPort {
  draw(): void;
  remove(id: number): void;
  /** The head of the branch being exported. Its line is the underline only, without the curve from the parent. */
  setExportTop(id: number | null): void;
}

/** Node elements. */
export interface NodesPort {
  /** The number of Markdown renderings in progress. */
  readonly pending: number;
  /** Syncs one node's element with the tree. */
  sync(node: ReadonlyNode, depth: number): void;
  /** Whether it is tall code, a tall quote or a tall table (exceeding the maximum height). */
  isLong(node: ReadonlyNode): boolean;
  /** Whether it is open: for a node with children, not folded; for tall code, quotes and tables, shown in full. */
  isOpen(node: ReadonlyNode): boolean;
  /** Shows tall code, a quote or a table in full. */
  expand(id: number): void;
  /** Toggles tall code, a quote or a table between shown in full and cut at the maximum height. */
  toggleExpanded(id: number): void;
  /** While the export picture is being made. Removes the look of the selection. */
  setExporting(on: boolean): void;
}

/** Thumbnails, and the image and video viewer. */
export interface ThumbsPort {
  /** The displayable images and videos in a node's text. rest is the text without them. */
  mediaOf(node: ReadonlyNode): { rest: string; items: MediaItem[] };
  draw(el: HTMLElement, items: MediaItem[]): void;
  /** Swaps the placeholders inside tables and quotes for thumbnails. */
  placeIn(el: HTMLElement, items: MediaItem[]): void;
  /** Opens the index-th image or video of a node in the viewer. */
  openViewer(node: ReadonlyNode, index?: number): void;
  readonly viewerOpen: boolean;
  /** Keys while the viewer is open. */
  viewerKey(e: KeyboardEvent): boolean;
}

/** Input fields. */
export interface InputPort {
  readonly editing: Editing | null;
  /** Focuses the map (while editing, focus stays in the input field). */
  focus(): void;
  /** Starts editing. initial is the field's initial content. */
  start(node: ReadonlyNode, kind: "title" | "block", initial?: string, whole?: boolean): void;
  /** Commits the open input field as Enter does. Nothing when there is none. */
  commit(): void;
}

/** The edit buttons at the bottom left on a phone or a tablet. */
export interface EditBarPort {
  /** Matches the buttons to the selection and to whether an input field is open. */
  update(): void;
}

/** Suggestions for "[[". */
export interface SuggestPort {
  readonly isOpen: boolean;
  /** If there is an unclosed "[[" before the caret, shows suggestions matching the text after it. Otherwise closes. */
  update(field: HTMLElement): void;
  move(delta: number): void;
  /** Inserts the chosen suggestion. */
  acceptCurrent(field: HTMLElement): void;
  close(): void;
}

/** The range and marks of the input field. */
export interface RangePort {
  /** Whether the input field's menu is open. During this, losing focus does not commit. */
  readonly holding: boolean;
  /** Input ended. Drop what was remembered for the menu. */
  release(): void;
  setFieldRange(start: number, end: number): void;
  /** Toggles a mark on the selected range while editing. */
  formatRange(mark: RangeMark): void;
  /** Inserts text at the caret of the input field being edited. */
  insertText(text: string): void;
  /** Opens the menu of the input field being edited. */
  openEditMenu(at: { x: number; y: number }): void;
}

/** Keys. */
export interface KeysPort {
  /** Among the keys that reach the input field being edited, those the map side takes (marks, search). true if taken. */
  fieldKey(e: KeyboardEvent): boolean;
  /** Search keys. true if taken. */
  searchKey(e: KeyboardEvent): boolean;
  /** A contextmenu fired by a key. Opens the menu of the selected node, just one per key press. */
  openMenuOnce(): void;
}

/** Importing files and links. */
export interface DropPort {
  /** Adds the imported files as the last children of the node, one node per file. */
  addFiles(files: File[], node?: ReadonlyNode, pasted?: boolean): Promise<void>;
  /** Inserts the embed or link text of the imported files at the caret of the input field being edited. */
  insertFiles(files: File[], pasted: boolean): Promise<void>;
}

/** The messages at the bottom right. */
export interface MessagesPort {
  show(message: string, ms?: number): MapMessage;
}

/** Search. */
export interface FinderPort {
  readonly isOpen: boolean;
  /** Whether the key's target is the input of the search bar. */
  isField(target: EventTarget | null): boolean;
  open(): void;
  close(): void;
  /** Finds and jumps. 0 is from the current position, 1 is next, -1 is previous. */
  run(dir: 0 | 1 | -1): void;
  /** The tree changed. If the bar is showing, count the matches again. */
  recount(): void;
  updateCount(): void;
  /** If the bar is showing, repaint the matches in the visible nodes. */
  repaint(): void;
}

/** Panel. */
export interface PanelPort {
  /** Reflects the icons and marks of the selected nodes on the panel. */
  update(): void;
  /** The map outside the panel was pressed. On a phone the open panel collapses. */
  pressOutside(): void;
}

/** Commands from the screen: the editor's commands plus the screen's follow-up (bring into view, start input, notify). */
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
  /** Moving with the arrow keys. */
  navigate(dir: Direction): void;
  /** Ctrl/Cmd + arrows: up and down reorder among siblings, right moves a level down, left moves a level up. */
  shift(dir: Direction): void;
  /** Shift+↑↓: moves to the neighbor and adds the nodes passed to the selection. */
  extend(up: boolean): void;
  /** Jumps to a node: unfolds its folded ancestors, selects it and centers it on screen. */
  jumpTo(node: ReadonlyNode): void;
}
