// Phone and tablet: holding a node, its menu, carrying it, and the pen.
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, settle, need, resetView, withTouch, slide, menuOf, choose, tapHistory, bringIn, bigNote, drawnOn }) => {
  // One step also drags with the mouse on the shared page (the size of the label on desktop)
  await open();
  /** What Obsidian's mobile app does after a finger has been held still for 0.8 seconds: a contextmenu with no button, at the finger. true when it was refused. */
  const obsidianAsksMenu = (t, x, y) =>
    t.page.evaluate(
      ([x, y]) => {
        const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 0 });
        document.elementFromPoint(x, y).dispatchEvent(e);
        return e.defaultPrevented;
      },
      [x, y],
    );
  /** The label of the node being carried: its text, where it is, and whether it is on its way back. null when there is none. */
  const carried = (t) =>
    t.page.evaluate(() => {
      const g = document.querySelector(".mind-sweeper-root > .mind-sweeper-ghost");
      if (!g) return null;
      const r = g.getBoundingClientRect();
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return {
        text: g.textContent, children: g.childElementCount, x: r.left + r.width / 2, w: r.width, h: r.height, bottom: r.bottom,
        left: r.left - root.left, right: root.right - r.right, returning: g.classList.contains("is-returning"),
      };
    });
  // Where the finger must be for the left edge of the carried label to be at `part` of the width of a node, and its middle at the node's height
  const fingerFor = async (t, title, part) => {
    const [b, label] = [await t.box(title), await carried(t)];
    return [Math.round(b.x + b.w * part + 24 + label.w / 2), Math.round(b.y + b.h / 2 + 12 + label.h / 2)];
  };
  // The nodes marked as the place of a drop, and whether the marks are the tints of desktop (no frame, no bar)
  const marks = (t) =>
    t.page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-drop-before, .mind-sweeper-drop-child")].map((el) => {
        const c = getComputedStyle(el);
        const plain = c.outlineStyle === "none" && c.boxShadow === "none" && c.backgroundImage.includes("gradient");
        return [el.children[3].textContent.trim().split("\n")[0], el.classList.contains("mind-sweeper-drop-child") ? "child" : "before", plain];
      }),
    );
  const lifted = (t) => t.page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node.is-lifted")].length);
  const center = async (t, title, part = 0.5) => {
    const b = await t.box(title);
    return [Math.round(b.x + b.w * part), Math.round(b.y + b.h / 2)];
  };

  await step("Phone and tablet: a finger held on a node lifts it, and lifted without moving it opens that node's menu (not the selected node's) at the finger; held on the background, the menu of the whole map; a mouse on a tablet is unchanged", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = await t.state();
        await t.tapNode("目的");
        const start = (await menuOf(t)).count;
        // Another node than the selected one
        const leaf = "Markdown をそのままマップで編集する";
        const [x, y] = await center(t, leaf, 0.1);
        await t.fingers("touchStart", [[x, y]]);
        await t.wait(300);
        assert.equal(await lifted(t), 0, device + ": not yet lifted after 0.3 seconds");
        await t.wait(300);
        assert.equal(await lifted(t), 1, device + ": lifted after 0.6 seconds");
        // Obsidian asks for a menu at 0.8 seconds: refused, the menu waits for the finger
        await t.wait(250);
        assert.equal(await obsidianAsksMenu(t, x, y), true, device + ": the system's own menu is refused");
        assert.equal((await menuOf(t)).count, start, device + ": no menu while the finger is down");
        await t.fingers("touchEnd", []);
        await t.wait();
        let menu = await menuOf(t);
        assert.equal(menu.count, start + 1, device + ": one menu");
        assert.ok(menu.items.includes("子ノードを追加") && menu.items.includes("削除"), device + ": the node menu " + menu.items);
        // Saving a file is built for desktop only: no export on a phone or a tablet
        assert.deepEqual(menu.items.filter((i) => i.includes("エクスポート")), [], device);
        assert.deepEqual([menu.at.x, menu.at.y], [x, y], device + ": at the finger");
        let now = await t.state();
        assert.deepEqual([now.selected, now.editing, now.text === original.text, await lifted(t)], [[leaf], false, true, 0], device + ": after the lift");
        // Delete from the menu, and take it back with the button
        await choose(t, "削除");
        now = await t.state();
        assert.ok(!now.text.includes(leaf), device + ": deleted from the menu");
        await tapHistory(t, "undo");
        assert.equal((await t.state()).text, original.text, device);
        // Add a child from the menu: its input field opens
        await t.fingers("touchStart", [[x, y]]);
        await t.wait(600);
        await t.fingers("touchEnd", []);
        await t.wait();
        await choose(t, "子ノードを追加");
        now = await t.state();
        assert.deepEqual([now.editing, now.nodes], [true, original.nodes + 1], device + ": a child from the menu");
        await t.page.keyboard.press("Escape");
        await t.wait();
        assert.equal((await t.state()).text, original.text, device);

        // The root is lifted too (it cannot be moved): its menu has no Delete. Moved after the hold, the view pans and no menu opens
        const rootTitle = "検討メモ";
        await bringIn(t, rootTitle);
        const [rx, ry] = await center(t, rootTitle, 0.3);
        let count = (await menuOf(t)).count;
        await t.fingers("touchStart", [[rx, ry]]);
        await t.wait(600);
        await t.fingers("touchEnd", []);
        await t.wait();
        menu = await menuOf(t);
        assert.deepEqual([menu.count, menu.items.includes("子ノードを追加"), menu.items.includes("削除")], [count + 1, true, false], device + ": the root's menu " + rootTitle);
        let before = await t.state();
        await t.fingers("touchStart", [[rx, ry]]);
        await t.wait(600);
        assert.equal(await lifted(t), 1, device + ": the root is lifted");
        await slide(t, [[rx, ry]], [[rx, ry + 80]]);
        // The view pans from here on: nothing is held any more, so the mark is gone before the finger is lifted
        assert.equal(await lifted(t), 0, device + ": the root is no longer marked once the view pans");
        await t.fingers("touchEnd", []);
        await t.wait();
        assert.equal(await lifted(t), 0, device + ": nor after the finger is lifted");
        now = await t.state();
        assert.deepEqual([(await menuOf(t)).count, Math.round(now.ty - before.ty), now.text === original.text], [count + 1, 80, true], device + ": the root moved after the hold");

        // The background: the menu of the whole map opens while the finger is held, and the selection stays
        before = await t.state();
        count = (await menuOf(t)).count;
        const [gx, gy] = await t.background();
        await t.fingers("touchStart", [[gx, gy]]);
        await t.wait(850);
        await obsidianAsksMenu(t, gx, gy);
        await t.fingers("touchEnd", []);
        await t.wait();
        menu = await menuOf(t);
        assert.equal(menu.count, count + 1, device + ": one menu on the background");
        assert.ok(menu.items.includes("元に戻す") && !menu.items.includes("削除"), device + ": the map menu " + menu.items);
        assert.deepEqual((await t.state()).selected, before.selected, device);

        if (device === "tablet") {
          // A mouse: the right button opens the node menu, as on desktop
          await t.wait(800);
          const p = await t.box("目的");
          await t.page.mouse.click(p.x + 20, p.y + p.h / 2, { button: "right" });
          await t.wait();
          menu = await menuOf(t);
          assert.equal(menu.count, count + 2, "tablet: the mouse");
          assert.deepEqual((await t.state()).selected, ["目的"]);
        }
      });
    }
  });

  await step("Phone and tablet: a node held and then moved is carried with its label above the finger and a little to its left; the label, not the finger, chooses the place, marked as on desktop; no menu opens after a move; dropped on nothing, the label goes back and nothing changes; a second finger cancels", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = await t.state();
        const [first, second] = ["Markdown をそのままマップで編集する", "Git の差分を小さく保つ"];
        const menus = (await menuOf(t)).count;
        const from = await center(t, second, 0.1);
        await t.fingers("touchStart", [from]);
        await t.wait(600);
        // A finger that only slipped: the label is already over the sibling above, and chooses nothing yet
        const slipped = [from[0] + 8, from[1] + 6];
        await slide(t, [from], [slipped]);
        let label = await carried(t);
        assert.ok(label && label.text === second && label.children === 0 && !label.returning, device + ": the label " + JSON.stringify(label));
        assert.deepEqual(await marks(t), [], device + ": nothing is chosen within 24px of the start");
        // The label onto the left half of the node above: it goes just above that node. The finger is not on that node
        const above = await fingerFor(t, first, 0.1);
        await slide(t, [slipped], [above]);
        label = await carried(t);
        // 12px above the finger and 24px to its left where there is room; never out of the map (6px inside its edges)
        const room = await t.state();
        const middle = Math.max(room.left + 6 + label.w / 2, Math.min(above[0] - 24, room.left + room.width - 6 - label.w / 2));
        assert.ok(Math.abs(label.x - middle) <= 1 && label.left >= 5 && label.right >= 5 && Math.abs(label.bottom - (above[1] - 12)) <= 1, device + ": above and left of the finger " + JSON.stringify([label, above, middle]));
        assert.deepEqual(await marks(t), [[first, "before", true]], device + ": the place is marked as on desktop");
        const under = await t.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".mind-sweeper-node")?.children[3].textContent.trim().split("\n")[0] ?? null, above);
        assert.notEqual(under, first, device + ": the finger itself is not on the node that takes the drop");
        // Obsidian would not ask for a menu after a move; even if it did, none opens
        await obsidianAsksMenu(t, above[0], above[1]);
        await t.fingers("touchEnd", []);
        await t.wait(500);
        let now = await t.state();
        assert.equal(now.text, original.text.replace(`- ${first}\n- ${second}`, `- ${second}\n- ${first}`), device + ": moved above");
        assert.deepEqual([now.selected, (await menuOf(t)).count, await carried(t), now.editing], [[second], menus, null, false], device + ": after the drop");
        await tapHistory(t, "undo");
        await t.wait(400);
        assert.equal((await t.state()).text, original.text, device);

        // The left edge of the label in the right half of a node: it becomes its last child. The rest of the label lies on the
        // children of that node, and the node at the left end of the label is the one chosen
        const start = await center(t, first, 0.1);
        await t.fingers("touchStart", [start]);
        await t.wait(600);
        const aside = [start[0] + 30, start[1] + 30];
        await slide(t, [start], [aside]);
        const onto = await fingerFor(t, "目的", 0.8);
        await slide(t, [aside], [onto]);
        assert.deepEqual(await marks(t), [["目的", "child", true]], device);
        // Having gone far enough once, the label goes on choosing when the finger comes back to where it began
        await slide(t, [onto], [start]);
        await slide(t, [start], [onto]);
        assert.deepEqual(await marks(t), [["目的", "child", true]], device + ": back and forth");
        await t.fingers("touchEnd", []);
        await t.wait(500);
        now = await t.state();
        assert.equal(now.text, original.text.replace(`- ${first}\n- ${second}`, `- ${second}\n- ${first}`), device + ": moved to the end of the children");
        await tapHistory(t, "undo");
        await t.wait(400);

        // The label on no node: the label goes back to the node, nothing changes and no menu opens
        const again = await center(t, second, 0.1);
        const [gx, gy] = await t.background();
        await t.fingers("touchStart", [again]);
        await t.wait(600);
        await slide(t, [again], [[gx, gy]]);
        assert.deepEqual(await marks(t), [], device + ": over the background no place is marked");
        await t.fingers("touchEnd", []);
        await t.wait(60);
        label = await carried(t);
        assert.ok(label && label.returning, device + ": the label is on its way back");
        await t.wait(400);
        now = await t.state();
        assert.deepEqual([await carried(t), now.text === original.text, (await menuOf(t)).count, await lifted(t)], [null, true, menus, 0], device + ": dropped on nothing");

        // Lifted after a slip: nothing moves, and the label goes back
        await bringIn(t, second);
        const slip = await center(t, second, 0.1);
        await t.fingers("touchStart", [slip]);
        await t.wait(600);
        await slide(t, [slip], [[slip[0] + 8, slip[1] + 6]]);
        assert.ok(await carried(t), device + ": carried after a slip");
        await t.fingers("touchEnd", []);
        await t.wait(500);
        now = await t.state();
        assert.deepEqual([await carried(t), now.text === original.text, (await menuOf(t)).count], [null, true, menus], device + ": a slip moves nothing");

        // Moved before half a second has passed: the view pans, as before
        await bringIn(t, second);
        const still = await t.state();
        const quick = await center(t, second, 0.1);
        await t.fingers("touchStart", [quick]);
        await t.wait(200);
        await slide(t, [quick], [[quick[0], quick[1] + 60]]);
        assert.equal(await carried(t), null, device + ": not carried");
        await t.fingers("touchEnd", []);
        await t.wait();
        now = await t.state();
        assert.deepEqual([Math.round(now.ty - still.ty), now.text === original.text], [60, true], device + ": panned");

        // A second finger while a node is carried: the node is put down where it was, and the selection is as before
        const selected = now.selected;
        await bringIn(t, first);
        const hold = await center(t, first, 0.1);
        const to = await center(t, "目的", 0.8);
        await t.fingers("touchStart", [hold]);
        await t.wait(600);
        await slide(t, [hold], [to]);
        assert.ok(await carried(t), device);
        await t.fingers("touchStart", [to, [gx, gy]]);
        await t.wait(100);
        assert.deepEqual([await carried(t), await lifted(t)], [null, 0], device + ": cancelled");
        await t.fingers("touchEnd", []);
        await t.wait();
        now = await t.state();
        assert.deepEqual([now.text === original.text, now.selected, (await menuOf(t)).count], [true, selected, menus], device + ": after the second finger");
      });
    }
  });

  await step("Phone: the label of a node carried by a finger is drawn at the zoom of the map, at most 180px wide on screen, and stays 12px above the finger; the label of the mouse on desktop keeps its size", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = await t.state();
      const title = "Markdown をそのままマップで編集する";
      // Lifts the node, lets the finger slip (so that nothing is chosen), measures the label and puts the node down
      const measure = async () => {
        await bringIn(t, title);
        const from = await center(t, title, 0.1);
        const to = [from[0] + 8, from[1] + 6];
        await t.fingers("touchStart", [from]);
        await t.wait(600);
        await slide(t, [from], [to]);
        const label = await carried(t);
        await t.fingers("touchEnd", []);
        await t.wait(400);
        return { h: label.h, w: label.w, gap: to[1] - label.bottom, scale: (await t.state()).scale };
      };
      const pinch = async (from, to) => {
        const [x, y] = await t.background();
        await t.fingers("touchStart", [[x, y], [x + from, y]]);
        await slide(t, [[x, y], [x + from, y]], [[x, y], [x + to, y]]);
        await t.fingers("touchEnd", []);
        await t.wait(300);
      };
      const one = await measure();
      await pinch(50, 100);
      const two = await measure();
      await pinch(100, 25);
      const half = await measure();
      assert.ok(Math.abs(two.scale / one.scale - 2) < 0.05 && Math.abs(half.scale / one.scale - 0.5) < 0.05, "zoomed " + JSON.stringify([one, two, half]));
      assert.ok(Math.abs(two.h / one.h - two.scale / one.scale) < 0.05, "twice as high at twice the zoom " + JSON.stringify([one, two]));
      assert.ok(Math.abs(half.h / one.h - half.scale / one.scale) < 0.05, "half as high at half the zoom " + JSON.stringify([one, half]));
      // The long name is cut at 180px on screen at any zoom, and the distance from the finger does not follow the zoom
      for (const m of [one, two, half]) assert.ok(m.w <= 180.5 && Math.abs(m.gap - 12) <= 1, "width and distance " + JSON.stringify(m));
      assert.ok(Math.abs(one.w - 180) <= 0.5 && Math.abs(two.w - 180) <= 0.5, "cut at 180px " + JSON.stringify([one, two]));
      assert.equal((await t.state()).text, original.text);
    });
    // The mouse on desktop: the same height at two zooms
    const heights = [];
    for (const wheel of [0, -300]) {
      await resetView();
      if (wheel) {
        // Zoom around the node itself, so that it stays in the view whatever the height of the map
        const at = await need("Git の差分を小さく保つ");
        await page.mouse.move(at.x + at.w / 2, at.y + at.h / 2);
        await page.keyboard.down("Control");
        await page.mouse.wheel(0, wheel);
        await page.keyboard.up("Control");
        await settle();
      }
      const c = await need("Git の差分を小さく保つ");
      await page.mouse.move(c.x + 10, c.y + c.h / 2);
      await page.mouse.down();
      await page.mouse.move(c.x + 60, c.y + c.h / 2 + 40, { steps: 4 });
      heights.push(await page.evaluate(() => [document.querySelector(".mind-sweeper-ghost").getBoundingClientRect().height, document.querySelector(".mind-sweeper-world").style.transform.replace(/.*scale/, "")]));
      // Back on itself: nothing moves
      await page.mouse.move(c.x + 10, c.y + c.h / 2, { steps: 4 });
      await page.mouse.up();
    }
    await resetView();
    assert.ok(heights[0][0] === heights[1][0] && heights[0][1] !== heights[1][1], "the mouse's label " + JSON.stringify(heights));
  });

  await step("Phone: while a finger carries a node at an edge of the map the view scrolls slowly at a constant speed, and stops when the finger leaves the edge or is lifted; a finger that only pans does not scroll it", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = await t.state();
      const from = await center(t, "Git の差分を小さく保つ", 0.1);
      const edge = [original.left + original.width - 20, from[1]];
      await t.fingers("touchStart", [from]);
      await t.wait(600);
      await slide(t, [from], [edge]);
      const a = await t.state();
      await t.wait(500);
      const b = await t.state();
      await t.wait(500);
      const c = await t.state();
      // About 260px a second, to the left, and no faster in the second half than in the first
      const [d1, d2] = [a.tx - b.tx, b.tx - c.tx];
      assert.ok(d1 > 80 && d1 < 200 && d2 > 80 && d2 < 200 && Math.abs(d1 - d2) < 50, `scrolled ${d1} and then ${d2}`);
      assert.equal(c.ty, a.ty);
      // Back from the edge: it stops
      const inside = [original.left + original.width / 2, from[1] + 200];
      await slide(t, [edge], [inside]);
      const d = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, d.tx, "stopped away from the edge");
      // To the bottom edge, and lifted there: it stops, and nothing moved in the note
      const low = [inside[0], original.top + original.height - 20];
      await slide(t, [inside], [low]);
      await t.wait(300);
      const e = await t.state();
      assert.ok(e.ty < d.ty - 30, "scrolled up at the bottom edge: " + (d.ty - e.ty));
      await t.fingers("touchEnd", []);
      await t.wait(400);
      const f = await t.state();
      await t.wait(300);
      const g = await t.state();
      assert.deepEqual([g.tx, g.ty, g.text === original.text], [f.tx, f.ty, true], "stopped when lifted");

      // A pan that ends at the edge carries no node, so nothing scrolls
      const [x, y] = await t.background();
      await t.fingers("touchStart", [[x, y]]);
      await slide(t, [[x, y]], [[original.left + original.width - 10, y]]);
      const h = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, h.tx);
      await t.fingers("touchEnd", []);
    });
  });

  await step("Tablet and phone: a pen follows the rules of a finger (no edit by a second tap or a long press, a drag from a node pans, a held pen opens the node's menu); a mouse on a tablet keeps the rules of desktop", async () => {
    for (const device of ["tablet", "phone"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = await t.state();
        const leaf = "Markdown をそのままマップで編集する";
        const b = await t.box(leaf);
        const [x, y] = [Math.round(b.x + 20), Math.round(b.y + b.h / 2)];
        const penTap = async () => {
          await t.pen("mousePressed", x, y);
          await t.pen("mouseReleased", x, y);
          await t.wait(150);
        };
        await penTap();
        await penTap();
        let now = await t.state();
        assert.deepEqual([now.selected, now.editing], [[leaf], false], device + ": tapped twice with the pen");
        // Held: no input field; Obsidian then asks for a menu, and it is the menu of the node under the pen
        const other = await t.box("目的");
        const [ox, oy] = [Math.round(other.x + 20), Math.round(other.y + other.h / 2)];
        const count = (await menuOf(t)).count;
        await t.pen("mousePressed", ox, oy);
        await t.wait(850);
        assert.equal((await t.state()).editing, false, device + ": held with the pen");
        await t.page.evaluate(
          ([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })),
          [ox, oy],
        );
        await t.pen("mouseReleased", ox, oy);
        await t.wait();
        const menu = await menuOf(t);
        now = await t.state();
        assert.deepEqual([menu.count, menu.items.includes("子ノードを追加"), now.selected, now.editing], [count + 1, true, ["目的"], false], device + ": the pen's menu");
        // A drag from a node pans and moves no node
        await t.pen("mousePressed", x, y);
        for (let i = 1; i <= 5; i++) await t.pen("mouseMoved", x, y - i * 20);
        await t.wait(150);
        await t.pen("mouseReleased", x, y - 100);
        await t.wait(600);
        now = await t.state();
        assert.deepEqual([now.text === original.text, now.selected, now.tx], [true, ["目的"], original.tx], device + ": dragged with the pen");
        assert.ok(now.ty <= original.ty - 100, device + ": the view panned " + (now.ty - original.ty));
      });
    }
    // A mouse on a tablet: a second click on a selected node without children edits, as on desktop
    await withTouch(820, 1180, "tablet", async (t) => {
      const b = await t.box("Markdown をそのままマップで編集する");
      await t.page.mouse.click(b.x + 20, b.y + b.h / 2);
      await t.wait();
      await t.page.mouse.click(b.x + 20, b.y + b.h / 2);
      await t.wait();
      assert.equal((await t.state()).editing, true);
    });
  });

  await step("Phone and tablet: a file dragged from Obsidian's file list is taken; Obsidian's label above the finger chooses the place, and the color shows through it; without a label the finger chooses; a file from outside is not taken", async () => {
    const NOTE = "- 目的\n- 資料\n- ほか\n";
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        await t.page.evaluate((note) => {
          window.h.view.setViewData(note, true);
          // As Obsidian does on mobile: the label is moved after the map has seen the event, centered above the finger
          const label = document.body.createDiv("drag-ghost");
          label.textContent = "企画メモ";
          label.setAttribute("style", "position: fixed; left: 0; top: 0; width: 90px; height: 26px; pointer-events: none");
          document.head.createEl("style").textContent = ".drag-ghost { background-color: rgb(0, 0, 0); }";
          window.addEventListener("dragover", (e) => (label.style.translate = `calc(${e.clientX}px - 50%) calc(${e.clientY - 20}px - 100%)`));
          const file = Object.assign(new window.h.TFile(), { path: "企画メモ.md", name: "企画メモ.md", basename: "企画メモ", extension: "md" });
          window.h.app.dragManager = { draggable: { type: "file", file }, ghostEl: label };
          window.carryFile = (type, x, y, outside) => {
            const data = new DataTransfer();
            if (outside) data.items.add(new File([new Uint8Array(4)], "外.pdf"));
            const event = new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: x, clientY: y });
            document.elementFromPoint(x, y).dispatchEvent(event);
            return event.defaultPrevented;
          };
        }, NOTE);
        await t.page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
        await t.wait();
        const carry = (type, [x, y], outside = false) => t.page.evaluate(([type, x, y, outside]) => window.carryFile(type, x, y, outside), [type, x, y, outside]);
        const marked = () =>
          t.page.evaluate(() =>
            [...document.querySelectorAll(".mind-sweeper-drop-before, .mind-sweeper-drop-child")].map((n) => [n.children[3].textContent.trim(), n.classList.contains("mind-sweeper-drop-before") ? "before" : "child"]),
          );
        const label = () => t.page.evaluate(() => getComputedStyle(document.querySelector(".drag-ghost")).backgroundColor);
        /** Where the finger is when the left edge of the label is at `part` of the node's width, and its middle at the node's height. */
        const finger = async (title, part) => {
          const b = await t.box(title);
          return [Math.round(b.x + b.w * part + 45), Math.round(b.y + b.h / 2 + 13 + 20)];
        };
        const opaque = await label();
        const start = await t.background();
        await carry("dragover", start);
        assert.deepEqual(await marked(), [], device);
        // The label on the left half, then on the right half. The finger is on neither
        const left = await finger("資料", 0.2);
        assert.equal(await carry("dragover", left), true);
        assert.deepEqual(await marked(), [["資料", "before"]], device);
        assert.notEqual(await label(), opaque, device + ": the label is see-through over the map");
        const right = await finger("資料", 0.7);
        await carry("dragover", right);
        assert.deepEqual(await marked(), [["資料", "child"]], device);
        await carry("dragover", left);
        assert.equal(await carry("drop", left), true);
        assert.deepEqual([(await t.state()).text, await marked(), await label()], ["- 目的\n\n[[企画メモ]]\n\n- 資料\n- ほか\n", [], opaque], device);
        await t.wait();
        await carry("dragover", start);
        const under = await finger("ほか", 0.7);
        await carry("dragover", under);
        await carry("drop", under);
        const after = "- 目的\n\n[[企画メモ]]\n\n- 資料\n- ほか\n  - [[企画メモ]]\n";
        assert.equal((await t.state()).text, after, device);
        await t.wait();
        // Obsidian's label cannot be read: the point under the finger chooses
        await t.page.evaluate(() => (window.h.app.dragManager.ghostEl = null));
        const b = await t.box("目的");
        await carry("dragover", [b.x + 3, b.y + b.h / 2]);
        assert.deepEqual(await marked(), [["目的", "before"]], device);
        // From outside Obsidian: not taken, and not opened either
        await t.page.evaluate(() => (window.h.app.dragManager = undefined));
        assert.equal(await carry("dragover", [b.x + 3, b.y + b.h / 2], true), true);
        assert.equal(await carry("drop", [b.x + 3, b.y + b.h / 2], true), true);
        await t.wait();
        assert.deepEqual([(await t.state()).text, await t.page.evaluate(() => window.h.log.created.slice())], [after, []], device);
      });
    }
  });

  await step("Phone: on a large unfolded map the label of a carried node finds the node under it, also one that was not drawn when the node was picked up", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate((v) => window.h.view.setViewData(v, true), bigNote(1200));
      await t.page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
      const d = await drawnOn(t.page);
      await d.unfold();
      const [moved, onto] = ["補足 8-1-0", "文 9-1-0 の内容を少し長めに書いておく。"];
      await d.lookAt(moved);
      assert.deepEqual([await d.has(moved), await d.has(onto)], [true, false]);
      const from = await center(t, moved, 0.2);
      await t.fingers("touchStart", [from]);
      await t.wait(600);
      assert.equal(await lifted(t), 1);
      await slide(t, [from], [[from[0] + 30, from[1] + 30]]);
      assert.ok(await carried(t), "carried");
      // The view moves on under the finger, as it does at an edge of the map, only faster
      await d.lookAt(onto);
      await t.wait();
      assert.deepEqual([await d.has(moved), await d.has(onto)], [true, true], "the carried node stays drawn");
      const at = await fingerFor(t, onto, 0.7);
      await slide(t, [[from[0] + 30, from[1] + 30]], [at]);
      assert.deepEqual(await marks(t), [[onto, "child", true]]);
      await t.fingers("touchEnd", []);
      await t.wait(500);
      const lines = (await t.state()).text.split("\n");
      const now = lines.indexOf("  - " + moved);
      assert.deepEqual(lines.slice(now - 2, now), ["- " + onto, "  - 補足 9-1-0"]);
      assert.deepEqual(await d.holes(), []);
    });
  });
};
