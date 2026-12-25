// Reads real notes and writes them back, checking that every file matches exactly.
// Run: npx esbuild test/roundtrip-files.ts --bundle --platform=node --outfile=test/.out/roundtrip-files.cjs && node test/.out/roundtrip-files.cjs <folder>...
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseMarkdown, serializeMarkdown } from "../src/domain/markdown";
import { walk } from "../src/domain/tree";
import { settle } from "../src/domain/operations";

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (name.endsWith(".md")) yield path;
  }
}

let count = 0;
let nodes = 0;
const failed: string[] = [];
for (const dir of process.argv.slice(2)) {
  for (const path of files(dir)) {
    const text = readFileSync(path, "utf8");
    const doc = parseMarkdown(text, "t");
    count++;
    walk(doc.root, () => nodes++);
    if (serializeMarkdown(doc) !== text || serializeMarkdown(settle(doc)) !== text) failed.push(path);
  }
}
console.log(`${count} files, ${nodes} nodes, ${failed.length} mismatched`);
for (const path of failed) console.log("  " + path);
process.exit(failed.length ? 1 : 0);
