// Phone and tablet: the header, the pane's menu, the help, the search bar.
const assert = require("node:assert/strict");

module.exports = async ({ step, withTouch, asked, paneMenu }) => {
  /** What shows in the header, from the left: the zoom as "zoom", buttons by their icon. */
  const headerOf = (t) =>
    t.page.evaluate(() =>
      [...document.querySelector(".view-actions").children]
        .filter((el) => getComputedStyle(el).display !== "none")
        .map((el) => (el.classList.contains("mind-sweeper-zoom") ? "zoom" : el.dataset.icon)),
    );

  await step("Phone: the header shows only search, fit to view and Open as Markdown; a tablet and desktop keep the zoom and the seven buttons", async () => {
    const all = ["zoom", "search", "play", "chevrons-up-down", "chevrons-down-up", "maximize", "file-text", "mind-sweeper-help-icon"];
    await withTouch(390, 844, "phone", async (t) => assert.deepEqual(await headerOf(t), ["search", "maximize", "file-text"]));
    await withTouch(820, 1180, "tablet", async (t) => assert.deepEqual(await headerOf(t), all));
    await withTouch(1000, 700, "", async (t) => assert.deepEqual(await headerOf(t), all));
  });

  await step("Phone: the pane's menu has what left the header and Open right sidebar, and each item works. On a tablet and on desktop the menu does not gain them", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      // The order of the header buttons, after undo and redo; the right sidebar, which is not an operation of the map, is last
      assert.deepEqual(await paneMenu(t), ["元に戻す", "やり直す", "プレゼンモードを開始", "すべて展開", "すべて折りたたむ", "Markdown として開く", "操作の一覧", "右サイドバーを開く"]);
      const before = await t.state();
      await paneMenu(t, "すべて折りたたむ");
      await t.wait(400);
      const folded = await t.state();
      assert.ok(folded.nodes < before.nodes, `collapse all: ${before.nodes} → ${folded.nodes}`);
      await paneMenu(t, "すべて展開");
      await t.wait(400);
      assert.ok((await t.state()).nodes >= before.nodes, "expand all");
      await paneMenu(t, "右サイドバーを開く");
      assert.deepEqual((await asked(t)).sides, ["right"]);
      await paneMenu(t, "操作の一覧");
      await t.wait();
      assert.equal(await t.page.evaluate(() => !!document.querySelector(".mind-sweeper-help")), true, "the help is shown");
      await t.page.keyboard.press("Escape");
      await paneMenu(t, "プレゼンモードを開始");
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), true);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
    // Undo and redo are in the menu on every device; the five items of the phone are not
    await withTouch(1000, 700, "", async (t) => assert.deepEqual(await paneMenu(t), ["元に戻す", "やり直す", "Markdown として開く"]));
    await withTouch(820, 1180, "tablet", async (t) => assert.deepEqual(await paneMenu(t), ["元に戻す", "やり直す", "Markdown として開く"]));
  });

  await step("Phone and tablet: the help shows the finger operations (a tablet the keys below them), fits the screen, and a tap on the backdrop or on × closes it; desktop with a touch screen shows only the keys", async () => {
    const help = (t) =>
      t.page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-help");
        if (!el) return null;
        const rect = (q) => el.querySelector(q).getBoundingClientRect();
        const [panel, close, body] = [rect(".mind-sweeper-help-panel"), rect(".mind-sweeper-help-close"), el.querySelector(".mind-sweeper-help-body")];
        return {
          title: el.querySelector(".mind-sweeper-help-title").textContent,
          rows: [...el.querySelectorAll("tr")].map((r) => [r.children[0].textContent, r.children[1].textContent]),
          keys: el.querySelectorAll("kbd").length,
          fits: panel.left >= 0 && panel.top >= 0 && panel.right <= window.innerWidth && panel.bottom <= window.innerHeight && body.scrollWidth <= body.clientWidth,
          scrolls: body.scrollHeight > body.clientHeight,
          close: { x: close.x + close.width / 2, y: close.y + close.height / 2, w: close.width, h: close.height },
          swipe: el.hasAttribute("data-ignore-swipe"),
          // The column boxes: how many sections each holds, and whether the second stands beside the first or under it
          columns: [...el.querySelectorAll(".mind-sweeper-help-column")].map((c) => c.querySelectorAll(".mind-sweeper-help-section").length),
          beside: (([a, b]) => b.left >= a.right && Math.abs(b.top - a.top) < 1)([...el.querySelectorAll(".mind-sweeper-help-column")].map((c) => c.getBoundingClientRect())),
        };
      });
    for (const [device, w, h] of [["phone", 375, 667], ["tablet", 820, 1180]]) {
      await withTouch(w, h, device, async (t) => {
        const open = () => t.page.evaluate(() => window.h.view.canvas.toggleHelp());
        await t.tapNode("目的");
        const before = await t.state();
        if (device === "phone") await open();
        else await t.page.locator('.mock-action[data-icon="mind-sweeper-help-icon"]').tap();
        await t.wait();
        const shown = await help(t);
        assert.equal(shown.title, "操作の一覧", device);
        assert.deepEqual(shown.rows[0], ["タップ", "ノードを選ぶ"], device);
        assert.ok(shown.rows.some((r) => r[0] === "長押しして離す" && r[1].startsWith("メニュー")), device);
        assert.deepEqual(shown.rows.slice(8, 10), [["ノードの右半分に重ねる", "子にする"], ["ノードの左半分に重ねる", "すぐ上に入れる"]], device);
        assert.deepEqual([shown.keys > 0, shown.rows.length > 10], device === "phone" ? [false, false] : [true, true], device + ": the keys");
        assert.ok(shown.fits && shown.swipe, device + ": " + JSON.stringify(shown));
        // Two columns of about the same height where there is room (a tablet), one above the other on a phone
        assert.deepEqual([shown.columns, shown.beside], device === "phone" ? [[1, 2], false] : [[5, 4], true], device + ": the columns");
        if (device === "phone") assert.equal(shown.scrolls, false, "the whole table is on the screen of a small phone");
        assert.ok(shown.close.w >= 44 && shown.close.h >= 44, device + ": the size of ×");
        // A tap on a row does not close it; the backdrop and × do. The map behind stays as it was
        await t.tap(w / 2, h / 2);
        assert.ok(await help(t), device);
        await t.tap(w / 2, 6);
        assert.equal(await help(t), null, device + ": the backdrop");
        await open();
        await t.tap(shown.close.x, shown.close.y);
        assert.equal(await help(t), null, device + ": ×");
        const after = await t.state();
        assert.deepEqual([after.selected, after.tx, after.ty, after.scale, after.text], [before.selected, before.tx, before.ty, before.scale, before.text], device);
      });
    }
    await withTouch(1000, 700, "", async (t) => {
      await t.page.evaluate(() => window.h.view.canvas.toggleHelp());
      const shown = await help(t);
      assert.deepEqual([shown.title, shown.rows[0][0], shown.close.w, shown.swipe], ["ショートカットキー", "↑ / ↓", 28, false]);
      assert.deepEqual([shown.columns, shown.beside], [[3, 3], true]);
    });
  });

  await step("Phone: during a presentation the header shows search, the button that ends it and fit to view; ending brings the three buttons back", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      await t.wait();
      assert.deepEqual(await headerOf(t), ["search", "pause", "maximize"]);
      await t.page.evaluate(() => document.querySelector('.view-actions [data-action="present"]').click());
      await t.wait();
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), false);
      assert.deepEqual(await headerOf(t), ["search", "maximize", "file-text"]);
    });
  });

  await step("Search bar: on a phone it fits with 10px free on each side (the input gives way, the buttons keep their size) and the panel sits below it; a wide pane keeps the usual bar", async () => {
    const measure = (t) =>
      t.page.evaluate(() => {
        const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
        const bar = document.querySelector(".mind-sweeper-search").getBoundingClientRect();
        const panel = document.querySelector(".mind-sweeper-palette").getBoundingClientRect();
        return {
          left: Math.round(bar.left - root.left), right: Math.round(root.right - bar.right), bottom: bar.bottom - root.top,
          input: Math.round(document.querySelector(".mind-sweeper-search-input").getBoundingClientRect().width),
          buttons: [...document.querySelectorAll(".mind-sweeper-search-button")].map((b) => b.getBoundingClientRect().width),
          panelTop: panel.top - root.top,
          searching: document.querySelector(".mind-sweeper-root").classList.contains("is-searching"),
        };
      });
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate(() => window.h.view.canvas.openSearch());
      await t.wait();
      const shown = await measure(t);
      assert.deepEqual([shown.left, shown.right], [10, 10]);
      assert.deepEqual(shown.buttons, [26, 26, 26]);
      assert.ok(shown.input > 150 && shown.input < 220, "input " + shown.input);
      assert.ok(shown.panelTop >= shown.bottom, `panel at ${shown.panelTop}, bar ends at ${shown.bottom}`);
      assert.equal(shown.searching, true, "the root is marked while the bar shows");
      await t.page.keyboard.press("Escape");
      await t.wait();
      assert.deepEqual([(await measure(t)).panelTop, (await measure(t)).searching], [10, false]);
    });
    await withTouch(1000, 700, "", async (t) => {
      await t.page.evaluate(() => window.h.view.canvas.openSearch());
      await t.wait();
      const shown = await measure(t);
      assert.equal(shown.input, 220);
      assert.equal(shown.left, shown.right);
      assert.ok(shown.left > 300, "centered: " + shown.left);
      assert.equal(shown.panelTop, 10);
    });
  });
};
