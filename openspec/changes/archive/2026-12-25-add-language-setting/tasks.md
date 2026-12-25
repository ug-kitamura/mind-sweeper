## 1. 言語の設定

- [x] 1.1 `ui/i18n.ts`: `LanguageSetting`、`resolveLanguage`、文言（設定の名前、説明、「Obsidian に合わせる」）
- [x] 1.2 `obsidian/stored-data.ts`: `language`（既定 `auto`、知らない値は `auto`）
- [x] 1.3 `obsidian/plugin.ts`: `t` が今の表を引く。設定の保存で表を選び直す
- [x] 1.4 `obsidian/settings-tab.ts`: いちばん上に「言語」。選んだら描き直す
- [x] 1.5 単体テスト（言語の決め方）、操作テスト（設定を変えるとメニューの言語が変わる）

## 2. 確かめと文書

- [x] 2.1 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`
- [x] 2.2 `README.md` の「設定」
- [x] 2.3 archive して `openspec/specs/` に反映する
