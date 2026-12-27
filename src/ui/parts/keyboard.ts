// Keys: dispatches a pressed key to an action from the table (rules/keymap.ts) according to the current context. Also watches the menu key.
import { Direction, lastVisible } from "../../domain/navigation";
import { isMultiline } from "../../domain/tree";
import type { MenuPort, PresentationPort } from "../ports/host";
import type { CommandsPort, FinderPort, InputPort, KeysPort, NodesPort, RangePort, ThumbsPort } from "../ports/parts";
import { Command, KeyPress, findKey, mapKey } from "../rules/keymap";
import type { Stage } from "../stage";
import { isImeKey } from "../widgets/text-field";

type Needs = {
  thumbs: Pick<ThumbsPort, "viewerOpen" | "viewerKey">;
  finder: Pick<FinderPort, "isOpen" | "isField" | "open" | "close" | "run">;
  input: Pick<InputPort, "editing">;
  range: Pick<RangePort, "formatRange">;
  nodes: Pick<NodesPort, "isOpen">;
  commands: Pick<
    CommandsPort,
    | "select" | "addChild" | "addSibling" | "edit" | "deleteSelection" | "toggleFormat" | "toggleCheck" | "toggleFold"
    | "undo" | "redo" | "navigate" | "shift" | "extend"
  >;
  menus: Pick<MenuPort, "showNodeMenu">;
  presentation: PresentationPort;
};

/** How long to wait for a contextmenu event after the menu key is released. If none comes, the menu is opened here. */
const MENU_KEY_WAIT_MS = 150;
/** How long to keep watching for a late contextmenu event after the menu key is released. */
const MENU_KEY_WATCH_MS = 600;

/** Actions that leave a multiple selection as it is. After any other action it goes back to the last selected node. */
const KEEP_PICKED: ReadonlySet<Command> = new Set<Command>([
  "delete", "extendUp", "extendDown", "block", "undo", "redo", "bold", "italic",
]);

function pressOf(e: KeyboardEvent): KeyPress {
  return { key: e.key, mod: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey };
}

export class Keyboard implements KeysPort {
  /** The watch from the press of the menu key (application key, Shift+F10) until the menu has been opened once. */
  private menuKey: { opened: boolean; stop: () => void } | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * Handles a key press. Returns true if it was handled.
   * It does not handle a key twice even when called from both the Obsidian scope and the DOM listener.
   * The order contexts are checked: modal → search → editing → presenting → normal.
   */
  handle(e: KeyboardEvent): boolean {
    const { root, editor } = this.stage;
    if (e.defaultPrevented || this.stage.destroyed) return false;
    const target = e.target as HTMLElement | null;
    // While the image or video viewer is open, the map's keys do not work
    if (this.to.thumbs.viewerOpen) return this.to.thumbs.viewerKey(e);
    if (this.searchKey(e)) return true;
    // While editing, only the keys for range marks work
    const editing = this.to.input.editing;
    if (editing) return target === editing.field && this.formatKey(e);
    if (target && target !== root && target !== target.ownerDocument.body) {
      if (!root.contains(target)) return false;
      if (target.closest("input, textarea, select, [contenteditable]")) return false;
    }
    if (editor.readOnly) return this.presentKey(e);
    return this.mapKey(e);
  }

  fieldKey(e: KeyboardEvent): boolean {
    return this.formatKey(e) || this.searchKey(e);
  }

  /**
   * Search keys. Ctrl+F shows the bar. While it shows, F3 and Enter (inside the bar) go to the next match, with Shift to the previous one,
   * and Esc inside the bar closes it.
   */
  searchKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || this.stage.destroyed) return false;
    const target = e.target as HTMLElement | null;
    if (target && target !== target.ownerDocument.body && !this.stage.root.contains(target)) return false;
    const press = pressOf(e);
    let run = findKey(press, "always");
    if (!run && this.to.finder.isOpen) {
      run = findKey(press, "search");
      // Keys inside the bar. The Enter that confirms an IME conversion does not jump
      if (!run && this.to.finder.isField(target) && !isImeKey(e)) run = findKey(press, "searchField");
    }
    if (!run) return false;
    this.run(run);
    e.preventDefault();
    return true;
  }

  /** Keys of the input field being edited (bold and italic). */
  private formatKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented) return false;
    const run = findKey(pressOf(e), "field");
    if (!run) return false;
    this.run(run);
    e.preventDefault();
    return true;
  }

  /**
   * Keys while presenting. Only moving the selection and folding work.
   * Editing keys (add, remove, move, marks, undo, menu) are swallowed without doing anything (and not passed to the same Obsidian key).
   */
  private presentKey(e: KeyboardEvent): boolean {
    if (isImeKey(e) || e.key === "Process") return false;
    const run = findKey(pressOf(e), "present");
    if (!run) return false;
    this.run(run);
    e.preventDefault();
    return true;
  }

  /** Keys in the normal context. */
  private mapKey(e: KeyboardEvent): boolean {
    const { editor } = this.stage;
    const node = editor.selected;
    const typable = !isMultiline(node) && !!node.parent;
    const run = mapKey(pressOf(e), isImeKey(e) || e.key === "Process", typable);
    if (run === null) return false;
    if (run === "imeStart") {
      // Typing started with the Japanese IME. Empty the field and only move focus, letting the field receive the composing text
      editor.clearPicked();
      this.to.commands.edit(node, "");
      return true;
    }
    if (run === "menu") {
      // Do nothing on auto-repeat. The menu opens once, when the key is released
      if (!e.repeat) this.watchMenuKey();
      e.preventDefault();
      return true;
    }
    if (run === "type") {
      // Typing with a node selected keeps the marker, replaces the content with the typed character and starts editing
      this.to.commands.edit(node, e.key);
    } else if (!this.run(run)) return false;
    e.preventDefault();
    if (run === "type" || !KEEP_PICKED.has(run)) editor.clearPicked();
    return true;
  }

  /** Performs the action. false when the key was not handled (Esc with nothing to clear or close). */
  private run(command: Command): boolean {
    const { editor } = this.stage;
    const { commands, finder } = this.to;
    const node = editor.selected;
    const mark = (name: "bold" | "italic") => {
      if (this.to.input.editing) this.to.range.formatRange(name);
      else commands.toggleFormat(name);
    };
    const sibling = (last: boolean) => {
      // To the top or bottom among the siblings of the same parent
      const sibs = node.parent?.children;
      if (sibs) commands.select(sibs[last ? sibs.length - 1 : 0], true);
    };
    const direction = (name: string) => name.replace(/^[a-z]+/, "") as Direction;
    switch (command) {
      case "addChild": commands.addChild(node); break;
      case "addSibling": commands.addSibling(node); break;
      case "addSiblingBefore": commands.addSibling(node, true); break;
      case "edit": commands.edit(node); break;
      case "toggleFold": commands.toggleFold(node); break;
      case "delete": commands.deleteSelection(); break;
      case "escape":
        if (editor.picked.length) editor.clearPicked();
        else if (finder.isOpen) finder.close();
        else return false;
        break;
      case "closeOrParent":
        if (this.to.nodes.isOpen(node)) commands.toggleFold(node);
        else if (node.parent) commands.navigate("Left");
        break;
      case "left": commands.navigate("Left"); break;
      case "right": commands.navigate("Right"); break;
      case "up": commands.navigate("Up"); break;
      case "down": commands.navigate("Down"); break;
      case "extendUp": commands.extend(true); break;
      case "extendDown": commands.extend(false); break;
      case "shiftLeft":
      case "shiftRight":
      case "shiftUp":
      case "shiftDown":
        commands.shift(direction(command));
        break;
      case "selectRoot": commands.select(editor.root, true); break;
      case "selectLast": commands.select(lastVisible(editor.root), true); break;
      case "firstSibling": sibling(false); break;
      case "lastSibling": sibling(true); break;
      case "toggleCheck": commands.toggleCheck(node); break;
      case "undo": commands.undo(); break;
      case "redo": commands.redo(); break;
      case "bold": mark("bold"); break;
      case "italic": mark("italic"); break;
      case "openSearch": finder.open(); break;
      case "searchNext": finder.run(1); break;
      case "searchPrev": finder.run(-1); break;
      case "closeSearch": finder.close(); break;
      case "exitPresent":
        if (finder.isOpen) finder.close();
        else this.to.presentation.exit();
        break;
      case "menu": // Works only in the normal context (mapKey starts the key watch)
      case "block":
        break;
    }
    return true;
  }

  /** Stops watching the menu key. */
  stopMenuKey(): void {
    this.menuKey?.stop();
  }

  openMenuOnce(): void {
    const key = this.menuKey;
    if (key?.opened) return;
    if (key) key.opened = true;
    this.openMenu();
  }

  /** Opens the menu of the selected node next to the node (application key, Shift+F10). */
  private openMenu(): void {
    if (this.stage.destroyed || this.to.input.editing) return;
    const node = this.stage.editor.selected;
    const view = this.stage.views.get(node.id);
    if (!view) return;
    const rect = view.el.getBoundingClientRect();
    this.to.menus.showNodeMenu(node, { x: rect.left + 8, y: rect.bottom + 2 });
  }

  /**
   * The menu key was pressed. Nothing opens while the key is down; it opens once on release.
   * On Windows the browser fires contextmenu when the key is released. It is taken through the same path as a right-click
   * (opening on key press would let the later contextmenu close the menu).
   * Where no contextmenu is fired, it opens a little after the key is released.
   */
  private watchMenuKey(): void {
    this.menuKey?.stop();
    const doc = this.stage.root.ownerDocument;
    const win = this.stage.win;
    let timer = 0;
    const state = {
      opened: false,
      stop: () => {
        win.clearTimeout(timer);
        doc.removeEventListener("keyup", onKeyUp, true);
        doc.removeEventListener("contextmenu", onMenu);
        if (this.menuKey === state) this.menuKey = null;
      },
    };
    const open = () => {
      if (state.opened) return;
      state.opened = true;
      this.openMenu();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== "ContextMenu" && e.key !== "F10") return;
      doc.removeEventListener("keyup", onKeyUp, true);
      timer = win.setTimeout(() => {
        open();
        // Keep watching for a while so that a late contextmenu does not open a second one
        timer = win.setTimeout(state.stop, MENU_KEY_WATCH_MS);
      }, MENU_KEY_WAIT_MS);
    };
    // A contextmenu that arrives outside the map (when focus is on body) is taken too. One that arrives inside the map is taken first by the pointer part (the same place as a right-click)
    const onMenu = (e: MouseEvent) => {
      if (e.button === 2 || e.defaultPrevented) return;
      e.preventDefault();
      open();
    };
    doc.addEventListener("keyup", onKeyUp, true);
    doc.addEventListener("contextmenu", onMenu);
    this.menuKey = state;
  }
}
