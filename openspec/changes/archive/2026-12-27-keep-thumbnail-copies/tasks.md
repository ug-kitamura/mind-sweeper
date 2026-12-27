## 1. 写しを覚える（ui、obsidian）

- [x] 1.1 `ui/ports.ts`: `MediaItem.link`、`ResourcePort.readMedia`
- [x] 1.2 `obsidian/view.ts`: 保管庫の画像を読む（外のアドレスと動画は読まない）
- [x] 1.3 `ui/parts/node-media.ts`: 読み込みが済んだら写しを作って覚える。写しがあれば canvas に描く。200 個まで
- [x] 1.4 `ui/mind-map.ts`: 閉じるときに写しを捨てる

## 2. テスト

- [x] 2.1 操作テスト: 畳んで開き直すと、サムネイルが最初から最後の大きさで出て、置き直しで幅が変わらない
- [x] 2.2 操作テスト: 写しのサムネイルもクリックでモーダルが開く。gif と動画には ▶ が付く
- [x] 2.3 操作テスト: 写しのサムネイルがエクスポートの絵に入る

## 3. 文書と確かめ

- [x] 3.1 `docs/design-notes.md`、`docs/verification.md`
- [x] 3.2 Lint、ビルド、構成、単体、操作のテスト
- [x] 3.3 作者の確かめのあと、archive
