// The menu of the background, and Undo and Redo from menus and buttons.
const assert = require("node:assert/strict");

module.exports = async ({ step, withTouch, asked, paneMenu, menuOf, choose, historyButtons, tapHistory }) => {
  /** The items of the pane's menu that cannot be chosen now. */
  const paneMenuOff = (t) =>
    t.page.evaluate(() => {
      const items = [];
      const menu = {
        addItem(cb) {
          const item = { title: "", off: false, setTitle(v) { this.title = v; return this; }, setIcon() { return this; }, setSection() { return this; }, setDisabled(v) { this.off = v; return this; }, onClick() { return this; } };
          cb(item);
          items.push(item);
          return this;
        },
        addSeparator() { return this; },
      };
      window.h.view.onPaneMenu(menu, "more-options");
      return items.filter((item) => item.off).map((item) => item.title);
    });

  // ---- Undo and redo from menus and buttons (add-undo-redo-menus)
  const MAP_MENU = ["元に戻す", "やり直す", "検索", "プレゼンモードを開始", "すべて展開", "すべて折りたたむ", "全体を表示", "Markdown として開く"];
  const rightClickBackground = async (t) => {
    const [x, y] = await t.background();
    await t.page.mouse.click(x, y, { button: "right" });
    await t.wait(100);
    return [x, y];
  };
  const clickNode = async (t, title) => {
    const b = await t.box(title);
    await t.page.mouse.click(b.x + Math.min(20, b.w / 2), b.y + b.h / 2);
    await t.wait();
  };

  await step("Background right-click: the menu of the whole map opens there with undo and redo first, the selection stays, and the items do what the header buttons do", async () => {
    await withTouch(1000, 700, "", async (t) => {
      await clickNode(t, "マウス");
      const [x, y] = await rightClickBackground(t);
      let menu = await menuOf(t);
      assert.deepEqual(menu.items, MAP_MENU);
      assert.deepEqual(menu.at, { x, y });
      // Nothing has been changed yet
      assert.deepEqual(menu.off, ["元に戻す", "やり直す"]);
      assert.deepEqual((await t.state()).selected, ["マウス"]);

      const before = await t.state();
      await choose(t, "すべて折りたたむ");
      await t.wait(400);
      assert.ok((await t.state()).nodes < before.nodes, "collapse all");
      await rightClickBackground(t);
      await choose(t, "すべて展開");
      await t.wait(400);
      assert.ok((await t.state()).nodes >= before.nodes, "expand all");
      await rightClickBackground(t);
      await choose(t, "検索");
      assert.equal(await t.page.evaluate(() => !document.querySelector(".mind-sweeper-search").hidden), true, "the search bar is shown");
      await t.page.keyboard.press("Escape");
      await t.page.evaluate(() => window.h.view.canvas.focus());
      const zoomed = await t.state();
      await t.page.mouse.move(500, 350);
      await t.page.keyboard.down("Control");
      await t.page.mouse.wheel(0, -300);
      await t.page.keyboard.up("Control");
      await t.wait();
      assert.notEqual((await t.state()).scale, zoomed.scale);
      await rightClickBackground(t);
      await choose(t, "全体を表示");
      await t.wait(400);
      const fitted = await t.state();
      await t.page.evaluate(() => window.h.view.canvas.fit());
      await t.wait(400);
      assert.equal((await t.state()).scale, fitted.scale, "fit to view");
      await rightClickBackground(t);
      await choose(t, "Markdown として開く");
      assert.deepEqual((await asked(t)).views, ["markdown"]);

      // During a presentation no menu opens
      await rightClickBackground(t);
      await choose(t, "プレゼンモードを開始");
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), true);
      menu = await menuOf(t);
      await rightClickBackground(t);
      assert.equal((await menuOf(t)).count, menu.count);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
  });

  await step("Background right-click: undo and redo do what the keys do and are disabled when there is nothing; an input in progress is committed first; the node menu has neither", async () => {
    await withTouch(1000, 700, "", async (t) => {
      const original = (await t.state()).text;
      await clickNode(t, "マウス");
      await t.page.keyboard.press("Delete");
      await t.wait();
      const removed = (await t.state()).text;
      assert.notEqual(removed, original);
      await rightClickBackground(t);
      assert.deepEqual((await menuOf(t)).off, ["やり直す"]);
      await choose(t, "元に戻す");
      assert.equal((await t.state()).text, original);
      await rightClickBackground(t);
      assert.deepEqual((await menuOf(t)).off, ["元に戻す"]);
      await choose(t, "やり直す");
      assert.equal((await t.state()).text, removed);
      await rightClickBackground(t);
      await choose(t, "元に戻す");
      assert.equal((await t.state()).text, original);

      // While the text of a node is being changed
      await clickNode(t, "マウス");
      await t.page.keyboard.press("F2");
      await t.wait();
      await t.page.keyboard.type("XYZ");
      assert.equal((await t.state()).editing, true);
      await rightClickBackground(t);
      const typed = await t.state();
      assert.equal(typed.editing, false);
      assert.ok(typed.text.includes("XYZ"), "the input was committed");
      assert.deepEqual((await menuOf(t)).off, ["やり直す"]);
      await choose(t, "元に戻す");
      assert.equal((await t.state()).text, original);

      // The menu of a node holds what is done to a node
      const b = await t.box("マウス");
      await t.page.mouse.click(b.x + 20, b.y + b.h / 2, { button: "right" });
      await t.wait(100);
      const items = (await menuOf(t)).items;
      assert.ok(items.includes("編集") && !items.includes("元に戻す") && !items.includes("やり直す"), items.join());
    });
  });
  const dimmed = async (t) => (await historyButtons(t)).buttons.filter((b) => b.off).map((b) => b.key);

  await step("Phone and tablet: Undo and Redo sit at the bottom left, 44px each, dimmed until there is something; desktop has no such buttons", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const h = await historyButtons(t);
        assert.ok(h && h.shown, device);
        assert.ok(h.left >= 0 && h.left <= 20 && h.below >= 0 && h.below <= 20, device + JSON.stringify(h));
        assert.deepEqual(h.buttons.map((b) => [b.key, b.label, b.off, b.aria]), [["undo", "元に戻す", true, "true"], ["redo", "やり直す", true, "true"]], device);
        for (const b of h.buttons) assert.ok(b.w >= 44 && b.h >= 44, device + JSON.stringify(b));
        // A press with nothing to undo changes nothing
        const before = await t.state();
        await tapHistory(t, "undo");
        await tapHistory(t, "redo");
        assert.deepEqual(await t.state(), before, device);
      });
    }
    await withTouch(1000, 700, "", async (t) => assert.equal(await historyButtons(t), null));
  });

  await step("Phone and tablet: a change lights Undo; the buttons undo and redo without moving the view; they are hidden during a presentation", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = (await t.state()).text;
        await t.tapNode("目的");
        // Set an icon from the panel
        await t.page.evaluate(() => document.querySelector('.mind-sweeper-palette-button[data-icon]').click());
        await t.wait();
        const changed = await t.state();
        assert.notEqual(changed.text, original, device);
        assert.deepEqual(await dimmed(t), ["redo"], device);

        await tapHistory(t, "undo");
        let now = await t.state();
        assert.equal(now.text, original, device);
        assert.deepEqual([now.tx, now.ty, now.scale], [changed.tx, changed.ty, changed.scale], device + ": the view did not move");
        assert.deepEqual(await dimmed(t), ["undo"], device);

        await tapHistory(t, "redo");
        now = await t.state();
        assert.equal(now.text, changed.text, device);
        assert.deepEqual([now.tx, now.ty, now.scale], [changed.tx, changed.ty, changed.scale], device + ": the view did not move");
        assert.deepEqual(await dimmed(t), ["redo"], device);

        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait();
        assert.equal((await historyButtons(t)).shown, false, device);
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait();
        const back = await historyButtons(t);
        assert.equal(back.shown, true, device);
        assert.deepEqual(back.buttons.filter((b) => b.off).map((b) => b.key), ["redo"], device);
      });
    }
  });

  await step("Tablet: Undo pressed while a new node is being named removes only that node, empty or typed", async () => {
    await withTouch(820, 1180, "tablet", async (t) => {
      const original = (await t.state()).text;
      await t.tapNode("目的");
      await t.page.keyboard.press("Delete");
      await t.wait();
      const removed = await t.state();
      assert.notEqual(removed.text, original);
      // An empty new child: the press throws it away, and the deletion before it stays
      // (the deletion left the next sibling selected)
      assert.deepEqual(removed.selected, ["仕様"]);
      await t.page.keyboard.press("Tab");
      await t.wait();
      assert.equal((await t.state()).editing, true);
      assert.deepEqual(await dimmed(t), ["redo"]);
      await tapHistory(t, "undo");
      let now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, removed.text);
      assert.equal(now.nodes, removed.nodes);
      // A typed new child: the same
      await t.page.keyboard.press("Tab");
      await t.wait();
      await t.page.keyboard.type("Memo");
      await tapHistory(t, "undo");
      now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, removed.text);
      // One more press takes the deletion back
      await tapHistory(t, "undo");
      assert.equal((await t.state()).text, original);
    });
  });

  /** The zoom and the position are remembered rounded (0.001 of the zoom, 0.1 of a point of the map). */
  const sameState = (now, then, label) => {
    const near = Math.abs(now.tx - then.tx) < 2 && Math.abs(now.ty - then.ty) < 2 && Math.abs(now.scale - then.scale) < 0.001;
    assert.ok(near, label + JSON.stringify([now, then]));
    assert.deepEqual({ ...now, tx: 0, ty: 0, scale: 0 }, { ...then, tx: 0, ty: 0, scale: 0 }, label);
  };
  /** The titles of the folded nodes, in document order. */
  const foldedOf = (t) =>
    t.page.evaluate(() => {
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

  await step("Collapse all and expand all from the header, the background menu, the pane menu and Obsidian's command are each one step of undo", async () => {
    await withTouch(1000, 700, "", async (t) => {
      const original = (await t.state()).text;
      await clickNode(t, "キーボード");
      await t.page.keyboard.press("Space");
      await t.wait();
      // Folding one node is a step too, so there is something to undo from here on
      assert.deepEqual(await paneMenuOff(t), ["やり直す"]);
      const command = (id) => t.page.evaluate((id) => {
        const c = window.h.plugin.commands.find((c) => c.id === id);
        if (c.checkCallback) c.checkCallback(false);
        else c.callback();
      }, id);
      const fromMenu = async (title) => {
        await rightClickBackground(t);
        await choose(t, title);
      };
      const header = (icon) => t.page.locator(`.mock-action[data-icon="${icon}"]`).click();
      const collapses = [
        ["the header", () => header("chevrons-down-up")],
        ["the background menu", () => fromMenu("すべて折りたたむ")],
        ["the command", () => command("collapse-all")],
      ];
      for (const [name, press] of collapses) {
        const before = await t.state();
        await press();
        await t.wait(400);
        assert.deepEqual((await t.state()).selected, ["操作"], name);
        assert.ok((await t.state()).nodes < before.nodes, name);
        assert.deepEqual(await paneMenuOff(t), ["やり直す"], name);
        await fromMenu("元に戻す");
        await t.wait(400);
        sameState(await t.state(), before, name);
        assert.deepEqual(await foldedOf(t), ["キーボード"], name);
        assert.deepEqual(await paneMenuOff(t), [], name);
      }
      for (const [name, press] of [["the header", () => header("chevrons-up-down")], ["the background menu", () => fromMenu("すべて展開")], ["the command", () => command("expand-all")]]) {
        const before = await t.state();
        await press();
        await t.wait(400);
        assert.deepEqual(await foldedOf(t), [], name);
        await paneMenu(t, "元に戻す");
        await t.wait(400);
        sameState(await t.state(), before, name);
        await paneMenu(t, "やり直す");
        await t.wait(400);
        assert.deepEqual(await foldedOf(t), [], name);
        await paneMenu(t, "元に戻す");
        await t.wait(400);
      }
      assert.equal((await t.state()).text, original);
    });
  });

  await step("Phone and tablet: collapse all lights Undo, the button brings the folds and the view back; nothing is offered during a presentation", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const collapse = () => (device === "phone" ? paneMenu(t, "すべて折りたたむ") : t.page.locator('.mock-action[data-icon="chevrons-down-up"]').click());
        const before = await t.state();
        assert.deepEqual(await dimmed(t), ["undo", "redo"], device);
        await collapse();
        await t.wait(400);
        assert.ok((await t.state()).nodes < before.nodes, device);
        assert.deepEqual(await dimmed(t), ["redo"], device);
        await tapHistory(t, "undo");
        await t.wait(400);
        sameState(await t.state(), before, device);
        assert.deepEqual(await dimmed(t), ["undo"], device);

        // "Expand all" with a folded branch, then "Collapse all": both are steps, and neither shows the buttons
        await t.page.evaluate(() => {
          const { canvas } = window.h.view;
          canvas.run("toggleFold", canvas.selected.children.find((n) => n.children.length));
        });
        await t.wait();
        const folded = await t.state();
        assert.ok(folded.nodes < before.nodes, device);
        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait(400);
        for (const command of ["expandAll", "collapseAll"]) {
          await t.page.evaluate((name) => window.h.view.canvas.run(name), command);
          await t.wait(400);
          assert.equal((await historyButtons(t)).shown, false, device + command);
        }
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait(400);
        assert.deepEqual(await dimmed(t), ["redo"], device);
        await tapHistory(t, "undo");
        await t.wait(400);
        assert.equal((await t.state()).nodes, before.nodes, device);
        await tapHistory(t, "undo");
        await t.wait(400);
        assert.equal((await t.state()).nodes, folded.nodes, device);
      });
    }
  });

  await step("Pane menu: Undo and Redo work from it and are disabled when there is nothing, on desktop, a tablet and a phone", async () => {
    for (const [width, height, device] of [[1000, 700, ""], [820, 1180, "tablet"], [390, 844, "phone"]]) {
      await withTouch(width, height, device, async (t) => {
        const original = (await t.state()).text;
        assert.deepEqual(await paneMenuOff(t), ["元に戻す", "やり直す"], device);
        await clickNode(t, "目的");
        await t.page.keyboard.press("Delete");
        await t.wait();
        const removed = (await t.state()).text;
        assert.notEqual(removed, original, device);
        assert.deepEqual(await paneMenuOff(t), ["やり直す"], device);
        await paneMenu(t, "元に戻す");
        await t.wait();
        assert.equal((await t.state()).text, original, device);
        assert.deepEqual(await paneMenuOff(t), ["元に戻す"], device);
        await paneMenu(t, "やり直す");
        await t.wait();
        assert.equal((await t.state()).text, removed, device);
      });
    }
  });
};
