## Decisions

- **調べるのは、配る物に入る依存だけ（`npm audit --omit=dev`）。** 開発にだけ使う依存（ESLint、Playwright、esbuild など）は、使う人の PC では動かないので、失敗にしない。今ある 4 件（`eslint-plugin-obsidianmd` → `minimatch`）は、直すには公式の Lint のプラグインを 0.0.2 に下げるしかなく、直さない。Dependabot の PR で、上流が直したら入る。
- **重さの下限は付けない。** 配る物に入る依存は 1 つだけ（html-to-image）なので、低い物でも 1 件出たら止めて、見る。
- **`npm run check:deps` にする。** 手元でも同じ物を流せる。名前を `audit` にしないのは、`npm audit`（組み込み）と紛れるため。
- **リリースでも流す。** 脆弱性のある依存を入れたまま、リリースを作らない。
- **Dependabot は、週に 1 回。** 開発用の依存は 1 つの PR にまとめる（数を増やさない）。配る物に入る依存は、別の PR（`THIRD-PARTY-NOTICES.md` を直す必要があるので、分けて見る）。GitHub Actions の更新も、1 つの PR にまとめる。
- **TypeScript と ESLint のメジャー更新は、知らせない。** 公式の Lint（`eslint-plugin-obsidianmd` 0.6.0）が、ESLint 9、TypeScript 6 までにしか対応していない。対応したら、この除外を外す。
- **html-to-image の版と `THIRD-PARTY-NOTICES.md` を突き合わせる。** Dependabot が版を上げる PR を出したとき、表示の版（と著作権の年）を直し忘れると、GitHub Actions が失敗する。
- マージは本人。Dependabot の PR を自動でマージする設定は、入れない。

## Risks

- npm の脆弱性のデータベースに届かないとき、関係の無い PR が失敗する → 流し直す。
- 新しい脆弱性が公表されると、コードを変えていない PR も失敗する → それが目的。依存を上げるか、使うのをやめる。
- リポジトリの設定（Dependabot alerts、secret scanning）は、ファイルでは入れられない。本人が GitHub の設定で入れる（リポジトリを公開にしたときに、あらためて見る）。
