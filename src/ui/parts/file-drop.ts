// ファイルとリンクの持ち込み。ドラッグとドロップ、ノードに足す、入力欄に入れる。
import { ReadonlyNode, isBlock } from "../../domain/tree";
import { carriedFiles } from "../dom";
import type { CommandsPort, DropPort, FilePort, InputPort, RangePort } from "../ports";
import type { Stage } from "../stage";

type Needs = {
  input: Pick<InputPort, "editing" | "focus">;
  range: Pick<RangePort, "insertText">;
  commands: Pick<CommandsPort, "pasteText">;
  files: FilePort;
};

export class FileDrop implements DropPort {
  /** 外のファイルを運んでいる間の、落とす先のノード。 */
  private fileDropId: number | null = null;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {}

  /**
   * 運んでいる物のうち、Obsidian の中から運んでいる保管庫のファイルの、ノードに書く文字。無ければ空。
   * 外側が読めないとき（公開されていない所を読んでいる）も、空にする。
   */
  private draggedLinks(e: DragEvent): string[] {
    try {
      return this.to.files.draggedLinks(e) ?? [];
    } catch {
      return [];
    }
  }

  /** ファイルを運んでいる間、落とす先のノードの色を変える。 */
  dragOver(e: DragEvent): void {
    if (this.stage.destroyed || !e.dataTransfer) return;
    // Obsidian の中から運んでいるファイルを先に見る。どちらでもなければ、受け取らない
    const inside = this.draggedLinks(e).length > 0;
    if (!inside && !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    if (this.stage.editor.readOnly) return void (e.dataTransfer.dropEffect = "none");
    // Obsidian の中のドラッグでは、運ぶ側の決めた効果に任せる（合わないと落とせなくなる）
    if (!inside) e.dataTransfer.dropEffect = "copy";
    const node = this.to.input.editing ? null : this.stage.nodeFrom(e.target);
    this.setFileDrop(node && !isBlock(node) ? node.id : null);
  }

  setFileDrop(id: number | null): void {
    if (this.fileDropId === id) return;
    if (this.fileDropId !== null) this.stage.views.get(this.fileDropId)?.el.classList.remove("mind-sweeper-drop-child");
    this.fileDropId = id;
    if (id !== null) this.stage.views.get(id)?.el.classList.add("mind-sweeper-drop-child");
  }

  /** ファイルを落とした。ノードの上ならその子に、ノードの無い所なら選んでいるノードの子に足す。編集中は、カーソルの位置に入れる。 */
  drop(e: DragEvent): void {
    if (this.stage.destroyed || !e.dataTransfer) return;
    // Obsidian の中から運んだ保管庫のファイルは、コピーせずに、そのまま指す
    const links = this.draggedLinks(e);
    if (!links.length && !Array.from(e.dataTransfer.types).includes("Files")) return;
    // ブラウザや Obsidian に開かせない
    e.preventDefault();
    e.stopPropagation();
    this.setFileDrop(null);
    if (this.stage.editor.readOnly) return;
    const files = links.length ? [] : carriedFiles(e.dataTransfer);
    if (this.to.input.editing) {
      if (links.length) this.insertLinks(links);
      else void this.insertFiles(files, false);
      return;
    }
    if (!links.length && !files.length) return;
    const node = this.stage.nodeFrom(e.target) ?? this.stage.editor.selected;
    this.to.input.focus();
    if (links.length) this.addLinks(links, node);
    else void this.addFiles(files, node, false);
  }

  /**
   * 持ち込まれたファイルを、ノードの子の末尾に、そのファイルを指す 1 行だけのノードとして足す（1 ファイル 1 ノード）。
   * 画像と動画は埋め込み、ほかはリンクになる（文字を作るのは外側）。
   * 相手がコード・引用・表のときは、何もしない（ファイルもコピーしない）。
   */
  async addFiles(files: File[], node: ReadonlyNode = this.stage.editor.selected, pasted = false): Promise<void> {
    const target = this.stage.editor.node(node.id);
    if (!files.length || !target || isBlock(target)) return;
    this.addLinks(await this.to.files.importFiles(files, pasted), target);
  }

  /** ファイルを指す文字（埋め込みやリンク）を、ノードの子の末尾に、1 つずつのノードとして足す。相手がコード・引用・表のときは、何もしない。 */
  addLinks(texts: string[], node: ReadonlyNode = this.stage.editor.selected): void {
    const target = this.stage.editor.node(node.id);
    if (this.stage.destroyed || !texts.length || !target || isBlock(target)) return;
    this.stage.editor.clearPicked();
    this.to.commands.pasteText(texts.join("\n"), target);
  }

  /** 編集中の入力欄の、カーソルの位置に、持ち込まれたファイルの埋め込みやリンクの文字を入れる。ルート（ファイル名）には入れない。 */
  async insertFiles(files: File[], pasted: boolean): Promise<void> {
    const ed = this.to.input.editing;
    if (!ed || !files.length || !this.stage.editor.node(ed.id)?.parent) return;
    const texts = await this.to.files.importFiles(files, pasted);
    if (this.to.input.editing === ed) this.insertLinks(texts);
  }

  /** 編集中の入力欄の、カーソルの位置に、ファイルを指す文字を、空白で区切って入れる。ルート（ファイル名）には入れない。 */
  private insertLinks(texts: string[]): void {
    const ed = this.to.input.editing;
    if (ed && texts.length && this.stage.editor.node(ed.id)?.parent) this.to.range.insertText(texts.join(" "));
  }
}
