# Tasks

動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、`node test/compare-builds.cjs origin/main` で前後の控えが同じ）。

## 3. 段 3 の前半: コマンドの表と、並びの表（PR 3）

- [x] 3.1 今のメニューの中身（1 つ選択、根、コード・引用・表、複数選択。項目、絵、区切り、使えるか、文言）と、マップのメニュー、ヘッダー、ペインのメニュー（絵、節）、マップの上のボタン（端末ごと）を、今のコードを流して控えに取り、単体テストに写す（先に書く）。ペインのメニューの絵・区切り・節は、画面の比べでは見えないので、ここで写した単体テストが頼り
- [x] 3.2 `src/ui/rules/commands.ts`（コマンドの表）と `src/ui/rules/surfaces.ts`（並びの表、表示の操作の順）を作る。キーの表の `Command` を、コマンドの表の名前にする。端末の表の `header` `paneMenu` `mapButtons` を、コマンドの名前の並びにする。3.1 のテストが通る
- [x] 3.3 コマンド係に、実行の入口 `run` と、状況を答える `state` を作る。キーの部品の `switch` を移す。ホストが実行する操作は、同じ名前でホストの窓口へ渡す
- [x] 3.4 クリップボードの読み書きを `obsidian/menus.ts` から `ui` のクリップボードの部品へ移し、コピー・切り取り・貼り付けをコマンドにする
- [x] 3.5 `obsidian/menus.ts` を、並びの表を描く形にする（ノードのメニュー、マップのメニュー）。まとめ役の、メニューのための取り次ぎを消す（操作のテストが呼ぶ名前は残す）
- [x] 3.6 `obsidian/view.ts` を分ける（`host.ts`、`chrome.ts`）。ヘッダーのボタンとペインのメニューを、端末の表の並びから作る。下のバーの見張りを `bottom-inset.ts` へ寄せる
- [x] 3.7 マップの上のボタン（元に戻す、やり直す、編集）を、並びから作る 1 つの部品にする（DOM は変えない）
- [x] 3.8 `obsidian/plugin.ts` の Obsidian のコマンドを、表から登録する（`id` は変えない）
- [x] 3.9 文書: `docs/design-notes.md`（操作を足すとき、入口を足すときに直す所）、`AGENTS.md`
- [x] 3.10 確かめ一式が通る。PR を出し、GitHub Actions が通る（確かめ一式は通った。PR を出す事と GitHub Actions の確かめは、このあと計画役が行う）
- [x] 3.11 仕様を同期して、この変更を archive する（Sonnet）。GitHub Actions が全部通ったら、PR をマージする（仕様の同期と archive は済んだ。GitHub Actions の確かめと PR のマージは、このあと計画役が行う）
