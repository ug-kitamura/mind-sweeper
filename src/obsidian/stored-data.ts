import { debounce } from "obsidian";
import { DEFAULT_INDENT, INDENT_UNITS } from "../domain/tree";
import { LANGUAGE_SETTINGS, LanguageSetting } from "../ui/i18n";
import type { MapOptions, ViewState } from "../ui/ports";

/** エクスポートの保存先。note: ノートと同じフォルダ、ask: 毎回、保存先を選ぶダイアログを出す。 */
export type ExportTarget = "note" | "ask";

/** `data.json` に覚えておく物。項目の名前と形は、前の版の `data.json` と同じに保つ。 */
export interface PluginData extends MapOptions {
  exportTo: ExportTarget;
  /** 文言の言語。auto は Obsidian の言語に合わせる。 */
  language: LanguageSetting;
  /** ファイルごとの、折りたたんでいるノードの一覧。 */
  folds: Record<string, string[]>;
  /** ファイルごとの、倍率・位置・選んでいるノード。 */
  views: Record<string, ViewState>;
}

export const DEFAULT_DATA: PluginData = {
  nodeMaxChars: 50,
  bodyMaxHeight: 220,
  animate: true,
  paletteOpen: true,
  defaultIndent: DEFAULT_INDENT,
  exportTo: "note",
  language: "auto",
  folds: {},
  views: {},
};

/** 折りたたみ状態と表示の状態を覚えておくファイル数の上限。 */
const FILE_LIMIT = 300;

/** いちばん古いものから捨てて、上限に収める。 */
function trim(record: Record<string, unknown>): void {
  const paths = Object.keys(record);
  for (const old of paths.slice(0, Math.max(0, paths.length - FILE_LIMIT))) delete record[old];
}

/**
 * 覚えておく物（設定、ファイルごとの折りたたみと表示の状態）の持ち主。
 * 読み書きの道具（Obsidian の loadData と saveData）は、作るときに受け取る。
 */
export class StoredData {
  data: PluginData = { ...DEFAULT_DATA, folds: {}, views: {} };

  /** 続けて変わるとき（折りたたみ、表示位置）は、1 秒待ってまとめて書く。 */
  private saveSoon: () => void;

  constructor(
    private read: () => Promise<unknown>,
    private write: (data: PluginData) => Promise<void>,
  ) {
    this.saveSoon = debounce(() => void this.write(this.data), 1000, true);
  }

  /** `data.json` を読む。無い項目は、既定の値で埋める。 */
  async load(): Promise<void> {
    const stored = ((await this.read()) ?? {}) as Partial<PluginData>;
    this.data = {
      ...DEFAULT_DATA,
      ...stored,
      folds: { ...(stored.folds ?? {}) },
      views: { ...(stored.views ?? {}) },
    };
    // 手で書き換えた data.json などの、知らない字下げは既定に戻す
    if (!INDENT_UNITS.includes(this.data.defaultIndent)) this.data.defaultIndent = DEFAULT_INDENT;
    // 知らない言語は「Obsidian に合わせる」に戻す
    if (!LANGUAGE_SETTINGS.includes(this.data.language)) this.data.language = "auto";
    // 以前の版の「ノードの展開方向」は使わない（右側だけに並べる）。最大幅は px から文字数に変えた
    delete (this.data as { layout?: unknown }).layout;
    delete (this.data as { nodeMaxWidth?: unknown }).nodeMaxWidth;
  }

  /** 今すぐ書く（設定の画面で値を変えたとき）。 */
  save(): Promise<void> {
    return this.write(this.data);
  }

  /** そのノートの、折りたたんでいるノードの一覧を覚える。空なら、忘れる。 */
  setFolds(path: string, folds: string[]): void {
    delete this.data.folds[path];
    if (folds.length) this.data.folds[path] = folds;
    trim(this.data.folds);
    this.saveSoon();
  }

  /** そのノートの、倍率・位置・選んでいるノードを覚える。 */
  setView(path: string, view: ViewState): void {
    delete this.data.views[path];
    this.data.views[path] = view;
    trim(this.data.views);
    this.saveSoon();
  }

  /** パネルの開閉を覚える。変わったら true。 */
  setPaletteOpen(open: boolean): boolean {
    if (this.data.paletteOpen === open) return false;
    this.data.paletteOpen = open;
    this.saveSoon();
    return true;
  }

  /** ノートの名前や場所が変わったら、覚えている物を新しいパスへ移す。 */
  renamed(oldPath: string, newPath: string): void {
    const folds = this.data.folds[oldPath];
    const view = this.data.views[oldPath];
    if (!folds && !view) return;
    delete this.data.folds[oldPath];
    delete this.data.views[oldPath];
    if (folds) this.data.folds[newPath] = folds;
    if (view) this.data.views[newPath] = view;
    this.saveSoon();
  }

  /** ノートが消えたら、覚えている物も捨てる。 */
  deleted(path: string): void {
    if (!this.data.folds[path] && !this.data.views[path]) return;
    delete this.data.folds[path];
    delete this.data.views[path];
    this.saveSoon();
  }
}
