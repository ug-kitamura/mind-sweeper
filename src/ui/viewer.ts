import type { StringKey } from "./i18n";
import { TOOL_SVG, lineIcon, setSvg } from "./icon-svg";
import type { MediaKind } from "../domain/media";

export interface ViewerItem {
  url: string;
  kind: MediaKind;
  name: string;
  /** その画像や動画のあるノード。 */
  nodeId: number;
}

export interface ViewerHost {
  t(key: StringKey): string;
  /** 前後に切り替えた。 */
  onSwitch(item: ViewerItem): void;
  onClose(): void;
}

/** Ctrl + ホイールで小さくできる下限。サムネイルの枠（幅 160px・高さ 72px）の 2 倍。 */
const MIN_WIDTH = 320;
const MIN_HEIGHT = 144;
/** 動画の中央の ▶ の丸の直径。動画の見えている短い辺に対する割合と、下限（px）。 */
const PLAY_RATIO = 0.16;
const PLAY_MIN = 24;

/** 画像と動画を拡大して見るモーダル。ウィンドウ全体に重ねる。 */
export class MediaViewer {
  private el: HTMLElement | null = null;
  private stage: HTMLElement | null = null;
  private caption: HTMLElement | null = null;
  private items: ViewerItem[] = [];
  private index = 0;
  /** 見せている動画の、再生と一時停止の切り替え。動画でなければ null。 */
  private toggleVideo: (() => void) | null = null;
  private playObserver: ResizeObserver | null = null;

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
    // 画像や動画の外側（暗い幕）のクリックで閉じる
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target === stage) this.close();
    });
    el.addEventListener("keydown", (e) => {
      e.stopPropagation();
      this.handleKey(e);
    });
    // 裏のマップやページを動かさない。Ctrl + ホイールは、画像や動画の大きさを変える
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

  /** 閉じる。notify が false のときは、外側に知らせない。 */
  close(notify = true): void {
    const el = this.el;
    if (!el) return;
    this.stopVideo();
    this.el = this.stage = this.caption = null;
    this.items = [];
    el.remove();
    if (notify) this.host.onClose();
  }

  /** ← → で前後へ、Esc で閉じる、Space で動画の再生と一時停止。処理したら true。 */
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

  /** 次（1）か前（-1）へ。端まで行ったら循環する。 */
  private step(dir: 1 | -1): void {
    const count = this.items.length;
    if (count < 2) return;
    this.index = (this.index + dir + count) % count;
    this.show();
    this.host.onSwitch(this.items[this.index]);
  }

  /**
   * 見せている画像や動画の大きさを、factor 倍にする。縦横の比は保つ。
   * 最大は、画面に収まるいちばん大きな大きさ（CSS の max-width と max-height の枠）。
   * 最小は、サムネイルの枠の 2 倍（幅 320px・高さ 144px）に収まる大きさ。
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
   * 動画の中央の ▶ を、動画の見えている大きさに比例させる。丸の直径は短い辺の 16%、下限は 24px。
   * 大きさの変わり方（Ctrl + ホイール、ウィンドウの大きさ、読み込み）によらず、動画の大きさを見て決める。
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

  private show(): void {
    const item = this.items[this.index];
    if (!this.stage || !this.caption || !item) return;
    this.stopVideo();
    this.stage.textContent = "";
    let media: HTMLImageElement | HTMLVideoElement;
    let shown: HTMLElement;
    if (item.kind === "video") {
      // 開いただけでは再生しない。最初のコマの上に ▶ を出し、押したら再生する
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
      // 再生を始めたあとのクリックは、標準の部品に任せる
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
      const img = this.doc.createElement("img");
      img.src = item.url;
      img.alt = item.name;
      img.draggable = false;
      media = img;
      shown = img;
    }
    media.className = "mind-sweeper-viewer-media";
    media.dataset.kind = item.kind;
    this.stage.appendChild(shown);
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
