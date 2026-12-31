// What is shown of a YouTube video: its picture and YouTube's player, and what the player tells when it cannot play.
import type { YouTubeVideo } from "../../domain/media";

/** The names of YouTube's pictures: 320x180, and 1280x720, which not every video has. Both without black bars. */
type PictureSize = "mqdefault" | "maxresdefault";

/** YouTube answers a picture that it does not have with a gray one of this width. The smallest real one is wider. */
const MISSING_WIDTH = 120;

/** Loads the picture of a video into img: the first of these sizes that YouTube has. When there is none (or no network) img is removed. */
export function loadPicture(img: HTMLImageElement, video: YouTubeVideo, sizes: readonly PictureSize[]): void {
  let tried = 0;
  const next = () => {
    if (tried < sizes.length) img.src = `https://i.ytimg.com/vi/${video.id}/${sizes[tried++]}.jpg`;
    else img.remove();
  };
  img.addEventListener("load", () => {
    if (img.naturalWidth <= MISSING_WIDTH) next();
  });
  img.addEventListener("error", next);
  next();
}

/** Where the player is, and where its messages may come from. */
const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";
const YOUTUBE_ORIGINS = [PLAYER_ORIGIN, "https://www.youtube.com"];
/**
 * What the player is sent so that it tells its errors: what the script of its IFrame API sends (the script itself is not loaded:
 * code from the network has no place in a plugin). Nothing in it is about the note.
 */
const LISTEN = [
  { event: "listening", id: 1, channel: "widget" },
  { event: "command", func: "addEventListener", args: ["onError"], id: 1, channel: "widget" },
].map((message) => JSON.stringify(message));
/** The player hears nothing before it is ready, so it is asked again this often (ms), up to this many times, until it answers. */
const LISTEN_EVERY = 250;
const LISTEN_TRIES = 60;

/**
 * YouTube's player keeps the wheel and the keys to itself while the pointer or the focus is on it: they never reach this page. So while Ctrl
 * (Cmd) is held the pointer passes through the player to the box behind it, where Ctrl + wheel resizes it; and after a click in the player
 * the focus goes back to the viewer (el), which would not hear of Ctrl otherwise. Nothing is laid over the player, which YouTube does not
 * allow. A player reached with Tab keeps the focus, and so does one on a device without a mouse. Returns what ends it.
 */
export function shareInput(el: HTMLElement, frame: HTMLIFrameElement): () => void {
  const win = el.ownerDocument.defaultView;
  if (!win || !win.matchMedia("(any-hover: hover)").matches) return () => undefined;
  let tabbed = false;
  const pass = (on: boolean) => {
    frame.style.pointerEvents = on ? "none" : "";
  };
  const onKey = (e: KeyboardEvent) => {
    tabbed = e.key === "Tab";
    pass(e.ctrlKey || e.metaKey);
  };
  // The release of the key can be missed (another window came to the front), so the pointer tells it too
  const onMove = (e: PointerEvent) => {
    tabbed = false;
    if (!e.ctrlKey && !e.metaKey) pass(false);
  };
  const onFocus = () => {
    tabbed = false;
  };
  // The window loses the focus to the player, or to another window
  const onBlur = () => {
    pass(false);
    if (tabbed) return;
    // Which element got it is known a moment later
    win.setTimeout(() => {
      if (frame.isConnected && frame.ownerDocument.activeElement === frame) el.focus({ preventScroll: true });
    });
  };
  win.addEventListener("keydown", onKey, true);
  win.addEventListener("keyup", onKey, true);
  win.addEventListener("pointermove", onMove, true);
  win.addEventListener("focus", onFocus);
  win.addEventListener("blur", onBlur);
  return () => {
    win.removeEventListener("keydown", onKey, true);
    win.removeEventListener("keyup", onKey, true);
    win.removeEventListener("pointermove", onMove, true);
    win.removeEventListener("focus", onFocus);
    win.removeEventListener("blur", onBlur);
  };
}

/** Puts YouTube's player, which starts to play by itself, into a box. */
export function youtubePlayer(box: HTMLElement, video: YouTubeVideo, name: string): HTMLIFrameElement {
  // playsinline: without it an iPhone leaves the viewer for its own full screen. enablejsapi and origin: it may tell this page its errors.
  // The origin is the window's (a pop-out window has the main window's, but no address of its own). A file has none
  const origin = box.ownerDocument.defaultView?.origin ?? "null";
  const src =
    `${PLAYER_ORIGIN}/embed/${video.id}?autoplay=1&playsinline=1&enablejsapi=1` +
    (origin === "null" ? "" : `&origin=${encodeURIComponent(origin)}`) +
    (video.start ? `&start=${video.start}` : "");
  // All at once: on the page without its address, it would load an empty page first
  return box.createEl("iframe", {
    attr: {
      title: name,
      allow: "autoplay; encrypted-media; fullscreen; picture-in-picture",
      allowfullscreen: "",
      // The player refuses a page that does not say where it is from ("Error 153")
      referrerpolicy: "strict-origin-when-cross-origin",
      src,
    },
  });
}

/** The states of the player in which a press of Space pauses it: playing, and loading in the middle of it. */
const RUNNING = [1, 3];

/** What a message of the player tells: the name of its event, and the state it is in when it says so. The text is another site's: nothing else is taken from it. */
function readMessage(data: unknown): { event: unknown; state: unknown } | null {
  if (typeof data !== "string") return null;
  try {
    const message = JSON.parse(data) as { event?: unknown; info?: { playerState?: unknown } | null } | null;
    return message && { event: message.event, state: message.info?.playerState };
  } catch {
    return null;
  }
}

export interface PlayerWatch {
  /** Pauses the video, or plays it on. */
  toggle(): void;
  /** Ends the watching. */
  stop(): void;
}

/** Listens to the player, which is on the page. Calls refused, once, when it tells that it cannot play. */
export function watchPlayer(frame: HTMLIFrameElement, refused: () => void): PlayerWatch {
  const win = frame.ownerDocument.defaultView;
  if (!win) return { toggle: () => undefined, stop: () => undefined };
  const ask = () => {
    for (const message of LISTEN) frame.contentWindow?.postMessage(message, "*");
  };
  let tries = 0;
  const asking = win.setInterval(() => {
    ask();
    if (++tries === LISTEN_TRIES) win.clearInterval(asking);
  }, LISTEN_EVERY);
  let answered = false;
  let ready = false;
  let running = false;
  const hear = (e: MessageEvent) => {
    if (!e.source || e.source !== frame.contentWindow || !YOUTUBE_ORIGINS.includes(e.origin)) return;
    win.clearInterval(asking);
    const { event, state } = readMessage(e.data) ?? {};
    if (typeof state === "number") running = RUNNING.includes(state);
    if (event === "onError") {
      stop();
      refused();
      return;
    }
    // What was asked before the player was ready may be lost, so it is asked again at its first answer and when it is first ready.
    // Not each time: it may answer every asking with another "onReady"
    const first = !answered || (event === "onReady" && !ready);
    answered = true;
    ready ||= event === "onReady";
    if (first) ask();
  };
  const stop = () => {
    win.clearInterval(asking);
    win.removeEventListener("message", hear);
  };
  win.addEventListener("message", hear);
  const toggle = () => {
    const func = running ? "pauseVideo" : "playVideo";
    frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [], id: 1, channel: "widget" }), "*");
  };
  return { toggle, stop };
}
