// Checks that the version numbers agree: manifest.json, package.json and versions.json.
// Run: npm run check:versions (the rule is "versions.json" in openspec/specs/distribution)
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => JSON.parse(readFileSync(path.join(root, name), "utf8"));

const manifest = read("manifest.json");
const pkg = read("package.json");
const versions = read("versions.json");

const problems = [];
if (pkg.version !== manifest.version) {
  problems.push(`package.json has version ${pkg.version}, manifest.json has ${manifest.version}`);
}
if (!Object.hasOwn(versions, manifest.version)) {
  problems.push(`versions.json has no entry for ${manifest.version} (add "${manifest.version}": "${manifest.minAppVersion}")`);
} else if (versions[manifest.version] !== manifest.minAppVersion) {
  problems.push(
    `versions.json says ${manifest.version} needs Obsidian ${versions[manifest.version]}, manifest.json says minAppVersion ${manifest.minAppVersion}`,
  );
}

if (problems.length > 0) {
  for (const problem of problems) console.error("check:versions: " + problem);
  process.exit(1);
}
console.log(`check:versions: ${manifest.version} needs Obsidian ${manifest.minAppVersion}, the same in all three files`);
