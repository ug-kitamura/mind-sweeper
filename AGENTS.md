# Mind Sweeper（Obsidian プラグイン）

Markdown ノートを、見出し・箇条書き・文をノードとする左から右のマインドマップとして表示・編集する Obsidian プラグイン。
マップ上の編集は `.md` にそのまま書き戻す。

このファイルは小さく保つ。仕様・作りの理由・経緯は、ここに書き足さず、下の置き場所に書く。

## どこに何があるか

| 知りたいこと | 置き場所 |
| --- | --- |
| 動きの決まり（仕様の正本） | `openspec/specs/`（機能ごと） |
| 変更の記録（提案、設計、仕様の差分） | `openspec/changes/archive/` |
| なぜそう作ったか、試してやめたこと、ソースの構成 | `docs/design-notes.md` |
| Obsidian の実物で確かめたこと・確かめること | `docs/verification.md` |
| これからの候補 | `docs/backlog.md` |
| 使う人のための説明書 | `README.md` |

## 進め方の決まり

- 変更は、必ず openspec の変更（提案、設計、仕様の差分、作業の一覧）を先に書き、決まりが変わるたびに直しながら実装する。実装のあとにまとめて書かない。終わったら archive して `openspec/specs/` に反映する。
- `openspec/specs/` にある決まりと、`docs/design-notes.md` で「本人」が決めたとある値は、変える前に必ず本人に確認する。
- コードを直す前に、`docs/design-notes.md` の触る所の節を読む（実物でつまずいた落とし穴が書いてある）。作りの理由が新しくできたら、そこに足す。
- 使い方が変わったら `README.md` を直す。README は Obsidian を使い始めた人のための説明書なので、細かい決まりや作りの話は書かない（`openspec/specs/documentation`）。
- Obsidian の実物でしか分からない点は、`docs/verification.md` に足す。
- ソースは 4 つの層。層の決まり（依存の向き、外の物に触れる場所、部品どうしの import、1 ファイル 500 行）と、CSS のクラスと変数の接頭辞（`mind-sweeper-`）は `npm run check:structure` が、例外なしで見る。組み替え（`openspec/changes/restructure-architecture`）の段階の PR が開いている間は、ほかの変更で `src/` を触らない。
- ビルドに入る物を足したとき、版を上げたときは、`THIRD-PARTY-NOTICES.md` を直す（名前、著作権の表示、ライセンスの全文。文は元のファイルから写す）。
- Lint は、誤り 0、警告はわざと残した 4 件まで。警告は行のコメントでは切れない（公式の設定が許していない）。新しい所で `keyCode` `execCommand` `innerHTML` を使わない。
- `src/domain/` の決まりや `src/editor/` の命令を足す・変えるときは、単体テストも足す。`src/ui/` の挙動を変えたら、操作テストも足す。キーを足す・変えるときは、キーの表（`src/ui/keymap.ts`）を直す。

## コマンド

```sh
npm install
npm run build      # 型チェック + main.js の出力
npm run dev        # 監視ビルド
npm run lint       # Obsidian の公式のルール。誤り 0、警告は 4 件まで
npm run check:structure  # ソースの構成の決まり（層、依存の向き、部品どうしの import、1 ファイル 500 行、CSS の接頭辞）
npm run test:unit  # 画面を使わないテスト（Markdown、木、移動先、選択、検索、編集の命令、キーの表。ランダムテストを含む）
npm run test:e2e   # ブラウザでの操作テスト。初回だけ npx playwright install chromium が必要
```

- 変更したら `npm run lint` と `npm run build` と `npm run check:structure` と両方のテストを通す。コミットの前に、必ず `npm run lint` を流す（コミット前フックは無い）。
- プルリクエストでは GitHub Actions（`.github/workflows/test.yml`）が同じ物を実行し、ビルドした 3 ファイルを成果物 `mind-sweeper` として残す。
- リリース: `manifest.json` と `package.json` の `version` を手で上げてコミットし、同じ番号のタグ（`0.2.0` の形。`v` は付けない）を push すると、`.github/workflows/release.yml` がリリースを作る。
- 実際のノートでの確認: `npx esbuild test/roundtrip-files.ts --bundle --platform=node --outfile=test/.out/roundtrip-files.cjs && node test/.out/roundtrip-files.cjs <保管庫のフォルダ>` で、全ファイルが無変更で完全一致するかを見られる。
- openspec の道具: `npx -y @fission-ai/openspec@latest`（`validate <変更の名前> --strict`、`archive <変更の名前> -y`）。

## 構成

- `src/domain/` — Markdown と木の決まり（解析と書き戻し、木の操作、レイアウト、移動先、選択、検索）。画面も Obsidian も使わない
- `src/editor/` — 開いているノートの状態の持ち主（文書、選択、元に戻す記録）と、木を変える命令。木を変える道はここだけ。画面も Obsidian も使わない
- `src/ui/` — 画面と操作。まとめ役（`mind-map.ts`）が、部品（`parts/`）を作ってつなぐ。部品どうしは import せず、窓口の型（`ports.ts`）で受け取る。キーは 1 つの表（`keymap.ts`）。`obsidian` を import しない
- `src/obsidian/` — Obsidian とのつなぎ（プラグイン、ビュー、設定、覚えておく物、メニュー、プレゼンの画面、ファイルの取り込み、エクスポートの保存）。`obsidian` と `electron` を import できるのは、ここだけ。入り口は `src/main.ts`
- `styles.css` — 見た目。色や文字サイズは Obsidian のテーマ変数を使う
- `test/` — 単体テスト、ブラウザでの操作テスト、実際のノートでの確認
- `openspec/` `docs/` — 上の表のとおり

ファイルごとの役割は `docs/design-notes.md` の「ソースの構成」。
