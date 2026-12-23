## Why

Obsidian のコミュニティへの登録の準備（本人、2026-12-23「オープンソースチェック」）。同梱している物のライセンスは、`add-license-and-author` のときに手で確かめた（html-to-image は MIT、Lucide の線画の形は ISC と MIT）。今後、依存を足したときに気づける仕組みが無い。grill の 8 問目で、本人が「自動チェックを足す」を選んだ（2026-12-24 3:30）。

## What Changes

- `npm run check:licenses` を足す。配る物（`main.js`）に入る依存のすべてについて、ライセンスが許した物の中にあること、`THIRD-PARTY-NOTICES.md` に名前と版の見出しがあることを確かめる。
- PR と main への push、リリースのタグのたびに、GitHub Actions で流し、合わなければ失敗にする。
- `add-security-checks` で足した「html-to-image の版と `THIRD-PARTY-NOTICES.md` の突き合わせ」は、これに置き換える（同じことを、すべての依存について見る）。

## Impact

- 新規 `test/check-licenses.mjs`、`package.json`（`check:licenses`）、`.github/workflows/test.yml` `release.yml`
- `docs/design-notes.md`（配る物の節）
- 仕様: `distribution`
- プラグインの動きは変わらない
