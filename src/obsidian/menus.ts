import { Menu } from "obsidian";
import type { ReadonlyNode } from "../domain/tree";
import type { MindMap } from "../ui/mind-map";
import type { EditMenu } from "../ui/ports/host";
import type { Translate } from "../ui/rules/i18n";
import { CommandGroups, MAP_MENU, NODE_MENU, menuEntries } from "../ui/rules/surfaces";

/** What the menus need. */
export interface MenuContext {
  map: MindMap;
  t: Translate;
  /** The window the map is in (the clipboard is per window). */
  win: Window;
}

type Point = { x: number; y: number };

/** Adds the commands of a list to a menu, with a separator between the groups. node is the node the menu is for. section is Obsidian's name of a part of its own menu. */
export function addCommands(
  menu: Menu,
  ctx: Pick<MenuContext, "map" | "t">,
  groups: CommandGroups,
  opts: { node?: ReadonlyNode; section?: string } = {},
): void {
  const { map, t } = ctx;
  menuEntries(groups, (command) => map.state(command, opts.node)).forEach((group, i) => {
    if (i > 0) menu.addSeparator();
    for (const { command, label, icon, enabled } of group) {
      menu.addItem((item) => {
        item.setTitle(t(label)).setIcon(icon).setDisabled(!enabled).onClick(() => map.run(command, opts.node));
        if (opts.section) item.setSection(opts.section);
      });
    }
  });
}

/** The node menu (right-click, menu key, long press). */
export function showNodeMenu(ctx: MenuContext, node: ReadonlyNode, at: Point): void {
  const menu = new Menu();
  addCommands(menu, ctx, NODE_MENU, { node });
  menu.showAtPosition(at);
}

/** The menu of the whole map (right-click on the background). */
export function showMapMenu(ctx: MenuContext, at: Point): void {
  const menu = new Menu();
  addCommands(menu, ctx, MAP_MENU);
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
