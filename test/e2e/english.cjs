// The English strings.
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, need }) => {
  await open("?lang=en");
  await step("Switches to the English strings", async () => {
    const b = await need("キーボード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    const items = await page.evaluate(() => window.h.log.menus.at(-1).items.map((i) => i.title));
    assert.deepEqual(items, ["Add child node", "Add sibling node", "Edit", "Fold", "Cut", "Copy", "Paste", "Bold", "Italic", "Highlight", "Export branch (PNG)", "Export branch (PDF)", "Delete"]);
  });
};
