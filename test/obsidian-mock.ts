// A stand-in for the Obsidian API for the browser tests, imitating only what the plugin uses.
// It does not guarantee the behavior of the real Obsidian.
/* eslint-disable @typescript-eslint/no-explicit-any */

export const log = {
  created: [] as string[],
  /** The contents of files created in the vault (path → bytes). */
  files: {} as Record<string, ArrayBuffer>,
  /** The folders created with `Vault.createFolder`. */
  folders: [] as string[],
  notices: [] as string[],
  /** The messages shown at the bottom right of the map (kept after they disappear). */
  toasts: [] as string[],
  saves: 0,
  menus: [] as Menu[],
  opened: [] as string[],
  /** The names of the files read with `Vault.readBinary`. */
  read: [] as string[],
};

export class Component {
  private kids: Component[] = [];
  addChild<T extends Component>(child: T): T {
    this.kids.push(child);
    return child;
  }
  removeChild<T extends Component>(child: T): T {
    this.kids = this.kids.filter((k) => k !== child);
    return child;
  }
  private cleanups: (() => void)[] = [];
  register(cb: () => void): void {
    this.cleanups.push(cb);
  }
  /** What Obsidian does when the plugin is disabled: runs what was registered for unloading. */
  unload(): void {
    for (const cb of this.cleanups.splice(0).reverse()) cb();
  }
  registerEvent(): void {}
  registerDomEvent(el: HTMLElement, type: string, cb: (e: any) => void): void {
    el.addEventListener(type, cb);
  }
}

export class Plugin extends Component {
  views: Record<string, (leaf: any) => any> = {};
  commands: any[] = [];
  stored: any = null;
  constructor(
    public app: any,
    public manifest: any,
  ) {
    super();
  }
  registerView(type: string, creator: (leaf: any) => any): void {
    this.views[type] = creator;
  }
  addCommand(command: any): void {
    this.commands.push(command);
  }
  addRibbonIcon(): void {}
  addSettingTab(): void {}
  async loadData(): Promise<any> {
    return this.stored;
  }
  async saveData(data: any): Promise<void> {
    this.stored = JSON.parse(JSON.stringify(data));
  }
}

export class Scope {
  keys: any[] = [];
  constructor(public parent?: Scope) {}
  register(modifiers: string[], key: string, func: (e: KeyboardEvent) => any): void {
    this.keys.push({ modifiers, key, func });
  }
}

export class View extends Component {}

/** A heading by its text, as far as the tests need it (the real one also finds blocks and nested headings). */
export function resolveSubpath(cache: any, subpath: string): any {
  const heading = (cache.headings ?? []).find((h: any) => h.heading === subpath.replace(/^#/, ""));
  return heading ? { type: "heading", current: heading, start: heading.position.start, end: null } : null;
}

export class TextFileView extends View {
  setEphemeralState(_state: unknown): void {}
  app: any;
  file: any = null;
  data = "";
  scope: Scope | null = null;
  containerEl: HTMLElement;
  contentEl: HTMLElement;
  requestSave = (): void => {
    log.saves++;
  };
  constructor(public leaf: any) {
    super();
    this.app = leaf.app;
    this.containerEl = leaf.containerEl;
    this.contentEl = leaf.containerEl.querySelector(".view-content");
  }
  addAction(_icon: string, title: string, cb: (e: MouseEvent) => void): HTMLElement {
    const button = document.createElement("button");
    button.textContent = title;
    button.className = "mock-action clickable-icon";
    button.dataset.icon = _icon;
    const drawn = customIcon(_icon);
    if (drawn) button.append(drawn);
    button.addEventListener("click", cb);
    this.containerEl.querySelector(".view-actions")!.prepend(button);
    return button;
  }
  onPaneMenu(): void {}
  async onRename(_file: any): Promise<void> {}
  async onUnloadFile(_file: any): Promise<void> {}
  protected async onOpen(): Promise<void> {}
  protected async onClose(): Promise<void> {}
}

class MenuItem {
  title = "";
  run: () => void = () => {};
  setTitle(title: string): this {
    this.title = title;
    return this;
  }
  /** The name of the icon and the section, as given (null when none was set). */
  icon: string | null = null;
  setIcon(icon: string | null): this {
    this.icon = icon;
    return this;
  }
  section: string | null = null;
  setSection(section: string): this {
    this.section = section;
    return this;
  }
  disabled = false;
  setDisabled(disabled: boolean): this {
    this.disabled = disabled;
    return this;
  }
  onClick(run: () => void): this {
    this.run = run;
    return this;
  }
}

export class Menu {
  items: MenuItem[] = [];
  addItem(cb: (item: MenuItem) => void): this {
    const item = new MenuItem();
    cb(item);
    this.items.push(item);
    return this;
  }
  /** Where the separators are: for each, how many items stand above it. */
  separators: number[] = [];
  addSeparator(): this {
    this.separators.push(this.items.length);
    return this;
  }
  at: { x: number; y: number } | null = null;
  hide: () => void = () => {};
  onHide(cb: () => void): this {
    this.hide = cb;
    return this;
  }
  showAtMouseEvent(): this {
    log.menus.push(this);
    return this;
  }
  showAtPosition(at: { x: number; y: number }): this {
    this.at = at;
    log.menus.push(this);
    return this;
  }
}

export class Notice {
  constructor(message: string) {
    log.notices.push(message);
  }
  hide(): void {}
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** What stands for the content of a file that the renderer draws where it is embedded. No test may find it in a node. */
const EMBEDDED = "埋め込み先の中身";

/** A path of a Markdown link or image: in <…>, or without spaces and with parentheses in pairs. After escapeHtml. */
const MD_LINK = /(!?)\[((?:[^[\]]|\[[^[\]]*\])*)\]\((?:&lt;(.+?)&gt;|((?:[^() \t]|\([^() \t]*\))+))(?:[ \t]+"[^"]*")?\)/g;

/**
 * An embed draws the content of its target, as in Obsidian.
 * Inline code and escaped characters are put aside first (numbers between private-use characters) and put back at the end.
 */
function inline(s: string): string {
  const aside: string[] = [];
  const keep = (html: string) => "\uF000" + (aside.push(html) - 1) + "\uF001";
  const kept = s
    .replace(/\\([!-/:-@[-`{-~])|(?<!`)(`+)(?!`)(.+?)(?<!`)\2(?!`)/g, (_m, ch?: string, _ticks?: string, code?: string) => keep(ch ? escapeHtml(ch) : `<code>${escapeHtml(code!)}</code>`));
  return escapeHtml(kept)
    .replace(/&lt;((?:https?:\/\/|mailto:)(?:(?!&gt;)\S)+)&gt;/g, '<a class="external-link" href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/==(.+?)==/g, "<mark>$1</mark>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/(!?)\[\[((?:(?!\[\[|\]\]|\|).)+)(?:\|((?:(?!\[\[|\]\]).)*))?\]\]/g, (_m, embed: string, target: string, text?: string) =>
      embed ? `<span class="internal-embed" src="${target}">${EMBEDDED}</span>` : `<a class="internal-link" data-href="${target}">${text ?? target}</a>`,
    )
    .replace(MD_LINK, (_whole: string, embed: string, text: string, spaced?: string, plain?: string) => {
      const path = spaced ?? plain!;
      if (/^[a-z][a-z0-9+.-]*:/i.test(path)) {
        return embed ? `<img src="${path}" alt="${text}">` : `<a class="external-link" href="${path}" target="_blank" rel="noopener">${text}</a>`;
      }
      if (embed) return `<span class="internal-embed" src="${path}">${EMBEDDED}</span>`;
      return `<a class="internal-link" data-href="${decodeURIComponent(path)}">${text}</a>`;
    })
    .replace(/\uF000(\d+)\uF001/g, (_m, n: string) => aside[Number(n)]);
}

/** The line that opens a code block. A backtick after the run makes it inline code. */
const MOCK_FENCE = /^ {0,3}(`{3,}(?!.*`)|~{3,})/;

/** A simplified renderer that handles only headings, lists, code blocks and paragraphs. */
function miniMarkdown(md: string): string {
  const out: string[] = [];
  const lines = md.split("\n");
  const stack: number[] = [];
  const closeLists = (to = 0) => {
    while (stack.length > to) {
      out.push("</li></ul>");
      stack.pop();
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = MOCK_FENCE.exec(line)?.[1];
    if (fence) {
      closeLists();
      const code: string[] = [];
      for (i++; i < lines.length && !(lines[i].trim().startsWith(fence) && /^ {0,3}(`+|~+)\s*$/.test(lines[i])); i++) code.push(lines[i]);
      out.push("<pre><code>" + escapeHtml(code.join("\n")) + "</code></pre>");
      continue;
    }
    if (/^\s*\|/.test(line)) {
      closeLists();
      const rows: string[] = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(lines[i]);
      i--;
      // "\|" is not the end of a cell; inside the cell it reads "|"
      const cells = (row: string) =>
        row.trim().replace(/\\\|/g, "\uF002").replace(/^\||\|$/g, "").split("|").map((c) => c.trim().replace(/\uF002/g, "|"));
      const body = rows.filter((_, n) => n !== 1);
      out.push(
        "<table>" +
          body
            .map((row, n) => "<tr>" + cells(row).map((c) => (n ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join("") + "</tr>")
            .join("") +
          "</table>",
      );
      continue;
    }
    if (/^\s*>/.test(line)) {
      closeLists();
      const quote: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ""));
      i--;
      const inside = quote.some((q) => MOCK_FENCE.test(q) || /^\s*>/.test(q)) ? miniMarkdown(quote.join("\n")) : quote.map((q) => "<p>" + inline(q) + "</p>").join("");
      out.push("<blockquote>" + inside + "</blockquote>");
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^(\s*)[-*+]\s+(.*)$/.exec(line);
    if (heading) {
      closeLists();
      out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    } else if (item) {
      const depth = Math.floor(item[1].length / 2) + 1;
      if (depth > stack.length) {
        out.push("<ul><li>");
        stack.push(depth);
      } else {
        closeLists(depth);
        out.push("</li><li>");
      }
      out.push(inline(item[2]));
    } else if (line.trim() === "") {
      closeLists();
    } else {
      closeLists();
      out.push("<p>" + inline(line) + "</p>");
    }
  }
  closeLists();
  return out.join("");
}

export const MarkdownRenderer = {
  // Render asynchronously, like the real one
  async render(_app: any, markdown: string, el: HTMLElement): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 5));
    el.innerHTML = miniMarkdown(markdown);
  },
};

export const Keymap = { isModEvent: () => false };
export class TFile {}
/** The file part of a link text, without the heading or block part (from # on). */
export function getLinkpath(linktext: string): string {
  return linktext.replace(/#.*$/, "");
}
export class FileSystemAdapter {}
/** The test browser stands in for desktop Obsidian (the tests put the Electron API on window). */
/** The harness changes these with `?device=phone` or `?device=tablet` before the view is created. */
export const Platform = { isDesktopApp: true, isDesktop: true, isMobileApp: false, isMobile: false, isPhone: false, isTablet: false, isMacOS: false };
/** The height of a line of a note pane (px), and how many lines the pane shows at once. */
const NOTE_LINE = 20;
const NOTE_ROWS = 10;

/**
 * A note pane in the Markdown view. Each view has its own header, as in Obsidian.
 * Nothing is drawn: the text is lines of one height, and the parts the plugin reads (the cursor, the scroll position, the editor's `cm`)
 * answer from numbers. What Obsidian 1.16.2 does when it is asked to show a line, and how far each mode scrolls, is imitated.
 */
export class MarkdownView {
  file: any = null;
  containerEl: HTMLElement = document.createElement("div");
  text = "";
  mode: "source" | "preview" = "source";
  /** The line of the cursor, and the lines scrolled out at the top. */
  cursor = 0;
  scrolled = 0;
  /** What the view was asked to show, in order. */
  asked: any[] = [];
  /** false: a tab that is not in front. */
  inFront = true;
  private get lines(): string[] {
    return this.text.split("\n");
  }
  /** The editing view scrolls until the last line is at the top; the reading view leaves room for half a pane only. */
  private get end(): number {
    const { length } = this.lines;
    return this.mode === "source" ? length - 1 : Math.max(0, length + NOTE_ROWS / 2 - NOTE_ROWS);
  }
  scrollTo(line: number): void {
    this.scrolled = Math.min(Math.max(0, line), this.end);
  }
  get contentEl(): any {
    return { clientHeight: this.inFront ? NOTE_ROWS * NOTE_LINE : 0 };
  }
  getMode(): string {
    return this.mode;
  }
  getViewData(): string {
    return this.text;
  }
  currentMode = { getScroll: () => (this.inFront ? this.scrolled : 0) };
  previewMode = {
    containerEl: {
      querySelector: () => ({
        clientHeight: NOTE_ROWS * NOTE_LINE,
        scrollHeight: (this.end + NOTE_ROWS) * NOTE_LINE,
        scrollTop: this.scrolled * NOTE_LINE,
      }),
    },
  };
  editor: any = {
    getCursor: () => ({ line: this.cursor, ch: 0 }),
    getLine: (n: number) => this.lines[n],
    lastLine: () => this.lines.length - 1,
    posToOffset: ({ line, ch }: any) => this.lines.slice(0, line).reduce((sum, l) => sum + l.length + 1, 0) + ch,
    cm: (() => {
      const view = this;
      return {
        // The pane begins 100 px below the top of the window
        scrollDOM: { getBoundingClientRect: () => ({ top: 100, bottom: view.inFront ? 100 + NOTE_ROWS * NOTE_LINE : 100 }) },
        get documentTop() {
          return 100 - view.scrolled * NOTE_LINE;
        },
        lineBlockAt: (offset: number) => {
          const line = view.text.slice(0, offset).split("\n").length - 1;
          return { top: line * NOTE_LINE, bottom: (line + 1) * NOTE_LINE };
        },
      };
    })(),
  };
  /** Asked to show a line: the editing view puts the cursor on it, in the middle of the pane; the reading view scrolls it to the top, a hair short of it. */
  setEphemeralState(state: any): void {
    this.asked.push(state);
    if (typeof state.line !== "number") return;
    if (this.mode === "source") {
      this.cursor = state.line;
      this.scrollTo(state.line - NOTE_ROWS / 2);
    } else this.scrollTo(state.line - 0.03);
  }
  constructor(public leaf: any) {
    const actions = document.createElement("div");
    actions.className = "view-actions";
    // Obsidian's own buttons (the switch between editing and reading, "More options")
    for (const name of ["mode", "more"]) {
      const own = document.createElement("button");
      own.className = "clickable-icon";
      own.dataset.own = name;
      actions.append(own);
    }
    this.containerEl.append(actions);
  }
  addAction(icon: string, title: string, cb: (e: MouseEvent) => void): HTMLElement {
    const button = document.createElement("button");
    button.className = "clickable-icon view-action";
    button.setAttribute("aria-label", title);
    button.dataset.icon = icon;
    button.addEventListener("click", cb);
    this.containerEl.querySelector(".view-actions")!.prepend(button);
    return button;
  }
}
export class WorkspaceLeaf {}
export class PluginSettingTab {
  constructor(
    public app: any,
    public plugin: any,
  ) {}
}
export class Setting {}
export function debounce<T extends (...args: any[]) => any>(fn: T): T {
  return fn;
}
/** A simple search that keeps only texts containing every typed word, in any order. An earlier match of the first word scores higher. */
export function prepareFuzzySearch(query: string): (text: string) => { score: number; matches: [number, number][] } | null {
  const words = query.toLowerCase().split(/\s+/);
  return (text) => {
    const matches = words.map((word): [number, number] => {
      const at = text.toLowerCase().indexOf(word);
      return [at, at + word.length];
    });
    return matches.some(([at]) => at < 0) ? null : { score: -matches[0][0], matches };
  };
}
export function normalizePath(path: string): string {
  return path;
}
export function getLanguage(): string {
  return new URLSearchParams(location.search).get("lang") ?? "ja";
}


/** The icons a plugin has registered itself (id → the inside of the SVG), as Obsidian keeps them. */
export const customIcons = new Map<string, string>();
export function addIcon(id: string, svg: string): void {
  customIcons.set(id, svg);
}
export function removeIcon(id: string): void {
  customIcons.delete(id);
}
/**
 * Draws a registered icon the way Obsidian does: an `<svg>` with a 100 x 100 box, the registered content inside,
 * and the classes `svg-icon` and the id of the icon. Null for names that were not registered (Obsidian's own icons are not drawn here).
 */
function customIcon(id: string): Element | null {
  const content = customIcons.get(id);
  if (content === undefined) return null;
  const parsed = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="18" height="18">${content}</svg>`,
    "image/svg+xml",
  );
  const svg = document.importNode(parsed.documentElement, true);
  svg.classList.add("svg-icon", id);
  return svg;
}
export function setIcon(el: HTMLElement, icon: string): void {
  el.dataset.icon = icon;
}

/** The stand-in behaves as an Obsidian older than every guarded API, so guarded calls are skipped. */
export function requireApiVersion(_version: string): boolean {
  return false;
}
