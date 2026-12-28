// Settings of an earlier version, and an empty file.
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, text, need, select, key, type, fieldText }) => {
  // ---------- Earlier settings ----------
  await open("?legacy");
  await step("Even if the earlier 'both sides' setting remains, nodes go to the right only", async () => {
    assert.equal(await page.evaluate(() => "layout" in window.h.plugin.data), false);
    // The earlier 'maximum width (px)' is not used; it goes back to the default number of characters
    assert.equal(await page.evaluate(() => "nodeMaxWidth" in window.h.plugin.data), false);
    assert.equal(await page.evaluate(() => window.h.plugin.data.nodeMaxChars), 50);
    const rootBox = await need("検討メモ");
    for (const t of ["目的", "仕様", "操作", "今後"]) assert.ok((await need(t)).x > rootBox.x + rootBox.w, t);
  });

  await step("Default indentation: tab for data without the field. Changing the setting takes effect from the next line added. A note with indentation is followed", async () => {
    const setIndent = (unit) =>
      page.evaluate(async (u) => {
        window.h.plugin.data.defaultIndent = u;
        await window.h.plugin.saveSettings();
      }, unit);
    const put = (t) =>
      page.evaluate(async (v) => {
        window.h.view.setViewData(v, true);
        await new Promise((r) => setTimeout(r, 300));
      }, t);
    const addChild = async (parent, title) => {
      await select(parent);
      await key("Tab");
      await type(title);
    };
    // Data from an earlier version lacks the field. It becomes tab
    assert.equal(await page.evaluate(() => window.h.plugin.data.defaultIndent), "tab");
    await put("- a\n- b\n");
    await addChild("a", "子");
    assert.equal(await text(), "- a\n\t- 子\n- b\n");
    // Change the setting with the map open. In a note with indentation, the note's indent (tab) stays
    await setIndent("space4");
    assert.equal(await page.evaluate(() => window.h.plugin.stored.defaultIndent), "space4");
    await addChild("b", "孫");
    assert.equal(await text(), "- a\n\t- 子\n- b\n\t- 孫\n");
    // In a note without indentation, the setting's value is used
    await put("- p\n- q\n");
    await addChild("p", "子");
    assert.equal(await text(), "- p\n    - 子\n- q\n");
    // Undo, change the setting and add again: the new value is used
    await key("Control+z");
    assert.equal(await text(), "- p\n- q\n");
    await setIndent("space2");
    await addChild("p", "子");
    assert.equal(await text(), "- p\n  - 子\n- q\n");
    // A 4-space note stays 4 spaces even with the setting at tab. Deeper down it is 8
    await setIndent("tab");
    await put("- 親\n    - 子\n- 別\n");
    await addChild("別", "新");
    await addChild("子", "孫");
    assert.equal(await text(), "- 親\n    - 子\n        - 孫\n- 別\n    - 新\n");
    // Data with an unknown value goes back to tab
    await open("?indent=wide");
    assert.equal(await page.evaluate(() => window.h.plugin.data.defaultIndent), "tab");
  });

  // ---------- From an empty file ----------
  await open("?empty");
  await step("Work can start from an empty file", async () => {
    assert.equal(await text(), "");
    await key("Tab");
    // The first node is text. Typing # makes it a heading
    assert.equal(await fieldText(), "");
    await type("# はじめに");
    await key("Tab");
    await type("背景");
    await key("Enter");
    await type("ねらい");
    await key("Tab");
    await type("理由");
    assert.equal(await text(), "# はじめに\n\n背景\n\n- ねらい\n  - 理由\n");
  });

  await step("Closing the view in the middle of input still saves the content", async () => {
    await key("Enter");
    await page.keyboard.type("閉じる直前");
    const saved = await page.evaluate(async () => {
      await window.h.view.onClose();
      return window.h.view.getViewData();
    });
    assert.ok(saved.endsWith("- ねらい\n  - 理由\n  - 閉じる直前\n"), saved);
  });
};
