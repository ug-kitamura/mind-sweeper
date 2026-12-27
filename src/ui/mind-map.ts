// The coordinator of the map. It creates and connects the parts (parts/), hands the root element's events to them, and
// passes the editor's notifications to the screen and the outside. The outward interface (what the Obsidian view calls) is here too.
import type { Mark } from "../domain/markdown";
import { nodeAt } from "../domain/navigation";
import { ReadonlyNode, isMultiline } from "../domain/tree";
import { Editor, EditorChange } from "../editor/editor";
import type { KeptHistory } from "../editor/history";
import { Clipboard } from "./parts/clipboard";
import { Commands } from "./parts/commands";
import { Edges } from "./parts/edges";
import { EditButtons } from "./parts/edit-buttons";
import { Exporter } from "./parts/exporter";
import { FieldRange } from "./parts/field-range";
import { FileDrop } from "./parts/file-drop";
import { HistoryButtons } from "./parts/history-buttons";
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
import type { MapHost, MapMessage, MapOptions, ViewState } from "./ports/host";
import type { MapPort } from "./ports/parts";
import { kindNotice, othersNotice, ruleNotice } from "./rules/notices";
import { Stage } from "./stage";
import type { ExportImage } from "./widgets/export-image";
import { HelpDialog } from "./widgets/help-dialog";

/** The table of the parts and the ports to the outside. Every part gets this table (a part sees only what its own Needs lists). */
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
  history: HistoryButtons;
  editBar: EditButtons;
};

export class MindMap implements MapPort {
  readonly root: HTMLElement;
  /** The state of the open note and the commands that change it. Only here are the tree, selection and folds changed. */
  private editor: Editor;
  private stage: Stage;
  private parts: Wiring;
  private help: HelpDialog;

  constructor(container: HTMLElement, host: MapHost, options: MapOptions) {
    this.editor = new Editor((change) => this.onEditorChange(change));
    this.editor.setDefaultIndent(options.defaultIndent);
    const stage = (this.stage = new Stage(container, this.editor, options, host.device));
    this.root = stage.root;

    // The table is filled while the parts are created. A part calls another only after everything is created (when an event or command arrives),
    // so the creation order decides only the order they are appended to the root element (panel → search bar).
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
    p.history = new HistoryButtons(stage, p);
    p.editBar = new EditButtons(stage, p);

    this.help = new HelpDialog(stage.root.ownerDocument, { device: host.device, t: host.t, onClose: () => this.focus() });

    // Hand the root element's events to the parts
    stage.listen("keydown", (e) => {
      if (p.keys.handle(e)) e.stopPropagation();
    });
    stage.listen("pointerdown", (e) => {
      p.panel.pressOutside();
      p.pointer.down(e);
    });
    stage.listen("pointermove", (e) => p.pointer.move(e));
    stage.listen("pointerup", (e) => p.pointer.up(e));
    stage.listen("pointercancel", (e) => p.pointer.lost(e));
    stage.listen("contextmenu", (e) => p.pointer.contextMenu(e));
    stage.listen("copy", (e) => p.clipboard.copy(e, false));
    stage.listen("cut", (e) => p.clipboard.copy(e, true));
    stage.listen("paste", (e) => p.clipboard.paste(e));
    // On a phone or a tablet a long press makes the system lift a link, a picture or selected text and carry it (drag and drop).
    // Dropped on the map it would come back as a file to import. Nothing in the map can be lifted there
    stage.listen("dragstart", (e) => {
      if (stage.device !== "desktop") e.preventDefault();
    });
    stage.listen("dragover", (e) => p.drop.dragOver(e));
    stage.listen("dragleave", (e) => {
      if (!stage.root.contains(e.relatedTarget as Node | null)) p.drop.setFileDrop(null);
    });
    stage.listen("drop", (e) => p.drop.drop(e));
    stage.listen("wheel", (e) => p.viewport.onWheel(e), { passive: false });
    // While presenting, links cannot be opened (CSS also makes them unclickable; this is a safeguard)
    const blockLink = (e: MouseEvent) => {
      if (!this.editor.readOnly || !(e.target as HTMLElement).closest?.(".mind-sweeper-node a")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    stage.listen("click", blockLink, { capture: true });
    stage.listen("auxclick", blockLink, { capture: true });
  }

  // ------------------------------------------------------------------ Notifications from the editor

  /** Receives the editor's notification, syncs the screen and passes it outside. The order is screen, save, folds. */
  private onEditorChange(change: EditorChange): void {
    const p = this.parts;
    if (change.selectionBefore) {
      // The selection was replaced. Sync the node marks, the panel and the search count, and remember that the view state changed
      p.nodes.paintSelection(change.selectionBefore);
      p.panel.update();
      p.editBar.update();
      p.finder.updateCount();
      p.viewport.noteView();
    }
    if (change.tree) {
      // A change of the tree ends the refitting that follows "Expand all" and entering or leaving the presentation (those ask for it after their own change)
      p.viewport.stopRefit();
      this.refresh();
      // What can be undone and redone changes only together with the tree (a change, undo, redo, a load, the view-only mode)
      p.history.update();
    }
    if (change.restored) p.layout.show(this.editor.selectedId);
    if (change.content) p.store.onChange();
    if (change.folds) p.store.onFoldChange();
    const notices = [kindNotice(p.t, change.converted), ruleNotice(p.t, change.rulesMoved), othersNotice(p.t, change.othersMoved)];
    for (const text of notices) if (text) p.messages.show(text);
  }

  refresh(): void {
    if (this.stage.destroyed) return;
    const p = this.parts;
    p.nodes.syncAll();
    p.finder.recount();
    p.panel.update();
    p.editBar.update();
    p.layout.schedule();
  }

  // ------------------------------------------------------------------ Note and settings

  /**
   * Loads Markdown. When reset is false it is a reload after the same file was changed outside, and
   * the selection, folds and view position are kept as far as possible.
   */
  load(
    text: string,
    rootTitle: string,
    opts: { reset?: boolean; folded?: string[]; view?: ViewState; history?: KeptHistory | null } = {},
  ): void {
    const p = this.parts;
    const reset = opts.reset ?? true;
    // The input in progress is set aside so it can continue on the same node after the reload
    const resume = !reset && p.input.editing ? p.input.capture() : null;
    this.editor.settleInput("load");
    p.pointer.cancel();
    p.thumbs.closeViewer();
    this.help.close(false);

    if (reset) {
      p.layout.requestFit(600);
      p.viewport.reset(opts.view ?? null);
      this.root.classList.add("is-loading");
    }
    this.editor.load(text, rootTitle, {
      reset,
      folded: opts.folded,
      selectedPath: opts.view?.selected,
      history: opts.history,
    });

    if (resume) {
      const node = nodeAt(this.editor.root, resume.path);
      if (node && (resume.kind === "block") === isMultiline(node)) p.input.start(node, resume.kind, resume.text, true);
    }
  }

  getText(): string {
    return this.editor.text();
  }

  /** The undo and redo records, to hand back to `load` when this note is opened again. Works after `destroy()` too. null if there are none. */
  keepHistory(): KeptHistory | null {
    return this.editor.keepHistory();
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

  /** The current zoom, position and selection. null when not on screen. */
  getViewState(): ViewState | null {
    return this.parts.viewport.getViewState();
  }

  /** Sends the pending view-state notification right now (before closing, before switching to another file). */
  flushView(): void {
    this.parts.viewport.flushView();
  }

  /**
   * Enters or leaves presentation mode. While presenting, only moving the selection, folding, scrolling, zooming, search and the image and video viewer work.
   * On entering, the edit is committed and a multiple selection goes back to one. Selection and folds are not changed.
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
    // Fit the whole map both on entering and on leaving
    this.parts.viewport.fitAcrossPresentation();
    this.parts.layout.schedule();
  }

  /** Tears down the screen. getText() still works afterward (for the save while closing). */
  destroy(): void {
    const p = this.parts;
    if (this.stage.destroyed) return;
    this.editor.settleInput("close"); // Commit the input in progress before closing
    p.viewport.flushView();
    this.stage.destroyed = true;
    p.pointer.cancel();
    p.keys.stopMenuKey();
    p.panel.destroy();
    p.history.destroy();
    p.editBar.destroy();
    p.finder.destroy();
    p.thumbs.closeViewer();
    p.thumbs.dropCopies();
    this.help.close(false);
    p.nodes.destroy();
    p.layout.destroy();
    this.stage.unlisten();
    p.nodes.removeAll();
    this.root.remove();
  }

  // ------------------------------------------------------------------ State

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

  /** The selected nodes. With several selected, descendants of other selected nodes are dropped and the rest are in document order. */
  selection(): ReadonlyNode[] {
    return this.parts.commands.selection();
  }

  // ------------------------------------------------------------------ Actions (from keys, menus and commands)

  /** Handles a key press. Returns true if it was handled. */
  handleKey(e: KeyboardEvent): boolean {
    // While the keyboard shortcut table is open, the map's keys do not work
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

  /** Starts editing. A multi-line input field for code, quotes and tables; a one-line field for the rest. */
  edit(node?: ReadonlyNode, initial?: string): void {
    this.parts.commands.edit(node, initial);
  }

  /** Deletes all selected nodes with their children. */
  deleteSelection(): void {
    this.parts.commands.deleteSelection();
  }

  /** Toggles bold, italic or highlight on the whole text of the selected nodes (all of them when several). */
  toggleFormat(mark: Mark): void {
    this.parts.commands.toggleFormat(mark);
  }

  /** The text to put on the clipboard: the selected nodes with their children as Markdown. All nodes when the root is selected. */
  copyText(nodes?: ReadonlyNode[]): string {
    return this.parts.commands.copyText(nodes);
  }

  /** Copies and removes the selected nodes, and returns the text to put on the clipboard. The root cannot be cut (returns an empty string). */
  cutText(nodes?: ReadonlyNode[]): string {
    return this.parts.commands.cutText(nodes);
  }

  /** Pastes the clipboard text as the last children of the node. The result is the same as dropping on the right half. */
  pasteText(text: string, node?: ReadonlyNode): void {
    this.parts.commands.pasteText(text, node);
  }

  /** Toggles open and closed. A node with children folds; tall code, quotes and tables switch between showing everything and cutting at the maximum height. */
  toggleFold(node?: ReadonlyNode): void {
    this.parts.commands.toggleFold(node);
  }

  /** Whether there is something to undo (never while presenting). */
  get canUndo(): boolean {
    return this.editor.canUndo;
  }

  get canRedo(): boolean {
    return this.editor.canRedo;
  }

  undo(): void {
    this.parts.commands.undo();
  }

  redo(): void {
    this.parts.commands.redo();
  }

  expandAll(): void {
    this.parts.commands.expandAll();
  }

  collapseAll(): void {
    this.parts.commands.collapseAll();
  }

  /** Fits the whole map. */
  fit(): void {
    this.parts.viewport.fit();
  }

  /** Shows the search bar and focuses its input. If editing, commits first. */
  openSearch(): void {
    this.parts.finder.open();
  }

  /** Shows the help (the keyboard shortcuts; on a phone and a tablet the finger operations), or closes it if showing. Not shown in view-only mode (presentation). */
  toggleHelp(mac = false): void {
    if (this.help.isOpen) this.help.close();
    else if (!this.editor.readOnly && !this.stage.destroyed) {
      this.editor.settleInput("openHelp");
      this.help.open(mac);
    }
  }

  /**
   * Shows a short message at the bottom right of the map (progress, a result, a failure).
   * If ms is greater than 0, it starts to disappear after that time. If 0, it stays until hide is called.
   */
  showMessage(message: string, ms?: number): MapMessage {
    return this.parts.messages.show(message, ms);
  }

  /**
   * Turns a node and its visible descendants into a picture at 100% size. Nodes and lines outside the branch, the line coming in from the parent, and the selection color are not drawn.
   * Neither the file nor the selection, zoom, position or folds change.
   */
  exportImage(node?: ReadonlyNode): Promise<ExportImage | null> {
    return this.parts.exporter.run(node);
  }
}
