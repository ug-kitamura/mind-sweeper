// Unit tests for the momentum after a fast swipe or pinch (the speed at the lift, the thresholds, the decay).
import { strict as assert } from "node:assert";
import {
  PAN_DECAY_MS, PAN_MAX_SPEED, Tracker, ZOOM_DECAY_MS, ZOOM_MAX_RATE, decay, panMomentum, zoomMomentum,
} from "../src/ui/rules/momentum";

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

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test("A finger moving 200px to the right in 0.1 seconds, lifted right away: 2px per ms", () => {
  const tracker = new Tracker();
  for (let i = 0; i <= 10; i++) tracker.add(1000 + i * 10, [100 + i * 20, 300]);
  const v = tracker.velocity(1105);
  assert.ok(v);
  near(v[0], 2);
  near(v[1], 0);
  assert.deepEqual(panMomentum(v[0], v[1]), { vx: 2, vy: 0 });
});

test("Only the last 0.1 seconds count: fast at first, slow at the end is slow", () => {
  const tracker = new Tracker();
  for (let i = 0; i <= 10; i++) tracker.add(i * 10, [i * 30, 0]);
  for (let i = 1; i <= 20; i++) tracker.add(100 + i * 10, [300 + i, 0]);
  const v = tracker.velocity(300);
  assert.ok(v);
  near(v[0], 0.1);
  assert.equal(panMomentum(v[0], v[1] ?? 0), null);
});

test("Stopped before lifting: nothing", () => {
  const tracker = new Tracker();
  for (let i = 0; i <= 10; i++) tracker.add(i * 10, [i * 20, 0]);
  assert.equal(tracker.velocity(300), null);
  assert.equal(tracker.velocity(160), null);
  assert.ok(tracker.velocity(140));
});

test("Two reports at the same moment are one: the second replaces the first (two fingers that move together)", () => {
  const tracker = new Tracker();
  // The distance between two fingers that move sideways together: each move is seen half done first
  for (let i = 0; i <= 10; i++) {
    tracker.add(i * 10, [Math.log(10)]);
    tracker.add(i * 10 + 1, [Math.log(40)]);
  }
  const v = tracker.velocity(105);
  assert.ok(v);
  near(v[0], 0);
});

test("Too little is known: one sample, or two at the same time", () => {
  const tracker = new Tracker();
  assert.equal(tracker.velocity(0), null);
  tracker.add(0, [0, 0]);
  assert.equal(tracker.velocity(5), null);
  tracker.add(0, [50, 0]);
  assert.equal(tracker.velocity(5), null);
});

test("Thresholds and limits of a pan: 300px per second starts it, the direction is kept when the speed is capped", () => {
  assert.equal(panMomentum(0.29, 0), null);
  assert.deepEqual(panMomentum(0.3, 0), { vx: 0.3, vy: 0 });
  {
    const m = panMomentum(-6, 8);
    assert.ok(m);
    near(Math.hypot(m.vx, m.vy), PAN_MAX_SPEED);
    near(m.vx / m.vy, -6 / 8);
  }
});

test("Thresholds and limits of a pinch: 8% in 0.1 seconds starts it, both ways", () => {
  assert.equal(zoomMomentum(Math.log(1.07) / 100), 0);
  near(zoomMomentum(Math.log(1.1) / 100), Math.log(1.1) / 100);
  near(zoomMomentum(-Math.log(1.1) / 100), -Math.log(1.1) / 100);
  assert.equal(zoomMomentum(0.01), ZOOM_MAX_RATE);
  assert.equal(zoomMomentum(-0.01), -ZOOM_MAX_RATE);
});

test("The most a pinch adds is about a sixth", () => {
  assert.ok(Math.exp(ZOOM_MAX_RATE * ZOOM_DECAY_MS) < 1.17);
});

test("The decay: the distance adds up to speed × decay however the frames are cut, and the speed only falls", () => {
  for (const frame of [4, 16.7, 33, 120]) {
    let v = 1;
    let total = 0;
    for (let t = 0; t < 5000; t += frame) {
      const step = decay(v, frame, PAN_DECAY_MS);
      assert.ok(step.v < v && step.moved > 0);
      total += step.moved;
      v = step.v;
    }
    near(total, PAN_DECAY_MS, 0.01);
  }
  near(decay(-2, 300, 300).v, -2 / Math.E);
  near(decay(2, 1e9, 250).moved, 500);
});

console.log(`momentum: ${passed} tests passed`);
