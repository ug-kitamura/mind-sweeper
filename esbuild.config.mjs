import esbuild from "esbuild";
import { readFileSync } from "node:fs";

// 配る物（main.js）に、このプラグインと、同梱している物の、著作権の表示とライセンスの文を入れる
// （MIT と ISC の条件。使う人に届くのは main.js だけで、リポジトリの LICENSE は届かない）
const notice = ["LICENSE", "THIRD-PARTY-NOTICES.md"].map((file) => readFileSync(file, "utf8").trim()).join("\n\n----\n\n");
if (notice.includes("*/")) throw new Error("the license notice must not contain a comment terminator");

const watch = process.argv.includes("--watch");

const ctx = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  format: "cjs",
  target: "es2020",
  platform: "browser",
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  outfile: "main.js",
  banner: { js: "/*!\nMind Sweeper\nhttps://github.com/ug-kitamura/mind-sweeper\n\n" + notice + "\n*/" },
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "info",
});

if (watch) {
  await ctx.watch();
} else {
  await ctx.rebuild();
  await ctx.dispose();
}
