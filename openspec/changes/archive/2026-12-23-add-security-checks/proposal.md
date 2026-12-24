## Why

Obsidian のコミュニティへの登録の準備（本人、2026-12-23「セキュリティチェック」）。grill の 6 問目で、本人が「自動チェックを足す」を選んだ（2026-12-24 3:20）。

今の状態（2026-12-24 に確かめた）: 配る物に入る依存（html-to-image）に、既知の脆弱性は 0 件。プラグインのコードに、外への通信（`fetch` `requestUrl` など）、`eval`、`new Function` は無い。`innerHTML` は Lint で止めている。開発にだけ使う依存には、中程度の脆弱性が 4 件ある（公式の Lint のプラグインが使う `minimatch`。配る物には入らない）。この状態を、人が見張らなくても保てるようにする。

## What Changes

- PR と main への push、リリースのタグのたびに、GitHub Actions で、配る物に入る依存の既知の脆弱性を調べ、1 件でもあれば失敗にする（`npm run check:deps`）。
- Dependabot で、npm の依存と GitHub Actions の更新を、週に 1 回、PR で知らせる。
- 同梱している html-to-image の版が上がったのに `THIRD-PARTY-NOTICES.md` を直していないとき、GitHub Actions を失敗にする。

## Impact

- `package.json`（`check:deps`）、`.github/workflows/test.yml` `release.yml`、新規 `.github/dependabot.yml`
- `docs/design-notes.md`（配る物の節）
- 仕様: `distribution`
- プラグインの動きは変わらない
