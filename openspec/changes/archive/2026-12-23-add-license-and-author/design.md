## Context

- プラグインを使う人に届くのは、リリースの 3 ファイル（`main.js` `manifest.json` `styles.css`）だけ。リポジトリの `LICENSE` は届かない。
- `main.js` に入っている、ほかの人の物は 2 つ。
  - html-to-image 2.3.3（MIT。Copyright (c) 2017-2026 W.Y.）。エクスポートの絵に使う。コードがそのまま入る。
  - Lucide の線画の形（ISC。Copyright (c) 2026 Lucide Icons and Contributors）。`src/core/icons.ts` などに、SVG のパスを写して入れている。Lucide の一部（`check` `search` `italic` など）は Feather から来ていて、その分は MIT（Copyright (c) 2013-present Cole Bemis）。
- `obsidian` `electron` などは、ビルドに入れていない（`external`）。開発にだけ使う物（esbuild、ESLint、Playwright、TypeScript）も、配る物には入らない。

## Decisions

- **著作権者と作者は `ug-kitamura`。** 本人がカードで選んだ。GitHub ですでに公開している名前。年は 2026。
- **`main.js` の先頭に、全文を入れる。** esbuild の `banner` で、`LICENSE` と `THIRD-PARTY-NOTICES.md` を読んで、`/*! ... */` のコメントにして付ける。文を 2 か所に書かず、ファイルを正にする。ファイルが無ければ、ビルドが失敗する。大きさは 5KB ほど増える（全体は 410KB ほど）。リンクだけを入れる案は、「許諾の文をすべての複製に入れる」条件を満たすか怪しいので、取らない。
- **ライセンスの文は、元のファイルから写す。** html-to-image は `node_modules/html-to-image/LICENSE`、Lucide は `https://github.com/lucide-icons/lucide/blob/main/LICENSE`（2026-12-24 に取った）。Feather から来た線画の名前の一覧は長いので入れず、「一部は Feather から」と書いて、MIT の文を入れる。
- **`package.json` の `private: true` は残す。** npm に出さないための印で、ライセンスとは別。
- **`authorUrl` `fundingUrl` は入れない。** 頼まれていない。

## Risks

- 同梱する物を足したり、版を上げて著作権の年が変わったりしたときに、`THIRD-PARTY-NOTICES.md` を直し忘れる → `AGENTS.md` に決まりとして書く。
