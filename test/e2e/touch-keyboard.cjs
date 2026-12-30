// Phone: the multi-line field, the on-screen keyboard, and Obsidian's navigation bar.
const path = require("node:path");
const assert = require("node:assert/strict");

module.exports = async ({ step, withTouch, tapEdit, openField, bringIn, bigNote, drawnOn, restyled, slide, LONG, longNames, suggestList, shots }) => {
  await step("Phone: on a quote Enter in the multi-line field adds a line and Edit commits", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = await t.state();
      const quote = "引用はまとめて 1 つ";
      await bringIn(t, quote);
      await t.tapNode(quote);
      assert.deepEqual((await t.state()).selected, [quote]);
      await tapEdit(t, "edit");
      await t.wait();
      assert.equal(await openField(t), "> " + quote);
      await t.page.keyboard.press("Enter");
      await t.page.keyboard.type("> 二行目");
      assert.equal((await t.state()).editing, true, "Enter did not commit");
      await tapEdit(t, "edit");
      await t.wait();
      const now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, original.text.replace("> " + quote, "> " + quote + "\n> 二行目"));
    });
  });

  await step("Phone: when the on-screen keyboard covers the node being edited, the view moves it above the keyboard, and does not jump back when the keyboard goes", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const low = "モバイル対応";
      await t.tapNode(low);
      const b = await t.box(low);
      assert.ok(b.y > 500, "the node is in the lower half: " + b.y);
      await tapEdit(t, "edit");
      await t.wait();
      const before = await t.state();
      assert.equal(before.editing, true);
      // The keyboard comes up: the page keeps its size, only what can be seen shrinks to the upper 420px
      const keyboard = (height) =>
        t.page.evaluate((height) => {
          if (height) Object.defineProperty(window.visualViewport, "height", { get: () => height, configurable: true });
          else delete window.visualViewport.height;
          window.visualViewport.dispatchEvent(new Event("resize"));
        }, height);
      await keyboard(420);
      await t.wait(600);
      const up = await t.state();
      const bottom = b.y + b.h + (up.ty - before.ty);
      assert.ok(bottom <= 420 - 20 && bottom > 200, `the node ends at ${bottom}`);
      assert.equal(up.editing, true);
      await keyboard(0);
      await t.wait(600);
      const down = await t.state();
      assert.deepEqual([down.tx, down.ty], [up.tx, up.ty], "no jump back");
    });
    // Without an input field the view is left alone
    await withTouch(390, 844, "phone", async (t) => {
      const before = await t.state();
      await t.page.evaluate(() => {
        Object.defineProperty(window.visualViewport, "height", { get: () => 420, configurable: true });
        window.visualViewport.dispatchEvent(new Event("resize"));
      });
      await t.wait(400);
      const after = await t.state();
      assert.deepEqual([after.tx, after.ty], [before.tx, before.ty]);
    });
  });

  await step("Phone: with the on-screen keyboard up the '[[' suggestions stay between it and the line being typed; a finger scrolls them without choosing, a tap chooses", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await longNames(t.page, "項目");
      await t.wait();
      await t.tapNode("項目");
      await tapEdit(t, "edit");
      const keyboard = async (height) => {
        await t.page.evaluate((height) => {
          Object.defineProperty(window.visualViewport, "height", { get: () => height, configurable: true });
          window.visualViewport.dispatchEvent(new Event("resize"));
        }, height);
        await t.wait(400);
      };
      await keyboard(420);
      await t.page.keyboard.type("[[2026年度");
      await t.wait(100);
      const clear = (list, height, name) =>
        assert.ok((list.below >= 0 || list.above >= 0) && list.inside && list.still && list.box.bottom <= height && list.box.h > 60, name + ": " + JSON.stringify(list));
      const first = await suggestList(t.page);
      clear(first, 420, "opened");
      assert.equal(first.misplaced, 0);
      assert.ok(first.most > 0 && !first.cut && !first.shown[7], JSON.stringify(first));
      await t.page.screenshot({ path: path.join(shots, "suggest-phone-keyboard.png") });
      // A finger scrolls the list. Nothing is chosen, the map stays and typing can go on
      const { x, y, w, h } = first.box;
      const [from, to] = [[x + w / 2, y + h - 15], [x + w / 2, y + 15]];
      await t.fingers("touchStart", [from]);
      await slide(t, [from], [to]);
      await t.fingers("touchEnd", []);
      await t.wait(500);
      const scrolled = await suggestList(t.page);
      assert.ok(scrolled && scrolled.scroll > 20, "scrolled: " + JSON.stringify(scrolled));
      assert.equal(scrolled.view, first.view);
      assert.equal(scrolled.chosen, 0, "a finger that scrolls does not choose");
      assert.equal(await openField(t), "- 項目[[2026年度");
      // The keyboard grows (a row of conversion candidates): the list keeps clear of it and stays scrolled
      await keyboard(340);
      const smaller = await suggestList(t.page);
      clear(smaller, 340, "a higher keyboard");
      assert.ok(smaller.scroll > 0, "still scrolled");
      // ↓ (a keyboard attached) reaches the last row
      for (let i = 0; i < 7; i++) await t.page.keyboard.press("ArrowDown");
      const last = await suggestList(t.page);
      assert.deepEqual([last.chosen, last.shown[7]], [7, true]);
      // A tap chooses the row under the finger
      const at = await t.page.evaluate(() => {
        const r = document.querySelector(".mind-sweeper-suggest-item:last-child").getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      });
      await t.tap(...at);
      assert.equal(await suggestList(t.page), null);
      const inserted = await openField(t);
      const [title, label] = [last.titles[7], last.labels[7]];
      assert.equal(inserted, "- 項目" + (label === "PNG" ? "!" : "") + `[[${title}${label && "." + label.toLowerCase()}]]`);
      assert.ok(title.startsWith(LONG));
    });
  });

  await step("Phone: the buttons at the bottom left and the messages sit above Obsidian's navigation bar when it floats over the pane, and come down when it is hidden or absent", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const bottoms = () =>
        t.page.evaluate(() => {
          const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
          // The box of the messages is made with the first message: an empty one stands in for it
          const host = document.querySelector(".mind-sweeper-root");
          if (!host.querySelector(":scope > .mind-sweeper-toasts")) host.appendChild(Object.assign(document.createElement("div"), { className: "mind-sweeper-toasts" }));
          const of = (sel) => Math.round(root.bottom - host.querySelector(":scope > " + sel).getBoundingClientRect().bottom);
          return { history: of(".mind-sweeper-history"), edit: of(".mind-sweeper-edit-buttons > button"), toasts: of(".mind-sweeper-toasts"), root: Math.round(root.bottom) };
        });
      const plain = await bottoms();
      assert.deepEqual([plain.history, plain.edit, plain.toasts], [12, 12, 44], "no bar");
      // Obsidian's bar: 52px high, floating 33px above the bottom of the screen, over the pane
      await t.page.evaluate(() => {
        const bar = document.createElement("div");
        bar.className = "mobile-navbar";
        bar.style.cssText = "position:fixed;left:16px;right:16px;bottom:33px;height:52px;transition:translate .1s";
        document.body.appendChild(bar);
        document.body.classList.add("is-floating-nav");
      });
      await t.wait(100);
      const lifted = await bottoms();
      const covered = lifted.root - (844 - 33 - 52);
      assert.ok(covered >= 52, "the pane runs behind the bar: " + covered);
      assert.deepEqual([lifted.history, lifted.edit, lifted.toasts], [12 + covered, 12 + covered, 44 + covered], "above the bar");
      // The buttons still work up there
      await t.tapNode("モバイル対応");
      await tapEdit(t, "edit");
      await t.wait();
      assert.equal((await t.state()).editing, true, "Edit pressed above the bar");
      await tapEdit(t, "edit");
      await t.wait();
      // Obsidian slides the bar out (as it does while the keyboard is open): measured again once it has gone
      await t.page.evaluate(() => {
        document.querySelector(".mobile-navbar").style.translate = "0 85px";
        document.body.classList.add("is-hidden-nav");
      });
      await t.wait(700);
      const hidden = await bottoms();
      assert.deepEqual([hidden.history, hidden.edit, hidden.toasts], [12, 12, 44], "the bar is hidden");
      await t.page.evaluate(() => {
        document.querySelector(".mobile-navbar").style.translate = "";
        document.body.classList.remove("is-hidden-nav");
      });
      await t.wait(700);
      assert.equal((await bottoms()).history, 12 + covered, "the bar is back");
      // A bar that is not displayed (a tablet) covers nothing
      await t.page.evaluate(() => {
        document.querySelector(".mobile-navbar").style.display = "none";
        document.body.classList.add("is-tablet");
      });
      await t.wait(100);
      assert.equal((await bottoms()).history, 12, "the bar is not displayed");
    });
  });

  await step("Phone: on a large map, a finger, a held node and Obsidian's navigation bar that goes and comes do not restyle every node", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const { page } = t;
      await page.evaluate((v) => {
        const bar = document.createElement("div");
        bar.className = "mobile-navbar";
        bar.style.cssText = "position:fixed;left:16px;right:16px;bottom:33px;height:52px";
        document.body.appendChild(bar);
        window.h.view.setViewData(v, true);
      }, bigNote(9700));
      const d = await drawnOn(page);
      await d.unfold(0.5);
      const { shown } = await d.count();
      assert.ok(shown > 8000, "nodes: " + shown);
      const few = async (name, fn, wait) => {
        const count = await restyled(page, fn, wait);
        assert.ok(count < 1000, `${name}: ${count} elements in one style pass, of a map of ${shown} nodes`);
      };
      const bottom = () => page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-history")).bottom);
      const lifted = await bottom();
      const bar = (display) => page.evaluate((display) => {
        document.querySelector(".mobile-navbar").style.display = display;
        document.body.classList.toggle("is-hidden-nav", display === "none");
      }, display);
      await few("the bar goes", () => bar("none"), 600);
      assert.equal(await bottom(), "12px");
      await few("the bar comes", () => bar(""), 600);
      assert.equal(await bottom(), lifted);
      assert.notEqual(lifted, "12px");
      const before = await t.state();
      const [x, y] = await page.evaluate(() => {
        const { root } = window.h.view.canvas;
        const free = (x, y) => document.elementFromPoint(x, y) === root;
        for (let y = 600; y > 200; y -= 10) for (let x = 60; x < 300; x += 10) if (free(x, y) && free(x - 20, y) && free(x + 20, y)) return [x, y];
        return null;
      });
      await few("a finger on the background", async () => {
        await t.fingers("touchStart", [[x, y]]);
        for (let i = 1; i <= 5; i++) await t.fingers("touchMove", [[x + i * 8, y - i * 8]]);
        await t.fingers("touchEnd", []);
      }, 900);
      assert.notEqual((await t.state()).tx, before.tx);
      const held = "補足 8-1-0";
      await d.lookAt(held);
      const box = await t.box(held);
      const node = [box.x + box.w * 0.2, box.y + box.h / 2];
      await t.fingers("touchStart", [node]);
      await t.wait(600);
      await few("a node is carried", async () => {
        for (let i = 1; i <= 5; i++) await t.fingers("touchMove", [[node[0] + i * 6, node[1] + i * 6]]);
      });
      assert.equal((await t.state()).ghost, true);
      await few("the press is dropped", () => t.fingers("touchCancel", []));
    });
  });
};
