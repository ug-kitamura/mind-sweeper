import { App, TFile } from "obsidian";
import type { HeadingFold } from "../editor/access";
import { OUTLINE_VIEW_TYPE } from "./outline";

/** How long after the last reason the folds are matched (ms). The outline rebuilds its list 10 ms after the file's cache changes. */
const MATCH_WAIT_MS = 100;
/** The class Obsidian puts on a folded item of a tree. */
const FOLDED_CLASS = "is-collapsed";

/** The map whose folds the outline follows. */
export interface FoldedMap {
  /** The file the map shows. */
  file(): TFile | null;
  /** Whether the map's pane is the one the outline follows. */
  isFront(): boolean;
  /** Every heading in document order. null when there is no map. */
  headings(): HeadingFold[] | null;
  /** Folds or unfolds the headings on these lines. */
  fold(changes: ReadonlyMap<number, boolean>): void;
}

// What is used of the outline view. None of it is public API, so every part is looked for before it is used.
type OutlineItem = {
  heading: { position: { start: { line: number } } };
  collapsible: boolean;
  collapsed: boolean;
  setCollapsed(folded: boolean, animate: boolean): unknown;
  vChildren?: { children?: unknown };
};

function isItem(value: unknown): value is OutlineItem {
  if (!value || typeof value !== "object") return false;
  const item = value as { heading?: { position?: { start?: { line?: unknown } } } } & Record<string, unknown>;
  return (
    typeof item.heading?.position?.start?.line === "number" &&
    typeof item.collapsible === "boolean" &&
    typeof item.collapsed === "boolean" &&
    typeof item.setCollapsed === "function"
  );
}

/** The items of an outline view in document order. null when the outline is not of the shape known here. */
function outlineItems(view: unknown): OutlineItem[] | null {
  const found: OutlineItem[] = [];
  const collect = (parent: unknown): boolean => {
    const kids = (parent as { vChildren?: { children?: unknown } } | undefined)?.vChildren?.children;
    if (!Array.isArray(kids)) return false;
    for (const kid of kids as unknown[]) {
      if (!isItem(kid)) return false;
      found.push(kid);
      // An item without a list of children is a leaf
      if (kid.vChildren !== undefined && !collect(kid)) return false;
    }
    return true;
  };
  return collect((view as { tree?: { root?: unknown } }).tree?.root) ? found : null;
}

const lineOf = (item: OutlineItem): number => item.heading.position.start.line;

/**
 * Keeps the folds of the headings the same on the map and in Obsidian's outline, for the headings the outline can fold (those
 * with a heading under them). The outline has no event for a fold and no public way to set one: its element is watched for
 * the class of a folded item, and its items are folded with their own method. When the outline is of another shape, nothing happens.
 */
export class OutlineFolds {
  private timer = 0;
  /** The fold last seen or set on each item of the outline. An item that differs from it was folded or unfolded by the user. */
  private seen = new WeakMap<object, boolean>();
  private observers = new Map<HTMLElement, MutationObserver>();

  constructor(
    private app: App,
    private map: FoldedMap,
  ) {}

  /** Matches the folds a little later, once for several reasons in a row. */
  schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.match(), MATCH_WAIT_MS);
  }

  stop(): void {
    window.clearTimeout(this.timer);
    this.watch([]);
  }

  private match(): void {
    try {
      if (!this.map.isFront()) {
        // Another pane is in front: what happens in the outline now is not for this map, and the map decides again when it comes back
        this.seen = new WeakMap();
        this.watch([]);
        return;
      }
      const leaves = this.app.workspace.getLeavesOfType(OUTLINE_VIEW_TYPE);
      this.watch(leaves.map((leaf) => leaf.view.containerEl));
      const file = this.map.file();
      for (const leaf of leaves) {
        if (!file || (leaf.view as unknown as { file?: unknown }).file !== file) continue;
        const items = outlineItems(leaf.view);
        if (items) this.matchItems(items);
      }
    } catch {
      // An outline of another shape. Nothing is folded
    }
  }

  private matchItems(items: OutlineItem[]): void {
    const before = this.map.headings();
    if (!this.agree(items, before)) return;
    // Outline to map: the items the user folded or unfolded since they were last seen
    const changes = new Map<number, boolean>();
    items.forEach((item, i) => {
      const was = this.seen.get(item);
      if (!item.collapsible || was === undefined || was === item.collapsed) return;
      if (before[i].hasChildren && before[i].folded !== item.collapsed) changes.set(lineOf(item), item.collapsed);
    });
    if (changes.size) this.map.fold(changes);
    const headings = changes.size ? this.map.headings() : before;
    if (!this.agree(items, headings)) return;
    // Map to outline: everything else follows the map
    items.forEach((item, i) => {
      if (!item.collapsible) return void this.seen.delete(item);
      const folded = headings[i].folded;
      if (item.collapsed !== folded) void item.setCollapsed(folded, false);
      this.seen.set(item, folded);
    });
  }

  /**
   * Whether the outline lists exactly the headings of the map, on the same lines. It lists the file as last saved, and the map
   * saves a little after a change; in between a line could point at another heading, so nothing is folded then.
   */
  private agree(items: OutlineItem[], headings: HeadingFold[] | null): headings is HeadingFold[] {
    return !!headings && items.length === headings.length && items.every((item, i) => lineOf(item) === headings[i].line);
  }

  /** Watches these elements (the outlines) for a fold or a rebuilt list, and no others. */
  private watch(elements: (HTMLElement | undefined)[]): void {
    for (const [el, observer] of this.observers) {
      if (elements.includes(el)) continue;
      observer.disconnect();
      this.observers.delete(el);
    }
    for (const el of elements) {
      if (!el || this.observers.has(el)) continue;
      // The window of the element, so that an outline in a pop-out window is watched too
      const Observer = (el.ownerDocument.defaultView ?? window).MutationObserver;
      const observer = new Observer((records) => {
        if (records.some(isFoldOrRebuild)) this.schedule();
      });
      observer.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
      this.observers.set(el, observer);
    }
  }
}

/** A change of the list, or of whether an element is folded. Other class changes (the gray mark, hovering) are not a reason. */
function isFoldOrRebuild(record: MutationRecord): boolean {
  if (record.type !== "attributes") return true;
  const was = (record.oldValue ?? "").split(/\s+/).includes(FOLDED_CLASS);
  return was !== (record.target as Element).classList.contains(FOLDED_CLASS);
}
