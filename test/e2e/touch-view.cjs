// Fingers: panning, zooming, the panel, and Obsidian's own swipes.
const assert = require("node:assert/strict");

module.exports = async ({ step, withTouch, slide, asked, bigNote, drawnOn }) => {
  await step("Fingers: a tap selects and a drag on the background pans. Two fingers zoom around the point between them, stop at the limit, and pan together", async () => {
    await withTouch(1000, 700, "", async (t) => {
      await t.tapNode("目的");
      assert.deepEqual((await t.state()).selected, ["目的"]);
      const [x, y] = await t.background();
      let before = await t.state();
      await t.fingers("touchStart", [[x, y]]);
      await slide(t, [[x, y]], [[x + 60, y - 40]]);
      await t.fingers("touchEnd", []);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 60) < 1 && Math.abs(after.ty - before.ty + 40) < 1, "one finger pans");
      assert.equal(after.scale, before.scale);

      // Pinch out to twice the distance: twice the zoom, and the point of the map between the fingers stays there
      const [bx, by] = await t.background();
      before = await t.state();
      assert.ok(before.scale <= 1);
      const mid = { x: bx + 50, y: by };
      const mapPoint = (s) => [(mid.x - s.left - s.tx) / s.scale, (mid.y - s.top - s.ty) / s.scale];
      await t.fingers("touchStart", [[bx + 25, by], [bx + 75, by]]);
      await slide(t, [[bx + 25, by], [bx + 75, by]], [[bx, by], [bx + 100, by]]);
      after = await t.state();
      assert.ok(Math.abs(after.scale - before.scale * 2) < 0.01, `zoom ${before.scale} → ${after.scale}`);
      const [p0, p1] = [mapPoint(before), mapPoint(after)];
      assert.ok(Math.abs(p0[0] - p1[0]) < 1 && Math.abs(p0[1] - p1[1]) < 1, "the point between the fingers stays");
      assert.deepEqual(after.selected, ["目的"]);
      // Moving both fingers together pans and does not zoom
      await slide(t, [[bx, by], [bx + 100, by]], [[bx + 80, by - 30], [bx + 180, by - 30]]);
      const moved = await t.state();
      assert.ok(Math.abs(moved.tx - after.tx - 80) < 1 && Math.abs(moved.ty - after.ty + 30) < 1, "two fingers pan");
      assert.ok(Math.abs(moved.scale - after.scale) < 0.001);
      // Further apart: the zoom stops at 250%
      await slide(t, [[bx + 80, by - 30], [bx + 180, by - 30]], [[bx - 20, by - 30], [bx + 380, by - 30]]);
      assert.equal((await t.state()).scale, 2.5);
      await t.fingers("touchEnd", []);
      assert.equal(await t.page.evaluate(() => window.h.text()), before.text);
    });
  });

  await step("Fingers: the second finger undoes what the first one started (selection, long press, drag). The finger that stays after a pinch does nothing", async () => {
    await withTouch(1000, 700, "", async (t) => {
      const start = await t.state();
      assert.deepEqual(start.selected, ["検討メモ"]);
      const node = await t.box("目的");
      const first = [node.x + 15, node.y + node.h / 2];
      const [bx, by] = await t.background();
      // The first finger is on a node (which selects it), the second lands on the background
      await t.fingers("touchStart", [first]);
      await t.wait(100);
      assert.deepEqual((await t.state()).selected, ["目的"]);
      await t.fingers("touchStart", [first, [bx, by]]);
      await slide(t, [first, [bx, by]], [first, [bx + 120, by]]);
      let now = await t.state();
      assert.notEqual(now.scale, start.scale);
      assert.deepEqual(now.selected, ["検討メモ"], "the selection is back");
      // Past the long-press time: editing does not start
      await t.wait(700);
      now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.nodes, start.nodes, "nothing folded");
      // One finger is lifted; the one that stays neither pans nor selects
      await t.fingers("touchEnd", [first]);
      await slide(t, [first], [[first[0] + 50, first[1] + 20]]);
      const stayed = await t.state();
      assert.equal(stayed.tx, now.tx);
      assert.equal(stayed.ty, now.ty);
      assert.deepEqual(stayed.selected, ["検討メモ"]);
      await t.fingers("touchEnd", []);
      await t.wait();
      assert.equal((await t.state()).text, start.text);
      // Once all fingers are lifted, a tap works again
      await t.tapNode("今後");
      assert.deepEqual((await t.state()).selected, ["今後"]);

      // A node being dragged: the second finger drops the drag, and the node does not move
      const drag = await t.box("自動で開く設定");
      const from = [drag.x + 15, drag.y + drag.h / 2];
      await t.fingers("touchStart", [from]);
      await slide(t, [from], [[from[0] + 10, from[1] - 60]]);
      assert.equal((await t.state()).ghost, true);
      const [cx, cy] = await t.background();
      await t.fingers("touchStart", [[from[0] + 10, from[1] - 60], [cx, cy]]);
      await t.wait(50);
      assert.equal((await t.state()).ghost, false);
      await t.fingers("touchEnd", []);
      await t.wait();
      const end = await t.state();
      assert.equal(end.text, start.text);
      assert.deepEqual(end.selected, ["今後"]);
    });
  });

  await step("Fingers: a pinch works during a presentation", async () => {
    await withTouch(1000, 700, "", async (t) => {
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      await t.wait(1800);
      const before = await t.state();
      const [bx, by] = await t.background();
      await t.fingers("touchStart", [[bx + 30, by], [bx + 70, by]]);
      await slide(t, [[bx + 30, by], [bx + 70, by]], [[bx + 20, by], [bx + 80, by]]);
      await t.fingers("touchEnd", []);
      const after = await t.state();
      assert.ok(Math.abs(after.scale - Math.min(2.5, before.scale * 1.5)) < 0.01, `zoom ${before.scale} → ${after.scale}`);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
  });

  await step("Phone: a note opened for the first time is not shrunk below 100% (the root is at the middle of the left edge). Fit to view still fits everything", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const s = await t.state();
      assert.equal(s.scale, 1);
      const root = await t.box("検討メモ");
      assert.ok(Math.abs(root.x - s.left - 32) < 2, `root at the left edge: ${root.x - s.left}`);
      assert.ok(Math.abs(root.y + root.h / 2 - s.top - s.height / 2) < 2, "root at the middle");
      await t.page.evaluate(() => window.h.view.canvas.fit());
      await t.wait();
      const fitted = await t.state();
      assert.ok(fitted.scale < 1);
      const far = await t.box("Shift+Enter: 上に足す");
      assert.ok(far.x + far.w <= fitted.left + fitted.width, "the whole map is inside");
    });
    // On desktop a narrow pane still shrinks to 50%
    await withTouch(390, 844, "", async (t) => assert.equal((await t.state()).scale, 0.5));
  });

  await step("Phone: the panel starts collapsed, collapses after one choice and after a press outside, and leaves the remembered state alone. On a tablet it stays open", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const remembered = () => t.page.evaluate(() => window.h.plugin.data.paletteOpen);
      const toggle = async () => {
        const r = await t.page.evaluate(() => {
          const b = document.querySelector(".mind-sweeper-palette-toggle").getBoundingClientRect();
          return [b.x + b.width / 2, b.y + b.height / 2];
        });
        await t.tap(r[0], r[1]);
      };
      assert.equal(await remembered(), true);
      assert.equal((await t.state()).panelClosed, true);
      await t.tapNode("目的");
      await toggle();
      assert.equal((await t.state()).panelClosed, false);
      // The buttons are large enough for a finger
      const sizes = await t.page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-palette-button")].map((b) => b.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
      assert.ok(sizes.length > 18 && sizes.every((size) => size >= 44), "44px buttons: " + sizes.join(","));
      const bulb = await t.page.evaluate(() => {
        const b = document.querySelector('.mind-sweeper-palette-button[data-icon="idea"]').getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      });
      await t.tap(bulb[0], bulb[1]);
      let s = await t.state();
      assert.ok(s.text.includes("# 💡 目的"), "the icon is set");
      assert.equal(s.panelClosed, true, "collapsed after the choice");
      // Open again and tap another node: it is selected and the panel collapses
      await toggle();
      assert.equal((await t.state()).panelClosed, false);
      await t.tapNode("仕様");
      s = await t.state();
      assert.deepEqual(s.selected, ["仕様"]);
      assert.equal(s.panelClosed, true);
      // Opening and collapsing with the button does not change what is remembered
      await toggle();
      await toggle();
      assert.equal((await t.state()).panelClosed, true);
      assert.equal(await remembered(), true);
    });
    await withTouch(820, 1180, "tablet", async (t) => {
      assert.equal((await t.state()).panelClosed, false);
      await t.tapNode("目的");
      const bulb = await t.page.evaluate(() => {
        const b = document.querySelector('.mind-sweeper-palette-button[data-icon="idea"]').getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2, b.width];
      });
      assert.ok(bulb[2] >= 44);
      await t.tap(bulb[0], bulb[1]);
      const s = await t.state();
      assert.ok(s.text.includes("# 💡 目的"));
      assert.equal(s.panelClosed, false);
    });
  });

  await step("Phone: a press near the fold dot folds. On desktop the same place is outside the dot and the sizes are as before", async () => {
    // 12px to the right of the dot's center (the dot's own area ends 9px from the center).
    // Pressed with the mouse: the browser moves a finger that lands near something pressable onto it, which would hide the size of the area
    const beside = (b) => [b.fold.x + 7 + 12, b.fold.y + b.fold.h / 2];
    const press = async (t, x, y) => {
      await t.page.mouse.click(x, y);
      await t.wait();
    };
    await withTouch(390, 844, "phone", async (t) => {
      const before = await t.state();
      const [x, y] = beside(await t.box("目的"));
      await press(t, x, y);
      const after = await t.state();
      assert.deepEqual(after.selected, ["目的"]);
      assert.ok(after.nodes < before.nodes, "folded");
      // The dot itself looks the same: its area grew through a transparent box around it
      const area = await t.page.evaluate(() => {
        const fold = [...document.querySelectorAll(".mind-sweeper-node.has-children .mind-sweeper-fold")][0];
        const box = fold.getBoundingClientRect();
        const extra = getComputedStyle(fold, "::after");
        return [box.width, box.height, parseFloat(extra.width), parseFloat(extra.height)];
      });
      assert.deepEqual(area.slice(0, 2), [16, 15]);
      assert.ok(area[2] >= 32 && area[3] >= 32, "area: " + area.join(","));
    });
    await withTouch(1000, 700, "", async (t) => {
      const before = await t.state();
      const [x, y] = beside(await t.box("目的"));
      await press(t, x, y);
      const after = await t.state();
      assert.equal(after.nodes, before.nodes, "not folded");
      const size = await t.page.evaluate(() => document.querySelector('.mind-sweeper-palette-button[data-icon="idea"]').getBoundingClientRect().width);
      assert.equal(size, 28);
    });
  });

  /** Puts two fingers on the map 40px apart, moves both sideways by dx in about `ms`, and lifts them. */
  const twoFingerMove = async (t, dx, ms) => {
    // Moving right, they start at the free point (clear of the undo and redo buttons at the bottom left)
    const [bx, by] = await t.background();
    const { left, width } = await t.state();
    const x = dx > 0 ? bx : left + width - 100;
    const from = [[x, by], [x + 40, by]];
    const steps = Math.max(4, Math.round(ms / 100));
    await t.fingers("touchStart", from);
    for (let i = 1; i <= steps; i++) {
      await t.fingers("touchMove", from.map(([fx, fy]) => [fx + (dx * i) / steps, fy]));
      await t.wait(ms / steps);
    }
    await t.fingers("touchEnd", []);
    await t.wait();
  };

  await step("Phone: two fingers moved sideways pan the map, quickly or slowly, and neither switch the view nor open a sidebar (during a presentation too)", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      for (const [dx, ms] of [[120, 60], [-120, 60], [120, 900]]) {
        const before = await t.state();
        await twoFingerMove(t, dx, ms);
        const after = await t.state();
        assert.ok(Math.abs(after.tx - before.tx - dx) < 1, `moved ${after.tx - before.tx} for ${dx} in ${ms}ms`);
        assert.equal(after.scale, before.scale);
      }
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      await t.wait(1800);
      const shown = await t.state();
      await twoFingerMove(t, 120, 60);
      const after = await t.state();
      assert.ok(Math.abs(after.tx - shown.tx - 120) < 1, `moved ${after.tx - shown.tx} while presenting`);
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), true);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
      assert.deepEqual(await asked(t), { views: [], sides: [] });
    });
  });

  await step("Phone: Obsidian's own swipes are kept off the map (and off the whole pane during a presentation). On desktop nothing is marked", async () => {
    const marks = (t) =>
      t.page.evaluate(() => {
        const off = (el) => !!el.closest("[data-ignore-swipe]");
        return [off(document.querySelector(".mind-sweeper-root")), off(document.querySelector(".view-header"))];
      });
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        assert.deepEqual(await marks(t), [true, false], device);
        await t.page.evaluate(() => window.h.view.setPresenting(true));
        assert.deepEqual(await marks(t), [true, true], device + " presenting");
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        assert.deepEqual(await marks(t), [true, false], device + " after");
      });
    }
    await withTouch(1000, 700, "", async (t) => {
      assert.deepEqual(await marks(t), [false, false]);
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      assert.deepEqual(await marks(t), [false, false]);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
  });

  await step("Presentation: when the pane is taken out of its tab before the view is closed, nothing stays hidden", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const left = await t.page.evaluate(async () => {
        const pane = window.h.view.containerEl;
        // The test page has no tab around the pane, so one is put there (in Obsidian it is the `.workspace-leaf`)
        const tab = document.createElement("div");
        tab.style.cssText = "flex: 1; display: flex; flex-direction: column; min-height: 0";
        pane.replaceWith(tab);
        tab.appendChild(pane);
        window.h.view.setPresenting(true);
        const during = document.querySelectorAll(".mind-sweeper-present-path").length;
        // What Obsidian does when it goes back in the history: the pane leaves the tab, then the view is closed
        pane.remove();
        await window.h.view.onClose();
        const next = document.createElement("div");
        next.className = "workspace-leaf-content";
        next.textContent = "note";
        tab.appendChild(next);
        return {
          during,
          path: document.querySelectorAll(".mind-sweeper-present-path").length,
          body: document.body.classList.contains("mind-sweeper-presenting"),
          swipeOff: pane.hasAttribute("data-ignore-swipe"),
          nextShown: getComputedStyle(next).display !== "none" && next.getBoundingClientRect().height > 0,
        };
      });
      assert.ok(left.during > 0, "the ancestors were marked");
      assert.deepEqual({ ...left, during: 0 }, { during: 0, path: 0, body: false, swipeOff: false, nextShown: true });
    });
  });

  await step("Tablet: panning a large unfolded map with one and with two fingers, pinching it, and a swipe that carries it on show no hole on any frame", async () => {
    await withTouch(820, 1180, "tablet", async (t) => {
      await t.page.evaluate((v) => window.h.view.setViewData(v, true), bigNote(1200));
      await t.page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
      const d = await drawnOn(t.page);
      await d.unfold();
      await d.lookAt("補足 10-0-0");
      const c = await d.count();
      assert.ok(c.shown > 1000 && c.drawn < c.shown / 5, JSON.stringify(c));
      const [x, y] = await t.background();
      let before = await t.state();
      const seen = await d.watch(async () => {
        // Two fingers, across and down
        await t.fingers("touchStart", [[300, 900], [420, 900]]);
        await slide(t, [[300, 900], [420, 900]], [[340, 250], [460, 250]], 14);
        await slide(t, [[340, 250], [460, 250]], [[340, 700], [640, 700]], 10);
        await t.fingers("touchEnd", []);
        await t.wait();
        // One finger on the background, let go while it moves
        for (let n = 0; n < 3; n++) {
          await t.fingers("touchStart", [[x, y]]);
          for (let i = 1; i <= 10; i++) {
            await t.fingers("touchMove", [[x, y - i * 60]]);
            await t.wait(12);
          }
          await t.fingers("touchEnd", []);
          await t.wait(500);
        }
      });
      assert.ok(seen.frames > 30, "frames: " + seen.frames);
      assert.deepEqual(seen.holes, []);
      const after = await t.state();
      assert.ok(after.ty < before.ty - 1000 && after.scale > before.scale * 1.5, JSON.stringify([before.ty, after.ty, before.scale, after.scale]));
      assert.ok((await d.count()).drawn < c.shown / 5, JSON.stringify(await d.count()));
    });
  });
};
