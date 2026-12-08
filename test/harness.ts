// プラグインをブラウザ上で動かすためのテスト用の土台。Obsidian の代わりに obsidian-mock.ts を使う。
/* eslint-disable @typescript-eslint/no-explicit-any */
import HeadingMindmapPlugin from "../src/main";
import { VIEW_TYPE } from "../src/view";
import { log } from "./obsidian-mock";

const SAMPLE = `---
tags: [dx, tooling]
---

社内向けマインドマップツールの検討メモ。

# 目的

- Markdown をそのままマップで編集する
- Git の差分を小さく保つ

# 仕様

## ツリー構造

見出し \`#\` 〜 \`######\` だけをノードにする。

## 本文

- 箇条書き
  - 入れ子も可
- 段落・コードブロック

\`\`\`sh
# これはコメント
npm run build
\`\`\`

## 書き戻し

変更のない部分は **元のまま** 出力する。

# 操作

## キーボード
- Tab: 子ノード
- Enter: 兄弟ノード
- F2: タイトル編集

## マウス
- ドラッグで移動
- ホイールでスクロール

# 今後

## 自動で開く設定
## モバイル対応
## [[関連ノート]] へのリンク
`;

async function start() {
  const containerEl = document.querySelector<HTMLElement>(".workspace-leaf-content")!;
  const app: any = {
    scope: {},
    workspace: {
      on: () => ({}),
      getLeavesOfType: () => [leaf],
      getActiveViewOfType: () => view,
      getLeaf: () => leaf,
      openLinkText: async (href: string) => void log.opened.push(href),
    },
    vault: { on: () => ({}), getAbstractFileByPath: () => null },
    fileManager: {
      renameFile: async (file: any, path: string) => {
        file.path = path;
        file.basename = path.replace(/^.*\//, "").replace(/\.md$/, "");
        await view.onRename(file);
      },
    },
  };
  const leaf: any = { app, containerEl };
  const plugin: any = new (HeadingMindmapPlugin as any)(app, { id: "heading-mindmap" });
  await plugin.onload();
  const view: any = plugin.views[VIEW_TYPE](leaf);
  leaf.view = view;
  await view.onOpen();
  view.file = { path: "検討メモ.md", basename: "検討メモ", extension: "md", parent: { isRoot: () => true, path: "/" } };
  const initial = new URLSearchParams(location.search).get("empty") !== null ? "" : SAMPLE;
  view.setViewData(initial, true);
  view.canvas.focus();

  (window as any).h = { plugin, view, log, SAMPLE, text: () => view.getViewData() };
}

void start();
