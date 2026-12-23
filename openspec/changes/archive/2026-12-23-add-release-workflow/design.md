## Context

Obsidian のプラグインは、`main.js` `manifest.json` `styles.css` の 3 ファイルを、保管庫の `.obsidian/plugins/<id>/` に置けば動く。コミュニティプラグインの一覧に載せるときは、GitHub のリリースに、この 3 ファイルをそのまま（zip とは別に）付ける決まりで、タグは `manifest.json` の `version` と同じ文字（`v` を付けない）にする。本人は、いずれ一覧に載せたいと言っている。

## Decisions

- **ふだんのビルドは、テストのワークフローの成果物にする。** ビルドの直後に 3 ファイルを `dist/mind-sweeper/` に集め、`actions/upload-artifact` で残す（名前は `mind-sweeper`。GitHub が zip にする）。テストが失敗しても、ビルドできていれば残す（試したいことがあるため）。保存は GitHub の既定の日数。
- **リリースは、タグの push で作る。** 別のワークフロー `release.yml`。タグは数字と点だけ（`[0-9]+.[0-9]+.[0-9]+`）。`v` つきのタグでは動かさない（Obsidian の決まりに合わせる）。
- **手順**: 取り出す → `npm ci` → タグと `manifest.json` の `version` を比べる（違えば失敗）→ ビルド → 単体テストと操作テスト → `mind-sweeper-<version>.zip`（中は `mind-sweeper/` のフォルダ）を作る → `gh release create` で、3 ファイルと zip を付けたリリースを作る。リリースノートは GitHub の自動生成。
- **権限**は、このワークフローだけ `contents: write`。テストのワークフローは `contents: read` のまま。
- **バージョンの上げ方は自動にしない。** `manifest.json` と `package.json` の `version` を手で上げてコミットし、同じ番号のタグを付ける。
- `versions.json`（コミュニティプラグインの一覧が見る、版ごとの最低の Obsidian の版）は、一覧に載せるときに足す。

## Risks / Trade-offs

- リリースのワークフローは、タグを付けるまで動かせない → 手順の検査（タグと version の比較、zip の中身）は、手元で同じコマンドを流して確かめる。
