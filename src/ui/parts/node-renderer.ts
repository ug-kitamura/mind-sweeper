// ノードの要素。木に合わせて、要素を作る・直す・外す。選択の印を付ける。
import { splitIcon } from "../../domain/icons";
import { autolink, mapProseLines } from "../../domain/links";
import { COMMENT_MARK, markComments } from "../../domain/comments";
import { visibleKids } from "../../domain/navigation";
import { ReadonlyNode, isBlock, isMultiline, levelOf } from "../../domain/tree";
import { lineIcon, setSvg } from "../icon-svg";
import type { EdgesPort, InputPort, LayoutPort, MarkdownPort, NodesPort, ThumbsPort, Translate } from "../ports";
import type { Stage } from "../stage";

type Needs = {
  layout: Pick<LayoutPort, "schedule">;
  edges: Pick<EdgesPort, "remove">;
  thumbs: Pick<ThumbsPort, "mediaOf" | "draw" | "placeIn">;
  input: Pick<InputPort, "editing">;
  markdown: MarkdownPort;
  t: Translate;
};

/** これらを含まないタイトルは Markdown の描画を通さず、そのまま文字として表示する。 */
const MARKDOWN_CHARS = /[*_`[\]<>~=$\\!|^#&%]|:\/\/|mailto:/i;

/** チェックの四角（lucide の square と square-check の形）。色は CSS で付ける。 */
const CHECK_SVG =
  '<svg class="mind-sweeper-check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/>' +
  '<path class="mind-sweeper-check-mark" d="m8 12 3 3 5-6"/></svg>';

/** バレットの丸。CSS の角丸の四角は、大きさが画素の端数になると楕円になるので、SVG の円で描く。 */
const DOT_SVG = '<svg class="mind-sweeper-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5"/></svg>';

/** 縦に長いコード・引用・表の開閉の印（下向きの山形。開いているときは CSS で上向きにする）。 */
const MORE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
  'stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

export class NodeRenderer implements NodesPort {
  /** 全体を見せている、縦に長いコード・引用・表。開いている間だけ覚える。 */
  private expanded = new Set<number>();
  /** エクスポートの絵を作っている間。選択の見た目を外す。 */
  private exporting = false;
  pending = 0;
  private nodeObserver: ResizeObserver;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.nodeObserver = new stage.win.ResizeObserver(() => this.to.layout.schedule());
    this.applyOptions();
  }

  destroy(): void {
    this.nodeObserver.disconnect();
  }

  /** 設定（ノードの幅、コード・引用・表の最大の高さ）を、CSS の変数に写す。 */
  applyOptions(): void {
    // em はノードの文字の大きさが基準になる。全角 1 文字が 1em
    this.stage.root.style.setProperty("--mind-sweeper-node-max-width", this.stage.options.nodeMaxChars + "em");
    this.stage.root.style.setProperty(
      "--mind-sweeper-body-max-height",
      this.stage.options.bodyMaxHeight > 0 ? this.stage.options.bodyMaxHeight + "px" : "none",
    );
  }

  setExporting(on: boolean): void {
    this.exporting = on;
  }

  expand(id: number): void {
    this.expanded.add(id);
  }

  toggleExpanded(id: number): void {
    if (!this.expanded.delete(id)) this.expanded.add(id);
  }

  /** 縦に長いコード・引用・表（最大の高さを超える物）かどうか。 */
  isLong(node: ReadonlyNode): boolean {
    return isMultiline(node) && this.stage.views.get(node.id)?.el.classList.contains("is-long") === true;
  }

  /** 開いているか。子のあるノードは折りたたんでいないとき、縦に長いコード・引用・表は全体を見せているとき。 */
  isOpen(node: ReadonlyNode): boolean {
    if (node.children.length) return !node.collapsed;
    return this.isLong(node) && this.expanded.has(node.id);
  }

  /** 表示すべきノードと要素をそろえる。見えなくなったノードの要素は外す。 */
  syncAll(): void {
    const visible = new Set<number>();
    const visit = (node: ReadonlyNode, depth: number) => {
      visible.add(node.id);
      this.sync(node, depth);
      for (const c of visibleKids(node)) visit(c, depth + 1);
    };
    visit(this.stage.editor.root, 0);
    for (const id of [...this.stage.views.keys()]) if (!visible.has(id)) this.remove(id);
  }

  /** 選択が置き換わったあと、ノードの印を合わせる。before は、その前に選んでいたノード。 */
  paintSelection(before: readonly number[]): void {
    const primary = this.stage.editor.selectedId;
    const ids = this.stage.editor.picked.length ? this.stage.editor.picked : [primary];
    const now = new Set(ids);
    for (const id of before) {
      if (!now.has(id)) this.stage.views.get(id)?.el.classList.remove("is-selected", "is-picked");
    }
    for (const id of ids) {
      const el = this.stage.views.get(id)?.el;
      el?.classList.toggle("is-selected", id === primary);
      el?.classList.toggle("is-picked", id !== primary);
    }
  }

  sync(node: ReadonlyNode, depth: number): void {
    let view = this.stage.views.get(node.id);
    if (!view) {
      const doc = this.stage.root.ownerDocument;
      const el = doc.createElement("div");
      el.dataset.id = String(node.id);
      const labelEl = doc.createElement("div");
      labelEl.className = "mind-sweeper-label";
      const checkEl = doc.createElement("div");
      checkEl.className = "mind-sweeper-check";
      const iconEl = doc.createElement("div");
      iconEl.className = "mind-sweeper-icon";
      const titleEl = doc.createElement("div");
      titleEl.dataset.placeholder = this.to.t("untitled");
      const mediaEl = doc.createElement("div");
      mediaEl.className = "mind-sweeper-media";
      const foldEl = doc.createElement("div");
      foldEl.className = "mind-sweeper-fold";
      // 縦に長いコード・引用・表の、下の中央に出す開閉の印
      const moreEl = doc.createElement("div");
      moreEl.className = "mind-sweeper-more";
      setSvg(moreEl, MORE_SVG);
      el.append(labelEl, checkEl, iconEl, titleEl, mediaEl, foldEl, moreEl);
      this.stage.world.appendChild(el);
      this.nodeObserver.observe(el);
      view = {
        el, labelEl, checkEl, iconEl, titleEl, mediaEl, foldEl, text: null, kind: null, label: null, check: null, icon: null,
        dispose: null,
        x: 0, y: 0, w: 0, h: 0, placed: false,
      };
      this.stage.views.set(node.id, view);
    }
    const { el } = view;
    const editing = this.to.input.editing?.id === node.id ? this.to.input.editing.kind : null;
    const block = isMultiline(node);
    const rule = node.kind === "rule";
    el.className =
      `mind-sweeper-node mind-sweeper-kind-${node.kind}` +
      (depth === 0 ? " mind-sweeper-root-node" : "") +
      (node.checked ? " is-checked" : "") +
      (this.exporting ? "" : node.id === this.stage.editor.selectedId ? " is-selected" : this.stage.editor.picked.includes(node.id) ? " is-picked" : "") +
      (node.children.some((c) => !c.hidden) ? " has-children" : "") +
      (node.collapsed ? " is-collapsed" : "") +
      (block && this.expanded.has(node.id) ? " is-expanded" : "") +
      (el.classList.contains("is-long") ? " is-long" : "") +
      (editing ? " is-editing" : "") +
      (editing === "block" ? " is-editing-block" : "") +
      (el.classList.contains("is-dragging") ? " is-dragging" : "") +
      (el.classList.contains("mind-sweeper-drop-child") ? " mind-sweeper-drop-child" : "") +
      (el.classList.contains("mind-sweeper-drop-before") ? " mind-sweeper-drop-before" : "");
    el.dataset.kind = node.parent ? node.kind : "root";
    // 見出しの # の数。見た目は変えないが、外から（テーマや CSS スニペット）見分けられるようにしておく
    if (node.parent && node.kind === "heading") el.dataset.level = String(levelOf(node));
    else delete el.dataset.level;

    // 種類のラベルはバレットと番号だけ。番号は実際の数字を出す。バレットの丸は SVG の円。
    // チェックつきのバレットは四角だけにする。見出しはラベルを付けず、枠で囲む
    const label = !node.parent
      ? ""
      : node.kind === "ordered"
        ? String(node.number) + node.marker
        : node.kind === "bullet" && node.checked === null
          ? "bullet"
          : "";
    if (view.label !== label) {
      view.label = label;
      view.labelEl.dataset.label = label;
      if (label === "bullet") setSvg(view.labelEl, DOT_SVG);
      else view.labelEl.textContent = node.kind === "ordered" ? label : "";
    }

    const check = node.parent ? node.checked : null;
    if (view.check !== check) {
      view.check = check;
      view.checkEl.classList.toggle("is-on", check === true);
      if (check === null) view.checkEl.textContent = "";
      else if (!view.checkEl.firstChild) setSvg(view.checkEl, CHECK_SVG);
    }

    // 行頭のアイコン（絵文字）は、線画で見せて、文字からは除く。編集中は CSS で隠す
    const split = node.parent && !isBlock(node) ? splitIcon(node.text) : { icon: null, rest: node.text };
    const icon = split.icon?.id ?? null;
    if (view.icon !== icon) {
      view.icon = icon;
      view.iconEl.dataset.icon = icon ?? "";
      setSvg(view.iconEl, split.icon ? lineIcon(split.icon.svg) : "");
    }

    if (editing !== "title" && (view.text !== node.text || view.kind !== node.kind)) {
      view.dispose?.();
      view.dispose = null;
      view.text = node.text;
      view.kind = node.kind;
      view.titleEl.textContent = "";
      // 画像と動画の埋め込みは、文字から除いて、後ろにサムネイルで見せる
      const media = this.to.thumbs.mediaOf(node);
      this.to.thumbs.draw(view.mediaEl, block ? [] : media.items);
      // コメントは、描くと消えてしまうので、文字のまま薄く見せる
      const comment = node.kind === "comment";
      view.titleEl.className =
        (block ? (comment ? "mind-sweeper-block" : "mind-sweeper-block markdown-rendered") : "mind-sweeper-title") +
        (comment ? " is-comment" : "") +
        (rule ? " mind-sweeper-rule" : "");
      const titleEl = view.titleEl;
      // 文の途中のコメントは、目印に置き換えて描き、描いたあとで薄い色の文字に差し替える
      const comments: string[] = [];
      const finish = () => {
        if (block && media.items.length) this.to.thumbs.placeIn(titleEl, media.items);
        if (comments.length) this.placeComments(titleEl, comments);
      };
      if (rule) {
        // 区切り線は、文字を出さず、1 本の線として見せる（CSS）。書いた記号は、編集のときに見える
        titleEl.textContent = "";
      } else if (comment) {
        titleEl.textContent = media.rest;
      } else if (block) {
        // 表と引用は、裸のアドレスをリンクにし、埋め込みの目印をサムネイルに差し替える。コードはそのまま
        const shown =
          node.kind === "code" ? node.text : mapProseLines(media.rest, (line) => autolink(markComments(line, comments)));
        view.dispose = this.render(shown, titleEl, media.items.length || comments.length ? finish : undefined);
      } else {
        const shown = markComments(media.rest, comments);
        if (MARKDOWN_CHARS.test(shown)) {
          // 見出しとして描画することで、行内の書式だけが解釈される。裸のアドレスは、表示だけリンクにする
          view.dispose = this.render("# " + autolink(shown), titleEl, comments.length ? finish : undefined);
        } else {
          titleEl.textContent = shown;
          finish();
        }
      }
    }
  }

  /** 描いた文字の中の、コメントの目印を、薄い色の文字（書いたとおりのコメント）に差し替える。 */
  private placeComments(el: HTMLElement, comments: readonly string[]): void {
    const doc = this.stage.root.ownerDocument;
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if ((n.nodeValue ?? "").includes("\uE002")) texts.push(n as Text);
    }
    for (const text of texts) {
      const value = text.nodeValue ?? "";
      const parts = doc.createDocumentFragment();
      let at = 0;
      for (const m of value.matchAll(COMMENT_MARK)) {
        const span = doc.createElement("span");
        span.className = "mind-sweeper-comment";
        span.textContent = comments[Number(m[1])] ?? "";
        parts.append(value.slice(at, m.index), span);
        at = m.index + m[0].length;
      }
      parts.append(value.slice(at));
      text.replaceWith(parts);
    }
  }

  /** Markdown を el に描く。after は、描き終わったあとの仕上げ（描き直しや後始末のあとには呼ばない）。 */
  private render(markdown: string, el: HTMLElement, after?: () => void): () => void {
    this.pending++;
    const { done, dispose } = this.to.markdown.renderMarkdown(markdown, el);
    let live = true;
    const settle = () => {
      this.pending--;
      if (live) after?.();
      this.to.layout.schedule();
    };
    done.then(settle, settle);
    return () => {
      live = false;
      dispose();
    };
  }

  remove(id: number): void {
    const view = this.stage.views.get(id);
    if (!view) return;
    view.dispose?.();
    this.nodeObserver.unobserve(view.el);
    view.el.remove();
    this.stage.views.delete(id);
    this.to.edges.remove(id);
  }

  removeAll(): void {
    for (const id of [...this.stage.views.keys()]) this.remove(id);
  }
}
