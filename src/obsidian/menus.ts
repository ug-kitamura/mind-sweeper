import { Menu } from "obsidian";
import { isBlock } from "../domain/tree";
import type { ReadonlyNode } from "../domain/tree";
import type { ExportFormat } from "../ui/export-image";
import type { MindMap } from "../ui/mind-map";
import type { EditMenu, Translate } from "../ui/ports";

/** メニューに要る物。 */
export interface MenuContext {
  map: MindMap;
  t: Translate;
  /** マップのあるウィンドウ（クリップボードは、ウィンドウごと）。 */
  win: Window;
  /** ノードから下を、PNG か PDF にして保存する。 */
  exportNode(node: ReadonlyNode, format: ExportFormat): void;
}

type Point = { x: number; y: number };

/** ノードのメニュー（右クリック、メニューのキー）。相手は、選んでいるノード（複数なら全部）。 */
export function showNodeMenu(ctx: MenuContext, node: ReadonlyNode, at: Point): void {
  const { map, t } = ctx;
  const menu = new Menu();
  const add = (title: string, icon: string, run: () => void) =>
    menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(run));
  // 複数選んでいるときは、まとめてできること（切り取り・コピー・削除）だけを出す
  const many = map.selection().length > 1;
  const clipboard = ctx.win.navigator.clipboard;
  const failed = () => void map.showMessage(t("clipboardFailed"));
  // メニューの相手は、選んでいるノード（複数なら全部）。キーの Ctrl+C / Ctrl+X / Ctrl+V と同じ結果にする
  const copy = async (cut: boolean) => {
    const text = map.copyText();
    if (!text) return;
    try {
      await clipboard.writeText(text);
    } catch {
      return failed();
    }
    if (cut) map.cutText();
  };
  const paste = async () => {
    let text: string;
    try {
      text = await clipboard.readText();
    } catch {
      return failed();
    }
    map.pasteText(text, node);
  };

  if (!many) {
    // コード・引用・表は子を持てないので、足す項目も出さない
    if (!isBlock(node)) add(t("addChild"), "plus", () => map.addChild(node));
    if (node.parent) add(t("addSibling"), "list-plus", () => map.addSibling(node));
    menu.addSeparator();
    add(t("edit"), "pencil", () => map.edit(node));
    if (node.children.length) {
      add(t(node.collapsed ? "unfold" : "fold"), node.collapsed ? "chevrons-up-down" : "chevrons-down-up", () =>
        map.toggleFold(node),
      );
    }
    menu.addSeparator();
  }
  if (node.parent) add(t("cut"), "scissors", () => void copy(true));
  add(t("copy"), "copy", () => void copy(false));
  if (!many && !isBlock(node)) add(t("paste"), "clipboard-paste", () => void paste());
  // 文字全体の書式。見出し・バレット・番号・文だけ（ルートはファイル名、コード・引用・表は中身が Markdown）
  if (many || (node.parent && !isBlock(node))) {
    menu.addSeparator();
    add(t("bold"), "bold", () => map.toggleFormat("bold"));
    add(t("italic"), "italic", () => map.toggleFormat("italic"));
    add(t("highlight"), "highlighter", () => map.toggleFormat("highlight"));
  }
  if (!many) {
    // ルートは全体、ほかはそのノードから下。PNG と PDF は項目を分ける（1 回で選べるように）
    menu.addSeparator();
    add(t(node.parent ? "exportBranchPng" : "exportAllPng"), "image-down", () => ctx.exportNode(node, "png"));
    add(t(node.parent ? "exportBranchPdf" : "exportAllPdf"), "file-down", () => ctx.exportNode(node, "pdf"));
  }
  if (node.parent) {
    menu.addSeparator();
    add(t("remove"), "trash-2", () => map.deleteSelection());
  }
  menu.showAtPosition(at);
}

/** 編集中の入力欄のメニュー。貼り付けは、範囲を選んでいないときだけ押せる。 */
export function showEditMenu(ctx: MenuContext, edit: EditMenu, at: Point): void {
  const { map, t } = ctx;
  const menu = new Menu();
  const add = (title: string, icon: string, enabled: boolean, run: () => void) =>
    menu.addItem((item) => item.setTitle(title).setIcon(icon).setDisabled(!enabled).onClick(run));
  const clipboard = ctx.win.navigator.clipboard;
  const failed = () => void map.showMessage(t("clipboardFailed"));
  const copy = async (cut: boolean) => {
    try {
      await clipboard.writeText(edit.selectedText);
    } catch {
      return failed();
    }
    if (cut) edit.run("delete");
  };
  const picked = edit.hasSelection;
  add(t("cut"), "scissors", picked, () => void copy(true));
  add(t("copy"), "copy", picked, () => void copy(false));
  // 貼り付けは、範囲を選んでいないときだけ（本人の指定）
  const paste = async () => {
    try {
      edit.insert(await clipboard.readText());
    } catch {
      failed();
    }
  };
  add(t("paste"), "clipboard-paste", !picked, () => void paste());
  if (edit.formats) {
    menu.addSeparator();
    add(t("bold"), "bold", picked, () => edit.run("bold"));
    add(t("italic"), "italic", picked, () => edit.run("italic"));
    add(t("highlight"), "highlighter", picked, () => edit.run("highlight"));
    add(t("inlineCode"), "code", picked, () => edit.run("code"));
  }
  menu.addSeparator();
  add(t("remove"), "trash-2", picked, () => edit.run("delete"));
  add(t("selectAll"), "text-select", true, () => edit.run("selectAll"));
  // 選ばずに閉じたときも、入力欄にフォーカスと範囲を戻す。項目の実行より先に呼ばれても後に呼ばれてもよい
  menu.onHide(() => window.setTimeout(() => edit.close(), 0));
  menu.showAtPosition(at);
}
