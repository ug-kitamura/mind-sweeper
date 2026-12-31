// The coordinator of the map. It creates and connects the parts (parts/), hands the root element's events to them, and
// passes the editor's notifications to the screen and the outside. The outward interface (what the Obsidian view calls) is here too.
import { nodeAt } from "../domain/navigation";
import { ReadonlyNode, isMultiline } from "../domain/tree";
import { Editor, EditorChange } from "../editor/editor";
import type { HeadingFold } from "../editor/access";
import type { KeptHistory } from "../editor/history";
import { Busy } from "./parts/busy";
import { Clipboard } from "./parts/clipboard";
import { Commands } from "./parts/commands";
import { DrawnArea } from "./parts/drawn-area";
import { Edges } from "./parts/edges";
import { Exporter, type ExportOutcome } from "./parts/exporter";
import { FieldRange } from "./parts/field-range";
import { FileDrop } from "./parts/file-drop";
import { InlineEditor } from "./parts/inline-editor";
import { Keyboard } from "./parts/keyboard";
import { LayoutRunner } from "./parts/layout-runner";
import { LinkSuggest } from "./parts/link-suggest";
import { MapButtons } from "./parts/map-buttons";
import { Messages } from "./parts/messages";
import { NodeMedia } from "./parts/node-media";
import { NodeRenderer } from "./parts/node-renderer";
import { Pointer } from "./parts/pointer";
import { SearchController } from "./parts/search-controller";
import { ToolPanel } from "./parts/tool-panel";
import { Viewport } from "./parts/viewport";
import type { MapHost, MapMessage, MapOptions, ViewState } from "./ports/host";
import type { MapPort } from "./ports/parts";
import { BUSY_NODES, freshNodes } from "./rules/busy";
import { UNFOLD_RENDER_WAIT_MS } from "./rules/camera";
import type { CommandName, CommandState, ShownCommand } from "./rules/commands";
import { DEVICES } from "./rules/device";
import { kindNotice, othersNotice, ruleNotice } from "./rules/notices";
import { Stage } from "./stage";
import { HelpDialog } from "./widgets/help-dialog";

/** The table of the parts and the ports to the outside. Every part gets this table (a part sees only what its own Needs lists). */
type Wiring = MapHost & {
  map: MapPort;
  busy: Busy;
  viewport: Viewport;
  layout: LayoutRunner;
  edges: Edges;
  drawn: DrawnArea;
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
  buttons: MapButtons;
};

export class MindMap implements MapPort {
  readonly root: HTMLElement;
  /** The state of the open note and the commands that change it. Only here are the tree, selection and folds changed. */
  private editor: Editor;
  private stage: Stage;
  private parts: Wiring;
  private help: HelpDialog;
  /** Whether the open note came with a view to go back to (its zoom and position from the last time). */
  private hasView = false;

  constructor(container: HTMLElement, host: MapHost, options: MapOptions) {
    this.editor = new Editor((change) => this.onEditorChange(change));
    this.editor.setDefaultIndent(options.defaultIndent);
    const profile = DEVICES[host.device];
    const stage = (this.stage = new Stage(container, this.editor, options, profile));
    this.root = stage.root;

    // The table is filled while the parts are created. A part calls another only after everything is created (when an event or command arrives),
    // so the creation order decides only the order they are appended to the root element (panel → search bar).
    const p = (this.parts = { ...host, map: this } as Partial<Wiring> as Wiring);
    // First, because its listeners decide whether an event reaches the others
    p.busy = new Busy(stage, p);
    p.nodes = new NodeRenderer(stage, p);
    p.layout = new LayoutRunner(stage, p);
    p.viewport = new Viewport(stage, p);
    p.edges = new Edges(stage, p);
    p.drawn = new DrawnArea(stage, p);
    p.panel = new ToolPanel(stage, p);
    p.thumbs = new NodeMedia(stage, p);
    p.finder = new SearchController(stage, p);
    p.messages = new Messages(stage);
    p.commands = new Commands(stage, this.editor, p);
    p.input = new InlineEditor(stage, this.editor, p);
    p.suggest = new LinkSuggest(stage, p);
    p.range = new FieldRange(stage, p);
    p.keys = new Keyboard(stage, p);
    p.pointer = new Pointer(stage, p);
    p.clipboard = new Clipboard(stage, p);
    p.drop = new FileDrop(stage, p);
    p.exporter = new Exporter(stage, p);
    p.buttons = new MapButtons(stage, p);

    this.help = new HelpDialog(stage.root, { profile, t: host.t, onClose: () => this.focus() });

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
    // Keeps the system from lifting a link, a picture or selected text out of the map (drag and drop)
    stage.listen("dragstart", (e) => {
      if (stage.profile.stopsSystemDrag) e.preventDefault();
    });
    stage.listen("dragenter", (e) => void p.drop.accept(e));
    stage.listen("dragover", (e) => p.drop.dragOver(e));
    stage.listen("dragleave", (e) => {
      if (!stage.root.contains(e.relatedTarget as Node | null)) p.drop.leave();
    });
    stage.listen("drop", (e) => p.drop.drop(e));
    stage.listen("wheel", (e) => p.viewport.onWheel(e), { passive: false });
    // While presenting, links cannot be opened (CSS also makes them unclickable; this is a safeguard)
    const blockLink = (e: MouseEvent) => {
      if (!this.editor.readOnly || !(e.target as HTMLElement).closest?.(".mind-sweeper-node a")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    stage.onMoved(() => p.thumbs.repaint());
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
      p.buttons.update();
      p.finder.updateCount();
      p.viewport.noteView();
    }
    // The color of the node jumped to on Obsidian's request lasts until another node is selected or the note changes
    if (((change.selectionBefore || change.restored) && this.editor.selectedId !== p.finder.jumped) || change.content) p.finder.markJump(null);
    if (change.tree) {
      // A change of the tree ends the refitting that follows "Expand all" and entering or leaving the presentation (those ask for it after their own change)
      p.viewport.stopRefit();
      // What can be undone and redone changes only together with the tree (a change, undo, redo, a load, the view-only mode),
      // so the buttons on the map are up to date after this
      this.refresh();
    }
    if (change.fitted) {
      // "Expand all" or "Collapse all" was undone or redone: the view of that moment comes back together with the folds, once the nodes
      // that come back are drawn. When it is not known, the map is fitted as on a first opening, and one that an undo just before
      // handed back and that is still waiting is dropped: it belongs to the state just left
      p.layout.requestFit(UNFOLD_RENDER_WAIT_MS);
      p.viewport.returnTo(change.view);
    }
    if (change.restored && !change.view) p.layout.show(this.editor.selectedId);
    if (change.content) p.store.onChange();
    if (change.folds) p.store.onFoldChange();
    const notices = [kindNotice(p.t, change.converted), ruleNotice(p.t, change.rulesMoved), othersNotice(p.t, change.othersMoved)];
    for (const text of notices) if (text) p.messages.show(text);
  }

  refresh(): void {
    const p = this.parts;
    // While nodes wait to be made, the tree is synced as it is when their turn comes
    if (this.stage.destroyed || p.busy.waiting) return;
    // Making thousands of nodes blocks the page, so a spinner is painted first. The node of an open input field is needed at once
    const { views } = this.stage;
    if (!p.input.editing && freshNodes(this.editor.root, (id) => views.has(id), BUSY_NODES) > BUSY_NODES) {
      p.pointer.interrupt();
      p.busy.run(() => this.sync());
    } else this.sync();
  }

  private sync(): void {
    const p = this.parts;
    p.nodes.syncAll();
    p.finder.recount();
    p.panel.update();
    p.buttons.update();
    p.layout.schedule();
  }

  // ------------------------------------------------------------------ Note and settings

  /**
   * Loads Markdown. When reset is false it is a reload after the same file was changed outside, and
   * the selection, folds and view position are kept as far as possible.
   * folded left out on a reset means that nothing is remembered for the note (`EditorState.load`).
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
      p.busy.end();
      p.layout.requestFit(600);
      p.viewport.reset(opts.view ?? null);
      this.root.classList.add("is-loading");
    }
    const foldedBySize = this.editor.load(text, rootTitle, {
      reset,
      folded: opts.folded,
      selectedPath: opts.view?.selected,
      history: opts.history,
    });
    if (reset) this.hasView = !!opts.view && !foldedBySize;
    if (foldedBySize) {
      // A large note opened for the first time: the remembered position, if any, was a point of the unfolded map
      p.viewport.reset(null);
      p.messages.show(p.t("openedFolded"));
    }

    if (resume) {
      const node = nodeAt(this.editor.root, resume.path);
      if (node && resume.multiline === isMultiline(node)) p.input.start(node, resume.kind, resume.text, true);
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

  /** The look of the app changed (a theme, a CSS snippet, a font). If that changed the size of nodes, all are measured again, also the ones far outside the pane of a large map. */
  styleChanged(): void {
    this.parts.layout.styleChanged();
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
      this.parts.drop.leave();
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
    p.busy.end();
    p.pointer.cancel();
    p.keys.stopMenuKey();
    p.panel.destroy();
    p.buttons.destroy();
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

  // ------------------------------------------------------------------ Actions (from keys, menus, buttons and Obsidian commands)

  /** Handles a key press. Returns true if it was handled. */
  handleKey(e: KeyboardEvent): boolean {
    // While the keyboard shortcut table is open, the map's keys do not work
    if (this.help.isOpen) return this.help.handleKey(e);
    // While the spinner shows a key of the map does nothing, and it does not become Obsidian's either
    if (this.parts.busy.blocks(e.target)) return this.parts.keys.takes(e);
    return this.parts.keys.handle(e);
  }

  focus(): void {
    this.parts.input.focus();
  }

  /**
   * Shows the place Obsidian asks for (a heading chosen in the outline, a link to a heading): jumps to the node written on that
   * line of the note (0-based) as search does, and paints its text. false when there is no node to jump to.
   */
  jumpToLine(line: number): boolean {
    if (this.stage.destroyed) return false;
    this.editor.settleInput("showPlace");
    const node = this.editor.nodeAtLine(line);
    for (let n = node; n; n = n.parent) if (n.hidden) return false;
    if (!node) return false;
    this.parts.commands.jumpTo(node);
    this.parts.finder.markJump(node.id);
    return true;
  }

  /**
   * The map gives its pane to the note: the first line (0-based) of the selected node, which the note is to show. null for the root,
   * which has no line. An input on the root renames the file, so it is left to `destroy()`: the switch names the file by its path.
   */
  leaveForNote(): number | null {
    if (!this.editor.selected.parent) return null;
    this.editor.settleInput("leaveForNote");
    return this.editor.lineOf(this.editor.selected);
  }

  /**
   * The map took its pane over from the note, which was at this line (0-based). Selects the node that stands for the line, without
   * unfolding anything. The view stays as it was remembered when that node was selected already; another node is centered, unless the
   * note is shown for the first time (its first view shows the map as a whole). Such a selection is remembered like one made on the map.
   */
  arriveFromNote(line: number): void {
    const node = this.editor.shownNodeAtLine(line);
    if (this.stage.destroyed || node.id === this.editor.selectedId) return;
    this.parts.commands.select(node);
    this.parts.viewport.reportFirstView();
    if (this.hasView) this.parts.layout.centerOn(node.id);
    this.parts.layout.schedule();
  }

  /** The first line of the heading the selected node is under (its own when it is a heading). null when it is under none. */
  headingLine(): number | null {
    return this.editor.headingLine(this.editor.selected);
  }

  /** Every heading in document order: its line in the note (0-based), whether its node is folded, whether it has children. */
  headingFolds(): HeadingFold[] {
    return this.editor.headingFolds();
  }

  /** Folds (true) or unfolds (false) the headings on these lines, as Obsidian's outline asks. Not during a presentation. */
  foldHeadings(changes: ReadonlyMap<number, boolean>): void {
    if (this.stage.destroyed || this.isPresenting) return;
    this.parts.commands.foldHeadings(changes);
  }

  /** Carries out a command of the catalog (rules/commands.ts). node is the node a menu was opened on; without it, the selected node. */
  run(command: CommandName, node?: ReadonlyNode): void {
    this.parts.commands.run(command, node);
  }

  /** How a command stands right now, for a menu item or a button: whether it is offered and enabled, its wording and its icon. */
  state(command: ShownCommand, node?: ReadonlyNode): CommandState {
    return this.parts.commands.state(command, node);
  }

  // The next four are for the interaction tests, which call them by these names

  expandAll(): void {
    this.run("expandAll");
  }

  collapseAll(): void {
    this.run("collapseAll");
  }

  fit(): void {
    this.run("fit");
  }

  openSearch(): void {
    this.run("openSearch");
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
   * If ms is greater than 0, it starts to disappear after that time. If 0, it shows work in progress: it stays until its work ends, with a spinner.
   */
  showMessage(message: string, ms?: number): MapMessage {
    return this.parts.messages.show(message, ms);
  }

  /**
   * Turns a node and its visible descendants into a picture at 100% size. Nodes and lines outside the branch, the line coming in from the parent, and the selection color are not drawn.
   * The answer is "too-many", without a picture, when more nodes than the export limit would be drawn.
   * Neither the file nor the selection, zoom, position or folds change.
   */
  exportImage(node?: ReadonlyNode): Promise<ExportOutcome> {
    return this.parts.exporter.run(node);
  }
}
