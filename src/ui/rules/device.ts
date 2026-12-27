import type { StringKey } from "./i18n";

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
  /** Files and links dropped on the map are taken. Not on a phone or a tablet, for now (see `No drag and drop on mobile` in the file-import spec). */
  acceptsDrops: boolean;
  /** The buttons at the bottom left of the map: "Undo" and "Redo" (there is no Ctrl+Z) and "Edit" (there is no F2 key, and a finger on a node does not edit). */
  mapButtons: boolean;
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
   * The buttons in the header of the pane. A phone's header has room for three (`short`): search, fit and Markdown. The others are in
   * the pane's menu there (`paneMenu`), and the present button is shown only while presenting (as ⏸; hidden by CSS otherwise).
   */
  header: "full" | "short";
  /** The current zoom is shown in the header. A phone's header has no room for it. */
  headerZoom: boolean;
  /** The map's items in the pane's menu. `full` also holds what does not fit in a `short` header. */
  paneMenu: "short" | "full";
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
  /** The classes put on the root of the map, for `styles.css`. `mind-sweeper-touch`: the things that are pressed are larger. */
  rootClasses: readonly string[];
  /**
   * The classes put on the pane (header and map), for `styles.css`. `mind-sweeper-phone`: the present button is hidden until a
   * presentation runs, and the panel sits below the search bar while that shows. `mind-sweeper-mobile`: the header is not enlarged during a
   * presentation (only a pane without this class gets the larger header).
   */
  paneClasses: readonly string[];
}

export const DEVICES: Record<Device, DeviceProfile> = {
  desktop: {
    touch: false,
    stopsSystemDrag: false,
    acceptsDrops: true,
    mapButtons: false,
    panel: "remembered",
    screenKeyboard: false,
    enterInMultiline: "commit",
    firstFitMin: 0.5,
    header: "full",
    headerZoom: true,
    paneMenu: "short",
    offersExport: true,
    keepsSwipesOff: false,
    avoidsBottomBar: false,
    help: ["keys"],
    helpName: "helpTitle",
    rootClasses: [],
    paneClasses: [],
  },
  tablet: {
    touch: true,
    stopsSystemDrag: true,
    acceptsDrops: false,
    mapButtons: true,
    panel: "remembered",
    screenKeyboard: true,
    enterInMultiline: "newline",
    firstFitMin: 0.5,
    header: "full",
    headerZoom: true,
    paneMenu: "short",
    offersExport: false,
    keepsSwipesOff: true,
    avoidsBottomBar: true,
    help: ["gestures", "keys"],
    helpName: "helpControls",
    rootClasses: ["mind-sweeper-touch"],
    paneClasses: ["mind-sweeper-mobile"],
  },
  phone: {
    touch: true,
    stopsSystemDrag: true,
    acceptsDrops: false,
    mapButtons: true,
    panel: "whileUsed",
    screenKeyboard: true,
    enterInMultiline: "newline",
    firstFitMin: 1,
    header: "short",
    headerZoom: false,
    paneMenu: "full",
    offersExport: false,
    keepsSwipesOff: true,
    avoidsBottomBar: true,
    help: ["gestures"],
    helpName: "helpControls",
    rootClasses: ["mind-sweeper-touch"],
    paneClasses: ["mind-sweeper-phone", "mind-sweeper-mobile"],
  },
};
