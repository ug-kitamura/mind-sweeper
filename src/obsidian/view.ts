import { Keymap, Menu, Scope, TFile, TextFileView, View, WorkspaceLeaf } from "obsidian";
import type { ReadonlyNode } from "../domain/tree";
import { MindMap } from "../ui/mind-map";
import { DEVICES } from "../ui/rules/device";
import type { Translate } from "../ui/rules/i18n";
import { registeredKeys } from "../ui/rules/keymap";
import { IGNORE_SWIPE } from "../ui/widgets/dom";
import type { ExportFormat } from "../ui/widgets/export-image";
import { BottomInsetWatcher } from "./bottom-inset";
import { PaneChrome } from "./chrome";
import { currentDevice } from "./device";
import { exportNode } from "./export-save";
import { createHost, readMedia } from "./host";
import type { KeptHistories } from "./kept-histories";
import { OUTLINE_VIEW_TYPE, OutlineMark, markOutlineHeading, placeLine } from "./outline";
import { OutlineFolds } from "./outline-folds";
import { PresentationScreen } from "./presentation";
import type { StoredData } from "./stored-data";

export const VIEW_TYPE = "mind-sweeper";
export const VIEW_ICON = "network";

/** What the view asks of its surroundings (the plugin). The view does not know the plugin itself. */
export interface ViewOwner {
  t: Translate;
  /** The stored data (settings, and per-file fold and view state). */
  store: StoredData;
  /** The undo histories of the notes the map has left (in memory only). */
  histories: KeptHistories;
  /** The panel was opened or closed. Apply it to the other open maps and remember it. */
  setPaletteOpen(open: boolean): void;
  /** Switches that pane to the Markdown view. */
  showMarkdown(leaf: WorkspaceLeaf): Promise<void>;
}

/**
 * The map view. It holds only the Obsidian view conventions (open, close, read, write, rename). The wiring to the map
 * (`MindMap` in `ui`), the header, menus, import, saving and so on live in other files of the same layer.
 */
export class MindMapView extends TextFileView {
  /** The map itself. The name is kept as before because the e2e tests read it. */
  canvas: MindMap | null = null;
  private screen: PresentationScreen;
  private chrome: PaneChrome;
  private bottomInset = new BottomInsetWatcher(this);
  /** Keeps the mark of Obsidian's outline on the heading the selected node is under. */
  private outline = new OutlineMark(() => this.markOutline());
  /** Keeps the folds of the headings the same here and in Obsidian's outline. */
  private outlineFolds = new OutlineFolds(this.app, {
    file: () => this.file,
    isFront: () => !!this.canvas && !this.canvas.isDestroyed && this.app.workspace.getMostRecentLeaf() === this.leaf,
    headings: () => this.canvas?.headingFolds() ?? null,
    fold: (changes) => this.canvas?.foldHeadings(changes),
  });

  constructor(
    leaf: WorkspaceLeaf,
    private owner: ViewOwner,
  ) {
    super(leaf);
    const { keepsSwipesOff } = DEVICES[currentDevice()];
    this.screen = new PresentationScreen(this.containerEl, owner.t, keepsSwipesOff);
    this.chrome = new PaneChrome({
      t: owner.t,
      screen: this.screen,
      map: () => this.canvas,
      addAction: (icon, title, run) => this.addAction(icon, title, run),
    });
    // Obsidian's own swipes are kept off the map only. The header keeps them
    if (keepsSwipesOff) this.contentEl.setAttribute(IGNORE_SWIPE, "true");
    this.scope = new Scope(this.app.scope);
    // Give the keys the map uses priority over Obsidian hotkeys on the same keys (F2 = rename, for example). The list is built from the key table
    for (const [modifiers, key] of registeredKeys()) {
      this.scope.register(modifiers, key, (evt) => (this.canvas?.handleKey(evt) ? false : undefined));
    }
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getIcon(): string {
    return VIEW_ICON;
  }

  canAcceptExtension(extension: string): boolean {
    return extension === "md";
  }

  protected async onOpen(): Promise<void> {
    await super.onOpen();
    this.ensureMap();
    const profile = DEVICES[currentDevice()];
    this.containerEl.classList.add(...profile.paneClasses);
    this.chrome.buildHeader();

    // Make internal links in the text open on click
    this.registerDomEvent(this.contentEl, "click", (evt) => {
      const link = (evt.target as HTMLElement).closest?.("a.internal-link");
      if (!link || !this.file) return;
      evt.preventDefault();
      const href = link.getAttribute("data-href") ?? link.getAttribute("href") ?? "";
      void this.app.workspace.openLinkText(href, this.file.path, Keymap.isModEvent(evt));
    });
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        // Whichever pane it is: the outline's folds are matched when this one is in front, and let go when another is
        this.outlineFolds.schedule();
        if (leaf !== this.leaf) return;
        this.canvas?.focus();
        this.outline.schedule();
      }),
    );
    // Another theme or CSS snippet can change the size of every node
    this.registerEvent(this.app.workspace.on("css-change", () => this.canvas?.styleChanged()));
    // An outline opened later is matched too
    this.registerEvent(this.app.workspace.on("layout-change", () => this.outlineFolds.schedule()));
    // The outline rebuilds its list when the file's cache changes, and forgets its mark
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (file !== this.file) return;
        this.outline.schedule();
        this.outlineFolds.schedule();
      }),
    );
    this.register(() => this.outline.stop());
    this.register(() => this.outlineFolds.stop());
    // Keep what the map shows at its bottom above Obsidian's navigation bar, which floats over the bottom of the pane
    if (profile.avoidsBottomBar) this.bottomInset.start();
  }

  onResize(): void {
    if (DEVICES[currentDevice()].avoidsBottomBar) this.bottomInset.measure();
  }

  protected async onClose(): Promise<void> {
    // Commit the input in progress and include it in the save on close.
    // canvas can return its text even after being destroyed, so nothing is lost if the save happens after this.
    this.setPresenting(false);
    this.canvas?.destroy();
    this.keepHistory(this.file);
    await super.onClose();
  }

  async onUnloadFile(file: TFile): Promise<void> {
    // Before switching to another file, store the pending view state under the current file's name
    this.canvas?.flushView();
    // Keep the undo history too, before the map is emptied, so that undo continues when this note is opened again
    this.keepHistory(file);
    await super.onUnloadFile(file);
  }

  /**
   * Hands the undo history of the note being left to the owner. Called from both `onUnloadFile` and `onClose`, in whichever order
   * Obsidian runs them; once the map has been emptied there is no history, and what was handed over before stays.
   */
  private keepHistory(file: TFile | null): void {
    const history = file ? this.canvas?.keepHistory() : null;
    if (file && history) this.owner.histories.keep(file.path, history);
  }

  /**
   * Obsidian asks to show a place of the note: a heading chosen in the outline, or a link to a heading or a block that opens
   * in this pane. The map jumps to the node on that line. A state without a place (a restored pane, history) is left alone.
   */
  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    const line = placeLine(this.app, this.file, state);
    if (line === null || !this.canvas?.jumpToLine(line)) return;
    // Chosen in the outline (the sidebar is active, or nothing else is): the keys go to the map, as they go to a note
    const active = this.app.workspace.getActiveViewOfType(View);
    if (!active || active === this || active.getViewType() === OUTLINE_VIEW_TYPE) {
      this.app.workspace.setActiveLeaf(this.leaf, { focus: true });
      this.canvas.focus();
    }
    this.outline.schedule();
  }

  /** The pane was switched from the note, which was at this line (0-based): the map selects its node. */
  arriveFromNote(line: number): void {
    this.canvas?.arriveFromNote(line);
    this.outline.schedule();
  }

  /** The selection or the view changed. */
  noteViewChange(): void {
    this.outline.schedule();
  }

  /** A node was folded or unfolded on the map, or a note was loaded with its folds. */
  noteFoldChange(): void {
    this.outlineFolds.schedule();
  }

  /** Marks the heading of the selected node in the outline, while this pane is the one the outline follows. */
  private markOutline(): void {
    if (!this.file || !this.canvas || this.canvas.isDestroyed) return;
    if (this.app.workspace.getMostRecentLeaf() !== this.leaf) return;
    markOutlineHeading(this.app, this.file, this.canvas.headingLine());
  }

  getViewData(): string {
    return this.canvas ? this.canvas.getText() : this.data;
  }

  setViewData(data: string, clear: boolean): void {
    const canvas = this.ensureMap();
    // Do nothing when what comes back is exactly what we saved
    if (!clear && data === canvas.getText()) return;
    const { store } = this.owner;
    const folded = clear && this.file ? store.data.folds[this.file.path] : undefined;
    canvas.load(data, this.file?.basename ?? "", {
      reset: clear,
      folded,
      view: clear && this.file ? this.owner.store.data.views[this.file.path] : undefined,
      history: clear && this.file ? this.owner.histories.take(this.file.path) : undefined,
    });
    // From now on this note has been opened as a map: what is folded is remembered even when nothing is
    if (clear && this.file && !folded) store.setFolds(this.file.path, canvas.getFoldedPaths());
    this.outlineFolds.schedule();
  }

  clear(): void {
    this.canvas?.load("", "", { reset: true });
  }

  async onRename(file: TFile): Promise<void> {
    await super.onRename(file);
    this.canvas?.setRootTitle(file.basename);
  }

  /** Whether it is presenting. The owner is the map (the `editor`'s view-only mode). It is not held separately here. */
  get isPresenting(): boolean {
    return this.canvas?.isPresenting ?? false;
  }

  /** Enters or leaves presentation mode. Shows just this pane across the whole window and makes the map view-only. */
  setPresenting(on: boolean): void {
    if (this.isPresenting === on) return;
    let inherited = false;
    if (on) {
      // If another map is presenting in the same window, end it first
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        const other = leaf.view;
        if (!(other instanceof MindMapView) || other === this || !other.isPresenting) continue;
        // In the same window, do not leave fullscreen and enter again; just take over the duty of restoring it
        if (other.screen.handOver(this.containerEl.ownerDocument)) inherited = true;
        other.setPresenting(false);
      }
    }
    this.screen.show(on, inherited);
    this.ensureMap().setPresenting(on);
    this.screen.showButton(on);
    this.canvas?.focus();
  }

  onPaneMenu(menu: Menu, source: string): void {
    this.chrome.addPaneItems(menu);
    super.onPaneMenu(menu, source);
  }

  private ensureMap(): MindMap {
    if (this.canvas && !this.canvas.isDestroyed) return this.canvas;
    this.contentEl.classList.add("mind-sweeper-view");
    this.canvas = new MindMap(this.contentEl, createHost(this, this.owner, this.chrome), this.owner.store.data);
    return this.canvas;
  }

  /** Saves a node and its visible descendants as PNG or PDF. */
  async exportNode(node: ReadonlyNode, format: ExportFormat): Promise<void> {
    const map = this.canvas;
    const source = this.file;
    if (!map || !source) return;
    await exportNode({ app: this.app, map, source, t: this.owner.t, exportTo: this.owner.store.data.exportTo }, node, format);
  }

  /** Reads the image file of an embed. null for an outside address or a file that is not in the vault. */
  readMedia(link: string): Promise<ArrayBuffer | null> {
    return readMedia(this, link);
  }
}
