# Tasks

どの段階も、動きは変えない。見つけた不具合は直さずに `docs/backlog.md` に書く。「確かめ一式」は、`design.md` の Decisions 11 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作テスト 128 ステップ、実ノートの完全一致、画面の比べ）。

## 1. 段階 1: domain の層と、構成の確かめ（PR 1）

- [x] 1.1 `test/check-structure.mjs` と `npm run check:structure` を足す（層の置き場所、依存の向き、`obsidian` と html-to-image を読める場所、木を変える関数を読める場所、import の輪、500 行、「まだ組み替えていないファイル」の一覧）。わざと違反を 1 つずつ足して、ファイルの名前・行・決まりが出て失敗することを確かめる
- [x] 1.2 DOM の型を読み込まない型検査（`tsconfig.core.json`）を `npm run build` に足す。`src/domain/` に `document` を書くと、ビルドが失敗することを確かめる
- [x] 1.3 `.github/workflows/test.yml` と `release.yml` で `check:structure` を流す。PR のワークフローに、その手順が出て通ることを確かめる
- [x] 1.4 `model.ts` `ops.ts` `markdown.ts` `layout.ts` `media.ts` `links.ts` を `src/domain/` へ移し、`markdown.ts`（655 行）と `model.ts` を役割で分ける（中身は変えない）。`isContainer` の 3 つの写しを 1 つにする。今の単体テスト 33 と、実ノートの完全一致が通る
- [x] 1.5 `icons.ts` を、一覧と行頭の絵文字の読み書き（`domain`）と、線画を画面に入れる所（`ui`）に分ける。`src/domain/` が DOM の型なしの型検査を通る
- [x] 1.6 `canvas.ts` から、画面に触らない決まりを `domain` へ切り出し、`canvas.ts` はそれを呼ぶ形にする: 移動先の計算、選択の並びの計算、検索の一致、折りたたみの覚え方、ファイル名とフォルダの決まり。切り出した関数に単体テスト（`test/domain.test.ts`）を足す。`canvas.ts` の動きが今と同じことは、操作テストと画面の比べで見る（今の決まりはクラスの中にあり、切り出す前には画面なしで試せないため）
- [x] 1.7 `npm run test:unit` が、`test/` の単体テストを全部流すようにする。流れたテストの数が出る
- [x] 1.8 文書: `docs/design-notes.md` の「ソースの構成」と節の見出しのファイル名、`AGENTS.md` の「構成」「コマンド」「進め方の決まり」（`src/core/` の行を、層の決まりと、この変更への案内に替える。100 行以内）を、この段階の形に直す
- [x] 1.9 確かめ一式が通る。PR を出し、GitHub Actions が通る
- [x] 1.10 実物: ビルドを保管庫のプラグインへ入れ（直前のビルドを控える）、AI が段階 1 の一覧（開く、足す、書く、保存、開き直す）を確かめ、結果を `docs/verification.md` に書く

## 2. 段階 2: editor の層（PR 2）

- [x] 2.1 今の `canvas.ts` の、入力の確定の呼び出し（25 か所）と、選択を書き換える所（13 か所）を、命令ごとの表に書き出し、`design.md` に足す（どの命令が、入力中の欄を「確定する・捨てる・そのまま」にするか）
- [x] 2.2 `src/editor/` に、状態の持ち主と命令の流れを作る（文書、索引、選択、元に戻す記録、下書き、見るだけのモード、折りたたみ）。まだ `canvas.ts` からは使わない。単体テスト（`test/editor.test.ts`）: 命令ごとのあとの Markdown と選択、元に戻す・やり直す、下書きは確定まで書き出さない、見るだけのモードではどの命令も断る、知らせは 1 回
- [x] 2.3 `canvas.ts` の木を変える道（`mutate` `commit` `insertNew` `restore`、元に戻す、足す、消す、動かす、貼る、書式、アイコン、チェック）を、`editor` の命令に置き換える。操作テスト 128 ステップが、中身を変えずに通る
- [x] 2.4 選択と折りたたみを `editor` に移し、`canvas.ts` は知らせを受けて画面を合わせる形にする。`canvas.ts` に、選択を直接書き換える所が残っていないことを、検索で確かめる
- [x] 2.5 1 行の入力の確定の判断と、コード・引用・表の確定を、`editor` の命令に移す。単体テストを足す（記号だけの行、空のまま確定、種類が変わる入力、ルートの名前、下書きの取り消し）
- [x] 2.6 入力中の欄の片付けを、命令の流れの最初の 1 か所にする。`endEditing` の呼び出しが、入力欄のコードの外に残っていないことを、検索で確かめる。2.1 の表のとおりに動くことを、操作テストと単体テストで確かめる
- [x] 2.7 木を、外からは読み取り専用の型で見せる。`canvas.ts` に `node.text = …` を書くと、ビルドが失敗することを確かめる。構成の確かめで、木を変える関数を読めるのが `editor` だけになっている
- [x] 2.8 文書: `docs/design-notes.md` の「ソースの構成」に `editor` の層（状態の持ち主、命令の流れ）を足す。見つけた不具合を `docs/backlog.md` に書く
- [x] 2.9 確かめ一式が通る。PR を出し、GitHub Actions が通る
- [x] 2.10 実物: AI が段階 2 の一覧（編集の全部、外で書き換えたファイルの読み直し、保存）を確かめ、結果を `docs/verification.md` に書く。日本語入力は、本人が見る物として一覧に残す

## 3. 段階 3: ui の層（PR 3）

- [x] 3.1 表示を部品にして `src/ui/parts/` へ移す: ノードの要素（`node-renderer.ts`）、サムネイル（`node-media.ts`）、線（`edges.ts`）、レイアウトと動き（`layout-runner.ts`）、表示位置（`viewport.ts`。倍率、送る、合わせる、ホイール、表示の状態）。操作テストが通り、画面の比べ（DOM の形と位置）が前と同じ
- [x] 3.2 入力を部品にする: 1 行と複数行の入力欄（`inline-editor.ts`）、範囲と書式（`field-range.ts`）、「[[」の候補（`link-suggest.ts`）。入力欄のコード（`keyCode` 229、`execCommand`）は、中身を変えずに `src/ui/text-field.ts` へ移す。Lint の警告が 4 件のまま
- [x] 3.3 操作を部品にする: ポインター（`pointer.ts`。押す、運ぶ、長押し、右クリック）、クリップボード（`clipboard.ts`）、ファイルとリンクの持ち込み（`file-drop.ts`）、画面からの命令（`commands.ts`）
- [x] 3.4 キーとモードの表（`src/ui/keymap.ts`）を作り、`handleKey` `presentKey` `searchKey` `formatKey` を、表からの振り分け（`parts/keyboard.ts`）に置き換える。Obsidian に登録するキーを表から作り、`view.ts` の手書きの一覧を無くす。単体テスト（`test/keymap.test.ts`）: 登録するキーが今の 37 個と同じ並び、場面ごとに全部のキーと修飾キーの組で前の条件と同じ働き、プレゼン中に止めるキーが今と同じ
- [x] 3.5 メッセージ（`parts/messages.ts`）、検索（`search-bar.ts` `parts/search-controller.ts`）、エクスポートの絵（`export-image.ts` `parts/exporter.ts`）、パネル（`palette.ts` `parts/tool-panel.ts`）、モーダル（`viewer.ts`）、文言（`i18n.ts`）を `src/ui/` へ移す。外への窓口 `CanvasHost`（15 個）を、目的ごとの 8 つの窓口（`MapHost`）に分ける
- [x] 3.6 まとめ役（`src/ui/mind-map.ts`）だけが部品をつなぐ形にし、`src/core/` を無くす。構成の確かめに「部品は、ほかの部品とまとめ役を import しない」を足す（仕様 `architecture` に要件を足す）。部品の間に import の輪が無く、`src/ui/` のどのファイルも 500 行以内（いちばん大きいのは `ports.ts` の 360 行）
- [x] 3.7 文書: `docs/design-notes.md` の「ソースの構成」と、各節の見出しのファイル名を直す。`AGENTS.md` の構成を直す。見つけた不具合を `docs/backlog.md` に書く（この段階では、新しく見つけた物は無い）
- [x] 3.8 確かめ一式が通る。PR を出し、GitHub Actions が通る
- [x] 3.9 実物: AI が段階 3 の一覧（キー、Obsidian のホットキーとの優先、メニューのキー、ドラッグ、長押し、右クリック、クリップボード、ファイルのドロップ、検索、モーダル、エクスポートの絵）を確かめ、結果を `docs/verification.md` に書く

## 4. 段階 4: obsidian の層（PR 4）

- [x] 4.1 `view.ts`（642 行）を分けて `src/obsidian/` へ移す: ビュー、メニュー、プレゼンの画面、ファイルの取り込み、エクスポートの保存、リンクの候補。操作テストが通る
- [x] 4.2 `main.ts` を、プラグイン本体と、覚えておく物（`data.json`）に分ける。`src/main.ts` は入り口だけにする。前のビルドで作った `data.json`（設定、折りたたみ、表示の状態）が、そのまま読めて、書き出した形も同じ
- [x] 4.3 プレゼン中かどうかの持ち主を `editor` の 1 か所にする（`view.ts` との二重持ちを無くす）。プレゼンの操作テストが通る
- [x] 4.4 写しを無くす: ノートのフォルダの計算（5 か所）、ファイル名に使えない字（3 か所）。1 つの関数を呼ぶ形にする（名前の決まりは `domain/names.ts` に置いて単体テストを足す。Obsidian に聞く事は `obsidian/vault-paths.ts`）
- [x] 4.5 「まだ組み替えていないファイル」の一覧を空にし、その仕組みを `test/check-structure.mjs` から消す。`npm run check:structure` が、例外なしで通る
- [x] 4.6 文書: `docs/design-notes.md` の「ソースの構成」を仕上げる（層の役割、仕様ごとの受け持ちのファイルの表）。`AGENTS.md` の「構成」を 4 つの層に直し、途中の案内を消す（100 行以内）
- [x] 4.7 確かめ一式が通る。PR を出し、GitHub Actions が通る
- [x] 4.8 実物: AI が段階 4 の一覧（開く・閉じる・名前の変更、折りたたみと表示の状態の復元、設定、プレゼン（全画面）、エクスポートの保存、ファイルの一覧からのドラッグ、リンクの候補）を確かめ、結果を `docs/verification.md` に書く

## 5. 段階 5: 名前（PR 5）

- [x] 5.1 CSS のクラスと変数の接頭辞 `hmm-` を `mind-sweeper-` に置き換える（`src/` `styles.css` `test/e2e.cjs` `docs/design-notes.md` を一度に、機械的に）。置き換えの前後で、画面の比べ（接頭辞を読み替えた DOM の形と位置が完全に同じ、絵は描画のゆらぎの範囲）が通る
- [x] 5.2 構成の確かめに「`hmm-` が `src/` と `styles.css` に残っていない」を足す。`hmm-` のクラスを足すと失敗することを確かめる
- [x] 5.3 ソースに、前の名前の名残（`MindMap…` など）が残っていないことを、検索で確かめる。ビューの種類の id、`data.json` の項目、コマンドの id は変わっていない
- [x] 5.4 確かめ一式が通る（操作テストは、クラス名の置き換えだけで通る）
- [x] 5.5 実物: AI が段階 5 の一覧（明るいテーマと暗いテーマ、選択、ドロップの目印、プレゼン）を確かめ、結果を `docs/verification.md` に書く
- [x] 5.6 `openspec validate restructure-architecture --strict` が通る。PR を出し、GitHub Actions が通る

## Workflow follow-up

- 各段階の PR は、実物での確かめのあと、本人が日本語入力と手ざわりを見てからマージする（段階 1 のあと、本人の言葉で、GitHub のテスト、AI の実物の確かめ、本人の OK がそろえば AI がマージしてよい事になった）。
- 段階の PR が開いている間は、ほかの変更で `src/` を触らない。
- 最後の PR で、この変更を archive し、仕様 `architecture` を `openspec/specs/` に入れる。
