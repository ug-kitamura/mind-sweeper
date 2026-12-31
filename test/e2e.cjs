// Checks the plugin's operations end to end in a browser (Playwright + Chromium).
// Run: node test/e2e.cjs [screenshot output folder] [--only <area>[,<area>]]
// The checks follow the Scenarios in openspec/specs/. This file builds the harness, opens the browser and counts the steps; the
// steps are in test/e2e/, one file per area.
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { chromium } = require("playwright");
const { snapshots } = require("./e2e-snapshot.cjs");

/** The areas (test/e2e/<area>.cjs), in the order they run. Each opens the pages it needs, so it can also run alone. */
const AREAS = [
  "editing",
  "blocks",
  "start-states",
  "selection-clipboard",
  "large-notes",
  "panel",
  "search",
  "outline",
  "switching",
  "folds",
  "media",
  "view",
  "export",
  "other-window",
  "english",
  "touch-view",
  "touch-header",
  "touch-motion",
  "touch-undo",
  "touch-edit",
  "touch-carry",
  "touch-marks",
  "touch-keyboard",
];

const args = process.argv.slice(2);
const only = args.indexOf("--only");
/** The areas to run: all, or the ones named after --only. */
const chosen = only < 0 ? AREAS : (args.splice(only, 2)[1] ?? "").split(",");
const shots = args[0] || path.join(__dirname, ".out");
/** E2E_SRC=<folder>: the plugin's `src/` and `styles.css` come from that folder, the tests and the harness from here. */
const sources = path.resolve(process.env.E2E_SRC || path.join(__dirname, ".."));
const url = "file://" + path.join(__dirname, "harness.html");

let checks = 0;
/** The number of the current step, counting from 1. */
let number = 0;
/** E2E_SNAPSHOT=<folder>: what the pages show after every step is written there (test/e2e-snapshot.cjs). */
let snapshot = null;
let dump = null;
/** With E2E_KEEP_GOING=1 it continues after a failure and fails at the end (to find everything to fix in one run). */
const keepGoing = process.env.E2E_KEEP_GOING === "1";
const failures = [];
let recover = null;
const step = async (name, fn) => {
  number++;
  try {
    await fn();
    checks++;
  } catch (e) {
    console.error("FAIL: " + name);
    if (!keepGoing) {
      if (dump) console.error(await dump());
      throw e;
    }
    failures.push(name);
    console.error(String(e && e.stack ? e.stack : e).slice(0, 3500));
    if (recover) await recover().catch(() => {});
  }
  if (snapshot) await snapshot.take(number, name);
};
/** For the build: what the harness imports from `../src/` is taken from the folder of the sources. */
const sourcesFrom = {
  name: "sources",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/src\// }, ({ path: file, kind, resolveDir }) =>
      resolveDir === __dirname ? build.resolve(file.replace("../", "./"), { kind, resolveDir: sources }) : undefined,
    );
  },
};

const run = async () => {
  const unknown = chosen.filter((area) => !AREAS.includes(area));
  if (unknown.length) throw new Error(`no such area: "${unknown.join(", ")}". The areas are ${AREAS.join(", ")}`);
  fs.mkdirSync(shots, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(__dirname, "harness.ts")],
    bundle: true,
    format: "iife",
    outfile: path.join(__dirname, ".out/harness.js"),
    alias: { obsidian: path.join(__dirname, "obsidian-mock.ts") },
    plugins: [sourcesFrom],
    // The sources may be in a folder without packages of its own
    nodePaths: [path.join(__dirname, "../node_modules")],
    // The picture fixtures are bundled as bytes, for `Vault.readBinary`
    loader: { ".png": "binary", ".jpg": "binary", ".gif": "binary" },
    logLevel: "warning",
  });

  // No host is looked up, and no proxy asked, so a test can reach nothing outside. What a test answers itself (page.route) is not affected
  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--no-proxy-server"] });
  if (process.env.E2E_SNAPSHOT) snapshot = snapshots(browser, path.resolve(process.env.E2E_SNAPSHOT));
  if (process.env.E2E_SRC) {
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...options) => {
      const context = await newContext(...options);
      await context.route("file://" + path.join(__dirname, "../styles.css"), (route) => route.fulfill({ path: path.join(sources, "styles.css") }));
      return context;
    };
  }
  const page = await browser.newPage({
    viewport: { width: 1400, height: 820 },
    // Allow the clipboard that the menu's Copy and Paste use
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  /**
   * A video or a gif of the vault is first asked for as one that may be read. The browser refuses that for the fixtures of a page opened
   * as a file, and says so in the console; then they are loaded the plain way.
   */
  const refused = (m) => /fixtures\/(clip\.webm|anim\.gif)/.test(m.location().url + m.text()) && /blocked by CORS policy|net::ERR_FAILED/.test(m.text());
  const watchConsole = (watched) => watched.on("console", (m) => m.type() === "error" && !refused(m) && errors.push(m.text()));
  watchConsole(page);

  const tools = await require("./e2e/tools.cjs")({ page, browser, errors, watchConsole, url });
  const { text, selected, SAMPLE } = tools;
  dump = async () => "---- 今のテキスト ----\n" + (await text()).slice(0, 4000) + "---- 選択: " + (await selected());
  // When continuing after a failure (E2E_KEEP_GOING=1), clean up input and selection and go back to the original text
  recover = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    for (let i = 0; i < 60 && (await text()) !== SAMPLE; i++) await page.keyboard.press("Control+z");
  };

  for (const area of AREAS.filter((area) => chosen.includes(area))) {
    // __dirname: the steps read the fixtures from the folder of the runner
    await require(`./e2e/${area}.cjs`)({ step, shots, page, browser, errors, __dirname, ...tools });
  }

  await browser.close();
  assert.deepEqual(failures, [], "some checks failed");
  assert.deepEqual(errors, [], "errors in the console");
  console.log(`e2e: ${checks} checks passed`);
};

// test/e2e-steps.cjs only reads the list of the areas
if (require.main === module) {
  run().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

module.exports = { AREAS };
