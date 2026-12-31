// The stage: the map's root element and the tables every part uses (node elements, positions).
// It is not a part (src/ui/parts/), so parts can read it. No rules that change state live here.
import type { Placed } from "../domain/layout";
import type { NodeKind, ReadonlyNode } from "../domain/tree";
import type { EditorReader } from "../editor/access";
import type { MapOptions } from "./ports/host";
import type { DeviceProfile } from "./rules/device";

/** The elements of one node on screen, and a record of what is drawn in them. */
export interface NodeView {
  el: HTMLElement;
  labelEl: HTMLElement;
  /** The checkbox of a task item. */
  checkEl: HTMLElement;
  /** The line drawing of the leading icon. */
  iconEl: HTMLElement;
  /** The element the text is drawn in. For code, quotes and tables it holds the content rendered as Markdown. */
  titleEl: HTMLElement;
  /** The element that lines up the image and video thumbnails. */
  mediaEl: HTMLElement;
  foldEl: HTMLElement;
  text: string | null;
  kind: NodeKind | null;
  label: string | null;
  /** The state drawn in the checkbox. null if not drawn. */
  check: boolean | null;
  /** The icon whose drawing is shown. null if not drawn. */
  icon: string | null;
  dispose: (() => void) | null;
  x: number;
  y: number;
  w: number;
  h: number;
  placed: boolean;
  /** Where the element was last put. It is behind x and y while the node is not drawn (`writePlace`). NaN before the first time. */
  writtenX: number;
  writtenY: number;
  /** Not drawn, because it is far outside the pane of a large map (parts/drawn-area.ts). Its w and h are then the ones measured last. */
  outside: boolean;
  /** Its content is new or changed: it is drawn until the layout has measured it. */
  unmeasured: boolean;
  /** How many Markdown renderings into it are in progress. */
  rendering: number;
  /** It shows thumbnails. */
  hasMedia: boolean;
}

/** The duration of position and view animations. */
export const ANIMATION_MS = 180;

/**
 * Nodes with no underline, whose branch connects at the middle of the left and right sides: the boxed root and headings, and the rule, which is itself a line.
 */
export function isBoxed(node: ReadonlyNode): boolean {
  return !node.parent || node.kind === "heading" || node.kind === "rule";
}

/** Puts the element of a node at its place, unless it is there already. */
export function writePlace(view: NodeView): void {
  if (view.x === view.writtenX && view.y === view.writtenY) return;
  view.writtenX = view.x;
  view.writtenY = view.y;
  view.el.style.transform = `translate(${view.x}px, ${view.y}px)`;
}

export class Stage {
  readonly root: HTMLElement;
  readonly world: HTMLElement;
  readonly svg: SVGSVGElement;
  /** The nodes on screen (id → elements). Only the node-renderer part adds and removes them. */
  readonly views = new Map<number, NodeView>();
  /** The positions decided by the layout (id → position). Only the layout part replaces them. */
  pos = new Map<number, Placed>();
  /** Whether it has been torn down (closed). */
  destroyed = false;
  private cleanups: (() => void)[] = [];

  constructor(
    container: HTMLElement,
    /** The state of the open note, to read. Parts change it through the commands part (parts/commands.ts), and what is typed through `InputSession`. */
    readonly editor: EditorReader,
    public options: MapOptions,
    /** What is particular to the device it runs on. Parts read the entry they need; none asks for the kind of device. */
    readonly profile: DeviceProfile,
  ) {
    this.root = container.createDiv("mind-sweeper-root is-loading");
    this.root.classList.add(...profile.rootClasses);
    this.root.tabIndex = 0;
    this.world = this.root.createDiv("mind-sweeper-world");
    this.svg = this.world.createSvg("svg", "mind-sweeper-edges");
  }

  get win(): Window & typeof window {
    return this.root.ownerDocument.defaultView ?? window;
  }

  now(): number {
    return this.win.performance.now();
  }

  /** Adds a listener to the root element. They are all removed on teardown. */
  listen<K extends keyof HTMLElementEventMap>(
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    this.root.addEventListener(type, fn, opts);
    this.cleanups.push(() => this.root.removeEventListener(type, fn, opts));
  }

  /** Calls fn each time the map was moved to another window, once it is shown there. */
  onMoved(fn: () => void): void {
    this.cleanups.push(this.root.onWindowMigrated(fn));
  }

  /** Removes the listeners added. */
  unlisten(): void {
    for (const fn of this.cleanups) fn();
  }

  /** The frames of the nodes on screen. A node that is not drawn is far outside the pane, so it lies under nothing that is on the map. */
  *frames(): Iterable<readonly [number, DOMRect]> {
    for (const [id, view] of this.views) if (!view.outside) yield [id, view.el.getBoundingClientRect()];
  }

  /** The node containing the element an event arrived at. null if it is not on a node. */
  nodeFrom(target: EventTarget | null): ReadonlyNode | null {
    const el = (target as HTMLElement | null)?.closest?.<HTMLElement>(".mind-sweeper-node");
    return el ? (this.editor.node(Number(el.dataset.id)) ?? null) : null;
  }
}
