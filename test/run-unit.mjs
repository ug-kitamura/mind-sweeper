// Runs the unit tests (test/*.test.ts) together. Uses neither a browser nor Obsidian.
// Run: node test/run-unit.mjs
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const dir = dirname(fileURLToPath(import.meta.url));
const tests = readdirSync(dir)
  .filter((name) => name.endsWith(".test.ts"))
  .sort();
let failed = 0;
for (const name of tests) {
  const outfile = join(dir, ".out", name.replace(/\.ts$/, ".cjs"));
  await esbuild.build({
    entryPoints: [join(dir, name)],
    bundle: true,
    platform: "node",
    outfile,
    logLevel: "warning",
  });
  if (spawnSync(process.execPath, [outfile], { stdio: "inherit" }).status !== 0) failed++;
}
if (failed) {
  console.error(`test:unit: ${failed} of ${tests.length} files failed`);
  process.exit(1);
}
console.log(`test:unit: ${tests.length} files passed`);
