// サムネイル。ノードの文字の中の画像と動画を見つけ、サムネイルを描き、モーダルで開く。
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

/** 表と引用の中の、サムネイルを置く場所の目印（私用領域の文字で番号を挟む）。 */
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

  /** モーダルを閉じる（別のファイルを読み込むとき、片付けるとき）。フォーカスは動かさない。 */
  closeViewer(): void {
    this.viewer.close(false);
  }

  /** ノードの文字の中の、表示できる画像と動画。ルートと、コード・コメントは対象にしない。 */
  mediaOf(node: ReadonlyNode): { rest: string; items: MediaItem[] } {
    if (!node.parent || isVerbatim(node)) return { rest: node.text, items: [] };
    const items: MediaItem[] = [];
    if (isMultiline(node)) {
      // 表と引用は、埋め込みを書いた場所に目印を置き、外側が描いたあとでサムネイルに差し替える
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
    // 見つからないファイルは、埋め込みとして扱わず、文字のまま描く
    const refs = findMedia(rest).filter((ref) => {
      const url = this.to.resources.resolveMedia(ref.link);
      if (url) items.push({ url, kind: ref.kind, name: mediaName(ref.link) });
      return !!url;
    });
    return { rest: stripMedia(rest, refs), items };
  }

  /** サムネイルを描く。動画と gif は動かさず、▶ を重ねる。 */
  draw(el: HTMLElement, items: MediaItem[]): void {
    el.textContent = "";
    items.forEach((item, i) => el.appendChild(this.makeThumb(item, i)));
  }

  /** 表と引用の中の目印を、サムネイルに差し替える。 */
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
      // 最初のコマを見せる
      video.src = item.url + (item.url.includes("#") ? "" : "#t=0.1");
      thumb.appendChild(video);
    } else {
      const img = doc.createElement("img");
      img.alt = item.name;
      img.draggable = false;
      if (item.kind === "motion") {
        // gif は、読み込んだら 1 コマ目をキャンバスに写して、動かないサムネイルにする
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

  /** マップ全体の画像と動画。文書の順（折りたたみの中も含む）。 */
  private allMedia(): ViewerItem[] {
    const all: ViewerItem[] = [];
    walk(this.stage.editor.root, (n) => {
      for (const item of this.mediaOf(n).items) all.push({ ...item, nodeId: n.id });
    });
    return all;
  }

  /** ノードの index 番目の画像や動画を、モーダルで開く。 */
  openViewer(node: ReadonlyNode, index = 0): void {
    this.stage.editor.settleInput("openViewer");
    const all = this.allMedia();
    const first = all.findIndex((item) => item.nodeId === node.id);
    if (first < 0) return;
    this.viewer.open(all, first + index);
  }
}
