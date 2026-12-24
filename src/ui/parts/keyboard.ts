// キー。押されたキーを、今の場面に合わせて、表（keymap.ts）から働きに振り分ける。メニューのキーの見張り。
import { Direction, lastVisible } from "../../domain/navigation";
import { isMultiline } from "../../domain/tree";
import { Command, KeyPress, findKey, mapKey } from "../keymap";
import type {
  CommandsPort, FinderPort, InputPort, KeysPort, MenuPort, NodesPort, PresentationPort, RangePort, ThumbsPort,
} from "../ports";
import type { Stage } from "../stage";
import { isImeKey } from "../text-field";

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

/** メニューのキーを離してから、contextmenu が来るのを待つ時間。来なければこちらで開く。 */
const MENU_KEY_WAIT_MS = 150;
/** メニューのキーを離したあと、遅れて来る contextmenu を見張っておく時間。 */
const MENU_KEY_WATCH_MS = 600;

/** 複数選んでいるときに、選択をそのままにする働き。ほかの働きのあとは、最後に選んだ 1 つに戻す。 */
const KEEP_PICKED: ReadonlySet<Command> = new Set<Command>([
  "delete", "extendUp", "extendDown", "block", "undo", "redo", "bold", "italic",
]);

function pressOf(e: KeyboardEvent): KeyPress {
  return { key: e.key, mod: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey };
}

export class Keyboard implements KeysPort {
  /** メニューのキー（アプリケーションキー、Shift+F10）を押してから、メニューを 1 回開くまでの見張り。 */
  private menuKey: { opened: boolean; stop: () => void } | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * キー操作を処理する。処理した場合は true を返す。
   * Obsidian のスコープと DOM のリスナーの両方から呼ばれても二重に処理しない。
   * 場面を見る順: モーダル → 検索 → 編集中 → プレゼン中 → ふつう。
   */
  handle(e: KeyboardEvent): boolean {
    const { root, editor } = this.stage;
    if (e.defaultPrevented || this.stage.destroyed) return false;
    const target = e.target as HTMLElement | null;
    // 画像や動画のモーダルを開いている間は、マップのキー操作は働かせない
    if (this.to.thumbs.viewerOpen) return this.to.thumbs.viewerKey(e);
    if (this.searchKey(e)) return true;
    // 編集中に効くのは、範囲の書式のキーだけ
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
   * 検索のキー。Ctrl+F は欄を出す。欄が出ているときは、F3 と（欄の中の）Enter で次へ、Shift を足すと前へ、
   * 欄の中の Esc で閉じる。
   */
  searchKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || this.stage.destroyed) return false;
    const target = e.target as HTMLElement | null;
    if (target && target !== target.ownerDocument.body && !this.stage.root.contains(target)) return false;
    const press = pressOf(e);
    let run = findKey(press, "always");
    if (!run && this.to.finder.isOpen) {
      run = findKey(press, "search");
      // 欄の中のキー。日本語入力の変換確定では飛ばない
      if (!run && this.to.finder.isField(target) && !isImeKey(e)) run = findKey(press, "searchField");
    }
    if (!run) return false;
    this.run(run);
    e.preventDefault();
    return true;
  }

  /** 編集中の入力欄のキー（太字と斜体）。 */
  private formatKey(e: KeyboardEvent): boolean {
    if (e.defaultPrevented) return false;
    const run = findKey(pressOf(e), "field");
    if (!run) return false;
    this.run(run);
    e.preventDefault();
    return true;
  }

  /**
   * プレゼン中のキー。選択の移動と開閉だけが働く。
   * 編集のキー（足す、消す、動かす、書式、元に戻す、メニュー）は、何もせずに止める（Obsidian の同じキーにも渡さない）。
   */
  private presentKey(e: KeyboardEvent): boolean {
    if (isImeKey(e) || e.key === "Process") return false;
    const run = findKey(pressOf(e), "present");
    if (!run) return false;
    this.run(run);
    e.preventDefault();
    return true;
  }

  /** ふつうの場面のキー。 */
  private mapKey(e: KeyboardEvent): boolean {
    const { editor } = this.stage;
    const node = editor.selected;
    const typable = !isMultiline(node) && !!node.parent;
    const run = mapKey(pressOf(e), isImeKey(e) || e.key === "Process", typable);
    if (run === null) return false;
    if (run === "imeStart") {
      // 日本語入力で打ち始めた。欄を空にしてフォーカスだけ移し、変換中の文字は欄に受け取らせる
      editor.clearPicked();
      this.to.commands.edit(node, "");
      return true;
    }
    if (run === "menu") {
      // 押しっぱなしの繰り返しでは何もしない。メニューは、キーを離したときに 1 回だけ開く
      if (!e.repeat) this.watchMenuKey();
      e.preventDefault();
      return true;
    }
    if (run === "type") {
      // 選んだまま打ち始めたら、記号は残し、中身を打った文字に置き換えて編集に入る
      this.to.commands.edit(node, e.key);
    } else if (!this.run(run)) return false;
    e.preventDefault();
    if (run === "type" || !KEEP_PICKED.has(run)) editor.clearPicked();
    return true;
  }

  /** 働きを行う。キーを受け取らなかったとき（Esc で、外す物も閉じる物も無い）は false。 */
  private run(command: Command): boolean {
    const { editor } = this.stage;
    const { commands, finder } = this.to;
    const node = editor.selected;
    const mark = (name: "bold" | "italic") => {
      if (this.to.input.editing) this.to.range.formatRange(name);
      else commands.toggleFormat(name);
    };
    const sibling = (last: boolean) => {
      // 同じ親の兄弟の中で、いちばん上・いちばん下へ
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
      case "menu": // ふつうの場面でだけ働く（mapKey が、キーの見張りを始める）
      case "block":
        break;
    }
    return true;
  }

  /** メニューのキーの見張りをやめる。 */
  stopMenuKey(): void {
    this.menuKey?.stop();
  }

  openMenuOnce(): void {
    const key = this.menuKey;
    if (key?.opened) return;
    if (key) key.opened = true;
    this.openMenu();
  }

  /** 選んでいるノードのメニューを、ノードのそばに開く（アプリケーションキー、Shift+F10）。 */
  private openMenu(): void {
    if (this.stage.destroyed || this.to.input.editing) return;
    const node = this.stage.editor.selected;
    const view = this.stage.views.get(node.id);
    if (!view) return;
    const rect = view.el.getBoundingClientRect();
    this.to.menus.showNodeMenu(node, { x: rect.left + 8, y: rect.bottom + 2 });
  }

  /**
   * メニューのキーが押された。キーを押している間は何も開かず、離したときに 1 回だけ開く。
   * Windows では、キーを離したときにブラウザが contextmenu を出す。それを右クリックと同じ経路で受けて開く
   * （キーを押した時点で開くと、あとから来る contextmenu でメニューが閉じてしまう）。
   * contextmenu を出さない環境では、キーを離して少し待ってから開く。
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
        // 遅れて来る contextmenu で、もう 1 つ開かないように、しばらく見張っておく
        timer = win.setTimeout(state.stop, MENU_KEY_WATCH_MS);
      }, MENU_KEY_WAIT_MS);
    };
    // マップの外（フォーカスが body にあるとき）に届いた contextmenu も受ける。マップの中に届いた分は、ポインターの部品（右クリックと同じ所）が先に受ける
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
