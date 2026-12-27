## Why

マップの右上のヘルプのボタンは、丸の中の「？」（lucide `circle-question-mark`）。作者（2026-12-27）: 「ちょっと違和感があります。？が小さくて見えづらい」。丸に囲まれる分、「？」そのものは小さくしか描けない。ノードに付ける ❗ ❓ は、同じ日に丸なし（lucide `exclamation-mark`、`question-mark`）に変えてあり、ヘルプのボタンだけが丸付きのまま残っている。

作者は `question-mark`（丸なし）と `square-slash` を挙げ、`question-mark` に決めた（2026-12-27）。`square-slash` は「/」でコマンドを呼ぶ印に見えやすく、ヘルプだと気づかれにくい。

## What Changes

- ヘルプのボタンの絵を、丸なしの「？」（lucide `question-mark` の形）に変える。丸が無い分、「？」が大きく見える。ノードの ❓ と同じ形。
- 場所、名前（「キーボードショートカット」）、押したときの働き、プレゼン中に出さないことは、今のまま。
- 絵は、プラグインが自分の絵として Obsidian に登録する。Obsidian が持つ絵の名前に頼らないので、どの版の Obsidian でも同じ絵になる（古い版は `question-mark` を持っていない）。

## Impact

- 仕様 `obsidian-integration`: 要件「Help button and the table of keyboard shortcuts」の絵の説明を変える。
- コード: `obsidian/view.ts`（絵の名前と中身。版ごとに名前を探す `helpIcon` は無くなる）、`obsidian/plugin.ts`（絵の登録と片付け）。
- テスト: 操作（`test/e2e.cjs`、`test/obsidian-mock.ts`）。
- 文書: `docs/design-notes.md`、`docs/verification.md`。README は変えない（画面の絵にヘッダーは写っていない。ヘルプのボタンの絵の説明も無い）。
