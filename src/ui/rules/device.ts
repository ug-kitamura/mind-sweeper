import type { ShownCommand } from "./commands";
import type { StringKey } from "./i18n";
import { ButtonBox, EDIT_BOX, HISTORY_BOX } from "./surfaces";

/**
 * The kind of device. `tablet` and `phone` are Obsidian's mobile app, where a finger is the main input.
 * It is not part of the options because it is not a setting (the options are stored as they are).
 */
export type Device = "desktop" | "tablet" | "phone";

/**
 * What differs between the devices, one named entry per difference. Nothing else compares the kind of device: whoever needs to
 * know reads the entry (`npm run check:structure`). To add a difference, add an entry here and read it where it matters.
 */
export interface DeviceProfile {
  /** A finger and a pen follow the rules of touch: touching a node only looks, and nothing changes by accident. Where this is false (a PC with a touch screen too) they follow the rules of the mouse. The help modal takes its look for fingers from this too. */
  touch: boolean;
  /** Nothing in the map can be lifted by the system's drag and drop. A long press makes the system lift a link, a picture or selected text and carry it; dropped on the map it would come back as a file to import. */
  stopsSystemDrag: boolean;
  /**
   * What is taken when dropped on the map. `vault`: only files of the vault dragged inside Obsidian (from the file list, or a link). What
   * comes from outside Obsidian is refused there (see `Drag and drop on mobile` in the file-import spec).
   */
  acceptsDrops: "all" | "vault";
  /** The buttons at the bottom left of the map: "Undo" and "Redo" (there is no Ctrl+Z) and "Edit" (there is no F2 key, and a finger on a node does not edit). */
  mapButtons: readonly ButtonBox[];
  /**
   * `remembered`: the panel opens and closes as it was left, and that is remembered. `whileUsed`: it would cover the map of a phone,
   * so it starts collapsed and collapses again after one use, and the remembered state (shared with other devices) is left alone.
   */
  panel: "remembered" | "whileUsed";
  /** Typing brings up an on-screen keyboard. It covers the lower part of the page without resizing it: only the visual viewport shrinks. */
  screenKeyboard: boolean;
  /** What plain Enter does in the input of code, quotes and tables. The on-screen keyboard has neither Alt nor Shift+Enter, so there it is a line break and the "Edit" button commits. */
  enterInMultiline: "commit" | "newline";
  /** The lowest zoom at which a note opened for the first time is shown. On a phone it is not shrunk below 100%: the text would be too small to read, and a pinch shows the rest. */
  firstFitMin: number;
  /**
   * The buttons in the header of the pane, from the left. A phone's header has room for three: search, fit and Markdown. The others are in
   * the pane's menu there (`paneMenu`), and the present button is shown only while presenting (as ⏸; hidden by CSS otherwise).
   */
  header: readonly ShownCommand[];
  /** The current zoom is shown in the header. A phone's header has no room for it. */
  headerZoom: boolean;
  /**
   * The map's items in the pane's menu, from the top. Undo and redo are here on every device: a phone and a tablet have no Ctrl+Z, and on
   * desktop it is one more way in. On a phone it also holds what does not fit in the header, and last (not an operation of the map) the
   * right sidebar (outline, properties), because Obsidian's swipe that opens it is kept off the map.
   */
  paneMenu: readonly ShownCommand[];
  /** The node menu offers the export. Saving the file is built for desktop only. */
  offersExport: boolean;
  /** Obsidian's own swipes (sidebars with one finger, back and forward with two) are kept off the map: fingers always move and zoom it. */
  keepsSwipesOff: boolean;
  /** What the map shows at its bottom is kept above Obsidian's navigation bar, which floats over the bottom of the pane on a phone. (On a tablet there is no bar, and what is measured is 0.) */
  avoidsBottomBar: boolean;
  /** The tables of the help, in the order shown. A tablet may have a keyboard, so the keys follow the finger operations there. */
  help: readonly ("gestures" | "keys")[];
  /** The name of the help: its title, its button and its item in the menu. */
  helpName: StringKey;
  /**
   * The orange of the search keyword and of a node jumped to is drawn by the map as rectangles behind the text, not by the browser as a CSS
   * highlight. The map's text cannot be selected, and WebKit (Obsidian on an iPhone and an iPad) paints no highlight on such text.
   */
  drawsTextMarks: boolean;
  /** The classes put on the root of the map, for `styles.css`. `mind-sweeper-touch`: the things that are pressed are larger. */
  rootClasses: readonly string[];
  /**
   * The classes put on the pane (header and map), for `styles.css`. `mind-sweeper-phone`: the present button is hidden until a
   * presentation runs, and the panel sits below the search bar while that shows. `mind-sweeper-mobile`: the header is not enlarged during a
   * presentation (only a pane without this class gets the larger header).
   */
  paneClasses: readonly string[];
}

/** The header where there is room for everything. */
const FULL_HEADER: readonly ShownCommand[] = ["openSearch", "present", "expandAll", "collapseAll", "fit", "openAsMarkdown", "help"];
/** The pane's menu where the header holds everything. */
const SHORT_PANE_MENU: readonly ShownCommand[] = ["undo", "redo", "openAsMarkdown"];

export const DEVICES: Record<Device, DeviceProfile> = {
  desktop: {
    touch: false,
    stopsSystemDrag: false,
    acceptsDrops: "all",
    mapButtons: [],
    panel: "remembered",
    screenKeyboard: false,
    enterInMultiline: "commit",
    firstFitMin: 0.5,
    header: FULL_HEADER,
    headerZoom: true,
    paneMenu: SHORT_PANE_MENU,
    offersExport: true,
    keepsSwipesOff: false,
    avoidsBottomBar: false,
    help: ["keys"],
    helpName: "helpTitle",
    drawsTextMarks: false,
    rootClasses: [],
    paneClasses: [],
  },
  tablet: {
    touch: true,
    stopsSystemDrag: true,
    acceptsDrops: "vault",
    mapButtons: [HISTORY_BOX, EDIT_BOX],
    panel: "remembered",
    screenKeyboard: true,
    enterInMultiline: "newline",
    firstFitMin: 0.5,
    header: FULL_HEADER,
    headerZoom: true,
    paneMenu: SHORT_PANE_MENU,
    offersExport: false,
    keepsSwipesOff: true,
    avoidsBottomBar: true,
    help: ["gestures", "keys"],
    helpName: "helpControls",
    drawsTextMarks: true,
    rootClasses: ["mind-sweeper-touch"],
    paneClasses: ["mind-sweeper-mobile"],
  },
  phone: {
    touch: true,
    stopsSystemDrag: true,
    acceptsDrops: "vault",
    mapButtons: [HISTORY_BOX, EDIT_BOX],
    panel: "whileUsed",
    screenKeyboard: true,
    enterInMultiline: "newline",
    firstFitMin: 1,
    header: ["openSearch", "present", "fit", "openAsMarkdown"],
    headerZoom: false,
    paneMenu: ["undo", "redo", "presentStart", "expandAll", "collapseAll", "openAsMarkdown", "help", "openRightSidebar"],
    offersExport: false,
    keepsSwipesOff: true,
    avoidsBottomBar: true,
    help: ["gestures"],
    helpName: "helpControls",
    drawsTextMarks: true,
    rootClasses: ["mind-sweeper-touch"],
    paneClasses: ["mind-sweeper-phone", "mind-sweeper-mobile"],
  },
};
