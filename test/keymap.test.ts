// Unit tests for the table of keys and modes (src/ui/rules/keymap.ts).
// The expected results are the behavior before the table (the conditions of handleKey, presentKey, searchKey and formatKey, copied as they were).
import { strict as assert } from "node:assert";
import { Command, KEYMAP, KeyPress, When, findKey, mapKey, registeredKeys } from "../src/ui/rules/keymap";
import { GESTURE_SECTIONS, HELP_SECTIONS, helpName, helpSections } from "../src/ui/rules/help";
import { resolveLanguage, translator } from "../src/ui/rules/i18n";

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

// ------------------------------------------------------------------ Keys registered with Obsidian

/** The list written by hand in view.ts before the table (37 keys). */
const OLD_KEYS: [string[], string][] = [
  [[], "Tab"],
  [[], "Insert"],
  [[], "Enter"],
  [["Shift"], "Enter"],
  [["Alt"], "Enter"],
  [[], "F2"],
  [[], " "],
  [[], "Delete"],
  [[], "Backspace"],
  [[], "ArrowLeft"],
  [[], "ArrowRight"],
  [[], "ArrowUp"],
  [[], "ArrowDown"],
  [["Shift"], "ArrowLeft"],
  [["Shift"], "ArrowRight"],
  [["Shift"], "ArrowUp"],
  [["Shift"], "ArrowDown"],
  [[], "Escape"],
  [["Mod"], "ArrowLeft"],
  [["Mod"], "ArrowRight"],
  [["Mod"], "ArrowUp"],
  [["Mod"], "ArrowDown"],
  [["Mod"], "Home"],
  [["Mod"], "End"],
  [[], "Home"],
  [[], "End"],
  [["Mod"], "l"],
  [[], "ContextMenu"],
  [["Shift"], "F10"],
  [["Mod"], "z"],
  [["Mod", "Shift"], "z"],
  [["Mod"], "y"],
  [["Mod"], "b"],
  [["Mod"], "i"],
  [["Mod"], "f"],
  [[], "F3"],
  [["Shift"], "F3"],
];

test("The registered keys are the same 37 in the same order as before", () => {
  assert.equal(OLD_KEYS.length, 37);
  assert.deepEqual(registeredKeys(), OLD_KEYS);
});

test("Every registered key works somewhere in a context other than presenting", () => {
  const whens: When[] = ["always", "search", "searchField", "field", "map"];
  for (const [mods, key] of registeredKeys()) {
    const press: KeyPress = { key, mod: mods.includes("Mod"), shift: mods.includes("Shift"), alt: mods.includes("Alt") };
    assert.ok(whens.some((when) => findKey(press, when) !== null), `${mods.join("+")} ${key}`);
  }
});

// ------------------------------------------------------------------ Results of consulting the table

/** The keys to try: every key in the table, uppercase ones, and keys not in the table. */
const KEYS = [
  ...new Set(KEYMAP.map((row) => row[0])),
  "L", "Z", "Y", "B", "I", "F",
  "a", "A", "1", "-", "あ", "F1", "F4", "F10", "PageUp", "PageDown", "Process", "Shift", "Control", "Dead", "Unidentified",
];

function eachPress(fn: (press: KeyPress, label: string) => void): void {
  for (const key of KEYS) {
    for (let bits = 0; bits < 8; bits++) {
      const press = { key, mod: !!(bits & 1), shift: !!(bits & 2), alt: !!(bits & 4) };
      fn(press, `${press.mod ? "Mod+" : ""}${press.shift ? "Shift+" : ""}${press.alt ? "Alt+" : ""}[${key}]`);
    }
  }
}

const DIRECTION: Record<string, "left" | "right" | "up" | "down"> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};
const SHIFT_DIRECTION: Record<string, Command> = {
  ArrowLeft: "shiftLeft",
  ArrowRight: "shiftRight",
  ArrowUp: "shiftUp",
  ArrowDown: "shiftDown",
};

/** The earlier conditions of formatKey. */
function oldFormat(p: KeyPress): Command | null {
  if (!p.mod || p.alt || p.shift) return null;
  const key = p.key.toLowerCase();
  return key === "b" ? "bold" : key === "i" ? "italic" : null;
}

/**
 * The earlier conditions of handleKey for the normal context (after formatKey).
 * Includes the rules after the table: imeStart (start of Japanese IME input), type (start editing with a single-character key).
 */
function oldMap(p: KeyPress, composing: boolean, line: boolean, hasParent: boolean): Command | "imeStart" | "type" | null {
  const format = oldFormat(p);
  if (format) return format;
  const { key, mod } = p;
  const plain = !mod && !p.alt && !p.shift;
  const alt = p.alt && !mod && !p.shift;
  const menuKey = (key === "ContextMenu" && plain) || (key === "F10" && p.shift && !mod && !p.alt);
  if (menuKey) return "menu";
  if (composing) {
    if (mod || p.alt || !line || !hasParent) return null;
    return "imeStart";
  }
  const shiftOnly = p.shift && !mod && !p.alt;
  if (key === "Tab" && plain) return "addChild";
  else if (key === "Insert" && plain) return "addChild";
  else if (key === "Enter" && plain) return "addSibling";
  else if (key === "Enter" && p.shift && !mod && !p.alt) return "addSiblingBefore";
  else if (key === "Enter" && alt) return "edit";
  else if (key === "F2" && plain) return "edit";
  else if (key === " " && plain) return "toggleFold";
  else if (key === "Delete" && plain) return "delete";
  // Before, there were 2 rows: with a multiple selection, and with the search bar showing. If neither, it fell through and matched nothing
  else if (key === "Escape" && plain) return "escape";
  else if (key === "Backspace" && plain) return "closeOrParent";
  else if (key.startsWith("Arrow") && plain) return DIRECTION[key] ?? null;
  else if (key.startsWith("Arrow") && shiftOnly) {
    if (key === "ArrowUp") return "extendUp";
    if (key === "ArrowDown") return "extendDown";
    return "block";
  } else if (key.startsWith("Arrow") && mod && !p.alt && !p.shift) return SHIFT_DIRECTION[key] ?? null;
  else if (key === "Home" && mod && !p.alt && !p.shift) return "selectRoot";
  else if (key === "End" && mod && !p.alt && !p.shift) return "selectLast";
  else if ((key === "Home" || key === "End") && plain) return key === "Home" ? "firstSibling" : "lastSibling";
  else if (key.toLowerCase() === "l" && mod && !p.alt && !p.shift) return "toggleCheck";
  else if (key.toLowerCase() === "z" && mod && !p.alt) return p.shift ? "redo" : "undo";
  else if (key.toLowerCase() === "y" && mod && !p.alt && !p.shift) return "redo";
  else if (key.length === 1 && !mod && !p.alt && line && hasParent) return "type";
  return null;
}

/** The earlier conditions of presentKey (IME keys were excluded before it). */
function oldPresent(p: KeyPress): Command | null {
  const { mod } = p;
  const plain = !mod && !p.alt && !p.shift;
  const modOnly = mod && !p.alt && !p.shift;
  const key = p.key.toLowerCase();
  if (p.key === " " && plain) return "toggleFold";
  else if (p.key === "Escape" && plain) return "exitPresent";
  else if (p.key === "Backspace" && plain) return "closeOrParent";
  else if (p.key.startsWith("Arrow") && plain) return DIRECTION[p.key] ?? null;
  else if (p.key === "Home" && modOnly) return "selectRoot";
  else if (p.key === "End" && modOnly) return "selectLast";
  else if ((p.key === "Home" || p.key === "End") && plain) return p.key === "Home" ? "firstSibling" : "lastSibling";
  else if (
    ["Tab", "Insert", "Enter", "F2", "Delete", "ContextMenu"].includes(p.key) ||
    (p.key === "F10" && p.shift) ||
    p.key.startsWith("Arrow") ||
    (mod && !p.alt && ["l", "z", "y", "b", "i"].includes(key))
  ) {
    return "block";
  }
  return null;
}

/** The earlier conditions of searchKey. open is whether the bar is showing; inField is whether the key is inside the bar (and not composing). */
function oldSearch(p: KeyPress, open: boolean, inField: boolean): Command | null {
  const { mod } = p;
  if (p.key.toLowerCase() === "f" && mod && !p.alt && !p.shift) return "openSearch";
  else if (!open || mod || p.alt) return null;
  else if (p.key === "F3") return p.shift ? "searchPrev" : "searchNext";
  else if (!inField) return null;
  else if (p.key === "Enter") return p.shift ? "searchPrev" : "searchNext";
  else if (p.key === "Escape" && !p.shift) return "closeSearch";
  return null;
}

/** The new dispatch (consults the table in the same order as searchKey in parts/keyboard.ts). */
function newSearch(p: KeyPress, open: boolean, inField: boolean): Command | null {
  let run = findKey(p, "always");
  if (!run && open) {
    run = findKey(p, "search");
    if (!run && inField) run = findKey(p, "searchField");
  }
  return run;
}

test("Normal context: for every combination of key and modifiers, the same action as before", () => {
  let checked = 0;
  for (const composing of [false, true]) {
    for (const line of [false, true]) {
      for (const hasParent of [false, true]) {
        eachPress((press, label) => {
          const state = `${label} 変換中=${composing} 1 行=${line} 親=${hasParent}`;
          assert.equal(mapKey(press, composing, line && hasParent), oldMap(press, composing, line, hasParent), state);
          checked++;
        });
      }
    }
  }
  assert.equal(checked, KEYS.length * 8 * 8);
});

test("Presenting: the keys that work and the keys that are only swallowed are the same as before", () => {
  eachPress((press, label) => assert.equal(findKey(press, "present"), oldPresent(press), label));
});

test("Keys only swallowed while presenting (including those with any modifiers)", () => {
  const blocked = (key: string, mods: Partial<KeyPress> = {}) =>
    findKey({ key, mod: false, shift: false, alt: false, ...mods }, "present");
  for (const key of ["Tab", "Insert", "Enter", "F2", "Delete", "ContextMenu"]) {
    assert.equal(blocked(key), "block", key);
    assert.equal(blocked(key, { mod: true, shift: true, alt: true }), "block", key);
  }
  assert.equal(blocked("F10", { shift: true }), "block");
  assert.equal(blocked("F10"), null);
  assert.equal(blocked("ArrowUp", { mod: true }), "block");
  assert.equal(blocked("ArrowUp", { shift: true }), "block");
  for (const key of ["l", "z", "y", "b", "i", "Z"]) {
    assert.equal(blocked(key, { mod: true }), "block", key);
    assert.equal(blocked(key, { mod: true, shift: true }), "block", key);
    assert.equal(blocked(key, { mod: true, alt: true }), null, key);
    assert.equal(blocked(key), null, key);
  }
  // Keys that work
  assert.equal(blocked("ArrowUp"), "up");
  assert.equal(blocked(" "), "toggleFold");
  assert.equal(blocked("Escape"), "exitPresent");
  // Search works while presenting too (context always)
  assert.equal(blocked("f", { mod: true }), null);
  assert.equal(findKey({ key: "f", mod: true, shift: false, alt: false }, "always"), "openSearch");
});

test("The input field being edited: bold and italic only", () => {
  eachPress((press, label) => assert.equal(findKey(press, "field"), oldFormat(press), label));
});

test("Search: the same action as before, depending on whether the bar is showing and whether the key is inside it", () => {
  for (const open of [false, true]) {
    for (const inField of [false, true]) {
      eachPress((press, label) => {
        assert.equal(newSearch(press, open, inField), oldSearch(press, open, inField), `${label} 欄=${open} 中=${inField}`);
      });
    }
  }
});

test("Single-character keys are case-insensitive. Named keys are case-sensitive", () => {
  const mod = { mod: true, shift: false, alt: false };
  assert.equal(findKey({ key: "L", ...mod }, "map"), "toggleCheck");
  assert.equal(findKey({ key: "F", ...mod }, "always"), "openSearch");
  assert.equal(findKey({ key: "enter", mod: false, shift: false, alt: false }, "map"), null);
});

test("Rules after the table: the start of Japanese IME input, and single-character keys", () => {
  const plain = { mod: false, shift: false, alt: false };
  // The start of IME input is checked before the table (even Enter starts editing)
  assert.equal(mapKey({ key: "Process", ...plain }, true, true), "imeStart");
  assert.equal(mapKey({ key: "Enter", ...plain }, true, true), "imeStart");
  // On the root, code, quotes and tables, typing does not start editing
  assert.equal(mapKey({ key: "Process", ...plain }, true, false), null);
  assert.equal(mapKey({ key: "a", ...plain }, false, false), null);
  // The bold, italic and menu keys act before the start of IME input
  assert.equal(mapKey({ key: "b", mod: true, shift: false, alt: false }, true, true), "bold");
  assert.equal(mapKey({ key: "ContextMenu", ...plain }, true, true), "menu");
  // A single-character key not in the table starts editing. Shift may be held
  assert.equal(mapKey({ key: "a", ...plain }, false, true), "type");
  assert.equal(mapKey({ key: "A", mod: false, shift: true, alt: false }, false, true), "type");
  assert.equal(mapKey({ key: " ", mod: false, shift: true, alt: false }, false, true), "type");
  assert.equal(mapKey({ key: "a", mod: true, shift: false, alt: false }, false, true), null);
});

test("No two rows in the same context have the same key and modifiers", () => {
  const seen = new Set<string>();
  for (const [key, mods, when] of KEYMAP) {
    const id = `${when}|${mods}|${key}`;
    assert.ok(!seen.has(id), id);
    seen.add(id);
  }
});

// ------------------------------------------------------------------ The keyboard shortcut table (help)

test("Every key in the help table is in the key table, and every description exists in both Japanese and English", () => {
  const NAMES: Record<string, string> = { "↑": "ArrowUp", "↓": "ArrowDown", "→": "ArrowRight", "←": "ArrowLeft", Space: " ", Esc: "Escape" };
  const press = (label: string): KeyPress => {
    const parts = label.split("+");
    const name = parts.pop()!;
    const key = NAMES[name] ?? (name.length === 1 ? name.toLowerCase() : name);
    return { key, mod: parts.includes("Ctrl"), shift: parts.includes("Shift"), alt: parts.includes("Alt") };
  };
  const ja = translator("ja");
  const en = translator("en");
  let keys = 0;
  for (const section of HELP_SECTIONS) {
    assert.ok(ja(section.title) && en(section.title) && ja(section.title) !== en(section.title));
    for (const [labels, text, label] of section.rows) {
      for (const k of [text, ...(label ? [label] : [])]) assert.ok(ja(k) && en(k) && ja(k) !== en(k), k);
      if (labels === null || labels === "[[") continue;
      for (const one of labels.split(" / ")) {
        const when: When = section.title === "helpEditing" ? "field" : "map";
        // Commit, cancel and line break while editing are taken by the input field, so the key table has only the mark keys there. Only map keys are checked here
        // Copy, cut and paste are taken through the browser's copy / cut / paste events, not as keys
        if (when === "map" && !/^Ctrl\+[CXV]$/.test(one)) assert.ok(findKey(press(one), "map") ?? findKey(press(one), "always"), `${one} はキーの表に無い`);
        keys++;
      }
    }
  }
  assert.equal(keys, 36);
});

test("The help shows the keys on desktop, the finger operations on a phone, and both on a tablet", () => {
  assert.deepEqual(helpSections("desktop"), HELP_SECTIONS);
  assert.deepEqual(helpSections("phone"), GESTURE_SECTIONS);
  assert.deepEqual(helpSections("tablet"), [...GESTURE_SECTIONS, ...HELP_SECTIONS]);
  assert.deepEqual([helpName("desktop"), helpName("phone"), helpName("tablet")], ["helpTitle", "helpControls", "helpControls"]);
  const ja = translator("ja");
  const en = translator("en");
  for (const section of GESTURE_SECTIONS) {
    for (const k of [section.title, ...section.rows.flatMap(([, text, label]) => [text, label!])]) assert.ok(ja(k) && en(k) && ja(k) !== en(k), k);
    // A finger operation is written in words, not as a key
    assert.ok(section.rows.every(([keys]) => keys === null));
  }
});

test("Language setting: auto follows Obsidian, en and ja override it", () => {
  assert.equal(resolveLanguage("auto", "ja"), "ja");
  assert.equal(resolveLanguage("auto", "de"), "de");
  assert.equal(resolveLanguage("en", "ja"), "en");
  assert.equal(resolveLanguage("ja", "en"), "ja");
  // Anything but Japanese falls back to English
  assert.equal(translator(resolveLanguage("auto", "de"))("fit"), translator("en")("fit"));
  assert.equal(translator(resolveLanguage("ja", "en"))("fit"), translator("ja")("fit"));
});

console.log(`keymap: ${passed} tests passed`);
