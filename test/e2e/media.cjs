// Images and videos, files brought in from outside and from the vault, the messages about them, the long press, links.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async ({
  step, shots, page, errors, __dirname, open, text, saves, notices, messages, shownMessages, settle, box, need, click, select,
  selected, key, type, editing, fieldText, pan, fitInfo, pick, field, centered, scale, MEDIA_SAMPLE, thumbs, viewer, withTouch,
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

  await step("Images and videos: embeds inside tables and quotes also appear as thumbnails, at the end of their cell or of the quote. Inside a code block they stay text", async () => {
    const BLOCKS = "- 前 ![[wide.jpg]]\n\n> 図 ![[構成図.png]] のとおり\n> 次の行\n\n| 場所 | 画像 |\n| --- | --- |\n| 表 | ![[構成図.png\\|80]] と ![[demo.mp4]] |\n\n```md\n![[構成図.png]]\n```\n";
    const saved = await saves();
    await page.evaluate((t) => window.h.view.setViewData(t, true), BLOCKS);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading") && document.querySelectorAll(".mind-sweeper-thumb").length === 4);
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete));
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const of = (kind) => document.querySelector(`.mind-sweeper-node[data-kind="${kind}"]`);
      const thumbs = (el) => [...el.querySelectorAll(".mind-sweeper-thumb")].map((t) => [t.dataset.kind, t.dataset.index, t.parentElement.parentElement.tagName, t.offsetHeight]);
      const q = of("quote");
      return {
        quote: thumbs(q),
        // The text of the quote goes on without it, and the thumbnail is below all of it
        lines: [...q.querySelectorAll("p")].map((p) => p.textContent.replace(/\s+/g, " ")),
        last: q.querySelector("blockquote").lastElementChild.className,
        table: thumbs(of("table")),
        tableText: of("table").querySelector("td:last-child").textContent.trim(),
        code: thumbs(of("code")),
        codeText: of("code").textContent.trim(),
        marks: document.querySelector(".mind-sweeper-world").textContent.includes("\uE000"),
      };
    });
    assert.deepEqual(info, {
      quote: [["image", "0", "BLOCKQUOTE", 72]],
      lines: ["図 のとおり", "次の行"],
      last: "mind-sweeper-thumbs",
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

  await step("Thumbnails: below the text in rows of four, from where the text starts; alone where there is no text. In a table at the end of the cell, in a quote at its end", async () => {
    const IMG = "![[構成図.png]]";
    const NOTE =
      `## 見出し ${IMG}\n\n- 前 ${IMG} 中 ${IMG} 後\n- ${IMG}\n- [ ] 💡 やる ${IMG.repeat(4)}\n- 五枚 ${IMG.repeat(5)}\n- 九枚 ${IMG.repeat(9)}\n1. ${IMG} ![[demo.mp4]]\n\n` +
      `| 左 | 右 |\n| :-: | --- |\n| 上 ${IMG} 下 | ${IMG.repeat(6)} |\n\n> 一行目 ${IMG}\n> ${IMG}\n> 三行目\n`;
    const saved = await saves();
    await page.evaluate((t) => window.h.view.setViewData(t, true), NOTE);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading") && document.querySelectorAll(".mind-sweeper-thumb").length === 33);
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete));
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "全体を表示" }).click();
    await settle();
    const zoom = await scale();
    /** For each place with thumbnails: how many are in each row, how far the first of each row is from the left of the text, and how far the first row is below it. */
    const places = await page.evaluate((zoom) => {
      const textOf = (el) => {
        const range = document.createRange();
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => (n.nodeValue.trim() && !n.parentElement.closest(".mind-sweeper-thumbs") ? 1 : 2));
        const texts = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
        if (!texts.length) return null;
        range.setStart(texts[0], 0);
        range.setEndAfter(texts.at(-1));
        return range.getBoundingClientRect();
      };
      return [...new Set([...document.querySelectorAll(".mind-sweeper-thumbs")].map((r) => r.parentElement))].map((place) => {
        const rows = [...place.querySelectorAll(":scope > .mind-sweeper-thumbs")];
        const node = place.closest(".mind-sweeper-node");
        const beside = place.classList.contains("mind-sweeper-media");
        const text = textOf(beside ? node.children[3] : place);
        const tops = rows.map((r) => new Set([...r.children].map((t) => t.getBoundingClientRect().top)).size);
        const first = rows[0].firstElementChild.getBoundingClientRect();
        // Without a text: how far the thumbnail is from the parts before it, and from the top of the node
        const label = [...node.children].slice(0, 3).filter((el) => el.offsetWidth).at(-1)?.getBoundingClientRect();
        return {
          where: node.dataset.kind + ":" + place.tagName, rows: rows.map((r) => r.children.length), tops,
          left: rows.map((r) => Math.round((r.getBoundingClientRect().left - first.left) / zoom)),
          text: text && [Math.round((first.left - text.left) / zoom), first.top >= text.bottom - 1 && first.top - text.bottom < 12 * zoom],
          bare: text || !beside ? null : [Math.round((first.left - label.right) / zoom), first.top - label.top < 6 * zoom],
          inside: node.getBoundingClientRect().bottom >= rows.at(-1).getBoundingClientRect().bottom,
        };
      });
    }, zoom);
    const one = (where, more) => ({ where, rows: [1], tops: [1], left: [0], text: [0, true], bare: null, inside: true, ...more });
    const centered = places.find((p) => p.where === "table:TD" && p.text);
    // The author of the note centered the text of that column. The thumbnail starts at the left all the same
    assert.ok(centered.text[0] <= 0 && centered.text[1], JSON.stringify(centered));
    centered.text = [0, true];
    assert.deepEqual(places, [
      one("heading:DIV"),
      one("bullet:DIV", { rows: [2] }),
      one("bullet:DIV", { text: null, bare: [4, true] }),
      one("bullet:DIV", { rows: [4] }),
      one("bullet:DIV", { rows: [4, 1], tops: [1, 1], left: [0, 0] }),
      one("bullet:DIV", { rows: [4, 4, 1], tops: [1, 1, 1], left: [0, 0, 0] }),
      one("ordered:DIV", { rows: [2], text: null, bare: [4, true] }),
      one("table:TD"),
      one("table:TD", { rows: [4, 2], tops: [1, 1], left: [0, 0], text: null }),
      one("quote:BLOCKQUOTE", { rows: [2] }),
    ]);
    // The line that held only an image is gone
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("blockquote p")].map((p) => p.textContent.trim())), ["一行目", "三行目"]);
    await page.screenshot({ path: path.join(shots, "34-thumbnail-rows.png") });
    // A node with only a thumbnail is edited as before
    await page.evaluate(() => window.h.view.canvas.parts.input.focus());
    await select("前 中 後");
    await key("ArrowDown");
    await key("F2");
    assert.equal(await fieldText(), `- ${IMG}`);
    await key("Escape");
    assert.equal(await text(), NOTE);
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
    // An image keeps its thumbnail below the link, and an outside address still reaches the renderer as an image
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

  // ---------------------------------------------------------------- YouTube. The tests answer in its place; nothing reaches the real one
  const youtube = { asked: [], picture: () => ({ file: "wide.jpg" }), says: [] };
  const YOUTUBE = /^https:\/\/([^/]*\.)?(youtube|youtube-nocookie|ytimg|youtu|example)\.(com|be)\//;
  const answerYouTube = (route) => {
    const url = route.request().url();
    youtube.asked.push(url);
    if (!url.startsWith("https://i.ytimg.com/")) {
      // The player: it begins to listen a moment after it has loaded, keeps what it is sent, and answers with the lines of youtube.says
      const says = JSON.stringify(youtube.says.find(([id]) => url.includes(id))?.[1] ?? []);
      // Two players with a will of their own: one takes a subscription only once it has said that it is ready, one says so whenever it is asked to listen
      const ready = JSON.stringify(JSON.stringify({ event: "onReady" }));
      const tell = (line) => `parent.postMessage(${line}, "*")`;
      const late = `ready = false; onmessage = (e) => { const m = JSON.parse(e.data); if (ready && m.func) ${tell(JSON.stringify(JSON.stringify({ event: "onError", info: 150 })))}; else if (!ready && m.event === "listening") setTimeout(() => { ready = true; ${tell(ready)}; }, 50); };`;
      const eager = `heard = []; onmessage = (e) => { heard.push(JSON.parse(e.data)); if (heard.at(-1).event === "listening") ${tell(ready)}; };`;
      const script = url.includes("subscribela") ? late : url.includes("eagervideo1") ? eager : `heard = []; setTimeout(() => (onmessage = (e) => { heard.push(JSON.parse(e.data)); if (heard.length === 2) for (const [ms, line] of ${says}) setTimeout(() => parent.postMessage(line, "*"), ms); }), 400);`;
      return route.fulfill({ contentType: "text/html", body: `<body tabindex="0" style="margin:0;height:100vh;display:grid;place-items:center;background:#111;color:#fff;font:24px sans-serif">player<script>${script}</script></body>` });
    }
    const answer = youtube.picture(url);
    // The page may show the picture but not read it, as when its server does not allow it (Playwright's own answers always do)
    if (!answer || route.request().resourceType() === "fetch") return route.abort();
    return route.fulfill({ status: answer.status ?? 200, contentType: "image/png", body: answer.body ?? fs.readFileSync(path.join(__dirname, "fixtures", answer.file)) });
  };
  /** The requests since the last call. */
  const asked = () => youtube.asked.splice(0);
  const loadYouTube = async (note, count) => {
    await page.evaluate((t) => window.h.view.setViewData(t, true), note);
    await page.waitForFunction((n) => !document.querySelector(".mind-sweeper-root.is-loading") && document.querySelectorAll(".mind-sweeper-thumb").length === n, count);
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "全体を表示" }).click();
    await settle();
  };
  /** What the viewer shows of a YouTube video. */
  const screen = () =>
    page.evaluate(() => {
      const el = document.querySelector(".mind-sweeper-viewer");
      const media = el?.querySelector('.mind-sweeper-viewer-media[data-kind="youtube"]');
      if (!media) return null;
      const r = media.getBoundingClientRect();
      return {
        picture: media.querySelector("img")?.src ?? null, player: media.querySelector("iframe")?.src ?? null, play: !!el.querySelector(".mind-sweeper-viewer-play"),
        w: Math.round(r.width), h: Math.round(r.height), name: el.querySelector(".mind-sweeper-viewer-name").textContent,
        // Nothing that a video of the vault does not have
        extra: [...el.querySelectorAll("a, button:not(.mind-sweeper-viewer-button, .mind-sweeper-viewer-play)")].length + el.querySelector(".mind-sweeper-viewer-caption").children.length - 2,
        focused: document.activeElement === el,
      };
    });
  /** A picture of one pixel. */
  const DOT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const PICTURES = "https://i.ytimg.com/vi/";
  const PLAYER = "https://www.youtube-nocookie.com/embed/";
  /** What every address of the player has. The test page has no origin to name (it is a file). */
  const PLAYS = "?autoplay=1&playsinline=1&enablejsapi=1";
  const TALK = "https://www.youtube.com/watch?v=abcdefghijk";
  /** The whole text of the node that starts with that word: the link of the video follows it. */
  const full = (word) =>
    page.evaluate((w) => [...document.querySelectorAll(".mind-sweeper-node")].map((n) => n.children[3].textContent.trim()).find((t) => t === w || t.startsWith(w + " ")), word);
  const openThumb = async (title, index = 0) => {
    const t = (await thumbs(await full(title)))[index];
    await page.mouse.click(t.x, t.y);
    await settle();
    await page.waitForTimeout(200);
  };

  await step("YouTube: an embed is a thumbnail with a ▶, also in a table and a quote, and there is no player in the node. Addresses of other sites ask for nothing", async () => {
    await page.route(YOUTUBE, answerYouTube);
    const NOTE =
      `- 話 ![](${TALK})\n- 二つ ![講演|300](https://youtu.be/ABCDEFGHIJK?t=1m30s) ![[構成図.png]]\n\n| 表 |\n| --- |\n| ![](https://www.youtube.com/shorts/tabletablet) |\n\n> 引用 ![](https://youtu.be/quotequoteq)\n`;
    const saved = await saves();
    await loadYouTube(NOTE, 5);
    assert.deepEqual(asked().sort(), ["ABCDEFGHIJK", "abcdefghijk", "quotequoteq", "tabletablet"].map((id) => PICTURES + id + "/mqdefault.jpg"));
    const zoom = await scale();
    const size = (t) => [t.kind, t.play, Math.round(t.w / zoom), Math.round(t.h / zoom)];
    assert.deepEqual((await thumbs(await full("話"))).map(size), [["youtube", true, 128, 72]]);
    assert.deepEqual((await thumbs(await full("二つ"))).map(size), [["youtube", true, 128, 72], ["image", false, 96, 72]]);
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll('.mind-sweeper-block .mind-sweeper-thumb[data-kind="youtube"]')].map((t) => [t.parentElement.parentElement.tagName, t.offsetWidth, t.offsetHeight, !!t.querySelector(".mind-sweeper-thumb-play")])),
      [["TD", 128, 72, true], ["BLOCKQUOTE", 128, 72, true]],
    );
    // Its text, or its address, is there as a link
    assert.deepEqual(
      await page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node a")].map((a) => [a.textContent, a.getAttribute("href")])),
      [
        [TALK, TALK], ["講演", "https://youtu.be/ABCDEFGHIJK?t=1m30s"], ["https://www.youtube.com/shorts/tabletablet", "https://www.youtube.com/shorts/tabletablet"],
        ["https://youtu.be/quotequoteq", "https://youtu.be/quotequoteq"],
      ],
    );
    assert.equal(await page.locator("iframe").count(), 0);
    assert.equal(await text(), NOTE);
    assert.equal(await saves(), saved);
    // Addresses of pictures and videos elsewhere stay links without the "!", and so do other places at YouTube: nothing is asked of any site
    await loadYouTube("- https://example.com/photo.jpg\n- [絵](https://example.com/photo.jpg)\n- https://www.youtube.com/@channel\n- `https://youtu.be/codecodecod`\n- %% https://youtu.be/commentcomm %%\n", 0);
    assert.deepEqual(asked(), []);
  });

  await step("YouTube: an address and a link stay links, with a thumbnail after them, also in a table and a quote. The viewer names it by the text of the link", async () => {
    const NOTE =
      `# https://youtu.be/linkaddress\n\n- 前 [講演の話](https://youtu.be/linkwithtim?t=1m30s) 後 ![[構成図.png]]\n- <https://youtu.be/anglebracke>\n\n| 表 | 隣 |\n| --- | --- |\n| [話](https://www.youtube.com/shorts/linktableid) の後 | https://youtu.be/othercellxx |\n\n> 引用（https://youtu.be/linkquoteid）です\n`;
    const saved = await saves();
    await loadYouTube(NOTE, 7);
    assert.deepEqual(asked().sort(), ["anglebracke", "linkaddress", "linkquoteid", "linktableid", "linkwithtim", "othercellxx"].map((id) => PICTURES + id + "/mqdefault.jpg"));
    assert.deepEqual(
      await page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-node")].filter((n) => n.querySelector(".mind-sweeper-thumb")).map((n) => ({
          links: [...n.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]),
          // The text above the thumbnails inside a cell or a quote
          above: [...n.querySelectorAll(".mind-sweeper-block .mind-sweeper-thumbs")].map((t) => t.parentElement.textContent.trim()),
          thumbs: [...n.querySelectorAll(".mind-sweeper-thumb")].map((t) => [t.dataset.kind, t.offsetWidth, t.offsetHeight]),
          marks: /[\uE000-\uE003]/.test(n.textContent),
        })),
      ),
      [
        { links: [["https://youtu.be/linkaddress", "https://youtu.be/linkaddress"]], above: [], thumbs: [["youtube", 128, 72]], marks: false },
        { links: [["講演の話", "https://youtu.be/linkwithtim?t=1m30s"]], above: [], thumbs: [["youtube", 128, 72], ["image", 96, 72]], marks: false },
        { links: [["https://youtu.be/anglebracke", "https://youtu.be/anglebracke"]], above: [], thumbs: [["youtube", 128, 72]], marks: false },
        {
          links: [["話", "https://www.youtube.com/shorts/linktableid"], ["https://youtu.be/othercellxx", "https://youtu.be/othercellxx"]],
          above: ["話 の後", "https://youtu.be/othercellxx"], thumbs: [["youtube", 128, 72], ["youtube", 128, 72]], marks: false,
        },
        { links: [["https://youtu.be/linkquoteid", "https://youtu.be/linkquoteid"]], above: ["引用（https://youtu.be/linkquoteid）です"], thumbs: [["youtube", 128, 72]], marks: false },
      ],
    );
    assert.equal(await page.locator("iframe").count(), 0);
    await page.screenshot({ path: path.join(shots, "33-youtube-links.png") });
    // Opening and playing are those of an embed. The order is that of the note
    await openThumb("前 講演の話 後");
    const shown = await screen();
    assert.deepEqual([shown.name, shown.picture, await page.locator(".mind-sweeper-viewer-count").textContent()], ["講演の話", PICTURES + "linkwithtim/maxresdefault.jpg", "2 / 7"]);
    await key("Space");
    assert.equal((await screen()).player, PLAYER + "linkwithtim" + PLAYS + "&start=90");
    await key("ArrowLeft");
    assert.equal((await screen()).name, "YouTube");
    await key("Escape");
    assert.equal(await text(), NOTE);
    assert.equal(await saves(), saved);
    asked();
  });

  await step("YouTube: the viewer shows the large picture first. ▶, a click on the picture and Space load the player, from the start time. Switching and closing remove it", async () => {
    await loadYouTube(`- 話 ![](${TALK})\n- 講演 ![長い題|300](https://youtu.be/ABCDEFGHIJK?t=1m30s)\n- 図 ![[構成図.png]]\n`, 3);
    asked();
    await openThumb("話");
    const first = await screen();
    assert.deepEqual(first, {
      picture: PICTURES + "abcdefghijk/maxresdefault.jpg", player: null, play: true, w: 1256, h: 707, name: "YouTube",
      extra: 0, focused: true,
    });
    // Neither the player nor the neighbor is asked for
    assert.deepEqual(asked(), [PICTURES + "abcdefghijk/maxresdefault.jpg"]);
    await page.screenshot({ path: path.join(shots, "30-youtube-picture.png") });
    // Smaller with Ctrl + wheel, in the same shape. The player keeps the size
    await page.mouse.move(700, 410);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 300);
    await page.keyboard.up("Control");
    const small = await screen();
    assert.ok(small.w < first.w - 100 && Math.abs(small.w / small.h - 16 / 9) < 0.01, JSON.stringify(small));
    await page.locator(".mind-sweeper-viewer-play").click();
    await page.frameLocator(".mind-sweeper-viewer iframe").getByText("player").waitFor();
    const playing = await screen();
    assert.deepEqual([playing.picture, playing.player, playing.play, playing.w, playing.h], [null, PLAYER + "abcdefghijk" + PLAYS, false, small.w, small.h]);
    assert.deepEqual([playing.extra, playing.focused], [0, true]);
    assert.deepEqual(
      await page.evaluate(() => {
        const f = document.querySelector(".mind-sweeper-viewer iframe");
        return [f.referrerPolicy, f.allowFullscreen, /autoplay/.test(f.allow) && /fullscreen/.test(f.allow), f.title];
      }),
      ["strict-origin-when-cross-origin", true, true, "YouTube"],
    );
    await page.screenshot({ path: path.join(shots, "31-youtube-player.png") });
    // Space does not load it again
    asked();
    await key("Space");
    assert.deepEqual(asked(), []);
    // The next one: its picture first, without the player and at the full size. Space plays from the start time
    await key("ArrowRight");
    const second = await screen();
    assert.deepEqual([second.player, second.play, second.name, second.w, second.picture], [null, true, "長い題", first.w, PICTURES + "ABCDEFGHIJK/maxresdefault.jpg"]);
    await key("Space");
    assert.equal((await screen()).player, PLAYER + "ABCDEFGHIJK" + PLAYS + "&start=90");
    await page.locator(".mind-sweeper-viewer-next").click();
    await settle();
    assert.deepEqual([(await viewer()).tag, (await viewer()).focused, await page.locator("iframe").count()], ["IMG", true, 0]);
    await key("ArrowRight");
    await page.mouse.click(600, 300);
    assert.equal((await screen()).player, PLAYER + "abcdefghijk" + PLAYS);
    await key("Escape");
    assert.equal(await viewer(), null);
    assert.equal(await page.locator("iframe").count(), 0);
    asked();
  });

  await step("YouTube: while it plays, Ctrl + wheel over the player resizes it, also after a click in it, and Space pauses and plays. Without Ctrl the player has the wheel and the clicks", async () => {
    await loadYouTube(`- 話 ![](${TALK})\n- 図 ![[構成図.png]]\n`, 2);
    // The player tells its state as the real one does
    const state = (n) => JSON.stringify({ event: "infoDelivery", info: { playerState: n } });
    youtube.says = [["abcdefghijk", [[0, state(3)], [50, state(1)]]]];
    await openThumb("話");
    await page.locator(".mind-sweeper-viewer-play").click();
    const player = page.frameLocator(".mind-sweeper-viewer iframe");
    await player.getByText("player").waitFor();
    const frame = page.frames().find((f) => f.url().startsWith(PLAYER));
    await frame.evaluate(() => {
      window.got = [];
      for (const type of ["wheel", "click", "keydown"]) addEventListener(type, (e) => window.got.push(e.type));
    });
    const got = () => frame.evaluate(() => window.got.splice(0));
    const zoom = async (deltaY) => {
      await page.keyboard.down("Control");
      await page.waitForTimeout(100);
      await page.mouse.wheel(0, deltaY);
      await page.waitForTimeout(100);
      await page.keyboard.up("Control");
      await page.waitForTimeout(100);
      return screen();
    };
    const first = await screen();
    const map = await scale();
    await page.mouse.move(640, 400);
    // The same player goes on: it is not loaded again
    const small = await zoom(300);
    assert.ok(small.w < first.w - 100 && Math.abs(small.w / small.h - 16 / 9) < 0.01, JSON.stringify(small));
    assert.deepEqual([small.player, frame.isDetached(), await got()], [first.player, false, []]);
    // Without Ctrl the wheel and the clicks are the player's
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(100);
    await page.mouse.click(640, 400);
    await page.waitForTimeout(100);
    assert.deepEqual(await got(), ["wheel", "click"]);
    assert.equal((await screen()).w, small.w);
    // The click took the focus, and the viewer took it back
    assert.equal((await screen()).focused, true);
    const large = await zoom(-200);
    assert.ok(large.w > small.w + 50, JSON.stringify([small.w, large.w]));
    // Not smaller than YouTube allows, nor larger than the screen
    assert.deepEqual([Math.round((await zoom(5000)).h), (await zoom(-5000)).w], [200, first.w]);
    assert.equal(await scale(), map);
    // The Ctrl key was let go of in another window: the next move over the player gives it back
    await page.keyboard.down("Control");
    const through = () => page.evaluate(() => document.querySelector(".mind-sweeper-viewer iframe").style.pointerEvents);
    assert.equal(await through(), "none");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal(await through(), "");
    await page.keyboard.up("Control");
    // Space, by the state that the player told last
    const commands = () => frame.evaluate(() => window.heard.filter((m) => /Video$/.test(m.func)).map((m) => m.func));
    await key("Space");
    assert.deepEqual(await commands(), ["pauseVideo"]);
    await frame.evaluate((m) => parent.postMessage(m, "*"), state(2));
    await page.waitForTimeout(100);
    await key("Space");
    assert.deepEqual(await commands(), ["pauseVideo", "playVideo"]);
    // Reached with Tab, the player keeps the focus
    await page.mouse.move(5, 5);
    for (let i = 0; i < 6 && !(await page.evaluate(() => document.activeElement.tagName === "IFRAME")); i++) await key("Tab");
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.activeElement.tagName), "IFRAME");
    // Back in the viewer, a click in the player leaves the keys with the viewer again, also when the pointer comes from outside
    await page.evaluate(() => document.querySelector(".mind-sweeper-viewer").focus());
    await page.mouse.move(640, 400);
    await page.mouse.click(640, 400);
    await page.waitForTimeout(100);
    assert.equal((await screen()).focused, true);
    // The keys of the viewer after a click in the player
    await key("ArrowRight");
    assert.deepEqual([(await viewer()).tag, await page.locator("iframe").count()], ["IMG", 0]);
    await key("Escape");
    assert.equal(await viewer(), null);
    youtube.says = [];
    asked();
  });

  await step("YouTube: when the player says that it cannot play, the browser opens by itself, once, and ▶ is back; the next ▶ opens it without the player. Anything else opens nothing", async () => {
    const error = (code) => JSON.stringify({ event: "onError", info: code });
    youtube.says = [
      ["refusedvid1", [[0, error(150)], [50, error(150)]]],
      ["refusedlate", [[700, error(153)]]],
      ["chattyvideo", [[0, JSON.stringify({ event: "onReady" })], [20, "onError"], [40, "null"], [60, '{"event":'], [80, JSON.stringify({ event: "infoDelivery", info: { event: "onError" } })]]],
    ];
    const ADDRESS = "https://youtu.be/refusedvid1?t=1m30s";
    await loadYouTube(`- 断る ![](${ADDRESS})\n- 遅い ![](https://youtu.be/refusedlate)\n- 話す ![](https://youtu.be/chattyvideo)\n- 黙る ![](https://youtu.be/silentvideo)\n- 急ぐ ![](https://youtu.be/eagervideo1)\n- 後で ![](https://youtu.be/subscribela)\n- 図 ![[構成図.png]]\n`, 7);
    await page.evaluate(() => {
      window.realOpen = window.open;
      window.opened = [];
      window.open = (...args) => (window.opened.push(args), null);
    });
    const opened = () => page.evaluate(() => window.opened.splice(0));
    const play = () => page.locator(".mind-sweeper-viewer-play").click();
    await openThumb("断る");
    asked();
    await play();
    assert.equal((await screen()).player, PLAYER + "refusedvid1" + PLAYS + "&start=90");
    await page.waitForFunction(() => window.opened.length);
    await page.waitForTimeout(300);
    assert.deepEqual(await opened(), [[ADDRESS, "_blank", "noopener"]]);
    const back = await screen();
    assert.deepEqual([back.picture, back.player, back.play, back.extra, back.focused], [PICTURES + "refusedvid1/maxresdefault.jpg", null, true, 0, true]);
    // Pressed again (also after the viewer was closed), it opens at once, and the player is not loaded. ▶ stays
    asked();
    await play();
    await key("Space");
    await key("Escape");
    await openThumb("断る");
    await play();
    assert.deepEqual(await opened(), Array(3).fill([ADDRESS, "_blank", "noopener"]));
    assert.deepEqual([(await screen()).player, (await screen()).play], [null, true]);
    assert.deepEqual(asked().filter((u) => u.startsWith(PLAYER)), []);
    // The real thing: a page of its own at that address
    await page.evaluate(() => (window.open = window.realOpen));
    await page.context().route(YOUTUBE, answerYouTube);
    const [tab] = await Promise.all([page.context().waitForEvent("page"), play()]);
    await tab.waitForLoadState();
    assert.equal(tab.url(), ADDRESS);
    await tab.close();
    await page.context().unroute(YOUTUBE);
    await page.evaluate(() => (window.open = (...args) => (window.opened.push(args), null)));
    await key("Escape");
    // Switched away or closed before the answer: nothing opens, and the video is not taken for refused
    for (const leave of ["ArrowRight", "Escape"]) {
      await openThumb("遅い");
      await play();
      await page.waitForTimeout(700);
      assert.ok((await screen()).player);
      await key(leave);
      await page.waitForTimeout(900);
      assert.deepEqual(await opened(), [], leave);
      await key("Escape");
    }
    // Other messages, and no message at all
    await openThumb("話す");
    await play();
    await page.waitForTimeout(1200);
    assert.deepEqual([await opened(), (await screen()).player], [[], PLAYER + "chattyvideo" + PLAYS]);
    // The player was asked to tell its errors, until its first message came
    const heard = () => page.frames().find((f) => f.url().startsWith(PLAYER)).evaluate(() => window.heard);
    const first = await heard();
    assert.deepEqual(first.slice(0, 2).map((m) => [m.event, m.func, m.args]), [["listening", undefined, undefined], ["command", "addEventListener", ["onError"]]]);
    await page.waitForTimeout(700);
    assert.equal((await heard()).length, first.length);
    await key("ArrowRight");
    await play();
    await page.waitForTimeout(1500);
    assert.ok((await heard()).length > 4, "asked again while there is no answer");
    // Asked once more when it says that it is ready, but not each time (it would never end)
    await key("ArrowRight");
    await play();
    await page.waitForTimeout(1000);
    const eager = (await heard()).length;
    assert.ok(eager >= 4 && eager <= 8, "eager: " + eager);
    await page.waitForTimeout(500);
    assert.equal((await heard()).length, eager);
    // One that took no subscription before it was ready still tells its error
    await key("ArrowRight");
    await play();
    await page.waitForFunction(() => window.opened.length, null, { timeout: 5000 });
    assert.deepEqual(await opened(), [["https://youtu.be/subscribela", "_blank", "noopener"]]);
    // Holding Space, and a double-click, open the browser once
    await page.keyboard.down("Space");
    for (let i = 0; i < 4; i++) await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    assert.equal((await opened()).length, 1);
    await page.locator(".mind-sweeper-viewer-play").dblclick();
    assert.equal((await opened()).length, 1);
    await page.mouse.dblclick(600, 300);
    assert.equal((await opened()).length, 1);
    await key("Escape");
    // The same words from another window, or from the player's window at another origin
    await openThumb("黙る");
    await play();
    await page.evaluate((data) => {
      const player = document.querySelector(".mind-sweeper-viewer iframe").contentWindow;
      const send = (source, origin) => window.dispatchEvent(new MessageEvent("message", { data, source, origin }));
      send(window, "https://www.youtube-nocookie.com");
      send(null, "https://www.youtube-nocookie.com");
      send(player, "https://example.com");
      send(player, "https://www.youtube.com.example.com");
      send(player, "null");
    }, error(150));
    assert.deepEqual([await opened(), (await screen()).player], [[], PLAYER + "silentvideo" + PLAYS]);
    await page.evaluate((data) => {
      const source = document.querySelector(".mind-sweeper-viewer iframe").contentWindow;
      window.dispatchEvent(new MessageEvent("message", { data, source, origin: "https://www.youtube.com" }));
    }, error(100));
    assert.deepEqual(await opened(), [["https://youtu.be/silentvideo", "_blank", "noopener"]]);
    await key("Escape");
    await page.evaluate(() => (window.open = window.realOpen));
    youtube.says = [];
    asked();
  });

  await step("YouTube: without a picture the thumbnail keeps its size and its ▶, and the viewer plays. A missing large picture falls back to the small one. An export is made all the same", async () => {
    const before = errors.length;
    // Every case has a video of its own: the browser keeps a picture that it has loaded
    youtube.picture = () => null;
    await loadYouTube(`- 話 ![](https://youtu.be/offlinevid1)\n- 図 ![[構成図.png]]\n`, 2);
    const zoom = await scale();
    const [bare] = await thumbs(await full("話"));
    assert.deepEqual([bare.kind, bare.tag, bare.play, Math.round(bare.w / zoom), Math.round(bare.h / zoom)], ["youtube", "SPAN", true, 128, 72]);
    await openThumb("話");
    const empty = await screen();
    assert.deepEqual([empty.picture, empty.play, empty.w, empty.h], [null, true, 1256, 707]);
    await page.locator(".mind-sweeper-viewer-play").click();
    assert.equal((await screen()).player, PLAYER + "offlinevid1" + PLAYS);
    await key("Escape");
    // YouTube answers a missing large picture with a small gray one (120px wide), with or without an error status
    for (const status of [404, 200]) {
      youtube.picture = (url) => (url.includes("maxres") ? { body: DOT, status } : { file: "wide.jpg" });
      await loadYouTube(`- 話 ![](https://youtu.be/missing0${status})\n`, 1);
      await openThumb("話");
      assert.equal((await screen()).picture, PICTURES + `missing0${status}/mqdefault.jpg`);
      await key("Escape");
    }
    // The gray one in place of the thumbnail: the empty frame is shown instead
    for (const status of [404, 200]) {
      youtube.picture = () => ({ body: DOT, status });
      await loadYouTube(`- 話 ![](https://youtu.be/nothing0${status})\n`, 1);
      const [none] = await thumbs(await full("話"));
      assert.deepEqual([none.tag, none.play, Math.round(none.w / (await scale()))], ["SPAN", true, 128]);
    }
    // The page may not read the picture (no permission from its server): the export leaves out that one, and keeps the others and the ▶
    youtube.picture = () => ({ file: "wide.jpg" });
    await loadYouTube("- 話 ![](https://youtu.be/exportvideo)\n- 図 ![[構成図.png]]\n", 2);
    // The picture of the vault is drawn from its copy, which can be read here
    assert.equal((await thumbs("図"))[0].tag, "CANVAS");
    await page.evaluate(() => (window.h.log.toasts.length = 0));
    const root = await need("検討メモ");
    await page.mouse.click(root.x + 20, root.y + root.h / 2, { button: "right" });
    await pick("全体をエクスポート（PNG）");
    await page.waitForFunction(() => window.h.log.toasts.some((t) => t.startsWith("エクスポートしました")), null, { timeout: 15000 });
    const green = await page.evaluate(async () => {
      const files = window.h.log.files;
      const bitmap = await createImageBitmap(new Blob([files[Object.keys(files).at(-1)]]));
      const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      const d = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 32) < 12 && Math.abs(d[i + 1] - 138) < 12 && Math.abs(d[i + 2] - 112) < 12) count++;
      return count;
    });
    assert.ok(green > 500, "the triangle of the other picture: " + green);
    // Only what the browser says about the pictures that did not come
    assert.deepEqual(errors.splice(before).filter((e) => !/Failed to load resource|blocked by CORS policy/.test(e)), []);
  });

  await step("YouTube: on a phone held upright the video takes nearly the whole width, with previous and next below it. Images, and a phone on its side, are as before", async () => {
    youtube.picture = () => ({ file: "wide.jpg" });
    /** The boxes of the viewer's parts after opening the index-th node, and whether any two of them, or one and the edge of the screen, overlap. */
    const parts = (tp, index) =>
      tp.evaluate(async (i) => {
        const { stage, parts } = window.h.view.canvas;
        parts.thumbs.openViewer(stage.editor.root.children[i]);
        await new Promise((done) => setTimeout(done, 300));
        const box = (name) => document.querySelector(".mind-sweeper-viewer-" + name).getBoundingClientRect();
        const all = Object.fromEntries(["media", "prev", "next", "close", "caption", "play"].filter((n) => document.querySelector(".mind-sweeper-viewer-" + n)).map((n) => [n, box(n)]));
        const list = Object.entries(all);
        const clash = [];
        for (const [a, r] of list) {
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) clash.push(a);
          for (const [b, q] of list) if (a < b && a !== "play" && b !== "play" && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) clash.push(a + "+" + b);
        }
        return { w: all.media.width, h: all.media.height, bottom: all.media.bottom, prev: all.prev.top, middle: all.prev.top + all.prev.height / 2 - innerHeight / 2, clash };
      }, index);
    const NOTE = "- 話 ![とても長い題の講演の動画で画面からはみ出すほどの名前](https://youtu.be/phonevideo1)\n- 図 ![[構成図.png]]\n";
    for (const [width, height] of [[390, 844], [320, 568], [844, 390]]) {
      await withTouch(width, height, "phone", async (t) => {
        await t.page.route(YOUTUBE, answerYouTube);
        await t.page.evaluate((n) => window.h.view.setViewData(n, true), NOTE);
        await t.page.waitForFunction(() => document.querySelectorAll(".mind-sweeper-thumb").length === 2);
        const upright = height > width;
        const video = await parts(t.page, 0);
        const what = JSON.stringify([width, video]);
        assert.ok(Math.abs(video.w / video.h - 16 / 9) < 0.01, what);
        assert.deepEqual(video.clash, [], what);
        if (upright) assert.ok(Math.abs(video.w - (width - 16)) < 0.1 && video.prev >= video.bottom, what);
        else assert.ok(Math.abs(video.middle) < 1 && Math.abs(video.h - (height - 112)) < 0.1, what);
        if (width === 390) await t.page.screenshot({ path: path.join(shots, "32-youtube-phone.png") });
        // Ctrl + wheel: not larger than that
        const grown = await t.page.evaluate(() => {
          document.querySelector(".mind-sweeper-viewer").dispatchEvent(new WheelEvent("wheel", { deltaY: -500, ctrlKey: true, cancelable: true }));
          const r = document.querySelector(".mind-sweeper-viewer-media").getBoundingClientRect();
          return [r.width, r.height];
        });
        assert.ok(Math.abs(grown[0] - video.w) < 0.1 && Math.abs(grown[1] - video.h) < 0.1, JSON.stringify([grown, video]));
        // An image has the buttons beside it, in the middle
        assert.ok(Math.abs((await parts(t.page, 1)).middle) < 1);
      });
    }
    asked();
  });

  await step("YouTube: in a presentation the thumbnail opens the viewer and the video plays; Esc closes the viewer only", async () => {
    await loadYouTube(`- 話 ![](${TALK})\n`, 1);
    await page.getByRole("button", { name: "プレゼンモードを開始" }).click();
    await settle();
    await openThumb("話");
    await key("Space");
    assert.equal((await screen()).player, PLAYER + "abcdefghijk" + PLAYS);
    await key("Escape");
    assert.deepEqual([await viewer(), await page.locator("iframe").count()], [null, 0]);
    assert.equal(await page.evaluate(() => window.h.view.canvas.stage.editor.readOnly), true);
    await key("Escape");
    await settle();
    assert.equal(await page.evaluate(() => window.h.view.canvas.stage.editor.readOnly), false);
    await page.unroute(YOUTUBE);
  });

  await step("Outside files: a dropped file is copied to the note's folder and added at the end of the children of the node it was dropped on. Images and videos are embeds, others links", async () => {
    const START = "- 資料\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.h.log.created.length = 0));
    /** Moves files over the node whose title is title (or the background if none), on its right half unless half is "left". */
    const drag = (type, title, files, half = "right") =>
      page.evaluate(
        async ({ type, title, files, half }) => {
          const data = new DataTransfer();
          for (const [name, base64] of files) {
            const bytes = base64 ? Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) : new Uint8Array(4);
            data.items.add(new File([bytes], name));
          }
          const node = title === null ? null : [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === title);
          const target = node ? node.children[3] : document.querySelector(".mind-sweeper-root");
          const r = (node ?? target).getBoundingClientRect();
          const init = { dataTransfer: data, bubbles: true, cancelable: true, clientX: node ? (half === "left" ? r.x + 3 : r.right - 3) : 40, clientY: node ? r.y + r.height / 2 : 300 };
          const event = new DragEvent(type, init);
          target.dispatchEvent(event);
          return event.defaultPrevented;
        },
        { type, title, half, files: files.map(([name, from]) => [name, from && fs.readFileSync(path.join(__dirname, from)).toString("base64")]) },
      );
    const created = () => page.evaluate(() => window.h.log.created.slice());
    const added = async (expected) => {
      await page.waitForFunction((t) => window.h.text() === t, expected, { timeout: 3000 }).catch(() => undefined);
      assert.equal(await text(), expected);
    };
    assert.equal(await drag("dragenter", "資料", [["写真.png", "fixtures/diagram.png"]]), true);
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
    assert.equal(await messages(), shown);
    // The left half: colored at the top, and the files go just above in the order carried. One undo removes them. A table takes them there too
    assert.equal(await drag("dragover", "ほか", [["前.pdf", null]], "left"), true);
    let over = (await need("ほか")).cls;
    assert.ok(over.includes("mind-sweeper-drop-before") && !over.includes("mind-sweeper-drop-child"), over);
    await drag("dragover", "ほか", [["前.pdf", null]]);
    over = (await need("ほか")).cls;
    assert.ok(!over.includes("mind-sweeper-drop-before") && over.includes("mind-sweeper-drop-child"), over);
    const seen = await messages();
    await drag("drop", "資料 1.pdf", [["前.pdf", null], ["後.png", "fixtures/diagram.png"]], "left");
    await added(before.replace("  - [[資料 1.pdf]]", "  - [[前.pdf]]\n  - ![[後.png]]\n  - [[資料 1.pdf]]"));
    assert.equal(await messages(), seen + 1);
    assert.equal(await selected(), "資料 1.pdf");
    await key("Control+z");
    assert.equal(await text(), before);
    await drag("dragover", "表中", [["x.pdf", null]], "left");
    assert.ok((await need("表中")).cls.includes("mind-sweeper-drop-before"));
    await drag("drop", "表中", [["x.pdf", null]], "left");
    await added(before.replace("\n| 表 |", "\n[[x.pdf]]\n\n| 表 |"));
    await key("Control+z");
    assert.equal(await text(), before);
    // For a copy that finishes at once, 'Copying…' was not shown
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
    const carry = (type, title, draggable, how = "draggable", half = "right") =>
      page.evaluate(
        ({ type, title, draggable, how, half }) => {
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
          const r = (node ?? target).getBoundingClientRect();
          const event = new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: node ? (half === "left" ? r.x + 3 : r.right - 3) : 40, clientY: node ? r.y + r.height / 2 : 300 });
          target.dispatchEvent(event);
          return event.defaultPrevented;
        },
        { type, title, draggable, how, half },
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
    // Both halves, on a node that is not selected and on one that is, while the focus is outside the map (as when dragging from the file list):
    // the color is really painted, and is gone when the files leave
    const painted = (title) =>
      page.evaluate((title) => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === title);
        return [el.classList.contains("is-selected"), getComputedStyle(el).backgroundImage.replace(/,.*/, "")];
      }, title);
    await select("ほか");
    await page.evaluate(() => document.activeElement.blur());
    for (const [title, chosen] of [["資料", false], ["ほか", true]]) {
      assert.deepEqual(await painted(title), [chosen, "none"]);
      await carry("dragover", title, image);
      assert.deepEqual(await painted(title), [chosen, "linear-gradient(to right"]);
      await carry("dragover", title, image, "draggable", "left");
      const top = (await painted(title))[1];
      assert.ok(top.startsWith("linear-gradient(") && !top.includes("to right") && (await need(title)).cls.includes("mind-sweeper-drop-before"));
      await page.evaluate(() => document.querySelector(".mind-sweeper-root").dispatchEvent(new DragEvent("dragleave", { bubbles: true, relatedTarget: document.body })));
      assert.deepEqual(await painted(title), [chosen, "none"]);
    }
    // Taken from the moment it comes onto an element of the map (otherwise the pointer shows "not allowed" until the next dragover). No place is chosen yet
    for (const title of [null, "資料"]) assert.equal(await carry("dragenter", title, image), true);
    assert.equal(await carry("dragenter", "資料", { type: "heading" }), false);
    assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
    // The left half: just above, at the same level, in the order carried. The node dropped on is selected. One undo removes them
    await carry("drop", "企画メモ", { type: "files", files: ["資料.pdf", "wide.jpg"] }, "draggable", "left");
    await added(before.replace("  - [[企画メモ]]", "  - [[資料.pdf]]\n  - ![[wide.jpg]]\n  - [[企画メモ]]"));
    assert.equal(await selected(), "企画メモ");
    await key("Control+z");
    await added(before);
    // On the root both halves add a child
    const root = await page.evaluate(() => document.querySelector(".mind-sweeper-root-node").children[3].textContent.trim());
    await carry("dragover", root, image, "draggable", "left");
    assert.ok((await need(root)).cls.includes("mind-sweeper-drop-child"));
    await carry("drop", root, { type: "file", file: "資料.pdf" }, "draggable", "left");
    await added(before + "\n[[資料.pdf]]\n");
    await key("Control+z");
    await added(before);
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
      target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.right - 1, clientY: r.y + 4 }));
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
        target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.right - 1, clientY: r.y + 4 }));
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
        target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.right - 1, clientY: r.y + 4 }));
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
      ["https://example.com/g", "https://example.com/h"],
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
