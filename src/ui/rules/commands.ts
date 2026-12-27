// The catalog of commands: every operation of an open map that a key, a menu, a button or an Obsidian command can start, under one name
// (openspec/specs/architecture). The key table (keymap.ts) and the lists of the menus and buttons (surfaces.ts, device.ts) name a command;
// its wording, its icon and when it is offered and enabled are written only here. It does not use the screen (test/commands.test.ts).
// What a command does is in parts/commands.ts (`by: "map"`) and in obsidian/host.ts (`by: "host"`).
import { ReadonlyNode, isBlock } from "../../domain/tree";
import type { DeviceProfile } from "./device";
import type { StringKey } from "./i18n";

/** What the wording, the icon and the conditions of a command are decided from. Values only, nothing of the screen. */
export interface Situation {
  /** The node the command acts on. */
  node: ReadonlyNode;
  /** An operation on the selection acts on several nodes. (A node selected together with its own descendants counts as one.) */
  many: boolean;
  presenting: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** An input field is open. */
  editing: boolean;
  /** What is particular to the device. */
  profile: DeviceProfile;
}

/** One command. A command that only keys start has neither wording nor icon. */
interface CommandSpec {
  /** Who carries it out: the map itself, or the Obsidian view around it. */
  by: "map" | "host";
  /** Whether it changes the note. (Folding and the selection are not part of the note.) */
  changesNote: boolean;
  label?: StringKey | ((now: Situation) => StringKey);
  /** The name in Obsidian's list of commands, where it differs from `label`. */
  listedAs?: StringKey;
  /** The name of the icon in menus and in the header (one of Obsidian's, or `HELP_ICON`). */
  icon?: string | ((now: Situation) => string);
  /** The line drawing on a button on the map (a name in `TOOL_SVG`). */
  drawing?: "undo" | "redo" | "edit";
  /** Whether a menu shows it. Always when left out. (Buttons are always shown.) */
  offered?: (now: Situation) => boolean;
  /** Whether it can be used. Always when left out. */
  enabled?: (now: Situation) => boolean;
}

/**
 * The name under which the picture of the help button is registered with Obsidian (the plugin adds and removes it).
 * Obsidian puts this name on the drawn `<svg>` as a class, so it must not be a class that `styles.css` styles.
 */
export const HELP_ICON = "mind-sweeper-help-icon";

/** Code, quotes, tables, comments and rules cannot have children. */
const oneThatHoldsChildren = (now: Situation) => !now.many && !isBlock(now.node);
/** Marks are for headings, items and text (the root is the file name; code, quotes and tables hold Markdown). With several nodes, those that cannot take one are skipped. */
const markable = (now: Situation) => now.many || (!!now.node.parent && !isBlock(now.node));
const notTheRoot = (now: Situation) => !!now.node.parent;
const one = (now: Situation) => !now.many;
/** The whole map for the root, otherwise that node and below. PNG and PDF are separate commands, so that one click chooses. */
const exportable = (now: Situation) => !now.many && now.profile.offersExport;

export const COMMANDS = {
  // ---- Writing
  addChild: { by: "map", changesNote: true, label: "addChild", icon: "plus", offered: oneThatHoldsChildren },
  addSibling: { by: "map", changesNote: true, label: "addSibling", icon: "list-plus", offered: (now) => !now.many && !!now.node.parent },
  addSiblingBefore: { by: "map", changesNote: true },
  edit: { by: "map", changesNote: true, label: "edit", icon: "pencil", drawing: "edit", offered: one, enabled: (now) => !now.presenting },
  delete: { by: "map", changesNote: true, label: "remove", icon: "trash-2", offered: notTheRoot },
  toggleCheck: { by: "map", changesNote: true },
  /** Bold and italic (and highlight). A key, while editing: on the selected range. Otherwise on the whole text. */
  bold: { by: "map", changesNote: true, label: "bold", icon: "bold", offered: markable },
  italic: { by: "map", changesNote: true, label: "italic", icon: "italic", offered: markable },
  highlight: { by: "map", changesNote: true, label: "highlight", icon: "highlighter", offered: markable },
  /** Cut, copy and paste from the menu. Ctrl+X / C / V are not keys of the key table: they come as the browser's cut, copy and paste events (parts/clipboard.ts). */
  cut: { by: "map", changesNote: true, label: "cut", icon: "scissors", offered: notTheRoot },
  copy: { by: "map", changesNote: false, label: "copy", icon: "copy" },
  paste: { by: "map", changesNote: true, label: "paste", icon: "clipboard-paste", offered: oneThatHoldsChildren },
  /** Ctrl/Cmd + arrows: up and down reorder among siblings, right moves a level down, left moves a level up. */
  shiftLeft: { by: "map", changesNote: true },
  shiftRight: { by: "map", changesNote: true },
  shiftUp: { by: "map", changesNote: true },
  shiftDown: { by: "map", changesNote: true },
  /** A dimmed button on the map can still be pressed (see parts/map-buttons.ts). */
  undo: { by: "map", changesNote: true, label: "undo", icon: "undo-2", drawing: "undo", enabled: (now) => now.canUndo },
  redo: { by: "map", changesNote: true, label: "redo", icon: "redo-2", drawing: "redo", enabled: (now) => now.canRedo },

  // ---- Folding and moving the selection
  toggleFold: {
    by: "map",
    changesNote: false,
    label: (now) => (now.node.collapsed ? "unfold" : "fold"),
    icon: (now) => (now.node.collapsed ? "chevrons-up-down" : "chevrons-down-up"),
    offered: (now) => !now.many && now.node.children.length > 0,
  },
  /** Folds if unfolded. If folded (or it has no children), moves to the parent. */
  closeOrParent: { by: "map", changesNote: false },
  left: { by: "map", changesNote: false },
  right: { by: "map", changesNote: false },
  up: { by: "map", changesNote: false },
  down: { by: "map", changesNote: false },
  extendUp: { by: "map", changesNote: false },
  extendDown: { by: "map", changesNote: false },
  selectRoot: { by: "map", changesNote: false },
  selectLast: { by: "map", changesNote: false },
  firstSibling: { by: "map", changesNote: false },
  lastSibling: { by: "map", changesNote: false },
  /** Clears a multiple selection. If there is none, closes the search bar. If neither, the key is not handled. */
  escape: { by: "map", changesNote: false },
  /** The node menu. It opens when the key is released (watched in parts/keyboard.ts). */
  menu: { by: "map", changesNote: false },
  /** Just swallow it. Does nothing, but the key is handled (and not passed to an Obsidian hotkey on the same key). */
  block: { by: "map", changesNote: false },

  // ---- The view
  openSearch: { by: "map", changesNote: false, label: "search", icon: "search" },
  searchNext: { by: "map", changesNote: false },
  searchPrev: { by: "map", changesNote: false },
  closeSearch: { by: "map", changesNote: false },
  /** Starts a presentation, or ends the one that is running (the button in the header, the Obsidian command). */
  present: { by: "host", changesNote: false, label: "presentStart", listedAs: "presentToggle", icon: "play" },
  /** Starts a presentation, and never ends one (the menus: the item says "Start", also when one was started while the menu was open). */
  presentStart: { by: "host", changesNote: false, label: "presentStart", icon: "play" },
  /** Esc while presenting. Closes the search bar if it is showing. Otherwise ends the presentation. */
  exitPresent: { by: "map", changesNote: false },
  expandAll: { by: "map", changesNote: false, label: "expandAll", icon: "chevrons-up-down" },
  collapseAll: { by: "map", changesNote: false, label: "collapseAll", icon: "chevrons-down-up" },
  fit: { by: "map", changesNote: false, label: "fit", icon: "maximize" },

  // ---- Outside the map
  openAsMarkdown: { by: "host", changesNote: false, label: "openAsMarkdown", icon: "file-text" },
  help: { by: "host", changesNote: false, label: (now) => now.profile.helpName, icon: HELP_ICON },
  openRightSidebar: { by: "host", changesNote: false, label: "openRightSidebar", icon: "sidebar-right" },
  exportPng: {
    by: "host",
    changesNote: false,
    label: (now) => (now.node.parent ? "exportBranchPng" : "exportAllPng"),
    icon: "image-down",
    offered: exportable,
  },
  exportPdf: {
    by: "host",
    changesNote: false,
    label: (now) => (now.node.parent ? "exportBranchPdf" : "exportAllPdf"),
    icon: "file-down",
    offered: exportable,
  },
} as const satisfies Record<string, CommandSpec>;

type Catalog = typeof COMMANDS;

export type CommandName = keyof Catalog;
/** The commands that can stand in a menu or on a button: those with a wording and an icon. */
export type ShownCommand = { [K in CommandName]: Catalog[K] extends { label: unknown; icon: unknown } ? K : never }[CommandName];
/** The commands that can stand in Obsidian's list of commands: those whose wording does not depend on the situation. */
export type ListedCommand = { [K in ShownCommand]: Catalog[K] extends { label: StringKey } ? K : never }[ShownCommand];
/** The commands the Obsidian view carries out. */
export type HostCommand = { [K in CommandName]: Catalog[K] extends { by: "host" } ? K : never }[CommandName];

/** How a command stands right now, for a menu item or a button. */
export interface CommandState {
  offered: boolean;
  enabled: boolean;
  label: StringKey;
  icon: string;
}

const specOf = (name: CommandName): CommandSpec => COMMANDS[name];

export function commandState(name: ShownCommand, now: Situation): CommandState {
  const { label, icon, offered, enabled } = specOf(name) as CommandSpec & Required<Pick<CommandSpec, "label" | "icon">>;
  return {
    offered: offered?.(now) ?? true,
    enabled: enabled?.(now) ?? true,
    label: typeof label === "function" ? label(now) : label,
    icon: typeof icon === "function" ? icon(now) : icon,
  };
}

/** The name of a command in Obsidian's list of commands. */
export function listedName(name: ListedCommand): StringKey {
  const spec = COMMANDS[name];
  return "listedAs" in spec ? spec.listedAs : spec.label;
}

export function isHostCommand(name: CommandName): name is HostCommand {
  return specOf(name).by === "host";
}
