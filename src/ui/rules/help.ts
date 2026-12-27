import type { Device } from "./device";
import type { StringKey } from "./i18n";

/** One row of the table: the keys shown on the left (a list separated by " / "; null means a non-key word taken from text) and the description on the right. */
type HelpRow = readonly [keys: string | null, text: StringKey, label?: StringKey];

interface HelpSection {
  title: StringKey;
  rows: readonly HelpRow[];
}

/** What a finger does on a phone and a tablet: only what cannot be guessed by touching the map. The rules themselves are in parts/pointer.ts. */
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

/** What the help shows on a device. A tablet may have a keyboard, so the keys follow the finger operations there. */
export function helpSections(device: Device): readonly HelpSection[] {
  if (device === "desktop") return HELP_SECTIONS;
  return device === "phone" ? GESTURE_SECTIONS : [...GESTURE_SECTIONS, ...HELP_SECTIONS];
}

/** The name of the help on a device: its title, its button and its item in the menu. */
export function helpName(device: Device): StringKey {
  return device === "desktop" ? "helpTitle" : "helpControls";
}
