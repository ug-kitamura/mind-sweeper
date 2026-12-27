// Unit tests for the catalog of commands (src/ui/rules/commands.ts) and the lists of the menus and buttons (src/ui/rules/surfaces.ts, and the
// lists in the device table). The expected menus were recorded by running the code from before the catalog (where each menu, the header and the
// buttons had their own wording, icons and conditions) in the test browser, with wordings replaced by their keys. They are not written by hand.
import { strict as assert } from "node:assert";
import type { ReadonlyNode } from "../src/domain/tree";
import { Editor } from "../src/editor/editor";
import { COMMANDS, ShownCommand, Situation, commandState, isHostCommand, listedName } from "../src/ui/rules/commands";
import { DEVICES, type Device } from "../src/ui/rules/device";
import { KEYMAP } from "../src/ui/rules/keymap";
import { KEPT_WHILE_PRESENTING, MAP_MENU, NODE_MENU, OBSIDIAN_COMMANDS, VIEW_ORDER, menuEntries } from "../src/ui/rules/surfaces";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error("FAIL: " + name);
    throw e;
  }
}

/** The groups of a menu (separators stand between them), each item as "wording icon", with "off" when it is disabled. */
type Menu = string[][];

const NOTE = "# A\n\n- leaf\n- up\n  - kid\n\n- other\n\n```\ncode\n```\n\n> quote\n\n| a |\n| - |\n| b |\n\ntext\n\n<!-- note -->\n\n---\n";

/** What is selected, by the text of the nodes ("" is the root), and the node the menu was opened on (the last one when not written). */
const SELECTIONS = {
  leaf: { select: ["leaf"] },
  withChildren: { select: ["up"] },
  heading: { select: ["A"] },
  root: { select: [""] },
  code: { select: ["code"] },
  quote: { select: ["quote"] },
  table: { select: ["| a |"] },
  text: { select: ["text"] },
  comment: { select: ["note"] },
  rule: { select: ["---"] },
  folded: { select: ["up"], fold: true },
  many: { select: ["leaf", "other"] },
  manyWithCode: { select: ["leaf", "code"] },
  manyClickedParent: { select: ["leaf", "up"] },
  parentAndItsChild: { select: ["up", "kid"] },
  manyIncludingRoot: { select: ["leaf", ""] },
  rootWhileOthersSelected: { select: ["leaf", "other"], on: "" },
} satisfies Record<string, { select: string[]; on?: string; fold?: boolean }>;

/** What can be undone and redone, and whether a presentation is running. */
const MOMENTS = {
  fresh: { canUndo: false, canRedo: false, presenting: false },
  canUndo: { canUndo: true, canRedo: false, presenting: false },
  canRedo: { canUndo: false, canRedo: true, presenting: false },
  canUndoAndRedo: { canUndo: true, canRedo: true, presenting: false },
  presenting: { canUndo: false, canRedo: false, presenting: true },
};

// ------------------------------------------------------------------ Recorded from the code before the catalog

const NODE_MENUS: Record<"desktop" | "phone", Record<keyof typeof SELECTIONS, Menu>> = {
  desktop: {
    leaf: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    withChildren: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    heading: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    root: [
      ["addChild plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["copy copy", "paste clipboard-paste"],
      ["exportAllPng image-down", "exportAllPdf file-down"],
    ],
    code: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    quote: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    table: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    text: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    comment: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    rule: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    folded: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil", "unfold chevrons-up-down"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    many: [
      ["cut scissors", "copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    manyWithCode: [
      ["cut scissors", "copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    manyClickedParent: [
      ["cut scissors", "copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    parentAndItsChild: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["exportBranchPng image-down", "exportBranchPdf file-down"],
      ["remove trash-2"],
    ],
    manyIncludingRoot: [
      ["addChild plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["copy copy", "paste clipboard-paste"],
      ["exportAllPng image-down", "exportAllPdf file-down"],
    ],
    rootWhileOthersSelected: [
      ["copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
    ],
  },
  phone: {
    leaf: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    withChildren: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    heading: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    root: [
      ["addChild plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["copy copy", "paste clipboard-paste"],
    ],
    code: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["remove trash-2"],
    ],
    quote: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["remove trash-2"],
    ],
    table: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["remove trash-2"],
    ],
    text: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    comment: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["remove trash-2"],
    ],
    rule: [
      ["addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy"],
      ["remove trash-2"],
    ],
    folded: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil", "unfold chevrons-up-down"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    many: [
      ["cut scissors", "copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    manyWithCode: [
      ["cut scissors", "copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    manyClickedParent: [
      ["cut scissors", "copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    parentAndItsChild: [
      ["addChild plus", "addSibling list-plus"],
      ["edit pencil"],
      ["cut scissors", "copy copy", "paste clipboard-paste"],
      ["bold bold", "italic italic", "highlight highlighter"],
      ["remove trash-2"],
    ],
    manyIncludingRoot: [
      ["addChild plus"],
      ["edit pencil", "fold chevrons-down-up"],
      ["copy copy", "paste clipboard-paste"],
    ],
    rootWhileOthersSelected: [
      ["copy copy"],
      ["bold bold", "italic italic", "highlight highlighter"],
    ],
  },
};

const MAP_MENUS: Record<keyof typeof MOMENTS, Menu> = {
  fresh: [
    ["undo undo-2 off", "redo redo-2 off"],
    ["search search", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up", "fit maximize"],
    ["openAsMarkdown file-text"],
  ],
  canUndo: [
    ["undo undo-2", "redo redo-2 off"],
    ["search search", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up", "fit maximize"],
    ["openAsMarkdown file-text"],
  ],
  canRedo: [
    ["undo undo-2 off", "redo redo-2"],
    ["search search", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up", "fit maximize"],
    ["openAsMarkdown file-text"],
  ],
  canUndoAndRedo: [
    ["undo undo-2", "redo redo-2"],
    ["search search", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up", "fit maximize"],
    ["openAsMarkdown file-text"],
  ],
  presenting: [
    ["undo undo-2 off", "redo redo-2 off"],
    ["search search", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up", "fit maximize"],
    ["openAsMarkdown file-text"],
  ],
};

/** One group, in the section "pane" of Obsidian's menu. */
const PANE_MENUS: Record<"desktop" | "phone", Record<keyof typeof MOMENTS, string[]>> = {
  desktop: {
    fresh: ["undo undo-2 off", "redo redo-2 off", "openAsMarkdown file-text"],
    canUndo: ["undo undo-2", "redo redo-2 off", "openAsMarkdown file-text"],
    canRedo: ["undo undo-2 off", "redo redo-2", "openAsMarkdown file-text"],
    canUndoAndRedo: ["undo undo-2", "redo redo-2", "openAsMarkdown file-text"],
    presenting: ["undo undo-2 off", "redo redo-2 off", "openAsMarkdown file-text"],
  },
  phone: {
    fresh: [
      "undo undo-2 off", "redo redo-2 off", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up",
      "openAsMarkdown file-text", "helpControls mind-sweeper-help-icon", "openRightSidebar sidebar-right",
    ],
    canUndo: [
      "undo undo-2", "redo redo-2 off", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up",
      "openAsMarkdown file-text", "helpControls mind-sweeper-help-icon", "openRightSidebar sidebar-right",
    ],
    canRedo: [
      "undo undo-2 off", "redo redo-2", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up",
      "openAsMarkdown file-text", "helpControls mind-sweeper-help-icon", "openRightSidebar sidebar-right",
    ],
    canUndoAndRedo: [
      "undo undo-2", "redo redo-2", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up",
      "openAsMarkdown file-text", "helpControls mind-sweeper-help-icon", "openRightSidebar sidebar-right",
    ],
    presenting: [
      "undo undo-2 off", "redo redo-2 off", "presentStart play", "expandAll chevrons-up-down", "collapseAll chevrons-down-up",
      "openAsMarkdown file-text", "helpControls mind-sweeper-help-icon", "openRightSidebar sidebar-right",
    ],
  },
};

/** From the left. "kept": it stays while presenting. */
const HEADERS: Record<Device, string[]> = {
  desktop: [
    "search search kept", "presentStart play kept", "expandAll chevrons-up-down kept", "collapseAll chevrons-down-up kept",
    "fit maximize kept", "openAsMarkdown file-text", "helpTitle mind-sweeper-help-icon",
  ],
  tablet: [
    "search search kept", "presentStart play kept", "expandAll chevrons-up-down kept", "collapseAll chevrons-down-up kept",
    "fit maximize kept", "openAsMarkdown file-text", "helpControls mind-sweeper-help-icon",
  ],
  phone: ["search search kept", "presentStart play kept", "fit maximize kept", "openAsMarkdown file-text"],
};

/** The boxes from the left: the class of the box, then its buttons ("class command wording drawing", and "off" when dimmed). */
const MAP_BUTTONS: Record<keyof typeof MOMENTS, string[][]> = {
  fresh: [
    ["mind-sweeper-history", "mind-sweeper-history-button undo undo undo off", "mind-sweeper-history-button redo redo redo off"],
    ["mind-sweeper-edit-buttons", "mind-sweeper-edit-button edit edit edit"],
  ],
  canUndo: [
    ["mind-sweeper-history", "mind-sweeper-history-button undo undo undo", "mind-sweeper-history-button redo redo redo off"],
    ["mind-sweeper-edit-buttons", "mind-sweeper-edit-button edit edit edit"],
  ],
  canRedo: [
    ["mind-sweeper-history", "mind-sweeper-history-button undo undo undo off", "mind-sweeper-history-button redo redo redo"],
    ["mind-sweeper-edit-buttons", "mind-sweeper-edit-button edit edit edit"],
  ],
  canUndoAndRedo: [
    ["mind-sweeper-history", "mind-sweeper-history-button undo undo undo", "mind-sweeper-history-button redo redo redo"],
    ["mind-sweeper-edit-buttons", "mind-sweeper-edit-button edit edit edit"],
  ],
  presenting: [
    ["mind-sweeper-history", "mind-sweeper-history-button undo undo undo off", "mind-sweeper-history-button redo redo redo off"],
    ["mind-sweeper-edit-buttons", "mind-sweeper-edit-button edit edit edit off"],
  ],
};

// ------------------------------------------------------------------ The same, from the lists and the catalog

const DEVICE_NAMES = ["desktop", "tablet", "phone"] as const;
/** Devices whose recorded menus were the same are recorded once. */
const NODE_MENU_OF = { desktop: "desktop", tablet: "phone", phone: "phone" } as const;
const PANE_MENU_OF = { desktop: "desktop", tablet: "desktop", phone: "phone" } as const;

/** A situation read from a real note, as the map reads it. */
function situation(device: Device, selection: { select: string[]; on?: string; fold?: boolean }): Situation {
  const editor = new Editor(() => {});
  editor.load(NOTE, "", { reset: true });
  const find = (text: string): ReadonlyNode => {
    if (!text) return editor.root;
    let found: ReadonlyNode | null = null;
    const visit = (n: ReadonlyNode) => {
      if (n.parent && n.text.includes(text)) found ??= n;
      n.children.forEach(visit);
    };
    visit(editor.root);
    assert.ok(found, `no node "${text}"`);
    return found;
  };
  if (selection.fold) editor.toggleFold(find(selection.select[0]));
  editor.select(selection.select.map((text) => find(text).id));
  return {
    node: selection.on === undefined ? editor.selected : find(selection.on),
    many: editor.selection().length > 1,
    presenting: false,
    canUndo: false,
    canRedo: false,
    editing: false,
    profile: DEVICES[device],
  };
}

const at = (device: Device, moment: keyof typeof MOMENTS): Situation => ({ ...situation(device, SELECTIONS.leaf), ...MOMENTS[moment] });
const words = (...parts: (string | false)[]) => parts.filter(Boolean).join(" ");
const menuOf = (groups: Parameters<typeof menuEntries>[0], now: Situation): Menu =>
  menuEntries(groups, (command) => commandState(command, now)).map((group) =>
    group.map((entry) => words(entry.label, entry.icon, !entry.enabled && "off")),
  );

for (const device of DEVICE_NAMES) {
  test(`The node menu is the same as before in every situation: ${device}`, () => {
    for (const name of Object.keys(SELECTIONS) as (keyof typeof SELECTIONS)[]) {
      assert.deepEqual(menuOf(NODE_MENU, situation(device, SELECTIONS[name])), NODE_MENUS[NODE_MENU_OF[device]][name], name);
    }
  });

  test(`The map menu, the pane's menu, the header and the buttons on the map are the same as before: ${device}`, () => {
    for (const moment of Object.keys(MOMENTS) as (keyof typeof MOMENTS)[]) {
      const now = at(device, moment);
      const state = (command: ShownCommand) => commandState(command, now);
      assert.deepEqual(menuOf(MAP_MENU, now), MAP_MENUS[moment], moment);
      assert.deepEqual(menuOf([now.profile.paneMenu], now), [PANE_MENUS[PANE_MENU_OF[device]][moment]], moment);
      const boxes = now.profile.mapButtons.map((box) => [
        box.className,
        ...box.commands.map((c) => words(box.buttonClass, c, state(c).label, COMMANDS[c].drawing, !state(c).enabled && "off")),
      ]);
      assert.deepEqual(boxes, device === "desktop" ? [] : MAP_BUTTONS[moment], moment);
      const header = now.profile.header.map((c) => words(state(c).label, state(c).icon, KEPT_WHILE_PRESENTING.has(c) && "kept"));
      assert.deepEqual(header, HEADERS[device], moment);
    }
  });
}

test("The commands registered with Obsidian keep their ids and their names", () => {
  assert.deepEqual(
    OBSIDIAN_COMMANDS.map(([id, command]) => words(id, listedName(command))),
    ["fit fit", "expand-all expandAll", "collapse-all collapseAll", "search search", "toggle-presentation presentToggle"],
  );
});

// ------------------------------------------------------------------ Rules of the lists

test("Every list holds the commands about the view in one order", () => {
  const lists: [string, readonly ShownCommand[]][] = [
    ["node menu", NODE_MENU.flat()],
    ["map menu", MAP_MENU.flat()],
    ...DEVICE_NAMES.flatMap((device): [string, readonly ShownCommand[]][] => [
      [`header, ${device}`, DEVICES[device].header],
      [`pane's menu, ${device}`, DEVICES[device].paneMenu],
      [`buttons on the map, ${device}`, DEVICES[device].mapButtons.flatMap((box) => box.commands)],
    ]),
  ];
  for (const [name, list] of lists) {
    assert.equal(new Set(list).size, list.length, `${name}: a command twice`);
    const view = list.filter((command) => VIEW_ORDER.includes(command));
    assert.deepEqual(view, VIEW_ORDER.filter((command) => list.includes(command)), name);
  }
});

test("Every key names a command of the catalog, and no key changes the note while presenting", () => {
  for (const [key, mods, when, command] of KEYMAP) {
    assert.ok(command in COMMANDS, `${mods} ${key}`);
    if (when === "present") assert.equal(COMMANDS[command].changesNote, false, `${mods} ${key}`);
  }
});

test("The commands the Obsidian view carries out", () => {
  const names = (Object.keys(COMMANDS) as (keyof typeof COMMANDS)[]).filter(isHostCommand).sort();
  assert.deepEqual(names, ["exportPdf", "exportPng", "help", "openAsMarkdown", "openRightSidebar", "present", "presentStart"]);
});

console.log(`commands: ${passed} tests passed`);
