// Unit tests for when the map says that it is working (src/ui/rules/busy.ts): counting the nodes whose elements are still to be made.
import { strict as assert } from "node:assert";
import { Editor } from "../src/editor/editor";
import { BUSY_NODES, freshNodes } from "../src/ui/rules/busy";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error("FAIL: " + name);
    throw e;
  }
}

/** The root, two headings, three items under the first (one of them only a comment), one under the second. */
const NOTE = "# A\n\n- a1\n- a2\n- <!-- a3 -->\n\n# B\n\n- b1\n";

function open(text = NOTE): Editor {
  const editor = new Editor(() => {});
  editor.load(text, "note", { reset: true, folded: [] });
  return editor;
}

const none = () => false;

test("Every node shown that has no element is counted", () => {
  const { root } = open();
  assert.equal(freshNodes(root, none, 100), 7);
  assert.equal(freshNodes(root, () => true, 100), 0);
  // Only the root and the first heading with its children are on the screen
  const [a] = root.children;
  const has = new Set([root.id, a.id, ...a.children.map((n) => n.id)]);
  assert.equal(freshNodes(root, (id) => has.has(id), 100), 2);
});

test("Nodes behind a fold are not counted, also when what is above them has an element", () => {
  const editor = open();
  editor.toggleFold(editor.root.children[0]);
  assert.equal(freshNodes(editor.root, none, 100), 4);
  assert.equal(freshNodes(editor.root, (id) => id === editor.root.id, 100), 3);
});

test("Nodes hidden by a presentation are not counted", () => {
  const editor = open();
  editor.setReadOnly(true);
  assert.equal(freshNodes(editor.root, none, 100), 6);
});

test("The count stops as soon as it is over the limit", () => {
  const { root } = open();
  let asked = 0;
  const has = () => {
    asked++;
    return false;
  };
  assert.equal(freshNodes(root, has, 2), 3);
  assert.equal(asked, 3);
  // At the limit it is not over yet: all are counted
  assert.equal(freshNodes(root, none, 7), 7);
  assert.equal(freshNodes(root, none, 6), 7);
});

test("The spinner comes with more than 2,000 nodes", () => {
  assert.equal(BUSY_NODES, 2000);
  const items = (count: number) => open("- x\n".repeat(count)).root;
  // With the root
  assert.ok(!(freshNodes(items(1999), none, BUSY_NODES) > BUSY_NODES));
  assert.ok(freshNodes(items(2000), none, BUSY_NODES) > BUSY_NODES);
});

console.log(`busy: ${passed} tests passed`);
