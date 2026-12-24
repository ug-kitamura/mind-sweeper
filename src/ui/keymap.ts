// キーとモードの表。マップが受け取るキーと、場面ごとの働きは、ここに書く（openspec/specs/architecture）。
// 画面を使わない（単体テスト test/keymap.test.ts で、表だけを確かめられる）。
// Obsidian のホットキーより優先させるための登録（registeredKeys）も、この表から作る。

/** キーの働き。中の場合分け（Esc は、複数の選択を外す → 検索の欄を閉じる、など）は、働きの側（parts/keyboard.ts）に書く。 */
export type Command =
  | "addChild"
  | "addSibling"
  | "addSiblingBefore"
  | "edit"
  | "toggleFold"
  | "delete"
  /** 複数の選択を外す。無ければ、検索の欄を閉じる。どちらでもなければ、キーを受け取らない。 */
  | "escape"
  /** 開いていれば閉じる。閉じていれば（子がいなければ）親へ移る。 */
  | "closeOrParent"
  | "left"
  | "right"
  | "up"
  | "down"
  | "extendUp"
  | "extendDown"
  /** Ctrl/Cmd + 矢印: 上下は兄弟内の並べ替え、右はチャンクダウン、左はチャンクアップ。 */
  | "shiftLeft"
  | "shiftRight"
  | "shiftUp"
  | "shiftDown"
  | "selectRoot"
  | "selectLast"
  | "firstSibling"
  | "lastSibling"
  | "toggleCheck"
  /** ノードのメニュー。開くのは、キーを離したとき（parts/keyboard.ts の見張り）。 */
  | "menu"
  | "undo"
  | "redo"
  /** 太字と斜体。編集中は選んでいる範囲、そうでなければ文字全体。 */
  | "bold"
  | "italic"
  | "openSearch"
  | "searchNext"
  | "searchPrev"
  | "closeSearch"
  /** プレゼン中の Esc。検索の欄が出ていれば閉じる。出ていなければ、プレゼンを終える。 */
  | "exitPresent"
  /** 止めるだけ。何もしないが、キーは受け取る（Obsidian の同じキーのホットキーにも渡さない）。 */
  | "block";

/**
 * 場面。キーを見る順は、モーダル（表を引かずにモーダルへ渡す）→ always・search・searchField → field → present → map。
 * - always: いつでも
 * - search: 検索の欄が出ているとき（フォーカスがどこにあっても）
 * - searchField: 検索の欄の中
 * - field: 編集中の入力欄の中（入力欄の中だけのキーは、入力欄の部品が持つ）
 * - present: プレゼン中
 * - map: ふつう
 */
export type When = "always" | "search" | "searchField" | "field" | "present" | "map";

/**
 * 修飾キーの条件。Mod は Ctrl か Cmd。
 * - "" は何も押さない。"Shift" "Alt" "Mod" "Mod+Shift" は、それだけを押す
 * - "*" は問わない。"Shift+*" は Shift と、ほかは問わない。"Mod+Shift?" は Mod、Alt なし、Shift は問わない
 */
export type Mods = "" | "Shift" | "Alt" | "Mod" | "Mod+Shift" | "*" | "Shift+*" | "Mod+Shift?";

export type KeyRow = readonly [key: string, mods: Mods, when: When, run: Command];

/** 押されたキー。key は KeyboardEvent.key のまま。mod は Ctrl か Cmd。 */
export interface KeyPress {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/**
 * キーの表。同じ場面の中では、上の行が先に当たる。
 * 1 文字のキー（"l" など）は、大文字と小文字を区別しない。
 */
export const KEYMAP: readonly KeyRow[] = [
  // ---- ふつう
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
  // Shift+↑↓ は選択を広げる。Shift+←→ は何もしない（複数の選択は、そのまま）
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

  // ---- 編集中の入力欄
  ["b", "Mod", "field", "bold"],
  ["i", "Mod", "field", "italic"],

  // ---- 検索
  ["f", "Mod", "always", "openSearch"],
  ["F3", "", "search", "searchNext"],
  ["F3", "Shift", "search", "searchPrev"],
  ["Enter", "", "searchField", "searchNext"],
  ["Enter", "Shift", "searchField", "searchPrev"],
  ["Escape", "", "searchField", "closeSearch"],

  // ---- プレゼン中。働くのは、選択の移動と開閉だけ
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
  // 編集のキー（足す、消す、動かす、書式、元に戻す、メニュー）は、止めるだけ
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

/** その場面で、押されたキーに当たる働き。無ければ null。 */
export function findKey(press: KeyPress, when: When): Command | null {
  for (const [key, mods, rowWhen, run] of KEYMAP) {
    if (rowWhen !== when) continue;
    if ((key.length === 1 ? press.key.toLowerCase() : press.key) !== key) continue;
    if (modsMatch(mods, press)) return run;
  }
  return null;
}

/** 日本語入力の打ち始めより先に働く物（今までの順のまま）。 */
const BEFORE_IME: ReadonlySet<Command> = new Set<Command>(["bold", "italic", "menu"]);

/**
 * ふつうの場面でのキー。表のあとの決まり（どのキーかではなく、条件で決まる物）は、ここだけに書く。
 * - imeStart: 日本語入力で打ち始めた。入力欄を空にして編集に入り、変換中の文字は欄に受け取らせる
 * - type: 表に無い 1 文字のキー。記号は残し、中身を打った文字に置き換えて編集に入る
 *
 * composing は、日本語入力の変換中のキーか。typable は、選んでいるノードが 1 行の入力欄で書けるか（ルートと、コード・引用・表を除く）。
 */
export function mapKey(press: KeyPress, composing: boolean, typable: boolean): Command | "imeStart" | "type" | null {
  const run = findKey(press, "map");
  if (run && BEFORE_IME.has(run)) return run;
  if (composing) return !press.mod && !press.alt && typable ? "imeStart" : null;
  if (run) return run;
  return press.key.length === 1 && !press.mod && !press.alt && typable ? "type" : null;
}

/** Obsidian に登録するときの修飾キーの書き方。 */
export type RegisteredMod = "Mod" | "Shift" | "Alt";

const REGISTERED_MODS: Partial<Record<Mods, RegisteredMod[]>> = {
  "": [],
  Shift: ["Shift"],
  Alt: ["Alt"],
  Mod: ["Mod"],
  "Mod+Shift": ["Mod", "Shift"],
};

/**
 * Obsidian に登録するキー（Obsidian 側の同じキーのホットキーより、マップを優先させる）。
 * 修飾キーを「それだけ」と書いた行から、重なりを除いて、表の順に作る。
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
