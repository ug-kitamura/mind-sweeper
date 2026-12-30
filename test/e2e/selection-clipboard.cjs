// Several selected nodes; copy, cut and paste; what is remembered per note (the view, undo).
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({
  step, shots, page, open, text, saves, messages, settle, box, need, click, select, selected, key, fieldText, pan, fitInfo, drag,
  SAMPLE,
}) => {
  // ---------- Multiple selection and copy, cut, paste ----------
  await open();
  /** The texts of the selected nodes (all of them when several), in order from the top of the screen. */
  const picked = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")]
        .sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y)
        .map((n) => n.children[3].textContent.trim().split("\n")[0]),
    );
  /** The text put on the clipboard by the last copy or cut. */
  const clip = () => page.evaluate(() => window.clip);
  const watchClip = () =>
    page.evaluate(() => {
      window.clip = null;
      for (const type of ["copy", "cut"]) {
        document.addEventListener(type, (e) => {
          window.clip = e.clipboardData.getData("text/plain");
          // Whether the map handled it as a copy of nodes (if not, the browser copies the selected text)
          window.clipByMap = e.defaultPrevented;
        });
      }
    });
  /** Pastes text copied in another app. */
  const pasteText = async (value) => {
    await page.evaluate((v) => {
      const data = new DataTransfer();
      data.setData("text/plain", v);
      const el = document.activeElement;
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, value);
    await settle();
  };
  const modClick = async (title, modifier) => {
    const b = await need(title);
    await page.keyboard.down(modifier);
    await page.mouse.click(b.x + Math.min(30, b.w / 2), b.y + b.h / 2);
    await page.keyboard.up(modifier);
    await settle();
  };
  await watchClip();

  await step("Shift+↑↓ extends the selection. Going back removes, and Shift+←→ does nothing", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    await key("Shift+ArrowDown");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "F2: 編集"]);
    assert.equal(await selected(), "F2: 編集");
    await key("Shift+ArrowUp");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード"]);
    await key("Shift+ArrowRight");
    await key("Shift+ArrowLeft");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード"]);
    // All selected nodes get the same background color
    const colors = await page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")].map((n) => getComputedStyle(n).backgroundColor),
    );
    assert.equal(colors.length, 2);
    assert.equal(colors[0], colors[1]);
    assert.notEqual(colors[0], "rgba(0, 0, 0, 0)");
    assert.equal(await text(), SAMPLE);
  });

  await step("Pressing another key with several selected goes back to the one selected last", async () => {
    await key("ArrowDown");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Shift+ArrowUp");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード", "F2: 編集"]);
    await key("Escape");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード"]);
    // After extending upward, nothing happens at the top end
    await select("Tab: 子ノード");
    const before = await pan();
    await key("Shift+ArrowUp");
    await key("Shift+ArrowUp");
    assert.ok((await picked()).includes("Tab: 子ノード"));
    await key("Escape");
    assert.equal(await text(), SAMPLE);
    assert.ok(before);
  });

  await step("Ctrl+click adds and removes one at a time", async () => {
    await select("Tab: 子ノード");
    await modClick("ドラッグで移動", "Control");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "ドラッグで移動"]);
    assert.equal(await selected(), "ドラッグで移動");
    await modClick("Tab: 子ノード", "Control");
    assert.deepEqual(await picked(), ["ドラッグで移動"]);
    await modClick("ドラッグで移動", "Control");
    assert.deepEqual(await picked(), ["ドラッグで移動"], "The last one is not removed");
    // Ctrl+clicking a node with children does not toggle it
    await modClick("キーボード", "Control");
    await modClick("キーボード", "Control");
    assert.ok(await box("Tab: 子ノード"), "not folded");
  });

  await step("Shift+click selects everything in between, and clicking one of them goes back to one", async () => {
    await select("Tab: 子ノード");
    await modClick("F2: 編集", "Shift");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集"]);
    assert.equal(await selected(), "F2: 編集");
    await page.screenshot({ path: path.join(shots, "08-multi-select.png") });
    // It can select from bottom to top too (after clicking one of the selected nodes to go back to one)
    await click("F2: 編集");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await modClick("Enter: 兄弟ノード", "Shift");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集"]);
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await click("Enter: 兄弟ノード");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード"]);
    assert.ok(await box("Shift+Enter: 上に足す"), "folds do not change");
  });

  await step("Ctrl+C copies nodes with their children as Markdown, and Ctrl+V pastes at the end of the selected node's children", async () => {
    await select("キーボード");
    await key("Control+c");
    assert.equal(await clip(), "## キーボード\n- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n- F2: 編集");
    assert.equal(await text(), SAMPLE, "Copying does not change the file");
    await select("マウス");
    await key("Control+v");
    // A heading pasted under a heading goes one level below the target
    assert.ok(
      (await text()).includes(
        "## マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n### キーボード\n\n- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n- F2: 編集\n\n# 今後",
      ),
      await text(),
    );
    assert.equal(await selected(), "マウス", "the target stays selected after pasting");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("An indented item is copied with only the indent on the left removed", async () => {
    await select("Shift+Enter: 上に足す");
    await key("Control+c");
    assert.equal(await clip(), "- Shift+Enter: 上に足す");
    // Pasting under a bullet makes it a child. If folded, it unfolds
    await select("Enter: 兄弟ノード");
    await key("Space");
    assert.equal(await box("Shift+Enter: 上に足す"), null);
    await key("Control+v");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n  - Shift+Enter: 上に足す\n- F2: 編集"), await text());
    assert.ok(await box("Shift+Enter: 上に足す"), "the paste target unfolds");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Undo restores the fold from before pasting too, so unfold it again
    await select("Enter: 兄弟ノード");
    await key("Space");
    assert.ok(await box("Shift+Enter: 上に足す"));
  });

  await step("Ctrl+X copies and deletes, and Ctrl+Z restores. Pasting makes it a move", async () => {
    await select("Git の差分を小さく保つ");
    await key("Control+x");
    assert.equal(await clip(), "- Git の差分を小さく保つ");
    assert.equal(await box("Git の差分を小さく保つ"), null);
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await select("Git の差分を小さく保つ");
    await key("Control+x");
    await select("ドラッグで移動");
    await key("Control+v");
    assert.ok((await text()).includes("- ドラッグで移動\n  - Git の差分を小さく保つ\n- ホイールでスクロール"), await text());
    assert.ok(!(await text()).includes("編集する\n- Git"));
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Copying several selected nodes includes children once, within their parent, in document order", async () => {
    await select("Tab: 子ノード");
    await modClick("Shift+Enter: 上に足す", "Shift");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す"]);
    await key("Control+c");
    assert.equal(await clip(), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.equal((await picked()).length, 3, "copying does not change the selection");
    // In document order, not the order selected
    await select("ホイールでスクロール");
    await modClick("Markdown をそのままマップで編集する", "Control");
    await key("Control+c");
    assert.equal(await clip(), "- Markdown をそのままマップで編集する\n- ホイールでスクロール");
    await select("モバイル対応");
    await key("Control+v");
    assert.ok(
      (await text()).includes("## モバイル対応\n\n- Markdown をそのままマップで編集する\n- ホイールでスクロール\n\n## [[関連ノート]]"),
      await text(),
    );
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("A heading and a bullet selected from separate places are pasted as siblings", async () => {
    // Even when the text would read as 'a bullet under a heading', pasting in this map keeps the selected shape.
    // Kinds are kept too, except that a heading that cannot sit under an item becomes a bullet
    await select("書き戻し");
    await modClick("F2: 編集", "Control");
    await key("Control+c");
    assert.equal(await clip(), "## 書き戻し\n\n変更のない部分は **元のまま** 出力する。\n\n- F2: 編集");
    await select("ホイールでスクロール");
    await key("Control+v");
    assert.ok(
      (await text()).includes("- ホイールでスクロール\n  - 書き戻し\n    変更のない部分は **元のまま** 出力する。\n  - F2: 編集\n"),
      await text(),
    );
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Delete removes several nodes, and one Ctrl+Z restores them. The selection comes back too", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    await key("Delete");
    assert.equal(await box("Tab: 子ノード"), null);
    assert.equal(await box("Enter: 兄弟ノード"), null);
    assert.equal(await box("Shift+Enter: 上に足す"), null);
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード"]);
    // The same for cut
    await key("Control+x");
    assert.equal(await clip(), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
  });

  await step("Nothing can be pasted on a table (no notice is shown). The root cannot be cut", async () => {
    await select("F2: 編集");
    await key("Control+c");
    await select("種類単位見出し1 行");
    const n = await messages();
    await key("Control+v");
    assert.equal(await messages(), n);
    assert.equal(await text(), SAMPLE);
    await select("検討メモ");
    await key("Control+x");
    assert.equal(await text(), SAMPLE);
    // Copying the root copies all nodes
    await key("Control+c");
    assert.equal(await clip(), SAMPLE.replace(/^---\n[\s\S]*?\n---\n\n/, "").trimEnd());
  });

  await step("Markdown from other apps, and indent-only text, can be pasted", async () => {
    await select("モバイル対応");
    await pasteText("- A\n  - B\n- C\n");
    assert.ok((await text()).includes("## モバイル対応\n\n- A\n  - B\n- C\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    await pasteText("企画\r\n    背景\r\n        理由\r\n    方針\r\n");
    assert.ok((await text()).includes("## モバイル対応\n\n- 企画\n  - 背景\n    - 理由\n  - 方針\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    // A line with neither marker nor indent becomes a text node
    await pasteText("一行目\n二行目");
    assert.ok((await text()).includes("## モバイル対応\n\n一行目\n二行目\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    // A bullet pasted into a heading that has child headings goes to the bottom of the children and becomes a heading
    await select("今後");
    const before = await text();
    await pasteText("- 末尾");
    assert.ok((await text()).endsWith("\n## 末尾\n"), await text());
    await key("Control+z");
    assert.equal(await text(), before);
    // Code cannot become a heading, so it is not pasted. Nothing is reported either
    await select("今後");
    const n = await messages();
    await pasteText("```\ncode\n```");
    assert.equal(await messages(), n);
    assert.equal(await text(), before);
    await pasteText("   \n");
    assert.equal(await text(), SAMPLE);
  });

  await step("Ctrl+C and Ctrl+V while editing stay operations on the input field's text", async () => {
    await select("F2: 編集");
    await key("Control+c");
    const count = await page.locator(".mind-sweeper-node").count();
    await select("ドラッグで移動");
    await key("F2");
    await key("Control+v");
    assert.equal(await fieldText(), "- ドラッグで移動- F2: 編集");
    // Selecting and copying text in the input field is not a copy of nodes
    await page.keyboard.press("Control+a");
    await key("Control+c");
    assert.equal(await page.evaluate(() => window.clipByMap), false);
    assert.equal(await page.evaluate(() => window.getSelection().toString()), "- ドラッグで移動- F2: 編集");
    await key("Escape");
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    assert.equal(await text(), SAMPLE);
  });

  await step("Dragging moves several nodes together. The order is kept, and one Ctrl+Z restores it", async () => {
    await select("ドラッグで移動");
    await key("Shift+ArrowDown");
    await drag("ドラッグで移動", "F2: 編集", "right", async () => {
      const state = await page.evaluate(() => ({
        dragging: document.querySelectorAll(".mind-sweeper-node.is-dragging").length,
        ghost: document.querySelector(".mind-sweeper-ghost").textContent,
      }));
      assert.equal(state.dragging, 2);
      assert.ok(state.ghost.endsWith("+1"), state.ghost);
    });
    assert.ok((await text()).includes("- F2: 編集\n  - ドラッグで移動\n  - ホイールでスクロール\n\n## マウス\n"), await text());
    assert.deepEqual(await picked(), ["ドラッグで移動", "ホイールでスクロール"], "All the moved nodes stay selected");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Dropped on the left half, they line up just above the target in their original order
    await select("ドラッグで移動");
    await key("Shift+ArrowDown");
    await drag("ホイールでスクロール", "Tab: 子ノード", "left");
    assert.ok((await text()).includes("## キーボード\n- ドラッグで移動\n- ホイールでスクロール\n- Tab: 子ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
  });

  await step("Nothing can be dropped on the selected nodes or their descendants. A move that leaves the same order is not a change", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    const n = await saves();
    await drag("Tab: 子ノード", "Shift+Enter: 上に足す", "right", async () => {
      assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
    });
    assert.equal(await text(), SAMPLE);
    // Dropping 2 on the left half of the sibling just below leaves the same order
    await drag("Tab: 子ノード", "F2: 編集", "left");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
    await key("Escape");
  });

  await step("A node dropped on the right half always goes to the bottom of the children. Code that cannot be placed is not moved, and nothing is reported", async () => {
    await key("Escape");
    assert.equal(await text(), SAMPLE);
    // A bullet dropped on a heading that has child headings goes below the child headings and becomes a heading
    await drag("F2: 編集", "操作", "right");
    const moved = await text();
    assert.ok(!moved.includes("- F2: 編集"), moved);
    assert.ok(moved.indexOf("## マウス") < moved.indexOf("## F2: 編集"), moved);
    assert.ok(moved.indexOf("## F2: 編集") < moved.indexOf("# 今後"), moved);
    assert.equal(await selected(), "F2: 編集");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Code cannot become a heading. It is not moved, and nothing is reported
    const n = await messages();
    await drag("# これはコメント", "仕様", "right");
    assert.equal(await text(), SAMPLE);
    assert.equal(await messages(), n);
    await key("Escape");
  });

  await step("Zoom, position and selection are remembered per file and restored on reopening. Merely opening saves nothing", async () => {
    const path = "検討メモ.md";
    const reopen = async () => {
      await page.evaluate(() => window.h.view.setViewData(window.h.text(), true));
      await page.waitForTimeout(900);
    };
    const scale = () =>
      page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const stored = () => page.evaluate((p) => window.h.plugin.data.views[p] ?? null, path);
    // With nothing saved, everything is fitted and the root is selected. Merely opening saves nothing
    await page.evaluate((p) => delete window.h.plugin.data.views[p], path);
    await reopen();
    assert.equal(await selected(), "検討メモ");
    const fitted = { ...(await pan()), scale: await scale() };
    // A note opened for the first time is fitted. Never above 100% (unlike the 'Fit' button)
    const first = await fitInfo();
    assert.ok(first.left > 0 && first.top > 0 && first.right < first.vw && first.bottom < first.vh, "保存が無いときは全体が見える: " + JSON.stringify(first));
    assert.ok(first.scale <= 1.0001, "初めて開くノートは 100% まで: " + first.scale);
    await page.waitForTimeout(500);
    assert.equal(await stored(), null);
    // Zoom in, pan, and select a node
    await select("マウス");
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await page.mouse.wheel(0, 90);
    await page.waitForTimeout(600);
    const before = { ...(await pan()), scale: await scale() };
    assert.ok(before.scale > fitted.scale * 1.2, "zoomed in");
    const saved = await stored();
    assert.ok(saved && Math.abs(saved.scale - before.scale) < 0.001, JSON.stringify(saved));
    // The selection is the list of child indexes from the root. No note text is stored
    assert.ok(Array.isArray(saved.selected) && saved.selected.every((i) => Number.isInteger(i)), JSON.stringify(saved));
    const source = await text();
    await reopen();
    const after = { ...(await pan()), scale: await scale() };
    assert.ok(Math.abs(after.scale - before.scale) < 0.001, "倍率: " + JSON.stringify([before, after]));
    assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, "位置: " + JSON.stringify([before, after]));
    assert.equal(await selected(), "マウス");
    assert.equal(await text(), source);
    // If a node inside a fold was selected, the folded ancestor is selected
    await page.evaluate((p) => {
      const data = window.h.plugin.data;
      data.views[p] = { ...data.views[p], selected: [3, 0, 1] };
      data.folds[p] = ["操作"];
    }, path);
    await reopen();
    assert.equal(await selected(), "操作");
    await page.evaluate((p) => delete window.h.plugin.data.folds[p], path);
    // Renaming the file carries the state over, and deleting it drops the state
    const renamed = await page.evaluate((p) => {
      const { plugin, state } = window.h;
      state.vaultHandlers.rename({ path: "新しい名前.md" }, p);
      const moved = !plugin.data.views[p] && !!plugin.data.views["新しい名前.md"];
      state.vaultHandlers.delete({ path: "新しい名前.md" });
      return moved && !plugin.data.views["新しい名前.md"];
    }, path);
    assert.ok(renamed);
    await reopen();
    await page.evaluate(() => window.h.view.canvas.focus());
  });

  await step("Undo and redo continue after leaving the note and coming back, unless the note changed meanwhile", async () => {
    const source = await text();
    /** Opens another note in the same tab (the same view object), as Obsidian does. */
    const leave = () =>
      page.evaluate(async () => {
        const { view } = window.h;
        window.h.home = view.file;
        window.h.homeText = view.getViewData();
        await view.onUnloadFile(view.file);
        view.file = { ...view.file, path: "別のノート.md", basename: "別のノート" };
        view.setViewData("# ほかの話\n\n- あれこれ\n", true);
      });
    /** Comes back to the first note. extra is what another editor appended while away. */
    const back = async (extra = "") => {
      await page.evaluate(async (more) => {
        const { view, home, homeText } = window.h;
        if (view.file !== home) await view.onUnloadFile(view.file);
        view.file = home;
        view.setViewData(homeText + more, true);
        view.canvas.focus();
      }, extra);
      await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
      // Mark the elements built by this load, to see afterwards whether undo kept them or built the map again
      await page.evaluate(() => document.querySelectorAll(".mind-sweeper-node").forEach((el) => (el.dataset.sinceLoad = "1")));
    };
    /** After an undo or redo that follows back(): the elements of the nodes it does not touch are the same ones (no rebuild, so no blink, and they can animate). */
    const assertNotRebuilt = async (label) => {
      const count = await page.evaluate(() => {
        const all = [...document.querySelectorAll(".mind-sweeper-node")];
        return { all: all.length, same: all.filter((el) => el.dataset.sinceLoad === "1").length };
      });
      assert.ok(count.same >= count.all - 6 && count.same > 10, label + ": " + JSON.stringify(count));
    };
    /** Closes the view (switching to the Markdown view, closing the tab). The next load builds a new map. */
    const close = () =>
      page.evaluate(async () => {
        const { view } = window.h;
        window.h.home = view.file;
        window.h.homeText = view.getViewData();
        await view.onClose();
      });

    // Another note in the same tab and back: undo restores the deleted node, then redo deletes it again
    await select("キーボード");
    await key("Delete");
    const deleted = await text();
    assert.notEqual(deleted, source);
    await leave();
    assert.equal(await selected(), "別のノート");
    // The history of the first note does not act on the other note
    const otherText = await text();
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    assert.equal(await text(), otherText);
    await back();
    assert.equal(await text(), deleted);
    await key("Control+z");
    assert.equal(await text(), source);
    assert.ok(await box("キーボード"));
    await assertNotRebuilt("undo after another note");
    await leave();
    await back();
    await key("Control+Shift+z");
    assert.equal(await text(), deleted);
    await assertNotRebuilt("redo after another note");
    // Closing the view and opening the note as a map again (the Markdown view and back, without editing)
    await close();
    await back();
    await key("Control+z");
    assert.equal(await text(), source);
    await assertNotRebuilt("undo after closing the view");
    // A rename while away: the history follows the new name
    await key("Control+Shift+z");
    await leave();
    await page.evaluate(() => {
      const { state, home } = window.h;
      state.vaultHandlers.rename({ path: "新しい名前.md" }, home.path);
      home.path = "新しい名前.md";
    });
    await back();
    await key("Control+z");
    assert.equal(await text(), source);
    await page.evaluate(() => (window.h.home.path = "検討メモ.md"));
    // A step of folds alone ("Collapse all") is kept like the others, with the view from before it
    await select("キーボード");
    await key("Space");
    const spot = await box("キーボード");
    const zoom = (await fitInfo()).scale;
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await page.waitForTimeout(400);
    assert.equal(await box("キーボード"), null);
    await leave();
    await back();
    assert.equal(await box("キーボード"), null);
    const nodes = await page.locator(".mind-sweeper-node").count();
    await key("Control+z");
    await page.waitForTimeout(400);
    assert.equal(await selected(), "キーボード");
    assert.equal(await box("Tab: 子ノード"), null);
    assert.ok(await box("ドラッグで移動"));
    const now = await box("キーボード");
    assert.ok(Math.abs(now.x - spot.x) < 2 && Math.abs(now.y - spot.y) < 2 && Math.abs((await fitInfo()).scale - zoom) < 0.002, JSON.stringify([spot, now]));
    // The nodes that were on the screen are the same ones; only the unfolded ones are new
    assert.equal(await page.locator('.mind-sweeper-node[data-since-load="1"]').count(), nodes);
    assert.equal(await text(), source);
    await key("Space");
    // The note was changed while away: the kept history is dropped and undo does nothing
    await select("キーボード");
    await key("Delete");
    await close();
    await back("\n別の場所で足した行\n");
    const changed = await text();
    assert.ok(changed.includes("別の場所で足した行") && !changed.includes("Tab: 子ノード"));
    await key("Control+z");
    assert.equal(await text(), changed);
    // Put the note back as it was
    await page.evaluate((original) => {
      window.h.view.setViewData(original, true);
      window.h.view.canvas.focus();
    }, source);
    assert.equal(await text(), source);
  });
};
