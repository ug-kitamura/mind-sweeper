// Prints every step of the interaction tests, in the order they run: its number, its name and the source of its function.
// Run: node test/e2e-steps.cjs [folder of a checkout] > steps.txt
// Compare the output of two versions to see that a rearrangement of the test files kept every step (a folder of
// `git worktree add` is a checkout too). Spaces and line breaks count as one space; the inside of strings is printed as it is.
const path = require("node:path");
const fs = require("node:fs");
const ts = require("typescript");

const root = path.resolve(process.argv[2] ?? path.join(__dirname, ".."));

/** The files that hold steps, in the order the runner runs them. Before the split there was only the runner. */
function stepFiles() {
  const runner = path.join(root, "test/e2e.cjs");
  const folder = path.join(root, "test/e2e");
  if (!fs.existsSync(folder)) return [runner];
  const listed = require(runner).AREAS.map((area) => area + ".cjs");
  const present = fs.readdirSync(folder).filter((name) => name.endsWith(".cjs"));
  const unlisted = present.filter((name) => !listed.includes(name) && name !== "tools.cjs");
  if (unlisted.length) throw new Error("not run by the runner: " + unlisted.join(", "));
  // The runner and the helpers must hold no steps, so they are read too: one written there would show up in the comparison
  return [runner, path.join(folder, "tools.cjs"), ...listed.map((name) => path.join(folder, name))];
}

/** The source of a node with every run of spaces and line breaks as one space, except inside strings. */
function normalized(node, source) {
  const literals = [];
  const visit = (n) => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateLiteralToken(n) || ts.isRegularExpressionLiteral(n)) literals.push(n);
    else ts.forEachChild(n, visit);
  };
  visit(node);
  let out = "";
  let at = node.getStart(source);
  for (const literal of literals) {
    out += source.text.slice(at, literal.getStart(source)).replace(/\s+/g, " ") + literal.getText(source);
    at = literal.end;
  }
  return out + source.text.slice(at, node.end).replace(/\s+/g, " ");
}

let count = 0;
for (const file of stepFiles()) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "step") {
      const [name, fn] = node.arguments;
      console.log(`${++count}. ${normalized(name, source)}\n${normalized(fn, source)}\n`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}
console.error(`${count} steps`);
