// Thumbnails: finds the images and videos in a node's text, draws thumbnails and opens them in the viewer.
import { splitIcon } from "../../domain/icons";
import { mapProseLines } from "../../domain/links";
import { findMedia, mediaName, stripMedia } from "../../domain/media";
import { ReadonlyNode, isMultiline, isVerbatim, walk } from "../../domain/tree";
import { TOOL_SVG, lineIcon, setSvg } from "../icon-svg";
import type { CommandsPort, InputPort, MediaItem, ResourcePort, ThumbsPort, Translate } from "../ports";
import type { Stage } from "../stage";
import { MediaViewer, ViewerItem } from "../viewer";

type Needs = {
  commands: Pick<CommandsPort, "jumpTo">;
  input: Pick<InputPort, "focus">;
  resources: ResourcePort;
  t: Translate;
};

/** The placeholder for where a thumbnail goes inside tables and quotes (a number between private-use characters). */
const THUMB_MARK = /\uE000(\d+)\uE001/g;

export class NodeMedia implements ThumbsPort {
  private viewer: MediaViewer;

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
          items.push({ url, kind: ref.kind, name: mediaName(ref.link) });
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
      if (url) items.push({ url, kind: ref.kind, name: mediaName(ref.link) });
      return !!url;
    });
    return { rest: stripMedia(rest, refs), items };
  }

  /** Draws a thumbnail. Videos and gifs do not play; a ▶ is laid over them. */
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
    if (item.kind === "video") {
      const video = doc.createElement("video");
      video.muted = true;
      video.preload = "metadata";
      video.playsInline = true;
      // Show the first frame
      video.src = item.url + (item.url.includes("#") ? "" : "#t=0.1");
      thumb.appendChild(video);
    } else {
      const img = doc.createElement("img");
      img.alt = item.name;
      img.draggable = false;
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
      img.src = item.url;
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
    this.stage.editor.settleInput("openViewer");
    const all = this.allMedia();
    const first = all.findIndex((item) => item.nodeId === node.id);
    if (first < 0) return;
    this.viewer.open(all, first + index);
  }
}
