// キーとモードの表（src/ui/keymap.ts）の単体テスト。
// 期待する結果は、表にする前の動き（handleKey、presentKey、searchKey、formatKey の条件を、そのまま書き写した物）。
import { strict as assert } from "node:assert";
import { Command, KEYMAP, KeyPress, When, findKey, mapKey, registeredKeys } from "../src/ui/keymap";
import { HELP_SECTIONS } from "../src/ui/help";
import { resolveLanguage, translator } from "../src/ui/i18n";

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

// ------------------------------------------------------------------ Obsidian に登録するキー

/** 表にする前に、view.ts に手で書いてあった一覧（37 個）。 */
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

test("登録するキーは、前の 37 個と同じ並び", () => {
  assert.equal(OLD_KEYS.length, 37);
  assert.deepEqual(registeredKeys(), OLD_KEYS);
});

test("登録するキーは、どれも、プレゼン中でない場面のどこかで働く", () => {
  const whens: When[] = ["always", "search", "searchField", "field", "map"];
  for (const [mods, key] of registeredKeys()) {
    const press: KeyPress = { key, mod: mods.includes("Mod"), shift: mods.includes("Shift"), alt: mods.includes("Alt") };
    assert.ok(whens.some((when) => findKey(press, when) !== null), `${mods.join("+")} ${key}`);
  }
});

// ------------------------------------------------------------------ 表を引いた結果

/** 試すキー。表に出てくるキーの全部と、大文字、表に無いキー。 */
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

/** 前の formatKey の条件。 */
function oldFormat(p: KeyPress): Command | null {
  if (!p.mod || p.alt || p.shift) return null;
  const key = p.key.toLowerCase();
  return key === "b" ? "bold" : key === "i" ? "italic" : null;
}

/**
 * 前の handleKey の、ふつうの場面の条件（formatKey のあと）。
 * 表のあとの決まりも含む: imeStart（日本語入力の打ち始め）、type（1 文字のキーで編集に入る）。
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
  // 前は、複数の選択があるとき、検索の欄が出ているとき、の 2 行。どちらでもなければ、下へ流れて、どれにも当たらない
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

/** 前の presentKey の条件（日本語入力のキーは、その前に外している）。 */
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

/** 前の searchKey の条件。open は欄が出ているか、inField は欄の中のキーか（日本語入力の変換中でない）。 */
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

/** 新しい振り分け（parts/keyboard.ts の searchKey と同じ順で、表を引く）。 */
function newSearch(p: KeyPress, open: boolean, inField: boolean): Command | null {
  let run = findKey(p, "always");
  if (!run && open) {
    run = findKey(p, "search");
    if (!run && inField) run = findKey(p, "searchField");
  }
  return run;
}

test("ふつうの場面: どのキーと修飾キーの組でも、前と同じ働き", () => {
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

test("プレゼン中: 働くキーと、止めるだけのキーが、前と同じ", () => {
  eachPress((press, label) => assert.equal(findKey(press, "present"), oldPresent(press), label));
});

test("プレゼン中に止めるだけのキー（修飾キーを問わない物を含む）", () => {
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
  // 働くキー
  assert.equal(blocked("ArrowUp"), "up");
  assert.equal(blocked(" "), "toggleFold");
  assert.equal(blocked("Escape"), "exitPresent");
  // 検索は、プレゼン中も働く（場面 always）
  assert.equal(blocked("f", { mod: true }), null);
  assert.equal(findKey({ key: "f", mod: true, shift: false, alt: false }, "always"), "openSearch");
});

test("編集中の入力欄: 太字と斜体だけ", () => {
  eachPress((press, label) => assert.equal(findKey(press, "field"), oldFormat(press), label));
});

test("検索: 欄が出ているか、欄の中かで、前と同じ働き", () => {
  for (const open of [false, true]) {
    for (const inField of [false, true]) {
      eachPress((press, label) => {
        assert.equal(newSearch(press, open, inField), oldSearch(press, open, inField), `${label} 欄=${open} 中=${inField}`);
      });
    }
  }
});

test("1 文字のキーは、大文字と小文字を区別しない。名前のキーは区別する", () => {
  const mod = { mod: true, shift: false, alt: false };
  assert.equal(findKey({ key: "L", ...mod }, "map"), "toggleCheck");
  assert.equal(findKey({ key: "F", ...mod }, "always"), "openSearch");
  assert.equal(findKey({ key: "enter", mod: false, shift: false, alt: false }, "map"), null);
});

test("表のあとの決まり: 日本語入力の打ち始めと、1 文字のキー", () => {
  const plain = { mod: false, shift: false, alt: false };
  // 日本語入力の打ち始めは、表より先に見る（Enter でも、編集に入る）
  assert.equal(mapKey({ key: "Process", ...plain }, true, true), "imeStart");
  assert.equal(mapKey({ key: "Enter", ...plain }, true, true), "imeStart");
  // ルートと、コード・引用・表では、打ち始めても編集に入らない
  assert.equal(mapKey({ key: "Process", ...plain }, true, false), null);
  assert.equal(mapKey({ key: "a", ...plain }, false, false), null);
  // 太字・斜体・メニューのキーは、日本語入力の打ち始めより先に働く
  assert.equal(mapKey({ key: "b", mod: true, shift: false, alt: false }, true, true), "bold");
  assert.equal(mapKey({ key: "ContextMenu", ...plain }, true, true), "menu");
  // 表に無い 1 文字のキーは、編集に入る。Shift を押していてもよい
  assert.equal(mapKey({ key: "a", ...plain }, false, true), "type");
  assert.equal(mapKey({ key: "A", mod: false, shift: true, alt: false }, false, true), "type");
  assert.equal(mapKey({ key: " ", mod: false, shift: true, alt: false }, false, true), "type");
  assert.equal(mapKey({ key: "a", mod: true, shift: false, alt: false }, false, true), null);
});

test("同じ場面の中に、同じキーと修飾キーの行が 2 つ無い", () => {
  const seen = new Set<string>();
  for (const [key, mods, when] of KEYMAP) {
    const id = `${when}|${mods}|${key}`;
    assert.ok(!seen.has(id), id);
    seen.add(id);
  }
});

// ------------------------------------------------------------------ ショートカットキーの表（ヘルプ）

test("ヘルプの表のキーは、どれもキーの表にあり、説明は日本語と英語の両方がある", () => {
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
        // 編集中の確定・取り消し・改行は入力欄が受けるので、キーの表には書式のキーしか無い。ここでは、マップのキーだけを見る
        // コピー・切り取り・貼り付けは、キーではなく、ブラウザの copy / cut / paste の出来事で受ける
        if (when === "map" && !/^Ctrl\+[CXV]$/.test(one)) assert.ok(findKey(press(one), "map") ?? findKey(press(one), "always"), `${one} はキーの表に無い`);
        keys++;
      }
    }
  }
  assert.equal(keys, 36);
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
