// The view after "Expand all" and "Collapse all", and a note with more than 1000 nodes (its first opening, and responsiveness).
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, text, settle, box, click, select, selected, key, fitInfo, assertFitted }) => {
  // ---------- View after expand all and collapse all ----------
  /** Where the root sits in the pane: its left edge and the height of its center. */
  const rootSpot = () =>
    page.evaluate(() => {
      const view = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const r = document.querySelector(".mind-sweeper-node").getBoundingClientRect();
      return { left: r.left - view.left, middle: (r.top + r.bottom) / 2 - view.top };
    });
  const longSettle = () => page.waitForTimeout(450);

  await open("?big=120");
  await step("A tall note opened for the first time is centered across, with the root at the middle height", async () => {
    // At 50% this map is narrower than the pane and a little taller
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 0.5) < 0.001, "倍率: " + f.scale);
    assert.ok(f.bottom - f.top > f.vh - 64 && f.right - f.left < f.vw - 64, "縦だけ入らない: " + JSON.stringify(f));
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2, "横は中央: " + JSON.stringify(f));
    assert.ok(Math.abs((await rootSpot()).middle - f.vh / 2) < 2, "ルートは中央の高さ");
  });

  await step("Every node is contained for layout and style, and not for paint or size", async () => {
    const found = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll(".mind-sweeper-node")];
      const values = new Set(nodes.map((el) => getComputedStyle(el).contain));
      const parent = document.querySelector(".mind-sweeper-node.has-children");
      const mark = parent.querySelector(".mind-sweeper-fold").getBoundingClientRect();
      return { count: nodes.length, values: [...values], markRight: mark.right, nodeRight: parent.getBoundingClientRect().right };
    });
    assert.ok(found.count > 10, "ノードの数: " + found.count);
    assert.equal(found.values.length, 1, JSON.stringify(found.values));
    const parts = found.values[0].split(" ");
    assert.ok(parts.includes("layout") && parts.includes("style"), found.values[0]);
    assert.ok(!parts.includes("paint") && !parts.includes("size") && !parts.includes("strict") && !parts.includes("content"), found.values[0]);
    // The fold mark still reaches outside the node's box
    assert.ok(found.markRight > found.nodeRight, JSON.stringify(found));
  });

  await step("Expand all fits the whole map the same way as fit to view", async () => {
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const expanded = await fitInfo();
    assertFitted(expanded, "すべて展開");
    assert.ok(expanded.scale < 0.5, "50% より小さくして全体を入れる: " + expanded.scale);
    // 'Fit to view' changes nothing after that
    await page.getByRole("button", { name: "全体を表示" }).click();
    await longSettle();
    const fitted = await fitInfo();
    for (const k of ["left", "right", "top", "bottom", "scale"]) {
      assert.ok(Math.abs(expanded[k] - fitted[k]) < 0.5, k + ": " + JSON.stringify([expanded, fitted]));
    }
  });

  await step("After expand all, the map is fitted again when a node grows a moment later, and not after the user moves the view", async () => {
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    // A node becomes much wider right after (as when a thumbnail loads)
    const widen = (width) =>
      page.evaluate((w) => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].at(-1);
        el.style.width = w;
        el.style.maxWidth = w ? "none" : "";
        window.h.view.canvas.parts.layout.schedule();
      }, width);
    await widen("2400px");
    await longSettle();
    assertFitted(await fitInfo(), "あとから大きくなったノード");
    await widen("");
    await longSettle();
    assertFitted(await fitInfo(), "元に戻したあと");
    // Once the user scrolls, a later layout leaves the view alone
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 120);
    const moved = await rootSpot();
    await widen("2400px");
    await longSettle();
    const after = await rootSpot();
    assert.ok(Math.abs(moved.left - after.left) < 1 && Math.abs(moved.middle - after.middle) < 1, "動かしたあとは合わせ直さない: " + JSON.stringify([moved, after]));
    await widen("");
    await longSettle();
    // Folding a branch right after does not fit the map again either
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    const spot = await rootSpot();
    const zoom = (await fitInfo()).scale;
    await select("章 1");
    await key("Space");
    await longSettle();
    assert.equal(await box("節 1-0"), null);
    const folded = await rootSpot();
    assert.ok(Math.abs((await fitInfo()).scale - zoom) < 0.001, "倍率は変わらない");
    assert.ok(Math.abs(spot.left - folded.left) < 1 && Math.abs(spot.middle - folded.middle) < 1, "畳んだあとは合わせ直さない: " + JSON.stringify([spot, folded]));
    await key("Space");
    await select("検討メモ");
    await longSettle();
  });

  await step("Expand all never shows a zoom fitted to the map as it was before unfolding", async () => {
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    // Record the zoom on every frame from the press
    const zooms = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const seen = [];
          const t0 = performance.now();
          const snap = () => {
            seen.push(new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
            if (performance.now() - t0 < 500) requestAnimationFrame(snap);
            else resolve(seen);
          };
          window.h.view.canvas.expandAll();
          requestAnimationFrame(snap);
        }),
    );
    const last = zooms.at(-1);
    const others = zooms.filter((z) => Math.abs(z - 1) > 0.001 && Math.abs(z - last) > 0.001);
    assert.deepEqual(others, [], "折りたたんだときの 100% と、合わせたあとの倍率だけが映る: " + JSON.stringify([...new Set(zooms)]));
  });

  await step("Collapse all shows what remains centered, not enlarged beyond 100%", async () => {
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 1) < 0.001, "倍率: " + f.scale);
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2 && Math.abs((f.top + f.bottom) / 2 - f.vh / 2) < 2, "中央: " + JSON.stringify(f));
  });

  await step("Expand all during a presentation fits the same way", async () => {
    await page.getByRole("button", { name: "プレゼンモードを開始" }).click();
    await longSettle();
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const f = await fitInfo();
    assertFitted(f, "プレゼン中のすべて展開");
    assert.ok(f.scale < 0.5, "倍率: " + f.scale);
    await key("Escape");
    await longSettle();
  });

  await open("?big=300");
  await step("A map that does not fit even at 20% is centered in the direction that fits", async () => {
    // Too tall, narrow enough: centered across, the root at the middle height
    await page.getByRole("button", { name: "全体を表示" }).click();
    await longSettle();
    const tall = await fitInfo();
    assert.ok(Math.abs(tall.scale - 0.2) < 0.001, "倍率: " + tall.scale);
    assert.ok(tall.bottom - tall.top > tall.vh - 64 && tall.right - tall.left < tall.vw - 64, "縦だけ入らない: " + JSON.stringify(tall));
    assert.ok(Math.abs((tall.left + tall.right) / 2 - tall.vw / 2) < 2, "横は中央: " + JSON.stringify(tall));
    assert.ok(Math.abs((await rootSpot()).middle - tall.vh / 2) < 2, "ルートは中央の高さ");
    // 'Expand all' ends at the same place
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const expanded = await fitInfo();
    assert.ok(Math.abs(expanded.left - tall.left) < 0.5 && Math.abs(expanded.top - tall.top) < 0.5 && Math.abs(expanded.scale - 0.2) < 0.001, JSON.stringify([tall, expanded]));
    // Too wide and too tall: the root at the middle of the left edge
    const size = page.viewportSize();
    await page.setViewportSize({ width: 180, height: 420 });
    await longSettle();
    await page.evaluate(() => window.h.view.canvas.fit());
    await longSettle();
    const both = await fitInfo();
    assert.ok(Math.abs(both.scale - 0.2) < 0.001, "倍率: " + both.scale);
    assert.ok(both.right - both.left > both.vw - 64 && both.bottom - both.top > both.vh - 64, "縦も横も入らない: " + JSON.stringify(both));
    const spot = await rootSpot();
    assert.ok(Math.abs(spot.left - 32) < 1 && Math.abs(spot.middle - both.vh / 2) < 2, "ルートは左端の中央: " + JSON.stringify([spot, both]));
    await page.setViewportSize(size);
    await longSettle();
  });

  // ---------- Large notes ----------
  await open("?big=1300");
  const shown = () => page.locator(".mind-sweeper-node").count();
  const storedFolds = () => page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]);
  const reopen = () => page.evaluate(() => window.h.view.setViewData(window.h.view.getViewData(), true));
  await step("A note with more than 1000 nodes opened for the first time shows two levels, says so, and is fitted", async () => {
    // 21 chapters, each with 4 sections, plus the root
    assert.equal(await shown(), 1 + 21 + 21 * 4);
    assert.ok(await box("節 0-0"), "2 階層目は見える");
    assert.equal(await box("文 0-0-0 の内容を少し長めに書いておく。"), null, "3 階層目は畳まれている");
    // The message is shown while the note is loaded, before the harness starts recording messages, so read the screen
    assert.ok((await page.locator(".mind-sweeper-toast").allTextContents()).some((m) => m.includes("2 階層目まで")), "右下の知らせ");
    const f = await fitInfo();
    assert.ok(f.scale >= 0.5 && f.scale <= 1, "初めて開いたときの倍率: " + f.scale);
    // What is folded is remembered right away
    assert.ok((await storedFolds()).length > 21 * 4 - 1, "畳みの覚え");
  });

  await step("Unfolding one branch of it shows one more level only", async () => {
    // The section is above the pane at this zoom, so go to its line as the outline does
    await page.evaluate(() => window.h.view.canvas.jumpToLine(2));
    await settle();
    assert.equal(await selected(), "節 0-0");
    await page.keyboard.press("ArrowRight");
    await settle();
    assert.ok(await box("文 0-0-0 の内容を少し長めに書いておく。"));
    assert.equal(await box("補足 0-0-0"), null, "その下はまだ畳まれている");
    assert.equal(await shown(), 1 + 21 + 21 * 4 + 6);
  });

  await step("Reopened, it is as it was left, and no message is shown again", async () => {
    await page.evaluate(() => (window.h.log.toasts.length = 0));
    await reopen();
    await longSettle();
    assert.equal(await shown(), 1 + 21 + 21 * 4 + 6);
    assert.deepEqual(await page.evaluate(() => window.h.log.toasts), []);
  });

  await step("After expand all, the empty list of folds is remembered and the note reopens fully unfolded", async () => {
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const all = await shown();
    assert.ok(all > 1000, "ノード数: " + all);
    assert.deepEqual(await storedFolds(), []);
    await reopen();
    await longSettle();
    assert.equal(await shown(), all);
    assert.deepEqual(await page.evaluate(() => window.h.log.toasts), []);
  });

  await step("Even in a note with more than 1000 nodes, keys respond at once", async () => {
    const count = await page.locator(".mind-sweeper-node").count();
    assert.ok(count > 1000, "ノード数: " + count);
    const big = await text();
    await click("章 0");
    await page.keyboard.press("ArrowRight");
    const time = async (fn) => {
      const t0 = Date.now();
      await fn();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      return Date.now() - t0;
    };
    const move = await time(() => page.keyboard.press("ArrowDown"));
    const add = await time(async () => {
      await page.keyboard.press("Enter");
      await page.keyboard.type("足した");
      await page.keyboard.press("Enter");
    });
    const shift = await time(() => page.keyboard.press("Control+ArrowUp"));
    console.log(`  ${count} nodes: move ${move}ms, add ${add}ms, reorder ${shift}ms`);
    assert.ok(move < 300, "移動が遅い: " + move);
    assert.ok(add < 1500, "追加が遅い: " + add);
    assert.ok(shift < 1000, "並べ替えが遅い: " + shift);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await settle();
    assert.equal(await text(), big);
  });
};
