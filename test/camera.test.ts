// Unit tests for the camera (src/ui/rules/camera.ts): the computations of the view, and the table of what stops its automatic motions.
// The expected values were taken by running the viewport as it was before the computations were moved out of it, and the expected table is
// what that code did ("今の止め方と計算（確かめた表）" in the design of the change restructure-5-camera).
import { strict as assert } from "node:assert";
import {
  Box, DRAW_MARGIN, FIT_PAD, MANY_NODES, MAX_SCALE, MIN_SCALE, MIN_VISIBLE_HEIGHT, Motion, REVEAL_MARGIN, STOPS, StopEvent, View, branchBox,
  centerPosition, drawnArea, fitTransform, panFrame, revealShift, touches, visibleHeight, zoomAround,
} from "../src/ui/rules/camera";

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

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const view = (tx: number, ty: number, scale: number): View => ({ tx, ty, scale });

// ------------------------------------------------------------------ Fitting the whole map

/** "Fit to view" (20% to 250%). */
const fit = (map: Box, width = 1000, height = 700) => fitTransform(map, width, height, MIN_SCALE, MAX_SCALE, FIT_PAD);
/** A note opened for the first time (50% to 100%; on a phone 100%). */
const firstFit = (map: Box, width = 1000, height = 700, least = 0.5) => fitTransform(map, width, height, least, 1, FIT_PAD);

test("Fit: a map is shown as large as fits, centered in both directions", () => {
  assert.deepEqual(fit(box(0, -300.5, 812.25, 601)), view(70.2237936772047, 350, 1.0582362728785357));
  assert.deepEqual(fit(box(0, -90, 512.5, 200), 390, 700), view(32, 343.6390243902439, 0.6360975609756098));
});

test("Fit: a small map stops at 250%, and at 100% when the note is opened for the first time", () => {
  assert.deepEqual(fit(box(0, -14, 120, 28)), view(350, 350, 2.5));
  assert.deepEqual(firstFit(box(0, -14, 120, 28)), view(440, 350, 1));
});

test("Fit: a map too large at the lowest zoom has the root at the left edge and at the middle height", () => {
  assert.deepEqual(fit(box(-3, -4000, 6000, 8000)), view(32.6, 350, 0.2));
});

test("Fit: each direction is decided on its own", () => {
  // Only too tall: centered across. Only too wide: centered down
  assert.deepEqual(firstFit(box(0, -2000, 900, 4100)), view(275, 350, 0.5));
  assert.deepEqual(firstFit(box(0, -200, 3000, 420)), view(32, 345, 0.5));
});

test("Fit: on a phone a note opened for the first time is not shrunk below 100%", () => {
  assert.deepEqual(firstFit(box(0, -90, 512.5, 200), 390, 700, 1), view(32, 340, 1));
});

test("Fit: up to half a pixel over still counts as fitting", () => {
  assert.deepEqual(firstFit(box(0, -100, 936.5, 200), 1000, 700, 1), view(31.75, 350, 1));
  assert.deepEqual(firstFit(box(0, -100, 936.75, 200), 1000, 700, 1), view(32, 350, 1));
});

test("Fit: nothing to fit, or no pane, gives nothing", () => {
  assert.equal(fit(box(0, 0, 0, 0)), null);
  assert.equal(fit(box(0, -14, 120, 28), 0, 700), null);
  assert.equal(fit(box(0, -14, 120, 28), 1000, 0), null);
});

// ------------------------------------------------------------------ Zooming around a point

const zoom = (from: View, x: number, y: number, factor: number) => zoomAround(from, x, y, factor, MIN_SCALE, MAX_SCALE);

test("Zoom: the point of the map under the pointer stays there", () => {
  assert.deepEqual(zoom(view(32, 350, 1), 500, 300, 1.25), view(-85, 362.5, 1.25));
  assert.deepEqual(zoom(view(32.4, 350.7, 0.8), 120, 640, 0.9), view(41.16, 379.63, 0.7200000000000001));
});

test("Zoom: it stops at 250% and at 20%, still around the point", () => {
  assert.deepEqual(zoom(view(-300, 90, 2.2), 700, 200, 1.5), view(-436.36363636363626, 75.00000000000001, 2.5));
  assert.deepEqual(zoom(view(100, 200, 0.25), 700, 200, 0.5), view(220, 200, 0.2));
});

test("Zoom: at the limit nothing moves", () => {
  assert.deepEqual(zoom(view(100, 200, 2.5), 700, 200, 1.1), view(100, 200, 2.5));
});

// ------------------------------------------------------------------ Bringing a node into view

const AT_100 = view(0, 0, 1);
const reveal = (node: Box, from = AT_100, width = 1000, height = 700) => {
  const { dx, dy } = revealShift(node, from, width, height, REVEAL_MARGIN);
  return [dx, dy];
};

test("Reveal: a node that is seen does not move the view, up to the margin", () => {
  assert.deepEqual(reveal(box(100, 100, 200, 30)), [0, 0]);
  assert.deepEqual(reveal(box(24, 24, 200, 30)), [0, 0]);
});

test("Reveal: a node cut at an edge comes in as far as the margin", () => {
  assert.deepEqual(reveal(box(100, -10, 200, 30)), [0, 34]);
  assert.deepEqual(reveal(box(100, 660, 200, 30)), [0, -14]);
  assert.deepEqual(reveal(box(-40, 100, 200, 30)), [64, 0]);
  assert.deepEqual(reveal(box(900, 100, 200, 30)), [-124, 0]);
});

test("Reveal: of a node larger than the pane, the left and the top are shown", () => {
  assert.deepEqual(reveal(box(300, 100, 1200, 30)), [-276, 0]);
  assert.deepEqual(reveal(box(100, 200, 200, 900)), [0, -176]);
});

test("Reveal: the shift is counted on the screen at any zoom", () => {
  assert.deepEqual(reveal(box(900, -900, 200, 30), view(10.5, 300, 0.5)), [0, 174]);
  assert.deepEqual(reveal(box(400, 300, 200, 30), view(10.5, 300, 2)), [-234.5, -284]);
});

// ------------------------------------------------------------------ Centering a node

test("Center: the middle of the node is in the middle of the pane, at any zoom", () => {
  assert.deepEqual(centerPosition(box(100, 40, 200, 30), 1, 1000, 700), { tx: 300, ty: 295 });
  assert.deepEqual(centerPosition(box(612, -845.5, 171.25, 23), 0.65, 1000, 700), { tx: 46.54374999999999, ty: 892.1 });
  assert.deepEqual(centerPosition(box(612, -845.5, 171.25, 23), 1.7, 390, 701), { tx: -990.9624999999999, ty: 1768.3 });
});

// ------------------------------------------------------------------ The on-screen keyboard

const seenOf = (height: number, seen: { offsetTop: number; height: number }) => visibleHeight(height, 91, seen, MIN_VISIBLE_HEIGHT);

test("Visible height: the whole pane without a keyboard, the part above it with one", () => {
  assert.equal(seenOf(700, { offsetTop: 0, height: 844 }), 700);
  assert.equal(seenOf(60, { offsetTop: 0, height: 844 }), 60);
  assert.equal(seenOf(700, { offsetTop: 0, height: 508 }), 417);
  // The page was pushed up by the keyboard
  assert.equal(seenOf(700, { offsetTop: 60, height: 508 }), 477);
});

test("Visible height: less than 80px left counts as the whole pane", () => {
  assert.equal(seenOf(700, { offsetTop: 0, height: 171 }), 80);
  assert.equal(seenOf(700, { offsetTop: 0, height: 170 }), 700);
});

// ------------------------------------------------------------------ The animated pan

test("Pan: it starts fast, slows down, and ends exactly at its target on its last frame", () => {
  const pan = { start: 1000, fromX: 10, fromY: 20, toX: 110, toY: -20 };
  const frames: [number, number, number, boolean][] = [
    [0, 10, 20, false],
    [16, 34.36652949245543, 10.253388203017831, false],
    [45, 67.8125, -3.125, false],
    [90, 97.5, -15, false],
    [179, 109.99998285322359, -19.999993141289437, false],
    [180, 110, -20, true],
    [200, 110, -20, true],
  ];
  for (const [after, tx, ty, last] of frames) assert.deepEqual(panFrame(pan, 1000 + after, 180), { tx, ty, last }, `${after} ms`);
});

// ------------------------------------------------------------------ What stops the automatic motions

test("Stops: every situation stops exactly the motions it did when each was stopped by hand", () => {
  const expected: Record<StopEvent, Motion[]> = {
    noteLoaded: ["glide", "refit"],
    viewRestored: ["pan", "glide"],
    viewHandedBack: ["centerKeep"],
    fitAsked: ["refit"],
    fitted: ["pan", "glide", "centerKeep"],
    fitOnceAsked: ["refit"],
    paneResized: ["refit"],
    treeChanged: ["refit"],
    pressed: ["centerKeep", "glide", "refit"],
    grabbed: ["pan", "glide"],
    pinched: ["glide", "centerKeep", "refit"],
    wheelTurned: ["glide", "centerKeep", "refit"],
    wheelScrolled: ["pan"],
    zoomed: ["pan"],
    keyPanned: ["centerKeep", "refit"],
    centered: ["pan", "glide"],
    glideStarts: ["pan"],
    panTakesOver: ["glide"],
    glideEnded: ["glide"],
    panEnded: ["pan"],
    centerKeepEnded: ["centerKeep"],
  };
  assert.deepEqual(STOPS, expected);
});

// ------------------------------------------------------------------ What is drawn on a large map

test("Drawn area: more than 400 nodes are many, and 200px around the pane are drawn", () => {
  assert.deepEqual([MANY_NODES, DRAW_MARGIN], [400, 200]);
});

test("Drawn area: the pane and the margin around it, in the coordinates of the map", () => {
  assert.deepEqual(drawnArea(view(0, 0, 1), 1000, 700, 200), box(-200, -200, 1400, 1100));
  assert.deepEqual(drawnArea(view(300, -4000, 1), 1000, 700, 200), box(-500, 3800, 1400, 1100));
  // The margin is counted on the screen: zoomed out it is wider on the map, zoomed in narrower
  assert.deepEqual(drawnArea(view(100, 50, 0.2), 1000, 700, 200), box(-1500, -1250, 7000, 5500));
  assert.deepEqual(drawnArea(view(100, 50, 2.5), 1000, 700, 200), box(-120, -100, 560, 440));
});

test("Drawn area: every box that can be seen in the pane touches it, at any zoom and position", () => {
  for (const v of [view(0, 0, 1), view(-812.5, 9130.25, 0.2), view(40, -733, 1.3), view(-5000, -20000, 2.5)]) {
    const area = drawnArea(v, 1000, 700, DRAW_MARGIN);
    // A node of 100 by 20 on the screen whose left top corner is at (x, y) of the pane
    const at = (x: number, y: number) => box((x - v.tx) / v.scale, (y - v.ty) / v.scale, 100 / v.scale, 20 / v.scale);
    for (const [x, y] of [[0, 0], [-99, 350], [999, 350], [500, -19], [500, 699], [-280, 350], [1180, 350], [500, -200], [500, 880]]) {
      assert.ok(touches(at(x, y), area), JSON.stringify([v, x, y]));
    }
    for (const [x, y] of [[-320, 350], [1220, 350], [500, -240], [500, 920]]) assert.ok(!touches(at(x, y), area), JSON.stringify([v, x, y]));
  }
});

test("Touches: a shared edge counts, a gap on either side does not, and a box around the area does", () => {
  const area = box(-200, -200, 1400, 1100);
  assert.ok(touches(box(-300, 0, 100, 20), area) && touches(box(1200, 0, 100, 20), area));
  assert.ok(touches(box(0, -220, 100, 20), area) && touches(box(0, 900, 100, 20), area));
  assert.ok(!touches(box(-300.5, 0, 100, 20), area) && !touches(box(1200.5, 0, 100, 20), area));
  assert.ok(!touches(box(0, -220.5, 100, 20), area) && !touches(box(0, 900.5, 100, 20), area));
  assert.ok(touches(box(-5000, -5000, 10000, 10000), area));
});

test("Branch: from the right edge of the parent to the right edge of the child, over the height of both", () => {
  assert.deepEqual(branchBox(box(0, 100, 150, 30), box(186, 400, 200, 24)), box(150, 100, 236, 324));
  assert.deepEqual(branchBox(box(0, 100, 150, 30), box(186, -50, 200, 24)), box(150, -50, 236, 180));
  // The child is lower than the parent is high
  assert.deepEqual(branchBox(box(0, 100, 150, 90), box(186, 130, 200, 24)), box(150, 100, 236, 90));
});

test("Branch: one that crosses the area touches it although both its nodes are outside", () => {
  const area = drawnArea(view(0, 0, 1), 1000, 700, DRAW_MARGIN);
  const [parent, child] = [box(300, -2000, 150, 30), box(486, 2500, 200, 24)];
  assert.ok(!touches(parent, area) && !touches(child, area));
  assert.ok(touches(branchBox(parent, child), area));
  // Not when it passes beside the pane
  assert.ok(!touches(branchBox(box(1300, -2000, 150, 30), box(1486, 2500, 200, 24)), area));
});

console.log(`camera: ${passed} tests passed`);
