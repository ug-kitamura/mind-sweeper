// Node elements: creates, updates and removes elements to match the tree, and marks the selection.
import { splitIcon } from "../../domain/icons";
import { autolink, embedsToLinks, mapProseLines } from "../../domain/links";
import { COMMENT_MARK, markComments } from "../../domain/comments";
import { visibleKids } from "../../domain/navigation";
import { ReadonlyNode, isBlock, isMultiline, levelOf } from "../../domain/tree";
import type { MarkdownPort } from "../ports/host";
import type { DrawnPort, EdgesPort, InputPort, LayoutPort, NodesPort, ThumbsPort } from "../ports/parts";
import { MANY_NODES } from "../rules/camera";
import type { Translate } from "../rules/i18n";
import type { NodeView, Stage } from "../stage";
import { lineIcon, setSvg } from "../widgets/icon-svg";

type Needs = {
  layout: Pick<LayoutPort, "schedule">;
  edges: Pick<EdgesPort, "remove">;
  drawn: Pick<DrawnPort, "draw">;
  thumbs: Pick<ThumbsPort, "mediaOf" | "draw" | "placeIn">;
  input: Pick<InputPort, "editing">;
  markdown: MarkdownPort;
  t: Translate;
};

/** A title containing none of these skips Markdown rendering and is shown as plain text. */
const MARKDOWN_CHARS = /[*_`[\]<>~=$\\!|^#&%]|:\/\/|mailto:/i;

/** The checkbox (the shapes of lucide's square and square-check). Colors are set in CSS. */
const CHECK_SVG =
  '<svg class="mind-sweeper-check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/>' +
  '<path class="mind-sweeper-check-mark" d="m8 12 3 3 5-6"/></svg>';

/** The bullet dot. A CSS rounded square turns into an ellipse at fractional pixel sizes, so it is drawn as an SVG circle. */
const DOT_SVG = '<svg class="mind-sweeper-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5"/></svg>';

/** The expand mark of tall code, quotes and tables (a downward chevron; CSS turns it upward when expanded). */
const MORE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
  'stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

/** How far the observed size of a node may be from the measured one (px): a little more than a 64th, the step in which the browser cuts sizes. */
const SIZE_TOLERANCE = 0.02;

/** Whether a size read from the page is another one than the one measured last. */
const differs = (view: NodeView, w: number, h: number): boolean => Math.abs(w - view.w) > SIZE_TOLERANCE || Math.abs(h - view.h) > SIZE_TOLERANCE;

export class NodeRenderer implements NodesPort {
  /** The tall code, quotes and tables shown in full. Remembered only while open. */
  private expanded = new Set<number>();
  /** While the export picture is being made. Removes the look of the selection. */
  private exporting = false;
  pending = 0;
  private nodeObserver: ResizeObserver;
  /** A drawn node of a large map had another size than measured, for no known reason, since every node was last to be measured. */
  private strayed = false;
  /** The settings that the sizes of the nodes were measured with. */
  private sizedBy = "";
  /** Whether the nodes were last synced for a presentation, which hides the comments inside a line. */
  private presenting = false;

  constructor(
    private stage: Stage,
    private to: Needs,
  ) {
    this.nodeObserver = new stage.win.ResizeObserver((entries) => {
      // Every entry is looked at, also after one that asks for a layout
      if (entries.filter((entry) => this.resized(entry)).length) this.to.layout.schedule();
    });
    this.applyOptions();
  }

  destroy(): void {
    this.nodeObserver.disconnect();
  }

  /**
   * Whether an observed change of size asks for a layout. On a large map a node also reports when it is hidden (as empty) and drawn again;
   * then only a size other than the measured one does: what changed the size without being reported (a font that loads late) may have done so while it was not drawn.
   */
  private resized(entry: ResizeObserverEntry): boolean {
    if (this.stage.views.size <= MANY_NODES) return true;
    const id = Number((entry.target as HTMLElement).dataset.id);
    const view = this.stage.views.get(id);
    const size = entry.borderBoxSize[0];
    if (!view || view.outside || !size) return false;
    const { inlineSize: w, blockSize: h } = size;
    if (!w && !h) return false;
    if (!differs(view, w, h)) return false;
    // Typing, a rendering or a picture that loads explains it for this node alone. Anything else can have changed others too, also the ones that are not drawn
    if (!view.rendering && !view.unmeasured && !view.hasMedia && this.to.input.editing?.id !== id) this.strayed = true;
    return true;
  }

  /**
   * After a style change: whether a drawn node has another size on the page than the one measured last. All are read and nothing is
   * written, so the page is laid out at most once. True too when such a difference was found before the change was reported, because
   * the nodes that are drawn have been measured since.
   */
  sizesDiffer(scale: number): boolean {
    if (this.strayed) return true;
    for (const view of this.stage.views.values()) {
      if (view.outside || view.unmeasured) continue;
      const rect = view.el.getBoundingClientRect();
      if (differs(view, rect.width / scale, rect.height / scale)) return true;
    }
    return false;
  }

  /** Copies the settings (node width, maximum height of code, quotes and tables) to CSS variables. */
  applyOptions(): void {
    // em is relative to the node's font size. One full-width character is 1em
    this.stage.root.style.setProperty("--mind-sweeper-node-max-width", this.stage.options.nodeMaxChars + "em");
    this.stage.root.style.setProperty(
      "--mind-sweeper-body-max-height",
      this.stage.options.bodyMaxHeight > 0 ? this.stage.options.bodyMaxHeight + "px" : "none",
    );
    const sizedBy = `${this.stage.options.nodeMaxChars}|${this.stage.options.bodyMaxHeight}`;
    if (sizedBy !== this.sizedBy) this.measureAll();
    this.sizedBy = sizedBy;
  }

  /** Every node may have another size now: the next layout measures them all, also the ones that are not drawn. */
  measureAll(): void {
    this.strayed = false;
    for (const view of this.stage.views.values()) view.unmeasured = true;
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

  /** Whether it is tall code, a tall quote or a tall table (exceeding the maximum height). */
  isLong(node: ReadonlyNode): boolean {
    return isMultiline(node) && this.stage.views.get(node.id)?.el.classList.contains("is-long") === true;
  }

  /** Whether it is open: for a node with children, not folded; for tall code, quotes and tables, shown in full. */
  isOpen(node: ReadonlyNode): boolean {
    if (node.children.length) return !node.collapsed;
    return this.isLong(node) && this.expanded.has(node.id);
  }

  /** Syncs the elements with the nodes to show. Elements of nodes no longer visible are removed. */
  syncAll(): void {
    const visible = new Set<number>();
    const visit = (node: ReadonlyNode, depth: number) => {
      visible.add(node.id);
      this.sync(node, depth);
      for (const c of visibleKids(node)) visit(c, depth + 1);
    };
    visit(this.stage.editor.root, 0);
    for (const id of [...this.stage.views.keys()]) if (!visible.has(id)) this.remove(id);
    if (this.presenting === this.stage.editor.readOnly) return;
    // The comments inside a line come or go (styles.css), and with them the size of the node
    this.presenting = this.stage.editor.readOnly;
    for (const el of Array.from(this.stage.world.querySelectorAll(".mind-sweeper-comment"))) {
      const view = this.stage.views.get(this.stage.nodeFrom(el)?.id ?? -1);
      if (view) view.unmeasured = true;
    }
  }

  /** Syncs the node marks after the selection was replaced. before is the node selected before. */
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
    // An input field or a menu may be opened on it before the next layout
    this.to.drawn.draw(primary);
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
      // The expand mark shown at the bottom center of tall code, quotes and tables
      const moreEl = doc.createElement("div");
      moreEl.className = "mind-sweeper-more";
      setSvg(moreEl, MORE_SVG);
      el.append(labelEl, checkEl, iconEl, titleEl, mediaEl, foldEl, moreEl);
      this.stage.world.appendChild(el);
      this.nodeObserver.observe(el);
      view = {
        el, labelEl, checkEl, iconEl, titleEl, mediaEl, foldEl, text: null, kind: null, label: null, check: null, icon: null,
        dispose: null,
        x: 0, y: 0, w: 0, h: 0, placed: false, writtenX: NaN, writtenY: NaN,
        outside: false, unmeasured: true, rendering: 0, hasMedia: false,
      };
      this.stage.views.set(node.id, view);
    }
    const { el } = view;
    const editing = this.to.input.editing?.id === node.id ? this.to.input.editing.kind : null;
    const block = isMultiline(node);
    const rule = node.kind === "rule";
    const className =
      `mind-sweeper-node mind-sweeper-kind-${node.kind}` +
      (depth === 0 ? " mind-sweeper-root-node" : "") +
      (node.checked ? " is-checked" : "") +
      (this.exporting ? "" : node.id === this.stage.editor.selectedId ? " is-selected" : this.stage.editor.picked.includes(node.id) ? " is-picked" : "") +
      (node.children.some((c) => !c.hidden) ? " has-children" : "") +
      (node.collapsed ? " is-collapsed" : "") +
      (block && this.expanded.has(node.id) ? " is-expanded" : "") +
      // Not placed by the layout yet. While the layout waits for rendering it is not shown (it would sit at the root's place)
      (view.placed ? "" : " is-unplaced") +
      (el.classList.contains("is-long") ? " is-long" : "") +
      (editing ? " is-editing" : "") +
      (editing === "block" ? " is-editing-block" : "") +
      (el.classList.contains("is-dragging") ? " is-dragging" : "") +
      (el.classList.contains("mind-sweeper-drop-child") ? " mind-sweeper-drop-child" : "") +
      (el.classList.contains("mind-sweeper-drop-before") ? " mind-sweeper-drop-before" : "") +
      (view.outside ? " is-outside" : "");
    if (el.className !== className) {
      el.className = className;
      // Which classes change the size of a node is up to CSS (also a theme's), so it is measured again after any of them
      view.unmeasured = true;
    }
    el.dataset.kind = node.parent ? node.kind : "root";
    // The number of # of the heading. It does not change the look, but lets the outside (themes, CSS snippets) tell them apart
    const level = node.parent && node.kind === "heading" ? String(levelOf(node)) : undefined;
    if (el.dataset.level !== level) {
      if (level === undefined) delete el.dataset.level;
      else el.dataset.level = level;
      view.unmeasured = true;
    }

    // Only bullets and numbered items get a kind label. Numbered items show the actual number. The bullet dot is an SVG circle.
    // A task item shows only the checkbox. Headings get no label and are boxed
    const label = !node.parent
      ? ""
      : node.kind === "ordered"
        ? String(node.number) + node.marker
        : node.kind === "bullet" && node.checked === null
          ? "bullet"
          : "";
    if (view.label !== label) {
      view.label = label;
      view.unmeasured = true;
      view.labelEl.dataset.label = label;
      if (label === "bullet") setSvg(view.labelEl, DOT_SVG);
      else view.labelEl.textContent = node.kind === "ordered" ? label : "";
    }

    const check = node.parent ? node.checked : null;
    if (view.check !== check) {
      view.check = check;
      view.unmeasured = true;
      view.checkEl.classList.toggle("is-on", check === true);
      if (check === null) view.checkEl.textContent = "";
      else if (!view.checkEl.firstChild) setSvg(view.checkEl, CHECK_SVG);
    }

    // The leading icon (emoji) is shown as a line drawing and removed from the text. CSS hides it while editing
    const split = node.parent && !isBlock(node) ? splitIcon(node.text) : { icon: null, rest: node.text };
    const icon = split.icon?.id ?? null;
    if (view.icon !== icon) {
      view.icon = icon;
      view.unmeasured = true;
      view.iconEl.dataset.icon = icon ?? "";
      setSvg(view.iconEl, split.icon ? lineIcon(split.icon.svg) : "");
    }

    if (editing !== "title" && (view.text !== node.text || view.kind !== node.kind)) {
      view.dispose?.();
      view.dispose = null;
      view.text = node.text;
      view.kind = node.kind;
      view.unmeasured = true;
      view.titleEl.textContent = "";
      // Image and video embeds are removed from the text and shown after it as thumbnails
      const media = this.to.thumbs.mediaOf(node);
      view.hasMedia = media.items.length > 0;
      this.to.thumbs.draw(view.mediaEl, block ? [] : media.items);
      // A comment would disappear if rendered, so it is shown dimmed as plain text
      const comment = node.kind === "comment";
      view.titleEl.className =
        (block ? (comment ? "mind-sweeper-block" : "mind-sweeper-block markdown-rendered") : "mind-sweeper-title") +
        (comment ? " is-comment" : "") +
        (rule ? " mind-sweeper-rule" : "");
      const titleEl = view.titleEl;
      // A comment inside a line is rendered as a placeholder and swapped for dimmed text after rendering
      const comments: string[] = [];
      const finish = () => {
        if (block && media.items.length) this.to.thumbs.placeIn(titleEl, media.items);
        if (comments.length) this.placeComments(titleEl, comments);
      };
      if (rule) {
        // A rule shows no text and appears as one line (CSS). The marker written is visible when editing
        titleEl.textContent = "";
      } else if (comment) {
        titleEl.textContent = media.rest;
      } else if (block) {
        // In tables and quotes, bare addresses and embeds of other files become links, and embed placeholders are swapped for thumbnails. Code is left as it is
        const shown =
          node.kind === "code" ? node.text : mapProseLines(media.rest, (line) => autolink(embedsToLinks(markComments(line, comments))));
        view.dispose = this.render(shown, view, media.items.length || comments.length ? finish : undefined);
      } else {
        const shown = markComments(media.rest, comments);
        if (MARKDOWN_CHARS.test(shown)) {
          // Rendering it as a heading makes only inline formatting apply. Bare addresses and embeds of other files become links for display only
          view.dispose = this.render("# " + autolink(embedsToLinks(shown)), view, comments.length ? finish : undefined);
        } else {
          titleEl.textContent = shown;
          finish();
        }
      }
    }
  }

  /** Swaps the comment placeholders in the rendered text for dimmed text (the comment as written). */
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

  /** Renders Markdown into the title of a node. after is the finishing step once rendering is done (not called after a re-render or teardown). */
  private render(markdown: string, view: NodeView, after?: () => void): () => void {
    this.pending++;
    view.rendering++;
    const { done, dispose } = this.to.markdown.renderMarkdown(markdown, view.titleEl);
    let live = true;
    const settle = () => {
      this.pending--;
      view.rendering--;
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
