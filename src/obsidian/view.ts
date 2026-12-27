import {
  Component,
  Keymap,
  MarkdownRenderer,
  Menu,
  Platform,
  Scope,
  TFile,
  TextFileView,
  WorkspaceLeaf,
  normalizePath,
} from "obsidian";
import { NODE_ICONS } from "../domain/icons";
import { hasBadNameChars, joinPath } from "../domain/names";
import type { ReadonlyNode } from "../domain/tree";
import { MindMap } from "../ui/mind-map";
import type { MapHost } from "../ui/ports/host";
import type { Device } from "../ui/rules/device";
import { helpName } from "../ui/rules/help";
import type { Translate } from "../ui/rules/i18n";
import { registeredKeys } from "../ui/rules/keymap";
import { IGNORE_SWIPE } from "../ui/widgets/dom";
import type { ExportFormat } from "../ui/widgets/export-image";
import { exportNode } from "./export-save";
import { draggedLinks, importFiles } from "./file-import";
import type { KeptHistories } from "./kept-histories";
import { suggestLinks } from "./link-suggestions";
import { applyBottomInset } from "./bottom-inset";
import { MenuContext, addHistoryItems, showEditMenu, showMapMenu, showNodeMenu } from "./menus";
import { PresentationScreen } from "./presentation";
import type { StoredData } from "./stored-data";
import { folderOfFile } from "./vault-paths";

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
 * The name under which the picture of the help button is registered with Obsidian (the plugin adds and removes it).
 * Obsidian puts this name on the drawn `<svg>` as a class, so it must not be a class that `styles.css` styles.
 */
export const HELP_ICON = "mind-sweeper-help-icon";

/** The kind of device Obsidian reports. */
function device(): Device {
  return Platform.isPhone ? "phone" : Platform.isMobile ? "tablet" : "desktop";
}

/**
 * The picture of the help button: a bare "?", the same drawing as the ❓ of the nodes. It is our own icon, not one of
 * Obsidian's, because older versions of Obsidian do not have the bare mark. Obsidian draws custom icons in a 100 x 100
 * box, so the 24 x 24 drawing is scaled; the stroke width is left to Obsidian, to match the buttons next to it.
 */
export function helpIconSvg(): string {
  const mark = NODE_ICONS.find((icon) => icon.id === "question")?.svg ?? "";
  return `<g transform="scale(${100 / 24})" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${mark}</g>`;
}

/**
 * The map view. It holds only the Obsidian view conventions (open, close, read, write, rename) and
 * the wiring to the map (`MindMap` in `ui`). Menus, import, saving and so on live in other files of the same layer.
 */
export class MindMapView extends TextFileView {
  /** The map itself. The name is kept as before because the e2e tests read it. */
  canvas: MindMap | null = null;
  private screen: PresentationScreen;
  /** The zoom display in the header, and the current zoom (1 is 100%). */
  private zoomEl: HTMLElement | null = null;
  private scale = 1;

  constructor(
    leaf: WorkspaceLeaf,
    private owner: ViewOwner,
  ) {
    super(leaf);
    this.screen = new PresentationScreen(this.containerEl, owner.t, Platform.isMobile);
    // On a phone or a tablet fingers always move and zoom the map: Obsidian's own swipes (sidebars with one finger, back and
    // forward with two) are kept off the map. The header keeps them
    if (Platform.isMobile) this.contentEl.setAttribute(IGNORE_SWIPE, "true");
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
    const t = this.owner.t;
    this.ensureMap();
    // Buttons added later sit further left. From the left: search, present, expand all, collapse all, fit, Markdown, help.
    // A phone's header has room for three: search, fit and Markdown. The others are in the pane's menu there (`onPaneMenu`),
    // and the present button is shown only while presenting (as ⏸; hidden by CSS otherwise)
    const phone = Platform.isPhone;
    this.containerEl.classList.toggle("mind-sweeper-phone", phone);
    this.containerEl.classList.toggle("mind-sweeper-mobile", Platform.isMobile);
    if (!phone) this.addAction(HELP_ICON, t(helpName(device())), () => this.canvas?.toggleHelp(Platform.isMacOS));
    this.addAction("file-text", t("openAsMarkdown"), () => void this.owner.showMarkdown(this.leaf));
    const fit = this.addAction("maximize", t("fit"), () => this.canvas?.fit());
    const folds = phone
      ? []
      : [
          this.addAction("chevrons-down-up", t("collapseAll"), () => this.canvas?.collapseAll()),
          this.addAction("chevrons-up-down", t("expandAll"), () => this.canvas?.expandAll()),
        ];
    const present = this.addAction("play", t("presentStart"), () => this.setPresenting(!this.isPresenting));
    const search = this.addAction("search", t("search"), () => this.canvas?.openSearch());
    const keep = [fit, ...folds, present, search];
    if (!phone) {
      // Show the current zoom to the left of the buttons (not clickable; it does not overlap the map)
      const zoom = (this.zoomEl = search.ownerDocument.createElement("span"));
      zoom.className = "mind-sweeper-zoom";
      zoom.setAttribute("aria-label", t("zoom"));
      search.parentElement?.prepend(zoom);
      this.showScale(this.scale);
      keep.push(zoom);
    }
    // While presenting, only these stay in the header
    this.screen.setButtons(keep, present);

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
        if (leaf === this.leaf) this.canvas?.focus();
      }),
    );
    // On a phone Obsidian's navigation bar floats over the bottom of the pane: keep what the map shows there above it.
    // Obsidian hides the bar by a class on the body (while the keyboard is open, in full screen), and slides it in and out:
    // it is measured again when the body's classes change, and once more a little after
    if (Platform.isMobile) {
      this.registerEvent(this.app.workspace.on("layout-change", () => this.measureBottom()));
      this.registerEvent(this.app.workspace.on("css-change", () => this.measureBottom()));
      const body = this.contentEl.ownerDocument.body;
      const watcher = new MutationObserver(() => this.measureBottom());
      watcher.observe(body, { attributes: true, attributeFilter: ["class"] });
      this.register(() => watcher.disconnect());
      this.measureBottom();
    }
  }

  onResize(): void {
    if (Platform.isMobile) this.measureBottom();
  }

  private measureBottom(): void {
    applyBottomInset(this.contentEl);
    window.clearTimeout(this.measureLater);
    this.measureLater = window.setTimeout(() => applyBottomInset(this.contentEl), 400);
  }

  private measureLater = 0;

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

  getViewData(): string {
    return this.canvas ? this.canvas.getText() : this.data;
  }

  setViewData(data: string, clear: boolean): void {
    const canvas = this.ensureMap();
    // Do nothing when what comes back is exactly what we saved
    if (!clear && data === canvas.getText()) return;
    canvas.load(data, this.file?.basename ?? "", {
      reset: clear,
      folded: clear && this.file ? this.owner.store.data.folds[this.file.path] : undefined,
      view: clear && this.file ? this.owner.store.data.views[this.file.path] : undefined,
      history: clear && this.file ? this.owner.histories.take(this.file.path) : undefined,
    });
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
    const t = this.owner.t;
    const add = (title: string, icon: string, run: () => void) =>
      menu.addItem((item) => item.setTitle(title).setIcon(icon).setSection("pane").onClick(run));
    const phone = Platform.isPhone;
    // The items follow the order of the header buttons (present, expand all, collapse all, Markdown, help), after undo and
    // redo. Undo and redo are here on every device: a phone and a tablet have no Ctrl+Z, and on desktop it is one more way in
    if (this.canvas) addHistoryItems(menu, this.canvas, t, "pane");
    // On a phone, what does not fit in the header is here too
    if (phone) {
      add(t("presentStart"), "play", () => this.setPresenting(true));
      add(t("expandAll"), "chevrons-up-down", () => this.canvas?.expandAll());
      add(t("collapseAll"), "chevrons-down-up", () => this.canvas?.collapseAll());
    }
    add(t("openAsMarkdown"), "file-text", () => void this.owner.showMarkdown(this.leaf));
    if (phone) {
      add(t(helpName(device())), HELP_ICON, () => this.canvas?.toggleHelp(Platform.isMacOS));
      // Not an operation of the map, so it is last. The right sidebar (outline, properties) is here because Obsidian's swipe
      // that opens it is kept off the map
      add(t("openRightSidebar"), "sidebar-right", () => this.app.workspace.rightSplit.expand());
    }
    super.onPaneMenu(menu, source);
  }

  private ensureMap(): MindMap {
    if (this.canvas && !this.canvas.isDestroyed) return this.canvas;
    this.contentEl.classList.add("mind-sweeper-view");
    this.canvas = new MindMap(this.contentEl, this.createHost(), this.owner.store.data);
    return this.canvas;
  }

  /** Connects what the map asks of the outside (`MapHost`) to Obsidian and to the files of the same layer. */
  private createHost(): MapHost {
    const { store, t } = this.owner;
    // Folds are remembered by the list of titles, so update them when a title or the structure changes too
    const syncFolds = () => {
      if (this.file && this.canvas) store.setFolds(this.file.path, this.canvas.getFoldedPaths());
    };
    const show = (text: string, ms?: number) => this.canvas?.showMessage(text, ms) ?? null;
    const menus = (): MenuContext | null => {
      const map = this.canvas;
      if (!map) return null;
      const win = this.contentEl.ownerDocument.defaultView ?? window;
      return {
        map,
        t,
        win,
        exportNode: (node, format) => void this.exportNode(node, format),
        present: () => this.setPresenting(true),
        openAsMarkdown: () => void this.owner.showMarkdown(this.leaf),
      };
    };
    return {
      markdown: {
        renderMarkdown: (markdown, el) => {
          const child = this.addChild(new Component());
          const done = MarkdownRenderer.render(this.app, markdown, el, this.file?.path ?? "", child);
          return { done, dispose: () => this.removeChild(child) };
        },
      },
      resources: { resolveMedia: (link) => this.resolveMedia(link), readMedia: (link) => this.readMedia(link) },
      files: {
        importFiles: async (files, pasted) => {
          const source = this.file;
          return source ? importFiles({ app: this.app, source, t, show }, files, pasted) : [];
        },
        draggedLinks: (event) => (this.file ? draggedLinks(this.app, event, this.file) : null),
      },
      menus: {
        showNodeMenu: (node, at) => {
          const ctx = menus();
          if (ctx) showNodeMenu(ctx, node, at);
        },
        showMapMenu: (at) => {
          const ctx = menus();
          if (ctx) showMapMenu(ctx, at);
        },
        showEditMenu: (edit, at) => {
          const ctx = menus();
          if (ctx) showEditMenu(ctx, edit, at);
        },
      },
      links: { suggestLinks: (query) => suggestLinks(this.app, this.file?.path ?? "", query) },
      store: {
        onChange: () => {
          this.requestSave();
          syncFolds();
        },
        onFoldChange: syncFolds,
        onViewChange: () => {
          const view = this.file && this.canvas?.getViewState();
          if (this.file && view) store.setView(this.file.path, view);
        },
        onPaletteToggle: (open) => this.owner.setPaletteOpen(open),
      },
      note: { renameRoot: (title) => void this.renameFile(title) },
      presentation: { exit: () => this.setPresenting(false) },
      display: { onScaleChange: (scale) => this.showScale(scale) },
      device: device(),
      t,
    };
  }

  /** Syncs the zoom display in the header. */
  private showScale(scale: number): void {
    this.scale = scale;
    if (this.zoomEl) this.zoomEl.textContent = `${Math.round(scale * 100)}%`;
  }

  /** Saves a node and its visible descendants as PNG or PDF. */
  async exportNode(node: ReadonlyNode, format: ExportFormat): Promise<void> {
    const map = this.canvas;
    const source = this.file;
    if (!map || !source) return;
    await exportNode({ app: this.app, map, source, t: this.owner.t, exportTo: this.owner.store.data.exportTo }, node, format);
  }

  /** Gets the URL used to display the target of an image or video embed. null if it is not in the vault. */
  private resolveMedia(link: string): string | null {
    if (/^https?:\/\//i.test(link)) return link;
    const file = this.mediaFile(link);
    return file ? this.app.vault.getResourcePath(file) : null;
  }

  /** Reads the image file of an embed (for the reduced copy of its thumbnail). null for an outside address or a file that is not in the vault. */
  private async readMedia(link: string): Promise<ArrayBuffer | null> {
    if (/^https?:\/\//i.test(link)) return null;
    const file = this.mediaFile(link);
    return file ? this.app.vault.readBinary(file) : null;
  }

  /** The vault file an embed points to. null if it is not in the vault. */
  private mediaFile(link: string): TFile | null {
    let path = link;
    try {
      path = decodeURIComponent(link);
    } catch {
      // Look it up as it is
    }
    return this.app.metadataCache.getFirstLinkpathDest(path, this.file?.path ?? "");
  }

  /** The root's title is the file name, so when it is edited the file is renamed. */
  private async renameFile(title: string): Promise<void> {
    const file = this.file;
    if (!file) return;
    const t = this.owner.t;
    const name = title.trim();
    if (!name || hasBadNameChars(name)) {
      this.canvas?.showMessage(t("renameInvalid"));
      return;
    }
    const path = normalizePath(joinPath(folderOfFile(file), `${name}.${file.extension}`));
    if (path === file.path) return;
    if (this.app.vault.getAbstractFileByPath(path)) {
      this.canvas?.showMessage(t("renameExists"));
      return;
    }
    await this.app.fileManager.renameFile(file, path);
  }
}
