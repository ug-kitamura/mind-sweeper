// The search bar.
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({
  step, shots, page, open, text, settle, need, click, select, selected, key, type, editing, pan, SAMPLE, searchOpen, centered,
  scale, searchFocused,
}) => {
  // ---------------------------------------------------------------- Search
  await open();
  const count = () => page.evaluate(() => document.querySelector(".mind-sweeper-search-count").textContent);
  const painted = () =>
    page.evaluate(() => {
      const h = CSS.highlights.get("mind-sweeper-search");
      return h ? [...h].map((r) => r.toString()) : [];
    });

  await step("Search: Ctrl+F shows the bar at the top center. It searches on every keystroke, and selects and centers where it jumps. The zoom does not change", async () => {
    assert.equal(await searchOpen(), false);
    await select("マウス");
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
    await settle();
    const zoom = await scale();
    await key("Control+f");
    assert.equal(await searchOpen(), true);
    assert.equal(await searchFocused(), true);
    const place = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const b = document.querySelector(".mind-sweeper-search").getBoundingClientRect();
      return { dx: b.x + b.width / 2 - (r.x + r.width / 2), top: b.y - r.y };
    });
    assert.ok(Math.abs(place.dx) < 2 && place.top >= 0 && place.top < 20, JSON.stringify(place));
    assert.equal(await count(), "");
    // Case-insensitive. If nothing follows the selected node, it goes to the first match
    await page.keyboard.type("markdown");
    await settle();
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    assert.equal(await count(), "1 / 1");
    assert.deepEqual(await painted(), ["Markdown"]);
    await centered("Markdown をそのままマップで編集する");
    assert.equal(await scale(), zoom);
    assert.equal(await searchFocused(), true);
    // No match. The selection does not move
    await page.keyboard.type("zzz");
    await settle();
    assert.equal(await count(), "一致なし");
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    assert.deepEqual(await painted(), []);
    assert.equal(await text(), SAMPLE);
  });

  await step("Search: Enter and F3 go next, with Shift previous. It wraps around at the ends", async () => {
    await page.keyboard.press("Control+a");
    await page.keyboard.type("ノード");
    await settle();
    // The first match after the node that was selected (Markdown…)
    assert.equal(await selected(), "ノードになるもの");
    assert.equal(await count(), "1 / 3");
    await page.screenshot({ path: path.join(shots, "19-search.png") });
    await key("Enter");
    assert.equal(await selected(), "Tab: 子ノード");
    assert.equal(await count(), "2 / 3");
    await centered("Tab: 子ノード");
    await key("F3");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    assert.equal(await count(), "3 / 3");
    await key("Enter");
    assert.equal(await selected(), "ノードになるもの");
    assert.equal(await count(), "1 / 3");
    await key("Shift+Enter");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await key("Shift+F3");
    assert.equal(await selected(), "Tab: 子ノード");
    // The previous and next buttons. Pressing them does not move focus from the input
    await page.locator('.mind-sweeper-search-button[data-key="next"]').click();
    await settle();
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await page.locator('.mind-sweeper-search-button[data-key="prev"]').click();
    await settle();
    assert.equal(await selected(), "Tab: 子ノード");
    assert.equal(await searchFocused(), true);
    assert.deepEqual(await painted(), ["ノード", "ノード", "ノード"]);
    // The found node gets the selection color, and the keyword is orange (a different color from the highlight yellow)
    const colors = await page.evaluate(() => {
      const title = document.querySelector(".mind-sweeper-node.is-selected").children[3];
      return {
        hit: getComputedStyle(title, "::highlight(mind-sweeper-search)").backgroundColor,
        mark: getComputedStyle(document.body).getPropertyValue("--text-highlight-bg").trim(),
      };
    });
    assert.equal(colors.hit, "rgba(255, 138, 0, 0.5)");
    assert.notEqual(colors.hit, colors.mark);
    assert.ok((await need("Tab: 子ノード")).cls.includes("is-selected"));
  });

  await step("Search: F3 works with focus on the map too. Editing with the bar open recounts. Esc closes", async () => {
    await click("マウス");
    assert.equal(await selected(), "マウス");
    assert.equal(await searchFocused(), false);
    assert.equal(await count(), "- / 3");
    await key("F3");
    assert.equal(await selected(), "ノードになるもの");
    await key("Shift+F3");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    // Adding a node adds a match
    await key("Enter");
    await type("別のノード");
    assert.equal(await count(), "4 / 4");
    await key("Control+z");
    assert.equal(await count(), "3 / 3");
    assert.equal(await text(), SAMPLE);
    // Esc on the map closes it. The color goes, the selection stays, and the map can be moved
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.deepEqual(await painted(), []);
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "Tab: 子ノード");
    // F3 does nothing while it is closed
    await key("F3");
    assert.equal(await selected(), "Tab: 子ノード");
  });

  await step("Search: the magnifier in the header opens it too. It unfolds folds to jump. Code, tables and the root are searched. Esc inside the bar and × close it", async () => {
    await select("操作");
    await key("Space");
    await key("ArrowUp");
    assert.equal(await selected(), "仕様");
    await page.locator('.mock-action[data-icon="search"]').click();
    await settle();
    assert.equal(await searchOpen(), true);
    assert.equal(await searchFocused(), true);
    // The earlier text remains, all selected. Typing replaces it
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-search-input").value), "ノード");
    await page.keyboard.type("ドラッグ");
    await settle();
    assert.equal(await selected(), "ドラッグで移動");
    await centered("ドラッグで移動");
    assert.ok(!(await need("操作")).cls.includes("is-collapsed"));
    await page.keyboard.press("Control+a");
    await page.keyboard.type("npm run");
    await settle();
    assert.equal(await selected(), "# これはコメント");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("単位");
    await settle();
    assert.equal(await selected(), "種類単位見出し1 行");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("検討");
    await settle();
    assert.equal(await count(), "1 / 2");
    await key("Enter");
    assert.equal(await selected(), "社内向けマインドマップツールの検討メモ。");
    await key("Enter");
    assert.equal(await selected(), "検討メモ");
    // Dragging on the bar does not move the map
    const before = await pan();
    const b = await page.locator(".mind-sweeper-search-count").boundingBox();
    await page.mouse.move(b.x + 3, b.y + 3);
    await page.mouse.down();
    await page.mouse.move(b.x + 150, b.y + 200, { steps: 3 });
    await page.mouse.up();
    await settle();
    assert.deepEqual(await pan(), before);
    await page.locator(".mind-sweeper-search-input").click();
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.ok(await page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-root")));
    await page.locator('.mock-action[data-icon="search"]').click();
    await settle();
    await page.locator('.mind-sweeper-search-button[data-key="close"]').click();
    await settle();
    assert.equal(await searchOpen(), false);
    assert.equal(await text(), SAMPLE);
  });

  await step("Search: Ctrl+F while editing commits the edit and then shows the bar", async () => {
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("!");
    await key("Control+f");
    assert.equal(await editing(), 0);
    assert.equal(await searchOpen(), true);
    assert.ok((await text()).includes("- F2: 編集!\n"), await text());
    await key("Escape");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Search: an arrow key that scrolls the view right after a jump ends keeping the node centered. A node that changes size then does not bring the view back", async () => {
    await open();
    await key("Control+f");
    await page.keyboard.type("ドラッグ");
    await settle();
    assert.equal(await selected(), "ドラッグで移動");
    await centered("ドラッグで移動");
    await key("Escape");
    // Nothing is to the right of this node, so the key scrolls the view
    await key("ArrowRight");
    assert.equal(await selected(), "ドラッグで移動");
    const moved = await pan();
    // Another node gets taller, as when a thumbnail loads, within the 1.5 seconds a centered node is kept
    await page.evaluate(() => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim() === "目的");
      el.children[3].style.paddingBottom = "40px";
    });
    await settle();
    const after = await pan();
    assert.ok(Math.abs(after.x - moved.x) < 1, JSON.stringify([moved, after]));
    const b = await need("ドラッグで移動");
    const rootX = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return r.x + r.width / 2;
    });
    assert.ok(Math.abs(b.x + b.w / 2 - rootX) > 20, "back at the center: " + JSON.stringify(b));
  });
};
