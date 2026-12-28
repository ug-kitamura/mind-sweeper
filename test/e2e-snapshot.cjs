// The snapshots of the interaction tests (E2E_SNAPSHOT): what every open page shows after each step. test/compare-builds.cjs compares
// two sets of them to see that two versions of the source behave the same.
const path = require("node:path");
const fs = require("node:fs");

/** How far apart two looks at a page are, and how long it may take until they are the same (milliseconds). */
const LOOK_AGAIN = 100;
const GIVE_UP = 8000;

/**
 * The computed styles a snapshot holds: the ones that can change the look while no element moves or changes size. It is a fixed
 * list: a property that is not in it (`letter-spacing`, for example) is seen only if it moves something. Not seen either: what shows
 * only in a state that no step ends in (a pressed button, a carried node, an expanded long node, the open viewer), and pseudo-elements other than
 * `::before` and `::after` (`::placeholder`, `::highlight`).
 */
const LOOKS = [
  ...["color", "background-color", "background-image", "background-clip"],
  ...["border-color", "border-width", "border-style", "border-radius"],
  ...["outline-color", "outline-width", "outline-style", "outline-offset", "box-shadow", "text-shadow"],
  ...["opacity", "visibility", "display", "overflow-x", "overflow-y", "z-index"],
  ...["mask-image", "clip-path", "filter", "backdrop-filter", "object-fit"],
  // A half turn keeps the box of a square (the expand mark), and `position` changes what is painted over what
  ...["transform", "position"],
  ...["font-family", "font-size", "font-weight", "font-style", "font-variant-numeric", "font-variant-ligatures", "line-height"],
  ...["text-decoration-line", "text-decoration-style", "text-decoration-color", "text-decoration-thickness"],
  // Where the text is inside its box
  ...["padding", "text-align", "vertical-align", "align-items", "justify-content", "white-space", "overflow-wrap", "text-overflow"],
  ...["fill", "stroke", "stroke-width", "stroke-dasharray"],
  ...["cursor", "pointer-events", "user-select", "touch-action", "resize"],
  ...["transition-property", "transition-duration", "animation-name", "animation-duration"],
];
/** `::before` and `::after` are no elements, so what they hold, their size and their place are read from the styles too. */
const PSEUDO_LOOKS = [...LOOKS, "content", "width", "height", "top", "right", "bottom", "left"];

/**
 * Runs in the page before its own scripts. Looking takes time, and that time must change nothing in the steps that follow (the
 * place of a note, for example, is remembered 400ms after the view moved, unless another note was loaded before that). So the long
 * timers of the page can be stopped while it is looked at. The short ones, which belong to motions, run on.
 * `new Date()` is always the same moment, because the name of a pasted picture is made from it.
 */
function prepare() {
  const LONG = 300;
  const { setTimeout, clearTimeout, Date } = window;
  /** The long timers that have not run (the id the page knows → what runs, when it is due, how much was left when stopped). */
  const waiting = new Map();
  let stopped = false;
  const start = (id, timer, ms) => {
    timer.due = performance.now() + ms;
    timer.real = setTimeout(() => {
      waiting.delete(id);
      timer.run();
    }, ms);
  };
  window.setTimeout = (run, ms = 0, ...args) => {
    if (ms < LONG) return setTimeout(run, ms, ...args);
    // A number of the browser's own, so it is never the same as another timer's
    const id = setTimeout(() => {}, 0);
    const timer = { run: () => run(...args), left: ms };
    waiting.set(id, timer);
    if (!stopped) start(id, timer, ms);
    return id;
  };
  window.clearTimeout = (id) => {
    if (waiting.has(id)) clearTimeout(waiting.get(id).real);
    waiting.delete(id);
    clearTimeout(id);
  };
  window.snapshotTimers = {
    stop() {
      stopped = true;
      for (const timer of waiting.values()) {
        clearTimeout(timer.real);
        timer.left = Math.max(0, timer.due - performance.now());
      }
    },
    goOn() {
      stopped = false;
      for (const [id, timer] of waiting) start(id, timer, timer.left);
    },
  };
  window.Date = class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [2026, 0, 2, 3, 4, 5]));
    }
  };
}

/** Runs in the page: everything the snapshot holds, and whether something is still moving. */
function look({ LOOKS, PSEUDO_LOOKS }) {
  const round = (n) => Math.round(n * 100) / 100;
  // The address of a blob is made up anew on every load
  const steady = (s) => s.replace(/blob:[^\s"')]+/g, "blob:");
  const elements = [];
  /** The different sets of computed styles on the page. Most elements share one with others, so an element holds only its number. */
  const styles = [];
  const numbers = new Map();
  const numberOf = (computed, names) => {
    const set = Object.fromEntries(names.map((name) => [name, steady(computed.getPropertyValue(name))]));
    const key = JSON.stringify(set);
    if (!numbers.has(key)) numbers.set(key, styles.push(set) - 1);
    return numbers.get(key);
  };
  /** The number of the styles of `::before` or `::after`. Nothing when the element has none. */
  const pseudo = (el, name) => {
    const computed = getComputedStyle(el, "::" + name);
    return ["none", "normal", ""].includes(computed.content) ? {} : { [name]: numberOf(computed, PSEUDO_LOOKS) };
  };
  const visit = (el, depth) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const attributes = {};
    for (const { name, value } of el.attributes) if (name !== "class" && name !== "style") attributes[name] = steady(value);
    elements.push({
      depth,
      tag: el.localName,
      class: el.getAttribute("class") ?? "",
      attributes,
      style: steady(el.getAttribute("style") ?? ""),
      // Its own text; the text of the elements inside is on their entries
      text: [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data).join("|"),
      ...(el.localName === "input" || el.localName === "textarea" ? { value: el.value } : {}),
      box: [x, y, width, height].map(round),
      computed: numberOf(getComputedStyle(el), LOOKS),
      ...pseudo(el, "before"),
      ...pseudo(el, "after"),
    });
    for (const child of el.children) visit(child, depth + 1);
  };
  visit(document.body, 0);
  const h = window.h;
  return {
    moving: document.getAnimations().some((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)),
    page: {
      address: location.search,
      markdown: h ? h.text() : null,
      menus: (h ? h.log.menus : []).slice(window.snapshotMenus ?? 0).map((menu) => ({
        at: menu.at && { x: round(menu.at.x), y: round(menu.at.y) },
        items: menu.items.map(({ title, icon, section, disabled }) => ({ title, icon, section, disabled })),
        separators: menu.separators,
      })),
      elements,
      styles,
    },
  };
}

/** Looks at a page until nothing moves and two looks in a row are the same. */
async function settled(page) {
  await page.evaluate(() => window.snapshotTimers.stop());
  const until = Date.now() + GIVE_UP;
  for (let last = null; ; ) {
    const now = await page.evaluate(look, { LOOKS, PSEUDO_LOOKS });
    const same = !now.moving && JSON.stringify(now.page) === last;
    if (same || Date.now() > until) {
      await page.evaluate(() => {
        // The next step starts with no menus of its own
        window.snapshotMenus = window.h?.log.menus.length;
        window.snapshotTimers.goOn();
      });
      return { ...now.page, ...(same ? {} : { unsettled: true }) };
    }
    last = JSON.stringify(now.page);
    await page.waitForTimeout(LOOK_AGAIN);
  }
}

/** Takes the snapshots of a browser into a folder. Call it before the first page is opened. */
function snapshots(browser, folder) {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  /** What the pages closed during this step showed last. */
  let closed = [];
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...options) => {
    const context = await newContext(...options);
    await context.addInitScript(prepare);
    const close = context.close.bind(context);
    // The steps with fingers open a page of their own and close it before they end
    context.close = async (...args) => {
      for (const page of context.pages()) closed.push(await settled(page));
      await close(...args);
    };
    return context;
  };
  return {
    /** Writes down what the pages show after a step. */
    async take(number, step) {
      const pages = closed;
      closed = [];
      for (const context of browser.contexts()) for (const page of context.pages()) pages.push(await settled(page));
      fs.writeFileSync(path.join(folder, String(number).padStart(3, "0") + ".json"), JSON.stringify({ step, pages }, null, 1));
    },
  };
}

module.exports = { snapshots };
