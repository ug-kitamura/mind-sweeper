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
/** The folder of what decides without the screen. That it does not use the screen is checked by the types (tsconfig.core.json). */
const UI_RULES = "src/ui/rules/";
/** The folder of the small screen tools, which know nothing of the map. */
const UI_WIDGETS = "src/ui/widgets/";
/**
 * The forms of the editor (src/editor/) that can change what it holds, and the only files of the ui layer that may import each (types too).
 * Every other file of the ui layer reads the editor through `EditorReader`.
 */
const EDITOR_WRITERS = {
  Editor: [UI_COORDINATOR, "src/ui/parts/commands.ts"],
  EditorState: [],
  InputSession: [UI_COORDINATOR, "src/ui/parts/inline-editor.ts"],
};
/** The kinds of device. Only these two files may write them: the table of what differs between the devices, and the reader of Obsidian's `Platform`. */
const DEVICE_KINDS = ["desktop", "tablet", "phone"];
const DEVICE_TABLE = "src/ui/rules/device.ts";
const PLATFORM_READER = "src/obsidian/device.ts";
/** What makes an element without Obsidian's helpers. It is not used: the element is made with a helper, from the node it goes into. */
const BARE_DOM = ["createElement", "createElementNS", "createDocumentFragment"];
/** The helpers Obsidian adds to the nodes. A function of our own by such a name would look like one, to the reader and to the community review. */
const DOM_HELPERS = ["createEl", "createDiv", "createSpan", "createSvg", "createFragment"];
/** The names a window goes by in the source. Its helpers are the global ones, which know no parent. */
const WINDOWS = ["window", "globalThis", "activeWindow", "defaultView", "win"];
/** Earlier prefixes of CSS classes and variables. It is `mind-sweeper-` now. They must not remain in source or styles. */
const OLD_PREFIX = /(^|[^a-z])hmm-/;
const STYLES = "styles.css";
/** CSS the community review reports as warnings, or would for being newer still (spec `distribution`). `grid-template-columns` is not multi-column layout. */
const FLAGGED_CSS = [
  [/(^|[\s;{])(columns|column-[a-z-]+|break-inside)\s*:/, "multi-column layout (columns, column-*, break-inside) is not used; flex and grid take `gap`"],
  [/(^|[\s;{])clip-path\s*:/, "clip-path is not used"],
  [/:has\(/, "the :has() selector is not used; put a class on the element instead"],
  [/@property\b/, "@property is not used (newer than the features above); to keep a custom property from a part of the page, set it to `initial` there"],
];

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

/** The folder of a part that is a folder (its index.ts is the part, the other files are private to it). null for everything else. */
function partFolderOf(file) {
  const [name, ...rest] = file.startsWith(UI_PARTS) ? file.slice(UI_PARTS.length).split("/") : [];
  return rest.length > 0 ? `${UI_PARTS}${name}/` : null;
}

/** The line of a node of the syntax tree. */
const lineIn = (source, node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

/** Reads the imports of that file. Type-only imports are marked typeOnly. names is what is taken, by its name in the imported file ("*": all of it). */
function importsOf(source) {
  const found = [];
  const lineOf = (node) => lineIn(source, node);
  const typeOnlyClause = (clause) => {
    if (!clause) return false;
    if (clause.isTypeOnly) return true;
    const named = clause.namedBindings;
    if (clause.name || !named || !ts.isNamedImports(named)) return false;
    return named.elements.length > 0 && named.elements.every((e) => e.isTypeOnly);
  };
  const namesIn = (elements) => elements.map((e) => (e.propertyName ?? e.name).text);
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const bindings = node.importClause?.namedBindings;
      const names = !bindings ? [] : ts.isNamedImports(bindings) ? namesIn(bindings.elements) : ["*"];
      found.push({ spec: node.moduleSpecifier.text, line: lineOf(node), typeOnly: typeOnlyClause(node.importClause), names });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.exportClause;
      const typeOnly =
        node.isTypeOnly ||
        (!!clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((e) => e.isTypeOnly));
      const names = clause && ts.isNamedExports(clause) ? namesIn(clause.elements) : ["*"];
      found.push({ spec: node.moduleSpecifier.text, line: lineOf(node), typeOnly, names });
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      found.push({ spec: node.arguments[0].text, line: lineOf(node), typeOnly: false, names: ["*"] });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      let first = node.qualifier;
      while (first && ts.isQualifiedName(first)) first = first.left;
      found.push({ spec: node.argument.literal.text, line: lineOf(node), typeOnly: true, names: [first ? first.text : "*"] });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Reports a kind of device written outside its two files (in a value or in a type), and `Platform` read outside its one file (imported, or taken from the whole module). */
function reportDevice(file, source) {
  const visit = (node) => {
    if (ts.isStringLiteralLike(node) && DEVICE_KINDS.includes(node.text) && file !== DEVICE_TABLE && file !== PLATFORM_READER) {
      report(file, lineIn(source, node), "device", `the kind of device ("${node.text}") is written only in ${DEVICE_TABLE} and ${PLATFORM_READER}. Read an entry of the table instead`);
    }
    if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && node.text === "Platform" && file !== PLATFORM_READER) {
      report(file, lineIn(source, node), "platform", `only ${PLATFORM_READER} may read Obsidian's Platform`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/** Whether a call is of a global helper: `createDiv()` on its own, or on a window. */
function callsGlobalHelper(node) {
  if (!ts.isCallExpression(node)) return false;
  const callee = ts.skipOuterExpressions(node.expression);
  if (ts.isIdentifier(callee)) return DOM_HELPERS.includes(callee.text);
  if (!ts.isPropertyAccessExpression(callee) || !DOM_HELPERS.includes(callee.name.text)) return false;
  const of = ts.skipOuterExpressions(callee.expression);
  return WINDOWS.includes((ts.isPropertyAccessExpression(of) ? of.name : of).text);
}

/**
 * The class handed to a call of `createSvg` when a text in it has a space. Obsidian gives it to `classList.add` as it is, which throws, whatever
 * `obsidian.d.ts` says (the other helpers take several classes). null when there is none.
 */
function spacedSvgClass(node) {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression) || node.expression.name.text !== "createSvg") return null;
  const options = node.arguments[1];
  if (!options) return null;
  const cls = ts.isObjectLiteralExpression(options) ? options.properties.find((p) => p.name?.text === "cls") : options;
  let found = null;
  const visit = (part) => {
    if ((ts.isStringLiteralLike(part) || ts.isTemplateLiteralToken(part)) && /\s/.test(part.text)) found = part;
    ts.forEachChild(part, visit);
  };
  if (cls) visit(cls);
  return found;
}

/**
 * Reports the browser's own ways to make an element (also taken out of the document by name), a call of a global helper, several classes
 * for `createSvg` in one text, and anything declared or set by the name of a helper.
 */
function reportDom(file, source) {
  const visit = (node) => {
    if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && BARE_DOM.includes(node.text)) {
      report(file, lineIn(source, node), "dom", `${node.text} is not used. Call Obsidian's helper on the node the element goes into (parent.createDiv(…), createEl, createSpan, createSvg)`);
    }
    if (callsGlobalHelper(node)) {
      report(file, lineIn(source, node), "dom", "a global helper is not used: in which window it makes the element is not known. Call it on the node the element goes into");
    }
    const spaced = spacedSvgClass(node);
    if (spaced) {
      report(file, lineIn(source, spaced), "dom", "Obsidian's createSvg throws on a class with a space. Give it one class and add the others with classList");
    }
    const reads = ts.isPropertyAccessExpression(node);
    const sets = ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left);
    const name = sets ? node.left.name : reads ? null : node.name;
    if (name && DOM_HELPERS.includes(name.text)) {
      report(file, lineIn(source, node), "dom", `${name.text} is the name of a helper of Obsidian. Nothing of our own is called that`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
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

/** Reports lines of the style sheet that use what the community review warns about. Comments are not read. */
function reportFlaggedCss(file, text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
  code.split("\n").forEach((line, i) => {
    for (const [pattern, message] of FLAGGED_CSS) if (pattern.test(line)) report(file, i + 1, "css", message);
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

  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2020, true);
  reportDevice(file, source);
  reportDom(file, source);
  for (const { spec, line, typeOnly, names } of importsOf(source)) {
    if (!spec.startsWith(".")) {
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      const home = PACKAGES[name];
      const here = file === ENTRY ? LAYERS[LAYERS.length - 1] : layer;
      if (home ? home !== here : here === "domain" || here === "editor") {
        report(file, line, "external", home ? `only the ${home} layer may import ${name}` : `the ${here} layer may not import the external module ${name}`);
      }
      if (file.startsWith(UI_RULES)) report(file, line, "rules", `a file in ${UI_RULES} may not import the external module ${name}`);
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
    if (layer === "ui" && layerOf(target) === "editor") {
      if (names.includes("*")) {
        report(file, line, "editor", `the ui layer imports from the editor layer by name, not a whole module (${target})`);
      }
      for (const [name, allowed] of Object.entries(EDITOR_WRITERS)) {
        if (!names.includes(name) || allowed.includes(file)) continue;
        const who = allowed.length ? `in the ui layer only ${allowed.join(" and ")} may import` : "the ui layer may not import";
        report(file, line, "editor", `${who} ${name}, which can change the note. Read through EditorReader, and ask the commands part (CommandsPort) for the change`);
      }
    }
    if (rankOf(target) > rankOf(file)) {
      report(file, line, "direction", `the ${layer} layer may not import the upper ${layerOf(target)} layer (${target})`);
    }
    if (target === ENTRY) report(file, line, "direction", `the entry point (${ENTRY}) is not imported from other files`);
    if (file.startsWith(UI_RULES) && !["domain", "editor"].includes(layerOf(target)) && !target.startsWith(UI_RULES)) {
      report(file, line, "rules", `a file in ${UI_RULES} may import only the domain and editor layers and other files in ${UI_RULES} (${target})`);
    }
    if (file.startsWith(UI_WIDGETS) && layerOf(target) === "ui" && !target.startsWith(UI_WIDGETS) && !target.startsWith(UI_RULES)) {
      report(file, line, "widget", `a widget may not import a part, the coordinator, the stage or the port types (${target})`);
    }
    if (file.startsWith(UI_WIDGETS) && layerOf(target) === "editor") {
      report(file, line, "widget", `a widget may not import the editor layer (${target})`);
    }
    const folder = partFolderOf(target);
    const inside = folder !== null && partFolderOf(file) === folder;
    if (file.startsWith(UI_PARTS) && ((target.startsWith(UI_PARTS) && !inside) || target === UI_COORDINATOR)) {
      const what = target === UI_COORDINATOR ? "the coordinator" : "another part";
      report(file, line, "part", `a screen part may not import ${what} (${target}). Use the port types (src/ui/ports/) instead`);
    } else if (folder && target === folder + "index.ts") {
      if (file !== UI_COORDINATOR) report(file, line, "part", `only the coordinator (${UI_COORDINATOR}) may import a part (${target})`);
    } else if (folder && !inside) {
      report(file, line, "part", `only the files in ${folder} may import its private files (${target})`);
    }
  }
}

if (existsSync(join(root, STYLES))) {
  reportOldPrefix(STYLES, readFileSync(join(root, STYLES), "utf8"));
  reportFlaggedCss(STYLES, readFileSync(join(root, STYLES), "utf8"));
}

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
