// 配る物（main.js）に入る依存のライセンスと、THIRD-PARTY-NOTICES.md の表示を確かめる。
// 実行: npm run check:licenses（決まりは openspec/specs/distribution の「同梱する依存のライセンスを確かめる」）
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** MIT のプラグインに入れて配ってよい物。足すときは、本人に確かめる。 */
const ALLOWED = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0"]);

/** `MIT`、`(MIT OR Apache-2.0)`、`MIT AND ISC` の形を読む。OR はどれか 1 つ、AND は全部が、許した物なら通す。 */
function allowed(license) {
  if (typeof license !== "string" || !license.trim()) return false;
  const text = license.trim().replace(/^\((.*)\)$/, "$1");
  return text.split(/\s+OR\s+/).some((part) => part.split(/\s+AND\s+/).every((id) => ALLOWED.has(id.trim())));
}

const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
const notices = readFileSync(path.join(root, "THIRD-PARTY-NOTICES.md"), "utf8");
const headings = new Set(notices.split("\n").filter((line) => line.startsWith("## ")).map((line) => line.slice(3).trim()));

const problems = [];
let count = 0;
for (const [location, entry] of Object.entries(lock.packages)) {
  // "" はこのプラグイン自身。dev の印のある物は、開発にだけ使う物で、配る物には入らない
  if (!location || entry.dev) continue;
  count++;
  const pkg = JSON.parse(readFileSync(path.join(root, location, "package.json"), "utf8"));
  const label = `${pkg.name} ${pkg.version}`;
  if (!allowed(pkg.license)) problems.push(`${label}: ライセンス「${JSON.stringify(pkg.license ?? null)}」は、許した物（${[...ALLOWED].join("、")}）ではありません`);
  if (!headings.has(label)) problems.push(`${label}: THIRD-PARTY-NOTICES.md に見出し「## ${label}」がありません（版、著作権の表示、ライセンスの全文を直してください）`);
}

if (problems.length) {
  console.error("check:licenses: 配る物に入る依存に、合わない物があります\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`check:licenses: 配る物に入る依存 ${count} 個は、すべて許したライセンスで、THIRD-PARTY-NOTICES.md に表示があります`);
