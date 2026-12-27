// The panel at the top right: icons, formatting, and the marks and the menu of the input field.
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({
  step, shots, page, open, text, saves, settle, select, selected, key, editing, retype, fieldText, pan, diff, SAMPLE, menus, pick,
  paletteButton, press, field, rightClickField, menuState, hideMenu,
}) => {
  // ---------------------------------------------------------------- Panel, icons, range marks
  await open();
  const active = () =>
    page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-palette-button.is-active")].map((b) => b.dataset.key));
  const nodeIcon = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      const icon = el && el.querySelector(":scope > .mind-sweeper-icon");
      return icon && icon.querySelector("svg") && getComputedStyle(icon).display !== "none" ? icon.dataset.icon : null;
    }, title);
  /** Selects text inside the input field. */
  const selectIn = (part) =>
    page.evaluate((part) => {
      const f = document.querySelector(".mind-sweeper-field");
      if (f.tagName === "TEXTAREA") {
        const i = f.value.indexOf(part);
        f.setSelectionRange(i, i + part.length);
        return;
      }
      const at = f.textContent.indexOf(part);
      const walker = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let seen = 0;
      let started = false;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const len = n.nodeValue.length;
        if (!started && at <= seen + len) {
          range.setStart(n, at - seen);
          started = true;
        }
        if (at + part.length <= seen + len) {
          range.setEnd(n, at + part.length - seen);
          break;
        }
        seen += len;
      }
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }, part);

  await step("There is a panel at the top right: 3 tools in one row, and below them 21 icons in 3 columns and 7 rows, one category per row. Line drawings; no emoji is shown", async () => {
    const info = await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const panel = document.querySelector(".mind-sweeper-palette").getBoundingClientRect();
      const rects = (sel) => [...document.querySelectorAll(sel)].map((b) => b.getBoundingClientRect());
      const tools = rects(".mind-sweeper-palette-tools .mind-sweeper-palette-button");
      const icons = rects(".mind-sweeper-palette-icons .mind-sweeper-palette-button");
      return {
        right: root.right - panel.right,
        top: panel.top - root.top,
        tools: tools.length,
        toolRows: new Set(tools.map((r) => r.top)).size,
        icons: icons.length,
        columns: new Set(icons.map((r) => r.left)).size,
        rows: new Set(icons.map((r) => r.top)).size,
        text: document.querySelector(".mind-sweeper-palette").textContent,
        svgs: document.querySelectorAll(".mind-sweeper-palette-button svg").length,
        labels: [...document.querySelectorAll(".mind-sweeper-palette-tools .mind-sweeper-palette-button")].map((b) => b.getAttribute("aria-label")),
        color: getComputedStyle(document.querySelector('.mind-sweeper-palette-button[data-key="idea"]')).color,
        order: [...document.querySelectorAll(".mind-sweeper-palette-icons .mind-sweeper-palette-button")].map((b) => b.dataset.icon),
        names: ["person", "magnifier", "pencil"].map((id) => document.querySelector(`.mind-sweeper-palette-button[data-icon="${id}"]`).getAttribute("aria-label")),
        circles: ["important", "question"].map((id) => document.querySelectorAll(`.mind-sweeper-palette-button[data-icon="${id}"] circle`).length),
      };
    });
    assert.ok(info.right >= 0 && info.right < 20 && info.top >= 0 && info.top < 20, JSON.stringify(info));
    assert.deepEqual([info.tools, info.toolRows, info.icons, info.columns, info.rows], [3, 1, 21, 3, 7]);
    assert.deepEqual(info.order, [
      "idea", "star", "heart",
      "question", "important", "warning",
      "check", "no", "pencil",
      "flag", "pin", "magnifier",
      "good", "thanks", "hot",
      "smile", "laugh", "meh",
      "frown", "robot", "person",
    ]);
    assert.deepEqual(info.names, ["人", "虫めがね", "えんぴつ"]);
    // The drawings of ❗ and ❓ have no circle around the mark
    assert.deepEqual(info.circles, [0, 0]);
    assert.equal(info.text, "");
    assert.equal(info.svgs, 25);
    assert.equal(await page.locator('.mind-sweeper-palette-button[data-key="search"]').count(), 0);
    assert.deepEqual(info.labels, ["太字", "斜体", "ハイライト"]);
    assert.equal(info.color, "rgb(92, 92, 92)");
    // Dragging on the panel or turning the wheel there does not move the map
    const before = await pan();
    const b = await paletteButton("idea").boundingBox();
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x - 200, b.y + 150, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.wheel(0, 120);
    await settle();
    assert.deepEqual(await pan(), before);
    assert.equal(await text(), SAMPLE);
  });

  await step("Icon buttons: add, replace, remove. The selection does not move, and the map shows a line drawing", async () => {
    await select("F2: 編集");
    assert.deepEqual(await active(), []);
    await press("idea");
    assert.ok((await text()).includes("- 💡 F2: 編集\n"), await text());
    assert.equal(diff(SAMPLE, await text()).length, 1);
    assert.equal(await selected(), "F2: 編集");
    assert.equal(await nodeIcon("F2: 編集"), "idea");
    assert.deepEqual(await active(), ["idea"]);
    assert.ok(await page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-root")));
    await page.screenshot({ path: path.join(shots, "17-palette-icon.png") });
    await press("star");
    assert.ok((await text()).includes("- ⭐ F2: 編集\n"), await text());
    assert.deepEqual(await active(), ["star"]);
    // While editing, the line drawing is hidden and the emoji character is shown
    await key("F2");
    assert.equal(await fieldText(), "- ⭐ F2: 編集");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-editing > .mind-sweeper-icon")).display), "none");
    await key("Escape");
    await press("star");
    assert.equal(await text(), SAMPLE);
    assert.equal(await nodeIcon("F2: 編集"), null);
    for (let i = 0; i < 3; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // They go on headings and numbered items too
    await select("マウス");
    await press("warning");
    await select("箇条書き");
    await press("check");
    assert.ok((await text()).includes("## \u26A0\uFE0F マウス\n"), await text());
    assert.ok((await text()).includes("2. \u2714\uFE0F 箇条書き\n"), await text());
    assert.equal(await nodeIcon("マウス"), "warning");
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // The person, the magnifying glass and the pencil: written as the emoji, shown as a line drawing
    await select("F2: 編集");
    for (const [id, emoji] of [["person", "👤"], ["magnifier", "🔍"], ["pencil", "\u270F\uFE0F"]]) {
      await press(id);
      assert.ok((await text()).includes("- " + emoji + " F2: 編集\n"), await text());
      assert.equal(await nodeIcon("F2: 編集"), id);
      assert.deepEqual(await active(), [id]);
    }
    // The magnifying glass is a node icon; it does not open the search
    assert.equal(await page.locator(".mind-sweeper-search").isVisible(), false);
    for (let i = 0; i < 3; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Icon buttons: applied to several nodes at once. Tables and the root are not changed", async () => {
    await select("Tab: 子ノード");
    await press("idea");
    await key("Shift+ArrowDown");
    assert.deepEqual(await active(), []);
    await press("idea");
    assert.ok((await text()).includes("- 💡 Tab: 子ノード\n- 💡 Enter: 兄弟ノード\n"), await text());
    assert.deepEqual(await active(), ["idea"]);
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 2);
    // If all have it, it is removed from all
    await press("idea");
    assert.equal(await text(), SAMPLE);
    await key("Control+z");
    await key("Control+z");
    assert.ok((await text()).includes("- 💡 Tab: 子ノード\n- Enter: 兄弟ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
    const n = await saves();
    await select("種類単位見出し1 行");
    await press("idea");
    await select("検討メモ");
    await press("idea");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("Pressing an icon button while editing commits the edit and then applies it", async () => {
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type(" 2");
    await press("idea");
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("- 💡 F2: 編集 2\n"), await text());
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // When a new node was committed empty and disappeared, nothing happens
    await key("Enter");
    await retype(2, "");
    await press("idea");
    assert.equal(await text(), SAMPLE);
  });

  await step("The panel's mark buttons: on the whole text when not editing. Ctrl+B and Ctrl+I do the same", async () => {
    await select("F2: 編集");
    await press("bold");
    assert.ok((await text()).includes("- **F2: 編集**\n"), await text());
    assert.deepEqual(await active(), ["bold"]);
    await key("Control+i");
    assert.ok((await text()).includes("- ***F2: 編集***\n"), await text());
    assert.deepEqual((await active()).sort(), ["bold", "italic"]);
    // The icon goes outside the mark, and the mark skips the icon
    await press("idea");
    assert.ok((await text()).includes("- 💡 ***F2: 編集***\n"), await text());
    await key("Control+b");
    assert.ok((await text()).includes("- 💡 *F2: 編集*\n"), await text());
    await press("highlight");
    assert.ok((await text()).includes("- 💡 ==*F2: 編集*==\n"), await text());
    assert.deepEqual((await active()).sort(), ["highlight", "idea", "italic"]);
    for (let i = 0; i < 5; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("While editing, the panel's marks and Ctrl+B / Ctrl+I apply to the selected range. Editing continues", async () => {
    await select("ドラッグで移動");
    await key("F2");
    await selectIn("移動");
    await press("bold");
    assert.deepEqual(await field(), { text: "- ドラッグで**移動**", picked: "移動", focused: true });
    await page.keyboard.press("Control+i");
    assert.deepEqual(await field(), { text: "- ドラッグで***移動***", picked: "移動", focused: true });
    await page.keyboard.press("Control+b");
    assert.deepEqual(await field(), { text: "- ドラッグで*移動*", picked: "移動", focused: true });
    await press("highlight");
    assert.equal((await field()).text, "- ドラッグで*==移動==*");
    // The input field's undo reverts it
    await page.keyboard.press("Control+z");
    assert.equal((await field()).text, "- ドラッグで*移動*");
    // Nothing happens with no range selected. The leading marker is not wrapped
    await page.keyboard.press("End");
    await press("bold");
    assert.equal((await field()).text, "- ドラッグで*移動*");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+b");
    assert.equal((await field()).text, "- **ドラッグで*移動***");
    await key("Enter");
    assert.ok((await text()).includes("- **ドラッグで*移動***\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-click while editing: cut, copy, paste, marks, delete, select all. Editing continues", async () => {
    const EDIT_MENU = ["切り取り", "コピー", "(貼り付け)", "太字", "斜体", "ハイライト", "インラインコード", "削除", "すべて選択"];
    await select("ドラッグで移動");
    await key("F2");
    // With nothing selected, only 'Paste' and 'Select all'. With a range selected, 'Paste' is disabled
    const n = await menus();
    await rightClickField();
    assert.equal(await menus(), n + 1);
    assert.deepEqual(await menuState(), ["(切り取り)", "(コピー)", "貼り付け", "(太字)", "(斜体)", "(ハイライト)", "(インラインコード)", "(削除)", "すべて選択"]);
    assert.equal(await editing(), 1);
    await pick("すべて選択");
    assert.deepEqual(await field(), { text: "- ドラッグで移動", picked: "- ドラッグで移動", focused: true });
    await hideMenu();
    // Right-clicking with a range selected does not change the range
    await selectIn("移動");
    await rightClickField();
    assert.deepEqual(await menuState(), EDIT_MENU);
    assert.equal((await field()).picked, "移動");
    // Focus moving to the menu does not commit. Items act on the range from before it opened
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    assert.equal(await editing(), 1);
    await pick("太字");
    await hideMenu();
    assert.deepEqual(await field(), { text: "- ドラッグで**移動**", picked: "移動", focused: true });
    await rightClickField();
    await pick("インラインコード");
    await hideMenu();
    assert.equal((await field()).text, "- ドラッグで**`移動`**");
    // Copy and cut
    await rightClickField();
    await pick("コピー");
    await hideMenu();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "移動");
    assert.equal((await field()).text, "- ドラッグで**`移動`**");
    await selectIn("ドラッグ");
    await rightClickField();
    await pick("切り取り");
    await hideMenu();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "ドラッグ");
    assert.deepEqual(await field(), { text: "- で**`移動`**", picked: "", focused: true });
    // Delete does not change the clipboard
    await selectIn("で");
    await rightClickField();
    await pick("削除");
    await hideMenu();
    assert.equal((await field()).text, "- **`移動`**");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "ドラッグ");
    // Closing without choosing keeps editing going and the range as it was
    await selectIn("移動");
    await rightClickField();
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    await hideMenu();
    assert.deepEqual(await field(), { text: "- **`移動`**", picked: "移動", focused: true });
    assert.equal(await text(), SAMPLE);
    await key("Enter");
    assert.ok((await text()).includes("- **`移動`**\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // After the menu closes, losing focus commits (the usual behavior)
    await key("F2");
    await page.keyboard.type("!");
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    await settle();
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("- ドラッグで移動!\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-click while editing: paste inserts the clipboard text at the caret. In a one-line field, newlines become spaces", async () => {
    await select("ドラッグで移動");
    await key("F2");
    await key("End");
    await page.evaluate(() => navigator.clipboard.writeText("目的"));
    await rightClickField();
    await pick("貼り付け");
    await hideMenu();
    assert.deepEqual(await field(), { text: "- ドラッグで移動目的", picked: "", focused: true });
    assert.equal(await editing(), 1);
    await page.evaluate(() => navigator.clipboard.writeText("a\n  b"));
    await rightClickField();
    await pick("貼り付け");
    await hideMenu();
    assert.equal((await field()).text, "- ドラッグで移動目的a b");
    await key("Enter");
    assert.ok((await text()).includes("- ドラッグで移動目的a b\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // In a table's input field, newlines go in as they are
    await select("種類単位見出し1 行");
    await key("F2");
    await page.evaluate(() => {
      const f = document.querySelector(".mind-sweeper-field");
      f.setSelectionRange(f.value.length, f.value.length);
    });
    await page.evaluate(() => navigator.clipboard.writeText("| 文 | 1 行 |\n| 表 | まとめて |"));
    await rightClickField();
    await pick("貼り付け");
    await hideMenu();
    assert.ok((await field()).text.endsWith("| 文 | 1 行 |\n| 表 | まとめて |"), (await field()).text);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-click while editing: no marks in code blocks or on the root. They are offered in tables", async () => {
    const PLAIN = ["切り取り", "コピー", "(貼り付け)", "削除", "すべて選択"];
    await select("# これはコメント");
    await key("F2");
    await selectIn("npm");
    await rightClickField();
    assert.deepEqual(await menuState(), PLAIN);
    await hideMenu();
    // In a code block, neither Ctrl+B nor the panel's bold works
    await page.keyboard.press("Control+b");
    await press("bold");
    assert.equal((await field()).picked, "npm");
    assert.ok((await field()).text.includes("npm run build") && !(await field()).text.includes("**"));
    await key("Escape");
    await select("種類単位見出し1 行");
    await key("F2");
    await selectIn("単位");
    await rightClickField();
    assert.equal((await menuState()).length, 9);
    await pick("太字");
    await hideMenu();
    assert.ok((await field()).text.includes("| 種類 | **単位** |"), (await field()).text);
    await key("Escape");
    await select("検討メモ");
    await key("F2");
    await page.keyboard.press("Control+a");
    await rightClickField();
    assert.deepEqual(await menuState(), PLAIN);
    await hideMenu();
    await page.keyboard.press("Control+b");
    assert.equal((await field()).text, "検討メモ");
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("The panel can be collapsed, and that is remembered", async () => {
    const visible = () => page.locator(".mind-sweeper-palette-icons").isVisible();
    assert.equal(await visible(), true);
    await press("toggle");
    assert.equal(await visible(), false);
    assert.equal(await page.locator(".mind-sweeper-palette-button:visible").count(), 1);
    assert.equal(await page.evaluate(() => window.h.plugin.data.paletteOpen), false);
    // It stays collapsed after reopening
    await page.evaluate(() => {
      const { view, SAMPLE } = window.h;
      view.canvas.destroy();
      view.setViewData(SAMPLE, true);
    });
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    assert.equal(await visible(), false);
    await page.screenshot({ path: path.join(shots, "18-palette-closed.png") });
    await press("toggle");
    assert.equal(await visible(), true);
    assert.equal(await page.evaluate(() => window.h.plugin.data.paletteOpen), true);
  });
};
