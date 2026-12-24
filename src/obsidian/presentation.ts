import { setIcon } from "obsidian";
import type { Translate } from "../ui/ports";
import { desktopWindow } from "./desktop";

/** プレゼン中に、ペーンから body の手前までの先祖に付ける目印。目印の無い兄弟は CSS で隠す。 */
const PRESENT_PATH = "mind-sweeper-present-path";
/** プレゼン中のペーン（ヘッダーとマップ）に付ける目印。 */
const PRESENT_TARGET = "mind-sweeper-present-target";
/** プレゼン中の body に付ける目印。ウィンドウのボタンを隠すのに使う。 */
const PRESENT_BODY = "mind-sweeper-presenting";
/** プレゼン中もヘッダーに残すボタンの目印。 */
const PRESENT_KEEP = "mind-sweeper-present-keep";

/**
 * プレゼンの画面。ペーンだけをウィンドウいっぱいに見せる（まわりを隠す、全画面にする、ヘッダーのボタンを変える）。
 * プレゼン中かどうかは、ここでは持たない（持ち主は `editor` の見るだけのモード。ビューがそれを読む）。
 */
export class PresentationScreen {
  private button: HTMLElement | null = null;
  /** プレゼンに入るときに、こちらでウィンドウを全画面にしたか（終えるときに戻すため）。 */
  private madeFullScreen = false;

  /** pane は、ビューのいちばん外の要素（ヘッダーとマップ）。 */
  constructor(
    private pane: HTMLElement,
    private t: Translate,
  ) {}

  /** ヘッダーのボタンを覚える。keep はプレゼン中も残すボタン、toggle はその中の、プレゼンに入る・終えるボタン。 */
  setButtons(keep: HTMLElement[], toggle: HTMLElement): void {
    for (const button of keep) button.classList.add(PRESENT_KEEP);
    toggle.dataset.action = "present";
    this.button = toggle;
  }

  /**
   * ウィンドウの全画面を戻す役目を、同じウィンドウの次のプレゼンに渡す（全画面を一度やめてまた入ることをしないため）。
   * 渡せたら true。渡したあとは、この画面を終えても、全画面は戻さない。
   */
  handOver(to: Document): boolean {
    if (!this.madeFullScreen || this.pane.ownerDocument !== to) return false;
    this.madeFullScreen = false;
    return true;
  }

  /**
   * まわりを隠して全画面にする・戻す。ペーンから body の手前までの先祖に目印を付け、
   * 目印の無い兄弟（サイドバー、タブの見出し、ほかのペーンなど）を CSS で隠す。
   * inherited は、全画面を戻す役目を、前のプレゼンから引き継いだか。
   */
  show(on: boolean, inherited: boolean): void {
    const body = this.pane.ownerDocument.body;
    // ウィンドウのボタン（最小化、最大化、閉じる）は body の直下にあるので、body の目印で隠す
    body.classList.toggle(PRESENT_BODY, on);
    this.setFullScreen(on);
    if (inherited) this.madeFullScreen = true;
    this.pane.classList.toggle(PRESENT_TARGET, on);
    for (let el = this.pane.parentElement; el && el !== body; el = el.parentElement) {
      el.classList.toggle(PRESENT_PATH, on);
    }
  }

  /** ヘッダーのボタンを、入る（▶）か、終える（⏸）に変える。 */
  showButton(on: boolean): void {
    const button = this.button;
    if (!button) return;
    setIcon(button, on ? "pause" : "play");
    button.setAttribute("aria-label", this.t(on ? "presentStop" : "presentStart"));
    button.dataset.presenting = String(on);
  }

  /**
   * プレゼンに入るときに、このペーンのいるウィンドウを全画面にし、終えるときに戻す。
   * 入る前から全画面だったときは、終えても全画面のまま。ウィンドウを操作できない環境（モバイルなど）では何もしない。
   */
  private setFullScreen(on: boolean): void {
    try {
      const target = desktopWindow(this.pane.ownerDocument.defaultView);
      if (!target) return;
      if (on) {
        this.madeFullScreen = typeof target.isFullScreen === "function" ? !target.isFullScreen() : true;
        if (this.madeFullScreen) target.setFullScreen(true);
      } else {
        if (this.madeFullScreen) target.setFullScreen(false);
        this.madeFullScreen = false;
      }
    } catch (error) {
      console.error(error);
    }
  }
}
