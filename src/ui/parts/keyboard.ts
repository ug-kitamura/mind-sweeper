// Keys: looks up a pressed key in the table (rules/keymap.ts) according to the current context and runs its command. Also watches the menu key.
import { isMultiline } from "../../domain/tree";
import type { MenuPort } from "../ports/host";
import type { CommandsPort, FinderPort, InputPort, KeysPort, ThumbsPort } from "../ports/parts";
import { Command, KeyPress, findKey, mapKey } from "../rules/keymap";
import type { Stage } from "../stage";
import { isImeKey } from "../widgets/text-field";

type Needs = {
  thumbs: Pick<ThumbsPort, "viewerOpen" | "viewerKey">;
  finder: Pick<FinderPort, "isOpen" | "isField">;
  input: Pick<InputPort, "editing">;
  commands: Pick<CommandsPort, "run" | "edit" | "clearPicked">;
  menus: Pick<MenuPort, "showNodeMenu">;
};

/** How long to wait for a contextmenu event after the menu key is released. If none comes, the menu is opened here. */
const MENU_KEY_WAIT_MS = 150;
/** How long to keep watching for a late contextmenu event after the menu key is released. */
const MENU_KEY_WATCH_MS = 600;

/** Actions that leave a multiple selection as it is. After any other action it goes back to the last selected node. */
const KEEP_PICKED: ReadonlySet<Command> = new Set<Command>([
  "delete", "extendUp", "extendDown", "block", "undo", "redo", "bold", "italic", "fit",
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
    const { editor } = this.stage;
    if (e.defaultPrevented || this.stage.destroyed) return false;
    const target = e.target as HTMLElement | null;
    // While the image or video viewer is open, the map's keys do not work
    if (this.to.thumbs.viewerOpen) return this.to.thumbs.viewerKey(e);
    if (this.searchKey(e)) return true;
    // While editing, only the keys for range marks work
    const editing = this.to.input.editing;
    if (editing) return target === editing.field && this.formatKey(e);
    if (!this.onMap(target)) return false;
    if (editor.readOnly) return this.presentKey(e);
    return this.mapKey(e);
  }

  /** Whether `handle` would take this key press now, while no input field is open. Nothing is done with it. */
  takes(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || this.stage.destroyed) return false;
    if (this.to.thumbs.viewerOpen) return true;
    if (!this.onMap(e.target as HTMLElement | null)) return false;
    const press = pressOf(e);
    if (findKey(press, "always") || (this.to.finder.isOpen && findKey(press, "search"))) return true;
    const composing = isImeKey(e) || e.key === "Process";
    if (this.stage.editor.readOnly) return !composing && findKey(press, "present") !== null;
    return mapKey(press, composing, this.typable()) !== null;
  }

  /** Whether a key pressed on this element is one for the map: on the map or nowhere in particular, and not in a field. */
  private onMap(target: HTMLElement | null): boolean {
    const { root } = this.stage;
    if (!target || target === root || target === target.ownerDocument.body) return true;
    return root.contains(target) && !target.closest("input, textarea, select, [contenteditable]");
  }

  /** Whether typing on the selected node starts a one-line field. */
  private typable(): boolean {
    const node = this.stage.editor.selected;
    return !isMultiline(node) && !!node.parent;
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
    this.to.commands.run(run);
    e.preventDefault();
    return true;
  }

  /** Keys of the input field being edited (bold and italic). */
  private formatKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented) return false;
    const run = findKey(pressOf(e), "field");
    if (!run) return false;
    this.to.commands.run(run);
    e.preventDefault();
    return true;
  }

  /**
   * Keys while presenting. Only moving the selection, folding and fitting the view work.
   * Editing keys (add, remove, move, marks, undo, menu) are swallowed without doing anything (and not passed to the same Obsidian key).
   */
  private presentKey(e: KeyboardEvent): boolean {
    if (isImeKey(e) || e.key === "Process") return false;
    const run = findKey(pressOf(e), "present");
    if (!run) return false;
    this.to.commands.run(run);
    e.preventDefault();
    return true;
  }

  /** Keys in the normal context. */
  private mapKey(e: KeyboardEvent): boolean {
    const node = this.stage.editor.selected;
    const run = mapKey(pressOf(e), isImeKey(e) || e.key === "Process", this.typable());
    if (run === null) return false;
    if (run === "imeStart") {
      // Typing started with the Japanese IME. Empty the field and only move focus, letting the field receive the composing text
      this.to.commands.clearPicked();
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
    } else if (!this.to.commands.run(run)) return false;
    e.preventDefault();
    if (run === "type" || !KEEP_PICKED.has(run)) this.to.commands.clearPicked();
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
