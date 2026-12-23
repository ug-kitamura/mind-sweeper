## 1. 道具

- [x] 1.1 `package.json`: ESLint、typescript-eslint、`eslint-plugin-obsidianmd` を入れ、TypeScript を 6 に下げる。`npm run lint`
- [x] 1.2 `eslint.config.mjs`

## 2. 今ある誤りと警告を直す

- [x] 2.1 `innerHTML` をやめる（線画を DOM で組み立てる）
- [x] 2.2 Electron と Node の API に型を書く
- [x] 2.3 後読みの正規表現、スタイルの直書き、要らない型の言い切り、`Promise` の渡し方
- [x] 2.4 `manifest.json`（`minAppVersion`、説明の句点）
- [x] 2.5 わざと使っている物（`keyCode` `execCommand`）を 1 か所ずつにまとめ、理由を書く

## 3. 流す所

- [x] 3.1 `.github/workflows/test.yml` `release.yml` に Lint

## 4. テストと文書

- [x] 4.1 単体テストと操作テストが、そのまま通る
- [x] 4.2 `README.md` `AGENTS.md`
