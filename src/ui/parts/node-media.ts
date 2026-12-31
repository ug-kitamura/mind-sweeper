// Thumbnails: finds the images and videos in a node's text, draws thumbnails and opens them in the viewer.
import { splitIcon } from "../../domain/icons";
import { embedText, findYouTubeLinks, mapProseLines } from "../../domain/links";
import { MediaRef, findMedia, mediaName, stripMedia, youtubeVideo } from "../../domain/media";
import { ReadonlyNode, isMultiline, isVerbatim, walk } from "../../domain/tree";
import type { ResourcePort } from "../ports/host";
import type { CommandsPort, InputPort, MediaItem, ThumbsPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
import { replaceMarks, takeOut } from "../widgets/dom";
import { TOOL_SVG, lineIcon, setSvg } from "../widgets/icon-svg";
import { MediaViewer, ViewerItem } from "../widgets/viewer";
import { loadPicture } from "../widgets/youtube";

type Needs = {
  commands: Pick<CommandsPort, "settleInput" | "jumpTo">;
  input: Pick<InputPort, "focus">;
  resources: ResourcePort;
  t: Translate;
};

/** The placeholder for where a thumbnail goes inside tables and quotes (a number between private-use characters). */
const THUMB_MARK = /\uE000(\d+)\uE001/g;
/** The most thumbnails in one row. */
const ROW = 4;
/** The height of the reduced copy kept for a thumbnail: four times the thumbnail, so it stays sharp when zoomed in on a dense screen. */
const COPY_HEIGHT = 288;
/** How many reduced copies are kept. The least recently used go first. */
const COPY_LIMIT = 200;
/**
 * How long to wait before asking for the first frame of a video again, after each try that failed (ms).
 * Now and then the frame cannot be read yet in the task that reports the video as loaded; one task later it can.
 */
const FRAME_RETRY_MS = [0, 50, 200, 1000];

/**
 * What gets a thumbnail, in the order written: the embeds of images and videos, and what leads to a YouTube video. The range of the latter is
 * empty: a link stays, and an embed becomes one (`embedsToLinks`), so that its address or its text is always there.
 */
function shownIn(text: string): MediaRef[] {
  const embeds = findMedia(text).map((ref) => (ref.kind === "youtube" ? { ...ref, start: ref.end } : ref));
  const links = findYouTubeLinks(text);
  return links.length ? [...embeds, ...links].sort((a, b) => a.start - b.start) : embeds;
}

/** Where the thumbnails of what is written at that place go, at the end: the cell of a table, or the outermost quote. */
function placeOf(at: HTMLElement, block: HTMLElement): HTMLElement {
  const cell = at.closest<HTMLElement>("td, th");
  if (cell && block.contains(cell)) return cell;
  let place = block;
  for (let up = at.parentElement; up && up !== block; up = up.parentElement) {
    if (up.matches("blockquote, .callout")) place = up;
  }
  return place.querySelector<HTMLElement>(":scope > .callout-content") ?? place;
}

/** The address of a YouTube video tells nothing, so its name is the text of the embed or the link. */
function itemOf(ref: MediaRef, url: string): MediaItem {
  const name = ref.kind === "youtube" ? embedText(ref.alt ?? "") || "YouTube" : mediaName(ref.link);
  return { link: ref.link, url, kind: ref.kind, name };
}

/** Paints a picture on a new canvas, in that size. One that stays empty is removed, and the answer is false. */
function paint(canvas: HTMLCanvasElement, picture: HTMLImageElement | HTMLCanvasElement | ImageBitmap, width: number, height: number): boolean {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  try {
    if (context && width && height) {
      context.drawImage(picture, 0, 0);
      return true;
    }
  } catch {
    // Removed below
  }
  canvas.remove();
  return false;
}

/**
 * Loads a video or a gif of the vault so that what is painted from it can be read back, which the export needs: the vault's files have
 * another origin than the app, so the file is asked for as one that may be read. When that is refused, it is loaded the plain way:
 * it shows on the map, and is left out of an export.
 */
function loadReadable(el: HTMLVideoElement | HTMLImageElement, url: string): void {
  el.crossOrigin = "anonymous";
  el.addEventListener(
    "error",
    () => {
      el.removeAttribute("crossorigin");
      el.src = url;
    },
    { once: true },
  );
  el.src = url;
}

export class NodeMedia implements ThumbsPort {
  private viewer: MediaViewer;
  /**
   * Reduced copies of the thumbnails shown so far, by display URL (which changes when the file changes), least recently used first.
   * A thumbnail drawn again (a branch unfolded, a node edited) is painted from its copy at once, at its final size,
   * instead of loading and decoding the original again.
   */
  private copies = new Map<string, ImageBitmap>();
  /** Copies being made. */
  private making = new Set<string>();

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.viewer = new MediaViewer(stage.root, {
      t: (key) => this.to.t(key),
      onSwitch: (item) => {
        const node = this.stage.editor.node(item.nodeId);
        if (node) this.to.commands.jumpTo(node);
      },
      onClose: () => this.to.input.focus(),
    });
  }

  get viewerOpen(): boolean {
    return this.viewer.isOpen;
  }

  viewerKey(e: KeyboardEvent): boolean {
    return this.viewer.handleKey(e);
  }

  /** Closes the viewer (when another file is loaded, on teardown). Focus is not moved. */
  closeViewer(): void {
    this.viewer.close(false);
  }

  /** Drops the reduced copies (on teardown). */
  dropCopies(): void {
    for (const copy of this.copies.values()) copy.close();
    this.copies.clear();
  }

  /** The displayable images and videos in a node's text. The root, code and comments are not covered. */
  mediaOf(node: ReadonlyNode): { rest: string; items: MediaItem[] } {
    if (!node.parent || isVerbatim(node)) return { rest: node.text, items: [] };
    const items: MediaItem[] = [];
    if (isMultiline(node)) {
      // In tables and quotes, a placeholder is put where the embed was written (or after the link); after the outside renders, it tells in which cell or quote the thumbnail goes
      const rest = mapProseLines(node.text, (line) => {
        let out = "";
        let at = 0;
        for (const ref of shownIn(line)) {
          const url = this.to.resources.resolveMedia(ref.link);
          if (!url) continue;
          out += line.slice(at, ref.start) + "\uE000" + items.length + "\uE001";
          items.push(itemOf(ref, url));
          at = ref.end;
        }
        return out + line.slice(at);
      });
      return { rest, items };
    }
    const rest = splitIcon(node.text).rest;
    // A file that is not found is not treated as an embed; it is rendered as text
    const refs = shownIn(rest).filter((ref) => {
      const url = this.to.resources.resolveMedia(ref.link);
      if (url) items.push(itemOf(ref, url));
      return !!url;
    });
    return { rest: stripMedia(rest, refs.filter((ref) => ref.end > ref.start)), items };
  }

  /** Draws the thumbnails of a node. */
  draw(el: HTMLElement, items: MediaItem[]): void {
    el.textContent = "";
    this.addRows(el, items, items.map((_item, i) => i));
  }

  /** Takes the placeholders out of a rendered table or quote, and puts the thumbnails at the end of their cells, or of the quote. */
  placeIn(el: HTMLElement, items: MediaItem[]): void {
    const marks: [HTMLElement, number][] = [];
    replaceMarks(el, THUMB_MARK, (n) => (items[n] ? (at) => void marks.push([at.createSpan(), n]) : null));
    const places = new Map<HTMLElement, number[]>();
    for (const [mark, n] of marks) {
      const place = placeOf(mark, el);
      places.set(place, [...(places.get(place) ?? []), n]);
    }
    for (const [mark] of marks) takeOut(mark);
    for (const [place, indexes] of places) this.addRows(place, items, indexes);
  }

  /** Draws these thumbnails of a node in rows, below what el holds. Videos (also those at YouTube) and gifs do not play; a ▶ is laid over them. */
  private addRows(el: HTMLElement, items: MediaItem[], indexes: number[]): void {
    for (let from = 0; from < indexes.length; from += ROW) {
      const row = el.createDiv("mind-sweeper-thumbs");
      for (const i of indexes.slice(from, from + ROW)) this.makeThumb(row, items[i], i);
    }
  }

  /**
   * Puts new canvases in the place of those on the map, with the same pictures. After a move to another window the browser can leave a
   * canvas blank although what was painted on it is still there and can be read.
   */
  repaint(): void {
    for (const { el, hasMedia } of this.stage.views.values()) {
      if (!hasMedia) continue;
      for (const old of Array.from(el.querySelectorAll<HTMLCanvasElement>(".mind-sweeper-thumb > canvas"))) {
        if (paint(old.parentNode!.createEl("canvas", { prepend: true }), old, old.width, old.height)) old.remove();
      }
    }
  }

  private makeThumb(parent: HTMLElement, item: MediaItem, i: number): void {
    const thumb = parent.createDiv({ cls: "mind-sweeper-thumb", attr: { "aria-label": item.name } });
    thumb.dataset.kind = item.kind;
    thumb.dataset.index = String(i);
    // An outside address is shown as it is written; a file of the vault has another one for showing
    const outside = item.url === item.link;
    if (this.paintCopy(thumb, item.url)) {
      // Nothing to load
    } else if (item.kind === "video") {
      const video = thumb.createEl("video");
      video.muted = true;
      video.preload = "metadata";
      video.playsInline = true;
      // Show the first frame
      const start = item.url + (item.url.includes("#") ? "" : "#t=0.1");
      if (outside) video.src = start;
      else loadReadable(video, start);
      video.addEventListener(
        "loadeddata",
        () => {
          const keep = () => void this.keepCopy(item.url, video.videoHeight, () => Promise.resolve(video), FRAME_RETRY_MS);
          if (video.seeking) video.addEventListener("seeked", keep, { once: true });
          else keep();
        },
        { once: true },
      );
    } else {
      const img = thumb.createEl("img");
      img.alt = item.name;
      img.draggable = false;
      // The copy is made from the file itself: one made from this element could not be read back, and the export would leave it out
      img.addEventListener("load", () => void this.keepCopy(item.url, img.naturalHeight, () => this.readImage(item.link)), { once: true });
      if (item.kind === "motion") {
        // Once a gif loads, its first frame is copied to a canvas to make a still thumbnail
        img.addEventListener("load", () => {
          // The canvas took its place already
          if (img.parentElement !== thumb) return;
          if (paint(thumb.createEl("canvas", { prepend: true }), img, img.naturalWidth, img.naturalHeight)) img.remove();
        });
      }
      const video = item.kind === "youtube" ? youtubeVideo(item.link) : null;
      // Without its picture (offline, a video that was removed) the frame stays, which has a size of its own (styles.css)
      if (video) loadPicture(img, video, ["mqdefault"]);
      else if (item.kind === "motion" && !outside) loadReadable(img, item.url);
      else img.src = item.url;
    }
    if (item.kind !== "image") setSvg(thumb.createSpan("mind-sweeper-thumb-play"), lineIcon(TOOL_SVG.play));
  }

  /** Puts a canvas painted from the reduced copy of that picture into a thumbnail. false if there is no copy (it is then loaded the usual way). */
  private paintCopy(thumb: HTMLElement, url: string): boolean {
    const copy = this.copies.get(url);
    if (!copy || !paint(thumb.createEl("canvas"), copy, copy.width, copy.height)) return false;
    // Used just now
    this.copies.delete(url);
    this.copies.set(url, copy);
    return true;
  }

  /** The file of an image embed, as something a copy can be made from. null for outside addresses and files not found. */
  private async readImage(link: string): Promise<Blob | null> {
    const data = await this.to.resources.readMedia(link);
    return data ? new Blob([data]) : null;
  }

  /**
   * Makes and keeps the reduced copy of a thumbnail that has just loaded. height is the original's height (a smaller original is not enlarged).
   * When it cannot be made (an unreadable file, a format that cannot be decoded), nothing is kept and the thumbnail keeps loading the usual way.
   * retryMs: the waits before asking again after a failure (for the frame of a video; none for a file, which would fail the same way again).
   */
  private async keepCopy(url: string, height: number, source: () => Promise<ImageBitmapSource | null>, retryMs: readonly number[] = []): Promise<void> {
    if (!height || this.copies.has(url) || this.making.has(url)) return;
    this.making.add(url);
    try {
      const from = await source();
      if (!from) return;
      const copy = await this.readCopy(from, height, retryMs);
      if (!copy) return;
      if (this.stage.destroyed) {
        copy.close();
        return;
      }
      this.copies.set(url, copy);
      for (const oldest of this.copies.keys()) {
        if (this.copies.size <= COPY_LIMIT) break;
        this.copies.get(oldest)?.close();
        this.copies.delete(oldest);
      }
    } catch {
      // No copy; the thumbnail is loaded the usual way next time too
    } finally {
      this.making.delete(url);
    }
  }

  /** The reduced copy of a source, asked for again after each wait of retryMs while it fails. null when the map closed meanwhile. */
  private async readCopy(from: ImageBitmapSource, height: number, retryMs: readonly number[]): Promise<ImageBitmap | null> {
    const win = this.stage.win;
    for (let tries = 0; ; tries++) {
      try {
        return await win.createImageBitmap(from, { resizeHeight: Math.min(COPY_HEIGHT, height), resizeQuality: "high" });
      } catch (e) {
        const wait = retryMs[tries];
        if (wait === undefined) throw e;
        await new Promise<void>((done) => win.setTimeout(done, wait));
        if (this.stage.destroyed) return null;
      }
    }
  }

  /** The images and videos of the whole map, in document order (including inside folds). */
  private allMedia(): ViewerItem[] {
    const all: ViewerItem[] = [];
    walk(this.stage.editor.root, (n) => {
      for (const item of this.mediaOf(n).items) all.push({ ...item, nodeId: n.id });
    });
    return all;
  }

  /** Opens the index-th image or video of a node in the viewer. */
  openViewer(node: ReadonlyNode, index = 0): void {
    this.to.commands.settleInput("openViewer");
    const all = this.allMedia();
    const first = all.findIndex((item) => item.nodeId === node.id);
    if (first < 0) return;
    this.viewer.open(all, first + index);
  }
}
