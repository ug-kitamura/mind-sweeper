// Unit tests for carrying nodes (src/ui/rules/carry.ts): the scroll of the view at an edge of the map, the place the label of a finger or
// the mouse chooses, and the places that cannot take a drop.
import { strict as assert } from "node:assert";
import { parseMarkdown } from "../src/domain/markdown";
import { MapNode, walk } from "../src/domain/tree";
import { EDGE, EDGE_SPEED, dropTarget, edgeVelocity, fileDropTarget, labelHit, pointerZone } from "../src/ui/rules/carry";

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

const rect = { left: 0, top: 100, right: 390, bottom: 800 };

test("Away from the edges the view does not scroll", () => {
  assert.deepEqual(edgeVelocity(195, 450, rect), { vx: 0, vy: 0 });
  assert.deepEqual(edgeVelocity(EDGE, 100 + EDGE, rect), { vx: 0, vy: 0 });
  assert.deepEqual(edgeVelocity(390 - EDGE, 800 - EDGE, rect), { vx: 0, vy: 0 });
});

test("At the right edge the map moves left, at the left edge right, at one constant speed however close the finger is", () => {
  assert.deepEqual(edgeVelocity(390 - EDGE + 1, 450, rect), { vx: -EDGE_SPEED, vy: 0 });
  assert.deepEqual(edgeVelocity(389, 450, rect), { vx: -EDGE_SPEED, vy: 0 });
  assert.deepEqual(edgeVelocity(EDGE - 1, 450, rect), { vx: EDGE_SPEED, vy: 0 });
});

test("At the bottom edge the map moves up, at the top edge down, measured from the map and not from the screen", () => {
  assert.deepEqual(edgeVelocity(195, 800 - EDGE + 1, rect), { vx: 0, vy: -EDGE_SPEED });
  assert.deepEqual(edgeVelocity(195, 100 + EDGE - 1, rect), { vx: 0, vy: EDGE_SPEED });
  assert.deepEqual(edgeVelocity(195, 90, rect), { vx: 0, vy: EDGE_SPEED });
});

test("In a corner both directions scroll", () => {
  assert.deepEqual(edgeVelocity(380, 790, rect), { vx: -EDGE_SPEED, vy: -EDGE_SPEED });
});

// A parent with two children to its right, as the map lays them out
const nodes: [string, { left: number; top: number; right: number; bottom: number }][] = [
  ["parent", { left: 100, top: 118, right: 200, bottom: 148 }],
  ["first", { left: 240, top: 100, right: 400, bottom: 130 }],
  ["second", { left: 240, top: 136, right: 400, bottom: 166 }],
];
const label = (left: number, top: number, width = 120) => ({ left, top, right: left + width, bottom: top + 24 });

test("The label on no node chooses nothing; touching edges are not an overlap", () => {
  assert.equal(labelHit(label(100, 300), nodes), null);
  assert.equal(labelHit(label(100, 94), nodes), null);
  assert.equal(labelHit(label(100, 148), nodes), null);
  assert.equal(labelHit(label(100, 120), [["hidden", { left: 0, top: 0, right: 0, bottom: 0 }]]), null);
});

test("The label on the left half of a node goes above it, on the right half only it becomes its child", () => {
  assert.deepEqual(labelHit(label(30, 120), nodes), { on: "parent", zone: "before" });
  assert.deepEqual(labelHit(label(149, 120, 30), nodes), { on: "parent", zone: "before" });
  assert.deepEqual(labelHit(label(150, 120, 30), nodes), { on: "parent", zone: "child" });
  assert.deepEqual(labelHit(label(199, 147, 30), nodes), { on: "parent", zone: "child" });
});

test("Of several nodes under the label, the one at its left end is chosen", () => {
  // The left edge in the right half of the parent, the rest on both children
  assert.deepEqual(labelHit(label(160, 121, 200), nodes), { on: "parent", zone: "child" });
  // The left edge between the columns: the child nearer to the middle of that edge
  assert.deepEqual(labelHit(label(210, 110, 200), nodes), { on: "first", zone: "before" });
  assert.deepEqual(labelHit(label(210, 130, 200), nodes), { on: "second", zone: "before" });
  // On two children at once, further right
  assert.deepEqual(labelHit(label(330, 112, 200), nodes), { on: "first", zone: "child" });
});

test("Files go where a dragged node would, but the root takes them on both halves", () => {
  const root = parseMarkdown("- a\n\n| t |\n| --- |\n", "t").root;
  const [a, table] = root.children;
  assert.deepEqual(fileDropTarget(a, "before"), { id: a.id, zone: "before" });
  assert.deepEqual(fileDropTarget(a, "child"), { id: a.id, zone: "child" });
  assert.deepEqual(fileDropTarget(table, "before"), { id: table.id, zone: "before" });
  assert.equal(fileDropTarget(table, "child"), null);
  assert.deepEqual(fileDropTarget(root, "before"), { id: root.id, zone: "child" });
  assert.deepEqual(fileDropTarget(root, "child"), { id: root.id, zone: "child" });
});

test("The mouse on the left half of a node goes above it, on the right half it becomes its child; the middle belongs to the right half", () => {
  const box = { left: 100, width: 80 };
  assert.equal(pointerZone(100, box), "before");
  assert.equal(pointerZone(139, box), "before");
  assert.equal(pointerZone(139.9, box), "before");
  assert.equal(pointerZone(140, box), "child");
  assert.equal(pointerZone(180, box), "child");
});

const tree = parseMarkdown(
  "# A\n\n- up\n  - kid\n    - deep\n- other\n\n```\ncode\n```\n\n> quote\n\n| a |\n| - |\n| b |\n\ntext\n\n<!-- note -->\n\n---\n",
  "root",
);
/** The node with that text on its first line, or of that kind. */
const node = (name: string): MapNode => {
  let found: MapNode | null = null;
  walk(tree.root, (n) => {
    if (n.text.split("\n")[0] === name || n.kind === name) found ??= n;
  });
  assert.ok(found, name);
  return found;
};
const drop = (dragged: string[], on: string, zone: "before" | "child") => dropTarget(dragged.map(node), node(on), zone);

test("A drop goes above a node or to the end of its children, also where it changes nothing", () => {
  assert.deepEqual(drop(["other"], "up", "before"), { id: node("up").id, zone: "before" });
  assert.deepEqual(drop(["other"], "up", "child"), { id: node("up").id, zone: "child" });
  // Already its child
  assert.deepEqual(drop(["kid"], "up", "child"), { id: node("up").id, zone: "child" });
  assert.deepEqual(drop(["up", "text"], "other", "child"), { id: node("other").id, zone: "child" });
});

test("The moved nodes themselves and their descendants cannot take a drop, with several nodes none of them", () => {
  for (const zone of ["before", "child"] as const) {
    assert.equal(drop(["up"], "up", zone), null);
    assert.equal(drop(["up"], "kid", zone), null);
    assert.equal(drop(["up"], "deep", zone), null);
    assert.equal(drop(["other", "up"], "deep", zone), null);
    // The other way round it can
    assert.ok(drop(["deep"], "up", zone));
  }
});

test("Nothing goes above the root; the root takes children", () => {
  assert.equal(drop(["other"], "root", "before"), null);
  assert.deepEqual(drop(["other"], "root", "child"), { id: tree.root.id, zone: "child" });
});

test("Code, quotes, tables, comments and rules take no children, and a drop above them is possible", () => {
  for (const kind of ["code", "quote", "table", "comment", "rule"]) {
    assert.equal(node(kind).kind, kind);
    assert.equal(drop(["other"], kind, "child"), null, kind);
    assert.deepEqual(drop(["other"], kind, "before"), { id: node(kind).id, zone: "before" }, kind);
  }
});

test("When a moved node is gone, no place takes the drop", () => {
  assert.equal(dropTarget([node("other"), undefined], node("up"), "child"), null);
});

console.log(`carry: ${passed} tests passed`);
