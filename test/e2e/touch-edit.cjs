// Phone and tablet: the Edit button, and the sizes of the header and of the map's own buttons.
const assert = require("node:assert/strict");

module.exports = async ({ step, withTouch, tapHistory, editButtons, tapEdit, openField }) => {
  await step("Phone and tablet: Edit sits right of Undo and Redo with no gap, as one block of three 44px buttons; hidden during a presentation; desktop has none", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const e = await editButtons(t);
        assert.ok(e && e.shown, device);
        // The two boxes share one border, the corners where they meet are square, and they stand on one line
        assert.deepEqual([e.gap, e.level, e.below], [-1, 0, 12], device + JSON.stringify(e));
        assert.deepEqual(e.buttons.map((b) => [b.key, b.label, b.off, b.on]), [["edit", "編集", false, false]], device);
        for (const b of e.buttons) assert.ok(b.w >= 44 && b.h >= 44, device + JSON.stringify(b));
        const corners = await t.page.evaluate(() => {
          const of = (sel) => getComputedStyle(document.querySelector(".mind-sweeper-root > " + sel));
          // The edit box is a frame that cuts the shadow off on the left; its button is what is drawn
          const [h, b] = [of(".mind-sweeper-history"), of(".mind-sweeper-edit-buttons > button")];
          return [h.borderTopRightRadius, h.borderBottomRightRadius, h.borderTopLeftRadius, b.borderTopLeftRadius, b.borderBottomLeftRadius, b.borderTopRightRadius];
        });
        assert.deepEqual(corners, ["0px", "0px", "8px", "0px", "0px", "8px"], device);
        // The root can be edited too
        await tapEdit(t, "edit");
        await t.wait();
        assert.equal((await t.state()).editing, true, device + ": the root");
        await tapEdit(t, "edit");
        await t.wait();

        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait();
        assert.equal((await editButtons(t)).shown, false, device);
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait();
        assert.equal((await editButtons(t)).shown, true, device);
      });
    }
    await withTouch(1000, 700, "", async (t) => assert.equal(await editButtons(t), null));
  });

  await step("Phone: Edit opens the input field of the selected node and commits it when pressed again; a tap on the node alone still does not edit", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = (await t.state()).text;
      const leaf = "Markdown をそのままマップで編集する";
      await t.tapNode(leaf);
      await t.tapNode(leaf);
      assert.equal((await t.state()).editing, false);
      const view = await t.state();
      await tapEdit(t, "edit");
      await t.wait();
      let now = await t.state();
      assert.equal(now.editing, true);
      assert.equal(await openField(t), "- " + leaf);
      let e = await editButtons(t);
      assert.deepEqual([e.buttons[0].on, e.buttons[0].off], [true, false]);
      await t.page.keyboard.type("（追記）");
      await tapEdit(t, "edit");
      await t.wait();
      now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, original.replace("- " + leaf, "- " + leaf + "（追記）"));
      assert.deepEqual(now.selected, [leaf + "（追記）"]);
      e = await editButtons(t);
      assert.deepEqual([e.buttons[0].on, e.buttons[0].off], [false, false]);
      assert.deepEqual([now.scale], [view.scale]);
      await tapHistory(t, "undo");
      assert.equal((await t.state()).text, original);
    });
  });

  await step("Tablet and phone: during a presentation the header keeps the sizes of the normal view (text, buttons, height)", async () => {
    for (const device of ["tablet", "phone"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const header = () =>
          t.page.evaluate(() => {
            const head = document.querySelector(".view-header");
            const icon = document.querySelector(".view-actions .clickable-icon.mind-sweeper-present-keep") ?? document.querySelector(".view-actions .clickable-icon");
            return {
              height: getComputedStyle(head).height,
              title: getComputedStyle(document.querySelector(".view-header-title")).fontSize,
              pad: getComputedStyle(icon).padding,
              iconSize: getComputedStyle(icon).getPropertyValue("--icon-size"),
            };
          });
        const before = await header();
        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait();
        assert.equal(await t.page.evaluate(() => !!document.querySelector(".mind-sweeper-present-target.mind-sweeper-mobile")), true, device + ": presenting");
        // The stand-in header has no height of its own (it follows its buttons, and fewer are shown now): what must not
        // happen is the 56px, the 20px text and the 28px drawings of desktop
        const during = await header();
        assert.deepEqual([during.title, during.pad, during.iconSize], [before.title, before.pad, before.iconSize], device);
        assert.ok(during.height !== "56px" && before.title !== "20px", device + JSON.stringify(during));
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait();
        assert.deepEqual(await header(), before, device);
      });
    }
  });

  await step("Tablet: Obsidian's padding for every button on a tablet does not shrink the drawings of the map's own buttons (panel, undo, redo, edit, search bar)", async () => {
    const drawings = (t) =>
      t.page.evaluate(() => {
        const out = {};
        for (const [name, sel] of [["panel", ".mind-sweeper-palette-button"], ["history", ".mind-sweeper-history-button"], ["edit", ".mind-sweeper-edit-button"], ["search", ".mind-sweeper-search-button"]]) {
          const sizes = [...document.querySelectorAll(".mind-sweeper-root " + sel)].map((b) => {
            const svg = b.querySelector("svg");
            const [r, box] = [svg ? svg.getBoundingClientRect() : { width: 0, height: 0 }, b.getBoundingClientRect()];
            return [Math.round(r.width), Math.round(r.height), Math.round(box.width), getComputedStyle(b).paddingLeft];
          });
          out[name] = { count: sizes.length, drawing: Math.min(...sizes.map((s) => Math.min(s[0], s[1]))), button: Math.min(...sizes.map((s) => s[2])), padding: [...new Set(sizes.map((s) => s[3]))] };
        }
        return out;
      });
    const sizes = {};
    for (const device of ["tablet", "phone", ""]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        if (device === "tablet") {
          // The harness carries Obsidian's rule: a button without the map's classes gets its padding there
          const padded = await t.page.evaluate(() => {
            const b = document.body.appendChild(document.createElement("button"));
            const p = getComputedStyle(b).paddingLeft;
            b.remove();
            return p;
          });
          assert.equal(padded, "20px", "Obsidian's rule is in force");
        }
        if (device === "phone") {
          // The panel is collapsed on a phone: open it to measure its buttons
          await t.page.evaluate(() => document.querySelector(".mind-sweeper-palette-toggle")?.click());
          await t.wait();
        }
        await t.page.evaluate(() => window.h.view.canvas.openSearch());
        await t.wait();
        sizes[device] = await drawings(t);
      });
    }
    const tablet = sizes.tablet;
    assert.ok(tablet.panel.count > 10 && tablet.history.count === 2 && tablet.edit.count === 1 && tablet.search.count >= 2, JSON.stringify(tablet));
    for (const name of ["panel", "history", "edit", "search"]) {
      assert.deepEqual(tablet[name].padding, ["0px"], name);
      assert.ok(tablet[name].drawing >= 14, `${name}: the drawing is ${tablet[name].drawing}px in a ${tablet[name].button}px button`);
    }
    // The same drawings as on a phone (both are sized for fingers), and the panel and the search bar no smaller than on desktop
    assert.deepEqual([tablet.history.drawing, tablet.edit.drawing], [sizes.phone.history.drawing, sizes.phone.edit.drawing]);
    assert.ok(tablet.panel.drawing >= sizes[""].panel.drawing && tablet.search.drawing >= sizes[""].search.drawing, JSON.stringify(sizes));
  });
};
