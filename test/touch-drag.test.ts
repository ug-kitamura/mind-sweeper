// Unit tests for the scroll of the view while a finger carries a node at an edge of the map.
import { strict as assert } from "node:assert";
import { EDGE, EDGE_SPEED, edgeVelocity } from "../src/ui/touch-drag";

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

console.log(`touch-drag: ${passed} tests passed`);
