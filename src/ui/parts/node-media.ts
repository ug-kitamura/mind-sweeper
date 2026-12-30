// Thumbnails: finds the images and videos in a node's text, draws thumbnails and opens them in the viewer.
import { splitIcon } from "../../domain/icons";
import { embedText, mapProseLines } from "../../domain/links";
import { MediaRef, findMedia, mediaName, stripMedia, youtubeVideo } from "../../domain/media";
import { ReadonlyNode, isMultiline, isVerbatim, walk } from "../../domain/tree";
import type { ResourcePort } from "../ports/host";
import type { CommandsPort, InputPort, MediaItem, ThumbsPort } from "../ports/parts";
import type { Translate } from "../rules/i18n";
import type { Stage } from "../stage";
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
/** The height of the reduced copy kept for a thumbnail: four times the thumbnail, so it stays sharp when zoomed in on a dense screen. */
const COPY_HEIGHT = 288;
/** How many reduced copies are kept. The least recently used go first. */
const COPY_LIMIT = 200;
/**
 * How long to wait before asking for the first frame of a video again, after each try that failed (ms).
 * Now and then the frame cannot be read yet in the task that reports the video as loaded; one task later it can.
 */
const FRAME_RETRY_MS = [0, 50, 200, 1000];

/** The address of a YouTube video tells nothing, so its name is the text of the embed. */
function itemOf(ref: MediaRef, url: string): MediaItem {
  const name = ref.kind === "youtube" ? embedText(ref.alt ?? "") || "YouTube" : mediaName(ref.link);
  return { link: ref.link, url, kind: ref.kind, name };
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
    this.viewer = new MediaViewer(stage.root.ownerDocument, {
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
      // In tables and quotes, a placeholder is put where the embed was written and swapped for a thumbnail after the outside renders
      const rest = mapProseLines(node.text, (line) => {
        let out = "";
        let at = 0;
        for (const ref of findMedia(line)) {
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
    const refs = findMedia(rest).filter((ref) => {
      const url = this.to.resources.resolveMedia(ref.link);
      if (url) items.push(itemOf(ref, url));
      return !!url;
    });
    return { rest: stripMedia(rest, refs), items };
  }

  /** Draws a thumbnail. Videos (also those at YouTube) and gifs do not play; a ▶ is laid over them. */
  draw(el: HTMLElement, items: MediaItem[]): void {
    el.textContent = "";
    items.forEach((item, i) => el.appendChild(this.makeThumb(item, i)));
  }

  /** Swaps the placeholders inside tables and quotes for thumbnails. */
  placeIn(el: HTMLElement, items: MediaItem[]): void {
    const doc = this.stage.root.ownerDocument;
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if ((n.nodeValue ?? "").includes("\uE000")) texts.push(n as Text);
    }
    for (const text of texts) {
      const value = text.nodeValue ?? "";
      const parts = doc.createDocumentFragment();
      let at = 0;
      for (const m of value.matchAll(THUMB_MARK)) {
        const item = items[Number(m[1])];
        if (!item) continue;
        parts.append(value.slice(at, m.index), this.makeThumb(item, Number(m[1])));
        at = m.index + m[0].length;
      }
      parts.append(value.slice(at));
      text.replaceWith(parts);
    }
  }

  private makeThumb(item: MediaItem, i: number): HTMLElement {
    const doc = this.stage.root.ownerDocument;
    const thumb = doc.createElement("div");
    thumb.className = "mind-sweeper-thumb";
    thumb.dataset.kind = item.kind;
    thumb.dataset.index = String(i);
    thumb.setAttribute("aria-label", item.name);
    const copy = this.paintCopy(item.url);
    if (copy) {
      thumb.appendChild(copy);
    } else if (item.kind === "video") {
      const video = doc.createElement("video");
      video.muted = true;
      video.preload = "metadata";
      video.playsInline = true;
      // Show the first frame
      video.src = item.url + (item.url.includes("#") ? "" : "#t=0.1");
      video.addEventListener(
        "loadeddata",
        () => {
          const keep = () => void this.keepCopy(item.url, video.videoHeight, () => Promise.resolve(video), FRAME_RETRY_MS);
          if (video.seeking) video.addEventListener("seeked", keep, { once: true });
          else keep();
        },
        { once: true },
      );
      thumb.appendChild(video);
    } else {
      const img = doc.createElement("img");
      img.alt = item.name;
      img.draggable = false;
      // The copy is made from the file itself: one made from this element could not be read back, and the export would leave it out
      img.addEventListener("load", () => void this.keepCopy(item.url, img.naturalHeight, () => this.readImage(item.link)), { once: true });
      if (item.kind === "motion") {
        // Once a gif loads, its first frame is copied to a canvas to make a still thumbnail
        img.addEventListener("load", () => {
          const canvas = doc.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const context = canvas.getContext("2d");
          if (!context || !canvas.width || !canvas.height) return;
          try {
            context.drawImage(img, 0, 0);
          } catch {
            return;
          }
          img.replaceWith(canvas);
        });
      }
      const video = item.kind === "youtube" ? youtubeVideo(item.link) : null;
      // Without its picture (offline, a video that was removed) the frame stays, which has a size of its own (styles.css)
      if (video) loadPicture(img, video, ["mqdefault"]);
      else img.src = item.url;
      thumb.appendChild(img);
    }
    if (item.kind !== "image") {
      const play = doc.createElement("span");
      play.className = "mind-sweeper-thumb-play";
      setSvg(play, lineIcon(TOOL_SVG.play));
      thumb.appendChild(play);
    }
    return thumb;
  }

  /** A canvas painted from the reduced copy of that thumbnail. null if there is no copy (the thumbnail is then loaded the usual way). */
  private paintCopy(url: string): HTMLCanvasElement | null {
    const copy = this.copies.get(url);
    if (!copy) return null;
    const canvas = this.stage.root.ownerDocument.createElement("canvas");
    canvas.width = copy.width;
    canvas.height = copy.height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    try {
      context.drawImage(copy, 0, 0);
    } catch {
      return null;
    }
    // Used just now
    this.copies.delete(url);
    this.copies.set(url, copy);
    return canvas;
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
