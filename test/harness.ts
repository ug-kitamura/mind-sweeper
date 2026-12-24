// プラグインをブラウザ上で動かすためのテスト用の土台。Obsidian の代わりに obsidian-mock.ts を使う。
/* eslint-disable @typescript-eslint/no-explicit-any */
import MindSweeperPlugin from "../src/main";
import { VIEW_TYPE } from "../src/obsidian/view";
import { FileSystemAdapter, TFile, log } from "./obsidian-mock";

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

/** 反応の速さを測るための大きなノート。 */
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

/** 保管庫にあるノート（「[[」の候補になる）。 */
const NOTES = ["関連ノート.md", "検討メモ.md", "議事録/2026-12-01 定例.md", "議事録/2026-12-08 定例.md", "設計/関連する調査.md", "README.md"].map(
  (path, i) => {
    const name = path.replace(/^.*\//, "");
    const folder = path.includes("/") ? path.replace(/\/[^/]*$/, "") : "/";
    return {
      path,
      basename: name.replace(/\.md$/, ""),
      extension: "md",
      stat: { mtime: 1000 - i },
      parent: { isRoot: () => folder === "/", path: folder },
    };
  },
);

/** 保管庫にある画像と動画（名前 → テスト用のファイル）。mp4 は、テストのブラウザで再生できる webm で代用する。 */
const MEDIA: Record<string, string> = {
  "構成図.png": "fixtures/diagram.png",
  "wide.jpg": "fixtures/wide.jpg",
  "操作.gif": "fixtures/anim.gif",
  "demo.mp4": "fixtures/clip.webm",
};

/** 画像と動画の埋め込みのあるノート。 */
const MEDIA_SAMPLE = `# 図

- 構成の図 ![[構成図.png]]
- 写真 ![横長](img/wide.jpg) と ![[構成図.png|200]]

## 動き

- デモ ![[demo.mp4]]
- 操作 ![[操作.gif]]
- 無い ![[無い.png]]
- \`![[構成図.png]]\` と書く
`;

async function start() {
  const containerEl = document.querySelector<HTMLElement>(".workspace-leaf-content")!;
  /** サイドバーを触ったあとのように、操作中のペーンがノートでない状態にする。 */
  const state = { sidebar: false, viewStates: [] as any[], vaultHandlers: {} as Record<string, (...args: any[]) => void> };
  const app: any = {
    scope: {},
    workspace: {
      on: () => ({}),
      getLeavesOfType: () => [leaf],
      getActiveViewOfType: (type: any) => (!state.sidebar && leaf.view instanceof type ? leaf.view : null),
      getMostRecentLeaf: () => leaf,
      getLastOpenFiles: () => ["議事録/2026-12-08 定例.md"],
      getLeaf: () => leaf,
      openLinkText: async (href: string) => void log.opened.push(href),
    },
    metadataCache: {
      // 保管庫にある画像と動画。パスの最後の名前で探す
      getFirstLinkpathDest: (link: string) => {
        const name = link.replace(/^.*\//, "");
        if (!MEDIA[name]) return null;
        return { path: name, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, ""), resource: MEDIA[name] };
      },
    },
    vault: {
      getResourcePath: (file: any) => file.resource,
      on: (name: string, fn: (...args: any[]) => void) => {
        state.vaultHandlers[name] = fn;
        return {};
      },
      getAbstractFileByPath: (path: string) => (log.created.includes(path) ? { path } : null),
      getMarkdownFiles: () => NOTES,
      // 取り込んだファイルは、名前で見つかるようにしておく
      createBinary: async (path: string, data: ArrayBuffer) => {
        const name = path.replace(/^.*\//, "");
        log.created.push(path);
        log.files[path] = data;
        MEDIA[name] = URL.createObjectURL(new Blob([data]));
        return { path, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, "") };
      },
    },
    fileManager: {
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
    setViewState: async (viewState: any) => void state.viewStates.push(viewState),
  };
  const params = new URLSearchParams(location.search);
  const plugin: any = new (MindSweeperPlugin as any)(app, { id: "mind-sweeper" });
  // 操作テストの多くは、設定「既定の字下げ」が空白 2 つのときの形で書いてある（字下げの無いノートに、初めて入れ子を書くと空白 2 つ）。
  // `?indent=` で、ほかの値にできる。既定の値（タブ）は、項目の無いデータ（以前の版）で見る
  plugin.stored = { defaultIndent: params.get("indent") ?? "space2" };
  // 以前の版の設定ファイルが残っている場合
  if (params.get("legacy") !== null) plugin.stored = { layout: "both", nodeMaxWidth: 280 };
  await plugin.onload();
  const view: any = plugin.views[VIEW_TYPE](leaf);
  leaf.view = view;
  await view.onOpen();
  view.file = { path: "検討メモ.md", basename: "検討メモ", extension: "md", parent: { isRoot: () => true, path: "/" } };
  const big = Number(params.get("big") ?? 0);
  const initial = params.get("empty") !== null ? "" : big ? bigSample(big) : SAMPLE;
  view.setViewData(initial, true);
  view.canvas.focus();

  // マップの右下のメッセージは、時間で消えるので、出た物を控えておく
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of Array.from(record.addedNodes)) {
        // 新しく出た箱と、その場で入れ替わった文
        const toast = node instanceof HTMLElement ? node : node.parentElement;
        if (toast?.classList.contains("mind-sweeper-toast")) log.toasts.push(toast.textContent ?? "");
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  (window as any).h = { plugin, view, log, state, app, FileSystemAdapter, TFile, SAMPLE, MEDIA_SAMPLE, text: () => view.getViewData() };
}

void start();
