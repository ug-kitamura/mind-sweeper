// Switching a pane between the map and the note: the place goes with it.
// The pane really changes its view here (`state.switches` of the harness); the note is the stand-in `MarkdownView`, whose pane shows
// 10 lines (test/obsidian-mock.ts).
const assert = require("node:assert/strict");

/** Two sections longer than the pane, the second with a branch to fold, a code block and two nodes of one text. */
const NOTE = [
  "# 買い物", "", ...Array.from({ length: 15 }, (_, i) => "- 品物 " + i), "",
  "# 予定", "", "## 手順", "", "- 詳細", "  - 一つ目", "  - 二つ目", "- メモ", "", "```sh", "npm run build", "npm test", "```", "",
  "## 連絡", "", ...Array.from({ length: 15 }, (_, i) => "- 相手 " + i), "- メモ", "- 銀行に電話",
].join("\n") + "\n";
const LINES = NOTE.split("\n");
const lineOf = (text, nth = 0) => LINES.map((l, i) => (l.replace(/^(#+|\s*-) /, "") === text ? i : -1)).filter((i) => i >= 0)[nth];

module.exports = async ({ step, page, open, browser, settle, select, selected, key, editing, scale, centered, box }) => {
  const ready = async (p = page) => {
    await p.waitForFunction(() => window.h.leaf.view === window.h.view && !document.querySelector(".mind-sweeper-root.is-loading"));
    await p.waitForTimeout(300);
  };
  /** Opens the note as a map in a pane that really switches. remembered: whether the note has a remembered view. */
  const start = async ({ query = "", text = NOTE, mode = "source", remembered = true } = {}) => {
    await open(query);
    await page.evaluate(
      ([t, m]) => {
        window.h.state.switches = true;
        window.h.state.noteMode = m;
        window.h.view.setViewData(t, true);
      },
      [text, mode],
    );
    await ready();
    if (remembered) {
      // Zoomed in and moved, so that the remembered view is not the one of a first opening
      await page.mouse.move(700, 400);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -300);
      await page.keyboard.up("Control");
      await page.mouse.wheel(37, 61);
      await settle();
    }
  };
  const toggle = () => page.evaluate(() => window.h.plugin.commands.find((c) => c.id === "toggle-view").checkCallback(false));
  const toNote = async () => {
    await toggle();
    await page.waitForFunction(() => window.h.leaf.view !== window.h.view);
  };
  const toMap = async () => {
    await toggle();
    await ready();
  };
  const note = (change) =>
    page.evaluate((c) => {
      const { view } = window.h.leaf;
      if (c?.cursor !== undefined) view.cursor = c.cursor;
      if (c?.scrolled !== undefined) view.scrollTo(c.scrolled);
      if (c?.text !== undefined) view.text = c.text;
      return { asked: view.asked, cursor: view.cursor, scrolled: view.scrolled, text: view.text };
    }, change);
  /** Where the map is and what is folded on it. */
  const mapState = () =>
    page.evaluate(() => ({
      transform: document.querySelector(".mind-sweeper-world").style.transform,
      folded: window.h.view.canvas.getFoldedPaths(),
      canUndo: window.h.view.canvas.state("undo").enabled,
    }));
  /** The node is selected and the map is where it was, but for what the remembered view is rounded by. */
  const assertBack = async (title, before, label = "") => {
    const now = await mapState();
    assert.equal(await selected(), title, label);
    const [x, y, zoom] = [before, now].map(({ transform }) => transform.match(/-?[\d.]+/g).map(Number)).reduce((a, b) => a.map((v, i) => Math.abs(v - b[i])));
    assert.ok(x < 0.5 && y < 0.5 && zoom < 0.001, `${label} ${before.transform} → ${now.transform}`);
    assert.deepEqual([now.folded, now.canUndo], [before.folded, before.canUndo], label);
  };
  /** Selects a node by its line, as the outline does (it may be outside the pane). */
  const go = async (line) => {
    await page.evaluate((l) => window.h.view.canvas.jumpToLine(l), line);
    await settle();
    await settle();
  };
  const fold = async (text) => {
    await select(text);
    await key("Space");
    assert.ok((await box(text)).cls.includes("is-collapsed"));
  };

  await step("Switching: the note is asked to show the line of the selected node, a list item or a heading", async () => {
    await start();
    await go(lineOf("相手 9"));
    await toNote();
    assert.deepEqual((await note()).asked, [{ line: lineOf("相手 9") }]);
    await toMap();
    assert.equal(await selected(), "相手 9");
    await go(lineOf("手順"));
    await toNote();
    assert.deepEqual((await note()).asked, [{ line: lineOf("手順") }]);
    // The second of two nodes with one text
    await toMap();
    await go(lineOf("メモ", 1));
    await toNote();
    assert.deepEqual((await note()).asked, [{ line: lineOf("メモ", 1) }]);
    assert.equal((await note()).text, NOTE);
  });

  await step("Switching: to the note and straight back, the map is where it was", async () => {
    await toMap();
    await go(lineOf("相手 2"));
    // The node is not at the center
    await page.mouse.move(700, 400);
    await page.mouse.wheel(120, -90);
    await settle();
    const before = await mapState();
    await toNote();
    await toMap();
    await assertBack("相手 2", before);
  });

  await step("Switching: the node of the cursor's line is selected and centered at the same zoom, and not painted orange", async () => {
    const zoom = await scale();
    const { folded } = await mapState();
    await toNote();
    // On screen, though not at the top of the pane
    await note({ cursor: lineOf("品物 7"), scrolled: lineOf("品物 1") });
    await toMap();
    assert.equal(await selected(), "品物 7");
    await centered("品物 7");
    assert.equal(await scale(), zoom);
    assert.equal(await page.evaluate(() => CSS.highlights.get("mind-sweeper-jump")?.size ?? 0), 0);
    assert.deepEqual((await mapState()).folded, folded);
    // Straight to the note and back once more: nothing moves
    const before = await mapState();
    await toNote();
    await toMap();
    await assertBack("品物 7", before);
  });

  await step("Switching: a line inside a block and a blank line give the node they belong to", async () => {
    for (const [line, node] of [[lineOf("npm test"), "npm run build"], [lineOf("相手 0") - 1, "連絡"], [lineOf("メモ") + 1, "メモ"], [LINES.length - 1, "銀行に電話"]]) {
      await toNote();
      await note({ cursor: line, scrolled: line - 3 });
      await toMap();
      assert.equal(await selected(), node, "line " + line);
    }
  });

  await step("Switching: with the cursor out of sight, the first line with text at the top of the pane counts", async () => {
    const from = async (scrolled, cursor = 0) => {
      await toNote();
      await note({ cursor, scrolled });
      await toMap();
      return selected();
    };
    assert.equal(await from(lineOf("相手 1")), "相手 1");
    // Below the pane
    assert.equal(await from(lineOf("品物 3"), lineOf("相手 9")), "品物 3");
    // A blank line at the top: the heading below it, not the node above that has gone
    assert.equal(await from(lineOf("連絡") - 1), "連絡");
    // Half of the line is left; hardly anything of it is left
    assert.equal(await from(lineOf("品物 5") + 0.5), "品物 5");
    assert.equal(await from(lineOf("品物 5") + 0.9), "品物 6");
    // The last row of the cursor's line is still on screen
    assert.equal(await from(lineOf("品物 5") + 0.9, lineOf("品物 5")), "品物 5");
  });

  await step("Switching: nothing is unfolded; the topmost folded ancestor stands for the line, and there is nothing to undo", async () => {
    await start();
    await go(lineOf("詳細"));
    await fold("詳細");
    const from = async (line) => {
      await toNote();
      await note({ cursor: line, scrolled: line - 3 });
      await toMap();
      return selected();
    };
    const { folded } = await mapState();
    assert.equal(folded.length, 1);
    assert.equal(await from(lineOf("相手 0")), "相手 0");
    assert.equal(await from(lineOf("二つ目")), "詳細");
    assert.deepEqual((await mapState()).folded, folded);
    await go(lineOf("手順"));
    await fold("手順");
    await go(lineOf("予定"));
    await fold("予定");
    const all = (await mapState()).folded;
    assert.equal(all.length, 3);
    assert.equal(await from(lineOf("相手 0")), "予定");
    assert.equal(await from(lineOf("品物 0")), "品物 0");
    assert.equal(await from(lineOf("二つ目")), "予定");
    assert.deepEqual((await mapState()).folded, all);
    // The undo takes back the last fold, not a selection
    await key("Control+z");
    assert.equal((await mapState()).folded.length, 2);
  });

  await step("Switching: with the root selected the note opens at its top, and straight back keeps the root", async () => {
    await start();
    assert.equal(await selected(), "検討メモ");
    const before = await mapState();
    await toNote();
    assert.deepEqual((await note()).asked, []);
    await toMap();
    await assertBack("検討メモ", before);
    // One line further down it is the first heading
    await toNote();
    await note({ cursor: 1 });
    await toMap();
    assert.equal(await selected(), "買い物");
    // and from there the first line is that heading
    await toNote();
    await note({ cursor: 0 });
    await toMap();
    assert.equal(await selected(), "買い物");
  });

  await step("Switching: with properties, the root stays from the properties to the first node, and the properties give the root", async () => {
    const text = "---\ntags: [a]\n---\n\n" + NOTE;
    await start({ text });
    const before = await mapState();
    for (const cursor of [0, 3, 4]) {
      await toNote();
      await note({ cursor });
      await toMap();
      await assertBack("検討メモ", before, "line " + cursor);
    }
    await go(4 + lineOf("品物 3"));
    await toNote();
    assert.deepEqual((await note()).asked, [{ line: 4 + lineOf("品物 3") }]);
    await note({ cursor: 1, scrolled: 0 });
    await toMap();
    assert.equal(await selected(), "検討メモ");
  });

  await step("Switching: what is being typed is written first, and its line is shown; an empty new node is given up", async () => {
    await start();
    await go(lineOf("品物 3"));
    await key("Enter");
    await page.keyboard.type("追加の品");
    assert.equal(await editing(), 1);
    await toNote();
    const after = await note();
    assert.deepEqual(after.asked, [{ line: lineOf("品物 3") + 1 }]);
    assert.equal(after.text.split("\n")[lineOf("品物 3") + 1], "- 追加の品");
    await toMap();
    assert.equal(await selected(), "追加の品");
    await key("Enter");
    assert.equal(await editing(), 1);
    await toNote();
    assert.deepEqual((await note()).asked, [{ line: lineOf("品物 3") + 1 }]);
    assert.equal((await note()).text, after.text);
  });

  await step("Switching: of several selected nodes, the one selected last is shown", async () => {
    await start();
    await go(lineOf("相手 3"));
    await key("Shift+ArrowDown");
    await key("Shift+ArrowDown");
    await toNote();
    assert.deepEqual((await note()).asked, [{ line: lineOf("相手 5") }]);
    await toMap();
    assert.equal(await selected(), "相手 5");
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 1);
  });

  await step("Switching: a note without a remembered view is fitted as a whole, with the node of the line selected", async () => {
    const forget = () => page.evaluate(() => void delete window.h.plugin.data.views["検討メモ.md"]);
    await start({ remembered: false });
    const first = await mapState();
    await toNote();
    await forget();
    await note({ cursor: lineOf("相手 8"), scrolled: lineOf("相手 5") });
    await toMap();
    assert.equal(await selected(), "相手 8");
    assert.equal((await mapState()).transform, first.transform);
    // From now on it is remembered, so the first heading is not taken for the root on the way back
    await toNote();
    await forget();
    await note({ cursor: 1, scrolled: 0 });
    await toMap();
    assert.equal(await selected(), "買い物");
    await toNote();
    await toMap();
    await assertBack("買い物", first);
  });

  await step("Switching: in the reading view the first line shown counts, and the line asked for comes back", async () => {
    await start({ mode: "preview" });
    await go(lineOf("手順"));
    const before = await mapState();
    await toNote();
    const { asked, scrolled } = await note();
    assert.deepEqual(asked, [{ line: lineOf("手順") }]);
    // It came to rest a hair above the line
    assert.ok(scrolled < lineOf("手順"));
    await toMap();
    await assertBack("手順", before);
    await toNote();
    // The cursor of the editing view does not count here
    await note({ cursor: 3, scrolled: lineOf("連絡") });
    await toMap();
    assert.equal(await selected(), "連絡");
  });

  await step("Switching: from the end of a note in the reading view, straight back gives the line that could not come to the top", async () => {
    await go(lineOf("銀行に電話"));
    const before = await mapState();
    await toNote();
    assert.ok((await note()).scrolled < lineOf("銀行に電話") - 2);
    await toMap();
    await assertBack("銀行に電話", before);
    // Scrolled up: the first line shown
    await toNote();
    await note({ scrolled: lineOf("相手 4") });
    await toMap();
    assert.equal(await selected(), "相手 4");
    // The text has changed meanwhile: the line may be another one now
    await go(lineOf("銀行に電話"));
    await toNote();
    const { scrolled } = await note({ text: NOTE.replace("品物 0", "別の品") });
    await toMap();
    assert.equal(await selected(), LINES[Math.floor(scrolled + 0.25)].replace("- ", ""));
  });

  await step("Switching: a note that fits the pane in the reading view", async () => {
    await start({ mode: "preview", text: "# 一\n\n- い\n- ろ\n" });
    await select("ろ");
    const before = await mapState();
    await toNote();
    assert.equal((await note()).scrolled, 0);
    await toMap();
    await assertBack("ろ", before);
  });

  await step("Switching: when Obsidian's parts are not there, the cursor's line and the first line shown are used, without an error", async () => {
    await start();
    await toNote();
    await page.evaluate((line) => {
      const { view } = window.h.leaf;
      delete view.editor.cm;
      view.cursor = 2;
      view.scrollTo(line);
    }, lineOf("相手 1"));
    await toMap();
    assert.equal(await selected(), "品物 0");
    await page.evaluate(() => void (window.h.state.noteMode = "preview"));
    await go(lineOf("銀行に電話"));
    await toNote();
    await page.evaluate(() => void (window.h.leaf.view.previewMode.containerEl = undefined));
    const { scrolled } = await note();
    await toMap();
    assert.equal(await selected(), LINES[Math.floor(scrolled + 0.25)].replace("- ", ""));
  });

  await step("Switching: a tab that is not in front goes by its cursor, and in the reading view the map opens as remembered", async () => {
    await start();
    await go(lineOf("相手 2"));
    await toNote();
    await note({ cursor: lineOf("品物 9"), scrolled: 0 });
    await page.evaluate(() => void (window.h.leaf.view.inFront = false));
    await toMap();
    assert.equal(await selected(), "品物 9");
    await go(lineOf("相手 2"));
    await page.evaluate(() => void (window.h.state.noteMode = "preview"));
    const before = await mapState();
    await toNote();
    await page.evaluate(() => void (window.h.leaf.view.inFront = false));
    await toMap();
    await assertBack("相手 2", before);
  });

  await step("Switching: a pane that shows another note tells no place", async () => {
    await start();
    await go(lineOf("相手 2"));
    const before = await mapState();
    await toNote();
    // "Open as mind map" on a file of the file list: the pane shows something else
    await page.evaluate(async () => {
      const { leaf, plugin } = window.h;
      const { file } = leaf.view;
      leaf.view.file = { ...file, path: "別のノート.md" };
      leaf.view.cursor = 3;
      const { setViewState } = leaf;
      leaf.setViewState = (...asked) => {
        leaf.view.file = file;
        leaf.setViewState = setViewState;
        return setViewState(...asked);
      };
      await plugin.showMindmap(leaf, file);
    });
    await ready();
    await assertBack("相手 2", before);
  });

  await step("Switching on a phone: another node is centered at the remembered zoom, and a first view stays the first view", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    try {
      await phone.goto(page.url().replace(/\?.*$/, "") + "?device=phone");
      await phone.waitForFunction(() => window.h && !document.querySelector(".mind-sweeper-root.is-loading"));
      const run = (id) => phone.evaluate((c) => window.h.plugin.commands.find((x) => x.id === c).checkCallback(false), id);
      const state = () =>
        phone.evaluate(() => {
          const node = document.querySelector(".mind-sweeper-node.is-selected").getBoundingClientRect();
          const pane = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
          return {
            selected: document.querySelector(".mind-sweeper-node.is-selected").children[3].textContent.trim(),
            transform: document.querySelector(".mind-sweeper-world").style.transform,
            offY: Math.abs((node.top + node.bottom) / 2 - (pane.top + pane.bottom) / 2),
          };
        });
      await phone.evaluate((t) => {
        window.h.state.switches = true;
        window.h.view.setViewData(t, true);
      }, NOTE);
      await ready(phone);
      const first = await state();
      await run("toggle-view");
      await phone.evaluate((line) => {
        delete window.h.plugin.data.views["検討メモ.md"];
        window.h.leaf.view.cursor = line;
        window.h.leaf.view.scrollTo(line - 2);
      }, lineOf("相手 3"));
      await run("toggle-view");
      await ready(phone);
      const second = await state();
      assert.equal(second.selected, "相手 3");
      assert.equal(second.transform, first.transform);
      // Now with a remembered view
      await phone.evaluate((line) => window.h.view.canvas.jumpToLine(line), lineOf("相手 3"));
      await phone.waitForTimeout(700);
      await run("toggle-view");
      await phone.evaluate((line) => {
        window.h.leaf.view.cursor = line;
        window.h.leaf.view.scrollTo(line - 2);
      }, lineOf("品物 8"));
      await run("toggle-view");
      await ready(phone);
      const third = await state();
      assert.equal(third.selected, "品物 8");
      assert.ok(third.offY < 2, "centered: " + third.offY);
    } finally {
      await context.close();
    }
  });
};
