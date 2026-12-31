import type { DeviceProfile } from "./device";
import type { StringKey } from "./i18n";

/** One row of the table: the keys shown on the left (a list separated by " / "; null means a non-key word taken from text) and the description on the right. */
type HelpRow = readonly [keys: string | null, text: StringKey, label?: StringKey];

export interface HelpSection {
  title: StringKey;
  rows: readonly HelpRow[];
}

/** What a finger does on a phone and a tablet: only what cannot be guessed by touching the map. The rules themselves are in pointer.ts. */
export const GESTURE_SECTIONS: readonly HelpSection[] = [
  {
    title: "touchView",
    rows: [
      [null, "touchSelect", "touchTap"],
      [null, "touchFold", "touchTapAgain"],
      [null, "touchPan", "touchSwipe"],
      [null, "touchZoom", "touchPinch"],
    ],
  },
  {
    title: "touchWrite",
    rows: [
      [null, "touchEdit", "touchPencil"],
      [null, "touchNodeMenu", "touchHold"],
      [null, "touchMapMenu", "touchHoldBackground"],
    ],
  },
  {
    title: "touchMove",
    rows: [
      [null, "touchCarry", "touchHoldAndMove"],
      [null, "touchDropChild", "touchOnRight"],
      [null, "touchDropBefore", "touchOnLeft"],
    ],
  },
];

/** The contents of the keyboard shortcut table, section by section from the top. The key rules themselves are in keymap.ts. */
export const HELP_SECTIONS: readonly HelpSection[] = [
  {
    title: "helpMove",
    rows: [
      ["↑ / ↓", "helpUpDown"],
      ["→ / ←", "helpRightLeft"],
      ["Home / End", "helpHomeEnd"],
      ["Ctrl+Home / Ctrl+End", "helpRootLast"],
    ],
  },
  {
    title: "helpWrite",
    rows: [
      ["Enter / Shift+Enter", "helpSibling"],
      ["Tab / Insert", "helpChild"],
      [null, "helpTypeOver", "helpTyping"],
      ["F2", "helpEdit"],
      ["Delete", "helpDelete"],
    ],
  },
  {
    title: "helpArrange",
    rows: [
      ["Ctrl+↑ / Ctrl+↓", "helpReorder"],
      ["Ctrl+→ / Ctrl+←", "helpShift"],
      ["Space", "helpFold"],
      ["Backspace", "helpFoldOrParent"],
    ],
  },
  {
    title: "helpSelect",
    rows: [
      ["Shift+↑ / Shift+↓", "helpExtend"],
      ["Ctrl+C / Ctrl+X", "helpCopyCut"],
      ["Ctrl+V", "helpPaste"],
      ["Ctrl+Z / Ctrl+Shift+Z", "helpUndo"],
    ],
  },
  {
    title: "helpFormat",
    rows: [
      ["Ctrl+B / Ctrl+I", "helpBoldItalic"],
      ["Ctrl+L", "helpCheck"],
      ["Ctrl+F", "helpSearch"],
      ["F5", "fit"],
      ["Shift+F10", "helpMenu"],
    ],
  },
  {
    title: "helpEditing",
    rows: [
      ["Enter", "helpCommit"],
      ["Tab", "helpCommitChild"],
      ["Esc", "helpCancel"],
      ["Alt+Enter", "helpNewline"],
      ["[[", "helpLink"],
    ],
  },
];

/** The sections of the tables the help shows on a device (`help` of the device table), one table after another. */
export function helpSections(kinds: DeviceProfile["help"]): readonly HelpSection[] {
  return kinds.flatMap((kind) => (kind === "gestures" ? GESTURE_SECTIONS : HELP_SECTIONS));
}

/**
 * The sections in the two columns of the help, left then right, in order. A section weighs its rows plus one (its heading); the
 * split is the one whose taller side is shortest, and on a tie the left side gets more.
 */
export function helpColumns(sections: readonly HelpSection[]): [left: readonly HelpSection[], right: readonly HelpSection[]] {
  const weights = sections.map((section) => section.rows.length + 1);
  const total = weights.reduce((sum, w) => sum + w, 0);
  let [best, tallest, left] = [sections.length, total, 0];
  for (let k = 1; k < sections.length; k++) {
    left += weights[k - 1];
    const taller = Math.max(left, total - left);
    if (taller <= tallest) [best, tallest] = [k, taller];
  }
  return [sections.slice(0, best), sections.slice(best)];
}
