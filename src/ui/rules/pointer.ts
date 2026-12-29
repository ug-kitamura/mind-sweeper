// The rules of the pointer: what a press, a hold, a first move, a release and a request for a menu do, for the mouse and for touch
// (openspec/specs/architecture). The pointer part (parts/pointer/) gathers the facts, asks here and carries out the answer; it decides
// nothing itself. Every rule has a test for both kinds of pointer (test/pointer.test.ts). What the fingers do together (the pinch, the
// rest after it) is in parts/pointer/touches.ts; where a carried node may be dropped is in carry.ts.
import type { CommandName } from "./commands";

/**
 * The kind of pointer. `touch`: a finger or a pen where the device follows the rules of touch (`DeviceProfile.touch`). `mouse`: a mouse on
 * any device, and a finger or a pen where the rules of touch are not used (a PC with a touch screen).
 */
export type PointerKind = "mouse" | "touch";

/** `type` is the `pointerType` of the event. touchRules is the entry `touch` of the device. */
export function pointerKind(type: string, touchRules: boolean): PointerKind {
  return touchRules && type !== "mouse" ? "touch" : "mouse";
}

/**
 * The view is carried on when a pointer of this `pointerType` was still moving fast as it was lifted. Only a finger does that, and only
 * where the device follows the rules of touch. A pen follows every other rule of a finger there, but it leaves the view exactly where it
 * was lifted, as the mouse does: this is why the answer is not an entry of `POINTERS`.
 */
export function carriesOn(type: string, touchRules: boolean): boolean {
  return touchRules && type === "touch";
}

/** What differs between the kinds of pointer once something is in progress. */
export const POINTERS: Record<PointerKind, {
  /**
   * What chooses the place of a drop. The label of the mouse is at its lower right, and the pointer chooses. A finger hides what is under
   * it, so there the label lies above the finger, is drawn at the zoom of the map, and chooses the place itself.
   */
  dropBy: "pointer" | "label";
  /** While a node is carried at an edge of the map, the view scrolls. */
  scrollsAtEdge: boolean;
  /** Dropped where it cannot go, the label goes back to its node. Otherwise it just disappears. */
  labelReturns: boolean;
}> = {
  mouse: { dropBy: "pointer", scrollsAtEdge: false, labelReturns: false },
  touch: { dropBy: "label", scrollsAtEdge: true, labelReturns: true },
};

/** A press that has gone this far is no longer a click or a hold (px). */
export const MOVE_START = 6;
/** Holding a node without moving for this long is a hold (ms). */
export const HOLD_MS = 500;
/** A menu asked for within this long after a finger or a pen landed or left still comes from it (some systems ask on lifting) (ms). */
export const TOUCH_MENU_MS = 700;

/** The part of a node that was pressed. fold is the dot at the right end (and the mark of a cut-off block), check the checkbox, media a thumbnail. */
export type NodePlace = "node" | "fold" | "check" | "media";
/** Where on the map. field is the open input field (and the suggestions under it). */
export type MapPlace = "field" | "node" | "background";

const LEFT = 0;
const RIGHT = 2;
const BACK = 3;
const FORWARD = 4;

/**
 * A button went down.
 * pass: leave it to Obsidian. block: keep it from Obsidian. nothing: not for the map. node: a node is pressed (`onNodePress` goes on, once
 * the open input is settled). pan: the view is dragged.
 */
export function onPress(at: { button: number; place: MapPlace; presenting: boolean }): "pass" | "block" | "nothing" | "node" | "pan" {
  // "Back" and "forward" of the mouse are Obsidian's. Only while presenting are they blocked, so that it does not move to another note
  if (at.button === BACK || at.button === FORWARD) return at.presenting ? "block" : "pass";
  if (at.button === RIGHT || at.place === "field") return "nothing";
  return at.place === "node" && at.button === LEFT ? "node" : "pan";
}

/** The press of a node goes on. */
export interface PressAnswer {
  do: "press";
  /** Where the press counts as being, and whether on a link: what the later rules are asked with. */
  place: NodePlace;
  onLink: boolean;
  /** The node is selected at once. */
  selects: boolean;
  /** What holding it without moving will do. */
  hold: HoldStep;
}

/** A node was pressed. pickRange and togglePick are done with it; otherwise the press waits for a hold, a move or the release. */
export function onNodePress(at: {
  pointer: PointerKind;
  place: NodePlace;
  /** On a link (or another thing in the text that is pressed by itself). */
  onLink: boolean;
  shift: boolean;
  /** Ctrl or Cmd. */
  ctrl: boolean;
  presenting: boolean;
  root: boolean;
  /** One of several selected nodes. */
  group: boolean;
}): { do: "pickRange" } | { do: "togglePick" } | PressAnswer {
  const { pointer, presenting, root, group } = at;
  // While presenting, links and checkboxes are treated as plain nodes, and multiple selection is not allowed
  const onLink = at.onLink && !presenting;
  const place = at.place === "check" && presenting ? "node" : at.place;
  // Shift+click selects everything in between; Ctrl+click adds or removes one at a time. Neither folds nor drags
  if (!presenting && !onLink && at.shift) return { do: "pickRange" };
  if (!presenting && !onLink && at.ctrl) return { do: "togglePick" };
  return {
    do: "press",
    place,
    onLink,
    // One of several selected nodes: the selection is left as it is, so that a drag can move them all. By touch a node is selected when
    // the finger is lifted (a drag from a node pans, and must not change the selection)
    selects: !group && pointer === "mouse",
    hold: onHold({ pointer, place, root, presenting }),
  };
}

export type HoldStep = "edit" | "lift" | "nothing";

/**
 * A node was held for `HOLD_MS` without moving. edit: editing starts with the whole text selected. lift: the node is marked; moved from
 * here it is carried, and released without moving it opens its menu.
 */
export function onHold(at: { pointer: PointerKind; place: NodePlace; root: boolean; presenting: boolean }): HoldStep {
  // The dot and the checkbox are buttons
  if (at.presenting || at.place === "fold" || at.place === "check") return "nothing";
  // The root too: it cannot be moved, but its menu opens the same way
  if (at.pointer === "touch") return "lift";
  // The root (the file name) is edited by F2 only
  return at.root ? "nothing" : "edit";
}

/** A pressed node moved `MOVE_START` for the first time. stop: the press is over. pan: the view is dragged from here on. carry: the node is moved. */
export function onFirstMove(at: {
  pointer: PointerKind;
  onLink: boolean;
  root: boolean;
  presenting: boolean;
  /** It had been held long enough to be lifted. */
  lifted: boolean;
}): "stop" | "pan" | "carry" {
  if (at.onLink && at.pointer === "mouse") return "stop";
  // The root cannot be moved, and while presenting no node can. By touch only a node that has been lifted moves
  if (at.root || at.presenting || (at.pointer === "touch" && !at.lifted)) return "pan";
  return "carry";
}

/** One thing a release does: a command of the catalog, or something only the pointer does. */
export type ReleaseStep = Extract<CommandName, "toggleCheck" | "toggleFold" | "edit"> | "select" | "openViewer" | "openNodeMenu";

/** A pressed node was released without having moved. What it does, in order. */
export function onRelease(at: {
  pointer: PointerKind;
  button: number;
  place: NodePlace;
  onLink: boolean;
  /** It was the only selected node when it was pressed. */
  wasSelected: boolean;
  /** It was one of several selected nodes when it was pressed. */
  group: boolean;
  hasChildren: boolean;
  /** Code, a quote or a table taller than the maximum height (cut or shown in full). */
  tall: boolean;
  presenting: boolean;
  root: boolean;
  lifted: boolean;
}): ReleaseStep[] {
  if (at.lifted) return ["openNodeMenu"];
  // Another button went down in the meantime
  if (at.button !== LEFT) return [];
  // One of several selected nodes becomes the only one. By touch the press has not selected yet
  const steps: ReleaseStep[] = at.group || at.pointer === "touch" ? ["select"] : [];
  if (at.place === "media") steps.push("openViewer");
  else if (at.place === "check") steps.push("toggleCheck");
  else if (at.place === "fold") steps.push("toggleFold");
  else if (at.wasSelected && !at.onLink) {
    // While presenting nothing is edited, so tall code, quotes and tables open and close like a node with children
    if (at.hasChildren || (at.presenting && at.tall)) steps.push("toggleFold");
    // By touch nothing is edited by accident. The root is edited by F2 only. (While presenting the editor refuses to edit)
    else if (!at.root && at.pointer === "mouse") steps.push("edit");
  }
  return steps;
}

export type MenuAnswer =
  | { menu: "none" }
  /** The menu of the text being edited: at the pointer, or below the input field. */
  | { menu: "text"; at: "pointer" | "belowField" }
  /** The menu of the selected node, next to that node. */
  | { menu: "selectedNode" }
  /** The menu of the node, or of the whole map, at the pointer. endsPress: the press is over, and the fingers rest until all are lifted. */
  | { menu: "node" | "map"; endsPress: boolean };

/**
 * A menu was asked for: by the right button, by a key, or (Obsidian's mobile app) by a finger that is held, which comes without a button
 * like a key. Whether it comes from a touch is told by `Touches.menuFrom`.
 */
export function onMenuRequest(at: {
  pointer: PointerKind;
  button: number;
  place: MapPlace;
  presenting: boolean;
  /** The pressed node has been lifted, or is being carried. */
  held: boolean;
}): MenuAnswer {
  const touch = at.pointer === "touch";
  if (at.presenting) return { menu: "none" };
  // A node that is lifted or carried: its menu opens when it is released without having moved, not now
  if (touch && at.held) return { menu: "none" };
  if (at.place === "field") return { menu: "text", at: at.button === RIGHT ? "pointer" : "belowField" };
  if (!touch && at.button !== RIGHT) return { menu: "selectedNode" };
  // By touch, lifting the finger afterwards must not select, open a link or pan
  return { menu: at.place === "node" ? "node" : "map", endsPress: touch };
}

/** Whether opening the menu of a node selects it. One of several selected nodes leaves the selection as it is (so they can be copied, cut or deleted together). */
export function menuSelects(at: { group: boolean }): boolean {
  return !at.group;
}
