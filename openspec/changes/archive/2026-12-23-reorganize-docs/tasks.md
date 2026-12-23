## 1. 洗い出し

- [x] 1.1 `AGENTS.md` の「決定済みの仕様」と `README.md` を、`openspec/specs/` の 11 個と 1 つずつ突き合わせ、仕様に無い動きの決まりを挙げる（`design.md` の表）
- [x] 1.2 挙げた決まりが今のコードでそのとおり動くことを確かめる（下線式の見出し、コメント、飛び階層、行頭の記号、取り込みの「元に戻す」、エクスポートの上限、設定の範囲）

## 2. 仕様

- [x] 2.1 `markdown-node-mapping`: 下線式の見出しとコメント、飛び階層、範囲の書式と行頭の記号
- [x] 2.2 `obsidian-integration`: 設定
- [x] 2.3 `media`: 取り込みの「元に戻す」
- [x] 2.4 `export`: 余白と大きさの上限、絵にできない物の扱い
- [x] 2.5 `documentation`（新規）: README（読む人、並び、書かない物、ファイルと通信）、AGENTS.md、書く場所の分け方

## 3. 文書

- [x] 3.1 `docs/design-notes.md`（作りの理由、試してやめたこと、ソースの構成）
- [x] 3.2 `docs/verification.md`（検証の状況、実機で確かめること）
- [x] 3.3 `docs/backlog.md`（候補）
- [x] 3.4 `AGENTS.md` を入り口だけにする
- [x] 3.5 `README.md` を説明書に書き直す。画面の絵 `assets/screenshot.png`

## 4. 確かめ

- [x] 4.1 README のキー・メニュー・設定の名前が、仕様と文言（`src/i18n.ts`）に合っている
- [x] 4.2 `npm run lint`、`npm run build`、`npm run test:unit`、`npm run test:e2e`
- [x] 4.3 `openspec validate reorganize-docs --strict`、archive
