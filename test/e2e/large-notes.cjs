// The view after "Expand all" and "Collapse all", and a note with more than 1000 nodes (its first opening, and responsiveness).
const assert = require("node:assert/strict");

module.exports = async ({ step, page, open, text, settle, box, click, select, selected, key, fitInfo, assertFitted, field, bigNote, drawnOn, restyled, alsoOne, errors, saves }) => {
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

  // ---------- Only what is near the pane is drawn on a large map ----------
  await open("?big=2400");
  let d = await drawnOn(page);
  const wheel = async (dx, dy, times) => {
    for (let i = 0; i < times; i++) {
      await page.mouse.wheel(dx, dy);
      await page.waitForTimeout(16);
    }
  };
  /** Loads a note as a file opened for the first time, fully unfolded at 100%. */
  const load = async (note) => {
    await page.evaluate((v) => window.h.view.setViewData(v, true), note);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    d = await drawnOn(page);
    await d.unfold();
  };

  await step("Large map: after expand all at 100% every node and branch that touches the pane is drawn, and most of the others are not", async () => {
    await d.unfold();
    const c = await d.count();
    assert.ok(c.shown > 2000 && c.drawn > 20 && c.drawn < c.shown / 10, JSON.stringify(c));
    assert.ok(c.lines === c.shown - 1 && c.drawnLines >= 20 && c.drawnLines < c.lines / 10, JSON.stringify(c));
    assert.deepEqual(await d.holes(), []);
    // Far away: the element is there with its text, without a box
    const far = await page.evaluate(() => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent === "補足 0-0-0");
      return { outside: el.classList.contains("is-outside"), display: getComputedStyle(el).display, width: el.getBoundingClientRect().width };
    });
    assert.deepEqual(far, { outside: true, display: "none", width: 0 });
  });

  await step("Large map: panning by the wheel and by dragging the background shows no hole on any frame", async () => {
    await page.mouse.move(700, 420);
    const before = await d.places();
    // Steps smaller and larger than the pane
    const byWheel = await d.watch(async () => {
      await wheel(0, 90, 15);
      await wheel(0, -700, 8);
      await wheel(0, 1300, 6);
      await wheel(-120, 0, 10);
      await wheel(120, 60, 10);
    });
    assert.ok(byWheel.frames > 30, "frames: " + byWheel.frames);
    assert.deepEqual(byWheel.holes, []);
    assert.notDeepEqual(Object.keys((await d.places()).written), Object.keys(before.written), "other nodes are drawn now");
    const free = await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root");
      for (let y = 700; y > 200; y -= 10) for (let x = 60; x < 1100; x += 10) if (document.elementFromPoint(x, y) === root) return [x, y];
      return null;
    });
    assert.ok(free, "a free place on the background");
    const byDrag = await d.watch(async () => {
      await page.mouse.move(...free);
      await page.mouse.down();
      await page.mouse.move(free[0] + 300, 120, { steps: 20 });
      await page.mouse.move(free[0] - 40, 780, { steps: 12 });
      await page.mouse.up();
    });
    assert.ok(byDrag.frames > 5, "frames: " + byDrag.frames);
    assert.deepEqual(byDrag.holes, []);
    const c = await d.count();
    assert.ok(c.drawn < c.shown / 10, JSON.stringify(c));
  });

  await step("Large map: zooming out to the lowest zoom draws what comes into the pane, on every frame", async () => {
    const at100 = (await d.count()).drawn;
    await page.mouse.move(700, 420);
    await page.keyboard.down("Control");
    const seen = await d.watch(() => wheel(0, 120, 14));
    await page.keyboard.up("Control");
    assert.ok(Math.abs((await fitInfo()).scale - 0.2) < 0.001, "the lowest zoom");
    assert.deepEqual(seen.holes, []);
    assert.deepEqual(await d.holes(), []);
    assert.ok((await d.count()).drawn > at100 * 2, "more nodes are drawn");
  });

  await step("Large map: a pane that grows has no hole in the frame in which it grows", async () => {
    await d.unfold();
    const size = page.viewportSize();
    await page.setViewportSize({ width: 500, height: 400 });
    await settle();
    await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root");
      const seen = (window.grown = { width: 0, holes: null });
      // Observers run in the order they were made, right before the frame is painted: this one after the map's own
      const observer = new ResizeObserver(() => {
        if (root.clientWidth < 1000) return;
        Object.assign(seen, { width: root.clientWidth, holes: window.drawn.holes() });
        observer.disconnect();
      });
      observer.observe(root);
    });
    await page.setViewportSize(size);
    await settle();
    const grown = await page.evaluate(() => window.grown);
    assert.ok(grown.width > 1000, JSON.stringify(grown));
    assert.deepEqual(grown.holes, []);
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: the fit after expand all and after fit to view, and the place of every node, are the same as when everything is drawn", async () => {
    const run = async () => {
      await page.evaluate(() => window.h.view.canvas.collapseAll());
      await longSettle();
      await page.evaluate(() => window.h.view.canvas.expandAll());
      await page.waitForTimeout(1700);
      const expanded = await d.places();
      const drawn = (await d.count()).drawn;
      await page.evaluate(() => window.h.view.canvas.fit());
      await settle();
      return { expanded: [expanded.view, expanded.nodes], fitted: (await d.places()).view, drawn };
    };
    const some = await run();
    await page.evaluate(() => window.drawn.all(true));
    const all = await run();
    await page.evaluate(() => window.drawn.all(false));
    assert.ok(some.drawn < all.drawn && all.drawn > 2000, JSON.stringify([some.drawn, all.drawn]));
    assert.deepEqual(some.expanded, all.expanded);
    assert.equal(some.fitted, all.fitted);
    await d.unfold();
    await d.assertSameAsAllDrawn("100%");
  });

  await step("Large map: a jump from the search and from the outline goes to a node that was not drawn, centers it and draws what is around it", async () => {
    const target = "補足 2-1-3";
    assert.equal(await d.has(target), false);
    await page.evaluate(() => window.h.view.canvas.openSearch());
    await page.keyboard.type(target);
    await longSettle();
    assert.equal(await selected(), target);
    assert.equal(await d.has(target), true);
    const centeredOn = async (title) => {
      const [b, root] = [await box(title), await page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().toJSON())];
      assert.ok(Math.abs(b.x + b.w / 2 - root.x - root.width / 2) < 2 && Math.abs(b.y + b.h / 2 - root.y - root.height / 2) < 2, title + ": " + JSON.stringify(b));
    };
    await centeredOn(target);
    assert.ok(await page.evaluate(() => CSS.highlights.has("mind-sweeper-search")), "the color of the keyword");
    assert.deepEqual(await d.holes(), []);
    await page.keyboard.press("Escape");
    // The outline
    const heading = "節 30-2";
    assert.equal(await d.has(heading), false);
    await page.evaluate((h) => {
      const line = window.h.text().split("\n").indexOf("## " + h);
      window.h.view.canvas.jumpToLine(line);
    }, heading);
    await longSettle();
    assert.equal(await selected(), heading);
    await centeredOn(heading);
    assert.ok(await page.evaluate(() => CSS.highlights.has("mind-sweeper-jump")), "the color of the jump");
    assert.deepEqual(await d.holes(), []);
    const c = await d.count();
    assert.ok(c.drawn < c.shown / 10, JSON.stringify(c));
  });

  await step("Large map: the arrow keys go past the edge of the pane, and the selected node and its neighbors are drawn", async () => {
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(20);
      assert.deepEqual(await d.holes(), [], "after press " + (i + 1));
    }
    await settle();
    // 30 headings further on: 章 30 has four sections, and so has every other
    assert.equal(await selected(), "節 38-0");
    const [b, root] = [await box("節 38-0"), await page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().toJSON())];
    assert.ok(b.y >= root.top && b.y + b.h <= root.bottom && b.w > 0, JSON.stringify([b, root]));
    // At the very end of the map, and editing at once, before any layout: the field has the focus
    await page.evaluate(() => {
      window.h.view.canvas.run("selectRoot");
      window.h.view.canvas.run("selectLast");
      window.h.view.canvas.run("edit");
    });
    assert.equal((await field())?.focused, true, "a node that was not drawn a moment ago can be edited");
    await key("Escape");
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: the node being edited stays drawn and keeps its focus and text while the view is far away", async () => {
    const note = await text();
    await d.lookAt("補足 5-0-0");
    await select("補足 5-0-0");
    await key("F2");
    await page.keyboard.type("を書きかけ");
    await page.mouse.move(700, 420);
    await wheel(0, 900, 8);
    const away = await box("- 補足 5-0-0を書きかけ");
    assert.ok(away.y < -3000 && away.w > 0, "far above the pane, and drawn: " + JSON.stringify(away));
    assert.deepEqual([(await field()).text, (await field()).focused], ["- 補足 5-0-0を書きかけ", true]);
    await page.keyboard.type("た");
    await d.lookAt("補足 5-0-0");
    await settle();
    assert.deepEqual([(await field()).text, (await field()).focused], ["- 補足 5-0-0を書きかけた", true]);
    await key("Escape");
    assert.equal(await text(), note);
    assert.equal((await field()), null);
    // Not being edited, but selected: still drawn far away. Another selection lets it go
    await wheel(0, 900, 8);
    assert.equal(await d.has("補足 5-0-0"), true);
    await page.evaluate(() => window.h.view.canvas.run("selectRoot"));
    await settle();
    assert.equal(await d.has("補足 5-0-0"), false);
  });

  await step("Large map: a branch whose two nodes are both far outside is drawn where it crosses the pane", async () => {
    await d.lookAt("補足 38-0-0");
    await select("補足 38-0-0");
    // Between the root, which is at the middle height, and the first chapter, at the top
    await page.evaluate(() => {
      const [root, first] = [[...window.h.view.canvas.stage.pos.values()][0], window.drawn.at("章 0")];
      window.drawn.lookAt((root.x + root.w + first.x) / 2, (root.y + first.y) / 2);
    });
    await settle();
    const nodes = await page.evaluate(() => [document.querySelector(".mind-sweeper-root-node").classList.contains("is-outside"), window.drawn.has("章 0")]);
    assert.deepEqual(nodes, [true, false], "neither the root nor the chapter is drawn");
    assert.equal(await d.hasLine("章 0"), true);
    const line = await page.evaluate(() => {
      const id = window.drawn.node("章 0").id;
      return document.querySelector(`.mind-sweeper-edge[data-id="${id}"]`).getBoundingClientRect().toJSON();
    });
    assert.ok(line.top < 0 && line.bottom > 820 && line.left > 0 && line.right < 1400, JSON.stringify(line));
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: a link in a node that has the focus does not take the keys away when the view leaves it", async () => {
    await load(bigNote(1200, { "- 文 3-0-0 の内容を少し長めに書いておく。": "- 文 https://example.com/ へ" }));
    await d.lookAt("補足 3-0-0");
    assert.equal(await page.evaluate(() => (document.querySelector(".mind-sweeper-node a").focus(), document.activeElement.localName)), "a");
    await d.lookAt("補足 15-0-0");
    // Another node is selected without a click, which would focus the map again
    await page.evaluate(() => window.h.view.canvas.parts.commands.select(window.drawn.node("補足 15-0-0")));
    await wheel(0, 200, 4);
    await page.keyboard.press("ArrowDown");
    await settle();
    assert.equal(await selected(), "補足 15-0-1");
    await page.evaluate(() => window.h.view.canvas.focus());
  });

  await step("Large map: a change to nodes that are not drawn is placed with their new size, and they are not drawn afterwards", async () => {
    await load(bigNote(1200));
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const before = await d.places();
    // Another pane changes the note: longer texts, another level, a table, bold text
    const changed = bigNote(1200, {
      "- 文 0-0-0 の内容を少し長めに書いておく。": "- 文 0-0-0 " + "とても長い文に変わった。".repeat(12),
      "## 節 0-1": "### 節 0-1",
      "  - 補足 0-2-0": "  - **補足** 0-2-0 に `コード` と太字",
      "# 章 1": "| 表 | 値 |\n| --- | --- |\n| 一 | 1 |\n| 二 | 2 |\n\n# 章 1",
    });
    await page.evaluate((v) => window.h.view.setViewData(v, false), changed);
    await longSettle();
    assert.equal(await d.has("補足 0-2-1"), false);
    assert.ok((await d.count()).drawn < 150, JSON.stringify(await d.count()));
    assert.notDeepEqual((await d.places()).nodes, before.nodes);
    await d.assertSameAsAllDrawn("changed outside");
    // An undo far away: a node is made longer, and taken back while the view is elsewhere
    await d.lookAt("補足 0-3-0");
    await select("補足 0-3-0");
    await key("F2");
    await page.keyboard.type("に長く長く長く長く書き足した");
    await key("Enter");
    await d.assertSameAsAllDrawn("edited");
    await d.lookAt("補足 15-0-0");
    await key("Control+z");
    await longSettle();
    assert.equal(await text(), changed);
    await d.assertSameAsAllDrawn("undone");
  });

  await step("Large map: a setting, a style and a presentation that change the size of nodes reach the ones that are not drawn", async () => {
    await load(bigNote(1200, { "- 文 0-1-0 の内容を少し長めに書いておく。": "- 文 <!-- 本文の途中のコメント --> の続き" }));
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const wide = await d.places();
    const characters = (n) =>
      page.evaluate((n) => window.h.view.canvas.setOptions({ ...window.h.view.canvas.stage.options, nodeMaxChars: n }), n);
    await characters(10);
    await longSettle();
    const narrow = await d.places();
    assert.notDeepEqual(narrow.nodes, wide.nodes);
    await d.assertSameAsAllDrawn("10 characters per line");
    await characters(50);
    await longSettle();
    assert.deepEqual((await d.places()).nodes, wide.nodes);
    // A style that changes without a word from Obsidian (`css-change`): found when the nodes are drawn again
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.id = "snippet";
      style.textContent = ".mind-sweeper-node[data-level='2'] { padding-right: 60px }";
      document.head.append(style);
    });
    await d.lookAt("節 2-1");
    await longSettle();
    await d.lookAt("節 2-1");
    await longSettle();
    const seen = await page.evaluate(() => {
      const near = window.drawn.at("節 2-1");
      const el = [...document.querySelectorAll(".mind-sweeper-node:not(.is-outside)")].find((n) => n.children[3].textContent === "節 2-1");
      return { placed: near.w, real: el.offsetWidth };
    });
    assert.ok(Math.abs(seen.placed - seen.real) < 1, JSON.stringify(seen));
    assert.deepEqual(await d.holes(), []);
    await page.evaluate(() => document.getElementById("snippet").remove());
    await longSettle();
    // A presentation hides the comment inside a line
    await load(bigNote(1200, { "- 文 0-1-0 の内容を少し長めに書いておく。": "- 文 <!-- 本文の途中のコメント --> の続き" }));
    await d.lookAt("補足 15-0-0");
    const widthOf = () => page.evaluate(() => window.h.view.canvas.stage.pos.get(window.drawn.node("補足 0-1-0").parent.id).w);
    const withComment = await widthOf();
    await page.evaluate(() => window.h.view.canvas.setPresenting(true));
    await page.waitForTimeout(1700);
    assert.ok((await widthOf()) < withComment - 50, "without the comment: " + JSON.stringify([withComment, await widthOf()]));
    await d.assertSameAsAllDrawn("presenting");
    await page.evaluate(() => window.h.view.canvas.setPresenting(false));
    await page.waitForTimeout(1700);
    assert.equal(await widthOf(), withComment);
  });

  await step("Large map: after another theme every node is measured again, so panning moves the nodes by just the distance and fit to view uses the new bounds", async () => {
    await load(bigNote(1200));
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const before = await d.places();
    /** A larger font for the nodes, and what Obsidian says after a change of the theme or of the CSS snippets. */
    const theme = (size) =>
      page.evaluate((size) => {
        document.getElementById("theme")?.remove();
        const style = document.createElement("style");
        style.id = "theme";
        if (size) style.textContent = `.mind-sweeper-node { font-size: ${size}px !important }`;
        document.head.append(style);
        window.h.fire("css-change");
      }, size);
    await theme(21);
    await longSettle();
    assert.notDeepEqual((await d.places()).nodes, before.nodes);
    const c = await d.count();
    assert.ok(c.drawn < c.shown / 10, "only what is near the pane is drawn again: " + JSON.stringify(c));
    await d.assertSameAsAllDrawn("a larger font");
    // Towards the start of the note, where nothing has been drawn since. How far the nodes in the pane go at each step
    await d.lookAt("補足 15-0-0");
    await page.mouse.move(700, 420);
    const seen = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".mind-sweeper-node:not(.is-outside)")].map((el) => [el.dataset.id, el.getBoundingClientRect().y])));
    const steps = [];
    for (let i = 0; i < 12; i++) {
      const from = await seen();
      await page.mouse.wheel(0, -200);
      await page.waitForTimeout(120);
      const to = await seen();
      steps.push(...new Set(Object.keys(from).filter((id) => id in to).map((id) => Math.round(to[id] - from[id]))));
    }
    assert.deepEqual([...new Set(steps)], [200], "the map does not shift by itself: " + JSON.stringify(steps));
    assert.deepEqual(await d.holes(), []);
    await theme(0);
    await longSettle();
    assert.deepEqual((await d.places()).nodes, before.nodes);
    await page.evaluate(() => window.h.view.canvas.fit());
    const fitted = (await d.places()).view;
    await page.evaluate(() => window.drawn.all(true));
    await settle();
    await page.evaluate(() => window.h.view.canvas.fit());
    assert.equal((await d.places()).view, fitted);
    await page.evaluate(() => window.drawn.all(false));
    await page.evaluate(() => document.getElementById("theme").remove());
    await settle();
  });

  await step("Large map: a style change that Obsidian reports costs no measuring of the whole map when no size changed, and measures it all when one did, whatever ran before the report", async () => {
    await load(bigNote(1200));
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    await longSettle();
    /** What the reports of a style change make the map do: whether it was laid out again, how many nodes were read, the fewest that were hidden. */
    const report = (css = null, also = "") =>
      page.evaluate(async ([css, also]) => {
        const { stage, parts } = window.h.view.canvas;
        const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
        const read = new Set();
        const real = Element.prototype.getBoundingClientRect;
        const update = parts.drawn.update;
        let hidden = Infinity;
        const look = () => (hidden = Math.min(hidden, document.querySelectorAll(".mind-sweeper-node.is-outside").length));
        Element.prototype.getBoundingClientRect = function () {
          if (this.classList.contains("mind-sweeper-node")) read.add(this);
          return real.call(this);
        };
        parts.drawn.update = function (...args) {
          update.apply(this, args);
          look();
        };
        const pos = stage.pos;
        if (css !== null) {
          document.getElementById("theme")?.remove();
          document.head.append(Object.assign(document.createElement("style"), { id: "theme", textContent: css }));
        }
        // The page is drawn, and laid out, with the style before Obsidian says anything
        if (also === "seen before") for (let i = 0; i < 4; i++) await frame();
        read.clear();
        if (also === "layout") parts.layout.schedule();
        for (let i = 0; i < 20; i++) window.h.fire("css-change");
        for (let i = 0; i < 4; i++) await frame();
        look();
        Element.prototype.getBoundingClientRect = real;
        delete parts.drawn.update;
        return { laidOut: stage.pos !== pos, read: read.size, hidden };
      }, [css, also]);
    const { shown, drawn } = await d.count();
    assert.ok(drawn < shown / 10, JSON.stringify([shown, drawn]));
    const before = await d.places();
    // The sizes were measured at 100%. Read at another zoom they differ by a thousandth of a pixel, which is no change
    for (const zoom of [1, 0.73, 1.37, 1]) {
      await page.evaluate((zoom) => {
        const { viewport } = window.h.view.canvas.parts;
        viewport.pinch(700, 400, zoom / viewport.scale, 0, 0);
      }, zoom);
      await settle();
      const now = await d.count();
      const cost = await report();
      assert.deepEqual([cost.laidOut, cost.hidden], [false, now.shown - now.drawn], "zoom " + zoom);
      assert.ok(cost.read <= now.drawn, "zoom " + zoom + ": " + JSON.stringify([cost, now]));
    }
    // Only a color
    assert.equal((await report(".mind-sweeper-node { color: red }")).laidOut, false);
    assert.deepEqual((await d.places()).nodes, before.nodes);
    // Another size: with the report at once, with a layout already asked for in that frame, and after the drawn nodes were laid out with it
    for (const [size, also] of [[21, ""], [18, "layout"], [22, "seen before"]]) {
      const cost = await report(`.mind-sweeper-node { font-size: ${size}px !important }`, also);
      assert.deepEqual([cost.laidOut, cost.hidden], [true, 0], also);
      assert.ok(cost.read >= shown, also + ": " + JSON.stringify(cost));
      await longSettle();
      await d.assertSameAsAllDrawn(also || "at once");
      // And the next report is cheap again
      assert.equal((await report()).laidOut, false, also);
    }
    await page.evaluate(() => {
      document.getElementById("theme").remove();
      window.h.fire("css-change");
    });
    await longSettle();
  });

  await step("Large map: an export draws everything, gives the same picture as when everything is drawn, and hides the rest again", async () => {
    await d.unfold();
    await d.lookAt("補足 15-0-0");
    await select("補足 15-0-0");
    const before = await d.count();
    const picture = () =>
      page.evaluate(async () => {
        const canvas = window.h.view.canvas;
        const { world } = canvas.stage;
        const seen = {};
        const read = window.getComputedStyle.bind(window);
        // The picture is made from a copy of the branch, whose world is read first
        window.getComputedStyle = (el, ...rest) => {
          if (el.classList.contains("mind-sweeper-world") && el !== world) {
            seen.outside ??= el.querySelectorAll(".is-outside").length;
            seen.drawn ??= world.querySelectorAll(".mind-sweeper-node:not(.is-outside)").length;
          }
          return read(el, ...rest);
        };
        const image = await canvas.exportImage(window.drawn.node("章 3"));
        window.getComputedStyle = read;
        return { data: image.canvas.toDataURL(), width: image.width, height: image.height, ...seen };
      });
    const some = await picture();
    await longSettle();
    assert.deepEqual(await d.count(), before, "afterwards only what is near the pane is drawn");
    assert.deepEqual(await d.holes(), []);
    assert.equal(some.outside, 0, "everything is drawn in the copy");
    assert.equal(some.drawn, before.drawn, "while the picture is made, the map draws only what is near the pane");
    assert.ok(some.height > 800, "the whole branch, which is far outside the pane: " + some.height);
    await page.evaluate(() => window.drawn.all(true));
    await settle();
    const all = await picture();
    await longSettle();
    assert.deepEqual([some.width, some.height], [all.width, all.height]);
    assert.ok(some.data === all.data, "the same picture");
  });

  await step("Large map: an export asked for during another one waits for it, and both pictures are the same as alone, also when one fails", async () => {
    const run = () =>
      page.evaluate(async () => {
        const { canvas } = window.h.view;
        const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const [large, small] = [window.drawn.node("章 3"), window.drawn.node("補足 20-0-0")];
        const data = (image) => image.canvas.toDataURL();
        const alone = [data(await canvas.exportImage(large)), data(await canvas.exportImage(small))];
        await pause(500);
        const ended = [];
        const first = canvas.exportImage(large).finally(() => ended.push("large"));
        // The first one is being drawn from its copy, seconds before its end
        while (!document.querySelector(".mind-sweeper-export-copy")) await pause(10);
        await pause(150);
        const second = canvas.exportImage(small).finally(() => ended.push("small"));
        const early = [...ended];
        const together = [data(await first), data(await second)];
        // One that fails does not hold up the next
        const { edges } = canvas.parts;
        const { setExportTop } = edges;
        edges.setExportTop = function (id) {
          edges.setExportTop = setExportTop;
          throw new Error("no picture " + id);
        };
        const failed = canvas.exportImage(small).then(() => "made", () => "failed");
        const next = data(await canvas.exportImage(small));
        return { early, ended, same: together.map((d, i) => d === alone[i]), failed: await failed, next: next === alone[1] };
      });
    assert.deepEqual(await run(), { early: [], ended: ["large", "small"], same: [true, true], failed: "failed", next: true });
    await longSettle();
    const c = await d.count();
    assert.ok(c.drawn < c.shown / 10, "afterwards only what is near the pane is drawn: " + JSON.stringify(c));
    assert.deepEqual(await d.holes(), []);
  });

  await step("Large map: a node with a picture and nodes that are dragged stay drawn far outside the pane", async () => {
    await load(bigNote(1200, { "  - 補足 0-0-0": "  - 図 ![[構成図.png]]" }));
    const picture = () => page.evaluate(() => (window.pictured ??= document.querySelector(".mind-sweeper-thumb")).isConnected && getComputedStyle(window.pictured.closest(".mind-sweeper-node")).display !== "none");
    await d.lookAt("補足 15-0-0");
    await settle();
    const where = await page.evaluate(() => document.querySelector(".mind-sweeper-thumb").getBoundingClientRect().toJSON());
    assert.ok(where.bottom < -1000 && where.width > 0, JSON.stringify(where));
    assert.equal(await picture(), true);
    // Two nodes far from each other are selected and dragged together
    await d.lookAt("補足 10-0-0");
    await select("補足 10-0-0");
    await d.lookAt("補足 15-0-0");
    let b = await box("補足 15-0-0");
    await page.keyboard.down("Control");
    await page.mouse.click(b.x + 20, b.y + b.h / 2);
    await page.keyboard.up("Control");
    await wheel(0, 30, 1);
    b = await box("補足 15-0-0");
    assert.equal(await d.has("補足 10-0-0"), false);
    await page.mouse.move(b.x + 20, b.y + b.h / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 60, b.y + b.h / 2 + 3, { steps: 4 });
    assert.equal(await d.has("補足 10-0-0"), true, "carried");
    await page.mouse.move(700, 420);
    await wheel(0, 300, 3);
    assert.deepEqual([await d.has("補足 10-0-0"), await d.has("補足 15-0-0")], [true, true]);
    // The map is laid out during the drag: a chapter above both is folded in the outline. The far one is drawn at its new place
    const far = () =>
      page.evaluate(() => {
        const { x, y } = window.drawn.at("補足 10-0-0");
        const el = window.h.view.canvas.stage.views.get(window.drawn.node("補足 10-0-0").id).el;
        const at = new DOMMatrix(el.style.transform);
        return { dragging: el.classList.contains("is-dragging"), place: [x, y], drawnAt: [at.e, at.f], y: el.getBoundingClientRect().y };
      });
    const fold = (on) =>
      page.evaluate((on) => {
        const { canvas } = window.h.view;
        canvas.foldHeadings(new Map([[window.h.text().split("\n").indexOf("# 章 5"), on]]));
      }, on);
    const old = await far();
    const { x, y } = await page.evaluate(() => window.drawn.at("補足 15-0-0"));
    await fold(true);
    await longSettle();
    // The view follows the chapter; back to where the dragged node was pressed
    await page.evaluate(([x, y]) => window.drawn.lookAt(x, y), [x, y]);
    const moved = await far();
    assert.ok(moved.dragging && Math.abs(moved.place[1] - old.place[1]) > 100, JSON.stringify([old, moved]));
    assert.ok(moved.y < 0 || moved.y > 820, "outside the pane: " + JSON.stringify(moved));
    assert.deepEqual(moved.drawnAt, moved.place);
    await fold(false);
    await longSettle();
    assert.deepEqual((await far()).drawnAt, old.place);
    // Dropped on one of them: nothing moves
    const note = await text();
    await d.lookAt("補足 15-0-0");
    const back = await box("補足 15-0-0");
    await page.mouse.move(back.x + 20, back.y + back.h / 2, { steps: 3 });
    await page.mouse.up();
    await longSettle();
    assert.equal(await text(), note);
    await wheel(0, 30, 1);
    assert.equal(await d.has("補足 10-0-0"), false);
    assert.equal(await picture(), true);
    await d.lookAt("図");
    assert.equal(await picture(), true, "the same element, not loaded again");
  });

  await step("Folded with collapse all to 400 nodes or fewer, everything is drawn, also when the view is moved until nothing is in the pane", async () => {
    await load(bigNote(2400));
    assert.ok((await d.count()).drawn < 200);
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await longSettle();
    let c = await d.count();
    assert.ok(c.shown > 20 && c.shown <= 400, JSON.stringify(c));
    const all = { ...c, drawn: c.shown, drawnLines: c.lines };
    assert.deepEqual(c, all);
    assert.deepEqual(await d.holes(), []);
    await page.mouse.move(700, 420);
    await wheel(0, 3000, 3);
    assert.deepEqual(await d.count(), all);
    // A note with fewer than 400 nodes, fully unfolded
    await load(bigNote(370));
    await wheel(3000, 5000, 3);
    c = await d.count();
    assert.ok(c.shown > 350 && c.shown <= 400, JSON.stringify(c));
    assert.deepEqual([c.drawn, c.drawnLines], [c.shown, c.lines]);
    assert.equal(await page.locator(".is-outside").count(), 0);
  });

  // ---------- A spinner while many nodes are prepared ----------
  /** One heading with this many items, folded. */
  const branch = (items) => "# 枝\n\n" + Array.from({ length: items }, (_, i) => `- 項目 ${i}`).join("\n") + "\n\n# 隣\n";
  /** What the steps below run on the page, in `window.busy`. */
  const prepare = () =>
    page.evaluate(() => {
      const { canvas } = window.h.view;
      const { root, parts, editor } = canvas;
      // The comparison of two versions (test/compare-builds.cjs) also runs this on one without the spinner. There the steps fail, not this
      const busy = parts.busy ?? {};
      const { run } = busy;
      const idle = parts.layout.idle;
      const state = () => {
        const el = root.querySelector(".mind-sweeper-busy");
        return {
          spinner: !!el,
          nodes: root.querySelectorAll(".mind-sweeper-node").length,
          // The nodes are placed and the view is fitted
          placed: !root.querySelector(".is-unplaced") && !root.classList.contains("is-waiting") && !root.classList.contains("is-loading"),
          view: root.querySelector(".mind-sweeper-world").style.transform,
        };
      };
      window.busy = {
        state,
        /** Runs `act` and records the state in the same task after it and on every frame, until the spinner is gone and the map has been still. */
        watch: (act) =>
          new Promise((resolve) => {
            act();
            const seen = [state()];
            let still = 0;
            const look = () => {
              seen.push(state());
              still = seen.at(-1).spinner || !seen.at(-1).placed ? 0 : still + 1;
              if (still < 20) requestAnimationFrame(look);
              else resolve(seen);
            };
            requestAnimationFrame(look);
          }),
        /** While false, the nodes are made at once and no spinner is shown, as if there were none. */
        on: (on) => void (busy.run = on ? run : (work) => work()),
        /** While true, the spinner stays after the nodes are made: the layout does not say that it has settled. */
        stay(on) {
          if (on) parts.layout.idle = () => new Promise((resolve) => (this.leave = resolve));
          else {
            parts.layout.idle = idle;
            this.leave?.();
          }
        },
        load: (note) => window.h.view.setViewData(note, true),
        /** Loads a note as one whose heads are remembered as folded (all of them) or unfolded. */
        open(note, folded) {
          this.load(note);
          canvas.run(folded ? "collapseAll" : "expandAll");
        },
        press: (key, more) => root.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more })),
        selected: () => editor.selected.text,
      };
    });
  const watch = (act) => page.evaluate((act) => window.busy.watch(new Function(act)), act);
  const spinner = () => page.locator(".mind-sweeper-busy").count();
  const calm = () => page.waitForFunction(() => !document.querySelector(".mind-sweeper-busy, .is-waiting, .is-loading"));
  /** Loads a note with all its heads folded, or none, and waits until it is on the screen and still. */
  const start = async (note, folded = true) => {
    await page.evaluate(([note, folded]) => window.busy.open(note, folded), [note, folded]);
    await calm();
    await longSettle();
  };
  /** The spinner is there at once and before the nodes, and it goes only after they are placed. */
  const assertSpinnerFirst = (seen, before, after) => {
    const said = JSON.stringify(seen.map((s) => [s.spinner, s.nodes, s.placed]));
    // In the task of the change, and on the first frame after it
    for (const s of seen.slice(0, 2)) assert.deepEqual([s.spinner, s.nodes], [true, before], said);
    const last = seen.findLastIndex((s) => s.spinner);
    assert.ok(seen.slice(0, last).every((s) => s.spinner), "it shows without a gap: " + said);
    assert.deepEqual([seen[last].nodes, seen[last].placed], [after, true], "it goes after the nodes are placed: " + said);
    assert.equal(seen.at(-1).nodes, after);
  };
  /** Does the same with and without the spinner, from the same start, and compares where every node and the view end. */
  const sameWithout = async (start, act) => {
    const ends = [];
    for (const on of [true, false]) {
      await page.evaluate((start) => new Function(start)(), start);
      await calm();
      await longSettle();
      await page.evaluate((on) => window.busy.on(on), on);
      const seen = await watch(act);
      assert.equal(seen.some((s) => s.spinner), on);
      // The time in which "Expand all" fits again
      await page.waitForTimeout(1700);
      const { view, nodes } = await d.places();
      ends.push({ view, nodes, selected: await selected(), text: await text(), folds: await page.evaluate(() => window.h.view.canvas.getFoldedPaths()) });
    }
    await page.evaluate(() => window.busy.on(true));
    assert.deepEqual(ends[0], ends[1]);
  };

  await open("?big=3000");
  d = await drawnOn(page);
  await prepare();
  await step("Spinner: with expand all on a large note it is at the center of the pane before the nodes, and goes when the map is fitted as without it", async () => {
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await longSettle();
    const before = await shown();
    const seen = await watch('[...document.querySelectorAll("button")].find((b) => b.textContent.includes("すべて展開")).click(); window.look = document.querySelector(".mind-sweeper-busy").cloneNode(true)');
    const after = await shown();
    assert.ok(after - before > 2000, JSON.stringify([before, after]));
    assertSpinnerFirst(seen, before, after);
    // The map behind stays as it was until the nodes are placed, and is not dimmed
    const views = [...new Set(seen.map((s) => s.view))];
    assert.deepEqual(views.length, 2, "the view before and the fitted one: " + JSON.stringify(views));
    const view = await page.evaluate(() => [window.look.getAttribute("role"), window.look.getAttribute("aria-label")]);
    assert.deepEqual(view, ["status", "処理しています…"]);
    await sameWithout("window.h.view.canvas.collapseAll()", "window.h.view.canvas.expandAll()");
    await page.evaluate(() => window.h.view.canvas.fit());
    await settle();
    assert.deepEqual((await d.places()).view, views[1], "the same as fit to view");
  });

  await step("Spinner: it covers the pane with the ring in the middle, outside what an export draws", async () => {
    await page.evaluate(() => {
      window.h.view.canvas.collapseAll();
      window.busy.stay(true);
      window.h.view.canvas.expandAll();
    });
    await page.waitForFunction(() => window.busy.state().placed);
    const at = await page.evaluate(() => {
      const rect = (el) => el.getBoundingClientRect().toJSON();
      const root = document.querySelector(".mind-sweeper-root");
      const el = root.querySelector(".mind-sweeper-busy");
      return {
        pane: rect(root), all: rect(el), ring: rect(el.firstChild), color: getComputedStyle(el).backgroundColor, inWorld: !!el.closest(".mind-sweeper-world"),
        // The panel, the middle of the pane and a corner
        top: [[root.clientWidth - 40, 60], [700, 450], [10, 800]].map(([x, y]) => document.elementFromPoint(x, y).closest(".mind-sweeper-busy") === el),
      };
    });
    assert.deepEqual(at.all, at.pane);
    assert.ok(Math.abs(at.ring.x + at.ring.width / 2 - at.pane.x - at.pane.width / 2) < 1 && Math.abs(at.ring.y + at.ring.height / 2 - at.pane.y - at.pane.height / 2) < 1, JSON.stringify(at));
    assert.ok(at.ring.width > 28 && at.ring.width < 60, JSON.stringify(at.ring));
    assert.deepEqual([at.color, at.inWorld, at.top], ["rgba(0, 0, 0, 0)", false, [true, true, true]]);
    await page.evaluate(() => window.busy.stay(false));
    await calm();
  });

  await step("Spinner: the whole map is fitted also when making or measuring the nodes takes longer than the time of refitting", async () => {
    await page.evaluate(() => window.h.view.canvas.fit());
    await settle();
    const fitted = (await d.places()).view;
    // Less than that time: what is left of it does not count from the press
    for (const [part, name, ms] of [["nodes", "syncAll", 1600], ["nodes", "syncAll", 900], ["viewport", "restoreOrFit", 1600]]) {
      await page.evaluate(() => window.h.view.canvas.collapseAll());
      await longSettle();
      const after = await page.evaluate(
        async ([part, name, ms]) => {
          const it = window.h.view.canvas.parts[part];
          it[name] = function (...args) {
            delete this[name];
            for (const from = performance.now(); performance.now() - from < ms; );
            return this[name](...args);
          };
          const seen = await window.busy.watch(() => window.h.view.canvas.expandAll());
          return { view: seen.at(-1).view, refitting: window.h.view.canvas.parts.viewport.refitUntil > performance.now() };
        },
        [part, name, ms],
      );
      // Pictures that load a moment later still find the map being fitted
      assert.deepEqual(after, { view: fitted, refitting: true }, name + " " + ms);
    }
  });

  await step("Spinner: fit to view in the header while it shows fits the map that appears, before the nodes are made and after", async () => {
    const press = '[...document.querySelectorAll("button")].find((b) => b.textContent.includes("全体を表示")).click()';
    const fitted = async () => {
      await page.evaluate(() => window.h.view.canvas.fit());
      await settle();
      return (await d.places()).view;
    };
    const unfold = async (act, made, whole) => {
      const seen = await page.evaluate(
        async ([act, made, press]) => {
          window.busy.stay(made);
          const seen = await window.busy.watch(async () => {
            new Function(act)();
            // The view as it was: nothing is fitted to the old map
            const before = window.busy.state().view;
            while (made && !window.busy.state().placed) await new Promise((resolve) => setTimeout(resolve, 20));
            const showing = window.busy.state();
            new Function(press)();
            window.pressed = { spinner: showing.spinner, still: made || window.busy.state().view === before };
            window.busy.stay(false);
          });
          return { pressed: window.pressed, view: seen.at(-1).view };
        },
        [act, made, press],
      );
      assert.deepEqual(seen, { pressed: { spinner: true, still: true }, view: whole }, act + " " + made);
    };
    const whole = await fitted();
    for (const made of [false, true]) {
      await page.evaluate(() => window.h.view.canvas.collapseAll());
      await longSettle();
      await unfold("window.h.view.canvas.expandAll()", made, whole);
    }
    // A change that is not fitted by itself: one large branch
    const note = await text();
    await start(branch(2100), false);
    const branched = await fitted();
    await start(branch(2100));
    await select("枝");
    await unfold('window.busy.press(" ")', false, branched);
    // A note with a remembered view, which waits for the first layout
    await page.evaluate((note) => {
      window.h.plugin.data.views["検討メモ.md"] = { scale: 1, x: 0, y: 0, selected: [] };
      window.note = note;
    }, branch(2100));
    assert.deepEqual(await storedFolds(), []);
    await unfold("window.busy.load(window.note)", false, branched);
    await start(note, false);
    await page.evaluate(() => window.h.view.canvas.fit());
    await settle();
  });

  await step("Spinner: the time in which the nodes are made does not count as time waited for their rendering", async () => {
    const note = await text();
    await start(branch(2100).replace(/項目 1\d\n/g, "**太字の長い項目**\n"));
    const views = await page.evaluate(async () => {
      const { nodes, markdown } = window.h.view.canvas.parts;
      const { renderMarkdown } = markdown;
      const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      // Longer to make than "Expand all" waits for the rendering, which ends a little after that
      nodes.syncAll = function () {
        delete this.syncAll;
        for (const from = performance.now(); performance.now() - from < 400; );
        this.syncAll();
      };
      markdown.renderMarkdown = (text, el) => {
        let drop = () => {};
        const done = pause(100).then(() => {
          const real = renderMarkdown(text, el);
          drop = real.dispose;
          return real.done;
        });
        return { done, dispose: () => drop() };
      };
      const seen = await window.busy.watch(() => window.h.view.canvas.expandAll());
      markdown.renderMarkdown = renderMarkdown;
      return seen.map((s) => s.view);
    });
    assert.equal(new Set(views).size, 2, "never fitted to nodes without their text: " + JSON.stringify([...new Set(views)]));
    await start(note, false);
  });

  await step("Spinner: a note that opens unfolded shows it in the empty pane until the map appears", async () => {
    const all = await shown();
    assert.deepEqual(await storedFolds(), []);
    const seen = await page.evaluate(async () => {
      const note = window.h.view.getViewData();
      window.busy.load("- 小さい\n");
      await new Promise((resolve) => setTimeout(resolve, 400));
      window.h.view.canvas.run("expandAll");
      let right;
      const seen = await window.busy.watch(() => {
        window.busy.load(note);
        const world = document.querySelector(".mind-sweeper-world");
        right = { visibility: getComputedStyle(world).visibility, folds: window.h.view.canvas.getFoldedPaths(), text: window.h.view.getViewData() === note };
      });
      return { seen, right };
    });
    // The view reads the folds and the text right after it has loaded the note
    assert.deepEqual(seen.right, { visibility: "hidden", folds: [], text: true });
    assertSpinnerFirst(seen.seen, 2, all);
    assert.ok(seen.seen.every((s) => s.placed || s.spinner), "never an empty pane without it");
    await page.evaluate(() => (window.note = window.h.view.getViewData()));
    await sameWithout('window.busy.open("- 小さい\\n", false)', "window.busy.load(window.note)");
  });

  await step("Spinner: unfolding one very large branch shows it, and so do an undo and a redo that bring many nodes back", async () => {
    await start(branch(2100));
    assert.equal(await shown(), 3);
    await select("枝");
    assertSpinnerFirst(await watch('window.busy.press(" ")'), 3, 2103);
    // The same place, selection and folds
    await page.evaluate((note) => (window.note = note), branch(2100));
    await sameWithout('window.busy.open(window.note, true); window.h.view.canvas.jumpToLine(0)', 'window.busy.press(" ")');
    // Deleting it needs no spinner, taking that back does
    const note = await text();
    assert.ok((await watch('window.busy.press("Delete")')).every((s) => !s.spinner));
    assert.equal(await text(), "# 隣\n");
    assertSpinnerFirst(await watch('window.busy.press("z", { ctrlKey: true })'), 2, 2103);
    assert.equal(await text(), note);
    assert.equal(await selected(), "枝");
    // Pasting them, and doing it again
    await start("# 空\n", false);
    await select("空");
    await page.evaluate((note) => (window.pasted = note), branch(2100));
    assertSpinnerFirst(await watch("window.h.view.canvas.parts.commands.pasteText(window.pasted)"), 2, 2104);
    const pasted = await text();
    assert.ok((await watch('window.busy.press("z", { ctrlKey: true })')).every((s) => !s.spinner));
    assertSpinnerFirst(await watch('window.busy.press("y", { ctrlKey: true })'), 2, 2104);
    assert.equal(await text(), pasted);
  });

  await step("Spinner: with 2,000 nodes to make it does not show and they are made in the same task, with 2,001 it shows", async () => {
    for (const [count, expected] of [[2000, false], [2001, true]]) {
      await start(branch(count));
      assert.equal(await shown(), 3);
      const seen = await watch("window.h.view.canvas.expandAll()");
      assert.equal(seen[0].nodes, expected ? 3 : 2003, "in the same task");
      assert.equal(seen.some((s) => s.spinner), expected, String(count));
      assert.equal(seen.at(-1).nodes, count + 3);
    }
  });

  await step("Spinner: keys, the pointer, the wheel, a paste and a drop do nothing while it shows, and work again after it", async () => {
    await start(branch(2100));
    await select("枝");
    const note = await text();
    const state = () =>
      page.evaluate(() => ({
        text: window.h.text(), selected: window.busy.selected(), folds: window.h.view.canvas.getFoldedPaths(), field: !!document.querySelector(".mind-sweeper-field"),
        menus: window.h.log.menus?.length ?? 0, view: document.querySelector(".mind-sweeper-world").style.transform, focused: document.activeElement === document.querySelector(".mind-sweeper-root"),
        saves: window.h.log.saves, search: !!document.querySelector(".mind-sweeper-search:not([hidden])"),
      }));
    // Before the nodes are made: the events come in the task of the change
    const early = await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root");
      const [x, y] = (({ x, y, width, height }) => [x + width / 2, y + height / 2])(document.querySelector(".mind-sweeper-node.is-selected").getBoundingClientRect());
      window.h.view.canvas.expandAll();
      const target = document.elementFromPoint(x, y);
      const sent = [
        ...["Delete", "ArrowDown", "Enter", "Tab", "a", " ", "F2"].map((key) => new KeyboardEvent("keydown", { key })),
        new KeyboardEvent("keydown", { key: "f", ctrlKey: true }),
      ].map((e) => {
        const event = new KeyboardEvent("keydown", { key: e.key, ctrlKey: e.ctrlKey, bubbles: true, cancelable: true });
        // As Obsidian's key scope hands it over, and as the page does
        const taken = window.h.view.canvas.handleKey(event);
        root.dispatchEvent(event);
        return taken && event.defaultPrevented;
      });
      for (const type of ["pointerdown", "pointerup"]) target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      // With a mouse and a menu key nothing else arrives; from the menus of the browser and of the system these do
      const clip = ["copy", "cut", "paste"].map((type) => {
        const data = new DataTransfer();
        if (type === "paste") data.setData("text/plain", "- 貼ったもの");
        const event = new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true });
        root.dispatchEvent(event);
        return [type, event.defaultPrevented, data.getData("text/plain")];
      });
      return { sent, clip, covered: !!target.closest(".mind-sweeper-busy"), selected: window.busy.selected(), text: window.h.text(), field: !!document.querySelector(".mind-sweeper-field") };
    });
    assert.deepEqual(early, { sent: Array(8).fill(true), clip: [["copy", true, ""], ["cut", true, ""], ["paste", true, "- 貼ったもの"]], covered: true, selected: "枝", text: note, field: false });
    await calm();
    await page.evaluate(() => {
      window.h.view.canvas.collapseAll();
      window.busy.stay(true);
      window.h.view.canvas.expandAll();
    });
    // After they are made, with real input
    await page.waitForFunction(() => window.busy.state().placed);
    await settle();
    const before = await state();
    assert.deepEqual([before.selected, before.focused, before.folds], ["枝", true, []]);
    // The root, which is in the pane at every zoom
    const on = await box("検討メモ");
    assert.ok(on.x > 0 && on.y > 60 && on.y < 800, JSON.stringify(on));
    for (const k of ["Delete", "ArrowDown", "Enter", "Tab", "b", "Space", "F2", "Control+x", "Control+v", "Control+z", "Control+f", "ContextMenu"]) await page.keyboard.press(k);
    for (const options of [{}, { button: "right" }, { clickCount: 2 }]) await page.mouse.click(on.x + on.w / 2, on.y + on.h / 2, options);
    await page.mouse.move(400, 300);
    await page.mouse.down();
    await page.mouse.move(600, 500, { steps: 5 });
    await page.mouse.up();
    await page.mouse.wheel(0, 300);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const drop = await page.evaluate(() => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(4)], "資料.pdf"));
      return ["dragover", "drop"].map((type) => {
        const event = new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: 700, clientY: 450 });
        document.elementFromPoint(700, 450).dispatchEvent(event);
        return event.defaultPrevented;
      });
    });
    assert.deepEqual(drop, [true, true], "not opened by the browser or by Obsidian either");
    await page.waitForTimeout(700);
    assert.equal(await spinner(), 1);
    assert.deepEqual(await state(), before);
    await page.evaluate(() => window.busy.stay(false));
    await calm();
    assert.deepEqual(await state(), before, "nothing comes afterwards");
    await key("ArrowDown");
    assert.equal(await selected(), "隣");
    await page.mouse.wheel(0, 100);
    assert.notEqual((await state()).view, before.view);
  });

  await step("Spinner: a key pressed outside the map goes on as without it", async () => {
    await start(branch(2100));
    const taken = await page.evaluate(() => {
      const { canvas } = window.h.view;
      const title = document.createElement("input");
      document.body.append(title);
      // As Obsidian's key scope hands them over: the scope is of the whole pane
      const ask = (key, on, more) => {
        const event = new KeyboardEvent("keydown", { key, cancelable: true, ...more });
        Object.defineProperty(event, "target", { value: on });
        return [canvas.handleKey(event), event.defaultPrevented];
      };
      const outside = () => ["Enter", "F2", "Delete", "Escape"].map((key) => ask(key, title));
      const idle = outside();
      canvas.expandAll();
      const seen = { idle, spinner: window.busy.state().spinner, outside: outside(), onMap: ["Enter", "F2", "Delete"].map((key) => ask(key, canvas.root)[0]), unknown: ask("F9", canvas.root)[0] };
      title.remove();
      return seen;
    });
    const no = Array(4).fill([false, false]);
    assert.deepEqual(taken, { idle: no, spinner: true, outside: no, onMap: [true, true, true], unknown: false });
    await calm();
  });

  await step("Spinner: a press that began before it is dropped: nodes that are dragged go nowhere, and a node that is held is not opened", async () => {
    await start(branch(2100));
    const note = await text();
    const left = () => page.locator(".is-dragging, .is-panning, .mind-sweeper-ghost, .mind-sweeper-drop-child, .mind-sweeper-drop-before").count();
    const at = await box("隣");
    const to = await box("枝");
    await page.mouse.move(at.x + at.w / 2, at.y + at.h / 2);
    await page.mouse.down();
    await page.mouse.move(at.x + at.w / 2 + 20, at.y + at.h / 2, { steps: 3 });
    await page.mouse.move(to.x + to.w * 0.8, to.y + to.h / 2, { steps: 3 });
    assert.ok((await left()) > 0, "being dragged onto the other one");
    await page.evaluate(() => {
      window.busy.stay(true);
      window.h.view.canvas.expandAll();
    });
    assert.equal(await left(), 0);
    await page.mouse.move(to.x + to.w * 0.8 + 3, to.y + to.h / 2);
    await page.mouse.up();
    await page.evaluate(() => window.busy.stay(false));
    await calm();
    assert.equal(await text(), note);
    // A button that is only held down, longer than it takes to open the field
    await start(branch(2100));
    const on = await box("隣");
    await page.mouse.move(on.x + on.w / 2, on.y + on.h / 2);
    await page.mouse.down();
    await page.evaluate(() => {
      window.busy.stay(true);
      window.h.view.canvas.expandAll();
    });
    await page.waitForTimeout(900);
    assert.deepEqual([await spinner(), await field()], [1, null]);
    await page.mouse.up();
    await page.evaluate(() => window.busy.stay(false));
    await calm();
    assert.deepEqual([await field(), await text()], [null, note]);
  });

  await step("Spinner: what is typed in the search field while it shows is kept", async () => {
    await page.evaluate(() => {
      window.h.view.canvas.collapseAll();
      window.h.view.canvas.openSearch();
    });
    await settle();
    await page.evaluate(() => {
      window.busy.stay(true);
      window.h.view.canvas.expandAll();
    });
    await page.keyboard.type("項目 7");
    await page.waitForFunction(() => window.busy.state().placed);
    await page.keyboard.type("77");
    assert.equal(await spinner(), 1);
    assert.equal(await page.locator(".mind-sweeper-search-input").inputValue(), "項目 777");
    await page.evaluate(() => window.busy.stay(false));
    await calm();
    await longSettle();
    assert.equal(await selected(), "項目 777");
    assert.deepEqual(await d.holes(), []);
    await page.keyboard.press("Escape");
  });

  await step("Spinner: an input field that needs the new nodes opens at once, without it", async () => {
    await start(branch(2100));
    await select("枝");
    // A new child of the folded node: the node is unfolded, and the field takes the next key
    const open = await page.evaluate(() => {
      window.busy.press("Tab");
      return { ...window.busy.state(), focused: document.activeElement.classList.contains("mind-sweeper-field") };
    });
    assert.deepEqual([open.spinner, open.nodes, open.focused], [false, 2104, true]);
    await page.keyboard.type("足した");
    await key("Enter");
    assert.ok((await text()).includes("- 項目 2099\n- 足した\n"));
    assert.equal(await selected(), "足した");
    assert.deepEqual(await d.holes(), []);
    // The note is changed outside while a node is being edited
    await start("# 枝\n\n# 隣\n", false);
    await select("枝");
    await key("F2");
    await page.keyboard.type("を書きかけ");
    const reloaded = await page.evaluate((note) => {
      window.h.view.setViewData(note, false);
      return window.busy.state();
    }, branch(2100));
    assert.deepEqual([reloaded.spinner, reloaded.nodes], [false, 2103]);
    assert.deepEqual([(await field()).text, (await field()).focused], ["# 枝を書きかけ", true]);
    await key("Escape");
    assert.equal(await text(), branch(2100));
  });

  await step("A node added by a command before the unfolded nodes are placed has the focus and takes what is typed, with the spinner and without it", async () => {
    // How many nodes come, and whether the command comes in the task of "Expand all" or in a later one
    for (const [count, later] of [[2100, true], [2100, false], [60, false]]) {
      for (const [command, line] of [["addChild", "- 書いた"], ["addSibling", "# 書いた"]]) {
        const said = JSON.stringify([count, later, command]);
        await start(branch(count));
        await select("枝");
        const open = await page.evaluate(async ([command, later]) => {
          const { canvas } = window.h.view;
          canvas.expandAll();
          if (later) await new Promise((resolve) => setTimeout(resolve, 0));
          const spinner = window.busy.state().spinner;
          canvas.run(command);
          const el = document.querySelector(".mind-sweeper-field");
          const node = el.closest(".mind-sweeper-node");
          return { spinner, after: window.busy.state().spinner, focused: document.activeElement === el, seen: !node.classList.contains("is-unplaced") || getComputedStyle(node).opacity !== "0" };
        }, [command, later]);
        assert.deepEqual(open, { spinner: count > 2000, after: false, focused: true, seen: false }, said);
        await page.keyboard.type("書いた");
        await longSettle();
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-editing")).opacity), "1", said);
        await key("Enter");
        assert.ok((await text()).split("\n").includes(line), said);
        assert.equal(await selected(), "書いた", said);
      }
    }
    // While a note is loading
    const open = await page.evaluate(() => {
      window.busy.load("# 一つ\n");
      window.h.view.canvas.run("addChild");
      return [document.activeElement.classList.contains("mind-sweeper-field"), document.querySelector(".mind-sweeper-root").classList.contains("is-loading")];
    });
    assert.deepEqual(open, [true, true]);
    await page.keyboard.type("早い");
    await key("Enter");
    assert.ok((await text()).includes("早い"));
    await longSettle();
  });

  await step("Spinner: a heading folded from the outline while it shows is in the map fitted whole, as when it is folded after the map has appeared", async () => {
    const two = branch(2100) + "\n" + Array.from({ length: 30 }, (_, i) => `- 子 ${i}\n`).join("");
    const act = "window.h.view.canvas.expandAll()";
    const fold = "window.h.view.canvas.foldHeadings(new Map([[window.h.view.canvas.headingFolds().at(-1).line, true]]))";
    await start(two);
    const seen = await watch(`${act}; ${fold}`);
    assert.equal(seen[0].spinner, true);
    assert.equal(await page.evaluate(() => window.h.view.canvas.parts.viewport.refitUntil), 0, "not fitted again after that");
    const during = await d.places();
    assert.ok(during.view.endsWith("scale(0.2)") && during.nodes.length === 2103, during.view + " " + during.nodes.length);
    await start(two);
    await watch(act);
    await watch(fold);
    const after = await d.places();
    assert.deepEqual([during.view, during.nodes], [after.view, after.nodes]);
  });

  await step("Spinner: a change of the tree while the nodes wait is in the map that appears", async () => {
    await start(branch(2100));
    const after = await page.evaluate(async (note) => {
      const { canvas } = window.h.view;
      const seen = await window.busy.watch(() => {
        canvas.expandAll();
        // From outside the map: the outline folds a heading, another pane adds a node, the note is renamed
        window.h.view.setViewData(note + "\n# 三つ目\n\n- 子\n", false);
        canvas.foldHeadings(new Map([[canvas.headingFolds().at(-1).line, true]]));
        canvas.setRootTitle("別の名前");
      });
      return { first: seen[0], last: seen.at(-1), title: document.querySelector(".mind-sweeper-root-node").children[3].textContent };
    }, branch(2100));
    assert.deepEqual([after.first.spinner, after.first.nodes], [true, 3]);
    // The third heading is there, folded
    assert.deepEqual([after.last.nodes, after.title], [2104, "別の名前"]);
    assert.deepEqual(await d.holes(), []);
  });

  await step("Spinner: another note loaded while it shows takes it away, before the nodes are made and after", async () => {
    for (const made of [false, true]) {
      await start(branch(2100));
      await page.evaluate((made) => {
        window.busy.stay(made);
        window.h.view.canvas.expandAll();
      }, made);
      if (made) await page.waitForFunction(() => window.busy.state().placed);
      assert.equal(await spinner(), 1);
      const right = await page.evaluate(() => {
        window.busy.stay(false);
        window.busy.load("# 次のノート\n\n- 一つ\n");
        return window.busy.state();
      });
      assert.deepEqual([right.spinner, right.nodes], [false, 3], "a small note is there at once");
      await page.waitForTimeout(600);
      assert.deepEqual([await spinner(), await shown()], [0, 3]);
      assert.ok(await box("一つ"));
      assert.equal(await page.locator(".is-loading, .is-waiting").count(), 0);
    }
    // A large one after a large one
    const seen = await page.evaluate(async ([a, b]) => {
      window.h.view.canvas.run("expandAll");
      return window.busy.watch(() => {
        window.busy.load(a);
        window.busy.load(b);
      });
    }, [branch(2100), branch(2200)]);
    assertSpinnerFirst(seen, 3, 2203);
  });

  await step("Spinner: an export asked for while the nodes wait has them all", async () => {
    const picture = (first) =>
      page.evaluate(async (first) => {
        const { canvas } = window.h.view;
        if (first) canvas.expandAll();
        const waits = window.busy.state().spinner;
        const image = await canvas.exportImage(canvas.editor.root.children.at(-1));
        return { waits, data: image.canvas.toDataURL() };
      }, first);
    const note = branch(2100) + "\n" + Array.from({ length: 8 }, (_, i) => `- 子 ${i}\n`).join("");
    await start(note);
    // The mark of a fold fades out for half a second after an unfolding, and the first picture could catch it on its way
    const still = await page.addStyleTag({ content: ".mind-sweeper-fold, .mind-sweeper-fold::before { transition: none !important }" });
    const waited = await picture(true);
    await calm();
    await longSettle();
    const plain = await picture(false);
    assert.deepEqual([waited.waits, plain.waits], [true, false]);
    await still.evaluate((el) => el.remove());
    assert.ok(waited.data === plain.data, "the same picture");
    // However long the nodes wait, the layout does not say that it has settled before they are made
    const settled = await page.evaluate(async () => {
      const { layout } = window.h.view.canvas.parts;
      const pause = () => new Promise((resolve) => setTimeout(resolve, 200));
      const seen = [];
      layout.hold(true);
      layout.schedule();
      void layout.idle().then(() => seen.push("settled"));
      await pause();
      seen.push("released");
      layout.hold(false);
      await pause();
      return seen;
    });
    assert.deepEqual(settled, ["released", "settled"]);
  });

  await step("Spinner: a window that gets no frames does not wait for them", async () => {
    await start(branch(2100));
    const made = await page.evaluate(async () => {
      const [request, cancel] = [window.requestAnimationFrame, window.cancelAnimationFrame];
      const asked = new Map();
      let id = 0;
      window.requestAnimationFrame = (fn) => (asked.set(--id, fn), id);
      window.cancelAnimationFrame = (id) => void asked.delete(id);
      window.h.view.canvas.expandAll();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const { nodes } = window.busy.state();
      // The window is shown again
      [window.requestAnimationFrame, window.cancelAnimationFrame] = [request, cancel];
      for (const fn of asked.values()) requestAnimationFrame(fn);
      return nodes;
    });
    assert.equal(made, 2103);
    await calm();
    await settle();
    assert.deepEqual(await d.holes(), []);
  });

  await step("Spinner: it turns also when the animation setting is off, and while the page's script is busy", async () => {
    await page.evaluate(() => {
      const { canvas } = window.h.view;
      canvas.setOptions({ ...canvas.stage.options, animate: false });
      canvas.collapseAll();
    });
    await longSettle();
    const client = await page.context().newCDPSession(page);
    const pictures = [];
    client.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      pictures.push({ data, time: metadata.timestamp * 1000 });
      void client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await client.send("Page.startScreencast", { format: "png" });
    const { from, to, animation } = await page.evaluate(async () => {
      const { nodes } = window.h.view.canvas.parts;
      const times = {};
      nodes.syncAll = function () {
        delete this.syncAll;
        times.from = performance.timeOrigin + performance.now();
        for (const from = performance.now(); performance.now() - from < 800; );
        times.to = performance.timeOrigin + performance.now();
        this.syncAll();
      };
      let animation;
      await window.busy.watch(() => {
        window.h.view.canvas.expandAll();
        const [turn, ...more] = document.querySelector(".mind-sweeper-busy").getAnimations({ subtree: true });
        animation = { more: more.length, state: turn.playState, times: turn.effect.getTiming().iterations, moves: Object.keys(turn.effect.getKeyframes()[1]).filter((name) => !["offset", "computedOffset", "easing", "composite"].includes(name)) };
      });
      return { ...times, animation };
    });
    await client.send("Page.stopScreencast");
    await client.detach();
    // Only transform, which the browser animates without the page
    assert.deepEqual(animation, { more: 0, state: "running", times: Infinity, moves: ["transform"] });
    const during = pictures.filter(({ time }) => time > from + 50 && time < to);
    assert.ok(new Set(during.map(({ data }) => data)).size > 3, `pictures of the pane while the script ran: ${during.length}`);
    await page.evaluate(() => window.h.view.canvas.setOptions({ ...window.h.view.canvas.stage.options, animate: true }));
    await calm();
  });

  await step("Spinner: closing the note while it shows leaves nothing behind", async () => {
    for (const made of [false, true]) {
      await open("?big=3000");
      await prepare();
      await page.evaluate(async (made) => {
        window.busy.stay(made);
        window.h.view.canvas.expandAll();
        if (made) await new Promise((resolve) => setTimeout(resolve, 300));
      }, made);
      if (made) await page.waitForFunction(() => window.busy.state().placed);
      assert.equal(await spinner(), 1);
      const note = await text();
      await page.evaluate(() => window.h.view.onClose());
      assert.equal(await spinner(), 0);
      await page.evaluate(() => window.busy.leave?.());
      await page.waitForTimeout(600);
      assert.deepEqual([await spinner(), await shown(), await text()], [0, 0, note]);
      assert.deepEqual(errors, []);
    }
  });

  // ---------- What an action on a large map makes the browser work out again ----------
  await open("?big=9700");
  d = await drawnOn(page);
  await d.unfold();
  const { shown: all } = await d.count();
  /** More elements than any of the actions below is about (about 300 at 100%), and far fewer than the nodes shown. */
  const FEW = 1000;
  const hand = () => page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-root")).cursor);
  /** A point on the background, and points on nodes without children, with nothing over them. */
  const places = () =>
    page.evaluate(() => {
      const { root } = window.h.view.canvas;
      let free = null;
      for (let y = 700; y > 100 && !free; y -= 10) for (let x = 1200; x > 200 && !free; x -= 10) if (document.elementFromPoint(x, y) === root) free = [x, y];
      const nodes = [...document.querySelectorAll(".mind-sweeper-node:not(.is-outside, .has-children, .is-selected)")]
        .map((el) => [el, el.getBoundingClientRect()])
        .map(([el, r]) => ({ el, id: Number(el.dataset.id), at: [r.left + 12, (r.top + r.bottom) / 2] }))
        .filter(({ el, at: [x, y] }) => x > 250 && x < 1150 && y > 120 && y < 700 && el.contains(document.elementFromPoint(x, y)))
        .map(({ id, at }) => ({ id, at }));
      return { free, nodes };
    });
  const selectedId = () => page.evaluate(() => window.h.view.canvas.stage.editor.selectedId);
  /** The action restyles few elements, and at least one (`restyled` fails otherwise). */
  const few = async (name, fn, wait) => {
    const count = await restyled(page, fn, wait);
    assert.ok(count < FEW, `${name}: ${count} elements in one style pass, of a map of ${all} nodes`);
  };
  /** Moves the view to the middle one of the nodes without children: there are more of them around it. */
  const atLeaves = async () => {
    await page.evaluate(() => {
      const { stage } = window.h.view.canvas;
      const leaves = [...stage.pos].filter(([id]) => !stage.editor.node(id).children.length);
      const [, at] = leaves[leaves.length >> 1];
      window.drawn.lookAt(at.x, at.y);
    });
    await settle();
  };

  await step("On a large map, grabbing, moving and letting go the background does not restyle the nodes, and the hand is shown", async () => {
    assert.ok(all > 8000, "nodes: " + all);
    // The count sees a pass over every node when there is one (what the grab did: a value that every node inherits)
    const every = await restyled(page, () => page.evaluate(() => (document.querySelector(".mind-sweeper-world").style.cursor = "wait")));
    await page.evaluate(() => (document.querySelector(".mind-sweeper-world").style.cursor = ""));
    assert.ok(every > all, "the count of a pass over every node: " + every);
    await settle();
    await atLeaves();
    const { free } = await places();
    await page.mouse.move(...free);
    for (const focused of [false, true]) {
      if (!focused) await page.evaluate(() => document.activeElement.blur());
      const before = (await d.places()).view;
      assert.equal(await hand(), "grab");
      await few("press, focus " + focused, () => page.mouse.down());
      assert.equal(await hand(), "grabbing");
      await few("pan", () => page.mouse.move(free[0] - 60, free[1] - 40, { steps: 5 }));
      assert.notEqual((await d.places()).view, before);
      await few("release", () => page.mouse.up(), 900);
      assert.equal(await hand(), "grab");
      await page.mouse.move(...(await places()).free);
    }
  });

  await step("On a large map, pressing, dragging and dropping a node does not restyle the others, and the fold marks and the hand are as before", async () => {
    await atLeaves();
    const { nodes } = await places();
    const [a, b] = [nodes[1], nodes[5]];
    const note = await text();
    /** How many of the drawn nodes show their fold mark (its hit area). */
    const marks = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node.has-children:not(.is-outside) .mind-sweeper-fold")].filter((el) => getComputedStyle(el).display !== "none").length);
    assert.ok((await marks()) > 0);
    await few("pointer over nodes", async () => {
      for (const { at } of nodes.slice(0, 10)) await page.mouse.move(...at, { steps: 2 });
      await alsoOne(page);
    });
    await page.mouse.move(...a.at);
    await few("press", () => page.mouse.down());
    assert.equal(await selectedId(), a.id);
    await few("start of the drag", () => page.mouse.move(a.at[0] + 15, a.at[1] + 10, { steps: 3 }));
    assert.deepEqual([await hand(), await marks(), await page.locator(".mind-sweeper-ghost").count()], ["grabbing", 0, 1]);
    await few("drag over a node", () => page.mouse.move(...b.at, { steps: 4 }));
    await few("drop", () => page.mouse.up(), 600);
    assert.notEqual(await text(), note);
    assert.deepEqual([await hand(), (await marks()) > 0, await page.locator(".mind-sweeper-ghost").count()], ["grab", true, 0]);
    await few("undo", () => page.keyboard.press("Control+z"), 600);
    assert.equal(await text(), note);
  });

  await step("On a large map, selecting, editing, menus and the focus do not restyle the other nodes", async () => {
    await atLeaves();
    const { free, nodes } = await places();
    await few("click", () => page.mouse.click(...nodes[2].at));
    assert.equal(await selectedId(), nodes[2].id);
    await few("arrow key", () => page.keyboard.press("ArrowDown"));
    assert.notEqual(await selectedId(), nodes[2].id);
    await few("Shift and click", async () => {
      await page.keyboard.down("Shift");
      await page.mouse.click(...nodes[4].at);
      await page.keyboard.up("Shift");
    });
    await page.mouse.click(...nodes[2].at);
    const editing = () => page.locator(".mind-sweeper-node.is-editing").count();
    const note = await text();
    await few("start of an edit", () => page.keyboard.press("F2"));
    assert.equal(await editing(), 1);
    await few("typing", () => page.keyboard.type("zz"));
    await few("commit", () => page.keyboard.press("Enter"), 600);
    assert.equal(await editing(), 0);
    assert.notEqual(await text(), note);
    await few("undo", () => page.keyboard.press("Control+z"), 600);
    assert.equal(await text(), note);
    await page.keyboard.press("F2");
    await few("cancel", () => page.keyboard.press("Escape"));
    assert.equal(await editing(), 0);
    // The selected node is paler while the map does not have the focus
    const color = () => page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-selected")).backgroundColor);
    const focused = await color();
    await few("focus leaves", () => page.evaluate(() => document.activeElement.blur()));
    const unfocused = await color();
    assert.notEqual(unfocused, focused);
    await few("focus enters", () => page.evaluate(() => window.h.view.canvas.focus()));
    assert.equal(await color(), focused);
    await few("menu of a node", () => page.mouse.click(...nodes[3].at, { button: "right" }));
    const menus = () => page.evaluate(() => window.h.log.menus.length);
    const opened = await menus();
    await few("menu of the map", async () => {
      await page.mouse.click(...free, { button: "right" });
      await alsoOne(page);
    });
    assert.equal(await menus(), opened + 1);
    await few("search opens", () => page.keyboard.press("Control+f"));
    await few("search closes", () => page.keyboard.press("Escape"));
    assert.deepEqual(errors, []);
  });
};
