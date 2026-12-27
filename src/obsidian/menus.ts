import { Menu } from "obsidian";
import { isBlock } from "../domain/tree";
import type { ReadonlyNode } from "../domain/tree";
import type { MindMap } from "../ui/mind-map";
import type { EditMenu } from "../ui/ports/host";
import { DEVICES } from "../ui/rules/device";
import type { Translate } from "../ui/rules/i18n";
import type { ExportFormat } from "../ui/widgets/export-image";
import { currentDevice } from "./device";

/** What the menus need. */
export interface MenuContext {
  map: MindMap;
  t: Translate;
  /** The window the map is in (the clipboard is per window). */
  win: Window;
  /** Saves the node and everything below it as PNG or PDF. */
  exportNode(node: ReadonlyNode, format: ExportFormat): void;
  /** Starts presentation mode. */
  present(): void;
  /** Switches the pane to the Markdown view. */
  openAsMarkdown(): void;
}

type Point = { x: number; y: number };

/** The node menu (right-click, menu key). It acts on the selected nodes (all of them when several). */
export function showNodeMenu(ctx: MenuContext, node: ReadonlyNode, at: Point): void {
  const { map, t } = ctx;
  const menu = new Menu();
  const add = (title: string, icon: string, run: () => void) =>
    menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(run));
  // With several selected, only what can be done to all of them is shown (cut, copy, delete)
  const many = map.selection().length > 1;
  const clipboard = ctx.win.navigator.clipboard;
  const failed = () => void map.showMessage(t("clipboardFailed"));
  // The menu acts on the selected nodes (all of them when several). The result is the same as the keys Ctrl+C / Ctrl+X / Ctrl+V
  const copy = async (cut: boolean) => {
    const text = map.copyText();
    if (!text) return;
    try {
      await clipboard.writeText(text);
    } catch {
      return failed();
    }
    if (cut) map.cutText();
  };
  const paste = async () => {
    let text: string;
    try {
      text = await clipboard.readText();
    } catch {
      return failed();
    }
    map.pasteText(text, node);
  };

  if (!many) {
    // Code, quotes and tables cannot have children, so the add item is not shown
    if (!isBlock(node)) add(t("addChild"), "plus", () => map.addChild(node));
    if (node.parent) add(t("addSibling"), "list-plus", () => map.addSibling(node));
    menu.addSeparator();
    add(t("edit"), "pencil", () => map.edit(node));
    if (node.children.length) {
      add(t(node.collapsed ? "unfold" : "fold"), node.collapsed ? "chevrons-up-down" : "chevrons-down-up", () =>
        map.toggleFold(node),
      );
    }
    menu.addSeparator();
  }
  if (node.parent) add(t("cut"), "scissors", () => void copy(true));
  add(t("copy"), "copy", () => void copy(false));
  if (!many && !isBlock(node)) add(t("paste"), "clipboard-paste", () => void paste());
  // Marks on the whole text. Only headings, bullets, numbered items and text (the root is the file name; code, quotes and tables hold Markdown)
  if (many || (node.parent && !isBlock(node))) {
    menu.addSeparator();
    add(t("bold"), "bold", () => map.toggleFormat("bold"));
    add(t("italic"), "italic", () => map.toggleFormat("italic"));
    add(t("highlight"), "highlighter", () => map.toggleFormat("highlight"));
  }
  if (!many && DEVICES[currentDevice()].offersExport) {
    // The whole map for the root, otherwise that node and below. PNG and PDF are separate items (so one click chooses)
    menu.addSeparator();
    add(t(node.parent ? "exportBranchPng" : "exportAllPng"), "image-down", () => ctx.exportNode(node, "png"));
    add(t(node.parent ? "exportBranchPdf" : "exportAllPdf"), "file-down", () => ctx.exportNode(node, "pdf"));
  }
  if (node.parent) {
    menu.addSeparator();
    add(t("remove"), "trash-2", () => map.deleteSelection());
  }
  menu.showAtPosition(at);
}

/** Adds "Undo" and "Redo" to a menu. Each is disabled when there is nothing to undo or to redo. */
export function addHistoryItems(menu: Menu, map: MindMap, t: Translate, section?: string): void {
  const add = (title: string, icon: string, enabled: boolean, run: () => void) =>
    menu.addItem((item) => {
      item.setTitle(title).setIcon(icon).setDisabled(!enabled).onClick(run);
      if (section) item.setSection(section);
    });
  add(t("undo"), "undo-2", map.canUndo, () => map.undo());
  add(t("redo"), "redo-2", map.canRedo, () => map.redo());
}

/** The menu of the whole map (right-click on the background). The node menu holds what is done to a node; this holds the rest. */
export function showMapMenu(ctx: MenuContext, at: Point): void {
  const { map, t } = ctx;
  const menu = new Menu();
  const add = (title: string, icon: string, run: () => void) =>
    menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(run));
  addHistoryItems(menu, map, t);
  menu.addSeparator();
  // The same order as the buttons of the header (the author, 2026-12-27)
  add(t("search"), "search", () => map.openSearch());
  add(t("presentStart"), "play", () => ctx.present());
  add(t("expandAll"), "chevrons-up-down", () => map.expandAll());
  add(t("collapseAll"), "chevrons-down-up", () => map.collapseAll());
  add(t("fit"), "maximize", () => map.fit());
  menu.addSeparator();
  add(t("openAsMarkdown"), "file-text", () => ctx.openAsMarkdown());
  menu.showAtPosition(at);
}

/** The menu of the input field while editing. Paste is enabled only when no range is selected. */
export function showEditMenu(ctx: MenuContext, edit: EditMenu, at: Point): void {
  const { map, t } = ctx;
  const menu = new Menu();
  const add = (title: string, icon: string, enabled: boolean, run: () => void) =>
    menu.addItem((item) => item.setTitle(title).setIcon(icon).setDisabled(!enabled).onClick(run));
  const clipboard = ctx.win.navigator.clipboard;
  const failed = () => void map.showMessage(t("clipboardFailed"));
  const copy = async (cut: boolean) => {
    try {
      await clipboard.writeText(edit.selectedText);
    } catch {
      return failed();
    }
    if (cut) edit.run("delete");
  };
  const picked = edit.hasSelection;
  add(t("cut"), "scissors", picked, () => void copy(true));
  add(t("copy"), "copy", picked, () => void copy(false));
  // Paste only when no range is selected (specified by the owner)
  const paste = async () => {
    try {
      edit.insert(await clipboard.readText());
    } catch {
      failed();
    }
  };
  add(t("paste"), "clipboard-paste", !picked, () => void paste());
  if (edit.formats) {
    menu.addSeparator();
    add(t("bold"), "bold", picked, () => edit.run("bold"));
    add(t("italic"), "italic", picked, () => edit.run("italic"));
    add(t("highlight"), "highlighter", picked, () => edit.run("highlight"));
    add(t("inlineCode"), "code", picked, () => edit.run("code"));
  }
  menu.addSeparator();
  add(t("remove"), "trash-2", picked, () => edit.run("delete"));
  add(t("selectAll"), "text-select", true, () => edit.run("selectAll"));
  // Even when closed without choosing, focus and the range go back to the input field. It may be called before or after an item runs
  menu.onHide(() => window.setTimeout(() => edit.close(), 0));
  menu.showAtPosition(at);
}
