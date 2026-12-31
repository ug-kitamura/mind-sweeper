// Stand-ins for the helpers that Obsidian adds to every node (createEl and the like). The plugin makes all its elements with them,
// and this is the one place where a page without Obsidian gets them. Only what the plugin uses is here; the rest throws.

/** What the plugin passes to a helper: the classes alone, or an object. */
interface Options {
  cls?: string;
  text?: string;
  attr?: Record<string, string>;
  prepend?: boolean;
}

/** The options that are imitated, with the type that each must have. */
const KNOWN: Record<string, string> = { cls: "string", text: "string", attr: "object", prepend: "boolean" };

/** Without this a test would pass on an option that is silently left out. */
function check(o: Options): void {
  for (const [name, value] of Object.entries(o)) {
    if (KNOWN[name] !== typeof value) throw new Error(`test/obsidian-dom.ts does not imitate the option "${name}: ${String(value)}"`);
  }
  for (const [name, value] of Object.entries(o.attr ?? {})) {
    if (typeof value !== "string") throw new Error(`test/obsidian-dom.ts takes only strings as attributes, not "${name}: ${String(value)}"`);
  }
}

/** Finishes a new element as Obsidian does: the options, then the callback, then into the parent. addClasses puts `cls` on it. */
function put<E extends Element>(
  parent: Node,
  el: E,
  addClasses: (el: E, cls: string) => void,
  options: Options | string = {},
  callback?: (el: E) => void,
): E {
  const o = typeof options === "string" ? { cls: options } : options;
  check(o);
  if (o.cls) addClasses(el, o.cls);
  if (o.text) el.textContent = o.text;
  for (const [name, value] of Object.entries(o.attr ?? {})) el.setAttribute(name, value);
  callback?.(el);
  parent.insertBefore(el, o.prepend ? parent.firstChild : null);
  return el;
}

/** What waits for a move to another window: the element, the window it was in, and what to call. */
const waiting = new Set<{ el: HTMLElement; win: Window | null; listener: (win: Window) => unknown }>();

/** Tells the elements that were moved to another window, as Obsidian does once they are shown there. */
export function tellMoved(): void {
  for (const entry of waiting) {
    const win = entry.el.ownerDocument.defaultView;
    if (!win || !entry.el.isConnected || win === entry.win) continue;
    entry.win = win;
    entry.listener(win);
  }
}

/**
 * Adds the helpers to the nodes of a window. In which document Obsidian creates an element is not documented, so every element is created
 * in the document this script was loaded in, also for a parent in another window: the less convenient of the two possibilities.
 */
export function installDomHelpers(win: Window & typeof globalThis): void {
  const createEl = function (this: Node, tag: string, o?: Options | string, callback?: (el: HTMLElement) => void) {
    return put(this, document.createElement(tag), (el, cls) => (el.className = cls), o, callback);
  };
  const helpers = {
    createEl,
    createDiv(this: Node, o?: Options | string, callback?: (el: HTMLElement) => void) {
      return createEl.call(this, "div", o, callback);
    },
    createSpan(this: Node, o?: Options | string, callback?: (el: HTMLElement) => void) {
      return createEl.call(this, "span", o, callback);
    },
    createSvg(this: Node, tag: string, o?: Options | string, callback?: (el: SVGElement) => void) {
      // Obsidian's createSvg sets no text, and hands the classes to `classList.add` as they are: a space in them throws, whatever `obsidian.d.ts` says
      if (typeof o === "object" && o.text !== undefined) throw new Error("Obsidian's createSvg does not set a text");
      return put(this, document.createElementNS("http://www.w3.org/2000/svg", tag as "svg"), (el, cls) => el.classList.add(cls), o, callback);
    },
  };
  Object.assign(win.Node.prototype, helpers);
  Object.assign(win.HTMLElement.prototype, {
    onWindowMigrated(this: HTMLElement, listener: (win: Window) => unknown) {
      const entry = { el: this, win: this.ownerDocument.defaultView, listener };
      waiting.add(entry);
      return () => waiting.delete(entry);
    },
  });
}
