// Unit tests for the layout (the vertical gaps between siblings).
import { strict as assert } from "node:assert";
import { DEFAULT_LAYOUT, layoutTree, siblingGap } from "../src/domain/layout";
import { parseMarkdown } from "../src/domain/markdown";
import { MapNode } from "../src/domain/tree";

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

const H = 20;
/** The gaps between the children of the root, top to bottom, with every node 20px high. */
function gaps(markdown: string): number[] {
  const root = parseMarkdown(markdown, "root").root;
  const placed = layoutTree<MapNode>(root, () => ({ w: 50, h: H }), (n) => n.children, DEFAULT_LAYOUT);
  const boxes = root.children.map((kid) => placed.get(kid.id)!);
  return boxes.slice(1).map((box, i) => box.y - (boxes[i].y + boxes[i].h));
}

test("The values: 4px between siblings, 6px between two headings", () => {
  assert.equal(DEFAULT_LAYOUT.vgap, 4);
  assert.equal(DEFAULT_LAYOUT.headingGap, 6);
});

test("Two headings: the wider gap. Any other pair: the usual gap", () => {
  const gap = (above: string, below: string) => siblingGap({ kind: above }, { kind: below }, DEFAULT_LAYOUT);
  assert.equal(gap("heading", "heading"), 6);
  assert.equal(gap("heading", "text"), 4);
  assert.equal(gap("text", "heading"), 4);
  assert.equal(gap("bullet", "bullet"), 4);
  assert.equal(gap("code", "table"), 4);
});

test("Sibling headings without children are 6px apart", () => {
  assert.deepEqual(gaps("# a\n\n# b\n\n# c\n"), [6, 6]);
});

test("Sibling bullets are 4px apart", () => {
  assert.deepEqual(gaps("- a\n- b\n- c\n"), [4, 4]);
});

test("Text followed by headings: 4px to the first heading, 6px between the headings", () => {
  assert.deepEqual(gaps("intro\n\n# a\n\n# b\n"), [4, 6]);
});

test("The children are centered on their parent, whatever the gaps", () => {
  const root = parseMarkdown("intro\n\n# a\n\n# b\n", "root").root;
  const placed = layoutTree<MapNode>(root, () => ({ w: 50, h: H }), (n) => n.children, DEFAULT_LAYOUT);
  const first = placed.get(root.children[0].id)!;
  const last = placed.get(root.children[2].id)!;
  const own = placed.get(root.id)!;
  assert.equal((first.y + last.y + last.h) / 2, own.y + own.h / 2);
});

console.log(`layout: ${passed} tests passed`);
