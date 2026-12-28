import type { MediaKind } from "../../domain/media";
import type { StringKey } from "../rules/i18n";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";

export interface ViewerItem {
  url: string;
  kind: MediaKind;
  name: string;
  /** The node that image or video is in. */
  nodeId: number;
}

export interface ViewerHost {
  t(key: StringKey): string;
  /** Switched to the previous or next one. */
  onSwitch(item: ViewerItem): void;
  onClose(): void;
}

/** The lower limit when shrinking with Ctrl + wheel: twice the thumbnail frame (160px wide, 72px high). */
const MIN_WIDTH = 320;
const MIN_HEIGHT = 144;
/** The diameter of the ▶ circle at the center of a video: a ratio of the video's shorter visible side, and a lower limit (px). */
const PLAY_RATIO = 0.16;
const PLAY_MIN = 24;
/** An outside address. Nothing is requested from one before it is shown. */
const OUTSIDE = /^https?:\/\//i;

/** The viewer that shows images and videos enlarged. It covers the whole window. */
export class MediaViewer {
  private el: HTMLElement | null = null;
  private stage: HTMLElement | null = null;
  private caption: HTMLElement | null = null;
  private items: ViewerItem[] = [];
  private index = 0;
  /** Toggles play and pause of the video shown. null if it is not a video. */
  private toggleVideo: (() => void) | null = null;
  private playObserver: ResizeObserver | null = null;
  /**
   * Pictures kept ready, by display URL: the previous and the next of the one shown, read and decoded ahead,
   * and the picture that is or was shown. Switching puts the kept element on the screen instead of loading the file again.
   */
  private ready = new Map<string, HTMLImageElement>();

  constructor(
    private doc: Document,
    private host: ViewerHost,
  ) {}

  get isOpen(): boolean {
    return this.el !== null;
  }

  open(items: ViewerItem[], index: number): void {
    this.close(false);
    if (!items.length) return;
    this.items = items;
    this.index = Math.max(0, Math.min(index, items.length - 1));
    const doc = this.doc;
    const el = doc.createElement("div");
    el.className = "mind-sweeper-viewer";
    el.tabIndex = -1;
    const stage = doc.createElement("div");
    stage.className = "mind-sweeper-viewer-stage";
    const caption = doc.createElement("div");
    caption.className = "mind-sweeper-viewer-caption";
    const button = (key: string, svg: string, label: StringKey, run: () => void): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "mind-sweeper-viewer-button mind-sweeper-viewer-" + key;
      b.dataset.key = key;
      b.setAttribute("aria-label", this.host.t(label));
      setSvg(b, lineIcon(svg));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
        el.focus({ preventScroll: true });
      });
      return b;
    };
    el.append(stage, caption, button("close", TOOL_SVG.x, "viewerClose", () => this.close()));
    if (items.length > 1) {
      el.append(
        button("prev", TOOL_SVG.left, "viewerPrev", () => this.step(-1)),
        button("next", TOOL_SVG.right, "viewerNext", () => this.step(1)),
      );
    }
    // Closes on a click outside the image or video (on the dark backdrop)
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target === stage) this.close();
    });
    el.addEventListener("keydown", (e) => {
      e.stopPropagation();
      this.handleKey(e);
    });
    // Do not move the map or page behind. Ctrl + wheel resizes the image or video
    el.addEventListener(
      "wheel",
      (e) => {
        e.stopPropagation();
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        this.resize(Math.exp(-e.deltaY * unit * 0.0015));
      },
      { passive: false },
    );
    el.addEventListener("contextmenu", (e) => e.stopPropagation());
    doc.body.appendChild(el);
    this.el = el;
    this.stage = stage;
    this.caption = caption;
    this.show();
    el.focus({ preventScroll: true });
  }

  /** Closes. When notify is false, the outside is not told. */
  close(notify = true): void {
    const el = this.el;
    if (!el) return;
    this.stopVideo();
    this.el = this.stage = this.caption = null;
    this.items = [];
    this.ready.clear();
    el.remove();
    if (notify) this.host.onClose();
  }

  /** ← → go to the previous and next, Esc closes, Space plays and pauses a video. true if handled. */
  handleKey(e: KeyboardEvent): boolean {
    if (!this.el || e.defaultPrevented) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key === "Escape") this.close();
    else if (e.key === "ArrowLeft") this.step(-1);
    else if (e.key === "ArrowRight") this.step(1);
    else if (e.key === " " && this.toggleVideo) this.toggleVideo();
    else return false;
    e.preventDefault();
    return true;
  }

  /** To the next (1) or previous (-1). It wraps around at the ends. */
  private step(dir: 1 | -1): void {
    const count = this.items.length;
    if (count < 2) return;
    this.index = (this.index + dir + count) % count;
    this.show();
    this.host.onSwitch(this.items[this.index]);
  }

  /**
   * Scales the image or video shown by factor. The aspect ratio is kept.
   * The maximum is the largest size that fits the screen (the frame of CSS max-width and max-height).
   * The minimum is the size that fits twice the thumbnail frame (320px wide, 144px high).
   */
  private resize(factor: number): void {
    const media = this.stage?.querySelector<HTMLElement>(".mind-sweeper-viewer-media");
    const win = this.doc.defaultView;
    if (!media || !win) return;
    const rect = media.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = rect.width / rect.height;
    const style = win.getComputedStyle(media);
    const boxW = parseFloat(style.maxWidth) || win.innerWidth;
    const boxH = parseFloat(style.maxHeight) || win.innerHeight;
    const max = Math.min(boxW, boxH * ratio);
    const min = Math.min(max, MIN_WIDTH, MIN_HEIGHT * ratio);
    const width = Math.max(min, Math.min(max, rect.width * factor));
    media.style.width = Math.round(width * 100) / 100 + "px";
    media.style.height = Math.round((width / ratio) * 100) / 100 + "px";
  }

  /**
   * Scales the ▶ at the center of a video with the video's visible size. The circle's diameter is 16% of the shorter side, at least 24px.
   * It is decided from the video's size, however the size changed (Ctrl + wheel, window size, loading).
   */
  private watchPlaySize(frame: HTMLElement, video: HTMLVideoElement): void {
    const sync = () => {
      const rect = video.getBoundingClientRect();
      const side = Math.min(rect.width, rect.height);
      if (!side) return;
      const size = Math.max(PLAY_MIN, side * PLAY_RATIO);
      frame.style.setProperty("--mind-sweeper-play-size", Math.round(size * 100) / 100 + "px");
    };
    const Observer = this.doc.defaultView?.ResizeObserver;
    if (Observer) {
      this.playObserver = new Observer(sync);
      this.playObserver.observe(video);
    }
    sync();
  }

  private stopVideo(): void {
    this.toggleVideo = null;
    this.playObserver?.disconnect();
    this.playObserver = null;
    const video = this.stage?.querySelector("video");
    if (!video) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  private makeImage(item: ViewerItem): HTMLImageElement {
    const img = this.doc.createElement("img");
    img.src = item.url;
    img.alt = item.name;
    img.draggable = false;
    return img;
  }

  /** The item shown and the ones before and after it (wrapping at the ends). */
  private around(index: number): ViewerItem[] {
    const count = this.items.length;
    return [-1, 0, 1].map((d) => this.items[(index + d + count) % count]);
  }

  /** Lets go of the kept pictures that are neither shown nor a neighbor of the one shown. */
  private keepNeighbors(): void {
    const wanted = new Set(this.around(this.index).map((item) => item.url));
    for (const url of [...this.ready.keys()]) if (!wanted.has(url)) this.ready.delete(url);
  }

  /**
   * Reads and decodes the image or gif before and after the index-th one, so that switching to it shows it at once.
   * Loading alone is not enough: the decoding of a large photo is what takes time. Videos are not read ahead (heavy),
   * and outside addresses are not requested before they are shown.
   */
  private readAhead(index: number): void {
    if (!this.el || index !== this.index || this.items.length < 2) return;
    for (const item of this.around(index)) {
      if (item.kind === "video" || OUTSIDE.test(item.url) || this.ready.has(item.url)) continue;
      const img = this.makeImage(item);
      this.ready.set(item.url, img);
      img.decode().catch(() => {
        // Not readable. It is made again, the usual way, when it is switched to
        if (this.ready.get(item.url) === img && !img.isConnected) this.ready.delete(item.url);
      });
    }
  }

  private show(): void {
    const item = this.items[this.index];
    if (!this.stage || !this.caption || !item) return;
    this.stopVideo();
    this.stage.textContent = "";
    let media: HTMLImageElement | HTMLVideoElement;
    let shown: HTMLElement;
    /** The picture shown, when it is not a video. */
    let picture: HTMLImageElement | null = null;
    if (item.kind === "video") {
      // Opening alone does not play. A ▶ is shown over the first frame, and pressing it plays
      const frame = this.doc.createElement("div");
      frame.className = "mind-sweeper-viewer-frame";
      const video = this.doc.createElement("video");
      video.playsInline = true;
      video.preload = "metadata";
      video.src = item.url + (item.url.includes("#") ? "" : "#t=0.1");
      const play = this.doc.createElement("button");
      play.type = "button";
      play.className = "mind-sweeper-viewer-play";
      play.dataset.key = "play";
      play.setAttribute("aria-label", this.host.t("viewerPlay"));
      setSvg(play, lineIcon(TOOL_SVG.play));
      let started = false;
      const start = () => {
        if (started) return;
        started = true;
        play.remove();
        video.controls = true;
        void video.play().catch(() => undefined);
      };
      play.addEventListener("click", (e) => {
        e.stopPropagation();
        start();
        this.el?.focus({ preventScroll: true });
      });
      // Clicks after playback has started are left to the native controls
      video.addEventListener("click", () => start());
      this.toggleVideo = () => {
        if (!started) start();
        else if (video.paused) void video.play().catch(() => undefined);
        else video.pause();
      };
      frame.append(video, play);
      this.watchPlaySize(frame, video);
      media = video;
      shown = frame;
    } else {
      const img = this.ready.get(item.url) ?? this.makeImage(item);
      this.ready.set(item.url, img);
      // A kept element may still have the size set with Ctrl + wheel
      img.style.removeProperty("width");
      img.style.removeProperty("height");
      media = img;
      shown = img;
      picture = img;
    }
    media.className = "mind-sweeper-viewer-media";
    media.dataset.kind = item.kind;
    this.stage.appendChild(shown);
    this.keepNeighbors();
    // The neighbors are read once the picture shown has loaded, so that they do not compete with it
    const index = this.index;
    const ahead = () => this.readAhead(index);
    if (picture && !picture.complete) {
      picture.addEventListener("load", ahead, { once: true });
      picture.addEventListener("error", ahead, { once: true });
    } else ahead();
    this.caption.textContent = "";
    const name = this.doc.createElement("span");
    name.className = "mind-sweeper-viewer-name";
    name.textContent = item.name;
    const count = this.doc.createElement("span");
    count.className = "mind-sweeper-viewer-count";
    count.textContent = `${this.index + 1} / ${this.items.length}`;
    this.caption.append(name, count);
  }
}
