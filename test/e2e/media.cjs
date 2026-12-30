// Images and videos, files brought in from outside and from the vault, the messages about them, the long press, links.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async ({
  step, shots, page, errors, __dirname, open, text, saves, notices, messages, shownMessages, settle, box, need, click, select,
  selected, key, type, editing, fieldText, pan, fitInfo, pick, field, centered, scale, MEDIA_SAMPLE, thumbs, viewer,
}) => {
  // ---------------------------------------------------------------- Images and videos
  await open();
  const loadMedia = async () => {
    await page.evaluate(() => window.h.view.setViewData(window.h.MEDIA_SAMPLE, true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    // Wait for thumbnails to load and for the re-layout
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete) && !document.querySelector('.mind-sweeper-thumb[data-kind="motion"] img'));
    // And for the reduced copies of all its files (the video's comes last), so that what is drawn afterwards never depends on when a copy arrives
    await copiesKept();
    await page.waitForTimeout(300);
  };
  /** Waits until every vault file embedded in the note has its reduced copy and none is being made. An outside address never gets one. */
  const copiesKept = () =>
    page.waitForFunction(() => {
      const thumbs = window.h.view.canvas.parts.thumbs;
      return !thumbs.making.size && thumbs.allMedia().every((item) => /^https?:/.test(item.url) || thumbs.copies.has(item.url));
    });

  await step("Images and videos: embeds are shown as thumbnails and the syntax is removed from the text. Videos and gifs get a ▶. The file does not change", async () => {
    await loadMedia();
    assert.equal(await text(), MEDIA_SAMPLE);
    const one = await thumbs("構成の図");
    assert.deepEqual(one.map((t) => [t.kind, t.tag, t.play, t.h]), [["image", "IMG", false, 72]]);
    assert.equal(one[0].w, 96);
    const two = await thumbs("写真 と");
    assert.deepEqual(two.map((t) => [t.kind, t.play]), [["image", false], ["image", false]]);
    assert.ok(two[0].w <= 160 && two[0].x < two[1].x, JSON.stringify(two));
    assert.deepEqual((await thumbs("デモ")).map((t) => [t.kind, t.tag, t.play]), [["video", "VIDEO", true]]);
    // A gif is a still picture of its first frame
    assert.deepEqual((await thumbs("操作")).map((t) => [t.kind, t.tag, t.play]), [["motion", "CANVAS", true]]);
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-thumb video").paused), true);
    // Files not found, and anything inside code, do not become thumbnails
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 5);
    assert.equal(
      await page.evaluate(() => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.includes("と書く"));
        return el.children[3].textContent.includes("構成図.png") + "|" + el.querySelectorAll(".mind-sweeper-thumb").length;
      }),
      "true|0",
    );
    // Nodes do not overlap below thumbnails
    const a = await need("構成の図");
    const b = await need("写真 と");
    assert.ok(b.y >= a.y + a.h - 1, JSON.stringify([a, b]));
    await page.screenshot({ path: path.join(shots, "20-media.png") });
    // While editing, thumbnails are hidden and the original text is shown
    await select("構成の図");
    await key("F2");
    assert.equal(await fieldText(), "- 構成の図 ![[構成図.png]]");
    assert.equal(await page.locator(".mind-sweeper-node.is-editing .mind-sweeper-thumb:visible").count(), 0);
    await key("Escape");
    assert.equal(await text(), MEDIA_SAMPLE);
    assert.equal(await saves(), 0);
  });

  await step("Images and videos: clicking a thumbnail opens the viewer. The close button, a click outside and Esc close it", async () => {
    await select("構成の図");
    const [t] = await thumbs("構成の図");
    const before = await pan();
    // A thumbnail on a selected node does not start editing either
    await page.mouse.click(t.x, t.y);
    await settle();
    assert.equal(await editing(), 0);
    assert.deepEqual(await viewer(), {
      tag: "IMG", src: "diagram.png", controls: null, name: "構成図.png", count: "1 / 5", buttons: ["close", "prev", "next"], focused: true,
    });
    assert.deepEqual(await pan(), before);
    // The backdrop is very faint and the map behind is visible. Images have a backing
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-viewer")).backgroundColor), "rgba(0, 0, 0, 0.1)");
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-viewer-media")).backgroundColor), "rgba(0, 0, 0, 0)");
    await page.screenshot({ path: path.join(shots, "21-viewer.png") });
    // While the viewer is open, the map's keys do not work
    await key("Delete");
    await key("ArrowDown");
    assert.equal(await text(), MEDIA_SAMPLE);
    // A click on the image does not close it
    await page.mouse.click(700, 410);
    assert.ok(await viewer());
    await page.locator(".mind-sweeper-viewer-close").click();
    await settle();
    assert.equal(await viewer(), null);
    assert.ok(await page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-root")));
    assert.equal(await selected(), "構成の図");
    await key("ArrowDown");
    assert.equal(await selected(), "写真 と");
    // Opening from the 2nd thumbnail shows that image. A click outside closes it
    const two = await thumbs("写真 と");
    await page.mouse.click(two[1].x, two[1].y);
    await settle();
    assert.equal((await viewer()).count, "3 / 5");
    await page.mouse.click(30, 120);
    await settle();
    assert.equal(await viewer(), null);
    await page.mouse.click(two[0].x, two[0].y);
    await settle();
    assert.equal((await viewer()).name, "wide.jpg");
    await key("Escape");
    assert.equal(await viewer(), null);
    assert.equal(await text(), MEDIA_SAMPLE);
  });

  await step("Images and videos: previous and next cycle in document order, with no distinction between images and videos. The map behind jumps to that node", async () => {
    // Fold the heading that holds the next video, and zoom in
    await select("動き");
    await key("Space");
    await page.mouse.move(700, 500);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -150);
    await page.keyboard.up("Control");
    await settle();
    const zoom = await scale();
    const two = await thumbs("写真 と");
    await page.mouse.click(two[1].x, two[1].y);
    await settle();
    assert.equal((await viewer()).count, "3 / 5");
    await key("ArrowRight");
    // A video does not play just by opening. A ▶ shows at the center
    assert.deepEqual(await viewer(), {
      tag: "VIDEO", src: "clip.webm", controls: false, name: "demo.mp4", count: "4 / 5", buttons: ["close", "prev", "next"], focused: true,
    });
    const video = () =>
      page.evaluate(() => {
        const v = document.querySelector(".mind-sweeper-viewer video");
        const b = document.querySelector(".mind-sweeper-viewer-play");
        const r = (b ?? v).getBoundingClientRect();
        const f = v.getBoundingClientRect();
        return {
          paused: v.paused, controls: v.controls, started: v.played.length > 0, button: !!b,
          dx: Math.round(r.x + r.width / 2 - (f.x + f.width / 2)) || 0, dy: Math.round(r.y + r.height / 2 - (f.y + f.height / 2)) || 0,
        };
      });
    assert.deepEqual(await video(), { paused: true, controls: false, started: false, button: true, dx: 0, dy: 0 });
    assert.equal(await selected(), "デモ");
    assert.ok(!(await need("動き")).cls.includes("is-collapsed"));
    await centered("デモ");
    assert.equal(await scale(), zoom);
    await page.screenshot({ path: path.join(shots, "22-viewer-video.png") });
    // The ▶ circle is 16% of the video's shorter visible side (at least 24px). It changes along when Ctrl+wheel resizes the video
    const play = () =>
      page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const v = document.querySelector(".mind-sweeper-viewer video").getBoundingClientRect();
        const b = document.querySelector(".mind-sweeper-viewer-play").getBoundingClientRect();
        const i = document.querySelector(".mind-sweeper-viewer-play .mind-sweeper-line-icon").getBoundingClientRect();
        return { side: Math.min(v.width, v.height), w: b.width, h: b.height, icon: i.width };
      });
    const fits = (p) => Math.abs(p.w - Math.max(24, p.side * 0.16)) < 0.6 && Math.abs(p.h - p.w) < 0.1 && Math.abs(p.icon - p.w * 0.45) < 0.6;
    const play0 = await play();
    assert.ok(fits(play0), JSON.stringify(play0));
    const overVideo = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-viewer video").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(overVideo.x, overVideo.y);
    // Make it the largest (the sample video is small, so it starts at the lower limit of 24px)
    await page.keyboard.down("Control");
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const play1 = await play();
    assert.ok(play1.side > 600 && play1.w > 96 && play1.w > play0.w && fits(play1), JSON.stringify([play0, play1]));
    assert.deepEqual([(await video()).dx, (await video()).dy], [0, 0]);
    await page.screenshot({ path: path.join(shots, "26-viewer-play-large.png") });
    // Making it a little smaller makes the ▶ smaller too
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 400);
    await page.keyboard.up("Control");
    const play2 = await play();
    assert.ok(play2.side < play1.side && play2.w < play1.w && play2.w > 24 && fits(play2), JSON.stringify([play1, play2]));
    assert.deepEqual([(await video()).dx, (await video()).dy], [0, 0]);
    // Even at the smallest, it does not go below 24px
    await page.keyboard.down("Control");
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 300);
    await page.keyboard.up("Control");
    const play3 = await play();
    assert.ok(play3.side <= 144.5 && Math.abs(play3.w - 24) < 0.1 && fits(play3), JSON.stringify(play3));
    assert.deepEqual([(await video()).dx, (await video()).dy], [0, 0]);
    await page.screenshot({ path: path.join(shots, "27-viewer-play-small.png") });
    assert.equal(await scale(), zoom);
    // Pressing ▶ starts playback and shows the controls. The viewer does not close
    await page.locator(".mind-sweeper-viewer-play").click();
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-viewer video").played.length > 0);
    const playing = await video();
    assert.deepEqual([playing.controls, playing.button, playing.started], [true, false, true]);
    assert.equal((await viewer()).focused, true);
    // Space toggles play and pause
    await page.evaluate(() => {
      const v = document.querySelector(".mind-sweeper-viewer video");
      v.loop = true;
      return v.play();
    });
    await key("Space");
    assert.equal((await video()).paused, true);
    await key("Space");
    assert.equal((await video()).paused, false);
    // Switching away and back starts from the stopped state again
    await key("ArrowLeft");
    await key("ArrowRight");
    assert.deepEqual([(await video()).paused, (await video()).button], [true, true]);
    await key("Space");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-viewer video").played.length > 0);
    assert.equal((await video()).button, false);
    await page.locator(".mind-sweeper-viewer-next").click();
    await settle();
    assert.deepEqual([(await viewer()).tag, (await viewer()).name, (await viewer()).focused], ["IMG", "操作.gif", true]);
    assert.equal(await page.locator(".mind-sweeper-viewer video").count(), 0);
    assert.equal(await selected(), "操作");
    // After the last comes the first, and before the first comes the last
    await key("ArrowRight");
    assert.equal((await viewer()).count, "1 / 5");
    assert.equal(await selected(), "構成の図");
    await centered("構成の図");
    await page.locator(".mind-sweeper-viewer-prev").click();
    await settle();
    assert.equal((await viewer()).count, "5 / 5");
    await key("ArrowLeft");
    assert.equal((await viewer()).tag, "VIDEO");
    await key("Escape");
    assert.equal(await selected(), "デモ");
    assert.equal(await text(), MEDIA_SAMPLE);
  });

  await step("Images and videos: dragging from a thumbnail moves the node. With only one, no previous and next buttons are shown", async () => {
    const [t] = await thumbs("デモ");
    const target = await need("構成の図");
    await page.mouse.move(t.x, t.y);
    await page.mouse.down();
    await page.mouse.move(t.x + 20, t.y - 20, { steps: 3 });
    await page.mouse.move(target.x + target.w - 6, target.y + target.h / 2, { steps: 6 });
    await page.mouse.up();
    await settle();
    assert.equal(await viewer(), null);
    assert.ok((await text()).includes("- 構成の図 ![[構成図.png]]\n  - デモ ![[demo.mp4]]\n"), await text());
    await key("Control+z");
    assert.equal(await text(), MEDIA_SAMPLE);
    await page.evaluate(() => window.h.view.setViewData("- 図 ![[構成図.png]]\n", true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading") && (document.querySelector(".mind-sweeper-thumb canvas") || document.querySelector(".mind-sweeper-thumb img")?.complete));
    await page.waitForTimeout(300);
    const [only] = await thumbs("図");
    await page.mouse.click(only.x, only.y);
    await settle();
    assert.deepEqual([(await viewer()).count, (await viewer()).buttons], ["1 / 1", ["close"]]);
    await key("ArrowRight");
    assert.equal((await viewer()).count, "1 / 1");
    await key("Escape");
    assert.equal(await viewer(), null);
  });


  await step("Images and videos: the viewer reads the previous and next pictures ahead and shows the kept element on switching. Videos and outside addresses are not read ahead", async () => {
    await loadMedia();
    /** The files kept ready by the viewer, and whether each has loaded. */
    const ready = () =>
      page.evaluate(() =>
        [...window.h.view.canvas.parts.thumbs.viewer.ready.entries()]
          .map(([url, img]) => url.replace(/^.*\//, "") + (img.complete && img.naturalWidth > 0 ? "" : " (loading)"))
          .sort(),
      );
    const readyIs = async (names) => {
      await page.waitForFunction((want) => {
        const all = [...window.h.view.canvas.parts.thumbs.viewer.ready.entries()];
        return all.length === want && all.every(([, img]) => img.complete && img.naturalWidth > 0);
      }, names.length);
      assert.deepEqual(await ready(), names);
    };
    /** Whether the picture on the screen is the element that was kept under that file name before the switch, and has loaded. */
    const keep = (name) =>
      page.evaluate((n) => {
        const kept = window.h.view.canvas.parts.thumbs.viewer.ready;
        window.__kept = [...kept.entries()].find(([url]) => url.endsWith(n))[1];
      }, name);
    const shownIsKept = () =>
      page.evaluate(() => {
        const img = document.querySelector(".mind-sweeper-viewer img");
        return [img === window.__kept, img.complete && img.naturalWidth > 0, img.style.width];
      });
    const [first] = await thumbs("構成の図");
    await page.mouse.click(first.x, first.y);
    await settle();
    assert.equal((await viewer()).count, "1 / 5");
    // The one shown, the one before (the last, a gif) and the one after
    await readyIs(["anim.gif", "diagram.png", "wide.jpg"]);
    await keep("wide.jpg");
    await key("ArrowRight");
    assert.equal((await viewer()).count, "2 / 5");
    assert.deepEqual(await shownIsKept(), [true, true, ""]);
    // The one before and the one after are the same file here (the png is embedded twice). The gif is let go
    await readyIs(["diagram.png", "wide.jpg"]);
    // A size set with Ctrl + wheel does not stay on the kept element
    await page.mouse.move(700, 410);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 100);
    await page.keyboard.up("Control");
    assert.notEqual((await shownIsKept())[2], "");
    await keep("diagram.png");
    await key("ArrowLeft");
    assert.equal((await viewer()).count, "1 / 5");
    assert.deepEqual(await shownIsKept(), [true, true, ""]);
    await keep("wide.jpg");
    await key("ArrowRight");
    assert.deepEqual(await shownIsKept(), [true, true, ""]);
    // A video that comes next is not read ahead
    await key("ArrowRight");
    assert.equal((await viewer()).count, "3 / 5");
    await page.waitForTimeout(200);
    await readyIs(["diagram.png", "wide.jpg"]);
    // On the video, the pictures on both sides are read at once
    await key("ArrowRight");
    assert.deepEqual([(await viewer()).tag, (await viewer()).count], ["VIDEO", "4 / 5"]);
    await readyIs(["anim.gif", "diagram.png"]);
    await keep("anim.gif");
    await key("ArrowRight");
    assert.deepEqual([(await viewer()).name, (await shownIsKept())[0]], ["操作.gif", true]);
    // Closing drops everything
    await key("Escape");
    assert.deepEqual(await ready(), []);

    // An outside address inside a folded branch is not requested while it is only a neighbor
    const requested = [];
    const onRequest = (r) => requested.push(r.url());
    page.on("request", onRequest);
    // The outside picture is answered here (the thumbnail on the map asks for it when the note loads, as before)
    const outside = "https://example.com/**";
    await page.route(outside, (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: fs.readFileSync(path.join(__dirname, "fixtures", "diagram.png")) }),
    );
    await page.evaluate(() => window.h.view.setViewData("- 図 ![[構成図.png]]\n- 外\n  - 絵 ![x](https://example.com/a.png)\n", true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await select("外");
    await key("Space");
    await settle();
    assert.ok(requested.some((u) => u.includes("example.com")), "the thumbnail on the map asked for it");
    requested.length = 0;
    const [only] = await thumbs("図");
    await page.mouse.click(only.x, only.y);
    await settle();
    assert.equal((await viewer()).count, "1 / 2");
    await page.waitForTimeout(300);
    assert.deepEqual(await ready(), ["diagram.png"]);
    assert.deepEqual(requested.filter((u) => u.includes("example.com")), []);
    await key("Escape");
    page.off("request", onRequest);
    await page.unroute(outside);
    await loadMedia();
  });

  await step("Images and videos: a thumbnail shown before is drawn again at once from its reduced copy, at its final size", async () => {
    await page.evaluate(() => (window.h.log.read.length = 0));
    await page.evaluate(() => window.h.view.canvas.parts.thumbs.dropCopies());
    await loadMedia();
    // The copies are made once the thumbnails have loaded: one per file (the png is embedded twice), the video from its first frame
    assert.equal(await page.evaluate(() => window.h.view.canvas.parts.thumbs.copies.size), 4);
    assert.deepEqual((await page.evaluate(() => window.h.log.read)).sort(), ["wide.jpg", "操作.gif", "構成図.png"]);
    // Sizes at 100%, whatever the zoom is
    const sizes = async () => {
      const zoom = (await fitInfo()).scale;
      const out = {};
      for (const title of ["構成の図", "写真 と", "デモ", "操作"]) out[title] = (await thumbs(title)).map((t) => [t.kind, t.play, Math.round(t.w / zoom), Math.round(t.h / zoom)]);
      return out;
    };
    const first = await sizes();
    // Fold everything and unfold: in the first frame that shows the nodes, the thumbnails are already painted, at the same size
    await page.evaluate(() => window.h.view.canvas.collapseAll());
    await settle();
    assert.equal(await box("構成の図"), null);
    const tags = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const look = () => {
            const shown = [...document.querySelectorAll(".mind-sweeper-root:not(.is-waiting) .mind-sweeper-node:not(.is-unplaced) .mind-sweeper-thumb")];
            if (shown.length < 5) return requestAnimationFrame(look);
            resolve(shown.map((t) => t.firstElementChild.tagName + ":" + Math.round(t.getBoundingClientRect().width / new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a)));
          };
          window.h.view.canvas.expandAll();
          requestAnimationFrame(look);
        }),
    );
    assert.deepEqual(tags, ["CANVAS:96", "CANVAS:" + first["写真 と"][0][2], "CANVAS:96", "CANVAS:" + first["デモ"][0][2], "CANVAS:" + first["操作"][0][2]]);
    // Nothing changes size afterwards
    await page.waitForTimeout(500);
    assert.deepEqual(await sizes(), first);
    // Nothing was read again
    assert.equal((await page.evaluate(() => window.h.log.read)).length, 3);
    // A canvas made from the file can be read back, so the export keeps it
    assert.deepEqual(
      await page.evaluate(() =>
        [...document.querySelectorAll('.mind-sweeper-thumb:not([data-kind="video"]) canvas')].map((c) => c.toDataURL().startsWith("data:image/png")),
      ),
      [true, true, true, true],
    );
    // A click opens the original in the viewer
    const [one] = await thumbs("構成の図");
    await page.mouse.click(one.x, one.y);
    await settle();
    assert.equal((await viewer()).count, "1 / 5");
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-viewer img").getAttribute("src")), "fixtures/diagram.png");
    await key("Escape");
    // An outside address is not read
    assert.equal(await page.evaluate(() => window.h.view.readMedia("https://example.com/a.png")), null);
    assert.equal(await text(), MEDIA_SAMPLE);

    // Now and then the first frame of a video cannot be read yet when the video reports it has loaded. Made to happen here:
    // the first two readings of the video fail the way the browser's do, and the copy is kept all the same
    await page.evaluate(() => {
      const real = window.createImageBitmap;
      window.frameReadings = [];
      window.createImageBitmap = (source, ...rest) => {
        if (!(source instanceof HTMLVideoElement)) return real(source, ...rest);
        window.frameReadings.push("asked");
        if (window.frameReadings.length <= 2) return Promise.reject(new DOMException("The image source is not usable.", "InvalidStateError"));
        window.createImageBitmap = real;
        return real(source, ...rest);
      };
      window.h.view.canvas.parts.thumbs.dropCopies();
    });
    await loadMedia();
    assert.equal(await page.evaluate(() => window.frameReadings.length), 3);
    assert.equal(await page.evaluate(() => window.h.view.canvas.parts.thumbs.copies.size), 4);
    // The video was loaded once more for it; drawn again, it comes from the copy
    assert.deepEqual((await thumbs("デモ")).map((t) => t.tag), ["VIDEO"]);
    await loadMedia();
    assert.deepEqual((await thumbs("デモ")).map((t) => [t.tag, t.play]), [["CANVAS", true]]);
    assert.deepEqual(errors, []);
  });

  await step("Images and videos: embeds inside tables and quotes also appear as thumbnails where they were written. Inside a code block they stay text", async () => {
    const BLOCKS = "- 前 ![[wide.jpg]]\n\n> 図 ![[構成図.png]] のとおり\n> 次の行\n\n| 場所 | 画像 |\n| --- | --- |\n| 表 | ![[構成図.png\\|80]] と ![[demo.mp4]] |\n\n```md\n![[構成図.png]]\n```\n";
    const saved = await saves();
    await page.evaluate((t) => window.h.view.setViewData(t, true), BLOCKS);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading") && document.querySelectorAll(".mind-sweeper-thumb").length === 4);
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete));
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const of = (kind) => document.querySelector(`.mind-sweeper-node[data-kind="${kind}"]`);
      const thumbs = (el) => [...el.querySelectorAll(".mind-sweeper-thumb")].map((t) => [t.dataset.kind, t.dataset.index, t.parentElement.tagName, t.offsetHeight]);
      const q = of("quote");
      const th = q.querySelector(".mind-sweeper-thumb");
      return {
        quote: thumbs(q),
        // It is between '図' and 'のとおり'
        around: [th.previousSibling.textContent.trim(), th.nextSibling.textContent.trim()],
        table: thumbs(of("table")),
        tableText: of("table").querySelector("td:last-child").textContent.trim(),
        code: thumbs(of("code")),
        codeText: of("code").textContent.trim(),
        marks: document.querySelector(".mind-sweeper-world").textContent.includes("\uE000"),
      };
    });
    assert.deepEqual(info, {
      quote: [["image", "0", "P", 72]],
      around: ["図", "のとおり"],
      table: [["image", "0", "TD", 72], ["video", "1", "TD", 72]],
      tableText: "と",
      code: [],
      codeText: "![[構成図.png]]",
      marks: false,
    });
    await page.screenshot({ path: path.join(shots, "23-media-blocks.png") });
    // Opening from the 2nd one in the table (a video), the order is document order (text, quote, table)
    const at = await page.evaluate(() => {
      const r = document.querySelector('.mind-sweeper-node[data-kind="table"] .mind-sweeper-thumb[data-kind="video"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.deepEqual([(await viewer()).name, (await viewer()).count], ["demo.mp4", "4 / 4"]);
    assert.equal(await editing(), 0);
    await key("ArrowLeft");
    assert.deepEqual([(await viewer()).name, (await viewer()).count], ["構成図.png", "3 / 4"]);
    await key("ArrowLeft");
    assert.equal((await viewer()).count, "2 / 4");
    assert.ok((await page.evaluate(() => document.querySelector(".mind-sweeper-node.is-selected").dataset.kind)) === "quote");
    await key("Escape");
    // Entering edit shows the original text as it is
    await key("F2");
    assert.equal((await field()).text, "> 図 ![[構成図.png]] のとおり\n> 次の行");
    await key("Escape");
    assert.equal(await text(), BLOCKS);
    assert.equal(await saves(), saved);
  });

  await step("Embeds of notes and other files: shown as links in every kind of node, and their content is never drawn. The file does not change", async () => {
    const EMBEDS =
      "# 章 ![[計画メモ]]\n\n- まず ![[計画メモ]] を見る\n- ![[構成図.png]] と ![[計画メモ|計画]] と ![[図面.excalidraw|800]]\n- ![](notes/Plan%20memo.md)\n" +
      "- `![[計画メモ]]` と書く\n- 後で <!-- ![[計画メモ]] -->\n- 印 ![](https://example.com/badge)\n- 括弧 ![](photo%20(1).png)\n- 必読!![[計画メモ]]\n\n" +
      "1. 番号 ![[#章]]\n\n文 ![[資料.pdf]]\n\n| 表 |\n| --- |\n| ![[計画メモ\\|計画]] |\n\n> 引用 ![[計画メモ#費用]]\n> ```\n> ![[計画メモ]]\n> ```\n\n```md\n![[計画メモ]]\n```\n";
    // The outside picture is answered here
    const outside = "https://example.com/**";
    await page.route(outside, (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: fs.readFileSync(path.join(__dirname, "fixtures", "diagram.png")) }),
    );
    const saved = await saves();
    await page.evaluate((t) => window.h.view.setViewData(t, true), EMBEDS);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForFunction(() => document.querySelectorAll(".mind-sweeper-thumb").length === 2);
    await page.getByRole("button", { name: "全体を表示" }).click();
    await settle();
    const nodes = await page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node")].slice(1).map((n) => [
        n.dataset.kind,
        n.children[3].textContent.trim().replace(/\s+/g, " "),
        [...n.querySelectorAll("a.internal-link")].map((a) => a.dataset.href + ":" + a.textContent).join(),
      ]),
    );
    assert.deepEqual(nodes, [
      ["heading", "章 計画メモ", "計画メモ:計画メモ"],
      ["bullet", "まず 計画メモ を見る", "計画メモ:計画メモ"],
      ["bullet", "と 計画 と 図面.excalidraw", "計画メモ:計画,図面.excalidraw:図面.excalidraw"],
      ["bullet", "Plan memo", "notes/Plan memo.md:Plan memo"],
      ["bullet", "![[計画メモ]] と書く", ""],
      ["bullet", "後で <!-- ![[計画メモ]] -->", ""],
      ["bullet", "印", ""],
      ["bullet", "括弧", ""],
      ["bullet", "必読!計画メモ", "計画メモ:計画メモ"],
      ["ordered", "番号 #章", "#章:#章"],
      ["text", "文 資料.pdf", "資料.pdf:資料.pdf"],
      ["table", "表計画", "計画メモ:計画"],
      ["quote", "引用 計画メモ#費用![[計画メモ]]", "計画メモ#費用:計画メモ#費用"],
      ["code", "![[計画メモ]]", ""],
    ]);
    assert.equal(await page.locator(".mind-sweeper-node .internal-embed").count(), 0);
    // An image keeps its thumbnail beside the link, and an outside address still reaches the renderer as an image
    assert.equal((await thumbs("と 計画 と 図面.excalidraw")).length, 1);
    assert.equal((await thumbs("括弧")).length, 1);
    assert.equal(await page.locator('.mind-sweeper-title img[src="https://example.com/badge"]').count(), 1);
    await page.screenshot({ path: path.join(shots, "29-embeds-as-links.png") });
    // A click opens the target
    await select("まず 計画メモ を見る");
    const opened = await page.evaluate(() => window.h.log.opened.length);
    await page.locator(".mind-sweeper-node.is-selected a.internal-link").click();
    await settle();
    assert.deepEqual(await page.evaluate((n) => window.h.log.opened.slice(n), opened), ["計画メモ"]);
    assert.equal(await editing(), 0);
    // The input shows the text as written
    await key("F2");
    assert.equal(await fieldText(), "- まず ![[計画メモ]] を見る");
    await key("Escape");
    assert.equal(await text(), EMBEDS);
    assert.equal(await saves(), saved);
    await page.unroute(outside);
  });

  await step("Embeds of notes in quotes: after code of every shape, an embed outside it is a link and thumbnails and addresses show. Inside it they are text", async () => {
    const QUOTES =
      "> ```x``` は次\n> ![[計画メモ]] ![[構成図.png]]\n\n---\n\n> ````\n> ```\n> ![[計画メモ]]\n> ````\n> ![[計画メモ#[案] 費用]] https://example.com/a\n\n---\n\n> > ```\n> > ![[計画メモ]]\n>\n> 外 ![[計画メモ]]\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), QUOTES);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading") && document.querySelectorAll(".mind-sweeper-thumb").length === 1);
    await settle();
    const quotes = await page.evaluate(() =>
      [...document.querySelectorAll('.mind-sweeper-node[data-kind="quote"]')].map((n) => [
        [...n.querySelectorAll("a")].map((a) => a.textContent).join(),
        [...n.querySelectorAll("pre")].map((p) => p.textContent).join(),
        n.querySelectorAll(".mind-sweeper-thumb").length,
        n.querySelectorAll(".internal-embed").length,
      ]),
    );
    assert.deepEqual(quotes, [
      ["計画メモ", "", 1, 0],
      ["計画メモ#[案] 費用,https://example.com/a", "```\n![[計画メモ]]", 0, 0],
      ["計画メモ", "![[計画メモ]]", 0, 0],
    ]);
    assert.equal(await text(), QUOTES);
  });

  await step("Outside files: a dropped file is copied to the note's folder and added at the end of the children of the node it was dropped on. Images and videos are embeds, others links", async () => {
    const START = "- 資料\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.h.log.created.length = 0));
    /** Moves files over the node whose title is title (or the background if none). */
    const drag = (type, title, files) =>
      page.evaluate(
        async ({ type, title, files }) => {
          const data = new DataTransfer();
          for (const [name, base64] of files) {
            const bytes = base64 ? Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) : new Uint8Array(4);
            data.items.add(new File([bytes], name));
          }
          const node = title === null ? null : [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === title);
          const target = node ? node.children[3] : document.querySelector(".mind-sweeper-root");
          const r = target.getBoundingClientRect();
          const init = { dataTransfer: data, bubbles: true, cancelable: true, clientX: node ? r.x + 4 : 40, clientY: node ? r.y + 4 : 300 };
          const event = new DragEvent(type, init);
          target.dispatchEvent(event);
          return event.defaultPrevented;
        },
        { type, title, files: files.map(([name, from]) => [name, from && fs.readFileSync(path.join(__dirname, from)).toString("base64")]) },
      );
    const created = () => page.evaluate(() => window.h.log.created.slice());
    const added = async (expected) => {
      await page.waitForFunction((t) => window.h.text() === t, expected, { timeout: 3000 }).catch(() => undefined);
      assert.equal(await text(), expected);
    };
    // While dragging, the node to drop on changes color
    assert.equal(await drag("dragover", "資料", [["写真.png", "fixtures/diagram.png"]]), true);
    assert.ok((await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await drag("drop", "資料", [["写真.png", "fixtures/diagram.png"]]), true);
    await added("- 資料\n  - ![[写真.png]]\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.ok(!(await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.deepEqual(await created(), ["写真.png"]);
    // The copy is reported at the bottom right. For a copy that finishes at once, no progress is shown
    const toasts = () => page.evaluate(() => window.h.log.toasts.slice());
    assert.equal((await toasts()).at(-1), "コピーしました: 写真.png");
    await page.waitForFunction(() => (document.querySelector(".mind-sweeper-thumb canvas") || document.querySelector(".mind-sweeper-thumb img")?.complete));
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 1);
    // The same name is not overwritten; a number is added. Dropped where there is no node, it goes to the end of the selected node's children
    await select("ほか");
    await drag("drop", null, [["写真.png", "fixtures/wide.jpg"]]);
    await added("- 資料\n  - ![[写真.png]]\n- ほか\n  - ![[写真 1.png]]\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.deepEqual(await created(), ["写真.png", "写真 1.png"]);
    // The name reported is the name after the number was added
    assert.equal((await toasts()).at(-1), "コピーしました: 写真 1.png");
    // Several files become one node each in the order carried, and one undo removes them. Things that are neither images nor videos become links
    await drag("drop", "ほか", [["絵.png", "fixtures/diagram.png"], ["資料.pdf", null], ["動き.webm", "fixtures/clip.webm"]]);
    await added("- 資料\n  - ![[写真.png]]\n- ほか\n  - ![[写真 1.png]]\n  - ![[絵.png]]\n  - [[資料.pdf]]\n  - ![[動き.webm]]\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.deepEqual((await created()).slice(2), ["絵.png", "資料.pdf", "動き.webm"]);
    // Imported together, there is still one message
    assert.deepEqual((await toasts()).slice(-2), ["コピーしました: 写真 1.png", "コピーしました: 絵.png、ほか 2 個"]);
    assert.equal(await page.locator('.mind-sweeper-thumb[data-kind="video"]').count(), 1);
    // A link node shows no thumbnail
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 4);
    await key("Control+z");
    assert.equal(await text(), "- 資料\n  - ![[写真.png]]\n- ほか\n  - ![[写真 1.png]]\n\n| 表 |\n| --- |\n| 中 |\n");
    // Ordinary files alone are also copied and added as link nodes. Undo leaves the file, so the same name gets a number
    assert.equal(await drag("dragover", "資料", [["資料.pdf", null]]), true);
    assert.ok((await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await drag("drop", "資料", [["資料.pdf", null]]), true);
    await added("- 資料\n  - ![[写真.png]]\n  - [[資料 1.pdf]]\n- ほか\n  - ![[写真 1.png]]\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.deepEqual((await created()).slice(5), ["資料 1.pdf"]);
    // For folders, and on a table, nothing happens (no file is copied either)
    const before = await text();
    assert.equal((await toasts()).at(-1), "コピーしました: 資料 1.pdf");
    const shown = await messages();
    await page.evaluate(() => {
      const original = DataTransferItem.prototype.webkitGetAsEntry;
      window.restoreEntry = () => (DataTransferItem.prototype.webkitGetAsEntry = original);
      DataTransferItem.prototype.webkitGetAsEntry = function () {
        return this.getAsFile()?.name === "フォルダ" ? { isDirectory: true } : original.call(this);
      };
    });
    assert.equal(await drag("drop", "資料", [["フォルダ", null]]), true);
    await page.evaluate(() => window.restoreEntry());
    await drag("dragover", "表中", [["x.png", "fixtures/diagram.png"]]);
    assert.ok(!(await need("表中")).cls.includes("mind-sweeper-drop-child"));
    await drag("drop", "表中", [["x.png", "fixtures/diagram.png"]]);
    await drag("drop", "表中", [["y.pdf", null]]);
    await page.waitForTimeout(300);
    assert.equal(await text(), before);
    assert.equal((await created()).length, 6);
    // When nothing happens, no message shows either. For a copy that finishes at once, 'Copying…' was not shown
    assert.equal(await messages(), shown);
    assert.ok(!(await toasts()).some((t) => t.startsWith("コピーしています")));
    assert.equal(await notices(), 0);
  });

  await step("Outside files: paste adds them too. A clipboard image gets a 'Pasted image' name. While editing it goes in at the caret", async () => {
    await page.evaluate(() => window.h.view.setViewData("- 資料\n- ほか\n", true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.h.log.created.length = 0));
    const paste = (selector, name) =>
      page.evaluate(
        ({ selector, name, base64 }) => {
          const data = new DataTransfer();
          data.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type: "image/png" }));
          data.setData("text/plain", "文字もある");
          document.querySelector(selector).dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
        },
        { selector, name, base64: fs.readFileSync(path.join(__dirname, "fixtures/diagram.png")).toString("base64") },
      );
    await select("資料");
    await paste(".mind-sweeper-root", "image.png");
    await page.waitForFunction(() => window.h.log.created.length === 1 && window.h.text().includes("Pasted image"));
    const [name] = await page.evaluate(() => window.h.log.created.slice());
    assert.match(name, /^Pasted image \d{14}\.png$/);
    assert.equal(await text(), `- 資料\n  - ![[${name}]]\n- ほか\n`);
    await page.waitForFunction(() => (document.querySelector(".mind-sweeper-thumb canvas") || document.querySelector(".mind-sweeper-thumb img")?.complete));
    await page.waitForTimeout(400);
    // While editing, no node is added; the embed text goes in at the caret
    await select("ほか");
    await key("F2");
    await paste(".mind-sweeper-field", "図.png");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-field")?.textContent.includes("![["));
    assert.deepEqual(await field(), { text: "- ほか![[図.png]]", picked: "", focused: true });
    assert.equal(await editing(), 1);
    await key("Enter");
    assert.equal(await text(), `- 資料\n  - ![[${name}]]\n- ほか![[図.png]]\n`);
    await page.waitForFunction(() => document.querySelectorAll(".mind-sweeper-thumb").length === 2);
    // Pasting ordinary files copies them and adds link nodes. While editing, the links go in at the caret
    await select("資料");
    await paste(".mind-sweeper-root", "見積.xlsx");
    await page.waitForFunction(() => window.h.text().includes("[[見積.xlsx]]"));
    assert.equal(await text(), `- 資料\n  - ![[${name}]]\n  - [[見積.xlsx]]\n- ほか![[図.png]]\n`);
    // Wait for the text of the added nodes to render
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-node")].some((n) => n.children[3].textContent.trim() === "見積.xlsx"));
    await settle();
    await select("見積.xlsx");
    await key("F2");
    await paste(".mind-sweeper-field", "仕様.pdf");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-field")?.textContent.includes("仕様"));
    assert.equal((await field()).text, "- [[見積.xlsx]][[仕様.pdf]]");
    await key("Escape");
    assert.deepEqual((await page.evaluate(() => window.h.log.created.slice())).slice(2), ["見積.xlsx", "仕様.pdf"]);
  });

  await step("Vault files: files dragged from inside Obsidian are added without copying. Images and videos are embeds, others links", async () => {
    const START = "- 資料\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.h.log.created.length = 0));
    const shown = await messages();
    /**
     * Imitating a drag inside Obsidian: puts what is dragged (draggable) on app.dragManager, then
     * fires the events over the node whose title is title (the background if none, the input field for "field"). No browser files are carried.
     * A name ending in / is a folder. If how is getter, it is passed through getDraggable (since Obsidian 1.16.1).
     */
    const carry = (type, title, draggable, how = "draggable") =>
      page.evaluate(
        ({ type, title, draggable, how }) => {
          const file = (path) => {
            const name = path.replace(/^.*\//, "");
            if (path.endsWith("/")) return { path, children: [] };
            return Object.assign(new window.h.TFile(), { path, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, "") });
          };
          const made = draggable && { ...draggable };
          if (made?.file) made.file = file(made.file);
          if (made?.files) made.files = made.files.map(file);
          window.h.app.dragManager = how === "getter" ? { draggable: null, getDraggable: () => made } : { draggable: made };
          const data = new DataTransfer();
          data.setData("text/plain", "obsidian://open?vault=v&file=x");
          const node = title === null || title === "field" ? null : [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === title);
          const target = title === "field" ? document.querySelector(".mind-sweeper-field") : node ? node.children[3] : document.querySelector(".mind-sweeper-root");
          const r = target.getBoundingClientRect();
          const event = new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: node ? r.x + 4 : 40, clientY: node ? r.y + 4 : 300 });
          target.dispatchEvent(event);
          return event.defaultPrevented;
        },
        { type, title, draggable, how },
      );
    const added = async (expected) => {
      await page.waitForFunction((t) => window.h.text() === t, expected, { timeout: 3000 }).catch(() => undefined);
      assert.equal(await text(), expected);
    };
    const TABLE = "\n| 表 |\n| --- |\n| 中 |\n";
    // Image: the color changes while dragging, and a drop makes an embed node
    const image = { type: "file", file: "図/構成図.png" };
    assert.equal(await carry("dragover", "資料", image), true);
    assert.ok((await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await carry("drop", "資料", image), true);
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n" + TABLE);
    assert.ok(!(await need("資料")).cls.includes("mind-sweeper-drop-child"));
    await page.waitForFunction(() => (document.querySelector(".mind-sweeper-thumb canvas") || document.querySelector(".mind-sweeper-thumb img")?.complete));
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 1);
    // Note: becomes a link node. Dropped where there is no node, it goes to the end of the selected node's children
    await select("ほか");
    assert.equal(await carry("drop", null, { type: "file", file: "企画/企画メモ.md" }), true);
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n  - [[企画メモ]]\n" + TABLE);
    // Several: folders are skipped, one node each in the order carried. One undo removes them
    const many = { type: "files", files: ["wide.jpg", "フォルダ/", "資料.pdf"] };
    assert.equal(await carry("dragover", "ほか", many, "getter"), true);
    assert.equal(await carry("drop", "ほか", many, "getter"), true);
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n  - [[企画メモ]]\n  - ![[wide.jpg]]\n  - [[資料.pdf]]\n" + TABLE);
    await key("Control+z");
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n  - [[企画メモ]]\n" + TABLE);
    // When a link is dragged, the link's target file (looked up without the heading part)
    assert.equal(await carry("drop", "資料", { type: "link", linktext: "操作.gif#見出し", sourcePath: "ほかのノート.md" }), true);
    await added("- 資料\n  - ![[構成図.png]]\n  - ![[操作.gif]]\n- ほか\n  - [[企画メモ]]\n" + TABLE);
    const before = await text();
    // With nothing to take (a folder, a link not found, a text drag carrying nothing), it is not accepted
    for (const nothing of [{ type: "folder", file: "フォルダ/" }, { type: "files", files: ["フォルダ/"] }, { type: "link", linktext: "無い" }, { type: "heading" }, null]) {
      assert.equal(await carry("dragover", "資料", nothing), false);
      assert.ok(!(await need("資料")).cls.includes("mind-sweeper-drop-child"));
      assert.equal(await carry("drop", "資料", nothing), false);
    }
    // On a table, no color changes and nothing is added
    await carry("dragover", "表中", image);
    assert.ok(!(await need("表中")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await carry("drop", "表中", image), true);
    // While presenting, nothing happens
    await page.evaluate(() => window.h.view.setPresenting(true));
    assert.equal(await carry("drop", "資料", image), true);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await page.waitForTimeout(300);
    assert.equal(await text(), before);
    // While editing, no node is added; it goes in at the caret. Editing continues
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-node")].some((n) => n.children[3].textContent.trim() === "企画メモ"));
    await select("企画メモ");
    await key("F2");
    assert.equal(await carry("drop", "field", { type: "files", files: ["資料.pdf", "wide.jpg"] }), true);
    assert.deepEqual(await field(), { text: "- [[企画メモ]][[資料.pdf]] ![[wide.jpg]]", picked: "", focused: true });
    assert.equal(await editing(), 1);
    await key("Escape");
    assert.equal(await text(), before);
    // Nothing was copied in any of these. With nothing copied, no message shows either
    assert.deepEqual(await page.evaluate(() => window.h.log.created.slice()), []);
    assert.equal(await messages(), shown);
    assert.equal(await notices(), 0);
    await page.evaluate(() => delete window.h.app.dragManager);
  });

  await step("Vault files: when a file dragged from the computer is inside the vault, it is not copied even as an ordinary file", async () => {
    await page.evaluate(() => window.h.view.setViewData("- 資料\n", true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      window.h.log.created.length = 0;
      const adapter = new window.h.FileSystemAdapter();
      adapter.getBasePath = () => "C:\\vault";
      window.h.app.vault.adapter = adapter;
      const known = window.h.app.vault.getAbstractFileByPath;
      window.restoreVault = () => {
        window.h.app.vault.getAbstractFileByPath = known;
        delete window.h.app.vault.adapter;
      };
      const inVault = { "資料/仕様.pdf": "仕様.pdf", "図/構成図.png": "構成図.png" };
      window.h.app.vault.getAbstractFileByPath = (path) =>
        inVault[path] ? Object.assign(new window.h.TFile(), { path, name: inVault[path], basename: inVault[path].replace(/\.[^.]+$/, ""), extension: inVault[path].replace(/^.*\./, "") }) : known(path);
      // Files with their original location (standing in for what Electron reports)
      const data = new DataTransfer();
      for (const full of ["C:\\vault\\資料\\仕様.pdf", "c:\\VAULT\\図\\構成図.png", "D:\\外\\見積.xlsx"]) {
        const file = new File([new Uint8Array(4)], full.replace(/^.*\\/, ""));
        Object.defineProperty(file, "path", { value: full });
        data.items.add(file);
      }
      const target = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim() === "資料").children[3];
      const r = target.getBoundingClientRect();
      target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }));
    });
    await page.waitForFunction(() => window.h.text().includes("見積"), null, { timeout: 3000 }).catch(() => undefined);
    // The 2 inside the vault are not copied; only the 1 outside is
    assert.equal(await text(), "- 資料\n  - [[仕様.pdf]]\n  - ![[構成図.png]]\n  - [[見積.xlsx]]\n");
    assert.deepEqual(await page.evaluate(() => window.h.log.created.slice()), ["見積.xlsx"]);
    // Only copied files count in the message (if a recent box with the same text remains, it is reused rather than stacked)
    assert.ok((await shownMessages()).includes("コピーしました: 見積.xlsx"), JSON.stringify(await shownMessages()));
    assert.ok(!(await shownMessages()).some((t) => t.includes("ほか")));
    await page.evaluate(() => window.restoreVault());
  });

  await step("Location for imported images and videos: the assets folder beside the note or Obsidian's attachment folder; other files stay beside the note", async () => {
    await page.evaluate(() => window.h.view.setViewData("- 資料\n", true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    const reset = () =>
      page.evaluate(() => {
        window.h.log.created.length = 0;
        window.h.log.folders.length = 0;
      });
    await reset();
    const drop = (names) =>
      page.evaluate((names) => {
        const data = new DataTransfer();
        for (const name of names) data.items.add(new File([new Uint8Array(4)], name));
        const target = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === "資料").children[3];
        const r = target.getBoundingClientRect();
        target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }));
      }, names);
    const created = () => page.evaluate(() => window.h.log.created.slice());
    const folders = () => page.evaluate(() => window.h.log.folders.slice());
    const wait = (count) => page.waitForFunction((n) => window.h.log.created.length === n && (window.h.text().match(/\[\[/g) || []).length >= 1, count);
    // The default is the note's folder
    assert.equal(await page.evaluate(() => window.h.plugin.data.importMediaTo), "note");
    // The assets folder: created with the first file, images and videos go there, a PDF stays beside the note
    await page.evaluate(() => (window.h.plugin.data.importMediaTo = "assets"));
    await drop(["保存先.png", "保存先.pdf", "保存先.webm"]);
    await wait(4);
    assert.deepEqual(await created(), ["assets", "assets/保存先.png", "保存先.pdf", "assets/保存先.webm"]);
    assert.deepEqual(await folders(), ["assets"]);
    assert.equal(await text(), "- 資料\n  - ![[保存先.png]]\n  - [[保存先.pdf]]\n  - ![[保存先.webm]]\n");
    // A second file: the folder is not created again, and the same name gets a number there
    await drop(["保存先.png"]);
    await wait(5);
    assert.deepEqual((await created()).slice(4), ["assets/保存先 1.png"]);
    assert.deepEqual(await folders(), ["assets"]);
    await page.waitForFunction(() => window.h.log.toasts.at(-1) === "コピーしました: 保存先 1.png");
    // Obsidian's attachment folder: Obsidian names the place; a PDF still stays beside the note
    await reset();
    await page.evaluate(() => (window.h.plugin.data.importMediaTo = "obsidian"));
    await drop(["添付先.png", "添付先.pdf"]);
    await wait(2);
    assert.deepEqual(await created(), ["添付/添付先.png", "添付先.pdf"]);
    assert.deepEqual(await folders(), []);
    await page.evaluate(() => (window.h.plugin.data.importMediaTo = "note"));
    await reset();
  });

  await step("Messages: a slow copy shows progress that turns into the result. Failures show at the bottom right too, and Obsidian's notices are not used", async () => {
    await page.evaluate(() => window.h.view.setViewData("- 資料\n", true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove());
      window.h.log.created.length = 0;
      const create = window.h.app.vault.createBinary;
      window.createHow = "slow";
      window.restoreCreate = () => (window.h.app.vault.createBinary = create);
      window.h.app.vault.createBinary = async (...args) => {
        if (window.createHow === "fail") throw new Error("読めないファイル");
        await new Promise((resolve) => setTimeout(resolve, 1200));
        return create(...args);
      };
    });
    /** Drops name-only files on the '資料' node. */
    const drop = (names) =>
      page.evaluate((names) => {
        const data = new DataTransfer();
        for (const name of names) data.items.add(new File([new Uint8Array(4)], name));
        const target = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim() === "資料").children[3];
        const r = target.getBoundingClientRect();
        target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }));
      }, names);
    // A slow copy: nothing shows at first, and 'Copying…' shows after 0.5 seconds
    await drop(["大きい.pdf"]);
    await page.waitForTimeout(250);
    assert.deepEqual(await shownMessages(), []);
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-toast")?.textContent === "コピーしています…");
    assert.equal(await text(), "- 資料\n");
    // When done, the same box turns into the result in place
    await page.evaluate(() => (document.querySelector(".mind-sweeper-toast").dataset.mark = "同じ箱"));
    await page.waitForFunction(() => window.h.text().includes("[[大きい.pdf]]"));
    await settle();
    assert.deepEqual(await shownMessages(), ["コピーしました: 大きい.pdf"]);
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-toast").dataset.mark), "同じ箱");
    await page.locator(".mind-sweeper-toast").click();
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-toast"));
    // Files that cannot be imported: no node is added and it is reported at the bottom right (a console error is allowed here)
    const before = await text();
    const known = errors.length;
    await page.evaluate(() => (window.createHow = "fail"));
    await drop(["壊れ.pdf", "ほか.pdf"]);
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-toast"));
    assert.deepEqual(await shownMessages(), ["ファイルを取り込めませんでした: 壊れ.pdf、ほか 1 個"]);
    assert.equal(await text(), before);
    errors.length = known;
    await page.evaluate(() => {
      window.restoreCreate();
      document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove());
    });
    // When the clipboard cannot be used
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, "readText", { value: () => Promise.reject(new Error("読めない")), configurable: true }));
    const b = await need("資料");
    await page.mouse.click(b.x + 10, b.y + b.h / 2, { button: "right" });
    await pick("貼り付け");
    assert.deepEqual(await shownMessages(), ["クリップボードを使えませんでした。"]);
    await page.evaluate(() => delete navigator.clipboard.readText);
    // Characters not allowed in the root's name
    const root = await page.evaluate(() => window.h.view.file.basename);
    await select(root);
    await key("F2");
    await type("/x");
    assert.deepEqual(await shownMessages(), ["クリップボードを使えませんでした。", "ファイル名に使えない文字が含まれています。"]);
    assert.equal(await page.evaluate(() => window.h.view.file.basename), root);
    assert.equal(await text(), before);
    assert.equal(await notices(), 0);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
  });

  await step("Long press: starts editing whether or not there are children, and selects the whole text without the marker. Moving makes it a drag; a quick release is a click", async () => {
    const START = "# 計画\n\n## 目的\n\n- 背景\n  - 理由\n- [ ] 資料を読む\n- [[企画メモ]]\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(300);
    /** The middle of a place inside a node (part is the text title, the dot at the right end fold, the checkbox check). */
    const spot = (title, part = "title") =>
      page.evaluate(
        ({ title, part }) => {
          const node = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === title);
          const el = part === "title" ? node.children[3] : node.querySelector(part === "fold" ? ".mind-sweeper-fold" : ".mind-sweeper-check");
          const r = el.getBoundingClientRect();
          return { x: r.x + Math.min(r.width / 2, 20), y: r.y + r.height / 2 };
        },
        { title, part },
      );
    /** Holds for ms. Returns the state before release, then releases. */
    const hold = async (title, part = "title", ms = 700) => {
      const at = await spot(title, part);
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.waitForTimeout(ms);
      const during = { editing: await editing(), field: await field() };
      await page.mouse.up();
      await settle();
      return during;
    };
    // A node with children (not selected): editing starts and everything after the marker is selected. On release the range stays and it does not fold
    let held = await hold("背景");
    assert.deepEqual(held.field, { text: "- 背景", picked: "背景", focused: true });
    assert.deepEqual(await field(), { text: "- 背景", picked: "背景", focused: true });
    assert.equal(await editing(), 1);
    assert.ok(await box("理由"));
    // Typing replaces it
    await type("経緯");
    assert.equal(await text(), START.replace("- 背景", "- 経緯"));
    assert.ok(await box("理由"));
    await key("Control+z");
    assert.equal(await text(), START);
    // Before 0.5 seconds it has not started yet. Releasing is an ordinary click (an unselected node is only selected)
    await select("目的");
    held = await hold("背景", "title", 250);
    assert.equal(held.editing, 0);
    assert.equal(await editing(), 0);
    await page.waitForTimeout(400);
    assert.equal(await editing(), 0);
    assert.equal(await selected(), "背景");
    assert.ok(await box("理由"));
    // A heading, a task item, a link-only node
    held = await hold("目的");
    assert.deepEqual(held.field, { text: "## 目的", picked: "目的", focused: true });
    await key("Escape");
    held = await hold("資料を読む");
    assert.deepEqual(held.field, { text: "- [ ] 資料を読む", picked: "資料を読む", focused: true });
    await key("Escape");
    const opened = await page.evaluate(() => window.h.log.opened.length);
    held = await hold("企画メモ");
    assert.deepEqual(held.field, { text: "- [[企画メモ]]", picked: "[[企画メモ]]", focused: true });
    assert.equal(await page.evaluate(() => window.h.log.opened.length), opened);
    await key("Escape");
    // A table gets the multi-line input field with everything selected
    held = await hold("表中");
    assert.equal(held.field.text, "| 表 |\n| --- |\n| 中 |");
    assert.equal(held.field.picked, held.field.text);
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.equal(await text(), START);
    // On the root, the dot at the right end, the checkbox, and while presenting, a long press does not start editing
    await select("目的");
    const root = await page.evaluate(() => window.h.view.file.basename);
    assert.equal((await hold(root)).editing, 0);
    assert.equal(await editing(), 0);
    assert.equal((await hold("背景", "fold")).editing, 0);
    assert.equal(await editing(), 0);
    // The dot toggles on release, as an ordinary click
    assert.equal(await box("理由"), null);
    await page.mouse.click((await spot("背景", "fold")).x, (await spot("背景", "fold")).y);
    await settle();
    assert.ok(await box("理由"));
    assert.equal((await hold("資料を読む", "check")).editing, 0);
    assert.equal(await text(), START.replace("- [ ] 資料", "- [x] 資料"));
    await key("Control+z");
    await page.evaluate(() => window.h.view.setPresenting(true));
    await settle();
    assert.equal((await hold("背景")).editing, 0);
    assert.equal(await editing(), 0);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await settle();
    assert.equal(await text(), START);
    // Moving makes it a drag. Stopping and waiting does not start editing
    const from = await spot("資料を読む");
    const to = await need("背景");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 10, from.y + 4, { steps: 3 });
    await page.mouse.move(to.x + to.w - 6, to.y + to.h / 2, { steps: 6 });
    await page.waitForTimeout(700);
    assert.equal(await editing(), 0);
    await page.mouse.up();
    await settle();
    assert.equal(await text(), START.replace("  - 理由\n- [ ] 資料を読む\n", "  - 理由\n  - [ ] 資料を読む\n"));
    await key("Control+z");
    assert.equal(await text(), START);
    // A quick click is as before (a selected node with children folds)
    await select("背景");
    await click("背景");
    assert.equal(await editing(), 0);
    assert.equal(await box("理由"), null);
    await click("背景");
    assert.ok(await box("理由"));
  });

  await step("Links: text starting with http and mailto becomes a link for display only. The file is not rewritten", async () => {
    const LINKS =
      "- 詳しくは https://example.com/a を見る\n- 連絡は mailto:taro@example.com まで\n- https://example.com/bを見る。\n- (https://example.com/c_(d)) です, http://example.com/e.\n- `https://example.com/f` と書く\n- [公式](https://example.com/g) と <https://example.com/h>\n- ただの文\n\n> 引用の https://example.com/i です\n\n```\nhttps://example.com/j\n```\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), LINKS);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    const saved = await saves();
    // In the tests, outside pages are not opened
    await page.evaluate(() => document.addEventListener("click", (e) => e.target.closest?.("a.external-link") && e.preventDefault(), true));
    const links = await page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node")].slice(1).map((n) => [...n.querySelectorAll("a")].map((a) => a.getAttribute("href"))),
    );
    assert.deepEqual(links, [
      ["https://example.com/a"],
      ["mailto:taro@example.com"],
      ["https://example.com/b"],
      ["https://example.com/c_(d)", "http://example.com/e"],
      [],
      ["https://example.com/h"],
      [],
      ["https://example.com/i"],
      [],
    ]);
    // The visible text is as it was (no < > shows)
    assert.ok(await box("詳しくは https://example.com/a を見る"));
    assert.ok(await box("https://example.com/bを見る。"));
    assert.ok(await box("(https://example.com/c_(d)) です, http://example.com/e."));
    assert.equal(await text(), LINKS);
    assert.equal(await saves(), saved);
    // A click on a link neither edits nor toggles. The input field while editing has the original text
    await select("詳しくは https://example.com/a を見る");
    await page.locator('.mind-sweeper-node a[href="https://example.com/a"]').click();
    await settle();
    assert.equal(await editing(), 0);
    await key("F2");
    assert.equal(await fieldText(), "- 詳しくは https://example.com/a を見る");
    await key("Escape");
    assert.equal(await text(), LINKS);
  });
};
