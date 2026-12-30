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

/** The name of the event that a message of the player tells. The text is another site's: nothing else is taken from it. */
function eventOf(data: unknown): unknown {
  if (typeof data !== "string") return null;
  try {
    return (JSON.parse(data) as { event?: unknown } | null)?.event;
  } catch {
    return null;
  }
}

/** Calls refused, once, when the player (which is on the page) tells that it cannot play. Returns what ends the watching. */
export function watchPlayer(frame: HTMLIFrameElement, refused: () => void): () => void {
  const win = frame.ownerDocument.defaultView;
  if (!win) return () => undefined;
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
  const hear = (e: MessageEvent) => {
    if (!e.source || e.source !== frame.contentWindow || !YOUTUBE_ORIGINS.includes(e.origin)) return;
    win.clearInterval(asking);
    const event = eventOf(e.data);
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
  return stop;
}
