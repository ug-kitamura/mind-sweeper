// Obsidian's outline and links to a heading: the map jumps to the node on the line it is asked to show.
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, text, saves, settle, select, selected, key, editing, pan, SAMPLE, centered, scale }) => {
  await open();
  const load = async (t) => {
    await page.evaluate((v) => window.h.view.setViewData(v, true), t);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(250);
  };
  /** What a click on a heading of the outline does. The outline lists the headings in document order. */
  const choose = async (title, nth = 0) => {
    await page.evaluate(
      ([t, n]) => {
        const { outline, app } = window.h;
        const all = app.metadataCache.getFileCache().headings;
        const at = all.map((h, i) => (h.heading === t ? i : -1)).filter((i) => i >= 0)[n];
        outline.choose(at);
      },
      [title, nth],
    );
    await settle();
  };
  const show = async (state) => {
    await page.evaluate((s) => window.h.view.setEphemeralState(s), state);
    await settle();
  };
  const painted = (name = "mind-sweeper-jump") =>
    page.evaluate((n) => {
      const h = CSS.highlights.get(n);
      return h ? [...h].map((r) => r.toString().trim()) : [];
    }, name);
  /** The heading the stand-in outline was last asked to mark. The plugin sets it a little after the reason. */
  const marked = async () => {
    await page.waitForTimeout(600);
    return page.evaluate(() => window.h.outline.marked);
  };
  const lineOf = (title, nth = 0) => {
    const lines = SAMPLE.split("\n");
    return lines.map((l, i) => (l.replace(/^#+ /, "") === title ? i : -1)).filter((i) => i >= 0)[nth];
  };
  const folded = (title) =>
    page.evaluate((t) => {
      const find = (n) => (n.text === t ? n : n.children.map(find).find(Boolean));
      return find(window.h.view.canvas.selected.parent ? rootOf(window.h.view.canvas.selected) : window.h.view.canvas.selected).collapsed;
      function rootOf(n) {
        while (n.parent) n = n.parent;
        return n;
      }
    }, title);

  await step("Outline: choosing a heading unfolds its ancestors, selects and centers its node, keeps the zoom and its own fold, and paints its text orange", async () => {
    await page.evaluate(() => window.h.outline.rebuild());
    await select("マウス");
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
    await settle();
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await settle();
    const zoom = await scale();
    const savesBefore = await saves();
    assert.equal(await selected(), "操作");
    await choose("キーボード");
    assert.equal(await selected(), "キーボード");
    await centered("キーボード");
    assert.equal(await scale(), zoom);
    // The parent was unfolded; the node itself stays folded, and its sibling too
    assert.deepEqual([await folded("操作"), await folded("キーボード"), await folded("マウス")], [false, true, true]);
    assert.deepEqual(await painted(), ["キーボード"]);
    // Nothing is written
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), savesBefore);
    // The map's pane was made active with focus, so the keys work at once
    assert.deepEqual(await page.evaluate(() => window.h.state.activated), [{ own: true, focus: true }]);
    await key("ArrowDown");
    assert.equal(await selected(), "マウス");
  });

  await step("Outline: the orange goes when another node is selected, and stays through a search", async () => {
    assert.deepEqual(await painted(), []);
    await choose("書き戻し");
    assert.equal(await selected(), "書き戻し");
    assert.deepEqual(await painted(), ["書き戻し"]);
    await key("Control+f");
    await page.keyboard.type("zzz");
    await settle();
    assert.deepEqual(await painted(), ["書き戻し"]);
    await key("Escape");
    assert.deepEqual(await painted(), ["書き戻し"]);
    // Choosing the same heading again keeps it
    await choose("書き戻し");
    assert.deepEqual(await painted(), ["書き戻し"]);
    await key("ArrowLeft");
    assert.equal(await selected(), "仕様");
    assert.deepEqual(await painted(), []);
  });

  await step("Outline: the orange goes when the note changes", async () => {
    await choose("今後");
    assert.deepEqual(await painted(), ["今後"]);
    await key("F2");
    assert.equal(await editing(), 1);
    assert.deepEqual(await painted(), []);
    await page.keyboard.type("!");
    await key("Enter");
    assert.equal(await selected(), "今後!");
    assert.deepEqual(await painted(), []);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Outline: an input in progress is committed before the jump", async () => {
    await page.evaluate(() => window.h.view.canvas.expandAll());
    await settle();
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("?");
    assert.equal(await editing(), 1);
    await choose("目的");
    assert.equal(await editing(), 0);
    assert.equal(await selected(), "目的");
    assert.ok((await text()).includes("- F2: 編集?"));
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Outline: a state without a place, or a place in the front matter, moves nothing", async () => {
    await choose("マウス");
    const before = await pan();
    for (const state of [{}, null, { scroll: 12 }, { line: 0 }, { line: 1 }, { line: "7" }, { subpath: "#無い見出し" }]) {
      await show(state);
      assert.equal(await selected(), "マウス", JSON.stringify(state));
      assert.deepEqual(await pan(), before, JSON.stringify(state));
    }
    assert.deepEqual(await painted(), ["マウス"]);
  });

  await step("Outline: a link to a heading jumps the same way. A line inside a block goes to the block", async () => {
    await show({ subpath: "#ノードになるもの" });
    assert.equal(await selected(), "ノードになるもの");
    await centered("ノードになるもの");
    assert.deepEqual(await painted(), ["ノードになるもの"]);
    // "# これはコメント" inside the code block is not a heading: the line belongs to the block
    await show({ line: SAMPLE.split("\n").indexOf("# これはコメント") });
    assert.equal(await page.evaluate(() => window.h.view.canvas.selected.kind), "code");
  });

  await step("Outline: the outline marks the heading the selected node is under, and follows the selection", async () => {
    await choose("キーボード");
    assert.equal(await marked(), "キーボード@" + lineOf("キーボード"));
    // A list item under it, a heading of its own, and a node above the first heading
    await page.evaluate(() => window.h.view.canvas.fit());
    await settle();
    await select("Enter: 兄弟ノード");
    assert.equal(await marked(), "キーボード@" + lineOf("キーボード"));
    await select("操作");
    assert.equal(await marked(), "操作@" + lineOf("操作"));
    await select("社内向けマインドマップツールの検討メモ。");
    assert.equal(await marked(), null);
    // After the outline builds its list again (the file's cache changed), the mark is put back
    await select("マウス");
    assert.equal(await marked(), "マウス@" + lineOf("マウス"));
    await page.evaluate(() => {
      window.h.outline.rebuild();
      window.h.state.cacheHandlers.changed(window.h.view.file);
    });
    assert.equal(await page.evaluate(() => window.h.outline.marked), null);
    assert.equal(await marked(), "マウス@" + lineOf("マウス"));
    // A change of another file is not a reason
    await page.evaluate(() => {
      window.h.outline.marked = undefined;
      window.h.state.cacheHandlers.changed({ path: "other.md" });
    });
    assert.equal(await marked(), undefined);
  });

  await step("Outline: an outline that shows another file, or one of another shape, is left alone without an error", async () => {
    await page.evaluate(() => {
      window.h.outline.marked = undefined;
      window.h.outline.file = { path: "other.md" };
    });
    await select("キーボード");
    assert.equal(await marked(), undefined);
    await page.evaluate(() => {
      const { outline, view } = window.h;
      outline.file = view.file;
      outline.kept = outline.setHighlightedItem;
      outline.setHighlightedItem = undefined;
    });
    await select("マウス");
    assert.equal(await marked(), undefined);
    // The tree is not where it was: the mark is removed, nothing fails
    await page.evaluate(() => {
      const { outline } = window.h;
      outline.setHighlightedItem = outline.kept;
      outline.tree = {};
    });
    await select("キーボード");
    assert.equal(await marked(), null);
    await page.evaluate(() => window.h.outline.rebuild());
  });

  await step("Outline: two headings with the same text are told apart by their line", async () => {
    await load("# A\n\n## Notes\n\n- x\n\n# B\n\n## Notes\n\n- y\n");
    await page.evaluate(() => window.h.outline.rebuild());
    await choose("Notes", 1);
    assert.deepEqual(await page.evaluate(() => [window.h.view.canvas.selected.text, window.h.view.canvas.selected.parent.text]), ["Notes", "B"]);
    assert.equal(await marked(), "Notes@8");
    await choose("Notes", 0);
    assert.equal(await page.evaluate(() => window.h.view.canvas.selected.parent.text), "A");
    assert.equal(await marked(), "Notes@2");
  });

  await step("Outline: during a presentation a heading is jumped to, and a node that is not shown is not", async () => {
    await load("# A\n\n<!-- memo -->\n\n- a\n\n# B\n\n- b\n");
    await page.evaluate(() => window.h.view.setPresenting(true));
    await settle();
    await show({ line: 6 });
    assert.equal(await selected(), "B");
    assert.deepEqual(await painted(), ["B"]);
    await show({ line: 2 });
    assert.equal(await selected(), "B");
    await page.evaluate(() => window.h.view.setPresenting(false));
    await settle();
    await show({ line: 2 });
    assert.equal(await page.evaluate(() => window.h.view.canvas.selected.kind), "comment");
  });

  /** The plugin matches the folds a little after the reason. */
  const outlineFolded = async () => {
    await page.waitForTimeout(350);
    return page.evaluate(() => window.h.outline.folded());
  };
  const mapFolded = () =>
    page.evaluate(() => {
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
  const toggleInOutline = (title, nth = 0) => page.evaluate(([t, n]) => window.h.outline.toggle(t, n), [title, nth]);
  const cacheChanged = () =>
    page.evaluate(() => {
      window.h.outline.rebuild();
      window.h.state.cacheHandlers.changed(window.h.view.file);
    });

  await step("Outline folds: a fold on the map folds the heading in the outline; a heading with list items only is left alone", async () => {
    await load(SAMPLE);
    await page.evaluate(() => window.h.outline.rebuild());
    assert.deepEqual(await outlineFolded(), []);
    await select("仕様");
    await key(" ");
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    // "キーボード" has only list items under it: the outline has no fold for it
    await select("キーボード");
    await key(" ");
    assert.deepEqual(await mapFolded(), ["仕様", "キーボード"]);
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    await key(" ");
    await select("仕様");
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
  });

  await step("Outline folds: collapse all and expand all on the map, and a jump that unfolds ancestors", async () => {
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    assert.deepEqual(await outlineFolded(), ["仕様", "操作", "今後"]);
    await choose("マウス");
    assert.deepEqual(await outlineFolded(), ["仕様", "今後"]);
    await page.evaluate(() => window.h.view.canvas.expandAll());
    assert.deepEqual(await outlineFolded(), []);
  });

  await step("Outline folds: undo and redo of collapse all on the map", async () => {
    await select("操作");
    await key(" ");
    assert.deepEqual(await outlineFolded(), ["操作"]);
    const savesBefore = await saves();
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    assert.deepEqual(await outlineFolded(), ["仕様", "操作", "今後"]);
    await key("Control+z");
    assert.deepEqual(await outlineFolded(), ["操作"]);
    assert.deepEqual(await mapFolded(), ["操作"]);
    await key("Control+Shift+z");
    assert.deepEqual(await outlineFolded(), ["仕様", "操作", "今後"]);
    await key("Control+z");
    assert.equal(await saves(), savesBefore);
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
  });

  await step("Outline folds: the color of the heading jumped to goes when an undo selects another node", async () => {
    const painted = () => page.evaluate(() => window.h.view.canvas.parts.finder.jumped !== null);
    await select("目的");
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await choose("マウス");
    assert.equal(await selected(), "マウス");
    assert.equal(await painted(), true);
    await key("Control+z");
    assert.equal(await selected(), "目的");
    assert.equal(await painted(), false);
    // The jump was a step of its own; the next undo takes back the collapse all
    assert.deepEqual(await outlineFolded(), ["仕様", "操作", "今後"]);
    await key("Control+z");
    assert.deepEqual(await outlineFolded(), []);
    assert.deepEqual(await mapFolded(), []);
  });

  await step("Outline folds: a fold in the outline folds that node on the map, moves the selection out of it, shows it and is remembered", async () => {
    await select("ドラッグで移動");
    const savesBefore = await saves();
    await toggleInOutline("操作");
    assert.deepEqual(await outlineFolded(), ["操作"]);
    assert.deepEqual(await mapFolded(), ["操作"]);
    assert.equal(await selected(), "操作");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), savesBefore);
    await page.waitForTimeout(1200);
    assert.deepEqual(await page.evaluate(() => window.h.plugin.store.data.folds[window.h.view.file.path]), ["操作"]);
    // Unfolding: the headings under it keep their own folds
    await toggleInOutline("操作");
    assert.deepEqual(await outlineFolded(), []);
    assert.deepEqual(await mapFolded(), []);
    // The outline's "Collapse all" and "Expand all"
    await page.evaluate(() => window.h.outline.setAll(true));
    assert.deepEqual(await outlineFolded(), ["仕様", "操作", "今後"]);
    assert.deepEqual(await mapFolded(), ["仕様", "操作", "今後"]);
    await page.evaluate(() => window.h.outline.setAll(false));
    assert.deepEqual(await outlineFolded(), []);
    assert.deepEqual(await mapFolded(), []);
  });

  await step("Outline folds: an input in progress is committed before a fold from the outline", async () => {
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("?");
    assert.equal(await editing(), 1);
    await toggleInOutline("仕様");
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    assert.equal(await editing(), 0);
    assert.deepEqual(await mapFolded(), ["仕様"]);
    assert.ok((await text()).includes("- F2: 編集?"));
    // The fold and the commit are two steps. The outline follows the undo of the fold
    await key("Control+z");
    assert.deepEqual(await outlineFolded(), []);
    assert.deepEqual(await mapFolded(), []);
    assert.ok((await text()).includes("- F2: 編集?"));
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    assert.deepEqual(await mapFolded(), []);
  });

  await step("Outline folds: after the outline rebuilds its list it follows the map; a note opened with remembered folds folds the outline", async () => {
    await select("操作");
    await key(" ");
    assert.deepEqual(await outlineFolded(), ["操作"]);
    await cacheChanged();
    assert.deepEqual(await outlineFolded(), ["操作"]);
    assert.deepEqual(await mapFolded(), ["操作"]);
    // A list built anew (another outline, a restart) knows no folds: the map decides
    await page.evaluate(() => {
      window.h.outline.items = [];
      window.h.outline.rebuild();
      window.h.state.cacheHandlers.changed(window.h.view.file);
    });
    assert.deepEqual(await outlineFolded(), ["操作"]);
    await page.waitForTimeout(1200);
    await load(SAMPLE);
    assert.deepEqual(await mapFolded(), ["操作"]);
    assert.deepEqual(await outlineFolded(), ["操作"]);
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
  });

  await step("Outline folds: nothing is folded while the outline does not list the headings of the map", async () => {
    // A heading added on the map is not in the outline until the file is saved and read again
    await select("目的");
    await key("Enter");
    await page.keyboard.type("新しい見出し");
    await key("Enter");
    const set = await page.evaluate(() => window.h.outline.foldsSet);
    await select("操作");
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
    // A fold in the outline waits too
    await toggleInOutline("仕様");
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    assert.deepEqual(await mapFolded(), ["操作"]);
    assert.equal(await page.evaluate(() => window.h.outline.foldsSet), set);
    // Saved: the outline lists the new heading, and both changes are carried over
    await cacheChanged();
    assert.deepEqual(await outlineFolded(), ["仕様", "操作"]);
    assert.deepEqual(await mapFolded(), ["仕様", "操作"]);
    // The fold from the outline, the fold on the map and the heading: three steps
    await key("Control+z");
    assert.deepEqual(await mapFolded(), ["操作"]);
    await key("Control+z");
    assert.deepEqual(await mapFolded(), []);
    assert.notEqual(await text(), SAMPLE);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await cacheChanged();
    await page.evaluate(() => window.h.view.canvas.expandAll());
    assert.deepEqual(await outlineFolded(), []);
  });

  await step("Outline folds: an outline of another file, another pane in front, and a presentation are left alone", async () => {
    await page.evaluate(() => (window.h.outline.file = { path: "other.md" }));
    await select("仕様");
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
    await toggleInOutline("操作");
    assert.deepEqual(await outlineFolded(), ["操作"]);
    assert.deepEqual(await mapFolded(), ["仕様"]);
    // Back on this file (Obsidian builds new items for a file it comes to): the map decides
    await page.evaluate(() => {
      window.h.outline.file = window.h.view.file;
      window.h.outline.items = [];
      window.h.outline.rebuild();
      window.h.fire("layout-change");
    });
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    // Another pane in front: a fold there is not carried to the map, now or when the map comes back
    await page.evaluate(() => {
      const { app } = window.h;
      app.workspace.keptRecent = app.workspace.getMostRecentLeaf;
      app.workspace.getMostRecentLeaf = () => ({});
      window.h.fire("active-leaf-change");
    });
    await page.waitForTimeout(300);
    await toggleInOutline("操作");
    assert.deepEqual(await outlineFolded(), ["仕様", "操作"]);
    assert.deepEqual(await mapFolded(), ["仕様"]);
    await page.evaluate(() => {
      const { app } = window.h;
      app.workspace.getMostRecentLeaf = app.workspace.keptRecent;
      window.h.fire("active-leaf-change");
    });
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    assert.deepEqual(await mapFolded(), ["仕様"]);
    // During a presentation the map does not change, and the outline goes back to it
    await page.evaluate(() => window.h.view.setPresenting(true));
    await settle();
    await toggleInOutline("操作");
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    assert.deepEqual(await mapFolded(), ["仕様"]);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await settle();
    await select("仕様");
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
  });

  await step("Outline folds: an outline whose items are of another shape is left alone without an error", async () => {
    await page.evaluate(() => {
      for (const item of window.h.outline.items) {
        item.kept = item.setCollapsed;
        item.setCollapsed = undefined;
      }
    });
    await select("仕様");
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
    assert.deepEqual(await mapFolded(), ["仕様"]);
    await page.evaluate(() => {
      for (const item of window.h.outline.items) item.setCollapsed = item.kept;
      window.h.outline.tree = {};
    });
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
    await page.evaluate(() => window.h.outline.rebuild());
    await key(" ");
    assert.deepEqual(await outlineFolded(), ["仕様"]);
    await key(" ");
    assert.deepEqual(await outlineFolded(), []);
  });
};
