// Phone: what a finger must not do (edit, move a node, start a system drag), and momentum.
const assert = require("node:assert/strict");

module.exports = async ({ step, withTouch, slide }) => {
  await step("Phone: a finger does not edit or move a node. A second tap on a node without children and a long press only select, and a drag from a node pans the view", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const text = (await t.state()).text;
      // A node without children that is on screen
      const leaf = "Markdown をそのままマップで編集する";
      const b = await t.box(leaf);
      const [x, y] = [b.x + 20, b.y + b.h / 2];
      await t.tap(x, y);
      await t.tap(x, y);
      let now = await t.state();
      assert.deepEqual([now.selected, now.editing], [[leaf], false], "tapped twice");
      await t.fingers("touchStart", [[x, y]]);
      await t.wait(1000);
      now = await t.state();
      assert.equal(now.editing, false, "held for a second");
      await t.fingers("touchEnd", []);
      await t.wait();
      now = await t.state();
      assert.deepEqual([now.selected, now.editing, now.text === text], [[leaf], false, true], "after the long press");

      // A drag that starts on another node pans, and that node is not selected or moved
      const from = await t.box("目的");
      const start = [from.x + 15, from.y + from.h / 2];
      await t.fingers("touchStart", [start]);
      for (let i = 1; i <= 10; i++) {
        await t.fingers("touchMove", [[start[0] - i * 10, start[1]]]);
        await t.wait(16);
      }
      // The finger stops before it is lifted, so the view is not carried on
      await t.wait(120);
      const during = await t.state();
      assert.equal(during.ghost, false, "no node is being dragged");
      await t.fingers("touchEnd", []);
      await t.wait();
      const after = await t.state();
      assert.ok(Math.abs(after.tx - now.tx + 100) < 1, `moved ${after.tx - now.tx}`);
      assert.deepEqual([after.selected, after.editing, after.text === text], [[leaf], false, true], "after the drag");

      // Folding still works: a tap selects, a second tap on a node with children folds it
      await t.tapNode("目的");
      assert.deepEqual((await t.state()).selected, ["目的"]);
      const open = (await t.state()).nodes;
      await t.tapNode("目的");
      assert.ok((await t.state()).nodes < open, "folded");
      assert.equal((await t.state()).text, text);
    });
    // On desktop a finger still edits on a long press
    await withTouch(1000, 700, "", async (t) => {
      const b = await t.box("Markdown をそのままマップで編集する");
      await t.fingers("touchStart", [[b.x + 20, b.y + b.h / 2]]);
      await t.wait(700);
      assert.equal((await t.state()).editing, true);
      await t.fingers("touchEnd", []);
      await t.page.keyboard.press("Escape");
    });
  });

  await step("Phone: nothing in the map can be lifted by the system's drag and drop, and what is dropped from outside Obsidian is not taken. On desktop both work", async () => {
    const lifted = (t) =>
      t.page.evaluate(() => {
        const event = new DragEvent("dragstart", { bubbles: true, cancelable: true });
        document.querySelector(".mind-sweeper-node").dispatchEvent(event);
        return !event.defaultPrevented;
      });
    const dropped = (t) =>
      t.page.evaluate(async () => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(4)], "Web Archive.webarchive"));
        const target = document.querySelector(".mind-sweeper-node");
        const r = target.getBoundingClientRect();
        for (const type of ["dragover", "drop"]) {
          target.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.right - 1, clientY: r.y + 4 }));
        }
        await new Promise((done) => setTimeout(done, 500));
        return window.h.log.created.slice();
      });
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const text = (await t.state()).text;
        assert.equal(await lifted(t), false, device);
        assert.deepEqual(await dropped(t), [], device);
        assert.equal((await t.state()).text, text, device);
      });
    }
    await withTouch(1000, 700, "", async (t) => {
      assert.equal(await lifted(t), true);
      assert.deepEqual(await dropped(t), ["Web Archive.webarchive"]);
    });
  });

  /**
   * Moves the fingers from one set of points to another in ms milliseconds and lifts them hold milliseconds later.
   * The times are given to the browser (in the past, ending now), so the speed the map sees does not depend on how fast the test runs.
   */
  const flick = async (t, from, to, ms, hold = 5, steps = 5) => {
    const start = Date.now() / 1000 - (ms + hold) / 1000;
    await t.fingers("touchStart", from, start);
    for (let i = 1; i <= steps; i++) {
      const at = from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / steps, y + ((to[n][1] - y) * i) / steps]);
      await t.fingers("touchMove", at, start + (ms * i) / steps / 1000);
    }
    await t.fingers("touchEnd", [], start + (ms + hold) / 1000);
  };

  await step("Phone: a fast swipe carries the view on and it slows down to a stop; a slow one and one that stopped before lifting do not; a touch stops it. No momentum for a pen on a tablet, the mouse or a finger on desktop, or with animation off; a pen stops what a finger started", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      // Up and to the left, from a node: 1.2 and 1.6px per ms, carried on by 120 times that. The node is not selected
      const b = await t.box("目的");
      let before = await t.state();
      await flick(t, [[b.x + 20, b.y + b.h / 2]], [[b.x - 100, b.y + b.h / 2 - 160]], 100);
      await t.wait(2000);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx + 120 + 144) < 6 && Math.abs(after.ty - before.ty + 160 + 192) < 6, `${after.tx - before.tx}, ${after.ty - before.ty}`);
      assert.deepEqual(after.selected, before.selected);

      const [x, y] = await t.background();
      // 200px in 0.1 seconds is 2px per ms: carried on by 2 × 120 = 240px (less the last crawl that is cut off)
      before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      const lifted = await t.state();
      assert.ok(lifted.tx >= before.tx + 199 && lifted.tx < before.tx + 400, `at the lift ${lifted.tx - before.tx}`);
      await t.wait(2000);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 440) < 6, `carried on to ${after.tx - before.tx}`);
      assert.ok(Math.abs(after.ty - before.ty) < 1 && after.scale === before.scale);
      await t.wait(300);
      assert.equal((await t.state()).tx, after.tx, "it has stopped");

      // Slowly: where the finger was lifted
      before = await t.state();
      await flick(t, [[x, y]], [[x - 200, y]], 2000, 5, 20);
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx + 200) < 1, `slow: ${after.tx - before.tx}`);

      // Fast, but the finger stopped for 0.2 seconds before it was lifted
      before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100, 200);
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `stopped first: ${after.tx - before.tx}`);

      // A finger put on the map stops it there
      await flick(t, [[x, y]], [[x - 200, y]], 100);
      await t.fingers("touchStart", [[x, y]]);
      const held = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, held.tx, "a touch stops it");
      assert.ok(held.tx > before.tx + 200 - 200 - 240 + 20, "it was stopped on the way");
      await t.fingers("touchEnd", []);
      await t.wait(300);
      assert.equal((await t.state()).tx, held.tx);

      // With animation off nothing is carried on
      await t.page.evaluate(async () => {
        window.h.plugin.data.animate = false;
        await window.h.plugin.saveSettings();
      });
      before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `animation off: ${after.tx - before.tx}`);
      await t.page.evaluate(async () => {
        window.h.plugin.data.animate = true;
        await window.h.plugin.saveSettings();
      });
    });
    // A tablet has it too
    await withTouch(1024, 768, "tablet", async (t) => {
      const [x, y] = await t.background();
      const before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      await t.wait(2000);
      const after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 440) < 6, `tablet: ${after.tx - before.tx}`);
    });
    // A pen on a tablet follows the other rules of a finger, but it leaves the view where it was lifted
    await withTouch(1024, 768, "tablet", async (t) => {
      const [x, y] = await t.background();
      let before = await t.state();
      const start = Date.now() / 1000 - 0.105;
      await t.pen("mousePressed", x, y, start);
      for (let i = 1; i <= 5; i++) await t.pen("mouseMoved", x + 40 * i, y, start + 0.02 * i);
      await t.pen("mouseReleased", x + 200, y, start + 0.105);
      const lifted = await t.state();
      assert.ok(Math.abs(lifted.tx - before.tx - 200) < 1, `pen, at the lift ${lifted.tx - before.tx}`);
      await t.wait(400);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `pen on a tablet: ${after.tx - before.tx}`);
      assert.ok(Math.abs(after.ty - before.ty) < 1 && after.scale === before.scale);

      // What a finger's flick started is stopped by the pen put on the map
      before = after;
      await flick(t, [[x, y]], [[x - 200, y]], 100);
      await t.pen("mousePressed", x, y);
      const held = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, held.tx, "a pen stops it");
      assert.ok(held.tx > before.tx - 440 + 20, "it was stopped on the way");
      await t.pen("mouseReleased", x, y);
      await t.wait(300);
      assert.equal((await t.state()).tx, held.tx);
    });
    // On desktop neither a finger nor the mouse has it
    await withTouch(1000, 700, "", async (t) => {
      const [x, y] = await t.background();
      let before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      await t.wait(400);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `finger on desktop: ${after.tx - before.tx}`);
      before = after;
      await t.page.mouse.move(x, y);
      await t.page.mouse.down();
      await t.page.mouse.move(x + 100, y);
      await t.page.mouse.move(x + 200, y);
      await t.page.mouse.up();
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `mouse: ${after.tx - before.tx}`);
    });
  });

  await step("Phone: a fast pinch carries the zoom on a little around the point between the fingers and stops at the limit; a slow pinch does not", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const { left, top, width, height } = await t.state();
      const [cx, cy] = [left + width / 2, top + height / 2];
      const pair = (span) => [[cx - span / 2, cy], [cx + span / 2, cy]];
      /** The point of the map under the middle of the two fingers. */
      const under = (s) => [(cx - s.left - s.tx) / s.scale, (cy - s.top - s.ty) / s.scale];
      const settled = async () => {
        await t.wait(1200);
        return t.state();
      };

      // Slowly from 200px apart to 100px: half the zoom, and it stays there
      let before = await t.state();
      await flick(t, pair(200), pair(100), 2000, 5, 20);
      let after = await settled();
      assert.ok(Math.abs(after.scale / before.scale - 0.5) < 0.005, `slow pinch: ${after.scale / before.scale}`);

      // Fast from 100px to 200px: twice the zoom at the lift, then about a sixth more (the most a pinch adds)
      before = after;
      await flick(t, pair(100), pair(200), 100);
      after = await settled();
      const ratio = after.scale / before.scale;
      assert.ok(ratio > 2 * 1.1 && ratio < 2 * 1.17, `fast pinch out: ${ratio}`);
      const [px, py] = under(before);
      const [qx, qy] = under(after);
      assert.ok(Math.abs(px - qx) < 1 && Math.abs(py - qy) < 1, `the point between the fingers moved: ${px - qx}, ${py - qy}`);
      await t.wait(300);
      assert.equal((await t.state()).scale, after.scale, "it has stopped");

      // Fast again: it stops at 250%
      await flick(t, pair(100), pair(200), 100);
      after = await settled();
      assert.equal(after.scale, 2.5);

      // Fast from 200px to 100px: half, then smaller still
      before = after;
      await flick(t, pair(200), pair(100), 100);
      after = await settled();
      assert.ok(after.scale / before.scale < 0.5 / 1.1 && after.scale / before.scale > 0.5 / 1.17, `fast pinch in: ${after.scale / before.scale}`);
    });
  });

  await step("Phone: fingers that are on the map when the spinner appears do nothing until they are lifted", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate(() => window.h.view.setViewData("# 枝\n\n" + Array.from({ length: 2100 }, (_, i) => `- 項目 ${i}\n`).join(""), true));
      const { width, height } = await t.state();
      const [cx, cy] = [width / 2, height * 0.75];
      const calm = () => t.page.waitForFunction(() => !document.querySelector(".mind-sweeper-busy, .is-waiting, .is-loading"));
      for (const count of [1, 2]) {
        await calm();
        await t.page.evaluate(() => window.h.view.canvas.collapseAll());
        await t.wait();
        const at = (span, y) => [[cx - span / 2, y], [cx + span / 2, y]].slice(0, count);
        await t.fingers("touchStart", at(100, cy));
        await slide(t, at(100, cy), at(120, cy - 20));
        // The spinner stays until the fingers are lifted
        await t.page.evaluate(() => {
          const { layout } = window.h.view.canvas.parts;
          layout.idle = () => new Promise((resolve) => (window.leave = resolve));
          window.h.view.canvas.expandAll();
        });
        await t.page.waitForFunction(() => window.leave && !document.querySelector(".is-unplaced, .is-waiting"));
        await t.wait();
        const before = await t.state();
        await slide(t, at(120, cy - 20), at(240, cy - 200));
        await t.fingers("touchEnd", []);
        await t.wait();
        assert.deepEqual(await t.state(), before, count + " fingers");
        await t.page.evaluate(() => {
          delete window.h.view.canvas.parts.layout.idle;
          window.leave();
          delete window.leave;
        });
        await calm();
        // The next touch works again
        await t.fingers("touchStart", at(100, cy));
        await slide(t, at(100, cy), at(120, cy - 100));
        await t.fingers("touchEnd", []);
        await t.wait();
        assert.notEqual((await t.state()).ty, before.ty, count + " fingers");
      }
    });
  });
};
