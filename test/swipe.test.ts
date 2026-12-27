// Unit tests for telling a two-finger swipe from a pan or a pinch (src/ui/swipe.ts).
import { strict as assert } from "node:assert";
import { TwoFingers, swipeDirection } from "../src/ui/swipe";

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

const from: TwoFingers = { x: 100, y: 400, span: 40, time: 1000 };
const to = (change: Partial<TwoFingers>): TwoFingers => ({ ...from, ...change });

test("a quick move to the right or to the left is a swipe", () => {
  assert.equal(swipeDirection(from, to({ x: 220, time: 1200 })), "right");
  assert.equal(swipeDirection(from, to({ x: -20, time: 1200 })), "left");
});

test("the limits: 0.5 seconds, 60px, twice as far sideways, a quarter of the distance between the fingers", () => {
  assert.equal(swipeDirection(from, to({ x: 160, time: 1500 })), "right");
  assert.equal(swipeDirection(from, to({ x: 160, time: 1501 })), null);
  assert.equal(swipeDirection(from, to({ x: 159, time: 1200 })), null);
  assert.equal(swipeDirection(from, to({ x: 200, y: 450, time: 1200 })), "right");
  assert.equal(swipeDirection(from, to({ x: 200, y: 451, time: 1200 })), null);
  assert.equal(swipeDirection(from, to({ x: 200, span: 49, time: 1200 })), "right");
  assert.equal(swipeDirection(from, to({ x: 200, span: 50, time: 1200 })), null);
  assert.equal(swipeDirection(from, to({ x: 200, span: 31, time: 1200 })), "right");
  assert.equal(swipeDirection(from, to({ x: 200, span: 30, time: 1200 })), null);
});

test("a move up or down, a pinch in place and fingers that touch each other are not swipes", () => {
  assert.equal(swipeDirection(from, to({ y: 200, time: 1200 })), null);
  assert.equal(swipeDirection(from, to({ span: 120, time: 1200 })), null);
  assert.equal(swipeDirection(to({ span: 0 }), to({ x: 220, span: 0, time: 1200 })), null);
});

console.log(`swipe: ${passed} tests passed`);
