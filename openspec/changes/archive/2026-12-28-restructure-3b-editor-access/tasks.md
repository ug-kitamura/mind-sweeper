# Tasks

動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、`node test/compare-builds.cjs origin/main` で前後の控えが同じ）。

## 3b. 段 3 の後半: `editor` に書けるのは、コマンド係だけ（PR 3b）

- [x] 3b.1 `editor` に読み取り専用の型を足し、土台が部品に見せる `editor` をその型にする
- [x] 3b.2 部品が `editor` を直接書き換えている所を、コマンド係を通す形に置き換える。入力中の欄の片付け、見える所へ寄せる、画面の更新を、コマンド係の 1 か所にする。入力欄の部品には、入力の始まりと終わりだけの型を渡す
- [x] 3b.2b 引数のある操作（パネルのアイコン、種類の切り替え）を、コマンド係の同じ入口を通す形にするかを決める（前半の設計 Decisions 1 で、後半へ送った。`openspec/changes/archive/2026-12-27-restructure-3-commands/design.md`）
- [x] 3b.3 ポインターの部品に書き換えを書くと、ビルドが失敗することを確かめる
- [x] 3b.4 構成の確かめに足す: `ui` で書ける `Editor` を読める場所。破ると失敗することを確かめる
- [x] 3b.5 文書: `docs/design-notes.md`、`AGENTS.md`
- [x] 3b.6 確かめ一式が通る。PR を出し、GitHub Actions が通る（確かめ一式は通った。PR を出す事と GitHub Actions の確かめは、このあと計画役が行う）
- [x] 3b.7 仕様を同期して、この変更を archive する（Sonnet）。GitHub Actions が全部通ったら、PR をマージする（仕様の同期と archive は済んだ。GitHub Actions の確かめと PR のマージは、このあと計画役が行う）
