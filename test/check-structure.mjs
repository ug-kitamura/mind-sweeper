// ソースの構成の決まりを確かめる（openspec/specs/architecture）。
// 実行: node test/check-structure.mjs
// 合わない所があれば、ファイル・行・決まりを出して、失敗で終わる。
// 道具は足さない。import の読み取りには、開発用に入っている TypeScript を使う（文字や注釈の中の import を拾わないため）。
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = "src";

/** 層。下から順。import は、上の層から下の層へだけ向ける。 */
const LAYERS = ["domain", "editor", "ui", "obsidian"];
/** ビルドの入り口。層の外に置ける、ただ 1 つのファイル。いちばん上の層として扱う。 */
const ENTRY = "src/main.ts";
/** 1 ファイルの行数の上限。 */
const MAX_LINES = 500;
/** その層でだけ import できる、外の物。 */
const PACKAGES = { obsidian: "obsidian", electron: "obsidian", "html-to-image": "ui" };
/** 木を変える関数のファイル。editor の層（と、同じ domain の層）だけが読める。 */
const TREE_WRITER = "src/domain/operations.ts";
/** 画面の部品のフォルダと、部品をつなぐまとめ役。部品は、ほかの部品とまとめ役を読めない（型だけでも）。 */
const UI_PARTS = "src/ui/parts/";
const UI_COORDINATOR = "src/ui/mind-map.ts";

/**
 * まだ組み替えていないファイル（openspec の変更 restructure-architecture の途中だけ）。
 * ここにあるファイルは、置き場所・向き・大きさを見ない。新しい層のファイルから、ここのファイルは読めない。
 * 段階ごとに減らし、段階 4 で空にして、この仕組みごと消す。
 */
const PENDING = new Set([
  "src/main.ts",
  "src/view.ts",
  "src/settings.ts",
  "src/desktop.ts",
  "src/vault-drag.ts",
]);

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

/** そのファイルの層。層の外は null。 */
function layerOf(file) {
  const [top, layer, ...rest] = file.split("/");
  return top === SRC && rest.length > 0 && LAYERS.includes(layer) ? layer : null;
}

/** 向きを比べるための段。入り口は、いちばん上の層と同じ。 */
function rankOf(file) {
  return file === ENTRY ? LAYERS.length - 1 : LAYERS.indexOf(layerOf(file));
}

/** そのファイルの import を読む。型だけの import には typeOnly を付ける。 */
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

/** 相対の import の先のファイル。src の外や、見つからない物は null。 */
function resolveImport(from, spec) {
  const base = posix.join(posix.dirname(from), spec);
  for (const candidate of [base + ".ts", base + "/index.ts", base]) {
    if (candidate.endsWith(".ts") && existsSync(join(root, candidate))) return candidate;
  }
  return null;
}

const files = listSources(join(root, SRC));
/** 値の import の向き（輪を探すため）。 */
const valueEdges = new Map(files.map((f) => [f, []]));

for (const file of files) {
  const text = readFileSync(join(root, file), "utf8");
  const pending = PENDING.has(file);
  const layer = layerOf(file);

  if (!pending) {
    if (!layer && file !== ENTRY) {
      report(file, 1, "置き場所", `src/ のソースは ${LAYERS.map((l) => `src/${l}/`).join(" ")} のどれかに置く`);
    }
    const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
    if (lines > MAX_LINES) report(file, lines, "大きさ", `${lines} 行ある。1 ファイルは ${MAX_LINES} 行まで`);
  }

  for (const { spec, line, typeOnly } of importsOf(file, text)) {
    if (!spec.startsWith(".")) {
      if (pending) continue;
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      const home = PACKAGES[name];
      const here = file === ENTRY ? LAYERS[LAYERS.length - 1] : layer;
      if (home ? home !== here : here === "domain" || here === "editor") {
        report(file, line, "外の物", home ? `${name} を読めるのは ${home} の層だけ` : `${here} の層は、外の物（${name}）を読めない`);
      }
      continue;
    }
    const target = resolveImport(file, spec);
    if (!target) {
      report(file, line, "import", `import の先が見つからない: ${spec}`);
      continue;
    }
    if (!typeOnly) valueEdges.get(file).push({ target, line });
    // まだ組み替えていないファイルでも、木を変える関数は読めない（段階 2 から）
    if (target === TREE_WRITER && layer !== "domain" && layer !== "editor") {
      report(file, line, "木を変える道", `木を変える関数（${TREE_WRITER}）を読めるのは editor の層だけ`);
    }
    if (pending) continue;
    if (PENDING.has(target)) {
      report(file, line, "向き", `組み替えの済んだファイルから、まだ組み替えていない ${target} は読めない`);
      continue;
    }
    if (rankOf(target) > rankOf(file)) {
      report(file, line, "向き", `${layer} の層から、上の ${layerOf(target)} の層（${target}）は読めない`);
    }
    if (target === ENTRY) report(file, line, "向き", `入り口（${ENTRY}）は、ほかのファイルから読まない`);
    if (file.startsWith(UI_PARTS) && (target.startsWith(UI_PARTS) || target === UI_COORDINATOR)) {
      const what = target === UI_COORDINATOR ? "まとめ役" : "ほかの部品";
      report(file, line, "部品", `画面の部品は、${what}（${target}）を読めない。相手の口は、窓口の型（src/ui/ports.ts）で受け取る`);
    }
  }
}

// 値の import の輪（型だけの import は数えない）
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
        report(file, line, "輪", `import が輪になっている: ${[...cycle, target].join(" → ")}`);
      }
    } else if (!state.has(target)) walk(target);
  }
  stack.pop();
  state.set(file, "done");
}
for (const file of files) if (!state.has(file)) walk(file);

for (const file of PENDING) {
  if (!files.includes(file)) report(file, 1, "一覧", "「まだ組み替えていないファイル」の一覧に、無いファイルがある。一覧から消す");
}

if (problems.length) {
  for (const p of problems) console.error(`${p.file}:${p.line} [${p.rule}] ${p.message}`);
  console.error(`\ncheck:structure: ${problems.length} 件、構成の決まりに合わない`);
  process.exit(1);
}
const checked = files.length - PENDING.size;
console.log(
  `check:structure: ${files.length} ファイル、決まりに合っている` +
    (PENDING.size ? `（うち ${PENDING.size} ファイルは、まだ組み替えていないので見ていない。見たのは ${checked} ファイル）` : ""),
);
