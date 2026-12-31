// Port types between parts: what parts ask of each other. The ports to the outside are in host.ts.
// Parts (src/ui/parts/) do not import other parts. They receive the other side through the types here.
// Each part writes, in its Needs at the top, "who it uses and which of their methods" with Pick. The coordinator (mind-map.ts) creates the parts and passes them.
import type { Mark, RangeMark } from "../../domain/markdown";
import type { MediaKind } from "../../domain/media";
import type { ReadonlyNode, Zone } from "../../domain/tree";
import type { MapView } from "../../editor/history";
import type { ActionName } from "../../editor/input-rules";
import type { Box } from "../rules/camera";
import type { CommandName, CommandState, ShownCommand } from "../rules/commands";
import type { MapMessage, ViewState } from "./host";

// ------------------------------------------------------------------ Values passed around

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
  /** The height of the pane that can be seen. Less than the pane's own height while an on-screen keyboard covers its lower part. */
  visibleHeight(): number;
  /** Applies the current zoom and position to the screen. */
  applyTransform(): void;
  /** Sets the position to (tx, ty) and applies it to the screen. */
  moveTo(tx: number, ty: number): void;
  /** Pans the view (the map moves by dx, dy). */
  panBy(dx: number, dy: number): void;
  /** Two fingers moved: zooms by factor around the point between them (client coordinates), after moving the view by (dx, dy). */
  pinch(clientX: number, clientY: number, factor: number, dx: number, dy: number): void;
  /** Fits the whole map ("Fit to view"). */
  fit(): void;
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
  /** The map was pressed. Stops keeping the centered node centered, refitting, and what is carried on after a swipe or pinch. */
  releaseCenter(): void;
  /** The current zoom, position and selection. A view waiting to be put back counts as the current one. null when not on screen, and while a fit is waiting. */
  getViewState(): ViewState | null;
  /**
   * Puts this view back on the next layout, instead of the fit requested for it (`LayoutPort.requestFit`). null drops one given here
   * before that is still waiting, but not the remembered view of a note that is being loaded.
   */
  returnTo(view: MapView | null): void;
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
  /** The layout was held for so long (ms): the refitting goes on for as much longer. */
  extendRefit(ms: number): void;
  /** Makes the view right after opening the baseline for notifications (merely opening does not notify the outside). */
  markBaseline(): void;
  /** The first view after opening is to be told as well, although nothing moved (the note chose the selection). */
  reportFirstView(): void;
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
  /** Waits for pending rendering and for the next placement to finish. While the layout is held it waits for the release too. */
  idle(): Promise<void>;
  /**
   * While true, nothing is laid out: the tree has nodes whose elements are not made yet. What is asked for meanwhile is kept for the
   * layout that the release schedules. The time held does not count as time waited for rendering, nor as time of refitting.
   */
  hold(on: boolean): void;
}

/** The spinner while many nodes are prepared. While it shows, keys, the pointer and the wheel do nothing on the map. */
export interface BusyPort {
  /** Work is waiting for the spinner to be painted. */
  readonly waiting: boolean;
  /** Whether what arrives at this element (null: nowhere in particular) does nothing now. What is typed in the search field goes on. */
  blocks(target: EventTarget | null): boolean;
  /** Shows the spinner, does the work once it has been painted, and takes it away when the layout has settled. The layout is held until the work is done. */
  run(work: () => void): void;
  /** Does the waiting work now and takes the spinner away, before something needs the new elements (to open an input field, for example). */
  flush(): void;
  /** Takes the spinner away, and drops the work that is still waiting. */
  end(): void;
}

/** What is drawn: on a large map only what is near the pane. */
export interface DrawnPort {
  /**
   * Whether only what is near the pane is drawn now. While it is, the layout and the lines only note the new places; what is drawn gets
   * them from the next `update`.
   */
  readonly on: boolean;
  /**
   * Decides again what is drawn, after the view or the places changed, and writes the places of what is. pane: its size, when it has
   * just been read from the screen (it is remembered).
   */
  update(pane?: { width: number; height: number }): void;
  /** Draws this node now, before something needs its element on the screen (to focus it, for example). */
  draw(id: number): void;
  /** While true, everything is drawn (an export copies the map). After false, the next `update` decides again. */
  showAll(on: boolean): void;
}

/** Lines. */
export interface EdgesPort {
  /** Matches the lines to the tree and to the places of the nodes. */
  draw(): void;
  /** Draws only the lines that reach into this part of the map. null: all of them. */
  drawIn(area: Box | null): void;
  remove(id: number): void;
  /** The head of the branch being copied for an export. Its line is the underline only, without the curve from the parent. */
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
  /** Whether a drawn node has another size on the page than the one measured last, or had one since `measureAll`. */
  sizesDiffer(scale: number): boolean;
  /** Has the next layout measure every node, also the ones that are not drawn. */
  measureAll(): void;
  /** Shows tall code, a quote or a table in full. */
  expand(id: number): void;
  /** Toggles tall code, a quote or a table between shown in full and cut at the maximum height. */
  toggleExpanded(id: number): void;
}

/** Thumbnails, and the image and video viewer. */
export interface ThumbsPort {
  /** The displayable images and videos in a node's text. rest is the text without them. */
  mediaOf(node: ReadonlyNode): { rest: string; items: MediaItem[] };
  draw(el: HTMLElement, items: MediaItem[]): void;
  /** Puts the thumbnails at the end of the cells of a table, or of a quote, by the placeholders in it. */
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

/** The buttons at the bottom left of the map. */
export interface MapButtonsPort {
  /** Matches the buttons to what can be done now and to whether an input field is open. */
  update(): void;
}

/** Suggestions for "[[". */
export interface SuggestPort {
  readonly isOpen: boolean;
  /** If there is an unclosed "[[" before the caret, shows suggestions matching the text after it. Otherwise closes. */
  update(field: HTMLElement): void;
  /** Puts the list where it does not cover the text being typed. Called whenever the view may have moved. Nothing while it is closed. */
  place(): void;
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
  /** Repaints the matches in the visible nodes if the bar is showing, and the text of the node jumped to on Obsidian's request. */
  repaint(): void;
  /** The node jumped to on Obsidian's request (from the outline or a link), whose text is painted. null if none. */
  readonly jumped: number | null;
  /** Paints the text of that node in the color of the keyword, or removes the color with null. */
  markJump(id: number | null): void;
  /** These nodes are drawn again. Where the colors are rectangles measured on the screen, theirs are painted now. */
  drawnAgain(ids: readonly number[]): void;
}

/** Panel. */
export interface PanelPort {
  /** Reflects the icons and marks of the selected nodes on the panel. */
  update(): void;
  /** The map outside the panel was pressed. On a phone the open panel collapses. */
  pressOutside(): void;
}

/** The clipboard, from the menu. (Ctrl+C / X / V come as the browser's events, which the coordinator hands to the part.) */
export interface ClipboardPort {
  /** Writes the selected nodes to the clipboard; for a cut, removes them once they are there. */
  copySelection(cut: boolean): Promise<void>;
  /** Adds what the clipboard holds as the last children of the node. */
  pasteInto(node: ReadonlyNode): Promise<void>;
}

/**
 * Commands from the screen: the editor's commands plus the screen's follow-up (bring into view, start input, notify).
 * The other parts can only read the editor, so they ask here for every change of the note, the selection or the folds
 * (apart from what is typed in a field, which the input field part hands over through `InputSession`).
 */
export interface CommandsPort {
  /** Carries out a command of the catalog (rules/commands.ts), on target or on the selected node. false when a key with this command should go on. */
  run(command: CommandName, target?: ReadonlyNode): boolean;
  /** How a command stands right now, for a menu item or a button. */
  state(command: ShownCommand, target?: ReadonlyNode): CommandState;
  /** Settles the open input field before something that is not a command of the editor. action is its name in the table `INPUT_RULES`. */
  settleInput(action: ActionName): void;
  select(node: ReadonlyNode, reveal?: boolean): void;
  /** Puts back a selection from before, in the order selected. */
  restoreSelection(ids: readonly number[]): void;
  /** Selects the visible nodes from the first selected node to this node. */
  pickRange(node: ReadonlyNode): void;
  /** Adds the node to the selection, or removes it. */
  togglePick(node: ReadonlyNode): void;
  /** If several are selected, goes back to only the last one being selected. */
  clearPicked(): void;
  addChild(parent?: ReadonlyNode): void;
  edit(node?: ReadonlyNode, initial?: string): void;
  toggleFormat(mark: Mark): void;
  toggleNodeIcon(id: string): void;
  selection(): ReadonlyNode[];
  copyText(nodes?: ReadonlyNode[]): string;
  cutText(nodes?: ReadonlyNode[]): string;
  /** Pastes the text as the last children of the node, or just above it. */
  pasteText(text: string, node?: ReadonlyNode, zone?: "before" | "child"): void;
  /** Deletes the nodes with their children. Without nodes, all selected nodes. */
  deleteNodes(nodes?: ReadonlyNode[]): void;
  /** Moves the nodes that were dragged, together. When one node moved, selectAfter is selected; when several moved, they all stay selected. */
  moveNodes(nodes: ReadonlyNode[], target: ReadonlyNode, zone: Zone, selectAfter: number): void;
  toggleCheck(node?: ReadonlyNode): void;
  /** selectedBefore: what was selected before the press that folds, for the undo. */
  toggleFold(node?: ReadonlyNode, selectedBefore?: readonly number[]): void;
  /** Jumps to a node: unfolds its folded ancestors, selects it and centers it on screen. */
  jumpTo(node: ReadonlyNode): void;
  /** Folds (true) or unfolds (false) the headings that start on these lines of the note, and shows the first that changed. */
  foldHeadings(changes: ReadonlyMap<number, boolean>): void;
}
