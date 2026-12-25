// Checks the source structure rules (openspec/specs/architecture).
// Run: node test/check-structure.mjs
// On a violation it prints the file, line and rule, and exits with failure.
// No tool is added. Imports are read with the TypeScript already installed for development (so imports inside strings and comments are not picked up).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = "src";

/** The layers, from the bottom. Imports go only from an upper layer to a lower one. */
const LAYERS = ["domain", "editor", "ui", "obsidian"];
/** The build entry point. The only file allowed outside the layers. Treated as the top layer. */
const ENTRY = "src/main.ts";
/** The maximum number of lines per file. */
const MAX_LINES = 500;
/** The outside modules that only that layer may import. */
const PACKAGES = { obsidian: "obsidian", electron: "obsidian", "html-to-image": "ui" };
/** The files with functions that change the tree. Only the editor layer (and the domain layer itself) may read them. */
const TREE_WRITER = "src/domain/operations.ts";
/** The folder of screen parts, and the coordinator that connects them. A part may not read other parts or the coordinator (not even types). */
const UI_PARTS = "src/ui/parts/";
const UI_COORDINATOR = "src/ui/mind-map.ts";
/** Earlier prefixes of CSS classes and variables. It is `mind-sweeper-` now. They must not remain in source or styles. */
const OLD_PREFIX = /(^|[^a-z])hmm-/;
const STYLES = "styles.css";

const problems = [];
const report = (file, line, rule, message) => problems.push({ file, line, rule, message });

function listSources(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...listSources(path));
    else if (name.endsWith(".ts")) out.push(relative(root, path).split(sep).join("/"));
  }
  return out;
}

/** The layer of that file. null outside the layers. */
function layerOf(file) {
  const [top, layer, ...rest] = file.split("/");
  return top === SRC && rest.length > 0 && LAYERS.includes(layer) ? layer : null;
}

/** The rank used to compare direction. The entry point ranks with the top layer. */
function rankOf(file) {
  return file === ENTRY ? LAYERS.length - 1 : LAYERS.indexOf(layerOf(file));
}

/** Reads the imports of that file. Type-only imports are marked typeOnly. */
function importsOf(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2020, true);
  const found = [];
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const typeOnlyClause = (clause) => {
    if (!clause) return false;
    if (clause.isTypeOnly) return true;
    const named = clause.namedBindings;
    if (clause.name || !named || !ts.isNamedImports(named)) return false;
    return named.elements.length > 0 && named.elements.every((e) => e.isTypeOnly);
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push({ spec: node.moduleSpecifier.text, line: lineOf(node), typeOnly: typeOnlyClause(node.importClause) });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.exportClause;
      const typeOnly =
        node.isTypeOnly ||
        (!!clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((e) => e.isTypeOnly));
      found.push({ spec: node.moduleSpecifier.text, line: lineOf(node), typeOnly });
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      found.push({ spec: node.arguments[0].text, line: lineOf(node), typeOnly: false });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      found.push({ spec: node.argument.literal.text, line: lineOf(node), typeOnly: true });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The file a relative import points to. null for anything outside src or not found. */
function resolveImport(from, spec) {
  const base = posix.join(posix.dirname(from), spec);
  for (const candidate of [base + ".ts", base + "/index.ts", base]) {
    if (candidate.endsWith(".ts") && existsSync(join(root, candidate))) return candidate;
  }
  return null;
}

/** Reports lines where an earlier prefix remains. */
function reportOldPrefix(file, text) {
  text.split("\n").forEach((line, i) => {
    if (OLD_PREFIX.test(line)) report(file, i + 1, "name", "CSS classes and variables start with mind-sweeper- (the earlier hmm- is not used)");
  });
}

const files = listSources(join(root, SRC));
/** The direction of value imports (to find cycles). */
const valueEdges = new Map(files.map((f) => [f, []]));

for (const file of files) {
  const text = readFileSync(join(root, file), "utf8");
  const layer = layerOf(file);

  if (!layer && file !== ENTRY) {
    report(file, 1, "location", `sources under src/ go in one of ${LAYERS.map((l) => `src/${l}/`).join(" ")}`);
  }
  reportOldPrefix(file, text);
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  if (lines > MAX_LINES) report(file, lines, "size", `${lines} lines. A file may have at most ${MAX_LINES} lines`);

  for (const { spec, line, typeOnly } of importsOf(file, text)) {
    if (!spec.startsWith(".")) {
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      const home = PACKAGES[name];
      const here = file === ENTRY ? LAYERS[LAYERS.length - 1] : layer;
      if (home ? home !== here : here === "domain" || here === "editor") {
        report(file, line, "external", home ? `only the ${home} layer may import ${name}` : `the ${here} layer may not import the external module ${name}`);
      }
      continue;
    }
    const target = resolveImport(file, spec);
    if (!target) {
      report(file, line, "import", `import target not found: ${spec}`);
      continue;
    }
    if (!typeOnly) valueEdges.get(file).push({ target, line });
    if (target === TREE_WRITER && layer !== "domain" && layer !== "editor") {
      report(file, line, "tree writer", `only the editor layer may import the functions that change the tree (${TREE_WRITER})`);
    }
    if (rankOf(target) > rankOf(file)) {
      report(file, line, "direction", `the ${layer} layer may not import the upper ${layerOf(target)} layer (${target})`);
    }
    if (target === ENTRY) report(file, line, "direction", `the entry point (${ENTRY}) is not imported from other files`);
    if (file.startsWith(UI_PARTS) && (target.startsWith(UI_PARTS) || target === UI_COORDINATOR)) {
      const what = target === UI_COORDINATOR ? "the coordinator" : "another part";
      report(file, line, "part", `a screen part may not import ${what} (${target}). Use the port types (src/ui/ports.ts) instead`);
    }
  }
}

if (existsSync(join(root, STYLES))) reportOldPrefix(STYLES, readFileSync(join(root, STYLES), "utf8"));

// Cycles of value imports (type-only imports are not counted)
const state = new Map();
const stack = [];
const seenCycles = new Set();
function walk(file) {
  state.set(file, "open");
  stack.push(file);
  for (const { target, line } of valueEdges.get(file) ?? []) {
    if (state.get(target) === "open") {
      const cycle = stack.slice(stack.indexOf(target));
      const key = [...cycle].sort().join(" ");
      if (!seenCycles.has(key)) {
        seenCycles.add(key);
        report(file, line, "cycle", `import cycle: ${[...cycle, target].join(" → ")}`);
      }
    } else if (!state.has(target)) walk(target);
  }
  stack.pop();
  state.set(file, "done");
}
for (const file of files) if (!state.has(file)) walk(file);

if (problems.length) {
  for (const p of problems) console.error(`${p.file}:${p.line} [${p.rule}] ${p.message}`);
  console.error(`\ncheck:structure: ${problems.length} violation(s) of the structure rules`);
  process.exit(1);
}
console.log(`check:structure: ${files.length} files follow the rules`);
