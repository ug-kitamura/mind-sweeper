// The view after "Expand all" and "Collapse all", and a note with more than 1000 nodes (its first opening, and responsiveness).
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, text, settle, box, click, select, selected, key, fitInfo, assertFitted, field, bigNote, drawnOn }) => {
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

  // ---------- Only what is near the pane is drawn on a large map ----------
  await open("?big=2400");
  let d = await drawnOn(page);
  const wheel = async (dx, dy, times) => {
    for (let i = 0; i < times; i++) {
      await page.mouse.wheel(dx, dy);
      await page.waitForTimeout(16);
    }
  };
  /** Loads a note as a file opened for the first time, fully unfolded at 100%. */
  const load = async (note) => {
    await page.evaluate((v) => window.h.view.setViewData(v, true), note);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    d = await drawnOn(page);
    await d.unfold();
  };

  await step("Large map: after expand all at 100% every node and branch that touches the pane is drawn, and most of the others are not", async () => {
    await d.unfold();
    const c = await d.count();
    assert.ok(c.shown > 2000 && c.drawn > 20 && c.drawn < c.shown / 10, JSON.stringify(c));
    assert.ok(c.lines === c.shown - 1 && c.drawnLines >= 20 && c.drawnLines < c.lines / 10, JSON.stringify(c));
    assert.deepEqual(await d.holes(), []);
    // Far away: the element is there with its text, without a box
    const far = await page.evaluate(() => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent === "補足 0-0-0");
      return { outside: el.classList.contains("is-outside"), display: getComputedStyle(el).display, width: el.getBoundingClientRect().width };
    });
    assert.deepEqual(far, { outside: true, display: "none", width: 0 });
  });

  await step("Large map: panning by the wheel and by dragging the background shows no hole on any frame", async () => {
    await page.mouse.move(700, 420);
    const before = await d.places();
    // Steps smaller and larger than the pane
    const byWheel = await d.watch(async () => {
      await wheel(0, 90, 15);
      await wheel(0, -700, 8);
      await wheel(0, 1300, 6);
      await wheel(-120, 0, 10);
      await wheel(120, 60, 10);
    });
    assert.ok(byWheel.frames > 30, "frames: " + byWheel.frames);
    assert.deepEqual(byWheel.holes, []);
    assert.notDeepEqual(Object.keys((await d.places()).written), Object.keys(before.written), "other nodes are drawn now");
    const free = await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root");
      for (let y = 700; y > 200; y -= 10) for (let x = 60; x < 1100; x += 10) if (document.elementFromPoint(x, y) === root) return [x, y];
      return null;
    });
    assert.ok(free, "a free place on the background");
    const byDrag = await d.watch(async () => {
      await page.mouse.move(...free);
      await page.mouse.down();
      await page.mouse.move(free[0] + 300, 120, { steps: 20 });
      await page.mouse.move(free[0] - 40, 780, { steps: 12 });
      await page.mouse.up();
    });
    assert.ok(byDrag.frames > 5, "frames: " + byDrag.frames);
    assert.deepEqual(byDrag.holes, []);
    const c = await d.count();
    assert.ok(c.drawn < c.shown / 10, JSON.stringify(c));
  });

  await step("Large map: zooming out to the lowest zoom draws what comes into the pane, on every frame", async () => {
    const at100 = (await d.count()).drawn;
    await page.mouse.move(700, 420);
    await page.keyboard.down("Control");
    const seen = await d.watch(() => wheel(0, 120, 14));
    await page.keyboard.up("Control");
    assert.ok(Math.abs((await fitInfo()).scale - 0.2) < 0.001, "the lowest zoom");
    assert.deepEqual(seen.holes, []);
    assert.deepEqual(await d.holes(), []);
    assert.ok((await d.count()).drawn > at100 * 2, "more nodes are drawn");
  });

  await step("Large map: a pane that grows has no hole in the frame in which it grows", async () => {
    await d.unfold();
    const size = page.viewportSize();
    await page.setViewportSize({ width: 500, height: 400 });
    await settle();
    await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root");
      const seen = (window.grown = { width: 0, holes: null });
      // Observers run in the order they were made, right before the frame is painted: this one after the map's own
      const observer = new ResizeObserver(() => {
        if (root.clientWidth < 1000) return;
        Object.assign(seen, { width: root.clientWidth, holes: window.drawn.holes() });
        observer.disconnect();
      });
      observer.observe(root);
    });
    await page.setViewportSize(size);
    await settle();
    const grown = await page.evaluate(() => window.grown);
    assert.ok(grown.width > 1000, JSON.stringify(grown));
    assert.deepEqual(grown.holes, []);
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: the fit after expand all and after fit to view, and the place of every node, are the same as when everything is drawn", async () => {
    const run = async () => {
      await page.evaluate(() => window.h.view.canvas.collapseAll());
      await longSettle();
      await page.evaluate(() => window.h.view.canvas.expandAll());
      await page.waitForTimeout(1700);
      const expanded = await d.places();
      const drawn = (await d.count()).drawn;
      await page.evaluate(() => window.h.view.canvas.fit());
      await settle();
      return { expanded: [expanded.view, expanded.nodes], fitted: (await d.places()).view, drawn };
    };
    const some = await run();
    await page.evaluate(() => window.drawn.all(true));
    const all = await run();
    await page.evaluate(() => window.drawn.all(false));
    assert.ok(some.drawn < all.drawn && all.drawn > 2000, JSON.stringify([some.drawn, all.drawn]));
    assert.deepEqual(some.expanded, all.expanded);
    assert.equal(some.fitted, all.fitted);
    await d.unfold();
    await d.assertSameAsAllDrawn("100%");
  });

  await step("Large map: a jump from the search and from the outline goes to a node that was not drawn, centers it and draws what is around it", async () => {
    const target = "補足 2-1-3";
    assert.equal(await d.has(target), false);
    await page.evaluate(() => window.h.view.canvas.openSearch());
    await page.keyboard.type(target);
    await longSettle();
    assert.equal(await selected(), target);
    assert.equal(await d.has(target), true);
    const centeredOn = async (title) => {
      const [b, root] = [await box(title), await page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().toJSON())];
      assert.ok(Math.abs(b.x + b.w / 2 - root.x - root.width / 2) < 2 && Math.abs(b.y + b.h / 2 - root.y - root.height / 2) < 2, title + ": " + JSON.stringify(b));
    };
    await centeredOn(target);
    assert.ok(await page.evaluate(() => CSS.highlights.has("mind-sweeper-search")), "the color of the keyword");
    assert.deepEqual(await d.holes(), []);
    await page.keyboard.press("Escape");
    // The outline
    const heading = "節 30-2";
    assert.equal(await d.has(heading), false);
    await page.evaluate((h) => {
      const line = window.h.text().split("\n").indexOf("## " + h);
      window.h.view.canvas.jumpToLine(line);
    }, heading);
    await longSettle();
    assert.equal(await selected(), heading);
    await centeredOn(heading);
    assert.ok(await page.evaluate(() => CSS.highlights.has("mind-sweeper-jump")), "the color of the jump");
    assert.deepEqual(await d.holes(), []);
    const c = await d.count();
    assert.ok(c.drawn < c.shown / 10, JSON.stringify(c));
  });

  await step("Large map: the arrow keys go past the edge of the pane, and the selected node and its neighbors are drawn", async () => {
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(20);
      assert.deepEqual(await d.holes(), [], "after press " + (i + 1));
    }
    await settle();
    // 30 headings further on: 章 30 has four sections, and so has every other
    assert.equal(await selected(), "節 38-0");
    const [b, root] = [await box("節 38-0"), await page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().toJSON())];
    assert.ok(b.y >= root.top && b.y + b.h <= root.bottom && b.w > 0, JSON.stringify([b, root]));
    // At the very end of the map, and editing at once, before any layout: the field has the focus
    await page.evaluate(() => {
      window.h.view.canvas.run("selectRoot");
      window.h.view.canvas.run("selectLast");
      window.h.view.canvas.run("edit");
    });
    assert.equal((await field())?.focused, true, "a node that was not drawn a moment ago can be edited");
    await key("Escape");
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: the node being edited stays drawn and keeps its focus and text while the view is far away", async () => {
    const note = await text();
    await d.lookAt("補足 5-0-0");
    await select("補足 5-0-0");
    await key("F2");
    await page.keyboard.type("を書きかけ");
    await page.mouse.move(700, 420);
    await wheel(0, 900, 8);
    const away = await box("- 補足 5-0-0を書きかけ");
    assert.ok(away.y < -3000 && away.w > 0, "far above the pane, and drawn: " + JSON.stringify(away));
    assert.deepEqual([(await field()).text, (await field()).focused], ["- 補足 5-0-0を書きかけ", true]);
    await page.keyboard.type("た");
    await d.lookAt("補足 5-0-0");
    await settle();
    assert.deepEqual([(await field()).text, (await field()).focused], ["- 補足 5-0-0を書きかけた", true]);
    await key("Escape");
    assert.equal(await text(), note);
    assert.equal((await field()), null);
    // Not being edited, but selected: still drawn far away. Another selection lets it go
    await wheel(0, 900, 8);
    assert.equal(await d.has("補足 5-0-0"), true);
    await page.evaluate(() => window.h.view.canvas.run("selectRoot"));
    await settle();
    assert.equal(await d.has("補足 5-0-0"), false);
  });

  await step("Large map: a branch whose two nodes are both far outside is drawn where it crosses the pane", async () => {
    await d.lookAt("補足 38-0-0");
    await select("補足 38-0-0");
    // Between the root, which is at the middle height, and the first chapter, at the top
    await page.evaluate(() => {
      const [root, first] = [[...window.h.view.canvas.stage.pos.values()][0], window.drawn.at("章 0")];
      window.drawn.lookAt((root.x + root.w + first.x) / 2, (root.y + first.y) / 2);
    });
    await settle();
    const nodes = await page.evaluate(() => [document.querySelector(".mind-sweeper-root-node").classList.contains("is-outside"), window.drawn.has("章 0")]);
    assert.deepEqual(nodes, [true, false], "neither the root nor the chapter is drawn");
    assert.equal(await d.hasLine("章 0"), true);
    const line = await page.evaluate(() => {
      const id = window.drawn.node("章 0").id;
      return document.querySelector(`.mind-sweeper-edge[data-id="${id}"]`).getBoundingClientRect().toJSON();
    });
    assert.ok(line.top < 0 && line.bottom > 820 && line.left > 0 && line.right < 1400, JSON.stringify(line));
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: a link in a node that has the focus does not take the keys away when the view leaves it", async () => {
    await load(bigNote(1200, { "- 文 3-0-0 の内容を少し長めに書いておく。": "- 文 https://example.com/ へ" }));
    await d.lookAt("補足 3-0-0");
    assert.equal(await page.evaluate(() => (document.querySelector(".mind-sweeper-node a").focus(), document.activeElement.localName)), "a");
    await d.lookAt("補足 15-0-0");
    // Another node is selected without a click, which would focus the map again
    await page.evaluate(() => window.h.view.canvas.parts.commands.select(window.drawn.node("補足 15-0-0")));
    await wheel(0, 200, 4);
    await page.keyboard.press("ArrowDown");
    await settle();
    assert.equal(await selected(), "補足 15-0-1");
    await page.evaluate(() => window.h.view.canvas.focus());
  });

  await step("Large map: a change to nodes that are not drawn is placed with their new size, and they are not drawn afterwards", async () => {
    await load(bigNote(1200));
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const before = await d.places();
    // Another pane changes the note: longer texts, another level, a table, bold text
    const changed = bigNote(1200, {
      "- 文 0-0-0 の内容を少し長めに書いておく。": "- 文 0-0-0 " + "とても長い文に変わった。".repeat(12),
      "## 節 0-1": "### 節 0-1",
      "  - 補足 0-2-0": "  - **補足** 0-2-0 に `コード` と太字",
      "# 章 1": "| 表 | 値 |\n| --- | --- |\n| 一 | 1 |\n| 二 | 2 |\n\n# 章 1",
    });
    await page.evaluate((v) => window.h.view.setViewData(v, false), changed);
    await longSettle();
    assert.equal(await d.has("補足 0-2-1"), false);
    assert.ok((await d.count()).drawn < 150, JSON.stringify(await d.count()));
    assert.notDeepEqual((await d.places()).nodes, before.nodes);
    await d.assertSameAsAllDrawn("changed outside");
    // An undo far away: a node is made longer, and taken back while the view is elsewhere
    await d.lookAt("補足 0-3-0");
    await select("補足 0-3-0");
    await key("F2");
    await page.keyboard.type("に長く長く長く長く書き足した");
    await key("Enter");
    await d.assertSameAsAllDrawn("edited");
    await d.lookAt("補足 15-0-0");
    await key("Control+z");
    await longSettle();
    assert.equal(await text(), changed);
    await d.assertSameAsAllDrawn("undone");
  });

  await step("Large map: a setting, a style and a presentation that change the size of nodes reach the ones that are not drawn", async () => {
    await load(bigNote(1200, { "- 文 0-1-0 の内容を少し長めに書いておく。": "- 文 <!-- 本文の途中のコメント --> の続き" }));
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const wide = await d.places();
    const characters = (n) =>
      page.evaluate((n) => window.h.view.canvas.setOptions({ ...window.h.view.canvas.stage.options, nodeMaxChars: n }), n);
    await characters(10);
    await longSettle();
    const narrow = await d.places();
    assert.notDeepEqual(narrow.nodes, wide.nodes);
    await d.assertSameAsAllDrawn("10 characters per line");
    await characters(50);
    await longSettle();
    assert.deepEqual((await d.places()).nodes, wide.nodes);
    // A theme or a CSS snippet: found when the nodes are drawn again
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.id = "snippet";
      style.textContent = ".mind-sweeper-node[data-level='2'] { padding-right: 60px }";
      document.head.append(style);
    });
    await d.lookAt("節 2-1");
    await longSettle();
    await d.lookAt("節 2-1");
    await longSettle();
    const seen = await page.evaluate(() => {
      const near = window.drawn.at("節 2-1");
      const el = [...document.querySelectorAll(".mind-sweeper-node:not(.is-outside)")].find((n) => n.children[3].textContent === "節 2-1");
      return { placed: near.w, real: el.offsetWidth };
    });
    assert.ok(Math.abs(seen.placed - seen.real) < 1, JSON.stringify(seen));
    assert.deepEqual(await d.holes(), []);
    await page.evaluate(() => document.getElementById("snippet").remove());
    await longSettle();
    // A presentation hides the comment inside a line
    await load(bigNote(1200, { "- 文 0-1-0 の内容を少し長めに書いておく。": "- 文 <!-- 本文の途中のコメント --> の続き" }));
    await d.lookAt("補足 15-0-0");
    const widthOf = () => page.evaluate(() => window.h.view.canvas.stage.pos.get(window.drawn.node("補足 0-1-0").parent.id).w);
    const withComment = await widthOf();
    await page.evaluate(() => window.h.view.canvas.setPresenting(true));
    await page.waitForTimeout(1700);
    assert.ok((await widthOf()) < withComment - 50, "without the comment: " + JSON.stringify([withComment, await widthOf()]));
    await d.assertSameAsAllDrawn("presenting");
    await page.evaluate(() => window.h.view.canvas.setPresenting(false));
    await page.waitForTimeout(1700);
    assert.equal(await widthOf(), withComment);
  });

  await step("Large map: an export draws everything, gives the same picture as when everything is drawn, and hides the rest again", async () => {
    await d.unfold();
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const before = await d.count();
    const picture = () =>
      page.evaluate(async () => {
        const canvas = window.h.view.canvas;
        const seen = { least: Infinity };
        const read = window.getComputedStyle.bind(window);
        // While the picture is made, the styles of the world are read
        window.getComputedStyle = (el, ...rest) => {
          if (el === canvas.stage.world) seen.least = document.querySelectorAll(".is-outside").length;
          return read(el, ...rest);
        };
        const image = await canvas.exportImage(window.drawn.node("章 3"));
        window.getComputedStyle = read;
        return { data: image.canvas.toDataURL(), width: image.width, height: image.height, outside: seen.least };
      });
    const some = await picture();
    await longSettle();
    assert.deepEqual(await d.count(), before, "afterwards only what is near the pane is drawn");
    assert.deepEqual(await d.holes(), []);
    assert.equal(some.outside, 0, "everything is drawn while the picture is made");
    assert.ok(some.height > 800, "the whole branch, which is far outside the pane: " + some.height);
    await page.evaluate(() => window.drawn.all(true));
    await settle();
    const all = await picture();
    await longSettle();
    assert.deepEqual([some.width, some.height], [all.width, all.height]);
    assert.ok(some.data === all.data, "the same picture");
  });

  await step("Large map: a node with a picture and nodes that are dragged stay drawn far outside the pane", async () => {
    await load(bigNote(1200, { "  - 補足 0-0-0": "  - 図 ![[構成図.png]]" }));
    const picture = () => page.evaluate(() => (window.pictured ??= document.querySelector(".mind-sweeper-thumb")).isConnected && getComputedStyle(window.pictured.closest(".mind-sweeper-node")).display !== "none");
    await d.lookAt("補足 15-0-0");
    await settle();
    const where = await page.evaluate(() => document.querySelector(".mind-sweeper-thumb").getBoundingClientRect().toJSON());
    assert.ok(where.bottom < -1000 && where.width > 0, JSON.stringify(where));
    assert.equal(await picture(), true);
    // Two nodes far from each other are selected and dragged together
    await d.lookAt("補足 10-0-0");
    await select("補足 10-0-0");
    await d.lookAt("補足 15-0-0");
    let b = await box("補足 15-0-0");
    await page.keyboard.down("Control");
    await page.mouse.click(b.x + 20, b.y + b.h / 2);
    await page.keyboard.up("Control");
    await wheel(0, 30, 1);
    b = await box("補足 15-0-0");
    assert.equal(await d.has("補足 10-0-0"), false);
    await page.mouse.move(b.x + 20, b.y + b.h / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 60, b.y + b.h / 2 + 3, { steps: 4 });
    assert.equal(await d.has("補足 10-0-0"), true, "carried");
    await page.mouse.move(700, 420);
    await wheel(0, 300, 3);
    assert.deepEqual([await d.has("補足 10-0-0"), await d.has("補足 15-0-0")], [true, true]);
    // Dropped on one of them: nothing moves
    const note = await text();
    await d.lookAt("補足 15-0-0");
    const back = await box("補足 15-0-0");
    await page.mouse.move(back.x + 20, back.y + back.h / 2, { steps: 3 });
    await page.mouse.up();
    await longSettle();
    assert.equal(await text(), note);
    await wheel(0, 30, 1);
    assert.equal(await d.has("補足 10-0-0"), false);
    assert.equal(await picture(), true);
    await d.lookAt("図");
    assert.equal(await picture(), true, "the same element, not loaded again");
  });

  await step("Folded with collapse all to 400 nodes or fewer, everything is drawn, also when the view is moved until nothing is in the pane", async () => {
    await load(bigNote(2400));
    assert.ok((await d.count()).drawn < 200);
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await longSettle();
    let c = await d.count();
    assert.ok(c.shown > 20 && c.shown <= 400, JSON.stringify(c));
    const all = { ...c, drawn: c.shown, drawnLines: c.lines };
    assert.deepEqual(c, all);
    assert.deepEqual(await d.holes(), []);
    await page.mouse.move(700, 420);
    await wheel(0, 3000, 3);
    assert.deepEqual(await d.count(), all);
    // A note with fewer than 400 nodes, fully unfolded
    await load(bigNote(370));
    await wheel(3000, 5000, 3);
    c = await d.count();
    assert.ok(c.shown > 350 && c.shown <= 400, JSON.stringify(c));
    assert.deepEqual([c.drawn, c.drawnLines], [c.shown, c.lines]);
    assert.equal(await page.locator(".is-outside").count(), 0);
  });
};
