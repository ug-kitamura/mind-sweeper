// プラグインをブラウザ上で動かすためのテスト用の土台。Obsidian の代わりに obsidian-mock.ts を使う。
/* eslint-disable @typescript-eslint/no-explicit-any */
import MindSweeperPlugin from "../src/main";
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
  const params = new URLSearchParams(location.search);
  const plugin: any = new (MindSweeperPlugin as any)(app, { id: "mind-sweeper" });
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

  (window as any).h = { plugin, view, log, SAMPLE, text: () => view.getViewData() };
}

void start();
