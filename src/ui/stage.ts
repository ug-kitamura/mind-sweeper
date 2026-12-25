// 土台。マップの根の要素と、どの部品も使う表（ノードの要素、位置）。
// 部品（src/ui/parts/）ではないので、部品から読める。状態を変える決まりは、ここには置かない。
import type { Placed } from "../domain/layout";
import type { NodeKind, ReadonlyNode } from "../domain/tree";
import type { Editor } from "../editor/editor";
import { SVG_NS } from "./dom";
import type { MapOptions } from "./ports";

/** 画面に出しているノード 1 つ分の要素と、描いてある中身の覚え。 */
export interface NodeView {
  el: HTMLElement;
  labelEl: HTMLElement;
  /** チェックつきの項目の四角。 */
  checkEl: HTMLElement;
  /** 行頭のアイコンの線画。 */
  iconEl: HTMLElement;
  /** 文字を描く要素。コード・引用・表では Markdown として描いた中身が入る。 */
  titleEl: HTMLElement;
  /** 画像と動画のサムネイルを並べる要素。 */
  mediaEl: HTMLElement;
  foldEl: HTMLElement;
  text: string | null;
  kind: NodeKind | null;
  label: string | null;
  /** 四角に描いてある状態。描いていなければ null。 */
  check: boolean | null;
  /** 線画を描いてあるアイコン。描いていなければ null。 */
  icon: string | null;
  dispose: (() => void) | null;
  x: number;
  y: number;
  w: number;
  h: number;
  placed: boolean;
}

/** 位置と表示位置の動きの長さ。 */
export const ANIMATION_MS = 180;

/**
 * 下線を引かず、枝を左右の中央につなぐノード。枠で囲んで見せるルートと見出しと、自分が 1 本の線である区切り線。
 */
export function isBoxed(node: ReadonlyNode): boolean {
  return !node.parent || node.kind === "heading" || node.kind === "rule";
}

export class Stage {
  readonly root: HTMLElement;
  readonly world: HTMLElement;
  readonly svg: SVGSVGElement;
  /** 画面に出しているノード（id → 要素）。足す・外すのは、ノードの要素の部品だけ。 */
  readonly views = new Map<number, NodeView>();
  /** レイアウトで決めた位置（id → 位置）。入れ替えるのは、レイアウトの部品だけ。 */
  pos = new Map<number, Placed>();
  /** 片付けた（閉じた）あとか。 */
  destroyed = false;
  private cleanups: (() => void)[] = [];

  constructor(
    container: HTMLElement,
    /** 開いているノートの状態と、それを変える命令。木・選択・折りたたみを変えるのは、ここだけ。 */
    readonly editor: Editor,
    public options: MapOptions,
  ) {
    const doc = container.ownerDocument;
    this.root = doc.createElement("div");
    this.root.className = "mind-sweeper-root is-loading";
    this.root.tabIndex = 0;
    this.world = doc.createElement("div");
    this.world.className = "mind-sweeper-world";
    this.svg = doc.createElementNS(SVG_NS, "svg");
    this.svg.classList.add("mind-sweeper-edges");
    this.world.appendChild(this.svg);
    this.root.appendChild(this.world);
    container.appendChild(this.root);
  }

  get win(): Window & typeof globalThis {
    return this.root.ownerDocument.defaultView ?? window;
  }

  now(): number {
    return this.win.performance.now();
  }

  /** 根の要素にリスナーを付ける。片付けるときに、まとめて外す。 */
  listen<K extends keyof HTMLElementEventMap>(
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    this.root.addEventListener(type, fn, opts);
    this.cleanups.push(() => this.root.removeEventListener(type, fn, opts));
  }

  /** 付けたリスナーを外す。 */
  unlisten(): void {
    for (const fn of this.cleanups) fn();
  }

  /** イベントの届いた要素から、その要素を含むノード。ノードの上でなければ null。 */
  nodeFrom(target: EventTarget | null): ReadonlyNode | null {
    const el = (target as HTMLElement | null)?.closest?.<HTMLElement>(".mind-sweeper-node");
    return el ? (this.editor.node(Number(el.dataset.id)) ?? null) : null;
  }
}
