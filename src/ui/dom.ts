// 画面の小さな道具。部品がそろって使う。

export const SVG_NS = "http://www.w3.org/2000/svg";

/** 小数 2 桁に丸める（SVG と CSS に書く数）。 */
export const r = (n: number): number => Math.round(n * 100) / 100;

/** クリップボードやドロップの中のファイル（種類を問わない）。フォルダは除く。 */
export function carriedFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const items = Array.from(data.items).filter((item) => item.kind === "file");
  if (!items.length) return Array.from(data.files);
  const files: File[] = [];
  for (const item of items) {
    // フォルダは中身を読めないので、受け取らない
    if (item.webkitGetAsEntry()?.isDirectory) continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return files;
}

/**
 * マップの上に重ねる部品（パネル、検索の欄）の上での操作を、マップの移動や選択にしない。
 * keepFocus が true のときは、押してもフォーカスを動かさない（編集中の入力欄の範囲の選択を残す）。
 */
export function shield(el: HTMLElement, keepFocus: boolean): void {
  const stop = (e: Event) => e.stopPropagation();
  for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "dblclick", "copy", "cut", "paste"]) {
    el.addEventListener(type, stop);
  }
  el.addEventListener("contextmenu", (e) => {
    e.stopPropagation();
    e.preventDefault();
  });
  if (keepFocus) el.addEventListener("mousedown", (e) => e.preventDefault());
}
