// Exporting to PNG and PDF.
const assert = require("node:assert/strict");
const fs = require("node:fs");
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

  // ---------- What happens while the page is read for a picture ----------
  /** Opens a note whose map takes a second or more to read, and the tools for it in `window.during`. */
  const openLong = async () => {
    await open("?big=110");
    await page.evaluate(() => {
      const { view, log } = window.h;
      const { canvas } = view;
      canvas.expandAll();
      const read = window.getComputedStyle.bind(window);
      const during = (window.during = {
        /** How many nodes were read for a picture so far, on the map or in a copy of it. */
        nodes: 0,
        /** Called when the last element is read, the one that holds the nodes, once this many nodes have been read. */
        onEnd: null,
        all: Infinity,
        /** The export asked for last has ended. */
        over: false,
        pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        until: async (done) => {
          while (!done()) await during.pause(5);
        },
        messages: () => [...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].map((el) => el.textContent),
        /** Asks for a picture of the whole map. `ended` is the bytes of the file, or null when none was made. */
        start() {
          during.nodes = 0;
          during.over = false;
          const made = log.created.length;
          const ended = view.exportNode(canvas.editor.root, "png").then(() => {
            during.over = true;
            const [path] = log.created.slice(made);
            return path ? { path, bytes: new Uint8Array(log.files[path]).join() } : null;
          });
          return { ended, made: () => log.created.length > made };
        },
        /** Waits until some nodes have been read and most have not. */
        begun: () => during.until(() => during.nodes >= 20 || during.over),
        /** Waits until nothing has been read for a while. */
        still: async () => {
          for (let last = -1; last !== during.nodes; await during.pause(250)) last = during.nodes;
        },
      });
      window.getComputedStyle = (el, ...rest) => {
        if (el.classList.contains("mind-sweeper-node")) during.nodes++;
        if (el.classList.contains("mind-sweeper-world") && during.nodes >= during.all) during.onEnd?.();
        return read(el, ...rest);
      };
    });
    await settle();
  };

  await step("Export: working on while a picture is made does not reach it, is not held up and stays", async () => {
    await openLong();
    const seen = await page.evaluate(async () => {
      const { during } = window;
      const { view } = window.h;
      const { canvas } = view;
      const { root } = canvas.editor;
      const note = window.h.text();
      const live = (node) => canvas.stage.views.get(node.id)?.el;
      const last = root.children.at(-1);
      const leaf = last.children[0];
      const alone = await during.start().ended;
      const nodes = during.nodes;
      // What is done, how it shows on the map, and how it is undone for the next one
      const acts = {
        nothing: [() => {}, () => live(canvas.selected).classList.contains("is-selected"), () => {}],
        select: [() => canvas.parts.commands.select(last), () => live(last).classList.contains("is-selected"), () => {}],
        fold: [() => canvas.run("toggleFold", last), () => last.collapsed && !live(leaf), () => canvas.run("toggleFold", last)],
        type: [
          () => {
            canvas.run("edit", leaf);
            document.execCommand("insertText", false, "書きかけ");
          },
          () => document.querySelector(".mind-sweeper-field")?.textContent.includes("書きかけ") && window.h.text() === note,
          () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
        ],
        "change and undo": [
          () => {
            canvas.run("addChild", last);
            document.execCommand("insertText", false, "新しい");
            canvas.parts.commands.settleInput("exportImage");
          },
          () => window.h.text().includes("新しい"),
          () => canvas.run("undo"),
        ],
        "from outside": [
          () => view.setViewData(note + "\n# 外から\n", false),
          () => [...canvas.stage.world.querySelectorAll(".mind-sweeper-node")].some((el) => el.textContent.includes("外から")),
          () => view.setViewData(note, false),
        ],
        zoom: [() => canvas.parts.viewport.pinch(700, 400, 1.5, 30, 30), () => true, () => {}],
      };
      const results = {};
      for (const [name, [act, shows, back]] of Object.entries(acts)) {
        const picture = during.start();
        await during.begun();
        const early = during.nodes < nodes;
        act();
        const atOnce = shows();
        const { bytes } = await picture.ended;
        results[name] = { early, atOnce, stays: shows(), same: bytes === alone.bytes };
        back();
        await during.pause(300);
      }
      return { results, note: window.h.text() === note, copies: document.querySelectorAll(".mind-sweeper-world").length };
    });
    const right = { early: true, atOnce: true, stays: true, same: true };
    assert.deepEqual(seen.results, Object.fromEntries(Object.keys(seen.results).map((name) => [name, right])));
    assert.deepEqual([seen.note, seen.copies], [true, 1]);
  });

  await step("Export: another note loaded while a picture is made does not reach it, and the picture is saved under the name of the first note", async () => {
    await openLong();
    const seen = await page.evaluate(async () => {
      const { during } = window;
      const { view } = window.h;
      const alone = await during.start().ended;
      const picture = during.start();
      await during.begun();
      // As when another note is opened in the tab
      view.file = { path: "別.md", basename: "別", extension: "md", parent: view.file.parent };
      view.setViewData("# 別のノート\n\n- 項目\n", true);
      await during.pause(50);
      const loaded = [...view.canvas.stage.world.querySelectorAll(".mind-sweeper-node")].map((el) => el.children[3].textContent);
      const { path, bytes } = await picture.ended;
      return { same: bytes === alone.bytes, path, loaded, last: during.messages().at(-1) };
    });
    assert.deepEqual(seen, {
      same: true, path: "検討メモ 1.png", loaded: ["別", "別のノート", "項目"], last: "エクスポートしました: 検討メモ 1.png",
    });
  });

  await step("Export: a view closed while the page is read makes no file, message or error; closed after that, the picture is still saved", async () => {
    // In Obsidian the pane leaves the page when its view is closed. The harness leaves it there, so both are looked at
    for (const leaves of [true, false]) {
      await openLong();
      const known = errors.length;
      const seen = await page.evaluate(async (leaves) => {
        const { during } = window;
        const { view } = window.h;
        const shown = [];
        const show = view.canvas.showMessage.bind(view.canvas);
        view.canvas.showMessage = (...args) => {
          const message = show(...args);
          const { set } = message;
          message.set = (...what) => {
            shown.push(what[0]);
            set(...what);
          };
          return message;
        };
        const close = () => {
          void view.onClose();
          if (leaves) view.containerEl.remove();
        };
        const picture = during.start();
        await during.begun();
        close();
        return { made: (await picture.ended)?.path ?? null, shown, left: view.containerEl.querySelectorAll(".mind-sweeper-root").length };
      }, leaves);
      assert.deepEqual(seen, { made: null, shown: [], left: 0 }, "leaves the page: " + leaves);
      assert.deepEqual(errors.slice(known), []);

      await openLong();
      const same = await page.evaluate(async (leaves) => {
        const { during } = window;
        const { view } = window.h;
        const alone = await during.start().ended;
        during.all = during.nodes;
        const picture = during.start();
        await new Promise((resolve) => (during.onEnd = () => setTimeout(resolve)));
        const early = !picture.made();
        void view.onClose();
        if (leaves) view.containerEl.remove();
        return [early, (await picture.ended)?.bytes === alone.bytes];
      }, leaves);
      assert.deepEqual(same, [true, true], "leaves the page: " + leaves);
      assert.deepEqual(errors.slice(known), []);
    }
  });

  await step("Export: it waits while another tab is in front of the map, goes on when the map is shown again, and is given up when the tab is closed", async () => {
    await openLong();
    const known = errors.length;
    const seen = await page.evaluate(async () => {
      const { during } = window;
      const { view } = window.h;
      // As Obsidian hides the pane of a tab that is behind another one
      const hide = (on) => (view.containerEl.style.display = on ? "none" : "");
      const alone = await during.start().ended;
      const nodes = during.nodes;
      const results = {};
      for (const when of ["during", "twice", "before"]) {
        if (when === "before") hide(true);
        const picture = during.start();
        for (let times = when === "twice" ? 2 : 1; times; times--) {
          if (when !== "before") {
            during.nodes = 0;
            await during.begun();
            hide(true);
          }
          await during.still();
          results[when] = { waits: !picture.made() && during.nodes < nodes, message: during.messages().at(-1) };
          hide(false);
        }
        results[when].same = (await picture.ended).bytes === alone.bytes;
      }
      // Closed while it is hidden
      const picture = during.start();
      await during.begun();
      hide(true);
      await during.still();
      void view.onClose();
      results.closed = (await picture.ended)?.path ?? null;
      return results;
    });
    const waited = { waits: true, message: "エクスポートしています…", same: true };
    assert.deepEqual(seen, { during: waited, twice: waited, before: waited, closed: null });
    assert.deepEqual(errors.slice(known), []);
  });

  await step("Export: an export that waits goes on when the tab was moved to another window meanwhile, also when that window is closed again", async () => {
    for (const back of [false, true]) {
      await openLong();
      const seen = await page.evaluate(async (back) => {
        const { during } = window;
        const { view } = window.h;
        const { containerEl } = view;
        const { parentElement } = containerEl;
        const alone = await during.start().ended;
        // A frame stands in for the other window: it has a document, observers and timers of its own
        const frame = document.createElement("iframe");
        frame.style.cssText = `position:fixed;inset:0;width:${innerWidth}px;height:${innerHeight}px;border:0`;
        document.body.appendChild(frame);
        const other = frame.contentDocument;
        for (const el of document.querySelectorAll("style, link[rel=stylesheet]")) {
          const copy = other.importNode(el, true);
          if (el.href) copy.href = el.href;
          const loaded = el.href && new Promise((resolve) => (copy.onload = resolve));
          other.head.appendChild(copy);
          await loaded;
        }
        other.documentElement.className = document.documentElement.className;
        other.body.className = document.body.className;
        const picture = during.start();
        await during.begun();
        containerEl.style.display = "none";
        await during.still();
        other.body.appendChild(containerEl);
        await during.still();
        const waits = !picture.made();
        if (back) {
          parentElement.appendChild(containerEl);
          frame.remove();
        }
        containerEl.style.display = "";
        const ended = await Promise.race([picture.ended, during.pause(15000)]);
        return { waits, same: ended?.bytes === alone.bytes };
      }, back);
      assert.deepEqual(seen, { waits: true, same: true }, "moved back: " + back);
    }
    await open();
  });

  await step("Export: what is drawn in a shadow root is in the picture, with its style sheets, its canvases and a shadow root inside it", async () => {
    await open();
    const found = await page.evaluate(async () => {
      const { canvas } = window.h.view;
      // A custom element that fills its own shadow root when it is made, also when it is copied
      customElements.define("test-box", class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" }).innerHTML = "<div style='width:40px;height:20px;background:rgb(1,2,3)'></div>";
        }
      });
      const box = (color) => `<div style="width:40px;height:20px;background:${color}"></div>`;
      // As another plugin can draw into a code block
      const node = canvas.editor.root.children.find((n) => n.text === "操作");
      const title = canvas.stage.views.get(node.id).titleEl;
      const host = title.appendChild(document.createElement("div"));
      const shadow = host.attachShadow({ mode: "open" });
      shadow.innerHTML = box("rgb(200,0,100)") + "<p></p><canvas width='40' height='20' style='display:block'></canvas><section></section>";
      const sheet = new CSSStyleSheet();
      sheet.replaceSync("p { margin: 0; width: 40px; height: 20px; background: rgb(0,100,200) }");
      shadow.adoptedStyleSheets = [sheet];
      const context = shadow.querySelector("canvas").getContext("2d");
      context.fillStyle = "rgb(0,200,100)";
      context.fillRect(0, 0, 40, 20);
      shadow.querySelector("section").attachShadow({ mode: "open" }).innerHTML = box("rgb(100,0,200)");
      const custom = title.appendChild(document.createElement("test-box"));
      custom.shadowRoot.innerHTML = box("rgb(200,100,0)");
      canvas.parts.layout.schedule();
      const image = await canvas.exportImage(node);
      const { data } = image.canvas.getContext("2d").getImageData(0, 0, image.canvas.width, image.canvas.height);
      const count = (color) => {
        let pixels = 0;
        for (let i = 0; i < data.length; i += 4) if (color.every((c, k) => Math.abs(data[i + k] - c) < 3)) pixels++;
        return pixels;
      };
      // Each box is 40 by 20 at twice the resolution. The last one is what the custom element draws by itself
      return [[200, 0, 100], [0, 100, 200], [0, 200, 100], [100, 0, 200], [200, 100, 0], [1, 2, 3]].map((color) => count(color) / (80 * 40));
    });
    assert.deepEqual(found.map((share) => Math.round(share * 10) / 10), [1, 1, 1, 1, 1, 0]);
    await open();
  });

  await step("Export: thumbnails of images, gifs and videos are in the picture, as they are first loaded and as reduced copies", async () => {
    await open();
    // The drawing tool cannot read the fixtures of a page opened as a file, so they are put in the vault as imported files
    const files = Object.entries({ "構成図.png": "diagram.png", "操作.gif": "anim.gif", "demo.mp4": "clip.webm" });
    const contents = files.map(([name, file]) => [name, fs.readFileSync(path.join(__dirname, "../fixtures", file)).toString("base64")]);
    await page.evaluate(async (contents) => {
      for (const [name, data] of contents) await window.h.app.vault.createBinary(name, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
    }, contents);
    for (const kinds of [["img", "canvas", "video"], ["canvas", "canvas", "canvas"]]) {
      await page.evaluate(() => window.h.view.setViewData("- 図 ![[構成図.png]]\n- 操作 ![[操作.gif]]\n- デモ ![[demo.mp4]]\n", true));
      const thumbs = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-thumb")].map((el) => el.firstChild.localName));
      await page.waitForFunction(() => {
        const all = [...document.querySelectorAll(".mind-sweeper-thumb")].map((el) => el.firstChild);
        return all.length === 3 && all[1].localName === "canvas" && all.every((el) => el.localName === "canvas" || el.naturalWidth || (el.readyState >= 2 && !el.seeking));
      });
      // The second time they are painted from their copies, which are made a moment after the first loading
      await page.waitForFunction(() => window.h.view.canvas.parts.thumbs.copies.size === 3);
      await settle();
      assert.deepEqual(await thumbs(), kinds);
      const found = await page.evaluate(async () => {
        const { canvas } = await window.h.view.canvas.exportImage();
        const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
        const near = (color) => {
          let count = 0;
          for (let i = 0; i < data.length; i += 4) if (color.every((c, k) => Math.abs(data[i + k] - c) < 12)) count++;
          return count > 400;
        };
        // The triangle of the image, the square of the gif, and the square of the video
        return [[31, 138, 112], [217, 83, 79], [245, 194, 76]].map(near);
      });
      assert.deepEqual(found, [true, true, true], kinds.join());
    }
    await open();
  });

  await step("Export: a video and a gif of the vault, which has another origin than the page, are in the picture from the first time they are shown", async () => {
    await open();
    // Answered as the vault's files are: another origin, which allows reading to who asks for it
    const VAULT = "https://vault.test/";
    await page.route(VAULT + "**", (route) => route.fulfill({ path: path.join(__dirname, "../fixtures", path.basename(new URL(route.request().url()).pathname)) }));
    const found = await page.evaluate(async (address) => {
      const { vault } = window.h.app;
      const resource = vault.getResourcePath;
      vault.getResourcePath = (file) => address + resource(file);
      window.h.view.setViewData("- 操作 ![[操作.gif]]\n- デモ ![[demo.mp4]]\n", true);
      const { canvas } = await window.h.view.canvas.exportImage();
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      // The square of the gif, and the square of the video
      return [[217, 83, 79], [245, 194, 76]].map((color) => {
        let count = 0;
        for (let i = 0; i < data.length; i += 4) if (color.every((c, k) => Math.abs(data[i + k] - c) < 12)) count++;
        return count > 400;
      });
    }, VAULT);
    assert.deepEqual(found, [true, true]);
    await page.unroute(VAULT + "**");
    await open();
  });

  await step("Export: a formula is drawn in its own font, uncut. No other font and no style sheet with an address is asked for", async () => {
    await open();
    // As MathJax draws a formula: each character placed by the measures of the font. In box.ttf (made for this test) "E" is a black box
    // of 0.7em on the baseline, and a line has hardly any height
    const font = fs.readFileSync(path.join(__dirname, "../fixtures/box.ttf")).toString("base64");
    const found = await page.evaluate(async (font) => {
      const { canvas } = window.h.view;
      const file = () => URL.createObjectURL(new Blob([Uint8Array.from(atob(font), (c) => c.charCodeAt(0))]));
      const [formula, theme] = [file(), file()];
      const style = document.head.appendChild(document.createElement("style"));
      style.textContent = `
        @font-face { font-family: MJXTEST; src: url("${formula}"); }
        @font-face { font-family: ThemeFont; src: url("${theme}"); }
        mjx-container { line-height: 0; }
        mjx-c { display: inline-block; clip-path: padding-box polygon(-1em -2px, calc(100% + 1em) -2px, calc(100% + 1em) calc(100% + 2px), -1em calc(100% + 2px)); font-family: MJXTEST, ThemeFont; font-size: 40px; color: rgb(200,0,100); }
        mjx-c::before { content: "E"; display: block; width: 0; padding: 28px 28px 0 0; }
        .theme-text { font-family: ThemeFont; }`;
      await Promise.all([document.fonts.load("40px MJXTEST"), document.fonts.load("40px ThemeFont")]);
      const node = canvas.editor.root.children.find((n) => n.text === "操作");
      const title = canvas.stage.views.get(node.id).titleEl;
      title.innerHTML = '<span class="theme-text">E</span><mjx-container><mjx-math><mjx-c></mjx-c></mjx-math></mjx-container>';
      canvas.parts.layout.schedule();
      const asked = [];
      const fetched = window.fetch;
      window.fetch = (address, ...rest) => {
        asked.push(String(address.url ?? address));
        return fetched(address, ...rest);
      };
      const image = await canvas.exportImage(node);
      window.fetch = fetched;
      const at = image.canvas.getContext("2d");
      const { data, width } = at.getImageData(0, 0, image.canvas.width, image.canvas.height);
      const box = { left: Infinity, top: Infinity, right: -1, bottom: -1, count: 0 };
      for (let i = 0; i < data.length; i += 4) {
        if (![200, 0, 100].every((c, k) => Math.abs(data[i + k] - c) < 3)) continue;
        const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
        Object.assign(box, { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y), count: box.count + 1 });
      }
      style.remove();
      return { asked: asked.map((address) => (address === formula ? "formula" : address)), w: box.right - box.left + 1, h: box.bottom - box.top + 1, count: box.count, left: canvas.stage.world.parentElement.parentElement.querySelectorAll(".mind-sweeper-export-copy").length };
    }, font);
    assert.deepEqual(found.asked, ["formula"]);
    // 28px on a side at twice the resolution, give or take the edge
    assert.ok(Math.abs(found.w - 56) <= 2 && Math.abs(found.h - 56) <= 2 && found.count > 54 * 54, JSON.stringify(found));
    assert.equal(found.left, 0);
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
      target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.right - 1, clientY: r.y + 4 }));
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
