import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

// The rules are Obsidian's official recommended set as it is (to look with the same eyes as the community's automated review).
// Exceptions are written on the line concerned, with the reason, not here.
export default defineConfig([
  // Build output and build and test tooling are not plugin code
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
]);
