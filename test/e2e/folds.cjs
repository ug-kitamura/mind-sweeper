// Every fold is a step of undo: the ways of folding, what comes back, the view, and what is not a step.
const assert = require("node:assert/strict");

module.exports = async ({
  step, page, open, text, saves, settle, box, need, click, select, selected, key, type, menus, pick, fitInfo, scale, withTouch, menuOf, choose,
  historyButtons, tapHistory,
}) => {
  await open();
  const NOTE = "# A\n\n## B\n\n- b1\n  - deep\n- b2\n\n## C\n\n- c1\n\n# D\n\n- d1\n";
  const load = async (note) => {
    await page.evaluate((v) => {
      window.h.view.setViewData(v, true);
      window.h.view.canvas.focus();
    }, note);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(300);
  };
  /** A note that was never opened: no folds, no view and no undo records are remembered. */
  const fresh = async (note = NOTE) => {
    await page.evaluate(() => {
      const { data } = window.h.plugin;
      delete data.folds[window.h.view.file.path];
      delete data.views[window.h.view.file.path];
    });
    await load(note);
    assert.deepEqual(await folded(), []);
    assert.deepEqual(await can(), [false, false]);
  };
  /** The folded nodes that have children, in the order of the note. */
  const foldedIn = (p) =>
    p.evaluate(() => {
      const out = [];
      const walk = (n) => {
        if (n.collapsed && n.children.length) out.push(n.text);
        n.children.forEach(walk);
      };
      let root = window.h.view.canvas.selected;
      while (root.parent) root = root.parent;
      walk(root);
      return out;
    });
  const folded = () => foldedIn(page);
  /** Whether there is something to undo and to redo. */
  const can = () => page.evaluate(() => [window.h.view.canvas.editor.canUndo, window.h.view.canvas.editor.canRedo]);
  const run = async (name) => {
    await page.evaluate((n) => window.h.view.canvas.run(n), name);
    await page.waitForTimeout(500);
  };
  const undo = () => key("Control+z");
  const redo = () => key("Control+Shift+z");
  const foldDot = async (title) => {
    const at = await page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim() === t);
      const r = el.querySelector(".mind-sweeper-fold").getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    }, title);
    await page.mouse.click(...at);
    await settle();
  };
  const paneBox = () =>
    page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
  const inside = async (title) => {
    const b = await box(title);
    const p = await paneBox();
    return !!b && b.x >= p.left && b.y >= p.top && b.x + b.w <= p.right && b.y + b.h <= p.bottom;
  };
  const zoomTo = async (to) => {
    const p = await paneBox();
    await page.mouse.move((p.left + p.right) / 2, (p.top + p.bottom) / 2);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -Math.log(to / (await scale())) / 0.0015);
    await page.keyboard.up("Control");
    await page.waitForTimeout(500);
    assert.ok(Math.abs((await scale()) - to) < 0.002, "zoom: " + (await scale()));
  };

  await step("Folds: one fold with the fold dot, its undo and its redo bring back the folds and the selection; no save is asked and the folds are remembered", async () => {
    await fresh();
    await select("deep");
    const asked = await saves();
    await foldDot("B");
    assert.deepEqual(await folded(), ["B"]);
    assert.equal(await selected(), "B");
    await undo();
    assert.deepEqual(await folded(), []);
    assert.equal(await selected(), "deep");
    await page.waitForTimeout(1200);
    assert.deepEqual(await page.evaluate(() => window.h.plugin.store.data.folds[window.h.view.file.path] ?? []), []);
    await redo();
    assert.deepEqual(await folded(), ["B"]);
    assert.equal(await selected(), "B");
    await page.waitForTimeout(1200);
    assert.deepEqual(await page.evaluate(() => window.h.plugin.store.data.folds[window.h.view.file.path]), ["A\tB"]);
    assert.equal(await text(), NOTE);
    assert.equal(await saves(), asked);
    // Several selected nodes come back too
    await fresh();
    await select("deep");
    await page.keyboard.press("Shift+ArrowDown");
    await settle();
    const chosen = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")].map((n) => n.children[3].textContent.trim()));
    const several = await chosen();
    assert.ok(several.length > 1, several.join());
    await foldDot("B");
    assert.deepEqual(await chosen(), ["B"]);
    await undo();
    assert.deepEqual(await chosen(), several);
  });

  await step("Folds: every way of folding and unfolding with the mouse and the keys is undone by one Ctrl+Z", async () => {
    await fresh();
    const menu = (item) => async () => {
      const count = await menus();
      const b = await need("B");
      await page.mouse.click(b.x + 10, b.y + b.h / 2, { button: "right" });
      await settle();
      assert.equal(await menus(), count + 1);
      await pick(item);
    };
    const ways = [
      ["Space", () => key("Space")],
      ["Backspace", () => key("Backspace")],
      ["a click on the selected node", () => click("B")],
      ["the node menu", menu("折りたたむ")],
      ["the fold dot", () => foldDot("B")],
    ];
    for (const [name, fold] of ways) {
      await select("B");
      await fold();
      assert.deepEqual(await folded(), ["B"], name);
      await undo();
      assert.deepEqual(await folded(), [], name);
      assert.deepEqual(await can(), [false, true], name + ": one step");
    }
    await select("B");
    await key("Space");
    const back = [
      ["→", () => key("ArrowRight")],
      ["Space", () => key("Space")],
      ["a click on the selected node", () => click("B")],
      ["the node menu", menu("展開する")],
      ["the fold dot", () => foldDot("B")],
    ];
    for (const [name, unfold] of back) {
      await select("B");
      await unfold();
      assert.deepEqual(await folded(), [], name);
      await undo();
      assert.deepEqual(await folded(), ["B"], name);
    }
    await undo();
    assert.deepEqual(await folded(), []);
    assert.deepEqual(await can(), [false, true]);
  });

  await step("Folds: after collapse all, the nodes unfolded since are folded again one at a time, and only then the collapse all is undone", async () => {
    await fresh();
    await select("C");
    await key("Space");
    await run("collapseAll");
    const all = await folded();
    assert.ok(all.includes("A") && all.includes("B") && all.includes("D"), all.join());
    await select("A");
    await key("Space");
    await select("B");
    await key("Space");
    assert.ok(await box("b2"));
    await undo();
    assert.deepEqual(await folded(), all.filter((t) => t !== "A"));
    await undo();
    assert.deepEqual(await folded(), all);
    await undo();
    await page.waitForTimeout(500);
    assert.deepEqual(await folded(), ["C"]);
    await undo();
    assert.deepEqual(await folded(), []);
    for (const expected of [["C"], all, all.filter((t) => t !== "A"), all.filter((t) => t !== "A" && t !== "B")]) {
      await redo();
      assert.deepEqual(await folded(), expected);
    }
  });

  await step("Folds: folds and edits are taken back in their order, one per press; a fold after an undo leaves nothing to redo", async () => {
    await fresh();
    await select("d1");
    await key("F2");
    await page.keyboard.press("End");
    await type("!");
    await select("B");
    await key("Space");
    await select("c1");
    await key("Delete");
    assert.ok(!(await text()).includes("- c1"));
    await undo();
    assert.ok((await text()).includes("- c1") && (await text()).includes("- d1!"));
    assert.deepEqual(await folded(), ["B"]);
    await undo();
    assert.deepEqual(await folded(), []);
    assert.ok((await text()).includes("- d1!"));
    await undo();
    assert.equal(await text(), NOTE);
    assert.deepEqual(await can(), [false, true]);
    await select("B");
    await key("Space");
    assert.deepEqual(await can(), [true, false]);
  });

  await step("Folds: at 150% the undo of one fold keeps the zoom and the place, and brings the node back into the pane when the view was moved away", async () => {
    await fresh();
    await select("B");
    await zoomTo(1.5);
    const start = await page.evaluate(() => document.querySelector(".mind-sweeper-world").style.transform);
    await key("Space");
    await undo();
    assert.ok(Math.abs((await scale()) - 1.5) < 0.002);
    assert.ok(await inside("B"));
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-world").style.transform), start);
    for (const again of [undo, redo]) {
      if (again === undo) await key("Space");
      await page.mouse.wheel(0, 3000);
      await settle();
      assert.equal(await inside("B"), false);
      await again();
      await page.waitForTimeout(500);
      assert.ok(await inside("B"));
      assert.ok(Math.abs((await scale()) - 1.5) < 0.002);
    }
  });

  await step("Folds: after collapse all, the undo of a later fold keeps its zoom, and the next one brings back the view from before it", async () => {
    await fresh();
    await select("deep");
    await zoomTo(1.5);
    const before = await need("deep");
    await run("collapseAll");
    const after = await scale();
    assert.ok(Math.abs(after - 1.5) > 0.01);
    await select("A");
    await key("Space");
    await undo();
    await page.waitForTimeout(500);
    assert.ok(Math.abs((await scale()) - after) < 0.002);
    await undo();
    await page.waitForTimeout(500);
    assert.ok(Math.abs((await scale()) - 1.5) < 0.002);
    const now = await need("deep");
    assert.ok(Math.abs(now.x - before.x) < 2 && Math.abs(now.y - before.y) < 2, JSON.stringify([before, now]));
    assert.equal(await selected(), "deep");
  });

  await step("Folds: a search jump that unfolds two ancestors is one step; one that unfolds nothing is none and keeps Redo", async () => {
    await fresh();
    await select("B");
    await key("Space");
    await select("A");
    await key("Space");
    await select("D");
    const search = async (word) => {
      await key("Control+f");
      await page.keyboard.press("Control+a");
      // Pasted at once: every letter typed would search, and jump, on its own
      await page.keyboard.insertText(word);
      await settle();
      await key("Escape");
      await page.evaluate(() => window.h.view.canvas.focus());
    };
    await search("deep");
    assert.equal(await selected(), "deep");
    assert.deepEqual(await folded(), []);
    await undo();
    assert.deepEqual(await folded(), ["A", "B"]);
    assert.equal(await selected(), "D");
    await redo();
    assert.equal(await selected(), "deep");
    assert.deepEqual(await folded(), []);

    await fresh();
    await select("c1");
    await key("Delete");
    await undo();
    assert.deepEqual(await can(), [false, true]);
    await search("deep");
    assert.equal(await selected(), "deep");
    assert.deepEqual(await can(), [false, true]);
    // Neither is a press that changes no fold
    await run("expandAll");
    assert.deepEqual(await can(), [false, true]);
    await redo();
    assert.ok(!(await text()).includes("- c1"));
  });

  await step("Folds: a fold in the outline is undone on the map, and the outline follows the undo and the redo of a fold on the map", async () => {
    await fresh();
    await page.evaluate(() => {
      window.h.outline.rebuild();
      window.h.state.cacheHandlers.changed(window.h.view.file);
    });
    const inOutline = async () => {
      await page.waitForTimeout(350);
      return page.evaluate(() => window.h.outline.folded());
    };
    assert.deepEqual(await inOutline(), []);
    await page.evaluate(() => window.h.outline.toggle("A", 0));
    assert.deepEqual(await inOutline(), ["A"]);
    assert.deepEqual(await folded(), ["A"]);
    await undo();
    assert.deepEqual(await folded(), []);
    assert.deepEqual(await inOutline(), []);
    assert.deepEqual(await can(), [false, true], "the outline that follows makes no step");
    await redo();
    assert.deepEqual(await inOutline(), ["A"]);
    await undo();
    await select("A");
    await key("Space");
    assert.deepEqual(await inOutline(), ["A"]);
    await undo();
    assert.deepEqual(await inOutline(), []);
    assert.deepEqual(await can(), [false, true]);
  });

  await step("Folds: nodes unfolded during a presentation are folded again after it, one per press, at the same zoom", async () => {
    await fresh();
    await select("B");
    await key("Space");
    await select("A");
    await key("Space");
    await page.evaluate(() => window.h.view.setPresenting(true));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Space");
    await select("B");
    await key("Space");
    assert.deepEqual(await folded(), []);
    await undo();
    assert.deepEqual(await folded(), []);
    await page.evaluate(() => window.h.view.setPresenting(false));
    // The map is fitted again for a while after a presentation ends
    await page.waitForTimeout(1800);
    await page.evaluate(() => window.h.view.canvas.focus());
    const zoom = await scale();
    await undo();
    assert.deepEqual(await folded(), ["B"]);
    assert.equal(await scale(), zoom);
    await undo();
    assert.deepEqual(await folded(), ["A", "B"]);
    assert.equal(await scale(), zoom);
  });

  await step("Folds: a child added to a folded node is one step with the unfolding; tall code shown in full is none", async () => {
    await fresh();
    await select("B");
    await key("Space");
    await key("Tab");
    await type("new");
    assert.ok((await text()).includes("- new"));
    assert.deepEqual(await folded(), []);
    await undo();
    assert.equal(await text(), NOTE);
    assert.deepEqual(await folded(), ["B"]);

    await fresh("# A\n\n```\n" + Array.from({ length: 24 }, (_, i) => "line " + (i + 1)).join("\n") + "\n```\n");
    const expanded = async () => (await need("line 1")).cls.includes("is-expanded");
    await select("line 1");
    await key("Space");
    assert.equal(await expanded(), true);
    assert.deepEqual(await can(), [false, false]);
    await undo();
    assert.equal(await expanded(), true);
  });

  await step("Folds: a fold is undone after another note was opened in the same tab", async () => {
    await fresh();
    await select("A");
    await key("Space");
    await page.evaluate(async () => {
      const { view } = window.h;
      window.h.home = view.file;
      window.h.homeText = view.getViewData();
      await view.onUnloadFile(view.file);
      view.file = { ...view.file, path: "別のノート.md", basename: "別のノート" };
      view.setViewData("# ほかの話\n\n- あれこれ\n", true);
    });
    await page.waitForTimeout(500);
    assert.deepEqual(await can(), [false, false]);
    await page.evaluate(async () => {
      const { view, home, homeText } = window.h;
      await view.onUnloadFile(view.file);
      view.file = home;
      view.setViewData(homeText, true);
      view.canvas.focus();
    });
    await page.waitForTimeout(500);
    assert.deepEqual(await folded(), ["A"]);
    await undo();
    assert.deepEqual(await folded(), []);
    assert.deepEqual(await can(), [false, true]);
  });

  await step("Phone and tablet: a touch on a fold dot turns Undo dark, and the button takes the fold back", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const off = async () => (await historyButtons(t)).buttons.filter((b) => b.off).map((b) => b.key);
        const before = await t.state();
        assert.deepEqual(await off(), ["undo", "redo"], device);
        const { fold } = await t.box("目的");
        await t.tap(fold.x + fold.w / 2, fold.y + fold.h / 2);
        assert.deepEqual(await foldedIn(t.page), ["目的"], device);
        assert.deepEqual(await off(), ["redo"], device);
        await tapHistory(t, "undo");
        assert.deepEqual(await foldedIn(t.page), [], device);
        assert.deepEqual(await off(), ["undo"], device);
        const now = await t.state();
        assert.deepEqual([now.nodes, now.selected, now.scale, now.text], [before.nodes, before.selected, before.scale, before.text], device);
      });
    }
  });
};
