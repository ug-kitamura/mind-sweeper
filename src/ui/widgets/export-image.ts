import { getFontEmbedCSS, toCanvas, type CaptureEvent } from "html-to-image";

/** Padding around the picture (px). */
export const EXPORT_PADDING = 24;
/** Resolution: twice the screen. */
const PIXEL_RATIO = 2;
/** Stay within the browser's canvas limits: pixels per side, and total pixels. */
const MAX_SIDE = 16000;
const MAX_AREA = 50_000_000;
/** The maximum length of a PDF page side (pt). */
const PDF_MAX_SIDE = 14400;

export type ExportFormat = "png" | "pdf";

export interface ExportImage {
  canvas: HTMLCanvasElement;
  /** The size at 100% (CSS px, including padding). */
  width: number;
  height: number;
}

/** For a large picture the resolution is lowered to fit the limits. */
export function pixelRatioFor(width: number, height: number): number {
  return Math.min(PIXEL_RATIO, MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_AREA / (width * height)));
}

/** Recognizes what cannot be drawn into the picture (a canvas painted from another origin throws when read). */
function readable(el: HTMLElement): boolean {
  if (el.localName !== "canvas") return true;
  try {
    (el as HTMLCanvasElement).toDataURL();
    return true;
  } catch {
    return false;
  }
}

/** A canvas at the end of parent with the frame a video shows now. Empty, in the size of an empty video, when there is none. */
function frameOf(video: HTMLVideoElement, parent: Node): HTMLCanvasElement {
  const canvas = parent.createEl("canvas");
  canvas.className = video.className;
  canvas.style.cssText = video.style.cssText;
  if (!video.videoWidth || !video.videoHeight) return canvas;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")?.drawImage(video, 0, 0);
  return canvas;
}

/**
 * A copy of an element with its content that keeps showing what the element shows now. A copied canvas is empty, and a copied video or
 * image loads anew: canvases are painted, a video becomes a canvas with its present frame, and videos and images keep the size they
 * have now. Open shadow roots, which the browser leaves out of a copy, are made again. The element must be shown on the page.
 */
export function stillCopy(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  finishCopy(el, copy);
  return copy;
}

/** Puts into a fresh copy of the content of `from` what the browser did not copy (see `stillCopy`). */
function finishCopy(from: ParentNode, copy: ParentNode): void {
  const copies = Array.from(copy.querySelectorAll<HTMLElement>("*"));
  Array.from(from.querySelectorAll<HTMLElement>("*")).forEach((el, i) => {
    if (el.shadowRoot) copyShadow(el.shadowRoot, copies[i]);
    else if (["canvas", "video", "img"].includes(el.localName)) keepMedia(el, copies[i]);
  });
}

function copyShadow(shadow: ShadowRoot, host: HTMLElement): void {
  // The copy of a custom element can have made its own already. What it put there gives way
  const copy = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  copy.replaceChildren(...Array.from(shadow.childNodes, (child) => child.cloneNode(true)));
  copy.adoptedStyleSheets = [...shadow.adoptedStyleSheets];
  finishCopy(shadow, copy);
}

function keepMedia(from: HTMLElement, copy: HTMLElement): void {
  let to = copy;
  // Recognized by element name (instanceof does not match for elements in a popout window)
  if (from.localName === "canvas") {
    const canvas = from as HTMLCanvasElement;
    // Painting from a canvas without a width or a height throws
    if (canvas.width && canvas.height) (to as HTMLCanvasElement).getContext("2d")?.drawImage(canvas, 0, 0);
    return;
  }
  if (from.localName === "video") {
    // The copies are the elements inside a copy, so each has a parent
    const frame = frameOf(from as HTMLVideoElement, to.parentNode!);
    // Without its address the copied video does not begin to load
    to.removeAttribute("src");
    to.replaceWith(frame);
    to = frame;
  } else if (!(from as HTMLImageElement).naturalWidth) return;
  const { width, height, objectFit } = (from.ownerDocument.defaultView ?? window).getComputedStyle(from);
  Object.assign(to.style, { width, height, objectFit });
}

/** The names of MathJax's fonts in a list of fonts. */
const FORMULA_FONTS = /MJX[\w-]*/g;

/**
 * The fonts of the formulas in an element, as CSS with the fonts themselves in it. undefined when there is no formula.
 * MathJax, which draws them in Obsidian, places every character by the measures of its own fonts and cuts what is outside its box
 * (clip-path): in another font the characters sink, and their lower half is missing. The rules of these fonts are in a style element
 * that MathJax adds to the page. Style sheets with an address (themes, what they import) are not looked at: nothing is asked of
 * another place.
 */
async function formulaFonts(el: HTMLElement): Promise<string | undefined> {
  const win = el.ownerDocument.defaultView ?? window;
  const names = new Set<string>();
  for (const part of Array.from(el.querySelectorAll("mjx-container *"))) {
    for (const [name] of win.getComputedStyle(part).fontFamily.matchAll(FORMULA_FONTS)) names.add(name);
  }
  if (!names.size) return undefined;
  // The library embeds what the element it is given uses
  const user = el.createDiv();
  user.style.fontFamily = Array.from(names).join(", ");
  try {
    return await getFontEmbedCSS(user, { stylesheetFilter: ({ href }) => href === null });
  } finally {
    user.remove();
  }
}

/** Thrown into the drawing tool to end a reading whose element is not shown any more. */
class NotShown extends Error {}

/**
 * Turns the range box of world (an element holding nodes and lines that nothing changes meanwhile) into a picture at 100% size.
 * The page is read for about 10 ms per node, and other things happen in between. shown says whether world is on the page with its sizes;
 * once it is not, the reading ends and the answer is null. After the reading world is not needed any more, unless the drawing fails.
 */
export async function renderWorld(
  world: HTMLElement,
  box: { x: number; y: number; w: number; h: number },
  background: string,
  shown: () => boolean,
): Promise<ExportImage | null> {
  const width = Math.ceil(box.w + EXPORT_PADDING * 2);
  const height = Math.ceil(box.h + EXPORT_PADDING * 2);
  const look = () => {
    if (!shown()) throw new NotShown();
  };
  const fontEmbedCSS = await formulaFonts(world);
  const options = (media: boolean) => ({
    width,
    height,
    pixelRatio: pixelRatioFor(width, height),
    backgroundColor: background,
    // No fonts but those of formulas
    skipFonts: true,
    fontEmbedCSS,
    // A picture that cannot be read (an outside address whose server does not allow it) is left out alone, not all of them with it
    onImageErrorHandler(this: HTMLElement) {
      this.remove();
    },
    style: {
      transform: `translate(${EXPORT_PADDING - box.x}px, ${EXPORT_PADDING - box.y}px)`,
      visibility: "visible",
    },
    // Asked for every element, after the page had the chance to run and before the styles of the element are read
    filter: (node: HTMLElement) => {
      look();
      if (node.nodeType !== 1) return true;
      if (!media && node.classList?.contains("mind-sweeper-thumb")) return false;
      return readable(node);
    },
    onEvent: (event: CaptureEvent) => {
      // The first stage in which the elements are not read any more
      if (event.type === "stage" && event.stage === "resources") look();
    },
  });
  try {
    let canvas: HTMLCanvasElement;
    try {
      canvas = await toCanvas(world, options(true));
    } catch (error) {
      if (error instanceof NotShown) throw error;
      // If an image or video could not be drawn, try again without it
      console.warn("Mind Sweeper: retrying the export without media", error);
      canvas = await toCanvas(world, options(false));
    }
    return { canvas, width, height };
  } catch (error) {
    if (error instanceof NotShown) return null;
    throw error;
  }
}

export function pngBytes(image: ExportImage): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    image.canvas.toBlob((blob) => {
      if (blob) blob.arrayBuffer().then(resolve, reject);
      else reject(new Error("toBlob failed"));
    }, "image/png");
  });
}

/** A PDF with the picture on one page. The page size matches the picture (96px = 72pt). */
export async function pdfBytes(image: ExportImage): Promise<ArrayBuffer> {
  const { canvas } = image;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2d context");
  const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return buildPdf(rgba, canvas.width, canvas.height, image.width, image.height);
}

/**
 * Builds a PDF of a single picture from RGBA pixels. It assumes nothing is transparent (the background is filled).
 * cssWidth and cssHeight are the size at 100% (px).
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
  // The second line is the conventional comment that says the content is binary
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
