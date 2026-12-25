## Why

Obsidian のコミュニティに公開する準備として、画面の文言の言語を、使う人が Mind Sweeper の設定で選べるようにする。今は Obsidian の言語に自動で合わせるだけで、英語の Obsidian で日本語の文言を使う（またはその逆）ことができない。

本人の言葉（2026-12-25 15:31）: 「mind sweeper のメニューから、言語設定を日本語に切り替えることで、メニューやヘルプなどを日本語に切り替えられるようにしたい。（規定は英語）」

2026-12-25 16:56 に、3 択（Obsidian に合わせる / English / 日本語）で既定を「Obsidian に合わせる」にする案を本人が了承した。日本語の Obsidian の人は最初から日本語、それ以外の人は英語になる。

## What Changes

- 設定に「言語」を足す。選べるのは「Obsidian に合わせる」（既定）、「English」、「日本語」
- 「Obsidian に合わせる」は今までと同じ動き（Obsidian の言語が日本語なら日本語、それ以外は英語）
- 設定を変えると、設定の画面、メニュー、右下のメッセージ、新しく開くマップは、すぐに選んだ言語になる。コマンドの名前、リボンのボタン、すでに開いているマップのボタンは、Obsidian を読み込み直したあとに変わる（設定の説明に、そう書く）

## Capabilities

### New Capabilities

なし

### Modified Capabilities

- `obsidian-integration`: 「文言の言語」に、設定での選択を足す

## Impact

- `src/ui/i18n.ts`（言語の決め方、文言 4 つ）、`src/obsidian/stored-data.ts`（`language`）、`src/obsidian/settings-tab.ts`、`src/obsidian/plugin.ts`
- `data.json` に `language` が増える（無ければ `auto`。前の版の `data.json` はそのまま読める）
- `README.md` の「設定」
