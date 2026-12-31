// The test harness that runs the plugin in a browser. obsidian-mock.ts stands in for Obsidian.
/* eslint-disable @typescript-eslint/no-explicit-any */
import MindSweeperPlugin from "../src/main";
import { VIEW_TYPE } from "../src/obsidian/view";
import { FileSystemAdapter, MarkdownView, Platform, TFile, customIcons, log } from "./obsidian-mock";
import { installDomHelpers, tellMoved } from "./obsidian-dom";
// The bytes of the picture fixtures (esbuild's binary loader), for `Vault.readBinary`
import animGif from "./fixtures/anim.gif";
import diagramPng from "./fixtures/diagram.png";
import wideJpg from "./fixtures/wide.jpg";

const SAMPLE = `---
tags: [dx, tooling]
---

社内向けマインドマップツールの検討メモ。

# 目的

- Markdown をそのままマップで編集する
- Git の差分を小さく保つ

# 仕様

## ノードになるもの

見出しと箇条書きと文。
コードと表はまとめて 1 つ。

1. 見出し
2. 箇条書き
3. 文

\`\`\`sh
# これはコメント
npm run build
\`\`\`

| 種類 | 単位 |
| --- | --- |
| 見出し | 1 行 |

> 引用はまとめて 1 つ

## 書き戻し

変更のない部分は **元のまま** 出力する。

# 操作

## キーボード
- Tab: 子ノード
- Enter: 兄弟ノード
  - Shift+Enter: 上に足す
- F2: 編集

## マウス
- ドラッグで移動
- ホイールでスクロール

# 今後

## 自動で開く設定
## モバイル対応
## [[関連ノート]] へのリンク
`;

/** A large note for measuring responsiveness. */
function bigSample(count: number): string {
  const lines: string[] = [];
  for (let i = 0; lines.length < count; i++) {
    lines.push("# 章 " + i, "");
    for (let j = 0; j < 4; j++) {
      lines.push("## 節 " + i + "-" + j, "");
      for (let k = 0; k < 6; k++) {
        lines.push("- 文 " + i + "-" + j + "-" + k + " の内容を少し長めに書いておく。");
        lines.push("  - 補足 " + i + "-" + j + "-" + k);
      }
      lines.push("");
    }
  }
  return lines.join("\n") + "\n";
}

/** A file of the vault as Obsidian describes it. */
const vaultFile = (path: string) => {
  const name = path.replace(/^.*\//, "");
  const folder = path.includes("/") ? path.replace(/\/[^/]*$/, "") : "/";
  return {
    path,
    name,
    basename: name.replace(/\.[^.]+$/, ""),
    extension: name.replace(/^.*\./, ""),
    parent: { isRoot: () => folder === "/", path: folder },
  };
};

/** The notes in the vault (they become "[[" suggestions). One has the same name as an image. */
const NOTES = ["関連ノート.md", "検討メモ.md", "議事録/2026-12-01 定例.md", "議事録/2026-12-08 定例.md", "設計/関連する調査.md", "README.md", "構成図.md"].map(vaultFile);

/** The files in the vault that are not notes (they become "[[" suggestions too). The images and videos are those of `MEDIA`. */
const OTHER_FILES = ["構成図.png", "img/wide.jpg", "操作.gif", "demo.mp4", "資料/論文.pdf"].map(vaultFile);

/** The images and videos in the vault (name → test file). mp4 is replaced by a webm the test browser can play. */
const MEDIA: Record<string, string> = {
  "構成図.png": "fixtures/diagram.png",
  "wide.jpg": "fixtures/wide.jpg",
  "操作.gif": "fixtures/anim.gif",
  "photo (1).png": "fixtures/diagram.png",
  "demo.mp4": "fixtures/clip.webm",
};

/** What `Vault.readBinary` returns for the picture files in the vault. Imported files are added as they are created. */
const BYTES: Record<string, ArrayBuffer> = Object.fromEntries(
  Object.entries({ "構成図.png": diagramPng, "wide.jpg": wideJpg, "操作.gif": animGif }).map(([name, bytes]) => [
    name,
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  ]),
);

/** A note with image and video embeds. */
const MEDIA_SAMPLE = `# 図

- 構成の図 ![[構成図.png]]
- 写真 ![横長](img/wide.jpg) と ![[構成図.png|200]]

## 動き

- デモ ![[demo.mp4]]
- 操作 ![[操作.gif]]
- 無い ![[無い.png]]
- \`![[構成図.png]]\` と書く
`;

/**
 * Moves the pane to another window (an iframe with a document of its own), as "Move to new window" does. The plugin stays in this one.
 * Like a window opened by a script, it is an empty page without a doctype, which the browser lays out in quirks mode.
 */
async function moveToOtherWindow(pane: HTMLElement): Promise<void> {
  const frame = document.createElement("iframe");
  frame.id = "other-window";
  frame.style.cssText = "flex: 1; min-height: 0; border: 0";
  document.body.append(frame);
  const win = frame.contentWindow as Window & typeof globalThis;
  installDomHelpers(win);
  const styles = Array.from(document.head.querySelectorAll("style, link"), (el) => win.document.importNode(el, true));
  const styled = styles.filter((el) => el.localName === "link").map((el) => new Promise((resolve) => el.addEventListener("load", resolve, { once: true })));
  win.document.head.append(...styles);
  win.document.body.append(pane);
  await Promise.all(styled);
  tellMoved();
}

/** Moves the pane from the other window back to where it was, and closes that window. */
function moveBack(pane: HTMLElement, home: HTMLElement): void {
  home.append(pane);
  document.querySelector("#other-window")?.remove();
  tellMoved();
}

async function start() {
  installDomHelpers(window);
  const containerEl = document.querySelector<HTMLElement>(".workspace-leaf-content")!;
  const home = containerEl.parentElement!;
  /** The map. After a switch to the note and back it is a new view, as in Obsidian. */
  let view: any = null;
  /** Puts it in the state where the active pane is not a note, as after touching the sidebar. */
  const state = {
    sidebar: false,
    viewStates: [] as any[],
    /** The sidebars that were asked to open ("left", "right"), in order. */
    expanded: [] as string[],
    vaultHandlers: {} as Record<string, (...args: any[]) => void>,
    /** The note panes in the Markdown view (none until a test opens one). */
    noteLeaves: [] as any[],
    workspaceHandlers: {} as Record<string, (() => void)[]>,
    cacheHandlers: {} as Record<string, (...args: any[]) => void>,
    /** The panes asked to become active, with what was passed. */
    activated: [] as any[],
    /** Whether the map's pane really changes its view when it is asked to (otherwise what it was asked is only noted in `viewStates`). */
    switches: false,
    /** The mode a note opens in ("source" or "preview"), as Obsidian's setting "Default view for new tabs". */
    noteMode: "source",
  };
  /** The headings Obsidian's cache holds for the note as the map would save it (front matter and code fences are not read). */
  const headings = () => {
    const found: any[] = [];
    let fence = false;
    const lines: string[] = view.getViewData().split("\n");
    let from = 0;
    if (lines[0] === "---") from = lines.indexOf("---", 1) + 1;
    for (let line = from; line < lines.length; line++) {
      if (/^\s*```/.test(lines[line])) fence = !fence;
      const m = fence ? null : /^(#{1,6})[ \t]+(.+?)\s*$/.exec(lines[line]);
      if (m) found.push({ heading: m[2], level: m[1].length, position: { start: { line, col: 0 }, end: { line, col: lines[line].length } } });
    }
    return found;
  };
  /**
   * A stand-in for Obsidian's outline view, with the parts the plugin reaches for (they are not public API; read from
   * Obsidian 1.8.10 and 1.16.2): the tree of items, the method that marks one, and the fold of each item.
   */
  const outline: any = {
    file: null,
    /** The outline's element. A folded item has the class `is-collapsed` on its element, as in Obsidian. */
    containerEl: document.createElement("div"),
    /** The items of the last list. Obsidian keeps the items whose level and text are unchanged, and with them their folds. */
    items: [] as any[],
    /** How many times the plugin set a fold. */
    foldsSet: 0,
    /** The heading marked ("text@line"), null when the mark was removed, undefined when nothing was ever asked. */
    marked: undefined as string | null | undefined,
    tree: { root: { vChildren: { children: [] as any[] } } },
    setHighlightedItem(item: any) {
      this.marked = item ? item.heading.heading + "@" + item.heading.position.start.line : null;
    },
    /** What the outline does shortly after the cache reports a change: builds its list again and forgets the mark. */
    rebuild() {
      this.file = view.file;
      this.marked = null;
      const root = { heading: { level: 0 }, vChildren: { children: [] as any[] } };
      const open: any[] = [root];
      const kept: any[] = this.items;
      this.items = [];
      this.containerEl.replaceChildren();
      const self = this;
      for (const heading of headings()) {
        const at = kept.findIndex((k) => k.heading.level === heading.level && k.heading.heading === heading.heading);
        const item =
          at >= 0
            ? kept.splice(at, 1)[0]
            : {
                selfEl: document.createElement("div"),
                el: document.createElement("div"),
                collapsible: false,
                collapsed: false,
                setCollapsed(folded: boolean, _animate: boolean, byUser = false) {
                  if (this.collapsed === folded) return;
                  if (!byUser) self.foldsSet++;
                  this.collapsed = folded;
                  this.el.classList.toggle("is-collapsed", folded);
                },
              };
        item.heading = heading;
        item.vChildren = { children: [] as any[] };
        while (open[open.length - 1].heading.level >= heading.level) open.pop();
        open[open.length - 1].vChildren.children.push(item);
        open.push(item);
        this.items.push(item);
        this.containerEl.append(item.el);
      }
      for (const item of this.items) {
        item.collapsible = item.vChildren.children.length > 0;
        if (!item.collapsible && item.collapsed) {
          item.collapsed = false;
          item.el.classList.remove("is-collapsed");
        }
      }
      this.tree.root = root;
    },
    /** What a press on the arrow of a heading does (the nth with this text). */
    toggle(title: string, n = 0) {
      const item = this.items.filter((i: any) => i.heading.heading === title)[n];
      if (item.collapsible) item.setCollapsed(!item.collapsed, true, true);
    },
    /** The outline's "Collapse all" and "Expand all". */
    setAll(folded: boolean) {
      for (const item of this.items) if (item.collapsible) item.setCollapsed(folded, false, true);
    },
    /** The texts of the folded headings, in document order. */
    folded() {
      return this.items.filter((i: any) => i.collapsed).map((i: any) => i.heading.heading);
    },
    /** What a click on the nth heading does when the pane does not show the Markdown view. */
    choose(n: number) {
      state.sidebar = true;
      view.setEphemeralState({ line: headings()[n].position.start.line });
    },
  };
  /** What Obsidian tells the plugin about the workspace ("layout-change", "active-leaf-change"). */
  const fire = (name: string) => (state.workspaceHandlers[name] ?? []).forEach((fn) => fn());
  /** Gives a note pane a new Markdown view, as Obsidian does when a note is opened or a pane comes back from the map. */
  const showNote = (noteLeaf: any, path: string) => {
    noteLeaf.view = new MarkdownView(noteLeaf);
    noteLeaf.view.file = { path, basename: path.replace(/\.md$/, ""), extension: "md" };
    fire("layout-change");
    return noteLeaf.view;
  };
  /** Opens a note in a new pane in the Markdown view. */
  const openNote = (path: string) => {
    const noteLeaf: any = { app, asked: [] as any[], setViewState: async (viewState: any) => void noteLeaf.asked.push(viewState) };
    state.noteLeaves.push(noteLeaf);
    showNote(noteLeaf, path);
    return noteLeaf;
  };
  const app: any = {
    scope: {},
    workspace: {
      on: (name: string, fn: () => void) => {
        (state.workspaceHandlers[name] ??= []).push(fn);
        return {};
      },
      onLayoutReady: (fn: () => void) => fn(),
      getLeavesOfType: (type: string) => (type === "markdown" ? state.noteLeaves : type === "outline" ? [{ view: outline }] : [leaf]),
      setActiveLeaf: (target: any, options: any) => {
        state.activated.push({ own: target === leaf, ...options });
        state.sidebar = false;
      },
      getActiveViewOfType: (type: any) => (!state.sidebar && leaf.view instanceof type ? leaf.view : null),
      getMostRecentLeaf: () => leaf,
      getLastOpenFiles: () => ["demo.mp4", "議事録/2026-12-08 定例.md"],
      getLeaf: () => leaf,
      openLinkText: async (href: string) => void log.opened.push(href),
      leftSplit: { expand: () => void state.expanded.push("left") },
      rightSplit: { expand: () => void state.expanded.push("right") },
    },
    metadataCache: {
      getFileCache: () => ({ headings: headings() }),
      on: (name: string, fn: (...args: any[]) => void) => {
        state.cacheHandlers[name] = fn;
        return {};
      },
      // The images and videos in the vault. Looked up by the last name of the path
      getFirstLinkpathDest: (link: string) => {
        const name = link.replace(/^.*\//, "");
        if (!MEDIA[name]) return null;
        return { path: name, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, ""), resource: MEDIA[name] };
      },
    },
    vault: {
      getResourcePath: (file: any) => file.resource,
      readBinary: async (file: any) => {
        log.read.push(file.name);
        if (!BYTES[file.name]) throw new Error("not readable: " + file.name);
        return BYTES[file.name];
      },
      on: (name: string, fn: (...args: any[]) => void) => {
        state.vaultHandlers[name] = fn;
        return {};
      },
      getAbstractFileByPath: (path: string) => (log.created.includes(path) ? { path } : null),
      getMarkdownFiles: () => NOTES,
      getFiles: () => [...OTHER_FILES, ...NOTES],
      createFolder: async (path: string) => {
        log.created.push(path);
        log.folders.push(path);
      },
      // Make imported files findable by name
      createBinary: async (path: string, data: ArrayBuffer) => {
        const name = path.replace(/^.*\//, "");
        log.created.push(path);
        log.files[path] = data;
        MEDIA[name] = URL.createObjectURL(new Blob([data]));
        BYTES[name] = data;
        return { path, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, "") };
      },
    },
    fileManager: {
      // Obsidian's place for new attachments: the folder "添付" here; a duplicate name gets a number
      getAvailablePathForAttachment: async (name: string) => {
        const dot = name.lastIndexOf(".");
        let path = "添付/" + name;
        for (let n = 1; log.created.includes(path); n++) path = `添付/${name.slice(0, dot)} ${n}${name.slice(dot)}`;
        return path;
      },
      generateMarkdownLink: (file: any) =>
        file.extension && file.extension !== "md" ? "![[" + file.name + "]]" : "[[" + file.basename + "]]",
      renameFile: async (file: any, path: string) => {
        file.path = path;
        file.basename = path.replace(/^.*\//, "").replace(/\.md$/, "");
        await view.onRename(file);
      },
    },
  };
  const leaf: any = {
    app,
    containerEl,
    setViewState: async (viewState: any, eState?: any) => {
      state.viewStates.push(viewState);
      if (state.switches) await switchPane(viewState.type, eState);
    },
  };
  /** Changes the view of the map's pane as Obsidian does: the old view gives up the file, and a new one reads it. */
  const switchPane = async (type: string, eState?: any) => {
    const { file } = leaf.view;
    const text = leaf.view.getViewData();
    if (type === "markdown") {
      await view.onUnloadFile(file);
      await view.onClose();
      view.contentEl.replaceChildren();
      containerEl.querySelector(".view-actions")!.replaceChildren();
      const note = (leaf.view = new MarkdownView(leaf));
      note.file = file;
      // What the map saved while it was closed
      note.text = view.getViewData();
      note.mode = state.noteMode as "source" | "preview";
      if (eState) note.setEphemeralState(eState);
    } else await openMap(file, text);
    fire("layout-change");
  };
  const openMap = async (file: any, text: string) => {
    view = plugin.views[VIEW_TYPE](leaf);
    leaf.view = view;
    await view.onOpen();
    view.file = file;
    view.setViewData(text, true);
    view.canvas.focus();
  };
  const params = new URLSearchParams(location.search);
  // `?window=other`: the map in another window than the one the plugin was loaded in
  if (params.get("window") === "other") await moveToOtherWindow(containerEl);
  // `?device=phone` or `?device=tablet`: what Obsidian's mobile app reports
  const device = params.get("device");
  if (device === "phone" || device === "tablet") {
    Object.assign(Platform, { isDesktopApp: false, isDesktop: false, isMobileApp: true, isMobile: true, isPhone: device === "phone", isTablet: device === "tablet" });
    // The classes Obsidian puts on the body there, and the rules of its own CSS that reach the map's elements (copied from the
    // app.css of 1.16.2; add one here when a real device shows another)
    document.body.classList.add("is-mobile", device === "phone" ? "is-phone" : "is-tablet");
    const css = document.createElement("style");
    css.textContent = ".is-tablet button:not(.clickable-icon,.stepper-button){padding:4px 20px}";
    document.head.prepend(css);
  }
  const plugin: any = new (MindSweeperPlugin as any)(app, { id: "mind-sweeper" });
  // Most e2e tests are written for the shape with the "Default indentation" setting at 2 spaces (the first nested line in a note without indentation gets 2 spaces).
  // `?indent=` sets another value. The default (tab) is checked with data that lacks the field (an earlier version)
  plugin.stored = { defaultIndent: params.get("indent") ?? "space2" };
  // When a settings file from an earlier version remains
  if (params.get("legacy") !== null) plugin.stored = { layout: "both", nodeMaxWidth: 280 };
  await plugin.onload();
  const big = Number(params.get("big") ?? 0);
  const initial = params.get("empty") !== null ? "" : big ? bigSample(big) : SAMPLE;
  await openMap({ path: "検討メモ.md", basename: "検討メモ", extension: "md", parent: { isRoot: () => true, path: "/" } }, initial);

  // The bottom-right messages disappear with time, so keep a record of what was shown
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of Array.from(record.addedNodes)) {
        // Newly shown boxes, and texts replaced in place
        const toast = node instanceof HTMLElement ? node : node.parentElement;
        if (toast?.classList.contains("mind-sweeper-toast")) log.toasts.push(toast.textContent ?? "");
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  (window as any).h = { plugin, get view() { return view; }, leaf, log, state, app, FileSystemAdapter, TFile, SAMPLE, MEDIA_SAMPLE, moveToOtherWindow: () => moveToOtherWindow(containerEl), moveBack: () => moveBack(containerEl, home), text: () => view.getViewData(), fire, outline, openNote, showNote, customIcons };
}

void start();
