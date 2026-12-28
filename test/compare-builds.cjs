// Checks that the plugin behaves the same as in another version: runs the interaction tests of the working tree on the source of
// that version and on the source of the working tree, and compares what the pages show after every step.
// Run: node test/compare-builds.cjs <git ref> [--only <area>[,<area>]]
// It fails on any difference. What is compared, and what is left out and why: openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md, Decisions 14.
// The computed styles that are compared are listed in test/e2e-snapshot.cjs.
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { execFileSync, spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
/** How many differences are printed for one step. */
const SHOWN = 3;
/** How far apart two numbers in positions, sizes and lines may be (px): the last digit of a rounded number is not steady. */
const ROUNDING = 0.021;
/** The same for the steps whose end depends on real time: how far the view goes depends on when the browser draws its frames. */
const REAL_TIME = 10;
const REAL_TIME_STEPS = [
  // Momentum
  "Phone: a fast swipe carries the view on",
  "Phone: a fast pinch carries the zoom on",
  // The view scrolls for as long as a carried node is held at an edge
  "Phone: while a finger carries a node at an edge of the map the view scrolls slowly",
  // Here too the finger passes the edges of the map while it carries the node, and the view scrolls for as long as it is there
  "Phone and tablet: a node held and then moved is carried with its label above the finger",
];

const NUMBER = /-?\d+(?:\.\d+)?/g;
/** Whether two values are the same, with numbers in them at most `room` apart. */
function near(a, b, room) {
  const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
  if (x === y) return true;
  if (x === undefined || y === undefined || x.replace(NUMBER, "0") !== y.replace(NUMBER, "0")) return false;
  const numbers = y.match(NUMBER);
  return x.match(NUMBER).every((n, i) => Math.abs(n - numbers[i]) <= room);
}

/** What the numbers on an element's entry stand for: its computed styles, and those of its `::before` and `::after`. */
const looksOf = (page, element) => ["computed", "before", "after"].map((name) => page.styles[element[name]] ?? null);

/** The computed styles that differ between two elements, as "name: before → after". `room` is for `transform`, as for `style`. */
function styleDifferences(a, b, room) {
  return ["", "::before ", "::after "].flatMap((prefix, i) => {
    const [x, y] = [a[i], b[i]];
    if (!x || !y) return x === y ? [] : [prefix + (x ? "is gone" : "is new")];
    return Object.keys(x)
      // The computed `transform` of the map holds where the view is, which the steps that depend on real time may end apart
      .filter((name) => !near(x[name], y[name], name === "transform" && room !== ROUNDING ? room : 0))
      .map((name) => `${prefix}${name}: ${JSON.stringify(x[name])} → ${JSON.stringify(y[name])}`);
  });
}

/** What differs between two entries of an element, as "name: before → after". Empty when they are the same. */
function elementDifferences(a, b, room) {
  const out = [];
  const check = (name, x, y, tolerance = 0) => {
    if (!near(x, y, tolerance)) out.push(`${name}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`);
  };
  for (const name of ["depth", "tag", "class", "text", "value"]) check(name, a[name], b[name]);
  check("style", a.style, b.style, room === ROUNDING ? 0 : room);
  for (const name of new Set([...Object.keys(a.attributes), ...Object.keys(b.attributes)])) {
    check(name, a.attributes[name], b.attributes[name], name === "d" ? room : 0);
  }
  check("position and size", a.box, b.box, room);
  return out;
}

/** Where an element is: the elements around it, from the body. */
function place(elements, index) {
  const names = [];
  for (let i = index, depth = Infinity; i >= 0 && depth > 0; i--) {
    if (elements[i].depth >= depth) continue;
    depth = elements[i].depth;
    names.unshift(elements[i].tag + elements[i].class.split(/\s+/).filter(Boolean).slice(0, 2).map((name) => "." + name).join(""));
  }
  return names.join(" > ");
}

/** Two texts from a little before the first character that differs. */
function excerpts(a, b) {
  const [x, y] = [String(JSON.stringify(a)), String(JSON.stringify(b))];
  let at = 0;
  while (x[at] === y[at]) at++;
  return [x, y].map((text) => (at > 60 ? "…" : "") + text.slice(Math.max(0, at - 60), at + 140) + (text.length > at + 140 ? "…" : ""));
}

/** The differences between what one page showed. */
function pageDifferences(a, b, room) {
  const out = [];
  for (const name of ["address", "markdown", "menus", "unsettled"]) {
    if (!near(a[name], b[name], 0)) out.push(name + ":\n      " + excerpts(a[name], b[name]).join("\n      "));
  }
  const count = Math.max(a.elements.length, b.elements.length);
  if (a.elements.length !== b.elements.length) out.push(`${a.elements.length} elements → ${b.elements.length}`);
  for (let i = 0; i < count; i++) {
    const [x, y] = [a.elements[i], b.elements[i]];
    const found = x && y ? [...elementDifferences(x, y, room), ...styleDifferences(looksOf(a, x), looksOf(b, y), room)] : [x ? "is gone" : "is new"];
    if (found.length) out.push(place(x ? a.elements : b.elements, i) + "\n      " + found.join("\n      "));
  }
  return out;
}

/** Prints the steps that differ between two folders of snapshots, and returns how many there are. */
function compare(before, after) {
  const files = [...new Set([...fs.readdirSync(before), ...fs.readdirSync(after)])].sort();
  let differing = 0;
  for (const file of files) {
    const [a, b] = [before, after].map((folder) => {
      const at = path.join(folder, file);
      return fs.existsSync(at) ? JSON.parse(fs.readFileSync(at, "utf8")) : null;
    });
    const step = (a ?? b).step;
    let found = [];
    if (!a || !b) found = [`the step ran only ${a ? "before" : "after"}`];
    else if (a.step !== b.step || a.pages.length !== b.pages.length) found = [`"${a.step}", ${a.pages.length} pages → "${b.step}", ${b.pages.length} pages`];
    else {
      const room = REAL_TIME_STEPS.some((start) => step.startsWith(start)) ? REAL_TIME : ROUNDING;
      found = a.pages.flatMap((page, i) => pageDifferences(page, b.pages[i], room).map((text) => (a.pages.length > 1 ? `page ${i + 1}: ` : "") + text));
    }
    if (!found.length) continue;
    differing++;
    console.log(`\nDIFFERENT: ${path.parse(file).name}. ${step}`);
    for (const text of found.slice(0, SHOWN)) console.log("  - " + text);
    if (found.length > SHOWN) console.log(`  … and ${found.length - SHOWN} more`);
  }
  console.log(`\ncompare-builds: ${files.length} steps compared, ${differing} differ`);
  return { steps: files.length, differing };
}

function main() {
  const [ref, ...options] = process.argv.slice(2);
  if (!ref || ref.startsWith("-") || (options.length && options[0] !== "--only")) {
    console.error("Run: node test/compare-builds.cjs <git ref> [--only <area>[,<area>]]");
    return 2;
  }
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const commit = git("rev-parse", "--verify", ref + "^{commit}");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "mind-sweeper-compare-"));
  const old = path.join(work, "source");
  // Ctrl+C stops the tests that are running; the worktree is still removed below
  process.on("SIGINT", () => {});
  let same = false;
  try {
    git("worktree", "add", "--detach", old, commit);
    const run = (name, source) => {
      console.log(`${name}: the source of ${source === root ? "the working tree" : `${ref} (${commit.slice(0, 7)})`}`);
      const snapshots = path.join(work, name);
      const { status, signal } = spawnSync(process.execPath, [path.join(__dirname, "e2e.cjs"), path.join(work, name + "-screenshots"), ...options], {
        env: { ...process.env, E2E_SRC: source, E2E_SNAPSHOT: snapshots, E2E_KEEP_GOING: "1" },
        stdio: "inherit",
      });
      if (signal || status === 130) throw new Error("stopped");
      if (!fs.existsSync(snapshots)) throw new Error("the tests did not start");
      return { snapshots, passed: status === 0 };
    };
    const before = run("before", old);
    const after = run("after", root);
    const { steps, differing } = compare(before.snapshots, after.snapshots);
    for (const [name, { passed }] of Object.entries({ before, after })) if (!passed) console.log(`The tests failed on the source "${name}".`);
    same = steps > 0 && differing === 0 && before.passed && after.passed;
  } finally {
    if (fs.existsSync(old)) git("worktree", "remove", "--force", old);
    if (same) fs.rmSync(work, { recursive: true, force: true });
    else console.log(`The snapshots and the screenshots are in ${work}`);
  }
  return same ? 0 : 1;
}

process.exitCode = main();
