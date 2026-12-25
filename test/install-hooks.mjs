// Turns on the git hooks in .githooks/ (the privacy check before a commit and on the commit message).
// Run by `npm install` through the `prepare` script; does nothing outside a git checkout.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (existsSync(path.join(root, ".git"))) {
  try {
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: root, stdio: "ignore" });
  } catch {
    // No git on this machine: nothing to set up, and the install must not fail for it
  }
}
