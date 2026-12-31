import { Component, MarkdownRenderer, TFile, normalizePath } from "obsidian";
import { hasBadNameChars, joinPath } from "../domain/names";
import type { ReadonlyNode } from "../domain/tree";
import type { MapHost } from "../ui/ports/host";
import type { HostCommand } from "../ui/rules/commands";
import type { PaneChrome } from "./chrome";
import { currentDevice, isMac } from "./device";
import { draggedLabel, draggedLinks, importFiles } from "./file-import";
import { suggestLinks } from "./link-suggestions";
import { MenuContext, showEditMenu, showMapMenu, showNodeMenu } from "./menus";
import { folderOfFile } from "./vault-paths";
import type { MindMapView, ViewOwner } from "./view";

/** Connects what the map asks of the outside (`MapHost`) to Obsidian and to the files of the same layer. */
export function createHost(view: MindMapView, owner: ViewOwner, chrome: PaneChrome): MapHost {
  const { app } = view;
  const { store, t } = owner;
  // Folds are remembered by the list of titles, so update them when a title or the structure changes too
  const syncFolds = () => {
    if (view.file && view.canvas) store.setFolds(view.file.path, view.canvas.getFoldedPaths());
    view.noteFoldChange();
  };
  const show = (text: string, ms?: number) => view.canvas?.showMessage(text, ms) ?? null;
  const menus = (): MenuContext | null => {
    const map = view.canvas;
    if (!map) return null;
    return { map, t, win: view.contentEl.ownerDocument.defaultView ?? window };
  };
  /** The commands of the catalog that the view carries out. */
  const commands: Record<HostCommand, (node: ReadonlyNode) => void> = {
    present: () => view.setPresenting(!view.isPresenting),
    presentStart: () => view.setPresenting(true),
    openAsMarkdown: () => void owner.showMarkdown(view.leaf),
    help: () => view.canvas?.toggleHelp(isMac()),
    openRightSidebar: () => app.workspace.rightSplit.expand(),
    exportPng: (node) => void view.exportNode(node, "png"),
    exportPdf: (node) => void view.exportNode(node, "pdf"),
  };
  return {
    markdown: {
      renderMarkdown: (markdown, el) => {
        const child = view.addChild(new Component());
        const done = MarkdownRenderer.render(app, markdown, el, view.file?.path ?? "", child);
        return { done, dispose: () => view.removeChild(child) };
      },
    },
    resources: { resolveMedia: (link) => resolveMedia(view, link), readMedia: (link) => view.readMedia(link) },
    files: {
      importFiles: async (files, pasted) => {
        const source = view.file;
        return source ? importFiles({ app, source, mediaTo: store.data.importMediaTo, t, show }, files, pasted) : [];
      },
      draggedLinks: (event) => (view.file ? draggedLinks(app, event, view.file) : null),
      draggedLabel: () => draggedLabel(app),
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
    hostCommands: { run: (command, node) => commands[command](node) },
    links: { suggestLinks: (query) => suggestLinks(app, view.file?.path ?? "", query) },
    store: {
      onChange: () => {
        view.requestSave();
        syncFolds();
      },
      onFoldChange: syncFolds,
      onViewChange: () => {
        const state = view.file && view.canvas?.getViewState();
        if (view.file && state) store.setView(view.file.path, state);
        view.noteViewChange();
      },
      onPaletteToggle: (open) => owner.setPaletteOpen(open),
    },
    note: { renameRoot: (title) => void renameFile(view, owner, title) },
    presentation: { exit: () => view.setPresenting(false) },
    display: { onScaleChange: (scale) => chrome.showScale(scale) },
    device: currentDevice(),
    t,
  };
}

/** Gets the URL used to display the target of an image or video embed. null if it is not in the vault. */
function resolveMedia(view: MindMapView, link: string): string | null {
  if (/^https?:\/\//i.test(link)) return link;
  const file = mediaFile(view, link);
  return file ? view.app.vault.getResourcePath(file) : null;
}

/** Reads the image file of an embed (for the reduced copy of its thumbnail). null for an outside address or a file that is not in the vault. */
export async function readMedia(view: MindMapView, link: string): Promise<ArrayBuffer | null> {
  if (/^https?:\/\//i.test(link)) return null;
  const file = mediaFile(view, link);
  return file ? view.app.vault.readBinary(file) : null;
}

/** The vault file an embed points to. null if it is not in the vault. */
function mediaFile(view: MindMapView, link: string): TFile | null {
  let path = link;
  try {
    path = decodeURIComponent(link);
  } catch {
    // Look it up as it is
  }
  return view.app.metadataCache.getFirstLinkpathDest(path, view.file?.path ?? "");
}

/** The root's title is the file name, so when it is edited the file is renamed. */
async function renameFile(view: MindMapView, { t }: ViewOwner, title: string): Promise<void> {
  const file = view.file;
  if (!file) return;
  const name = title.trim();
  if (!name || hasBadNameChars(name)) {
    view.canvas?.showMessage(t("renameInvalid"));
    return;
  }
  const path = normalizePath(joinPath(folderOfFile(file), `${name}.${file.extension}`));
  if (path === file.path) return;
  if (view.app.vault.getAbstractFileByPath(path)) {
    view.canvas?.showMessage(t("renameExists"));
    return;
  }
  await view.app.fileManager.renameFile(file, path);
}
