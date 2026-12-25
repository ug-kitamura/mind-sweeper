// Checks the licenses of the dependencies that go into the distributed file (main.js) and the notices in THIRD-PARTY-NOTICES.md.
// Run: npm run check:licenses (the rule is "Check the licenses of bundled dependencies" in openspec/specs/distribution)
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** What may be bundled into and distributed with an MIT plugin. Ask the owner before adding one. */
const ALLOWED = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0"]);

/** Reads the forms `MIT`, `(MIT OR Apache-2.0)` and `MIT AND ISC`. OR passes if any one is allowed, AND if all are. */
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
  // "" is this plugin itself. Entries marked dev are dev-only and do not go into the distributed file
  if (!location || entry.dev) continue;
  count++;
  const pkg = JSON.parse(readFileSync(path.join(root, location, "package.json"), "utf8"));
  const label = `${pkg.name} ${pkg.version}`;
  if (!allowed(pkg.license)) problems.push(`${label}: license ${JSON.stringify(pkg.license ?? null)} is not one of the allowed ones (${[...ALLOWED].join(", ")})`);
  if (!headings.has(label)) problems.push(`${label}: THIRD-PARTY-NOTICES.md has no heading "## ${label}" (update the version, copyright notice and full license text)`);
}

if (problems.length) {
  console.error("check:licenses: some bundled dependencies do not pass\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`check:licenses: all ${count} bundled dependencies have allowed licenses and are listed in THIRD-PARTY-NOTICES.md`);
