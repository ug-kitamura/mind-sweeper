// The map in another window than the one the plugin was loaded in, as in one of Obsidian's pop-out windows. The other window is an iframe
// with a document of its own (`?window=other` of the harness). `inside` runs there, `page.evaluate` in the window of the plugin.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async ({ step, shots, page, errors, __dirname, open, text, settle }) => {
  const NOTE = "- 図 ![[構成図.png]]\n- 操作 ![[操作.gif]]\n- 話 ![](https://youtu.be/abcdefghijk)\n- 後で <!-- 注 --> 直す\n\n| 場所 | 画像 |\n| --- | --- |\n| 表 | ![[wide.jpg]] と ![[demo.mp4]] |\n";
  const YOUTUBE = /^https:\/\/([^/]*\.)?(youtube-nocookie|ytimg)\.com\//;
  await page.route(YOUTUBE, (route) =>
    route.request().url().startsWith("https://i.ytimg.com/")
      ? route.fulfill({ contentType: "image/jpeg", body: fs.readFileSync(path.join(__dirname, "fixtures", "wide.jpg")) })
      : route.fulfill({ contentType: "text/html", body: "<body>player</body>" }),
  );
  await open("?window=other");
  const other = await (await page.$("#other-window")).contentFrame();
  const inside = (fn, arg) => other.evaluate(fn, arg);
  // Every address that is given to a picture or a video, and whether the element was in the other window by then. An element keeps the
  // prototype of the window it was created in, whichever that is
  await page.evaluate(() => {
    window.addresses = [];
    const { contentWindow } = document.querySelector("#other-window");
    for (const { prototype } of [window, contentWindow].flatMap((win) => [win.HTMLImageElement, win.HTMLMediaElement])) {
      const { get, set } = Object.getOwnPropertyDescriptor(prototype, "src");
      Object.defineProperty(prototype, "src", {
        configurable: true,
        get,
        set(value) {
          window.addresses.push([this.localName, this.ownerDocument === contentWindow.document]);
          set.call(this, value);
        },
      });
    }
  });
  const inOtherWindow = async (what) => {
    const addresses = await page.evaluate(() => window.addresses.splice(0));
    assert.deepEqual(addresses.filter(([, there]) => !there), [], what);
    assert.equal(await page.locator('[class*="mind-sweeper-"]').count(), 0, what + ": nothing in the window of the plugin");
    return addresses.map(([tag]) => tag);
  };
  /** The thumbnails, in document order: the kind, what shows it, the element around it, and the height at 100%. */
  const thumbs = () =>
    inside(() => [...document.querySelectorAll(".mind-sweeper-thumb")].map((t) => [t.dataset.kind, t.firstElementChild.localName, t.closest(".mind-sweeper-media, td").localName, t.offsetHeight]));
  const thumbsReady = () =>
    other.waitForFunction(() =>
      document.querySelectorAll(".mind-sweeper-thumb").length === 5 &&
      !document.querySelector('.mind-sweeper-root.is-loading, .mind-sweeper-thumb[data-kind="motion"] img') &&
      [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete && i.naturalWidth > 0) &&
      [...document.querySelectorAll(".mind-sweeper-thumb video")].every((v) => v.readyState >= 2));

  await step("Another window: the map is drawn there, with the thumbnails of a picture, a gif and videos, also in a table", async () => {
    await page.evaluate((note) => window.h.view.setViewData(note, true), NOTE);
    await thumbsReady();
    assert.deepEqual(await thumbs(), [
      ["image", "img", "div", 72], ["motion", "canvas", "div", 72], ["youtube", "img", "div", 72], ["image", "img", "td", 72], ["video", "video", "td", 72],
    ]);
    // The gif and the video are asked for twice: the fixtures of a page opened as a file may not be read, so the plain way follows
    assert.deepEqual((await inOtherWindow("first drawing")).sort(), ["img", "img", "img", "img", "img", "video", "video"]);
    // The texts around what took the place of a mark
    assert.deepEqual(await inside(() => [document.querySelector(".mind-sweeper-comment").parentElement.textContent, document.querySelector("td:last-child").textContent]), ["後で <!-- 注 --> 直す", " と "]);
    assert.equal(await inside(() => document.querySelectorAll(".mind-sweeper-edges > .mind-sweeper-edge").length), 5);
    assert.match(await inside(() => document.querySelector(".mind-sweeper-zoom").textContent), /^\d+%$/);
    await page.screenshot({ path: path.join(shots, "33-other-window.png") });
    // Drawn again from the reduced copies
    await page.waitForFunction(() => window.h.view.canvas.parts.thumbs.copies.size === 4);
    await page.evaluate((note) => window.h.view.setViewData(note, true), NOTE);
    await thumbsReady();
    assert.deepEqual((await thumbs()).map(([, tag]) => tag), ["canvas", "canvas", "img", "canvas", "canvas"]);
    assert.deepEqual(await inOtherWindow("from the copies"), ["img"]);
    assert.equal(await text(), NOTE);
  });

  await step("Another window: the viewer and the help cover that window. The next picture is read ahead there, and YouTube's player loads there", async () => {
    const shown = () =>
      inside(() => {
        const media = document.querySelector(".mind-sweeper-viewer-media");
        return [media.localName, media.dataset.kind, document.querySelector(".mind-sweeper-viewer-count").textContent, document.activeElement?.className];
      });
    await other.locator(".mind-sweeper-thumb").first().click();
    await settle();
    assert.deepEqual(await shown(), ["img", "image", "1 / 5", "mind-sweeper-viewer"]);
    // The pictures before and after it, read ahead. The one before is a video
    await page.waitForFunction(() => {
      const ready = [...window.h.view.canvas.parts.thumbs.viewer.ready.values()];
      return ready.length === 2 && ready.every((img) => img.complete && img.naturalWidth > 0);
    });
    assert.ok(
      await page.evaluate(() => [...window.h.view.canvas.parts.thumbs.viewer.ready.values()].every((img) => img.ownerDocument === document.querySelector("#other-window").contentDocument)),
    );
    assert.equal(await inside(() => document.querySelectorAll(".mind-sweeper-viewer-stage > *").length), 1);
    await page.keyboard.press("ArrowRight");
    assert.deepEqual(await shown(), ["img", "motion", "2 / 5", "mind-sweeper-viewer"]);
    assert.ok(await inside(() => document.querySelector(".mind-sweeper-viewer-media").naturalWidth > 0));
    await page.keyboard.press("ArrowRight");
    await other.waitForFunction(() => document.querySelector(".mind-sweeper-viewer-media img")?.naturalWidth > 0);
    assert.deepEqual(await shown(), ["div", "youtube", "3 / 5", "mind-sweeper-viewer"]);
    await other.locator(".mind-sweeper-viewer-play").click();
    const player = await (await other.waitForSelector(".mind-sweeper-viewer-media > iframe")).contentFrame();
    await player.waitForFunction(() => document.body?.textContent === "player");
    assert.equal(await inside(() => document.querySelectorAll(".mind-sweeper-viewer-media > *, .mind-sweeper-viewer-play").length), 1);
    // The video of the table
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await other.waitForFunction(() => document.querySelector("video.mind-sweeper-viewer-media")?.readyState >= 2);
    assert.deepEqual(await shown(), ["video", "video", "5 / 5", "mind-sweeper-viewer"]);
    await inOtherWindow("the viewer");
    await page.keyboard.press("Escape");
    assert.equal(await inside(() => document.querySelectorAll(".mind-sweeper-viewer").length), 0);
    await other.locator('.mock-action[data-icon="mind-sweeper-help-icon"]').click();
    await settle();
    assert.ok(await other.locator(".mind-sweeper-help-panel").isVisible());
    await inOtherWindow("the help");
    await page.keyboard.press("Escape");
    assert.equal(await other.locator(".mind-sweeper-help").count(), 0);
  });

  await step("Another window: an export has the pictures in it, and its message shows in that window", async () => {
    // The files of the test page cannot be read for a picture, so the pictures are drawn from their reduced copies. The video gets an address
    // that can be read, and has no copy under it: the copy of the map gets a canvas with its present frame
    await page.evaluate(
      async ([note, clip]) => {
        const address = URL.createObjectURL(await (await fetch(clip)).blob());
        const { vault } = window.h.app;
        const path = vault.getResourcePath;
        vault.getResourcePath = (file) => (file.name === "demo.mp4" ? address : path(file));
        window.h.view.setViewData(note, true);
      },
      [NOTE, "data:video/webm;base64," + fs.readFileSync(path.join(__dirname, "fixtures", "clip.webm")).toString("base64")],
    );
    await thumbsReady();
    assert.deepEqual((await thumbs()).map(([, tag]) => tag), ["canvas", "canvas", "img", "canvas", "video"]);
    await inOtherWindow("drawn again");
    await other.locator(".mind-sweeper-node").first().click({ button: "right" });
    await page.evaluate(() => window.h.log.menus.at(-1).items.find((i) => i.title === "全体をエクスポート（PNG）").run());
    await other.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-toast")].some((t) => t.textContent.startsWith("エクスポートしました")));
    const picture = await page.evaluate(async () => {
      const files = window.h.log.files;
      const bytes = files[Object.keys(files).at(-1)];
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      const frame = document.querySelector("#other-window").contentDocument;
      const zoom = new DOMMatrix(frame.defaultView.getComputedStyle(frame.querySelector(".mind-sweeper-world")).transform).a;
      const nodes = [...frame.querySelectorAll(".mind-sweeper-node")].map((n) => n.getBoundingClientRect());
      const [left, top] = [Math.min(...nodes.map((r) => r.left)), Math.min(...nodes.map((r) => r.top))];
      /** Where each thumbnail is in the picture: how many different colors, and the brightness near its left edge (the video is dark, an empty canvas is not). */
      return [...frame.querySelectorAll(".mind-sweeper-thumb")].map((t) => {
        const r = t.getBoundingClientRect();
        const at = (v, from) => Math.round(((v - from) / zoom + 24) * 2);
        const [w, h] = [Math.round((r.width / zoom) * 2), Math.round((r.height / zoom) * 2)];
        const { data } = context.getImageData(at(r.left, left), at(r.top, top), w, h);
        const colors = new Set();
        for (let i = 0; i < data.length; i += 4) colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
        const i = (Math.round(h / 2) * w + 12) * 4;
        return { colors: colors.size, bright: Math.max(data[i], data[i + 1], data[i + 2]) };
      });
    });
    assert.equal(picture.length, 5);
    assert.ok(picture.every(({ colors }) => colors > 60) && picture[4].bright < 100, JSON.stringify(picture));
    // The drawing tool makes pictures of its own, in the window of the plugin, that are never shown: only the elements are looked at here
    assert.equal(await page.locator('[class*="mind-sweeper-"]').count(), 0);
    assert.equal(await inside(() => document.querySelectorAll(".mind-sweeper-export-copy").length), 0);
    assert.deepEqual(errors, []);
  });
  await page.unroute(YOUTUBE);

  const MIXED = "- 点\n- [ ] 箱\n\n1. 番号\n\n# 見出し\n\n- 長い gjpq\n";
  /** Where the kind labels are in their nodes (at 100%), read in a page or a frame. */
  const labels = (where) =>
    where.evaluate(() => {
      const zoom = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a;
      return [...document.querySelectorAll(".mind-sweeper-dot, .mind-sweeper-check-icon, .mind-sweeper-label[data-label='1.']")].map((el) => {
        const [r, n] = [el, el.closest(".mind-sweeper-node")].map((e) => e.getBoundingClientRect());
        return [r.left - n.left, r.top - n.top, r.width, r.height, n.height].map((v) => Math.round((v / zoom) * 10) / 10);
      });
    });
  const show = async () => {
    await page.evaluate((note) => window.h.view.setViewData(note, true), MIXED);
    await settle();
  };

  await step("Another window: the dot of a bullet, the box and the number are where they are in the window of the app", async () => {
    await open();
    await show();
    const here = await labels(page);
    assert.equal(here.length, 4);
    await open("?window=other");
    await show();
    const there = await (await page.$("#other-window")).contentFrame();
    // As in a pop-out window, the page has no doctype
    assert.equal(await there.evaluate(() => document.compatMode), "BackCompat");
    assert.deepEqual(await labels(there), here);
  });

  await step("Another window: right after a map was moved, and moved back, the help and the viewer open in the window it is in", async () => {
    await open();
    await page.evaluate(() => window.h.view.setViewData("- 図 ![[構成図.png]]\n", true));
    const both = () =>
      page.evaluate(() => [document, document.querySelector("#other-window")?.contentDocument].map((doc) => doc?.querySelectorAll(".mind-sweeper-help, .mind-sweeper-viewer").length ?? 0));
    const seen = async () => {
      const counts = [];
      await page.evaluate(() => window.h.view.canvas.toggleHelp());
      counts.push(await both());
      await page.evaluate(() => window.h.view.canvas.toggleHelp());
      counts.push(await both());
      await page.evaluate(() => {
        const [thumb] = window.h.view.canvas.stage.world.querySelectorAll(".mind-sweeper-thumb");
        const { thumbs } = window.h.view.canvas.parts;
        thumbs.openViewer(window.h.view.canvas.stage.nodeFrom(thumb), 0);
      });
      counts.push(await both());
      await page.evaluate(() => window.h.view.canvas.parts.thumbs.closeViewer());
      return counts;
    };
    assert.deepEqual(await seen(), [[1, 0], [0, 0], [1, 0]]);
    await page.evaluate(() => window.h.moveToOtherWindow());
    await settle();
    assert.deepEqual(await seen(), [[0, 1], [0, 0], [0, 1]]);
    await page.evaluate(() => window.h.moveBack());
    await settle();
    assert.deepEqual(await seen(), [[1, 0], [0, 0], [1, 0]]);
    await open();
  });

  await step("Another window: after a map was moved, and moved back, its thumbnails are on new canvases with the same pictures", async () => {
    // A browser can leave a canvas that was moved to another window blank. The test browser does not, so the elements are compared
    await open();
    const note = "- 操作 ![[操作.gif]]\n\n| 画像 |\n| --- |\n| ![[操作.gif]] と ![[構成図.png]] |\n";
    await page.evaluate((text) => window.h.view.setViewData(text, true), note);
    const ready = () =>
      page.waitForFunction(() => {
        const { stage, parts } = window.h.view.canvas;
        return parts.thumbs.copies.size === 2 && stage.world.querySelectorAll(".mind-sweeper-thumb").length === 3;
      });
    await ready();
    // Drawn again, now from the reduced copies, which can be read back
    await page.evaluate((text) => window.h.view.setViewData(text, true), "- 別\n");
    await page.evaluate((text) => window.h.view.setViewData(text, true), note);
    await ready();
    /** For each thumbnail: whether its canvas is another one than at the last look, how many canvases it has, its picture, and whether that is empty. */
    const look = () =>
      page.evaluate(() => {
        const before = window.canvases ?? [];
        const thumbs = [...window.h.view.canvas.stage.world.querySelectorAll(".mind-sweeper-thumb")];
        window.canvases = thumbs.map((t) => t.firstElementChild);
        return thumbs.map((t, i) => {
          const canvas = t.firstElementChild;
          const { width, height } = canvas;
          const picture = canvas.toDataURL();
          const empty = picture === Object.assign(document.createElement("canvas"), { width, height }).toDataURL();
          return { fresh: canvas !== before[i], count: t.querySelectorAll("canvas").length, picture, empty };
        });
      });
    const first = await look();
    assert.equal(first.length, 3);
    assert.ok(first.every(({ count, empty }) => count === 1 && !empty));
    assert.deepEqual((await look()).map(({ fresh }) => fresh), [false, false, false]);
    await page.evaluate(() => window.h.moveToOtherWindow());
    assert.deepEqual(await look(), first);
    await page.evaluate(() => window.h.moveBack());
    assert.deepEqual(await look(), first);
    await open();
  });
};
