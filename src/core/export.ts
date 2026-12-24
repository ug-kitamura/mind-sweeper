import { toCanvas } from "html-to-image";
import { splitIcon } from "../domain/icons";
import { findMedia, stripMedia } from "../domain/media";

/** 絵のまわりの余白（px）。 */
export const EXPORT_PADDING = 24;
/** 解像度。画面の 2 倍。 */
const PIXEL_RATIO = 2;
/** ブラウザの絵の上限に収める。1 辺の画素と、全体の画素。 */
const MAX_SIDE = 16000;
const MAX_AREA = 50_000_000;
/** PDF のページの 1 辺の上限（pt）。 */
const PDF_MAX_SIDE = 14400;

export type ExportFormat = "png" | "pdf";

export interface ExportImage {
  canvas: HTMLCanvasElement;
  /** 100% の大きさ（CSS の px。余白を含む）。 */
  width: number;
  height: number;
}

/** 大きな絵は、上限に収まるように解像度を下げる。 */
export function pixelRatioFor(width: number, height: number): number {
  return Math.min(PIXEL_RATIO, MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_AREA / (width * height)));
}

/** 絵に写せない物（ほかの出どころの動画やキャンバスは、読み出すとエラーになる）を見分ける。 */
function readable(el: HTMLElement): boolean {
  try {
    // 要素の名前で見分ける（instanceof は、ポップアウトのウィンドウの要素では合わない）
    if (el.localName === "canvas") (el as HTMLCanvasElement).toDataURL();
    else if (el.localName === "video") {
      const probe = el.ownerDocument.createElement("canvas");
      probe.width = probe.height = 1;
      const context = probe.getContext("2d");
      if (!context) return false;
      context.drawImage(el as HTMLVideoElement, 0, 0, 1, 1);
      probe.toDataURL();
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * world（マップのノードと線を入れた要素）のうち、box の範囲を、100% の大きさで絵にする。
 * keep が false を返した要素は写さない。
 */
export async function renderWorld(
  world: HTMLElement,
  box: { x: number; y: number; w: number; h: number },
  background: string,
  keep: (el: HTMLElement) => boolean,
): Promise<ExportImage> {
  const width = Math.ceil(box.w + EXPORT_PADDING * 2);
  const height = Math.ceil(box.h + EXPORT_PADDING * 2);
  const options = (media: boolean) => ({
    width,
    height,
    pixelRatio: pixelRatioFor(width, height),
    backgroundColor: background,
    skipFonts: true,
    style: {
      transform: `translate(${EXPORT_PADDING - box.x}px, ${EXPORT_PADDING - box.y}px)`,
      visibility: "visible",
    },
    filter: (node: HTMLElement) => {
      if (node.nodeType !== 1) return true;
      if (!keep(node)) return false;
      if (!media && node.classList?.contains("hmm-thumb")) return false;
      return readable(node);
    },
  });
  let canvas: HTMLCanvasElement;
  try {
    canvas = await toCanvas(world, options(true));
  } catch (error) {
    // 画像や動画を写せなかったときは、それを除いてもう一度
    console.warn("Mind Sweeper: retrying the export without media", error);
    canvas = await toCanvas(world, options(false));
  }
  return { canvas, width, height };
}

export function pngBytes(image: ExportImage): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    image.canvas.toBlob((blob) => {
      if (blob) blob.arrayBuffer().then(resolve, reject);
      else reject(new Error("toBlob failed"));
    }, "image/png");
  });
}

/** 絵を 1 ページに置いた PDF。ページの大きさは絵に合わせる（96px = 72pt）。 */
export async function pdfBytes(image: ExportImage): Promise<ArrayBuffer> {
  const { canvas } = image;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2d context");
  const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return buildPdf(rgba, canvas.width, canvas.height, image.width, image.height);
}

/**
 * RGBA の画素から、絵 1 枚だけの PDF を作る。透けている所は無い前提（背景を塗ってある）。
 * cssWidth と cssHeight は、100% の大きさ（px）。
 */
export async function buildPdf(
  rgba: Uint8ClampedArray | Uint8Array,
  pixelWidth: number,
  pixelHeight: number,
  cssWidth: number,
  cssHeight: number,
): Promise<ArrayBuffer> {
  const rgb = new Uint8Array(pixelWidth * pixelHeight * 3);
  for (let i = 0, j = 0; j < rgb.length; i += 4, j += 3) {
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
  }
  const packed = new Uint8Array(
    await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
  );
  const fit = Math.min(1, PDF_MAX_SIDE / (cssWidth * 0.75), PDF_MAX_SIDE / (cssHeight * 0.75));
  const n = (v: number) => String(Math.round(v * 100) / 100);
  const w = n(cssWidth * 0.75 * fit);
  const h = n(cssHeight * 0.75 * fit);
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q\n`;

  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (body: string, stream?: Uint8Array) => {
    offsets.push(length);
    push(`${offsets.length} 0 obj\n${body}\n`);
    if (stream) {
      push("stream\n");
      push(stream);
      push("\nendstream\n");
    }
    push("endobj\n");
  };
  // 2 行目は、中身がバイナリだと知らせる決まりのコメント
  push("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
  );
  object(
    `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${packed.length} >>`,
    packed,
  );
  object(`<< /Length ${content.length} >>`, encoder.encode(content));
  const xref = length;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) push(String(offset).padStart(10, "0") + " 00000 n \n");
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out.buffer;
}

/** ファイル名に使えない文字。Obsidian のリンクに書けない文字も避ける。 */
const BAD_CHARS = /[\\/:*?"<>|#^[\]]/g;
/** ファイル名に使えない文字と、制御文字（U+0000〜U+001F）を `_` にする。 */
function safeName(text: string): string {
  return Array.from(text.replace(BAD_CHARS, "_"), (ch) => (ch.charCodeAt(0) < 0x20 ? "_" : ch)).join("");
}
const NAME_LIMIT = 40;

/**
 * エクスポートするファイルの名前（拡張子なし）。全体はノートの名前、枝は「ノートの名前 - ノードの文字」。
 * ノードの文字からは、アイコン、埋め込み、書式の記号を除く。
 */
export function exportName(note: string, nodeText: string | null): string {
  const base = safeName(note).trim() || "mindmap";
  if (nodeText === null) return base;
  const rest = splitIcon(nodeText.split("\n")[0]).rest;
  const plain = stripMedia(rest, findMedia(rest))
    // 引用・表・コードの先頭の記号
    .replace(/^[>|`~\s]+/, "")
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|==|~~|`)/g, "")
    .replace(/\*([^*\s][^*]*)\*/g, "$1");
  const text = safeName(plain).replace(/\s+/g, " ").trim();
  const short = Array.from(text).slice(0, NAME_LIMIT).join("").trim();
  return short ? `${base} - ${short}` : base;
}
