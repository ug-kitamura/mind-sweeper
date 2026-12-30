// Phone and tablet: the orange of the search keyword and of a node jumped to, drawn by the map as rectangles behind the text
// (WebKit paints no CSS highlight on text that cannot be selected).
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({ step, shots, withTouch, slide, bigNote, drawnOn }) => {
  /** The rectangles drawn, and the places of the given text (or of the whole text of the nodes when `query` is empty) in the nodes holding them. */
  const look = (t, query) =>
    t.page.evaluate((q) => {
      const box = (r) => [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 2) / 2);
      const marks = [...document.querySelectorAll(".mind-sweeper-text-mark")];
      const wanted = [];
      for (const node of new Set(marks.map((m) => m.parentElement))) {
        const title = node.children[3];
        if (!q) {
          const range = document.createRange();
          range.selectNodeContents(title);
          wanted.push(...[...range.getClientRects()].map(box));
          continue;
        }
        const texts = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
        for (let n = texts.nextNode(); n; n = texts.nextNode()) {
          const text = n.nodeValue.toLowerCase();
          for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) {
            const range = document.createRange();
            range.setStart(n, at);
            range.setEnd(n, at + q.length);
            wanted.push(...[...range.getClientRects()].map(box));
          }
        }
      }
      const first = marks[0];
      const at = first?.getBoundingClientRect();
      return {
        marks: marks.map((m) => box(m.getBoundingClientRect())).sort().map(String),
        wanted: wanted.sort().map(String),
        holders: [...new Set(marks.map((m) => m.parentElement.children[3].textContent.trim().split("\n")[0]))],
        color: first ? getComputedStyle(first).backgroundColor : "",
        // What a finger at the middle of the first rectangle lands on
        under: at ? document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)?.className : "",
        select: getComputedStyle(document.querySelector(".mind-sweeper-node").children[3]).userSelect,
        highlights: ["mind-sweeper-search", "mind-sweeper-jump"].filter((n) => CSS.highlights.has(n)),
      };
    }, query);
  const search = async (t, word) => {
    await t.page.evaluate(() => window.h.view.canvas.openSearch());
    await t.page.keyboard.press("Control+a");
    await t.page.keyboard.type(word);
    await t.wait();
  };
  const close = (a, b) => a.length === b.length && a.every((v, i) => v.split(",").every((n, j) => Math.abs(Number(n) - Number(b[i].split(",")[j])) <= 1));

  await step("Phone: the search keyword gets orange rectangles at the places of the matching text; a finger there lands on the node, and the text stays unselectable", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await search(t, "ノード");
      const seen = await look(t, "ノード");
      assert.ok(seen.marks.length >= 2, JSON.stringify(seen));
      assert.ok(close(seen.marks, seen.wanted), JSON.stringify(seen));
      assert.equal(seen.color, "rgba(255, 138, 0, 0.5)");
      assert.ok(!String(seen.under).includes("mind-sweeper-text-mark"), JSON.stringify(seen.under));
      assert.equal(seen.select, "none");
      assert.deepEqual(seen.highlights, []);
      await t.page.screenshot({ path: path.join(shots, "touch-marks-phone.png") });
      // Zooming and moving the view: the rectangles stay on the text
      const s = await t.state();
      const cx = s.left + s.width / 2, cy = s.top + s.height / 2;
      await t.fingers("touchStart", [[cx - 40, cy], [cx + 40, cy]]);
      await t.fingers("touchMove", [[cx - 70, cy + 30], [cx + 70, cy + 30]]);
      await t.fingers("touchEnd", []);
      await t.wait(500);
      assert.notEqual((await t.state()).scale, s.scale);
      const zoomed = await look(t, "ノード");
      assert.ok(zoomed.marks.length >= 2 && close(zoomed.marks, zoomed.wanted), JSON.stringify(zoomed));
      // Another keyword replaces them, and closing the bar removes them
      await search(t, "markdown");
      const other = await look(t, "markdown");
      assert.deepEqual(other.holders, ["Markdown をそのままマップで編集する"]);
      assert.ok(other.marks.length === 1 && close(other.marks, other.wanted), JSON.stringify(other));
      await t.page.keyboard.press("Escape");
      await t.wait();
      assert.deepEqual((await look(t, "markdown")).marks, []);
    });
  });

  await step("Phone: no rectangle is drawn over the hidden part of tall code", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const lines = Array.from({ length: 60 }, (_, i) => `echo target ${i}`).join("\n");
      // The search shows the first block in full (it jumps there); the second stays cut at a height
      await t.page.evaluate((v) => window.h.view.setViewData(v, true), "# Code\n\n```sh\n" + lines + "\n```\n\n# More\n\n```sh\n" + lines + "\n```\n");
      await t.page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
      await t.wait();
      await search(t, "target");
      const seen = await t.page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-has-text-marks")].map((node) => {
          const title = node.children[3];
          const box = title.getBoundingClientRect();
          const marks = [...node.querySelectorAll(".mind-sweeper-text-mark")].map((m) => m.getBoundingClientRect());
          return { clamped: title.classList.contains("is-clamped"), count: marks.length, inside: marks.every((r) => r.top >= box.top - 1 && r.bottom <= box.bottom + 1) };
        }),
      );
      assert.equal(seen.length, 2, JSON.stringify(seen));
      const [full, cut] = seen[0].clamped ? [seen[1], seen[0]] : seen;
      assert.ok(!full.clamped && full.count === 60, JSON.stringify(seen));
      assert.ok(cut.clamped && cut.count > 0 && cut.count < 60 && cut.inside, JSON.stringify(seen));
    });
  });

  await step("Tablet: the node jumped to from the outline gets orange over its whole text, until another node is selected; desktop draws no rectangles", async () => {
    const choose = (t, title) =>
      t.page.evaluate((v) => {
        const { outline, app } = window.h;
        outline.choose(app.metadataCache.getFileCache().headings.findIndex((h) => h.heading === v));
      }, title);
    await withTouch(1024, 768, "tablet", async (t) => {
      await choose(t, "ノードになるもの");
      await t.wait(500);
      const seen = await look(t, "");
      assert.deepEqual(seen.holders, ["ノードになるもの"]);
      assert.ok(seen.marks.length === 1 && close(seen.marks, seen.wanted), JSON.stringify(seen));
      assert.equal(seen.color, "rgba(255, 138, 0, 0.5)");
      // A search meanwhile: the keyword is not added on top of the node that is already orange
      await search(t, "ノード");
      const both = await look(t, "ノード");
      assert.ok(both.holders.length >= 2, JSON.stringify(both));
      assert.equal(await t.page.evaluate(() => document.querySelector(".mind-sweeper-node.is-selected").querySelectorAll(".mind-sweeper-text-mark").length), 1);
      await t.page.screenshot({ path: path.join(shots, "touch-marks-tablet.png") });
      await t.page.keyboard.press("Escape");
      await t.wait();
      await choose(t, "目的");
      await t.wait(500);
      assert.deepEqual((await look(t, "")).holders, ["目的"]);
      // Selecting another node removes it
      const r = await t.page.evaluate(() => {
        const n = [...document.querySelectorAll(".mind-sweeper-node")].find((e) => e.children[3].textContent.trim() === "仕様").getBoundingClientRect();
        return [n.left + n.width / 2, n.top + n.height / 2];
      });
      await t.fingers("touchStart", [r]);
      await t.fingers("touchEnd", []);
      await t.wait();
      assert.deepEqual((await t.state()).selected, ["仕様"]);
      assert.deepEqual((await look(t, "")).marks, []);
    });
    await withTouch(1024, 768, "", async (t) => {
      await search(t, "ノード");
      const seen = await look(t, "ノード");
      assert.deepEqual(seen.marks, []);
      assert.deepEqual(seen.highlights, ["mind-sweeper-search"]);
    });
  });

  await step("Phone: on a large unfolded map the rectangles of the keyword and of a jump are there on the nodes that come into the pane", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate((v) => window.h.view.setViewData(v, true), bigNote(1200));
      await t.page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
      const d = await drawnOn(t.page);
      await d.unfold();
      await d.lookAt("補足 8-0-0");
      // The keyword is in every second node. The search goes to the first of them
      await search(t, "補足");
      const holders = async () => {
        const seen = await look(t, "補足");
        // The ones in nodes that are not drawn any more are empty
        for (const part of ["marks", "wanted"]) seen[part] = seen[part].filter((v) => v !== "0,0,0,0");
        assert.ok(seen.marks.length >= 3 && close(seen.marks, seen.wanted), JSON.stringify(seen));
        return seen.holders;
      };
      const first = await holders();
      assert.ok(first.length < 100, "none is painted in the nodes that are not drawn: " + first.length);
      // Two fingers move the view on, three times most of its height
      for (let n = 0; n < 3; n++) {
        await t.fingers("touchStart", [[150, 780], [250, 780]]);
        await slide(t, [[150, 780], [250, 780]], [[150, 120], [250, 120]]);
        await t.fingers("touchEnd", []);
        await t.wait();
      }
      await holders();
      /** The nodes in the pane whose text holds the keyword, and how many of them have no rectangle. */
      const unpainted = () =>
        t.page.evaluate(() => {
          const pane = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
          const inside = [...document.querySelectorAll(".mind-sweeper-node:not(.is-outside)")].filter((el) => {
            const r = el.getBoundingClientRect();
            return el.textContent.includes("補足") && r.bottom > pane.top && r.top < pane.bottom && r.right > pane.left && r.left < pane.right;
          });
          return [inside.length, inside.filter((el) => el.querySelectorAll(".mind-sweeper-text-mark").length !== 1).map((el) => el.textContent)];
        });
      const [count, missing] = await unpainted();
      assert.ok(count >= 3, "nodes with the keyword in the pane: " + count);
      assert.deepEqual(missing, []);
      // A node drawn on its own, because it is selected before the view goes there
      const alone = await t.page.evaluate(() => {
        const { stage, parts } = window.h.view.canvas;
        const node = window.drawn.node("補足 14-0-0");
        const { el } = stage.views.get(node.id);
        const marks = () => el.querySelectorAll(".mind-sweeper-text-mark").length;
        const before = [el.classList.contains("is-outside"), marks()];
        parts.commands.select(node);
        const { x, y } = window.drawn.at("補足 14-0-0");
        window.drawn.lookAt(x, y);
        return { before, after: [el.classList.contains("is-outside"), marks()] };
      });
      assert.deepEqual(alone, { before: [true, 0], after: [false, 1] });
      // Back to where it began: the rectangles are not doubled
      await d.lookAt(first[0]);
      await t.wait();
      assert.deepEqual((await unpainted())[1], []);
      await t.page.keyboard.press("Escape");
      await t.wait();
      assert.deepEqual((await look(t, "補足")).marks, []);
      // A node jumped to from the outline keeps its color when the view leaves it and comes back
      await t.page.evaluate(() => window.h.view.canvas.jumpToLine(window.h.text().split("\n").indexOf("## 節 12-1")));
      await t.wait(500);
      assert.deepEqual((await look(t, "")).holders, ["節 12-1"]);
      await d.lookAt("補足 2-0-0");
      await t.wait();
      await d.lookAt("節 12-1");
      const jumped = await look(t, "");
      assert.ok(jumped.marks.length === 1 && close(jumped.marks, jumped.wanted), JSON.stringify(jumped));
    });
  });
};
