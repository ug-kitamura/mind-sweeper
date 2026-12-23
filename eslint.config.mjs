import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

// ルールは、Obsidian の公式の推奨セットをそのまま使う（コミュニティの自動審査と同じ目で見るため）。
// 例外は、ここではなく、その行に理由つきで書く。
export default defineConfig([
  // ビルドの出力と、ビルド・テストの道具は、プラグインのコードではない
  globalIgnores(["node_modules", "main.js", "esbuild.config.mjs", "test", "openspec"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.mjs"],
        },
      },
    },
  },
  {
    // 説明の書き方（英語の句点で終わる、など）は、英語にするときまで見ない。英語化は、登録の準備の最後にする（本人、2026-12-24）。
    // manifest.json にはコメントを書けないので、ここで外す。ほかの確認（要る項目、id、版の形）は残す
    files: ["manifest.json"],
    rules: {
      "obsidianmd/validate-manifest": ["warn", { ignore: ["descriptionFormat"] }],
    },
  },
]);
