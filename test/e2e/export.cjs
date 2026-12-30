// Exporting to PNG and PDF.
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({
  step, shots, page, open, text, saves, notices, settle, need, select, selected, key, editing, foldSize, pan, SAMPLE, pick, scale,
  action,
  errors,
}) => {
  // ---- Export
  await open();
  const exported = async (name) => {
    await page.waitForFunction((n) => window.h.log.toasts.includes("エクスポートしました: " + n), name);
    return page.evaluate(async (n) => {
      const bytes = new Uint8Array(window.h.log.files[n]);
      const head = String.fromCharCode(...bytes.slice(0, 8));
      if (!n.endsWith(".png")) return { head, text: Array.from(bytes.slice(0, 600), (c) => String.fromCharCode(c)).join("") };
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      window.exportedCanvas = context;
      return { head, width: bitmap.width, height: bitmap.height };
    }, name);
  };
  /** The box around a set of nodes at 100% size. */
  const union = (titles) =>
    page.evaluate((list) => {
      const s = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a;
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const el of document.querySelectorAll(".mind-sweeper-node")) {
        if (list && !list.includes(el.children[3].textContent.trim().split("\n")[0])) continue;
        const r = el.getBoundingClientRect();
        x1 = Math.min(x1, r.left); y1 = Math.min(y1, r.top); x2 = Math.max(x2, r.right); y2 = Math.max(y2, r.bottom);
      }
      return { w: (x2 - x1) / s, h: (y2 - y1) / s };
    }, titles);
  const pixel = (x, y) => page.evaluate(([px, py]) => Array.from(window.exportedCanvas.getImageData(px, py, 1, 1).data), [x, y]);
  /** The box (in pixels) around the non-background pixels of the picture. */
  const inked = () =>
    page.evaluate(() => {
      const c = window.exportedCanvas.canvas;
      const d = window.exportedCanvas.getImageData(0, 0, c.width, c.height).data;
      let x1 = c.width, y1 = c.height, x2 = -1, y2 = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) continue;
        if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
      }
      return { x1, y1, x2, y2, w: c.width, h: c.height };
    });

  await step("Export: a branch to PNG. Only the branch's nodes are drawn, at twice the resolution of 100% size. The selection color and the line from the parent are not drawn", async () => {
    await action("maximize").click();
    await settle();
    const zoom = await scale();
    const view = await pan();
    const saved = await saves();
    const b = await need("操作");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    const png = await exported("検討メモ - 操作.png");
    assert.equal(png.head, "\x89PNG\r\n\x1a\n");
    const branch = ["操作", "キーボード", "Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集", "マウス", "ドラッグで移動", "ホイールでスクロール"];
    const size = await union(branch);
    // 24px of padding on each side
    assert.ok(Math.abs(png.width - Math.ceil(size.w + 48) * 2) <= 2 && Math.abs(png.height - Math.ceil(size.h + 48) * 2) <= 2, JSON.stringify([png, size]));
    // The picture is drawn (filling the inside of the padding). No line from the parent appears in the left padding
    const ink = await inked();
    assert.ok(ink.x1 >= 46 && ink.x1 <= 52 && ink.y1 >= 46 && ink.y1 <= 64, JSON.stringify(ink));
    assert.ok(ink.x2 >= ink.w - 52 && ink.x2 <= ink.w - 46 && ink.y2 >= ink.h - 52 && ink.y2 <= ink.h - 44, JSON.stringify(ink));
    // The corner pixel is the background color
    assert.deepEqual(await pixel(2, 2), [255, 255, 255, 255]);
    // Selection, zoom, position and the note do not change
    assert.equal(await selected(), "操作");
    assert.ok((await need("操作")).cls.includes("is-selected"));
    assert.equal(await scale(), zoom);
    assert.deepEqual(await pan(), view);
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), saved);
    await page.evaluate(() => {
      const c = window.exportedCanvas.canvas;
      c.style.cssText = "position:fixed;left:0;top:0;z-index:9999;border:1px solid #ccc;width:" + c.width / 2 + "px";
      document.body.appendChild(c);
    });
    await page.screenshot({ path: path.join(shots, "25-export-branch.png") });
    await page.evaluate(() => window.exportedCanvas.canvas.remove());
  });

  await step("Export: the branch of the selected bullet. No selection color; only the underline is drawn. The same name gets a number", async () => {
    const b = await need("Tab: 子ノード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    const png = await exported("検討メモ - Tab_ 子ノード.png");
    const size = await union(["Tab: 子ノード"]);
    assert.ok(Math.abs(png.width - Math.ceil(size.w + 48) * 2) <= 2 && Math.abs(png.height - Math.ceil(size.h + 48) * 2) <= 2, JSON.stringify([png, size]));
    // The inside of the node's top right is the background color, not the selection color
    assert.deepEqual(await pixel(png.width - 54, 51), [255, 255, 255, 255]);
    // The underline is only as wide as the node. It does not extend into the left padding
    const ink = await inked();
    assert.ok(ink.x1 >= 46, JSON.stringify(ink));
    assert.ok(ink.y2 >= png.height - 52, JSON.stringify(ink));
    // Exporting again adds a number
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - Tab_ 子ノード 1.png");
  });

  await step("Export: messages show at the bottom right of the map, not as Obsidian notices. A click or 5 seconds dismisses them", async () => {
    const noticed = await notices();
    // Clear the messages left by the previous checks
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    const b = await need("キーボード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - キーボード.png");
    assert.equal(await notices(), noticed);
    const toast = () =>
      page.evaluate(() => {
        const list = [...document.querySelectorAll(".mind-sweeper-root > .mind-sweeper-toasts > .mind-sweeper-toast:not(.is-leaving)")];
        const el = list.at(-1);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
        return {
          text: el.textContent, right: Math.round(root.right - r.right), bottom: Math.round(root.bottom - r.bottom), x: r.x + r.width / 2, y: r.y + r.height / 2,
          count: list.length, all: document.querySelectorAll(".mind-sweeper-toast").length, opacity: Number(getComputedStyle(el).opacity),
        };
      });
    const shown = await toast();
    const chosen = await selected();
    // They show 44px above the bottom edge so as not to overlap the status bar below
    assert.deepEqual([shown.text, shown.right, shown.bottom], ["エクスポートしました: 検討メモ - キーボード.png", 16, 44]);
    // The 'Exporting…' box turns into the result in place (one box). It is outside the exported range (.mind-sweeper-world)
    assert.equal(shown.all, 1);
    assert.ok(await page.evaluate(() => window.h.log.toasts.some((t) => t.startsWith("エクスポートしています"))));
    // It fades in and becomes opaque
    await page.waitForTimeout(350);
    assert.equal((await toast()).opacity, 1);
    assert.equal(await page.locator(".mind-sweeper-world .mind-sweeper-toast").count(), 0);
    // A click dismisses it. It fades out and then is gone. The map's selection does not change
    await page.mouse.click(shown.x, shown.y);
    assert.equal(await toast(), null);
    const leaving = await page.evaluate(() => {
      const el = document.querySelector(".mind-sweeper-toast.is-leaving");
      return el ? { opacity: Number(getComputedStyle(el).opacity), duration: getComputedStyle(el).transitionDuration } : null;
    });
    assert.ok(leaving && leaving.opacity > 0 && leaving.duration === "0.4s", JSON.stringify(leaving));
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".mind-sweeper-toast").count(), 0);
    assert.equal(await selected(), chosen);
    // It disappears after about 5 seconds
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - キーボード 1.png");
    // Right after showing it is still translucent (fade-in)
    const fresh = await page.evaluate(async () => {
      window.h.view.canvas.showMessage("試し", 0);
      const el = [...document.querySelectorAll(".mind-sweeper-toast")].at(-1);
      const first = Number(getComputedStyle(el).opacity);
      await new Promise((done) => setTimeout(done, 400));
      const later = Number(getComputedStyle(el).opacity);
      el.click();
      return { first, later };
    });
    assert.deepEqual(fresh, { first: 0, later: 1 });
    assert.ok(await toast());
    // Whether to fade is decided by the 'Animation' setting. The OS 'reduce motion' setting is not consulted
    // From showing to disappearing, record the opacity at every frame (a value other than 0 and 1 means it is fading)
    const watchMessage = (animate) =>
      page.evaluate(async (on) => {
        const wait = (ms) => new Promise((done) => setTimeout(done, ms));
        window.h.plugin.data.animate = on;
        await window.h.plugin.saveSettings();
        window.h.view.canvas.showMessage("試し", 0);
        const el = [...document.querySelectorAll(".mind-sweeper-toast")].at(-1);
        const first = Number(getComputedStyle(el).opacity);
        const seen = new Set();
        let run = true;
        const tick = () => {
          if (el.isConnected) seen.add(Number(getComputedStyle(el).opacity));
          if (run) requestAnimationFrame(tick);
        };
        tick();
        await wait(350);
        const shown = Number(getComputedStyle(el).opacity);
        el.click();
        await wait(50);
        const left = el.isConnected;
        await wait(600);
        run = false;
        window.h.plugin.data.animate = true;
        await window.h.plugin.saveSettings();
        return { first, faded: [...seen].some((v) => v > 0 && v < 1), shown, left, gone: !el.isConnected, reduce: matchMedia("(prefers-reduced-motion: reduce)").matches };
      }, animate);
    // Setting off: it shows and disappears at once, without passing through intermediate opacity
    assert.deepEqual(await watchMessage(false), { first: 1, faded: false, shown: 1, left: false, gone: true, reduce: false });
    // Setting on: it fades in and fades out
    assert.deepEqual(await watchMessage(true), { first: 0, faded: true, shown: 1, left: true, gone: true, reduce: false });
    // Even with the OS 'reduce motion' setting enabled, it fades if the setting is on
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.deepEqual(await watchMessage(true), { first: 0, faded: true, shown: 1, left: true, gone: true, reduce: true });
    await page.emulateMedia({ reducedMotion: null });
    await page.waitForTimeout(5000);
    assert.equal(await toast(), null);
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".mind-sweeper-toast").count(), 0);
  });

  await step("The fold dot of a heading: it straddles the box's right border (its center just outside the border) and is in front of the border. Pressing it toggles", async () => {
    await select("キーボード");
    await key("Space");
    await page.mouse.move(700, 10);
    await page.waitForTimeout(650);
    assert.equal(await foldSize("キーボード"), 8);
    const at = await page.evaluate(() => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === "キーボード");
      const r = el.getBoundingClientRect();
      const f = el.querySelector(".mind-sweeper-fold").getBoundingClientRect();
      const k = f.width / 16;
      // The dot's center is 7px from the hit area's left edge, vertically centered
      const x = f.left + 7 * k;
      const y = f.top + f.height / 2;
      // 3px outside the box's outer edge. The left edge of the 8px dot lines up with the inner edge of the border (1px in from the edge)
      return { dx: x - (r.right + 3 * k), dy: y - (r.top + r.height / 2), x, y, top: document.elementFromPoint(x, y).className };
    });
    assert.ok(Math.abs(at.dx) < 0.1 && Math.abs(at.dy) < 0.6, JSON.stringify(at));
    assert.equal(at.top, "mind-sweeper-fold");
    await page.screenshot({ path: path.join(shots, "28-heading-fold-dot.png") });
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.ok(!(await need("キーボード")).cls.includes("is-collapsed"));
    assert.equal(await text(), SAMPLE);
  });

  await step("Export: what is inside folds is not drawn. The whole map is exported from the root's menu. A PDF is one page", async () => {
    const open1 = await union(null);
    await select("仕様");
    await key("Space");
    const folded = await union(null);
    assert.ok(folded.h < open1.h);
    const root = await need("検討メモ");
    await page.mouse.click(root.x + 20, root.y + root.h / 2, { button: "right" });
    await pick("全体をエクスポート（PNG）");
    const png = await exported("検討メモ.png");
    assert.ok(Math.abs(png.width - Math.ceil(folded.w + 48) * 2) <= 2 && Math.abs(png.height - Math.ceil(folded.h + 48) * 2) <= 2, JSON.stringify([png, folded]));
    await page.mouse.click(root.x + 20, root.y + root.h / 2, { button: "right" });
    await pick("全体をエクスポート（PDF）");
    const pdf = await exported("検討メモ.pdf");
    assert.ok(pdf.head.startsWith("%PDF-1.4"));
    assert.ok(pdf.text.includes("/Count 1"));
    const box = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.text);
    assert.ok(Math.abs(Number(box[1]) - Math.ceil(folded.w + 48) * 0.75) < 1 && Math.abs(Number(box[2]) - Math.ceil(folded.h + 48) * 0.75) < 1, pdf.text);
    assert.ok(new RegExp(`/Width ${png.width} /Height ${png.height} `).test(pdf.text), pdf.text);
    await select("仕様");
    await key("Space");
    assert.equal(await text(), SAMPLE);
    // Chosen while editing, it commits first and then exports
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("!");
    await page.evaluate(() => window.h.view.exportNode(window.h.view.canvas.selected, "png"));
    await exported("検討メモ - F2_ 編集!.png");
    assert.equal(await editing(), 0);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Export: by default, the note's folder even where a dialog is available. With the 'Ask every time' setting it saves where chosen. Cancelling does nothing", async () => {
    await page.evaluate(() => {
      window.dialogLog = { asked: [], written: [], answer: { canceled: false, filePath: "C:/out/枝.png" } };
      window.require = (name) =>
        name === "electron"
          ? { remote: { dialog: { showSaveDialog: async (options) => (window.dialogLog.asked.push(options), window.dialogLog.answer) } } }
          : name === "fs"
            ? { promises: { writeFile: async (p, data) => void window.dialogLog.written.push([p, data.length]) } }
            : null;
    });
    const b = await need("マウス");
    // Default (the note's folder): no dialog is shown
    assert.equal(await page.evaluate(() => window.h.plugin.data.exportTo), "note");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - マウス.png");
    assert.deepEqual(await page.evaluate(() => [window.dialogLog.asked.length, window.dialogLog.written.length]), [0, 0]);
    // Ask every time
    await page.evaluate(() => (window.h.plugin.data.exportTo = "ask"));
    const created = await page.evaluate(() => window.h.log.created.length);
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await page.waitForFunction(() => window.h.log.toasts.includes("エクスポートしました: C:/out/枝.png"));
    const log = await page.evaluate(() => window.dialogLog);
    // Where the vault's location is unknown, only the name is filled in
    assert.deepEqual(log.asked, [{ defaultPath: "検討メモ - マウス.png", filters: [{ name: "PNG", extensions: ["png"] }] }]);
    assert.equal(log.written[0][0], "C:/out/枝.png");
    assert.ok(log.written[0][1] > 1000);
    // Cancel
    const noticed = await page.evaluate(() => window.h.log.toasts.filter((n) => !n.startsWith("エクスポートしています")).length);
    await page.evaluate(() => (window.dialogLog.answer = { canceled: true }));
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PDF）");
    await page.waitForFunction(() => window.dialogLog.asked.length === 2);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.dialogLog.written.length), 1);
    assert.equal(await page.evaluate(() => window.h.log.toasts.filter((n) => !n.startsWith("エクスポートしています")).length), noticed);
    assert.equal(await page.evaluate(() => window.h.log.created.length), created);
    // 'Exporting…' disappears on cancel too
    assert.equal(await page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].filter((t) => t.textContent.startsWith("エクスポートしています")).length), 0);
    // Where the vault's location is known, the dialog opens in the note's folder
    await page.evaluate(() => {
      const adapter = new window.h.FileSystemAdapter();
      adapter.getBasePath = () => "C:\\vault";
      window.h.app.vault.adapter = adapter;
      window.h.view.file.parent = { isRoot: () => false, path: "メモ/検討" };
    });
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PDF）");
    await page.waitForFunction(() => window.dialogLog.asked.length === 3);
    assert.equal(await page.evaluate(() => window.dialogLog.asked[2].defaultPath), "C:\\vault\\メモ\\検討\\検討メモ - マウス.pdf");
    await page.evaluate(() => {
      window.h.app.vault.adapter.getBasePath = () => "/home/me/vault/";
      window.h.view.file.parent = { isRoot: () => true, path: "/" };
    });
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PDF）");
    await page.waitForFunction(() => window.dialogLog.asked.length === 4);
    assert.equal(await page.evaluate(() => window.dialogLog.asked[3].defaultPath), "/home/me/vault/検討メモ - マウス.pdf");
    await page.evaluate(() => delete window.h.app.vault.adapter);
    // Even with Ask every time, where no dialog is available it is the note's folder
    await page.evaluate(() => delete window.require);
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - マウス 1.png");
    await page.evaluate(() => (window.h.plugin.data.exportTo = "note"));
  });

  await step("Export: with 'The out folder beside the note' it saves in the folder out, created with the first file; the same name gets a number there. The settings tab lists it second", async () => {
    await page.evaluate(() => {
      window.h.log.folders.length = 0;
      window.h.plugin.data.exportTo = "out";
    });
    const before = await page.evaluate(() => window.h.log.created.length);
    const b = await need("マウス");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    const png = await exported("out/検討メモ - マウス.png");
    assert.equal(png.head.slice(1, 4), "PNG");
    assert.deepEqual(await page.evaluate((n) => window.h.log.created.slice(n), before), ["out", "out/検討メモ - マウス.png"]);
    // The second time the folder is not created again, and the number is counted inside out
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PDF）");
    await exported("out/検討メモ - マウス.pdf");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("out/検討メモ - マウス 1.png");
    assert.deepEqual(await page.evaluate(() => window.h.log.folders.slice()), ["out"]);
    // A note inside a folder: out is beside that note
    await page.evaluate(() => {
      window.h.log.folders.length = 0;
      window.h.view.file.parent = { isRoot: () => false, path: "メモ/検討" };
    });
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("メモ/検討/out/検討メモ - マウス.png");
    assert.deepEqual(await page.evaluate(() => window.h.log.folders.slice()), ["メモ/検討/out"]);
    await page.evaluate(() => {
      window.h.view.file.parent = { isRoot: () => true, path: "/" };
      window.h.plugin.data.exportTo = "note";
      window.h.log.folders.length = 0;
    });
  });

  await step("Export: more than 2,000 visible nodes are refused with a message and nothing is made; a branch, and the whole with folds, export as before", async () => {
    await open("?big=2400");
    const limit = 2000;
    const refusal = "ノードが 2,000 個を超えるので、エクスポートできません。枝を折りたたむか、枝を選んでエクスポートしてください。";
    const shown = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].map((t) => t.textContent));
    const state = () =>
      page.evaluate(() => ({
        nodes: document.querySelectorAll(".mind-sweeper-node").length,
        created: window.h.log.created.length,
        transform: getComputedStyle(document.querySelector(".mind-sweeper-world")).transform,
        selected: document.querySelector(".mind-sweeper-node.is-selected")?.textContent ?? null,
      }));
    // Everything unfolded, whatever the note opened with
    await page.getByRole("button", { name: "すべて展開" }).click();
    await page.waitForTimeout(450);
    const before = await state();
    const note = await text();
    assert.ok(before.nodes > limit, "見えているノード: " + before.nodes);
    await page.evaluate(() => {
      window.dialogLog = { asked: [] };
      window.require = () => ({ remote: { dialog: { showSaveDialog: async (o) => (window.dialogLog.asked.push(o), { canceled: true }) } } });
      window.h.plugin.data.exportTo = "ask";
    });
    // The whole map
    await page.evaluate(() => {
      let top = window.h.view.canvas.selected;
      while (top.parent) top = top.parent;
      void window.h.view.exportNode(top, "pdf");
    });
    await page.waitForFunction((m) => [...document.querySelectorAll(".mind-sweeper-toast")].some((t) => t.textContent === m), refusal);
    // One message (the progress text changed in place), no dialog, no file, and the map as it was
    assert.deepEqual((await shown()).filter((m) => m.includes("エクスポート")), [refusal]);
    assert.equal(await page.evaluate(() => window.dialogLog.asked.length), 0);
    assert.deepEqual(await state(), before);
    assert.equal(await text(), note);
    await page.evaluate(() => {
      delete window.require;
      window.h.plugin.data.exportTo = "note";
    });
    // A branch of the same map
    await page.evaluate(() => {
      let top = window.h.view.canvas.selected;
      while (top.parent) top = top.parent;
      void window.h.view.exportNode(top.children.find((n) => n.text === "章 0"), "png");
    });
    await exported("検討メモ - 章 0.png");
    // The whole map once enough of it is folded
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await page.waitForTimeout(450);
    assert.ok((await state()).nodes <= limit);
    await page.evaluate(() => {
      let top = window.h.view.canvas.selected;
      while (top.parent) top = top.parent;
      void window.h.view.exportNode(top, "png");
    });
    await exported("検討メモ.png");
    // The message disappears like the other results
    await page.waitForFunction((m) => ![...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].some((t) => t.textContent === m), refusal, { timeout: 8000 });
  });

  await step("Export: the progress message has a spinner to the left of its text, also when the animation setting is off, and the result has none", async () => {
    await open();
    await page.evaluate(() => {
      const { canvas } = window.h.view;
      canvas.setOptions({ ...canvas.stage.options, animate: false });
      // Every state of the message, from the start of the export to its result
      const seen = (window.seen = []);
      const look = () => {
        const el = document.querySelector(".mind-sweeper-toast");
        if (!el) return;
        const ring = getComputedStyle(el, "::before");
        const range = document.createRange();
        range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const [turn] = el.getAnimations({ subtree: true }).filter((a) => a.animationName === "mind-sweeper-spin");
        const state = {
          text: el.textContent, ring: ring.content !== "none", turns: turn?.playState ?? null,
          // The place left free for the ring, between the padding of the box and the text
          room: Math.round(text.left - box.left - parseFloat(getComputedStyle(el).paddingLeft)), size: ring.width === "auto" ? 0 : parseFloat(ring.width),
        };
        if (JSON.stringify(seen.at(-1)) !== JSON.stringify(state)) seen.push(state);
      };
      new MutationObserver(look).observe(document.querySelector(".mind-sweeper-root"), { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
      let top = canvas.selected;
      while (top.parent) top = top.parent;
      void window.h.view.exportNode(top.children.find((n) => n.text === "操作"), "png");
    });
    await exported("検討メモ - 操作.png");
    await settle();
    const [progress, result, ...more] = await page.evaluate(() => window.seen);
    assert.deepEqual(more, []);
    assert.deepEqual([progress.text, progress.ring, progress.turns, progress.size], ["エクスポートしています…", true, "running", 15]);
    assert.equal(progress.room, progress.size + 8, JSON.stringify(progress));
    assert.deepEqual(result, { text: "エクスポートしました: 検討メモ - 操作.png", ring: false, turns: null, room: 0, size: 0 });
    // An ordinary message never has one
    await page.evaluate(() => window.h.view.canvas.showMessage("知らせ"));
    assert.equal(await page.evaluate(() => getComputedStyle([...document.querySelectorAll(".mind-sweeper-toast")].at(-1), "::before").content), "none");
    // It is not in the picture: the messages are outside what is drawn
    assert.equal(await page.locator(".mind-sweeper-world .mind-sweeper-toast, .mind-sweeper-world .mind-sweeper-busy").count(), 0);
  });

  await step("Export: two exports one right after the other have a message each, and each turns into its own result", async () => {
    await open();
    const ends = await page.evaluate(async () => {
      const { view, log } = window.h;
      const root = view.canvas.editor.root;
      const texts = () => [...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].map((el) => el.textContent);
      const [a, b] = ["操作", "仕様"].map((title) => view.exportNode(root.children.find((n) => n.text === title), "png"));
      const seen = [texts()];
      await a;
      seen.push(texts());
      await b;
      seen.push(texts());
      return { seen, created: log.created.slice(-2) };
    });
    const [first, second] = ["検討メモ - 操作.png", "検討メモ - 仕様.png"];
    const [busy, done] = ["エクスポートしています…", "エクスポートしました: "];
    assert.deepEqual(ends, { seen: [[busy, busy], [done + first, busy], [done + first, done + second]], created: [first, second] });
  });

  await step("Export: one that waits draws the map as it is when its turn comes, and commits the input field that is open then", async () => {
    await open();
    // The mark of a node that has just been folded grows for half a second, and a picture would catch it half way
    await page.addStyleTag({ content: ".mind-sweeper-fold::before { transition: none !important }" });
    const seen = await page.evaluate(async () => {
      const { canvas } = window.h.view;
      const of = (title) => canvas.editor.root.children.find((n) => n.text === title);
      const data = (image) => image.canvas.toDataURL();
      const before = data(await canvas.exportImage(of("操作")));
      // An input field is opened as soon as the export has been asked for, and typed in while the whole map is drawn
      const first = canvas.exportImage();
      const waiting = canvas.exportImage(of("操作"));
      canvas.run("edit", of("操作").children[0]);
      const open = !!document.querySelector(".mind-sweeper-field");
      document.execCommand("selectAll");
      document.execCommand("insertText", false, "- 書きかけの長い長い長い長い長い長い長い文字");
      await first;
      const picture = data(await waiting);
      const field = !!document.querySelector(".mind-sweeper-field");
      const text = window.h.text();
      const after = data(await canvas.exportImage(of("操作")));
      // One that is opened while the export, whose turn it is, waits for the map to settle
      canvas.parts.layout.schedule();
      const settling = canvas.exportImage(of("操作"));
      for (let i = 0; i < 20; i++) await Promise.resolve();
      canvas.run("edit", of("操作").children[0]);
      const late = !!document.querySelector(".mind-sweeper-field");
      const sameLate = data(await settling) === after && !document.querySelector(".mind-sweeper-field");
      // A fold changed while it waits
      const second = canvas.exportImage();
      const folded = canvas.exportImage(of("操作"));
      canvas.run("toggleFold", of("操作"));
      await second;
      const small = data(await folded);
      const alone = data(await canvas.exportImage(of("操作")));
      canvas.run("toggleFold", of("操作"));
      return { open, field, typed: text.includes("書きかけの長い"), changed: picture !== before, same: picture === after, late, sameLate, folds: small !== picture, sameFolded: small === alone };
    });
    assert.deepEqual(seen, { open: true, field: false, typed: true, changed: true, same: true, late: true, sameLate: true, folds: true, sameFolded: true });
  });

  await step("Export: the ones that wait when another note is loaded, or the view is closed, are given up without an error", async () => {
    for (const what of ["load", "close"]) {
      await open();
      const known = errors.length;
      await page.evaluate((what) => {
        const { view } = window.h;
        const [a, b, c] = view.canvas.editor.root.children;
        for (const node of [a, b, c]) view.canvas.run("exportPng", node);
        if (what === "load") view.setViewData("# 別のノート\n\n- 項目\n", true);
        else void view.onClose();
      }, what);
      await page.waitForTimeout(1500);
      assert.deepEqual(errors.slice(known), [], what);
      const { shown, created } = await page.evaluate(() => ({
        shown: [...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].map((el) => el.textContent),
        created: window.h.log.created.length,
      }));
      assert.equal(created, 0, what);
      assert.deepEqual(shown, what === "load" ? ["エクスポートできませんでした。"] : []);
      if (what === "load") {
        // An input field open on the new note is not touched, and the new note is exported as usual
        await page.evaluate(() => window.h.view.canvas.run("exportPng", window.h.view.canvas.editor.root.children[0]));
        await exported("検討メモ - 別のノート.png");
      }
    }
    await open();
  });

  await step("Messages: the progress of copying an imported file has the same spinner, and the result has none", async () => {
    await page.evaluate(() => {
      document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove());
      const { vault } = window.h.app;
      const create = vault.createBinary;
      vault.createBinary = async (...args) => {
        await new Promise((resolve) => (window.copyOn = resolve));
        vault.createBinary = create;
        return create(...args);
      };
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(4)], "大きい.pdf"));
      const target = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim() === "操作").children[3];
      const r = target.getBoundingClientRect();
      target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }));
    });
    const message = () =>
      page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-toast");
        return el && [el.textContent, getComputedStyle(el, "::before").animationName];
      });
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-toast"));
    assert.deepEqual(await message(), ["コピーしています…", "mind-sweeper-spin"]);
    await page.evaluate(() => window.copyOn());
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-toast")?.textContent.startsWith("コピーしました"));
    assert.deepEqual(await message(), ["コピーしました: 大きい.pdf", "none"]);
  });
};
