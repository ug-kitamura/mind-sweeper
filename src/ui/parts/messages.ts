// 右下のメッセージ（経過、結果、失敗の知らせ）。
import { shield } from "../dom";
import type { MapMessage, MessagesPort } from "../ports";
import type { Stage } from "../stage";

/** 右下のメッセージが、出てから消え始めるまでの時間と、フェードアウトの時間（styles.css の .mind-sweeper-toast.is-leaving と合わせる）。 */
const MESSAGE_MS = 5000;
const MESSAGE_FADE_MS = 400;

export class Messages implements MessagesPort {
  /** 右下のメッセージの入れ物。最初に出すときに作る。 */
  private toasts: HTMLElement | null = null;
  /** 今出ている、時間で消えるメッセージ（文 → 箱）。同じ文を重ねないために覚えておく。 */
  private timedMessages = new Map<string, MapMessage & { el: HTMLElement }>();

  constructor(private stage: Stage) {}

  /**
   * マップの右下に、短いメッセージを出す（経過、結果、失敗の知らせ）。フェードインで出て、フェードアウトで消える。
   * ms が 0 より大きければ、その時間で消え始める。0 なら、hide を呼ぶまで出したままにする。クリックでも消える。
   * 返した物の set で、その場で文を入れ替えられる（経過を結果に変える）。
   * 時間で消える同じ文の箱が出ていれば、重ねずに、その箱の消えるまでの時間を数え直す。
   */
  show(message: string, ms = MESSAGE_MS): MapMessage {
    const same = ms > 0 ? this.timedMessages.get(message) : undefined;
    if (same?.el.isConnected) {
      same.set(message, ms);
      return same;
    }
    const doc = this.stage.root.ownerDocument;
    if (!this.toasts) {
      this.toasts = doc.createElement("div");
      this.toasts.className = "mind-sweeper-toasts";
      this.toasts.setAttribute("aria-live", "polite");
      shield(this.toasts, true);
      this.stage.root.appendChild(this.toasts);
    }
    const el = doc.createElement("div");
    el.className = "mind-sweeper-toast";
    let timer = 0;
    let leaving = false;
    /** 時間で消える箱として覚えている文。 */
    let timed: string | null = null;
    const forget = () => {
      if (timed !== null && this.timedMessages.get(timed) === handle) this.timedMessages.delete(timed);
      timed = null;
    };
    const hide = () => {
      if (leaving) return;
      leaving = true;
      forget();
      this.stage.win.clearTimeout(timer);
      // フェードするかどうかは、設定「アニメーション」で決める（消すときの設定を見る。OS の設定は見ない）
      if (!this.stage.options.animate) {
        el.remove();
        return;
      }
      el.classList.add("is-fading", "is-leaving");
      // フェードアウトが終わってから外す
      this.stage.win.setTimeout(() => el.remove(), MESSAGE_FADE_MS);
    };
    const set = (text: string, time = MESSAGE_MS) => {
      if (leaving) return;
      // 同じ文の箱がほかに出ていれば、そちらの時間を数え直して、この箱は消す
      const other = time > 0 ? this.timedMessages.get(text) : undefined;
      if (other && other !== handle && other.el.isConnected) {
        other.set(text, time);
        return hide();
      }
      if (el.textContent !== text) el.textContent = text;
      forget();
      this.stage.win.clearTimeout(timer);
      if (time > 0) {
        timed = text;
        this.timedMessages.set(text, handle);
        timer = this.stage.win.setTimeout(hide, time);
      }
    };
    const handle = { set, hide, el };
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      hide();
    });
    set(message, ms);
    if (this.stage.options.animate) {
      // 透明で置いてから、次の描画で不透明にする（フェードイン）
      el.classList.add("is-fading");
      this.toasts.appendChild(el);
      this.stage.win.requestAnimationFrame(() => this.stage.win.requestAnimationFrame(() => el.classList.add("is-shown")));
    } else {
      // 設定「アニメーション」がオフのときは、フェードせずに、その場で出す
      el.classList.add("is-shown");
      this.toasts.appendChild(el);
    }
    return handle;
  }
}
