// Unit tests for a node carried by a finger: the scroll of the view at an edge of the map, and the place its label chooses.
import { strict as assert } from "node:assert";
import { EDGE, EDGE_SPEED, edgeVelocity, labelHit } from "../src/ui/rules/touch-drag";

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

console.log(`touch-drag: ${passed} tests passed`);
