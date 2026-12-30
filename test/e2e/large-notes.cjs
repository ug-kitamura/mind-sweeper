// The view after "Expand all" and "Collapse all", and a note with more than 1000 nodes (its first opening, and responsiveness).
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, text, settle, box, select, selected, key, fitInfo, assertFitted, saves }) => {
  // ---------- View after expand all and collapse all ----------
  /** Where the root sits in the pane: its left edge and the height of its center. */
  const rootSpot = () =>
    page.evaluate(() => {
      const view = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const r = document.querySelector(".mind-sweeper-node").getBoundingClientRect();
      return { left: r.left - view.left, middle: (r.top + r.bottom) / 2 - view.top };
    });
  const longSettle = () => page.waitForTimeout(450);

  await open("?big=120");
  await step("A tall note opened for the first time is centered across, with the root at the middle height", async () => {
    // At 50% this map is narrower than the pane and a little taller
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 0.5) < 0.001, "倍率: " + f.scale);
    assert.ok(f.bottom - f.top > f.vh - 64 && f.right - f.left < f.vw - 64, "縦だけ入らない: " + JSON.stringify(f));
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2, "横は中央: " + JSON.stringify(f));
    assert.ok(Math.abs((await rootSpot()).middle - f.vh / 2) < 2, "ルートは中央の高さ");
  });

  await step("Every node is contained for layout and style, and not for paint or size", async () => {
    const found = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll(".mind-sweeper-node")];
      const values = new Set(nodes.map((el) => getComputedStyle(el).contain));
      const parent = document.querySelector(".mind-sweeper-node.has-children");
      const mark = parent.querySelector(".mind-sweeper-fold").getBoundingClientRect();
      return { count: nodes.length, values: [...values], markRight: mark.right, nodeRight: parent.getBoundingClientRect().right };
    });
    assert.ok(found.count > 10, "ノードの数: " + found.count);
    assert.equal(found.values.length, 1, JSON.stringify(found.values));
    const parts = found.values[0].split(" ");
    assert.ok(parts.includes("layout") && parts.includes("style"), found.values[0]);
    assert.ok(!parts.includes("paint") && !parts.includes("size") && !parts.includes("strict") && !parts.includes("content"), found.values[0]);
    // The fold mark still reaches outside the node's box
    assert.ok(found.markRight > found.nodeRight, JSON.stringify(found));
  });

  await step("Expand all fits the whole map the same way as fit to view", async () => {
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const expanded = await fitInfo();
    assertFitted(expanded, "すべて展開");
    assert.ok(expanded.scale < 0.5, "50% より小さくして全体を入れる: " + expanded.scale);
    // 'Fit to view' changes nothing after that
    await page.getByRole("button", { name: "全体を表示" }).click();
    await longSettle();
    const fitted = await fitInfo();
    for (const k of ["left", "right", "top", "bottom", "scale"]) {
      assert.ok(Math.abs(expanded[k] - fitted[k]) < 0.5, k + ": " + JSON.stringify([expanded, fitted]));
    }
  });

  await step("After expand all, the map is fitted again when a node grows a moment later, and not after the user moves the view", async () => {
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    // A node becomes much wider right after (as when a thumbnail loads)
    const widen = (width) =>
      page.evaluate((w) => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].at(-1);
        el.style.width = w;
        el.style.maxWidth = w ? "none" : "";
        window.h.view.canvas.parts.layout.schedule();
      }, width);
    await widen("2400px");
    await longSettle();
    assertFitted(await fitInfo(), "あとから大きくなったノード");
    await widen("");
    await longSettle();
    assertFitted(await fitInfo(), "元に戻したあと");
    // Once the user scrolls, a later layout leaves the view alone
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 120);
    const moved = await rootSpot();
    await widen("2400px");
    await longSettle();
    const after = await rootSpot();
    assert.ok(Math.abs(moved.left - after.left) < 1 && Math.abs(moved.middle - after.middle) < 1, "動かしたあとは合わせ直さない: " + JSON.stringify([moved, after]));
    await widen("");
    await longSettle();
    // Folding a branch right after does not fit the map again either
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    const spot = await rootSpot();
    const zoom = (await fitInfo()).scale;
    await select("章 1");
    await key("Space");
    await longSettle();
    assert.equal(await box("節 1-0"), null);
    const folded = await rootSpot();
    assert.ok(Math.abs((await fitInfo()).scale - zoom) < 0.001, "倍率は変わらない");
    assert.ok(Math.abs(spot.left - folded.left) < 1 && Math.abs(spot.middle - folded.middle) < 1, "畳んだあとは合わせ直さない: " + JSON.stringify([spot, folded]));
    await key("Space");
    await select("検討メモ");
    await longSettle();
  });

  await step("Expand all never shows a zoom fitted to the map as it was before unfolding", async () => {
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    // Record the zoom on every frame from the press
    const zooms = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const seen = [];
          const t0 = performance.now();
          const snap = () => {
            seen.push(new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
            if (performance.now() - t0 < 500) requestAnimationFrame(snap);
            else resolve(seen);
          };
          window.h.view.canvas.expandAll();
          requestAnimationFrame(snap);
        }),
    );
    const last = zooms.at(-1);
    const others = zooms.filter((z) => Math.abs(z - 1) > 0.001 && Math.abs(z - last) > 0.001);
    assert.deepEqual(others, [], "折りたたんだときの 100% と、合わせたあとの倍率だけが映る: " + JSON.stringify([...new Set(zooms)]));
  });

  await step("Collapse all shows what remains centered, not enlarged beyond 100%", async () => {
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 1) < 0.001, "倍率: " + f.scale);
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2 && Math.abs((f.top + f.bottom) / 2 - f.vh / 2) < 2, "中央: " + JSON.stringify(f));
  });

  await step("Expand all during a presentation fits the same way", async () => {
    await page.getByRole("button", { name: "プレゼンモードを開始" }).click();
    await longSettle();
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const f = await fitInfo();
    assertFitted(f, "プレゼン中のすべて展開");
    assert.ok(f.scale < 0.5, "倍率: " + f.scale);
    await key("Escape");
    await longSettle();
  });

  // ---------- Undo and redo of expand all and collapse all ----------
  await open("?big=120");
  /** Goes to the node written on that line of the note and centers it, as the outline does. */
  const goTo = async (line) => {
    const at = (await text()).split("\n").indexOf(line);
    assert.ok(at >= 0, line);
    await page.evaluate((n) => window.h.view.canvas.jumpToLine(n), at);
    await longSettle();
  };
  /** Zooms around the middle of the pane to about this zoom. */
  const zoomTo = async (to) => {
    const { vw, vh, scale } = await fitInfo();
    const left = await page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().x);
    const top = await page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().y);
    await page.mouse.move(left + vw / 2, top + vh / 2);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -Math.log(to / scale) / 0.0015);
    await page.keyboard.up("Control");
    await longSettle();
    assert.ok(Math.abs((await fitInfo()).scale - to) < 0.002, "倍率: " + (await fitInfo()).scale);
  };
  /** The nodes that can be seen: where each is on the screen; and the zoom. */
  const picture = () =>
    page.evaluate(() => {
      const nodes = {};
      for (const el of document.querySelectorAll(".mind-sweeper-node")) {
        const r = el.getBoundingClientRect();
        nodes[el.children[3].textContent] = [r.left, (r.top + r.bottom) / 2];
      }
      return { scale: new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a, nodes };
    });
  const samePlace = (a, b) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;
  const samePicture = (now, then, label) => {
    assert.deepEqual(Object.keys(now.nodes).sort(), Object.keys(then.nodes).sort(), label + ": the nodes shown");
    assert.ok(Math.abs(now.scale - then.scale) < 0.002, label + ": the zoom " + JSON.stringify([now.scale, then.scale]));
    const off = Object.keys(now.nodes).filter((t) => !samePlace(now.nodes[t], then.nodes[t]));
    assert.deepEqual(off, [], label + ": nodes at another place, like " + JSON.stringify([now.nodes[off[0]], then.nodes[off[0]]]));
  };
  /** From now on the rendered Markdown arrives this much later (ms). 0: as usual. */
  const renderAfter = (delay) =>
    page.evaluate((ms) => {
      const port = window.h.view.canvas.parts.markdown;
      port.fast ??= port.renderMarkdown;
      port.renderMarkdown = !ms
        ? port.fast
        : (markdown, el) => {
            // The text itself arrives late, so the nodes change size late
            const draft = document.createElement("div");
            const { done, dispose } = port.fast(markdown, draft);
            const late = done.then(() => new Promise((r) => setTimeout(r, ms))).then(() => el.replaceChildren(...draft.childNodes));
            return { done: late, dispose };
          };
    }, delay);
  /** The node is wholly inside the pane. */
  const inPane = async (title, label = "") => {
    const b = await box(title);
    const pane = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    assert.ok(b && b.x >= pane.left && b.y >= pane.top && b.x + b.w <= pane.right && b.y + b.h <= pane.bottom, label + " " + title + ": " + JSON.stringify([b, pane]));
  };
  /** Carries out a command and records every frame: the zoom, and where the nodes that are not hidden are. */
  const framesOf = async (command) =>
    page.evaluate(
      (name) =>
        new Promise((resolve) => {
          const seen = [];
          const t0 = performance.now();
          const snap = () => {
            const nodes = {};
            for (const el of document.querySelectorAll(".mind-sweeper-node")) {
              if (getComputedStyle(el).visibility === "hidden") continue;
              const r = el.getBoundingClientRect();
              nodes[el.children[3].textContent] = [r.left, (r.top + r.bottom) / 2];
            }
            seen.push({ scale: new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a, nodes });
            if (performance.now() - t0 < 600) requestAnimationFrame(snap);
            else resolve(seen);
          };
          window.h.view.canvas.run(name);
          requestAnimationFrame(snap);
        }),
      command,
    );
  /** Every frame shows either the picture from before or the one after: no other zoom, no node on its way, none at a wrong place. */
  const onlyTwoPictures = (frames, before, after, label) => {
    for (const [i, frame] of frames.entries()) {
      const from = [before, after].find((p) => Math.abs(p.scale - frame.scale) < 0.002);
      assert.ok(from, `${label}: frame ${i} has another zoom: ${frame.scale}`);
      const off = Object.keys(frame.nodes).filter((t) => !from.nodes[t] || !samePlace(from.nodes[t], frame.nodes[t]));
      assert.deepEqual(off, [], `${label}: frame ${i} shows nodes at a wrong place`);
    }
  };

  await step("Undo of expand all brings back the folds, the zoom and the position, and redo the fitted map; no save is asked", async () => {
    await goTo("## 節 0-1");
    await key("Space");
    await goTo("## 節 1-2");
    await key("Space");
    await zoomTo(1);
    const asked = await saves();
    const before = await picture();
    assert.ok(before.nodes["節 1-2"] && !before.nodes["文 1-2-0 の内容を少し長めに書いておく。"]);
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const expanded = await picture();
    assert.ok(expanded.scale < 0.5 && expanded.nodes["文 1-2-0 の内容を少し長めに書いておく。"]);
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    await longSettle();
    samePicture(await picture(), before, "undo");
    assert.equal(await selected(), "節 1-2");
    await key("Control+Shift+z");
    await longSettle();
    samePicture(await picture(), expanded, "redo");
    // The view is not fitted again after that, and the folds are the ones remembered for the note
    await key("Control+z");
    await longSettle();
    samePicture(await picture(), before, "undo again");
    assert.deepEqual(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), ["章 0\t節 0-1", "章 1\t節 1-2"]);
    assert.equal(await saves(), asked, "no save is asked");
  });

  await step("Undo of collapse all brings back the deep node, its selection and the zoom", async () => {
    await goTo("- 文 1-1-3 の内容を少し長めに書いておく。");
    await zoomTo(1.5);
    const before = await picture();
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    assert.equal(await selected(), "章 1");
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    await longSettle();
    samePicture(await picture(), before, "undo");
    assert.equal(await selected(), "文 1-1-3 の内容を少し長めに書いておく。");
  });

  await step("The view that was moved after the step comes back with redo", async () => {
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    await zoomTo(0.8);
    await page.mouse.wheel(0, 150);
    await longSettle();
    const moved = await picture();
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    await longSettle();
    assert.ok(Math.abs((await fitInfo()).scale - 1.5) < 0.002);
    await key("Control+Shift+z");
    await longSettle();
    samePicture(await picture(), moved, "redo");
    await key("Control+z");
    await longSettle();
  });

  /** A note with text, tables and code that are rendered a moment later. */
  const rich = Array.from({ length: 12 }, (_, i) => `# Part ${i}\n\n- **bold ${i}** and [a link](https://example.com/a-long-address) and \`code\`\n  - ==mark== ${i}\n\n| a | b |\n| --- | --- |\n| ${i} | **x** |\n\n`).join("");
  await step("Undo and redo of expand all and collapse all show no zoom or place in between, also with text, tables and code that are rendered a moment later", async () => {
    const plain = await text();
    // [the note, the command]. Before "Expand all" everything is folded or a few nodes are; before "Collapse all" the map is open
    for (const [note, command] of [[plain, "expandAll"], [plain, "collapseAll"], [rich, "expandAll"], [rich, "collapseAll"]]) {
      if (note !== (await text())) {
        await page.evaluate((v) => window.h.view.setViewData(v, true), note);
        await longSettle();
      }
      if (note === rich && command === "expandAll") {
        await goTo("# Part 5");
        await key("Space");
        await zoomTo(1.2);
      }
      const before = await picture();
      await page.evaluate((name) => window.h.view.canvas.run(name), command);
      await page.waitForTimeout(700);
      const after = await picture();
      const undone = await framesOf("undo");
      samePicture(await picture(), before, command + " undone");
      onlyTwoPictures(undone, after, before, command + " undone");
      const redone = await framesOf("redo");
      samePicture(await picture(), after, command + " redone");
      onlyTwoPictures(redone, before, after, command + " redone");
      await framesOf("undo");
    }
    await open("?big=120");
    // Something to unfold for the steps below
    for (const line of ["## 節 0-1", "## 節 1-2"]) {
      await goTo(line);
      await key("Space");
    }
    await goTo("- 文 1-1-3 の内容を少し長めに書いておく。");
    await zoomTo(1.5);
  });

  await step("Undo right after expand all, before it is on the screen, and the same commands pressed quickly one after the other", async () => {
    const before = await picture();
    const quick = async (...names) => {
      await page.evaluate((list) => list.forEach((name) => window.h.view.canvas.run(name)), names);
      await page.waitForTimeout(700);
      return picture();
    };
    samePicture(await quick("expandAll", "undo"), before, "expand all, undo");
    samePicture(await quick("collapseAll", "undo"), before, "collapse all, undo");
    const collapsed = await quick("collapseAll");
    samePicture(await quick("undo", "redo"), collapsed, "undo, redo");
    samePicture(await quick("undo", "redo", "undo"), before, "undo, redo, undo");
    // A new press right after the undo decides the view
    await quick("collapseAll");
    await quick("undo", "expandAll");
    assertFitted(await fitInfo(), "undo, expand all");
    samePicture(await quick("undo"), before, "and the undo of that");
    // The same with "Collapse all", which is fitted once: nothing would correct a wrong view later
    await quick("expandAll");
    await quick("undo", "collapseAll");
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 1) < 0.001 && Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2, "undo, collapse all: " + JSON.stringify(f));
    samePicture(await quick("undo"), before, "and the undo of that");
    // An edit undone right after it keeps the zoom that is coming back, and its node is shown
    await key("Delete");
    await quick("collapseAll");
    await quick("undo", "undo");
    assert.ok(Math.abs((await fitInfo()).scale - 1.5) < 0.002, "undo, undo of an edit: " + (await fitInfo()).scale);
    assert.equal(await selected(), "文 1-1-3 の内容を少し長めに書いておく。");
    await inPane("文 1-1-3 の内容を少し長めに書いておく。");
  });

  await step("Undo of a step whose view is not known fits the map like a first opening, with the selected node in view", async () => {
    const node = "文 1-1-3 の内容を少し長めに書いておく。";
    // "Collapse all" while the fit of "Expand all" is still waiting: there is no view to remember
    await page.evaluate(() => ["expandAll", "collapseAll"].forEach((name) => window.h.view.canvas.run(name)));
    await page.waitForTimeout(700);
    await zoomTo(2);
    await page.mouse.wheel(0, 2500);
    await longSettle();
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    await longSettle();
    assert.equal(await selected(), node);
    // This map does not fit at 50%, the smallest zoom of a first opening
    assert.ok(Math.abs((await fitInfo()).scale - 0.5) < 0.001, "倍率: " + (await fitInfo()).scale);
    await inPane(node);
    await key("Control+z");
    await longSettle();
  });

  await step("Several selected nodes are shown as selected again after the undo of collapse all", async () => {
    const chosen = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")].map((n) => n.children[3].textContent).sort());
    await goTo("- 文 1-1-3 の内容を少し長めに書いておく。");
    await page.evaluate(() => window.h.view.canvas.focus());
    await page.keyboard.press("Shift+ArrowDown");
    await key("Shift+ArrowDown");
    const several = await chosen();
    assert.equal(several.length, 3, JSON.stringify(several));
    await page.evaluate(() => window.h.view.canvas.run("collapseAll"));
    await longSettle();
    assert.deepEqual(await chosen(), ["章 1"]);
    await key("Control+z");
    await longSettle();
    assert.deepEqual(await chosen(), several);
    await key("Escape");
  });

  await step("Undo pressed while a note is still being loaded leaves the note's remembered view alone", async () => {
    const node = "文 1-1-3 の内容を少し長めに書いておく。";
    /** Leaves the note at 130%, opens it again and presses "Undo" before the first layout. */
    const undoWhileLoading = async () => {
      await zoomTo(1.3);
      await page.waitForTimeout(600);
      await page.evaluate(async () => {
        const { view } = window.h;
        const note = view.getViewData();
        await view.onUnloadFile(view.file);
        view.setViewData(note, true);
        view.canvas.run("undo");
      });
      await page.waitForTimeout(700);
      assert.ok(Math.abs((await fitInfo()).scale - 1.3) < 0.002, "倍率: " + (await fitInfo()).scale);
      assert.ok(await box(node));
    };
    // An edit
    await goTo("- " + node);
    await key("Delete");
    await undoWhileLoading();
    // A step of folds alone whose view is not known
    await page.evaluate(() => ["expandAll", "collapseAll"].forEach((name) => window.h.view.canvas.run(name)));
    await longSettle();
    await undoWhileLoading();
    await page.evaluate(() => window.h.view.canvas.run("undo"));
    await longSettle();
  });

  await step("Undo of collapse all after the file was renamed brings back the folds and keeps the new name", async () => {
    const rename = (path) => page.evaluate((p) => window.h.app.fileManager.renameFile(window.h.view.file, p), path);
    const rootName = () => page.evaluate(() => document.querySelector(".mind-sweeper-node").children[3].textContent);
    await page.evaluate(() => window.h.view.canvas.run("collapseAll"));
    await longSettle();
    await rename("新しい名前.md");
    await settle();
    assert.equal(await rootName(), "新しい名前");
    await page.evaluate(() => window.h.view.canvas.run("undo"));
    await longSettle();
    assert.ok(await box("節 1-1"));
    assert.equal(await rootName(), "新しい名前");
    await rename("検討メモ.md");
    await settle();
  });

  await step("A node centered by a jump just before the undo does not take the view", async () => {
    await goTo("## 節 1-2");
    await page.evaluate(() => window.h.view.canvas.run("fit"));
    await longSettle();
    const before = await picture();
    await page.evaluate(() => window.h.view.canvas.run("expandAll"));
    await longSettle();
    await zoomTo(1);
    const line = (await text()).split("\n").indexOf("## 節 1-2");
    await page.evaluate((n) => {
      window.h.view.canvas.jumpToLine(n);
    }, line);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.h.view.canvas.run("undo"));
    await page.waitForTimeout(700);
    samePicture(await picture(), before, "undo");
  });

  await step("Undo of an edit keeps the zoom and brings the node back into view, as before", async () => {
    await goTo("## 節 0-3");
    await zoomTo(1);
    await key("Delete");
    await goTo("## 節 1-3");
    await key("Control+z");
    await longSettle();
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 1) < 0.002);
    assert.equal(await selected(), "節 0-3");
    const b = await box("節 0-3");
    assert.ok(b.x > 0 && b.y > 0 && b.x < f.vw && b.y < 820, JSON.stringify(b));
  });

  await step("Undo and redo before the unfolded nodes are placed (slow rendering) do not leave the unfolded map at the old zoom", async () => {
    await page.evaluate((v) => {
      delete window.h.plugin.data.folds["検討メモ.md"];
      window.h.view.setViewData(v, true);
    }, rich);
    await longSettle();
    await goTo("# Part 5");
    await key("Space");
    await zoomTo(1.2);
    const before = await picture();
    await renderAfter(200);
    const quickly = async (...names) => {
      await page.evaluate(async (list) => {
        for (const name of list) {
          window.h.view.canvas.run(name);
          await new Promise((r) => setTimeout(r, 30));
        }
      }, names);
      await page.waitForTimeout(900);
    };
    await quickly("expandAll", "undo", "redo");
    const f = await fitInfo();
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1 + 12 * 4, "everything is unfolded");
    // Like a note opened for the first time
    assertFitted(f, "undo, redo");
    assert.ok(f.scale < 1, "倍率: " + f.scale);
    assert.equal(await selected(), "Part 5");
    await inPane("Part 5");
    // The view from before "Expand all" is still in its record
    await quickly("undo");
    samePicture(await picture(), before, "undo");
    await renderAfter(0);
  });

  await step("Undo when the view is not known, on a long note with tables and code: the selected node far down is in view once they are drawn", async () => {
    const long = (block) => Array.from({ length: 30 }, (_, i) => `# Part ${i}\n\n- item ${i}\n  - other ${i}\n\n${block}\n\n`).join("");
    const table = long("| a | b |\n| --- | --- |\n| x | x |\n| y | z |\n| y | z |");
    const code = long("```js\nconst a = 1;\nconst b = 2;\nconst c = 3;\n```");
    /** Two ways to press "Collapse all" without a view to remember. */
    const presses = {
      "during a presentation": async () => {
        await page.evaluate(() => window.h.view.setPresenting(true));
        await longSettle();
        await page.evaluate(() => window.h.view.canvas.run("collapseAll"));
        await longSettle();
        await page.evaluate(() => window.h.view.setPresenting(false));
        await longSettle();
      },
      "while a fit is waiting": async () => {
        await page.evaluate(() => ["expandAll", "collapseAll"].forEach((name) => window.h.view.canvas.run(name)));
        await longSettle();
      },
    };
    for (const [kind, note, line, node] of [["table", table, "# Part 20", "Part 20"], ["code", code, "  - other 28", "other 28"]]) {
      for (const [when, press] of Object.entries(presses)) {
        for (const delay of [0, 150]) {
          const label = [kind, when, delay, node].join(", ");
          await page.evaluate((v) => {
            delete window.h.plugin.data.folds["検討メモ.md"];
            delete window.h.plugin.data.views["検討メモ.md"];
            window.h.view.setViewData(v, true);
            window.h.view.canvas.focus();
          }, note);
          await longSettle();
          await goTo(line);
          await zoomTo(1);
          // A folded branch, so that "Expand all" is a step too
          await page.evaluate(() => {
            const { canvas } = window.h.view;
            let root = canvas.selected;
            while (root.parent) root = root.parent;
            canvas.run("toggleFold", root.children[0]);
          });
          await longSettle();
          await press();
          await renderAfter(delay);
          await page.evaluate(() => window.h.view.canvas.run("undo"));
          await page.waitForTimeout(delay + 500);
          await renderAfter(0);
          assert.equal(await selected(), node, label);
          const { scale } = await fitInfo();
          assert.ok(scale >= 0.499 && scale <= 1.001, label + " 倍率: " + scale);
          await inPane(node, label);
        }
      }
    }
  });

  await step("A view handed back while the pane is hidden is not given to the next note", async () => {
    await zoomTo(1.5);
    await page.evaluate(() => window.h.view.canvas.run("collapseAll"));
    await longSettle();
    await page.evaluate(async () => {
      const { view } = window.h;
      const pane = view.canvas.root;
      pane.style.display = "none";
      view.canvas.run("undo");
      await new Promise((r) => setTimeout(r, 100));
      const home = view.file;
      await view.onUnloadFile(home);
      view.file = { ...home, path: "別のノート.md", basename: "別のノート" };
      view.setViewData("# ほかの話\n\n- あれこれ\n", true);
      await new Promise((r) => setTimeout(r, 100));
      pane.style.display = "";
      window.h.home = home;
    });
    await page.waitForTimeout(700);
    const f = await fitInfo();
    assert.equal(await selected(), "別のノート");
    assert.ok(Math.abs(f.scale - 1) < 0.001 && Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2, "初めて開いたとき: " + JSON.stringify(f));
    await page.evaluate(async () => {
      const { view, home } = window.h;
      await view.onUnloadFile(view.file);
      view.file = home;
    });
  });

  await step("Collapse all during a presentation: undo does nothing there, and brings the folds back after it", async () => {
    await page.evaluate(() => {
      window.h.view.setViewData("# A\n\n<!-- memo -->\n\n- a1\n  - a2\n\n# B\n\n- b1\n", true);
      window.h.view.canvas.focus();
    });
    await longSettle();
    await select("A");
    await key("Space");
    await select("b1");
    await page.getByRole("button", { name: "プレゼンモードを開始" }).click();
    await longSettle();
    // A zoom that the normal pane does not have, before or after the presentation
    await zoomTo(1.1);
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await longSettle();
    const collapsed = await picture();
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    await longSettle();
    samePicture(await picture(), collapsed, "nothing in the presentation");
    await key("Escape");
    await longSettle();
    assert.equal(await box("b1"), null);
    await key("Control+z");
    await longSettle();
    assert.ok(await box("b1"));
    // Neither the zoom of the presentation (110%) nor the one after it (250%): fitted like a first opening, never above 100%
    const f = await fitInfo();
    assert.ok(Math.abs(f.scale - 1) < 0.001, "倍率: " + f.scale);
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2 && Math.abs((f.top + f.bottom) / 2 - f.vh / 2) < 2, "中央: " + JSON.stringify(f));
    await inPane("b1");
    assert.equal(await box("a1"), null);
    assert.equal(await selected(), "b1");
    await select("A");
    await key("Space");
    assert.ok(await box("a1"));
    assert.ok(await box("<!-- memo -->"), "the comment is shown");
  });

  await open("?big=300");
  await step("A map that does not fit even at 20% is centered in the direction that fits", async () => {
    // Too tall, narrow enough: centered across, the root at the middle height
    await page.getByRole("button", { name: "全体を表示" }).click();
    await longSettle();
    const tall = await fitInfo();
    assert.ok(Math.abs(tall.scale - 0.2) < 0.001, "倍率: " + tall.scale);
    assert.ok(tall.bottom - tall.top > tall.vh - 64 && tall.right - tall.left < tall.vw - 64, "縦だけ入らない: " + JSON.stringify(tall));
    assert.ok(Math.abs((tall.left + tall.right) / 2 - tall.vw / 2) < 2, "横は中央: " + JSON.stringify(tall));
    assert.ok(Math.abs((await rootSpot()).middle - tall.vh / 2) < 2, "ルートは中央の高さ");
    // 'Expand all' ends at the same place
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const expanded = await fitInfo();
    assert.ok(Math.abs(expanded.left - tall.left) < 0.5 && Math.abs(expanded.top - tall.top) < 0.5 && Math.abs(expanded.scale - 0.2) < 0.001, JSON.stringify([tall, expanded]));
    // Too wide and too tall: the root at the middle of the left edge
    const size = page.viewportSize();
    await page.setViewportSize({ width: 180, height: 420 });
    await longSettle();
    await page.evaluate(() => window.h.view.canvas.fit());
    await longSettle();
    const both = await fitInfo();
    assert.ok(Math.abs(both.scale - 0.2) < 0.001, "倍率: " + both.scale);
    assert.ok(both.right - both.left > both.vw - 64 && both.bottom - both.top > both.vh - 64, "縦も横も入らない: " + JSON.stringify(both));
    const spot = await rootSpot();
    assert.ok(Math.abs(spot.left - 32) < 1 && Math.abs(spot.middle - both.vh / 2) < 2, "ルートは左端の中央: " + JSON.stringify([spot, both]));
    await page.setViewportSize(size);
    await longSettle();
  });

  // ---------- Large notes ----------
  await open("?big=1300");
  const shown = () => page.locator(".mind-sweeper-node").count();
  const storedFolds = () => page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]);
  const reopen = () => page.evaluate(() => window.h.view.setViewData(window.h.view.getViewData(), true));
  await step("A note with more than 1000 nodes opened for the first time shows two levels, says so, and is fitted", async () => {
    // 21 chapters, each with 4 sections, plus the root
    assert.equal(await shown(), 1 + 21 + 21 * 4);
    assert.ok(await box("節 0-0"), "2 階層目は見える");
    assert.equal(await box("文 0-0-0 の内容を少し長めに書いておく。"), null, "3 階層目は畳まれている");
    // The message is shown while the note is loaded, before the harness starts recording messages, so read the screen
    assert.ok((await page.locator(".mind-sweeper-toast").allTextContents()).some((m) => m.includes("2 階層目まで")), "右下の知らせ");
    const f = await fitInfo();
    assert.ok(f.scale >= 0.5 && f.scale <= 1, "初めて開いたときの倍率: " + f.scale);
    // What is folded is remembered right away
    assert.ok((await storedFolds()).length > 21 * 4 - 1, "畳みの覚え");
  });

  await step("Unfolding one branch of it shows one more level only", async () => {
    // The section is above the pane at this zoom, so go to its line as the outline does
    await page.evaluate(() => window.h.view.canvas.jumpToLine(2));
    await settle();
    assert.equal(await selected(), "節 0-0");
    await page.keyboard.press("ArrowRight");
    await settle();
    assert.ok(await box("文 0-0-0 の内容を少し長めに書いておく。"));
    assert.equal(await box("補足 0-0-0"), null, "その下はまだ畳まれている");
    assert.equal(await shown(), 1 + 21 + 21 * 4 + 6);
  });

  await step("Reopened, it is as it was left, and no message is shown again", async () => {
    await page.evaluate(() => (window.h.log.toasts.length = 0));
    await reopen();
    await longSettle();
    assert.equal(await shown(), 1 + 21 + 21 * 4 + 6);
    assert.deepEqual(await page.evaluate(() => window.h.log.toasts), []);
  });

  await step("After expand all, the empty list of folds is remembered and the note reopens fully unfolded", async () => {
    await page.getByRole("button", { name: "すべて展開" }).click();
    await longSettle();
    const all = await shown();
    assert.ok(all > 1000, "ノード数: " + all);
    assert.deepEqual(await storedFolds(), []);
    await reopen();
    await longSettle();
    assert.equal(await shown(), all);
    assert.deepEqual(await page.evaluate(() => window.h.log.toasts), []);
  });

  await step("Even in a note with more than 1000 nodes, keys respond at once", async () => {
    const count = await page.locator(".mind-sweeper-node").count();
    assert.ok(count > 1000, "ノード数: " + count);
    const big = await text();
    // "章 0" is above the pane at this zoom, so a click would miss it and the keys would do nothing
    await page.evaluate(() => {
      window.h.view.canvas.jumpToLine(0);
      window.h.view.canvas.focus();
    });
    await longSettle();
    await page.keyboard.press("ArrowRight");
    const time = async (fn) => {
      const t0 = Date.now();
      await fn();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      return Date.now() - t0;
    };
    const move = await time(() => page.keyboard.press("ArrowDown"));
    const add = await time(async () => {
      await page.keyboard.press("Enter");
      await page.keyboard.type("足した");
      await page.keyboard.press("Enter");
    });
    const shift = await time(() => page.keyboard.press("Control+ArrowUp"));
    console.log(`  ${count} nodes: move ${move}ms, add ${add}ms, reorder ${shift}ms`);
    assert.ok((await text()).includes("足した"));
    assert.ok(move < 300, "移動が遅い: " + move);
    assert.ok(add < 1500, "追加が遅い: " + add);
    assert.ok(shift < 1000, "並べ替えが遅い: " + shift);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await settle();
    assert.equal(await text(), big);
    // One node folded, and that fold undone and redone
    await page.evaluate(() => {
      window.h.view.canvas.jumpToLine(0);
      window.h.view.canvas.focus();
    });
    await longSettle();
    assert.equal(await selected(), "章 0");
    // The nodes that go are removed a moment later
    const fold = await time(() => page.keyboard.press("Space"));
    await longSettle();
    assert.ok((await page.locator(".mind-sweeper-node").count()) < count);
    const undo = await time(() => page.keyboard.press("Control+z"));
    await longSettle();
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    const redo = await time(() => page.keyboard.press("Control+Shift+z"));
    console.log(`  ${count} nodes: fold ${fold}ms, undo of it ${undo}ms, redo ${redo}ms`);
    for (const ms of [fold, undo, redo]) assert.ok(ms < 1000, "a fold is slow: " + ms);
    await page.keyboard.press("Control+z");
    await settle();
  });
};
