import { App, TFile } from "obsidian";
import { exportName, splitExtension } from "../domain/names";
import type { ReadonlyNode } from "../domain/tree";
import { ExportFormat, pdfBytes, pngBytes } from "../ui/export-image";
import type { MindMap } from "../ui/mind-map";
import type { Translate } from "../ui/ports";
import { saveWithDialog } from "./desktop";
import type { ExportTarget } from "./stored-data";
import { folderOfFile, freePath, vaultBasePath } from "./vault-paths";

/** エクスポートに要る物。 */
export interface ExportContext {
  app: App;
  map: MindMap;
  /** 開いているノート。ファイルの名前と、保存先のフォルダを決める。 */
  source: TFile;
  t: Translate;
  /** 保存先の設定。 */
  exportTo: ExportTarget;
}

/** ノードと見えている子孫を、PNG か PDF にして保存する。経過と結果は、マップの右下に出す。 */
export async function exportNode(ctx: ExportContext, node: ReadonlyNode, format: ExportFormat): Promise<void> {
  const { map, source, t } = ctx;
  // メッセージは、Obsidian の通知ではなく、マップの右下に出す
  // 経過は、終わったら、その場で結果の文に変える
  const message = map.showMessage(t("exporting"), 0);
  try {
    const image = await map.exportImage(node);
    if (!image) throw new Error("nothing to export");
    const bytes = format === "png" ? await pngBytes(image) : await pdfBytes(image);
    const name = exportName(source.basename, node.parent ? node.text : null) + "." + format;
    const saved = await save(ctx, name, format, bytes);
    if (saved) message.set(t("exported") + saved);
    else message.hide();
  } catch (error) {
    console.error(error);
    message.set(t("exportFailed"));
  }
}

/**
 * エクスポートしたファイルを保存する。保存した場所を返す。取り消したときは null。
 * 既定は、ノートと同じフォルダに保存する（同じ名前は番号を付ける）。
 * 設定が「毎回選ぶ」で、保存先を選ぶダイアログを出せる環境（デスクトップ）では、ダイアログで選んだ場所に保存する。
 */
async function save(ctx: ExportContext, name: string, format: ExportFormat, bytes: ArrayBuffer): Promise<string | null> {
  const { app, source } = ctx;
  const ask = ctx.exportTo === "ask" ? saveWithDialog() : null;
  if (ask) {
    const options = {
      defaultPath: dialogPath(app, name, source),
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    };
    return ask(options, bytes);
  }
  const { base, ext } = splitExtension(name);
  const path = freePath(app, folderOfFile(source), base, ext);
  await app.vault.createBinary(path, bytes);
  return path;
}

/**
 * 保存先を選ぶダイアログに最初に入れる場所。ノートのあるフォルダの中の、その名前（絶対パス）。
 * 保管庫の場所が分からない環境では、名前だけ（OS が、前に使ったフォルダを開く）。
 */
function dialogPath(app: App, name: string, source: TFile): string {
  const base = vaultBasePath(app);
  if (base === null) return name;
  const sep = base.includes("\\") ? "\\" : "/";
  return [base.replace(/[\\/]+$/, ""), ...folderOfFile(source).split("/").filter(Boolean), name].join(sep);
}
