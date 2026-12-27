// The lists of the menus and buttons: each is written as names of commands, and the wording, the icon and the conditions come from the
// catalog (commands.ts). The lists that differ between the devices (the header, the pane's menu, the buttons on the map) are in the
// device table (device.ts). Nothing here uses the screen (test/commands.test.ts).
import type { COMMANDS, CommandState, ListedCommand, ShownCommand } from "./commands";

/** The items of a menu, in groups with a separator between them. */
export type CommandGroups = readonly (readonly ShownCommand[])[];

/** The menu of a node (right-click, menu key, long press). It acts on the selected nodes (all of them when several). */
export const NODE_MENU: CommandGroups = [
  ["addChild", "addSibling"],
  ["edit", "toggleFold"],
  ["cut", "copy", "paste"],
  ["bold", "italic", "highlight"],
  ["exportPng", "exportPdf"],
  ["delete"],
];

/** The menu of the whole map (right-click on the background). The node menu holds what is done to a node; this holds the rest. */
export const MAP_MENU: CommandGroups = [
  ["undo", "redo"],
  ["openSearch", "presentStart", "expandAll", "collapseAll", "fit"],
  ["openAsMarkdown"],
];

/** The order of the commands about the view. The header and every menu hold them in this order (the author, 2026-12-27). */
export const VIEW_ORDER: readonly ShownCommand[] = [
  "openSearch", "present", "presentStart", "expandAll", "collapseAll", "fit", "openAsMarkdown", "help",
];

/** The header buttons that stay while presenting. The others are hidden. */
export const KEPT_WHILE_PRESENTING: ReadonlySet<ShownCommand> = new Set<ShownCommand>([
  "openSearch", "present", "expandAll", "collapseAll", "fit",
]);

/** The commands that can stand on a button on the map: those with a line drawing. */
export type DrawnCommand = { [K in ShownCommand]: (typeof COMMANDS)[K] extends { drawing: unknown } ? K : never }[ShownCommand];

/** One box of buttons at the bottom left of the map, with its classes in `styles.css`. */
export interface ButtonBox {
  className: string;
  buttonClass: string;
  commands: readonly DrawnCommand[];
}

/** "Undo" and "Redo": there is no Ctrl+Z without a keyboard. */
export const HISTORY_BOX: ButtonBox = {
  className: "mind-sweeper-history",
  buttonClass: "mind-sweeper-history-button",
  commands: ["undo", "redo"],
};
/** "Edit", joined to the right of them. Adding and deleting are in the menu of a long press. */
export const EDIT_BOX: ButtonBox = {
  className: "mind-sweeper-edit-buttons",
  buttonClass: "mind-sweeper-edit-button",
  commands: ["edit"],
};

/** The commands of the map registered with Obsidian. The ids must not change: Obsidian stores the user's hotkeys by them. */
export const OBSIDIAN_COMMANDS: readonly (readonly [id: string, command: ListedCommand])[] = [
  ["fit", "fit"],
  ["expand-all", "expandAll"],
  ["collapse-all", "collapseAll"],
  ["search", "openSearch"],
  ["toggle-presentation", "present"],
];

/** One item of a menu, ready to be drawn. */
export type MenuEntry = CommandState & { command: ShownCommand };

/** The items a menu shows right now, group by group. A command that is not offered is left out, and so is a group with nothing left. */
export function menuEntries(groups: CommandGroups, state: (command: ShownCommand) => CommandState): MenuEntry[][] {
  return groups
    .map((group) => group.map((command) => ({ command, ...state(command) })).filter((entry) => entry.offered))
    .filter((group) => group.length > 0);
}
