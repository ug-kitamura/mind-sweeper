// The table of keys and modes. The keys the map handles, and what they do in each context, are written here (openspec/specs/architecture).
// It does not use the screen (the unit test test/keymap.test.ts can check the table alone).
// The registration that gives them priority over Obsidian hotkeys (registeredKeys) is built from this table too.

/** What a key does. Branching inside an action (Esc clears a multiple selection → closes the search bar, and so on) is written on the action side (parts/keyboard.ts). */
export type Command =
  | "addChild"
  | "addSibling"
  | "addSiblingBefore"
  | "edit"
  | "toggleFold"
  | "delete"
  /** Clears a multiple selection. If there is none, closes the search bar. If neither, the key is not handled. */
  | "escape"
  /** Folds if unfolded. If folded (or it has no children), moves to the parent. */
  | "closeOrParent"
  | "left"
  | "right"
  | "up"
  | "down"
  | "extendUp"
  | "extendDown"
  /** Ctrl/Cmd + arrows: up and down reorder among siblings, right moves a level down, left moves a level up. */
  | "shiftLeft"
  | "shiftRight"
  | "shiftUp"
  | "shiftDown"
  | "selectRoot"
  | "selectLast"
  | "firstSibling"
  | "lastSibling"
  | "toggleCheck"
  /** The node menu. It opens when the key is released (watched in parts/keyboard.ts). */
  | "menu"
  | "undo"
  | "redo"
  /** Bold and italic. While editing, on the selected range; otherwise on the whole text. */
  | "bold"
  | "italic"
  | "openSearch"
  | "searchNext"
  | "searchPrev"
  | "closeSearch"
  /** Esc while presenting. Closes the search bar if it is showing. Otherwise ends the presentation. */
  | "exitPresent"
  /** Just swallow it. Does nothing, but the key is handled (and not passed to an Obsidian hotkey on the same key). */
  | "block";

/**
 * Contexts. Keys are checked in this order: modal (passed to the modal without consulting the table) → always, search, searchField → field → present → map.
 * - always: at any time
 * - search: while the search bar is showing (wherever the focus is)
 * - searchField: inside the search bar
 * - field: inside the input field being edited (keys that belong only to the input field are held by its part)
 * - present: while presenting
 * - map: normal
 */
export type When = "always" | "search" | "searchField" | "field" | "present" | "map";

/**
 * Modifier conditions. Mod is Ctrl or Cmd.
 * - "" means none pressed. "Shift" "Alt" "Mod" "Mod+Shift" mean exactly those
 * - "*" means any. "Shift+*" means Shift and anything else. "Mod+Shift?" means Mod, no Alt, Shift optional
 */
export type Mods = "" | "Shift" | "Alt" | "Mod" | "Mod+Shift" | "*" | "Shift+*" | "Mod+Shift?";

export type KeyRow = readonly [key: string, mods: Mods, when: When, run: Command];

/** The key pressed. key is KeyboardEvent.key as it is. mod is Ctrl or Cmd. */
export interface KeyPress {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/**
 * The key table. Within a context, an earlier row matches first.
 * Single-character keys ("l" and so on) are case-insensitive.
 */
export const KEYMAP: readonly KeyRow[] = [
  // ---- Normal
  ["Tab", "", "map", "addChild"],
  ["Insert", "", "map", "addChild"],
  ["Enter", "", "map", "addSibling"],
  ["Enter", "Shift", "map", "addSiblingBefore"],
  ["Enter", "Alt", "map", "edit"],
  ["F2", "", "map", "edit"],
  [" ", "", "map", "toggleFold"],
  ["Delete", "", "map", "delete"],
  ["Backspace", "", "map", "closeOrParent"],
  ["ArrowLeft", "", "map", "left"],
  ["ArrowRight", "", "map", "right"],
  ["ArrowUp", "", "map", "up"],
  ["ArrowDown", "", "map", "down"],
  // Shift+↑↓ extends the selection. Shift+←→ does nothing (a multiple selection stays as it is)
  ["ArrowLeft", "Shift", "map", "block"],
  ["ArrowRight", "Shift", "map", "block"],
  ["ArrowUp", "Shift", "map", "extendUp"],
  ["ArrowDown", "Shift", "map", "extendDown"],
  ["Escape", "", "map", "escape"],
  ["ArrowLeft", "Mod", "map", "shiftLeft"],
  ["ArrowRight", "Mod", "map", "shiftRight"],
  ["ArrowUp", "Mod", "map", "shiftUp"],
  ["ArrowDown", "Mod", "map", "shiftDown"],
  ["Home", "Mod", "map", "selectRoot"],
  ["End", "Mod", "map", "selectLast"],
  ["Home", "", "map", "firstSibling"],
  ["End", "", "map", "lastSibling"],
  ["l", "Mod", "map", "toggleCheck"],
  ["ContextMenu", "", "map", "menu"],
  ["F10", "Shift", "map", "menu"],
  ["z", "Mod", "map", "undo"],
  ["z", "Mod+Shift", "map", "redo"],
  ["y", "Mod", "map", "redo"],
  ["b", "Mod", "map", "bold"],
  ["i", "Mod", "map", "italic"],

  // ---- The input field being edited
  ["b", "Mod", "field", "bold"],
  ["i", "Mod", "field", "italic"],

  // ---- Search
  ["f", "Mod", "always", "openSearch"],
  ["F3", "", "search", "searchNext"],
  ["F3", "Shift", "search", "searchPrev"],
  ["Enter", "", "searchField", "searchNext"],
  ["Enter", "Shift", "searchField", "searchPrev"],
  ["Escape", "", "searchField", "closeSearch"],

  // ---- While presenting. Only moving the selection and folding work
  [" ", "", "present", "toggleFold"],
  ["Escape", "", "present", "exitPresent"],
  ["Backspace", "", "present", "closeOrParent"],
  ["ArrowLeft", "", "present", "left"],
  ["ArrowRight", "", "present", "right"],
  ["ArrowUp", "", "present", "up"],
  ["ArrowDown", "", "present", "down"],
  ["Home", "Mod", "present", "selectRoot"],
  ["End", "Mod", "present", "selectLast"],
  ["Home", "", "present", "firstSibling"],
  ["End", "", "present", "lastSibling"],
  // Editing keys (add, remove, move, marks, undo, menu) are just swallowed
  ["Tab", "*", "present", "block"],
  ["Insert", "*", "present", "block"],
  ["Enter", "*", "present", "block"],
  ["F2", "*", "present", "block"],
  ["Delete", "*", "present", "block"],
  ["ContextMenu", "*", "present", "block"],
  ["F10", "Shift+*", "present", "block"],
  ["ArrowLeft", "*", "present", "block"],
  ["ArrowRight", "*", "present", "block"],
  ["ArrowUp", "*", "present", "block"],
  ["ArrowDown", "*", "present", "block"],
  ["l", "Mod+Shift?", "present", "block"],
  ["z", "Mod+Shift?", "present", "block"],
  ["y", "Mod+Shift?", "present", "block"],
  ["b", "Mod+Shift?", "present", "block"],
  ["i", "Mod+Shift?", "present", "block"],
];

function modsMatch(mods: Mods, p: KeyPress): boolean {
  switch (mods) {
    case "":
      return !p.mod && !p.shift && !p.alt;
    case "Shift":
      return p.shift && !p.mod && !p.alt;
    case "Alt":
      return p.alt && !p.mod && !p.shift;
    case "Mod":
      return p.mod && !p.alt && !p.shift;
    case "Mod+Shift":
      return p.mod && p.shift && !p.alt;
    case "*":
      return true;
    case "Shift+*":
      return p.shift;
    case "Mod+Shift?":
      return p.mod && !p.alt;
  }
}

/** The action matching the pressed key in that context. null if none. */
export function findKey(press: KeyPress, when: When): Command | null {
  for (const [key, mods, rowWhen, run] of KEYMAP) {
    if (rowWhen !== when) continue;
    if ((key.length === 1 ? press.key.toLowerCase() : press.key) !== key) continue;
    if (modsMatch(mods, press)) return run;
  }
  return null;
}

/** Things that act before the start of Japanese IME input (the order is as it has been). */
const BEFORE_IME: ReadonlySet<Command> = new Set<Command>(["bold", "italic", "menu"]);

/**
 * Keys in the normal context. The rules after the table (decided by conditions rather than by which key) are written only here.
 * - imeStart: typing started with the Japanese IME. Start editing with an empty field and let the field receive the composing text
 * - type: a single-character key not in the table. Keep the marker, replace the content with the typed character and start editing
 *
 * composing is whether the key belongs to an IME composition. typable is whether the selected node can be written in a one-line input field (not the root, code, quotes or tables).
 */
export function mapKey(press: KeyPress, composing: boolean, typable: boolean): Command | "imeStart" | "type" | null {
  const run = findKey(press, "map");
  if (run && BEFORE_IME.has(run)) return run;
  if (composing) return !press.mod && !press.alt && typable ? "imeStart" : null;
  if (run) return run;
  return press.key.length === 1 && !press.mod && !press.alt && typable ? "type" : null;
}

/** How modifiers are written when registering with Obsidian. */
export type RegisteredMod = "Mod" | "Shift" | "Alt";

const REGISTERED_MODS: Partial<Record<Mods, RegisteredMod[]>> = {
  "": [],
  Shift: ["Shift"],
  Alt: ["Alt"],
  Mod: ["Mod"],
  "Mod+Shift": ["Mod", "Shift"],
};

/**
 * The keys registered with Obsidian (to give the map priority over Obsidian hotkeys on the same keys).
 * Built in table order, without duplicates, from the rows whose modifiers are written as "exactly those".
 */
export function registeredKeys(): [RegisteredMod[], string][] {
  const seen = new Set<string>();
  const keys: [RegisteredMod[], string][] = [];
  for (const [key, mods] of KEYMAP) {
    const list = REGISTERED_MODS[mods];
    if (!list || seen.has(mods + "|" + key)) continue;
    seen.add(mods + "|" + key);
    keys.push([[...list], key]);
  }
  return keys;
}
