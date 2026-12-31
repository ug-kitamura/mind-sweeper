// Notes and nodes, the look, the keys, the pointer, depth, the root, and changes from outside. One page is used from the first step to
// the last, so this area cannot be cut further.
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({
  step, shots, page, open, text, saves, notices, messages, shownMessages, settle, box, need, click, select, selected, key, type,
  editing, retype, foldSize, fieldText, pan, fitInfo, assertFitted, resetView, diff, drag, SAMPLE, menus, pick, action,
  thumbs, withTouch, LONG, longNames, suggestList,
}) => {
  // =====================================================================
  await open();
  const undoAll = async () => {
    for (let i = 0; i < 40 && (await text()) !== SAMPLE; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  };

  // ---------- markdown-node-mapping / map-appearance ----------
  await step("Right after loading, the text is exactly the original and no save is requested", async () => {
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), 0);
    assert.equal(await page.locator(".mind-sweeper-node").count(), 30);
    assert.equal(await selected(), "検討メモ");
  });
  await page.screenshot({ path: path.join(shots, "01-light.png") });

  await step("Each kind becomes a node. Only the bullet dot and the number are labels", async () => {
    assert.equal((await need("目的")).level, "1");
    assert.equal((await need("ノードになるもの")).level, "2");
    assert.equal((await need("Git の差分を小さく保つ")).label, "bullet");
    // Headings, text, code, quotes and tables get no label
    for (const t of ["目的", "ノードになるもの", "見出しと箇条書きと文。", "# これはコメント", "種類単位見出し1 行", "引用はまとめて 1 つ"]) {
      const b = await need(t);
      assert.equal(b.label, "", t);
      assert.equal(b.labelText, "", t);
      assert.equal(await page.locator(".mind-sweeper-node", { hasText: t }).first().locator(".mind-sweeper-label:visible").count(), 0, t);
    }
    assert.equal((await need("コードと表はまとめて 1 つ。")).kind, "text");
    // Only numbered items show the actual number
    assert.equal((await need("箇条書き")).labelText, "2.");
    assert.equal((await need("# これはコメント")).kind, "code");
    assert.equal((await need("種類単位見出し1 行")).kind, "table");
    assert.equal((await need("引用はまとめて 1 つ")).kind, "quote");
    assert.equal((await need("Shift+Enter: 上に足す")).kind, "bullet");
    // The root gets no label
    assert.equal((await need("検討メモ")).labelText, "");
    // A table is shown as a table
    assert.equal(await page.locator(".mind-sweeper-kind-table table tr").count(), 2);
  });

  await step("The bullet dot and the number are slightly smaller and a slightly paler gray than the text, close to it", async () => {
    const look = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.color = "color-mix(in srgb, var(--text-muted) 65%, var(--text-faint))";
      document.body.appendChild(probe);
      const muted = getComputedStyle(probe).color;
      probe.remove();
      const bullet = document.querySelector('.mind-sweeper-label[data-label="bullet"]');
      const dotEl = bullet.querySelector("svg.mind-sweeper-dot");
      const dot = getComputedStyle(dotEl);
      const dotBox = dotEl.getBoundingClientRect();
      // The height of the baseline of the first line of the text to the right of the dot
      const baseline = (() => {
        const probe = document.createElement("span");
        probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
        const first = bullet.parentElement.children[3].querySelector("p") ?? bullet.parentElement.children[3];
        first.prepend(probe);
        const y = probe.getBoundingClientRect().bottom;
        probe.remove();
        return y;
      })();
      const number = [...document.querySelectorAll(".mind-sweeper-kind-ordered .mind-sweeper-label")][0];
      const node = bullet.parentElement;
      return {
        muted,
        base: parseFloat(getComputedStyle(node).fontSize),
        dot: parseFloat(dot.width),
        dotHeight: parseFloat(dot.height),
        dotShape: dotEl.querySelector("circle") ? [dotBox.width, dotBox.height] : null,
        dotColor: dot.fill,
        // How far the dot's center is above the baseline
        dotRise: baseline - (dotBox.top + dotBox.height / 2),
        numberSize: parseFloat(getComputedStyle(number).fontSize),
        numberColor: getComputedStyle(number).color,
        // The vertical center offset between the number and the first line of the text to its right
        numberOffset: (() => {
          const a = number.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(number.parentElement.children[3]);
          const b = range.getClientRects()[0];
          return a.top + a.height / 2 - (b.top + b.height / 2);
        })(),
        text: (() => {
          const probe = document.createElement("div");
          probe.style.color = "var(--text-normal)";
          document.body.appendChild(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return c;
        })(),
        // From the dot's right edge to the text's left edge
        gap: node.children[3].getBoundingClientRect().left - bullet.getBoundingClientRect().right,
      };
    });
    assert.ok(Math.abs(look.dot - look.base * 0.3) < 0.01, "丸の大きさ: " + look.dot);
    // The dot is an SVG circle with equal height and width (a CSS rounded square becomes an ellipse at fractional sizes)
    assert.ok(look.dotShape && Math.abs(look.dotShape[0] - look.dotShape[1]) < 0.01, "丸の形: " + look.dotShape);
    assert.ok(Math.abs(look.dotHeight - look.dot) < 0.01);
    // The dot's center is about 0.38em above the baseline (aligned to the text, not the middle of the line box)
    assert.ok(Math.abs(look.dotRise - look.base * 0.38) < 0.6, "丸の高さ: " + look.dotRise + " / " + look.base);
    assert.equal(look.dotColor, look.muted);
    assert.ok(Math.abs(look.numberSize - look.base * 0.92) < 0.01, "番号の大きさ: " + look.numberSize);
    assert.equal(look.numberColor, look.muted);
    assert.notEqual(look.numberColor, look.text);
    assert.ok(Math.abs(look.numberOffset) < 1.5, "番号と文字の高さのずれ: " + look.numberOffset);
    assert.ok(look.gap <= 4.01, "文字との間: " + look.gap);
  });

  await step("No nodes overlap, and all are to the right of the root", async () => {
    const rects = await page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node")].map((n) => {
        const r = n.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom, n.children[3].textContent];
      }),
    );
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [a, b] = [rects[i], rects[j]];
        const overlap = a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
        assert.ok(!overlap, `重なり: ${a[4]} / ${b[4]}`);
      }
    const rootBox = await need("検討メモ");
    for (const r of rects) if (r[4] !== "検討メモ") assert.ok(r[0] >= rootBox.x + rootBox.w, "右側にある: " + r[4]);
    // The first level is in file order from the top
    const ys = [];
    for (const t of ["社内向けマインドマップツールの検討メモ。", "目的", "仕様", "操作", "今後"]) ys.push((await need(t)).y);
    assert.deepEqual([...ys].sort((a, b) => a - b), ys);
  });

  await step("Branches are not color-coded; only the selected node is colored", async () => {
    const strokes = await page.evaluate(() => [...new Set([...document.querySelectorAll(".mind-sweeper-edge")].map((p) => getComputedStyle(p).stroke))]);
    assert.equal(strokes.length, 1);
    await click("仕様");
    await click("見出しと箇条書きと文。");
    const bg = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-node")].map((n) => [n.dataset.kind, getComputedStyle(n).backgroundColor, n.children[3].textContent]),
      );
    const white = "rgb(255, 255, 255)";
    // Headings are filled with the background color (white). Otherwise only the selected node is colored
    for (const [kind, color, title] of await bg()) {
      if (kind === "root") continue;
      if (kind === "heading") assert.equal(color, white, title);
      else assert.equal(color !== "rgba(0, 0, 0, 0)", title === "見出しと箇条書きと文。", title);
    }
    // A selected heading gets the same selection color as other nodes
    await click("仕様");
    const chosen = (await bg()).filter(([kind, color]) => kind === "heading" && color !== white);
    assert.deepEqual(chosen.map((c) => c[2]), ["仕様"]);
  });

  await step("The font size is the same for the root, headings, text and tables. Headings are boxed with rounded corners; the root is bold white on a pill", async () => {
    const base = (await need("Git の差分を小さく保つ")).fontSize;
    for (const t of ["見出しと箇条書きと文。", "書き戻し", "仕様", "検討メモ", "種類単位見出し1 行", "# これはコメント", "引用はまとめて 1 つ"]) {
      assert.equal((await need(t)).fontSize, base, t);
    }
    // Text inside code, quotes and tables has the same size, font and line height too (styles from Obsidian and themes are not used)
    const inner = await page.evaluate(() => {
      const look = (el) => {
        const s = getComputedStyle(el);
        return [parseFloat(s.fontSize), s.fontFamily, s.lineHeight, s.fontStyle].join(" / ");
      };
      const node = document.querySelector(".mind-sweeper-kind-text");
      return {
        node: look(node),
        blocks: [...document.querySelectorAll(".mind-sweeper-block, .mind-sweeper-block :is(td, th, p, blockquote, pre)")].map(look),
        code: [...document.querySelectorAll(".mind-sweeper-block code")].map((el) => parseFloat(getComputedStyle(el).fontSize)),
        codeFont: [...document.querySelectorAll(".mind-sweeper-block code")].map((el) => getComputedStyle(el).fontFamily),
      };
    });
    assert.ok(inner.blocks.length >= 8);
    assert.deepEqual([...new Set(inner.blocks)], [inner.node]);
    // Only code is monospace and slightly smaller (monospace looks larger at the same size)
    assert.ok(inner.code.length >= 1);
    for (const size of inner.code) assert.ok(Math.abs(size - base * 0.9) < 0.01, "コードの文字: " + size);
    for (const font of inner.codeFont) assert.ok(/mono/i.test(font), font);
    const style = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.color = "var(--interactive-accent)";
      document.body.appendChild(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      const look = (el) => {
        const s = getComputedStyle(el);
        return {
          weight: Number(s.fontWeight), radius: parseFloat(s.borderTopLeftRadius), bg: s.backgroundColor, color: s.color,
          border: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].join(" "),
          borderColor: [...new Set([s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor])].join(" "),
        };
      };
      const heading = (level) => look(document.querySelector('.mind-sweeper-node[data-level="' + level + '"]:not(.is-selected)'));
      return { accent, root: look(document.querySelector(".mind-sweeper-root-node")), h1: heading(1), h2: heading(2) };
    });
    assert.ok(style.root.weight >= 700);
    assert.ok(style.root.radius > 20);
    assert.equal(style.root.bg, style.accent);
    assert.equal(style.root.color, "rgb(255, 255, 255)");
    assert.equal(style.root.border, "0px 0px 0px 0px");
    // Headings look the same for any number of #: a 1px accent border, rounded corners, background color inside, not bold
    assert.deepEqual(style.h1, style.h2);
    assert.equal(style.h1.border, "1px 1px 1px 1px");
    assert.equal(style.h1.borderColor, style.accent);
    assert.ok(style.h1.radius >= 4 && style.h1.radius < 12);
    assert.equal(style.h1.bg, "rgb(255, 255, 255)");
    assert.equal(style.h1.weight, 400);
    // The same size while editing
    await select("仕様");
    await key("F2");
    assert.equal(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".mind-sweeper-title.mind-sweeper-field")).fontSize)), base);
    await key("Escape");
  });

  await step("Links in text are not bold", async () => {
    const weights = await page.evaluate(() => {
      const link = document.querySelector(".mind-sweeper-title a.internal-link");
      return [getComputedStyle(link).fontWeight, getComputedStyle(link.closest(".mind-sweeper-node")).fontWeight];
    });
    assert.deepEqual(weights, ["400", "400"]);
  });

  await step("A line holds up to 50 full-width characters and longer text wraps. The setting changes it", async () => {
    const width = () => page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-kind-bullet .mind-sweeper-title")).maxWidth);
    const base = (await need("Git の差分を小さく保つ")).fontSize;
    assert.equal(await width(), base * 50 + "px");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-block")).maxWidth), base * 50 + "px");
    await page.evaluate(async () => {
      window.h.plugin.data.nodeMaxChars = 20;
      await window.h.plugin.saveSettings();
    });
    assert.equal(await width(), base * 20 + "px");
    // Long text wraps inside the node
    await settle();
    const one = (await need("Git の差分を小さく保つ")).h;
    const long = await need("社内向けマインドマップツールの検討メモ。");
    assert.ok(long.w <= base * 20 + 12, "幅: " + long.w);
    await page.evaluate(async () => {
      window.h.plugin.data.nodeMaxChars = 4;
      await window.h.plugin.saveSettings();
    });
    await settle();
    assert.ok((await need("社内向けマインドマップツールの検討メモ。")).h > one * 1.9);
    await page.evaluate(async () => {
      window.h.plugin.data.nodeMaxChars = 50;
      await window.h.plugin.saveSettings();
    });
    await settle();
    assert.equal((await need("社内向けマインドマップツールの検討メモ。")).h, one);
  });

  /** Whether the underline and the branch join as one line. Returns the largest offset (px). */
  const joints = () =>
    page.evaluate(() => {
      const world = document.querySelector(".mind-sweeper-world");
      const scale = new DOMMatrix(getComputedStyle(world).transform).a;
      const geo = new Map();
      for (const el of document.querySelectorAll(".mind-sweeper-node")) {
        const m = new DOMMatrix(el.style.transform);
        const r = el.getBoundingClientRect();
        // Boxed nodes (the root and headings) have no underline, and the branch connects at the middle of the box's left and right sides
        const boxed = el.classList.contains("mind-sweeper-root-node") || el.dataset.kind === "heading";
        geo.set(el.dataset.id, { x: m.e, y: m.f, w: r.width / scale, h: r.height / scale, boxed });
      }
      const paths = [...document.querySelectorAll(".mind-sweeper-edge")];
      let worst = 0;
      let grid = 0;
      let bend = true;
      const curves = [];
      for (const path of paths) {
        const n = path.getAttribute("d").match(/-?[\d.]+/g).map(Number);
        // M x1,y1 C a,b c,d x2,y2 H x3 (boxed nodes have no H for the underline)
        const [x1, y1, c1x, c1y, c2x, c2y, x2, y2, x3] = n;
        const g = geo.get(path.dataset.id);
        // The branch is horizontal at both ends (joining the underline smoothly). Control points are 50–90% of the width from the ends, farther for nodes farther apart vertically
        const k = (c1x - x1) / (x2 - x1);
        if (Math.abs(c1y - y1) > 0.001 || Math.abs(c2y - y2) > 0.001 || Math.abs(x2 - c2x - (c1x - x1)) > 0.02) bend = false;
        if (k < 0.49 || k > 0.79) bend = false;
        curves.push([Math.abs(y2 - y1) / (x2 - x1), k]);
        const len = path.getTotalLength();
        const from = path.getPointAtLength(0);
        const anchor = (p) => (p.boxed ? p.y + p.h / 2 : p.y + p.h - 0.5);
        // The start must have a line ending at the same height (the parent's underline) or the middle of the parent box's right side
        const starts = [...geo.values()].some((p) => Math.abs(p.x + p.w - x1) < 0.02 && Math.abs(anchor(p) - y1) < 0.02);
        if (!starts) worst = Math.max(worst, 1);
        const tail = g.boxed ? (x3 === undefined ? 0 : 1) : Math.abs(g.x + g.w - x3);
        worst = Math.max(worst, Math.abs(g.x - x2), Math.abs(anchor(g) - y2), tail, Math.abs(from.x - x1), len > 0 ? 0 : 1);
        // At 100%, underlines sit on screen pixel boundaries
        grid = Math.max(grid, Math.abs(g.y + g.h - Math.round(g.y + g.h)), Math.abs(g.x - Math.round(g.x)));
      }
      const m = new DOMMatrix(getComputedStyle(world).transform);
      // The farther apart vertically, the farther the control points (the rounder the corner)
      curves.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < curves.length; i++) if (curves[i][1] < curves[i - 1][1] - 0.01) bend = false;
      const ks = curves.map((c) => c[1]);
      return { count: paths.length, nodes: geo.size, worst, grid, bend, minK: Math.min(...ks), maxK: Math.max(...ks), scale, tx: m.e, ty: m.f };
    });

  await step("A node's underline and branch are one line with no offset at the joint", async () => {
    const j = await joints();
    assert.equal(j.count, j.nodes - 1, "One for each node except the root");
    assert.ok(j.worst < 0.02, "つなぎ目のずれ: " + j.worst);
    // The branch joins the underline horizontally: a gentle S for near nodes, a rounded corner for nodes far apart vertically
    assert.ok(j.bend, "How the branch bends");
    assert.ok(j.minK < 0.55 && j.maxK > 0.74 && j.maxK < 0.79, `制御点の位置: ${j.minK} 〜 ${j.maxK}`);
    assert.equal(j.scale, 1);
    assert.ok(j.grid < 0.01, "ピクセルの境目からのずれ: " + j.grid);
    assert.equal(j.tx, Math.round(j.tx));
    assert.equal(j.ty, Math.round(j.ty));
    // Underlines are not drawn with HTML borders
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-kind-bullet")).borderBottomColor), "rgba(0, 0, 0, 0)");
  });

  // ---------- keyboard-operations: arrows ----------
  await step("→: on an unfolded node, to the vertically closest child; at a leaf, scrolls the view", async () => {
    await select("仕様");
    await key("ArrowRight");
    assert.equal(await selected(), "ノードになるもの");
    await select("キーボード");
    await key("ArrowRight");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await select("F2: 編集");
    const before = await pan();
    await key("ArrowRight");
    assert.equal(await selected(), "F2: 編集");
    const sent = before.x - (await pan()).x;
    assert.ok(sent > 20 && sent < 30, "表示が少しだけ右へ送られる: " + sent);
  });

  await step("→: on a folded node, only unfolds", async () => {
    await select("キーボード");
    await key("Space");
    assert.ok((await need("キーボード")).cls.includes("is-collapsed"));
    assert.equal(await box("F2: 編集"), null);
    await key("ArrowRight");
    assert.equal(await selected(), "キーボード");
    assert.ok(await box("F2: 編集"));
  });

  await step("←: to the parent. On the root, scrolls the view", async () => {
    await select("Shift+Enter: 上に足す");
    await key("ArrowLeft");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await key("ArrowLeft");
    await key("ArrowLeft");
    await key("ArrowLeft");
    assert.equal(await selected(), "検討メモ");
    const before = await pan();
    await key("ArrowLeft");
    assert.equal(await selected(), "検討メモ");
    const sent = (await pan()).x - before.x;
    assert.ok(sent > 20 && sent < 30, "表示が少しだけ左へ送られる: " + sent);
  });

  await step("↑↓: to a sibling, and across parents to the same depth", async () => {
    await select("Enter: 兄弟ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "Tab: 子ノード");
    // The parent (キーボード) has no sibling above, so it goes to the same depth in the branch above (仕様)
    await key("ArrowUp");
    assert.equal(await selected(), "変更のない部分は 元のまま 出力する。");
    await key("ArrowDown");
    assert.equal(await selected(), "Tab: 子ノード");
    await select("F2: 編集");
    await key("ArrowDown");
    assert.equal(await selected(), "ドラッグで移動");
  });

  await step("↑↓: in a branch with no visible node at the same depth, to the deepest visible node", async () => {
    await select("Shift+Enter: 上に足す");
    await key("ArrowDown");
    assert.equal(await selected(), "F2: 編集"); // The branch of the sibling below has no 4th level
    // The branch above is folded: to that folded node
    await select("書き戻し");
    await key("Space");
    await select("Tab: 子ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "書き戻し");
    await key("Space");
    // The branch above has no node at the same depth: to a shallower node
    await select("自動で開く設定");
    await key("ArrowUp");
    assert.equal(await selected(), "マウス");
    await select("Tab: 子ノード");
    await select("社内向けマインドマップツールの検討メモ。");
    await key("ArrowDown");
    assert.equal(await selected(), "目的");
    await select("ドラッグで移動");
    await key("ArrowDown");
    await key("ArrowDown");
    assert.equal(await selected(), "自動で開く設定"); // The branch below (今後) has no 3rd level
  });

  await step("↑↓: at the ends, scrolls the view", async () => {
    await select("社内向けマインドマップツールの検討メモ。");
    const before = await pan();
    await key("ArrowUp");
    assert.equal(await selected(), "社内向けマインドマップツールの検討メモ。");
    const up = (await pan()).y - before.y;
    assert.ok(up > 20 && up < 30, "表示が少しだけ上へ送られる: " + up);
    await resetView();
    await select("今後");
    const mid = await pan();
    await key("ArrowDown");
    assert.equal(await selected(), "今後");
    const down = mid.y - (await pan()).y;
    assert.ok(down > 20 && down < 30, "表示が少しだけ下へ送られる: " + down);
    assert.equal(await text(), SAMPLE);
    await resetView();
  });

  await step("When the selection goes off screen, the view scrolls until it is visible", async () => {
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, -600);
    await settle();
    await select("目的");
    for (let i = 0; i < 3; i++) await key("ArrowDown");
    const b = await need("今後");
    assert.equal(await selected(), "今後");
    assert.ok(b.y > 0 && b.y + b.h < 820, "the selected node is visible");
    await resetView();
  });

  // ---------- keyboard-operations: adding ----------
  await step("Enter adds a sibling of the same kind, Tab adds a child. The first child under a heading is text", async () => {
    await select("自動で開く設定");
    await key("Enter");
    assert.equal(await editing(), 1);
    await type("新しい見出し");
    assert.equal(await selected(), "新しい見出し");
    assert.equal((await need("新しい見出し")).level, "2");
    await key("Tab");
    await type("子の文");
    assert.equal((await need("子の文")).kind, "text");
    await key("Enter");
    await type("その兄弟");
    await key("Shift+Enter");
    await type("前に入る");
    assert.equal((await need("前に入る")).kind, "text");
    // Adding a child to text makes that text a bullet, and the child a bullet too
    await key("Insert");
    assert.equal(await fieldText(), "- ");
    await type("孫");
    assert.equal((await need("前に入る")).kind, "bullet");
    const added = "\n## 新しい見出し\n\n子の文\n\n- 前に入る\n  - 孫\n\nその兄弟\n\n";
    const t = await text();
    assert.ok(t.includes("## 自動で開く設定\n" + added + "## モバイル対応\n"), t.slice(-220));
    assert.deepEqual(diff(SAMPLE, t.replace(added, "")), []);
  });

  await step("In a run of text, text is added; in a run of numbers, a numbered item, and they are renumbered", async () => {
    await select("見出しと箇条書きと文。");
    await key("Enter");
    await type("足した文");
    assert.equal((await need("足した文")).kind, "text");
    assert.ok((await text()).includes("見出しと箇条書きと文。\n足した文\nコードと表はまとめて 1 つ。\n"));
    await select("箇条書き");
    await key("Enter");
    await type("足した番号");
    assert.equal((await need("足した番号")).labelText, "3.");
    assert.equal((await need("文")).labelText, "4.");
    assert.ok((await text()).includes("1. 見出し\n2. 箇条書き\n3. 足した番号\n4. 文\n"));
  });

  await step("Tab during input commits and moves on to typing a child", async () => {
    await select("モバイル対応");
    await key("Enter");
    await type("親になる", "Tab");
    await type("その子");
    assert.ok((await text()).includes("## モバイル対応\n\n## 親になる\n\nその子\n\n## [[関連ノート]]"), (await text()).slice(-160));
  });

  await step("Esc, or a click elsewhere, does not create an empty node", async () => {
    const before = await text();
    const n = await saves();
    await key("Enter");
    await type("やめる", "Escape");
    assert.equal(await text(), before);
    assert.equal(await selected(), "その子");
    // Whether the field is empty or marker-only, Esc and a click elsewhere do not create one
    await key("Enter");
    assert.equal(await fieldText(), "");
    await key("Escape");
    await key("Enter");
    await page.mouse.click(300, 12);
    await settle();
    assert.equal(await editing(), 0);
    await select("その子");
    await key("Tab");
    assert.equal(await fieldText(), "- ");
    await key("Escape");
    await key("Tab");
    await page.mouse.click(300, 12);
    await settle();
    assert.equal(await editing(), 0);
    await select("Tab: 子ノード");
    await key("Enter");
    assert.equal(await fieldText(), "- ");
    await key("Escape");
    await key("Enter");
    await page.mouse.click(300, 12);
    await settle();
    assert.equal(await editing(), 0);
    assert.equal(await text(), before);
    assert.equal(await saves(), n);
  });

  await step("Committing empty text with Enter gives the text '...'", async () => {
    const before = await text();
    await select("その子");
    await key("Enter");
    assert.equal(await fieldText(), "");
    await key("Enter");
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("## 親になる\n\nその子\n...\n\n## [[関連ノート]]"), (await text()).slice(-120));
    assert.equal(await selected(), "...");
    assert.equal((await need("...")).kind, "text");
    // The same when adding repeatedly
    await key("Enter");
    await key("Enter");
    assert.ok((await text()).includes("その子\n...\n...\n\n## [[関連ノート]]"), JSON.stringify((await text()).slice(-120)));
    // It is ordinary text, so typing replaces the content
    assert.equal(await selected(), "...");
    await page.keyboard.type("a");
    assert.equal(await fieldText(), "a");
    await key("Escape");
    for (let i = 0; i < 2; i++) await key("Control+z");
    assert.equal(await text(), before);
    // Existing text also becomes '...' when emptied and committed with Enter. Esc leaves it as it was
    await select("その子");
    await key("F2");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await key("Escape");
    assert.equal(await text(), before);
    await key("F2");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await key("Enter");
    assert.ok((await text()).includes("## 親になる\n\n...\n\n## [[関連ノート]]"), JSON.stringify((await text()).slice(-120)));
    await key("Control+z");
    assert.equal(await text(), before);
  });

  await step("Committing a marker-only field with Enter gives an empty node", async () => {
    const before = await text();
    await select("Tab: 子ノード");
    await key("Enter");
    assert.equal(await fieldText(), "- ");
    await key("Enter");
    assert.equal(await editing(), 0);
    assert.deepEqual(diff(before.replace("- Tab: 子ノード\n", "- Tab: 子ノード\n-\n"), await text()), []);
    // The empty node is selected, and typing can start right away
    assert.equal(await selected(), "");
    assert.equal((await need("")).label, "bullet");
    await page.keyboard.type("a");
    assert.equal(await fieldText(), "- a");
    await key("Escape");
    // Children can be added under an empty node too
    await key("Tab");
    await type("子");
    assert.ok((await text()).includes("- Tab: 子ノード\n-\n  - 子\n- Enter: 兄弟ノード\n"), await text());
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), before);
    // Headings and numbered items can be emptied too
    await select("キーボード");
    await key("F2");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("## ");
    assert.equal(await fieldText(), "## ");
    await key("Enter");
    assert.ok((await text()).includes("# 操作\n\n##\n- Tab: 子ノード\n"), await text());
    assert.equal((await need("")).level, "2");
    await key("Control+z");
    await select("箇条書き");
    await key("F2");
    await page.keyboard.press("Control+a");
    await type("2. ");
    assert.ok((await text()).includes("1. 見出し\n2.\n3. 足した番号\n"), await text());
    await key("Control+z");
    // Writing just '-' in text gives an empty bullet
    await select("見出しと箇条書きと文。");
    await key("F2");
    await page.keyboard.press("Control+a");
    await type("-");
    assert.ok((await text()).includes("## ノードになるもの\n\n-\n\n足した文\nコードと表はまとめて 1 つ。\n"), await text());
    await key("Control+z");
    assert.equal(await text(), before);
    // Even when reduced to the marker, a click elsewhere does not empty it
    const n = await saves();
    await select("Tab: 子ノード");
    await key("F2");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("- ");
    await page.mouse.click(300, 12);
    await settle();
    assert.equal(await editing(), 0);
    assert.equal(await text(), before);
    assert.equal(await saves(), n);
  });

  await step("A node being typed is not written to the file", async () => {
    const before = await text();
    await select("見出しと箇条書きと文。");
    await key("Tab");
    await page.keyboard.type("途中");
    assert.equal(await text(), before);
    await key("Escape");
    assert.equal(await text(), before);
    assert.equal((await need("見出しと箇条書きと文。")).kind, "text");
  });

  await step("Adding a child to a folded node unfolds it", async () => {
    await select("マウス");
    await key("Space");
    assert.equal(await box("ドラッグで移動"), null);
    await key("Tab");
    assert.equal(await editing(), 1);
    assert.ok(await box("ドラッグで移動"));
    await key("Escape");
  });

  await step("Repeated undo goes back to exactly the original text, and redo redoes it", async () => {
    const edited = await text();
    let count = 0;
    for (; count < 40 && (await text()) !== SAMPLE; count++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    for (let i = 0; i < count; i++) await key("Control+Shift+z");
    assert.equal(await text(), edited);
    await key("Control+z");
    await key("Control+y");
    assert.equal(await text(), edited);
    await undoAll();
  });

  // ---------- keyboard-operations: how editing starts ----------
  await step("Typing with a node selected keeps the marker and replaces the content with what is typed", async () => {
    await select("Tab: 子ノード");
    await page.keyboard.type("k");
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- k");
    // While editing, the label is hidden (the marker shows in the input field)
    assert.equal(await page.locator(".mind-sweeper-node.is-editing > .mind-sweeper-label:visible").count(), 0);
    await type("ey", "Escape");
    assert.equal(await text(), SAMPLE);
    assert.equal(await selected(), "Tab: 子ノード");
    await page.keyboard.type("N");
    await type("ew 中身");
    assert.deepEqual(diff(SAMPLE, await text()), [["- Tab: 子ノード", "- New 中身"]]);
    await undoAll();
  });

  await step("Typing with the Japanese IME starts editing with a marker-only field", async () => {
    await select("Tab: 子ノード");
    await page.evaluate(() => {
      const e = new KeyboardEvent("keydown", { key: "Process", isComposing: true, bubbles: true, cancelable: true });
      document.querySelector(".mind-sweeper-root").dispatchEvent(e);
      window.__prevented = e.defaultPrevented;
    });
    await settle();
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- ");
    assert.equal(await page.evaluate(() => window.__prevented), false, "The default action is not prevented, so the field can receive the composing text");
    await page.keyboard.insertText("かな");
    assert.equal(await fieldText(), "- かな");
    // The Enter that confirms a conversion does not commit
    await page.evaluate(() => {
      const field = document.querySelector(".mind-sweeper-title.mind-sweeper-field");
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
    });
    assert.equal(await editing(), 1);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("F2 leaves marker and content as they are and puts the caret at the end", async () => {
    await select("書き戻し");
    await key("F2");
    assert.equal(await fieldText(), "## 書き戻し");
    await type("の方針");
    assert.deepEqual(diff(SAMPLE, await text()), [["## 書き戻し", "## 書き戻しの方針"]]);
    await undoAll();
    // Committing without changes does not change the file and requests no save
    const n = await saves();
    await key("F2");
    await key("Enter");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("Backspace: folds an unfolded node; on a folded node or one without children, moves to the parent", async () => {
    const n = await saves();
    await select("キーボード");
    await key("Backspace");
    assert.equal(await editing(), 0);
    assert.equal(await box("Tab: 子ノード"), null, "It was unfolded, so it folds");
    assert.equal(await selected(), "キーボード");
    await key("Backspace");
    assert.equal(await selected(), "操作", "It is folded, so to the parent");
    await select("キーボード");
    await key("Space");
    assert.ok(await box("Tab: 子ノード"));
    await select("Tab: 子ノード");
    await key("Backspace");
    assert.equal(await selected(), "キーボード", "On a node without children, to the parent");
    // The root folds if unfolded, and nothing happens if folded
    await select("検討メモ");
    await key("Backspace");
    assert.equal(await box("目的"), null);
    await key("Backspace");
    assert.equal(await selected(), "検討メモ");
    await key("Space");
    assert.ok(await box("目的"));
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("A double-click is the same as 2 clicks: it selects, then a node without children starts editing and a node with children folds", async () => {
    await select("目的");
    const b = await need("モバイル対応");
    await page.mouse.dblclick(b.x + 30, b.y + b.h / 2);
    await settle();
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "## モバイル対応");
    await key("Escape");
    assert.equal(await selected(), "モバイル対応");
    const p = await need("仕様");
    await page.mouse.dblclick(p.x + 30, p.y + p.h / 2);
    await settle();
    assert.equal(await editing(), 0);
    assert.ok((await need("仕様")).cls.includes("is-collapsed"));
    await key("Space");
    assert.ok(!(await need("仕様")).cls.includes("is-collapsed"));
    assert.equal(await text(), SAMPLE);
  });

  // ---------- keyboard-operations: code, quotes, tables ----------
  await step("A table opens with F2 or Alt+Enter, commits with Enter, and breaks lines with Alt+Enter", async () => {
    await select("種類単位見出し1 行");
    await key("Alt+Enter");
    const area = page.locator("textarea.mind-sweeper-block-field");
    assert.equal(await area.count(), 1);
    assert.equal(await area.inputValue(), "| 種類 | 単位 |\n| --- | --- |\n| 見出し | 1 行 |");
    await area.fill("| 種類 | 単位 |\n| --- | --- |\n| 見出し | 一行 |");
    // Only one border while editing (none is stacked on the input field)
    const frame = await page.evaluate(() => {
      const a = getComputedStyle(document.querySelector("textarea.mind-sweeper-block-field"));
      const n = getComputedStyle(document.querySelector(".mind-sweeper-node.is-editing-block"));
      return { area: a.borderTopWidth + " " + a.boxShadow + " " + a.outlineStyle, node: n.boxShadow };
    });
    assert.equal(frame.area, "0px none none");
    assert.notEqual(frame.node, "none");
    // Input field text has the same size and font as the surrounding nodes
    const fonts = await page.evaluate(() => {
      const look = (el) => {
        const s = getComputedStyle(el);
        return [parseFloat(s.fontSize), s.fontFamily, s.lineHeight].join(" / ");
      };
      return [look(document.querySelector("textarea.mind-sweeper-block-field")), look(document.querySelector(".mind-sweeper-kind-text"))];
    });
    assert.equal(fonts[0], fonts[1]);
    await page.screenshot({ path: path.join(shots, "05-block-edit.png") });
    await key("Enter");
    assert.deepEqual(diff(SAMPLE, await text()), [["| 見出し | 1 行 |", "| 見出し | 一行 |"]]);
    await undoAll();
    // Alt+Enter and Shift+Enter are line breaks inside the node
    await select("種類単位見出し1 行");
    await key("F2");
    await key("Control+End");
    await key("Alt+Enter");
    await page.keyboard.type("| 文 | 1 行 |");
    await key("Shift+Enter");
    await page.keyboard.type("| 表 | 全体 |");
    assert.equal(await area.count(), 1);
    await key("Enter");
    assert.equal(await area.count(), 0);
    assert.ok((await text()).includes("| 見出し | 1 行 |\n| 文 | 1 行 |\n| 表 | 全体 |\n\n> 引用"), await text());
    await undoAll();
    await select("# これはコメント");
    await key("F2");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    // The code input field uses the same slightly smaller monospace as its display
    const code = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector("textarea.mind-sweeper-block-field"));
      return { size: parseFloat(s.fontSize), font: s.fontFamily, base: parseFloat(getComputedStyle(document.querySelector(".mind-sweeper-kind-text")).fontSize) };
    });
    assert.ok(Math.abs(code.size - code.base * 0.9) < 0.01, "コードの入力欄: " + code.size);
    assert.ok(/mono/i.test(code.font), code.font);
    await page.keyboard.type("x");
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("On a table, typing does not start editing and no child can be added", async () => {
    await select("種類単位見出し1 行");
    await page.keyboard.type("a");
    assert.equal(await editing(), 0);
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    const n = await messages();
    await key("Tab");
    assert.equal(await editing(), 0);
    // Nothing happens, and no notice is shown
    assert.equal(await messages(), n);
    assert.equal(await text(), SAMPLE);
  });

  // ---------- keyboard-operations: delete, reorder, levels, kinds ----------
  await step("Delete removes a node with its children, and Ctrl+Z restores it exactly", async () => {
    await select("キーボード");
    await key("Delete");
    assert.equal(await box("キーボード"), null);
    assert.equal(await box("Shift+Enter: 上に足す"), null);
    assert.equal(await selected(), "マウス");
    assert.ok(!(await text()).includes("Tab: 子ノード"));
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    assert.equal(await selected(), "キーボード");
  });

  await step("Ctrl+up/down reorders, and numbers are renumbered", async () => {
    await select("文");
    await key("Control+ArrowUp");
    await key("Control+ArrowUp");
    assert.ok((await text()).includes("1. 文\n2. 見出し\n3. 箇条書き\n"));
    assert.equal(await selected(), "文");
    assert.equal((await need("文")).labelText, "1.");
    await key("Control+ArrowDown");
    assert.ok((await text()).includes("1. 見出し\n2. 文\n3. 箇条書き\n"));
    await undoAll();
  });

  await step("Ctrl+→ moves a level down, Ctrl+← moves a level up", async () => {
    await select("F2: 編集");
    await key("Control+ArrowRight");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n  - F2: 編集\n"));
    assert.equal(await selected(), "F2: 編集");
    await key("Control+ArrowLeft");
    assert.equal(await text(), SAMPLE);
    // With no sibling above, nothing changes
    await select("Tab: 子ノード");
    const n = await saves();
    await key("Control+ArrowRight");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("A moved node keeps its kind. It changes only when the shape could not be written, and Ctrl+Z restores it", async () => {
    // Raising a bullet into a run of headings makes it a heading
    await select("Enter: 兄弟ノード");
    await key("Control+ArrowLeft");
    assert.equal((await need("Enter: 兄弟ノード")).level, "2");
    assert.ok((await text()).includes("- Tab: 子ノード\n- F2: 編集\n\n## Enter: 兄弟ノード\n\n- Shift+Enter: 上に足す\n\n## マウス\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Putting a heading under a list makes it a bullet, since it cannot stay a heading
    await select("マウス");
    await key("Control+ArrowRight");
    assert.equal((await need("マウス")).kind, "heading");
    await key("Control+z");
    await drag("マウス", "F2: 編集", "right");
    assert.equal((await need("マウス")).kind, "bullet");
    assert.ok((await text()).includes("- F2: 編集\n  - マウス\n    - ドラッグで移動\n    - ホイールでスクロール\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Under a heading, text moved into a run of bullets stays text, and a bullet moved into a run of text stays a bullet
    await drag("見出しと箇条書きと文。", "F2: 編集", "left");
    assert.equal((await need("見出しと箇条書きと文。")).kind, "text");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n\n見出しと箇条書きと文。\n\n- F2: 編集\n"), await text());
    await key("Control+z");
    await drag("Tab: 子ノード", "コードと表はまとめて 1 つ。", "left");
    assert.equal((await need("Tab: 子ノード")).kind, "bullet");
    assert.ok((await text()).includes("見出しと箇条書きと文。\n\n- Tab: 子ノード\n\nコードと表はまとめて 1 つ。\n"), await text());
    await key("Control+z");
    // Putting a bullet under text makes the parent text a bullet. Putting text under a bullet makes the text a bullet
    await drag("Tab: 子ノード", "見出しと箇条書きと文。", "right");
    assert.equal((await need("Tab: 子ノード")).kind, "bullet");
    assert.equal((await need("見出しと箇条書きと文。")).kind, "bullet");
    assert.ok((await text()).includes("- 見出しと箇条書きと文。\n  - Tab: 子ノード\n\nコードと表はまとめて 1 つ。\n"), await text());
    await key("Control+z");
    await drag("コードと表はまとめて 1 つ。", "F2: 編集", "right");
    assert.equal((await need("コードと表はまとめて 1 つ。")).kind, "bullet");
    assert.ok((await text()).includes("- F2: 編集\n  - コードと表はまとめて 1 つ。\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Retyping the marker changes the kind. Rewriting only the number keeps the order of the run", async () => {
    await select("Tab: 子ノード");
    await key("F2");
    assert.equal(await fieldText(), "- Tab: 子ノード");
    await retype(1, "1.");
    assert.equal(await fieldText(), "1. Tab: 子ノード");
    await key("Enter");
    assert.equal((await need("Tab: 子ノード")).labelText, "1.");
    const t = await text();
    assert.ok(t.includes("## キーボード\n1. Tab: 子ノード\n\n- Enter: 兄弟ノード\n"), t);
    assert.equal(await selected(), "Tab: 子ノード");
    await key("F2");
    await retype(2, "-");
    await key("Enter");
    assert.equal(await text(), SAMPLE);
    await undoAll();
    // Children come along
    await select("Enter: 兄弟ノード");
    await key("F2");
    await retype(1, "1.");
    await key("Enter");
    assert.ok((await text()).includes("1. Enter: 兄弟ノード\n   - Shift+Enter: 上に足す\n"), await text());
    await undoAll();
    // A numbered item shows its actual number. Rewriting only the number changes nothing
    await select("箇条書き");
    const n = await saves();
    await key("F2");
    assert.equal(await fieldText(), "2. 箇条書き");
    await retype(1, "7");
    await key("Enter");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("The input field of a new node starts with the marker of its kind", async () => {
    await select("マウス");
    await key("Enter");
    assert.equal(await fieldText(), "## ");
    await key("Escape");
    await select("箇条書き");
    await key("Enter");
    assert.equal(await fieldText(), "3. ");
    await key("Escape");
    await select("見出しと箇条書きと文。");
    await key("Enter");
    assert.equal(await fieldText(), "");
    await key("Escape");
    await select("マウス");
    await key("Tab");
    assert.equal(await fieldText(), "- ");
    // A new node's kind changes too when the marker is retyped
    await retype(1, "1.");
    await page.keyboard.press("End");
    await type("番号で足す");
    assert.ok((await text()).includes("- ホイールでスクロール\n\n1. 番号で足す\n"), await text());
    await undoAll();
  });

  await step("Adding, removing or deleting a heading's # changes its place", async () => {
    // One more: to the end of the children of the sibling just above (the same as moving a level down)
    await select("マウス");
    await key("F2");
    await retype(0, "#");
    await key("Enter");
    assert.equal(await selected(), "マウス");
    assert.equal((await need("マウス")).level, "3");
    let t = await text();
    assert.ok(t.includes("- F2: 編集\n\n### マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n# 今後"), t);
    assert.ok((await need("マウス")).x > (await need("キーボード")).x + 50);
    // One fewer: to the sibling right below the parent (the same as moving a level up)
    await key("F2");
    await retype(1, "");
    await key("Enter");
    t = await text();
    assert.ok(t.includes("- F2: 編集\n\n## マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n# 今後"), t);
    assert.ok(Math.abs((await need("マウス")).x - (await need("キーボード")).x) < 1);
    await undoAll();
    // Changing to -: becomes a bullet at the end of the branch of the sibling just above, and children come along
    await select("マウス");
    await key("F2");
    await retype(2, "-");
    await key("Enter");
    assert.equal((await need("マウス")).kind, "bullet");
    assert.ok((await text()).includes("- F2: 編集\n- マウス\n  - ドラッグで移動\n  - ホイールでスクロール\n\n# 今後"), await text());
    await undoAll();
    // Turning a bullet into a heading: only that node and its children move, placed after the run of non-headings
    await select("Enter: 兄弟ノード");
    await key("F2");
    await retype(1, "###");
    await key("Enter");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    assert.ok((await text()).includes("- Tab: 子ノード\n- F2: 編集\n\n### Enter: 兄弟ノード\n\n- Shift+Enter: 上に足す\n\n## マウス"), await text());
    await undoAll();
  });

  await step("Task items: checkbox, dimmed text with strikethrough, toggled by click, Ctrl+L and rewriting the marker", async () => {
    await select("F2: 編集");
    await key("F2");
    await retype(0, "");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("[ ] ");
    assert.equal(await fieldText(), "- [ ] F2: 編集");
    await key("Enter");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- [ ] F2: 編集"]]);
    let b = await need("F2: 編集");
    assert.equal(b.check, "off");
    assert.equal(b.label, "", "A task item gets no dot label");
    assert.ok(!b.cls.includes("is-checked"));
    // Clicking the checkbox checks it
    const icon = async (title) => {
      const r = await page.evaluate((t) => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
        const c = el.querySelector(".mind-sweeper-check").getBoundingClientRect();
        return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
      }, title);
      await page.mouse.click(r.x, r.y);
      await settle();
    };
    await icon("F2: 編集");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- [x] F2: 編集"]]);
    b = await need("F2: 編集");
    assert.equal(b.check, "on");
    assert.ok(b.cls.includes("is-checked"));
    const deco = () =>
      page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-node.is-checked");
        const accent = getComputedStyle(document.querySelector(".mind-sweeper-root-node")).backgroundColor;
        const probe = document.createElement("div");
        probe.style.color = "var(--text-muted)";
        document.body.appendChild(probe);
        const muted = getComputedStyle(probe).color;
        probe.remove();
        const title = getComputedStyle(el.children[3]);
        const icon = el.querySelector(".mind-sweeper-check-icon");
        const mark = getComputedStyle(el.querySelector(".mind-sweeper-check-mark"));
        return {
          line: title.textDecorationLine, color: title.color, muted, accent,
          fill: getComputedStyle(icon).fill, stroke: getComputedStyle(icon.querySelector("rect")).stroke,
          mark: mark.display === "none" ? null : mark.stroke,
        };
      });
    // Checked is an accent-filled box with a white check. The text is slightly dimmed with a strikethrough
    let d = await deco();
    assert.equal(d.line, "line-through");
    assert.equal(d.color, d.muted);
    assert.equal(d.fill, d.accent);
    assert.equal(d.stroke, d.accent);
    assert.equal(d.mark, "rgb(255, 255, 255)");
    // While editing there is no strikethrough and the text is not dimmed
    await key("F2");
    d = await deco();
    assert.equal(d.line, "none");
    assert.notEqual(d.color, d.muted);
    await key("Escape");
    // Clicking the checkbox of a selected node only changes the check
    await icon("F2: 編集");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- [ ] F2: 編集"]]);
    // Ctrl+L toggles it too
    await key("Control+l");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- [x] F2: 編集"]]);
    // While editing, [x] is shown as text, and rewriting it changes the state
    await key("F2");
    assert.equal(await fieldText(), "- [x] F2: 編集");
    assert.equal(await page.locator(".mind-sweeper-node.is-editing > .mind-sweeper-check:visible").count(), 0);
    await key("Escape");
    // Enter on a task item gives a new unchecked task item
    await key("Enter");
    assert.equal(await fieldText(), "- [ ] ");
    await type("次にやること");
    assert.ok((await text()).includes("- [x] F2: 編集\n- [ ] 次にやること\n"), await text());
    // The strikethrough does not apply to children
    await select("F2: 編集");
    await key("Tab");
    await type("子");
    assert.ok((await text()).includes("- [x] F2: 編集\n  - 子\n- [ ] 次にやること\n"), await text());
    assert.equal(await page.evaluate(() => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent === "子");
      return getComputedStyle(el.children[3]).textDecorationLine;
    }), "none");
    await page.screenshot({ path: path.join(shots, "06-check.png") });
    // Ctrl+L on a bullet without a checkbox makes it an unchecked task item. Nothing happens on a heading
    await select("Tab: 子ノード");
    await key("Control+l");
    assert.ok((await text()).includes("- [ ] Tab: 子ノード\n"));
    await select("マウス");
    const n = await saves();
    await key("Control+l");
    assert.equal(await saves(), n);
    // A numbered task item has the checkbox after the number
    await select("文");
    await key("Control+l");
    b = await need("文");
    assert.equal(b.labelText, "3.");
    assert.equal(b.check, "off");
    // An unchecked box has no check mark drawn
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-check:not(.is-on) .mind-sweeper-check-mark")).display), "none");
    assert.ok((await text()).includes("3. [ ] 文\n"));
    await undoAll();
  });

  await step("Ctrl+Home goes to the root, Ctrl+End to the bottom visible node", async () => {
    await select("Shift+Enter: 上に足す");
    await key("Control+End");
    assert.equal(await selected(), "関連ノート へのリンク");
    await key("Control+Home");
    assert.equal(await selected(), "検討メモ");
    await select("今後");
    await key("Space");
    await select("目的");
    await key("Control+End");
    assert.equal(await selected(), "今後");
    await key("Space");
    assert.equal(await text(), SAMPLE);
  });

  await step("Home goes to the top sibling of the same parent, End to the bottom one", async () => {
    await select("Enter: 兄弟ノード");
    await key("End");
    assert.equal(await selected(), "F2: 編集");
    await key("End");
    assert.equal(await selected(), "F2: 編集");
    await key("Home");
    assert.equal(await selected(), "Tab: 子ノード");
    // It does not move to a node with a different parent
    await select("書き戻し");
    await key("Home");
    assert.equal(await selected(), "ノードになるもの");
    await key("End");
    assert.equal(await selected(), "書き戻し");
    // With only one child, and on the root, it does not move
    await select("Shift+Enter: 上に足す");
    await key("Home");
    await key("End");
    assert.equal(await selected(), "Shift+Enter: 上に足す");
    await select("検討メモ");
    await key("End");
    assert.equal(await selected(), "検討メモ");
    // While editing, only the caret moves inside the input field
    await select("F2: 編集");
    await key("F2");
    await key("Home");
    await page.keyboard.type("x");
    assert.equal(await fieldText(), "x- F2: 編集");
    await key("Escape");
    assert.equal(await selected(), "F2: 編集");
    assert.equal(await text(), SAMPLE);
  });

  await step("Typing '[[' shows suggestions of notes and files, and choosing one inserts a link", async () => {
    const items = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-suggest-item")].map((el) => ({
          title: el.querySelector(".mind-sweeper-suggest-text > span").textContent,
          note: el.querySelector(".mind-sweeper-suggest-note")?.textContent ?? "",
          label: el.querySelector(".mind-sweeper-suggest-label")?.textContent ?? "",
          height: el.offsetHeight,
          on: el.classList.contains("is-selected"),
        })),
      );
    const titles = async () => (await items()).map((i) => i.title);
    const chosen = async () => (await items()).find((i) => i.on)?.title ?? null;
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type(" [");
    assert.deepEqual(await titles(), []);
    await page.keyboard.type("[");
    // With nothing typed: the open note, the files in its folder (the top of the vault, so nothing counts as below it), the one recent
    // file that is elsewhere, and the rest. No name has its extension; a file that is not a note has it as a label. The folder is below
    const first = await items();
    assert.equal(first[0].title, "検討メモ");
    assert.deepEqual(
      first.map((i) => [i.note, i.title, i.label].join("|")).slice(1, 7).sort(),
      ["|README|", "|demo|MP4", "|操作|GIF", "|構成図|", "|構成図|PNG", "|関連ノート|"].sort(),
    );
    assert.deepEqual([first[7].note, first[7].title], ["議事録/", "2026-12-08 定例"]);
    assert.deepEqual(first.slice(8).map((i) => i.note + i.title).sort(), ["img/wide", "設計/関連する調査", "資料/論文", "議事録/2026-12-01 定例"].sort());
    assert.equal(first[0].height < first[7].height, true, "a file at the top of the vault has no second line");
    assert.equal((await suggestList(page)).misplaced, 0);
    assert.equal(await chosen(), "検討メモ");
    /** Where the list is, from the input field and the map. */
    const placed = () => page.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const [list, field, root] = [".mind-sweeper-suggest", ".mind-sweeper-title.mind-sweeper-field", ".mind-sweeper-root"].map((q) => r(document.querySelector(q)));
      return { below: list.top - field.bottom, above: field.top - list.bottom, inside: list.left >= root.left && list.right <= root.right && list.bottom <= root.bottom, left: list.left - field.left };
    });
    // Right below or right above the '[[', kept inside the map
    const all = await placed();
    assert.ok([all.above, all.below].some((gap) => gap >= 0 && gap < 12), "位置: " + JSON.stringify(all));
    assert.ok(all.inside && all.left > 20);
    // Typed text narrows them down. Up and down choose, wrapping at the ends
    await page.keyboard.type("関連");
    assert.deepEqual(await titles(), ["関連ノート", "関連する調査"]);
    // These fit below, so they appear right below the '[[', kept inside the map
    const place = await placed();
    assert.ok(place.below >= 0 && place.below < 12, "位置: " + place.below);
    assert.ok(place.inside && place.left > 20);
    assert.equal(await chosen(), "関連ノート");
    await page.keyboard.press("ArrowDown");
    assert.equal(await chosen(), "関連する調査");
    await page.keyboard.press("ArrowDown");
    assert.equal(await chosen(), "関連ノート");
    await page.keyboard.press("ArrowUp");
    assert.equal(await chosen(), "関連する調査");
    // Enter only inserts the suggestion; editing continues
    await page.keyboard.press("Enter");
    assert.equal(await fieldText(), "- F2: 編集 [[関連する調査]]");
    assert.deepEqual(await titles(), []);
    assert.equal(await editing(), 1);
    await page.keyboard.type(" を見る");
    await key("Enter");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- F2: 編集 [[関連する調査]] を見る"]]);
    await undoAll();
    // Tab inserts too. So does a click, and the input field keeps focus
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("[[read");
    assert.deepEqual(await titles(), ["README"]);
    await page.keyboard.press("Tab");
    assert.equal(await fieldText(), "- F2: 編集[[README]]");
    await page.keyboard.type("[[定例");
    // Only the left button chooses. The right one leaves the list and the text as they are
    await page.locator(".mind-sweeper-suggest-item", { hasText: "2026-12-08" }).click({ button: "right" });
    assert.equal(await fieldText(), "- F2: 編集[[README]][[定例");
    assert.equal((await titles()).length, 2);
    await page.locator(".mind-sweeper-suggest-item", { hasText: "2026-12-08" }).click();
    assert.equal(await fieldText(), "- F2: 編集[[README]][[2026-12-08 定例]]");
    assert.equal(await editing(), 1);
    // Esc closes only the suggestions. Another Esc ends editing
    await page.keyboard.type("[[");
    assert.equal((await titles()).length, 12);
    await page.keyboard.press("Escape");
    assert.deepEqual(await titles(), []);
    assert.equal(await editing(), 1);
    // Nothing is shown when no file matches, or when a heading (#) or alias (|) is typed
    await page.keyboard.type("どこにも無い");
    assert.deepEqual(await titles(), []);
    await key("Escape");
    assert.equal(await editing(), 0);
    await key("F2");
    await page.keyboard.type("[[関連ノート");
    assert.deepEqual(await titles(), ["関連ノート"]);
    await page.keyboard.type("#");
    assert.deepEqual(await titles(), []);
    await key("Escape");
    // When editing ends with suggestions showing, they disappear too
    await key("F2");
    await page.keyboard.type("[[");
    assert.equal((await titles()).length, 12);
    await page.mouse.click(300, 12);
    await settle();
    assert.equal(await page.locator(".mind-sweeper-suggest").count(), 0);
    await undoAll();
    // Not shown on the root (the file name)
    await select("検討メモ");
    await key("F2");
    await page.keyboard.type("[[");
    assert.equal(await page.locator(".mind-sweeper-suggest").count(), 0);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("Choosing an image or a video after '[[' writes an embed, any other file a link", async () => {
    /** The rows as they read: the name, and the label after a space. */
    const listedNow = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-suggest-item")].map((el) =>
          [".mind-sweeper-suggest-text > span", ".mind-sweeper-suggest-label"].flatMap((q) => el.querySelector(q)?.textContent ?? []).join(" "),
        ),
      );
    /** Types it at the end of the node, checks what is listed, and chooses the row that reads so. */
    const choose = async (typed, listed, name) => {
      await select("F2: 編集");
      await key("F2");
      await page.keyboard.type(typed);
      assert.deepEqual(await listedNow(), listed);
      for (let i = listed.indexOf(name); i > 0; i--) await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      assert.equal(await editing(), 1);
      return fieldText();
    };
    // A note and an image with the same name are told apart by the label. The image becomes a thumbnail
    assert.equal(await choose("[[構成", ["構成図", "構成図 PNG"], "構成図 PNG"), "- F2: 編集![[構成図.png]]");
    await key("Enter");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- F2: 編集![[構成図.png]]"]]);
    await page.waitForFunction(() => document.querySelectorAll(".mind-sweeper-thumb").length === 1);
    assert.deepEqual((await thumbs("F2: 編集")).map((t) => t.kind), ["image"]);
    await undoAll();
    assert.equal(await text(), SAMPLE);
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 0);
    // The extension, which the name does not show, still finds the file, alone or after the name
    assert.equal(await choose("[[構成図.png", ["構成図 PNG"], "構成図 PNG"), "- F2: 編集![[構成図.png]]");
    await key("Escape");
    // A "!" already typed is not doubled, and the text before it stays
    assert.equal(await choose("見る! ![[png", ["構成図 PNG"], "構成図 PNG"), "- F2: 編集見る! ![[構成図.png]]");
    await key("Escape");
    assert.equal(await choose("![[mp4", ["demo MP4"], "demo MP4"), "- F2: 編集![[demo.mp4]]");
    await key("Escape");
    // A PDF is a link
    assert.equal(await choose("[[論", ["論文 PDF"], "論文 PDF"), "- F2: 編集[[論文.pdf]]");
    await key("Escape");
    // A "!" typed before a link stays, for a note and for a PDF
    assert.equal(await choose("![[read", ["README"], "README"), "- F2: 編集![[README]]");
    await key("Escape");
    assert.equal(await choose("![[論", ["論文 PDF"], "論文 PDF"), "- F2: 編集![[論文.pdf]]");
    // The input's own undo brings back what was typed, "!" included
    await key("Escape");
    assert.equal(await choose("![[png", ["構成図 PNG"], "構成図 PNG"), "- F2: 編集![[構成図.png]]");
    await key("Control+z");
    assert.equal(await fieldText(), "- F2: 編集![[png");
    await key("Escape");
    if (await editing()) await key("Escape");
    assert.equal(await editing(), 0);
    assert.equal(await text(), SAMPLE);
  });

  await step("A PDF gets a link with a visible text when Obsidian writes Markdown links, and an image chosen inside '![[]]' leaves one '!' and one ']]'", async () => {
    // Obsidian set to Markdown links: here a file that is not a note gets no text
    await page.evaluate(() => {
      const manager = window.h.app.fileManager;
      window.wikilink = manager.generateMarkdownLink;
      manager.generateMarkdownLink = (file) => (file.extension === "md" ? `[${file.basename}](${file.path})` : `![](${file.path})`);
    });
    const choose = async (typed) => {
      await select("F2: 編集");
      await key("F2");
      await page.keyboard.type(typed);
      await page.keyboard.press("Enter");
      return fieldText();
    };
    assert.equal(await choose("[[論"), "- F2: 編集[論文.pdf](資料/論文.pdf)");
    await key("Escape");
    assert.equal(await choose("[[read"), "- F2: 編集[README](README.md)");
    await key("Escape");
    // An image is shown as a thumbnail, with or without a text
    assert.equal(await choose("![[png"), "- F2: 編集![](構成図.png)");
    await key("Escape");
    await page.evaluate(() => void (window.h.app.fileManager.generateMarkdownLink = window.wikilink));

    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("![[]]");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.type("png");
    await page.keyboard.press("Enter");
    assert.equal(await fieldText(), "- F2: 編集![[構成図.png]]");
    await key("Escape");
    assert.equal(await editing(), 0);
    assert.equal(await text(), SAMPLE);
  });

  /** A point on the left part of a node of a page of `withTouch`. */
  const middle = async (t, title) => {
    const b = await t.box(title);
    return [b.x + Math.min(20, b.w / 2), b.y + b.h / 2];
  };
  await step("Long names in the '[[' suggestions wrap, with the label of the extension and the folder to be seen", async () => {
    await withTouch(1200, 1100, "", async (t) => {
      await longNames(t.page, "項目");
      await t.wait();
      await t.page.mouse.click(...(await middle(t, "項目")));
      await t.page.keyboard.press("F2");
      await t.page.keyboard.type("[[2026年度");
      await t.wait(100);
      const list = await suggestList(t.page);
      assert.equal(list.titles.length, 8);
      assert.equal(list.titles.filter((title) => title === LONG).length, 4);
      assert.deepEqual(list.labels.filter(Boolean).sort(), ["PDF", "PNG"]);
      assert.equal(list.misplaced, 0);
      assert.ok(list.notes.includes("資料/2026/構成/") && list.notes.includes("保管/2025/構成/"), list.notes.join());
      assert.ok(list.wrapped && !list.cut && list.inside, JSON.stringify(list));
      assert.ok(list.below >= 0 || list.above >= 0, JSON.stringify(list));
      await t.page.screenshot({ path: path.join(shots, "suggest-long-names.png") });
    });
  });

  /** The files of a vault for the order, with `Maps/Plan.md` open. */
  const nearVault = (page) =>
    page.evaluate(() => {
      const { app, view } = window.h;
      const file = (path) => {
        const name = path.replace(/^.*\//, "");
        const folder = path.replace(/\/?[^/]*$/, "");
        return { path, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, ""), parent: { isRoot: () => !folder, path: folder || "/" } };
      };
      const paths = ["Old/a.md", "Old/deep/b.md", "Reports/r2.md", "Reports/r10.md", "Maps2/c.md", "Recent/last.md", "Recent/before.png", "Maps/assets/demo.mp4", "Maps/Plan.md", "Maps/figure.png", "Reports/closed/d.md", ...Array.from({ length: 30 }, (_, i) => `Rest/z${i + 1}.md`)];
      const files = paths.map(file);
      app.vault.getFiles = () => files;
      app.workspace.getLastOpenFiles = () => ["Recent/last.md", "Maps/figure.png", "Recent/before.png"];
      view.file.path = "Maps/Plan.md";
      view.setViewData("- item\n", true);
    });
  const startList = async (t) => {
    await t.wait();
    await t.page.mouse.click(...(await middle(t, "item")));
    await t.page.keyboard.press("F2");
    await t.page.keyboard.type("[[");
    await t.wait(100);
    return suggestList(t.page);
  };
  const named = (list) => list.titles.map((title, i) => list.notes[i] + title);

  await step("With nothing after '[[' the suggestions go from the open note outward: its folder, below it, recent, the rest", async () => {
    await withTouch(1200, 900, "", async (t) => {
      await nearVault(t.page);
      const list = await startList(t);
      const near = ["Maps/Plan", "Maps/figure", "Maps/assets/demo", "Recent/last", "Recent/before"];
      const rest = ["Old/a", "Old/deep/b", "Maps2/c", "Reports/closed/d", "Reports/r2", "Reports/r10", ...Array.from({ length: 30 }, (_, i) => `Rest/z${i + 1}`)];
      assert.deepEqual(named(list), [...near, ...rest]);
      assert.deepEqual(list.labels.slice(0, 5), ["", "PNG", "MP4", "", "PNG"]);
      // Five rows are in sight, over the map's own width, and the look is that of Obsidian's editor
      assert.equal(list.shown.filter(Boolean).length, 5);
      assert.ok(list.box.w === 500 && list.most > 0 && !list.cut && list.misplaced === 0, JSON.stringify(list.box));
      const look = await t.page.evaluate(() => {
        const of = (q) => document.querySelector(".mind-sweeper-suggest-item:nth-child(2) " + q);
        const css = (q) => (({ color, fontSize }) => [color, fontSize])(getComputedStyle(of(q)));
        const [name, folder] = [of(".mind-sweeper-suggest-text > span"), of(".mind-sweeper-suggest-note")].map((el) => el.getBoundingClientRect());
        return { below: folder.top >= name.bottom - 2, left: folder.left - name.left, note: css(".mind-sweeper-suggest-note"), text: css(".mind-sweeper-suggest-text") };
      });
      assert.deepEqual(look, { below: true, left: 0, note: ["rgb(92, 92, 92)", "12px"], text: ["rgb(34, 34, 34)", "15px"] });
      // For an equal match the nearer comes first too
      await t.page.keyboard.type("png");
      await t.wait(100);
      assert.deepEqual(named(await suggestList(t.page)), ["Maps/figure", "Recent/before"]);
    });
  });

  await step("What matches the typed text is bold in the names of the '[[' suggestions, not in the folders", async () => {
    await withTouch(1200, 900, "", async (t) => {
      await nearVault(t.page);
      const typed = async (query) => {
        await t.page.keyboard.type(query);
        await t.wait(100);
        return (await suggestList(t.page)).marked;
      };
      assert.ok((await startList(t)) && (await suggestList(t.page)).marked.every((row) => !row.includes("[")));
      // The case does not count, and the letters stay as the name has them
      assert.deepEqual(await typed("PLA"), ["[Pla]n Maps/"]);
      for (let i = 0; i < 3; i++) await t.page.keyboard.press("Backspace");
      // Two words in separate places, typed in the other order
      assert.deepEqual(await typed("n pl"), ["[Pl]a[n] Maps/"]);
      for (let i = 0; i < 4; i++) await t.page.keyboard.press("Backspace");
      // Only the extension matches
      assert.deepEqual(await typed("png"), ["figure Maps/", "before Recent/"]);
      for (let i = 0; i < 3; i++) await t.page.keyboard.press("Backspace");
      // The folder is compared too, but stays as it is
      assert.deepEqual(await typed("maps/fig"), ["[fig]ure Maps/"]);
      // Choosing it writes the whole name
      await t.page.keyboard.press("Enter");
      assert.equal(await t.page.evaluate(() => document.querySelector(".mind-sweeper-field").textContent), "- item![[figure.png]]");
    });
  });

  await step("Moving the mouse over the '[[' suggestions chooses the row under it; a list that scrolls or changes under a mouse that stands still does not", async () => {
    await withTouch(1200, 900, "", async (t) => {
      await nearVault(t.page);
      const { box } = await startList(t);
      const at = (row) => [box.x + 200, box.y + 7 + 50 * row + 25];
      // Marks the elements, to see that the rows are not built again
      await t.page.evaluate(() => [...document.querySelector(".mind-sweeper-suggest").children].forEach((row, i) => (row.mark = i)));
      const kept = () => t.page.evaluate(() => [...document.querySelector(".mind-sweeper-suggest").children].every((row, i) => row.mark === i));
      const chosen = async () => (await suggestList(t.page)).chosen;
      await t.page.mouse.move(...at(1));
      await t.page.mouse.move(...at(2), { steps: 3 });
      assert.equal(await chosen(), 2);
      // The keys go on from there, and the still mouse does not take the choice back
      await t.page.keyboard.press("ArrowDown");
      await t.wait(200);
      assert.equal(await chosen(), 3);
      await t.page.mouse.wheel(0, 120);
      await t.wait(300);
      const wheeled = await suggestList(t.page);
      assert.ok(wheeled.scroll > 100 && wheeled.chosen === 3, JSON.stringify([wheeled.scroll, wheeled.chosen]));
      // A small real move chooses the row that is there now, and the list stays where it is
      await t.page.mouse.move(at(2)[0] + 3, at(2)[1]);
      const moved = await suggestList(t.page);
      assert.deepEqual([moved.chosen, moved.scroll], [Math.floor((at(2)[1] - box.y - 7 + wheeled.scroll) / 50), wheeled.scroll]);
      // ↑ from the first goes to the last, in sight, and ↓ back to the first
      for (let i = moved.chosen; i > 0; i--) await t.page.keyboard.press("ArrowUp");
      assert.deepEqual([await chosen(), (await suggestList(t.page)).scroll], [0, 0]);
      await t.page.keyboard.press("ArrowUp");
      await t.wait(200);
      const last = await suggestList(t.page);
      assert.deepEqual([last.chosen, last.shown.at(-1)], [last.titles.length - 1, true]);
      await t.page.keyboard.press("ArrowDown");
      await t.wait(200);
      const round = await suggestList(t.page);
      assert.deepEqual([round.chosen, round.scroll], [0, 0]);
      assert.equal(await kept(), true);
      // Typing builds new rows under the still mouse, and the first is chosen
      await t.page.keyboard.type("z");
      await t.wait(300);
      assert.equal(await chosen(), 0);
      // Enter takes what the mouse chose
      await t.page.mouse.move(...at(1), { steps: 3 });
      assert.equal(await chosen(), 1);
      await t.page.keyboard.press("Enter");
      assert.equal(await suggestList(t.page), null);
      assert.equal(await t.page.evaluate(() => document.querySelector(".mind-sweeper-field").textContent), "- item[[z2]]");
    });
  });

  await step("Where the '[[' suggestions do not fit they scroll beside the line being typed, with the wheel and with ↑ ↓, and the map stays", async () => {
    await withTouch(900, 340, "", async (t) => {
      await longNames(t.page, "項目");
      await t.wait();
      await t.page.mouse.click(...(await middle(t, "項目")));
      await t.page.keyboard.press("F2");
      await t.page.keyboard.type("[[2026年度");
      await t.wait(100);
      const clear = (list, name) => assert.ok((list.below >= 0 || list.above >= 0) && list.inside && list.still, name + ": " + JSON.stringify(list));
      const first = await suggestList(t.page);
      clear(first, "opened");
      assert.ok(first.most > 0 && first.box.h > 60, "it scrolls: " + JSON.stringify(first));
      assert.deepEqual([first.scroll, first.chosen, first.shown[0], first.shown[7]], [0, 0, true, false]);
      await t.page.screenshot({ path: path.join(shots, "suggest-small-pane.png") });
      // ↓ to the last row shows each row on the way. One more goes back to the first
      for (let i = 1; i <= 7; i++) {
        await t.page.keyboard.press("ArrowDown");
        const list = await suggestList(t.page);
        assert.deepEqual([list.chosen, list.shown[i]], [i, true], "row " + i + ": " + JSON.stringify(list));
        clear(list, "row " + i);
      }
      await t.page.keyboard.press("ArrowUp");
      const up = await suggestList(t.page);
      assert.deepEqual([up.chosen, up.shown[6]], [6, true]);
      await t.page.keyboard.press("ArrowDown");
      await t.page.keyboard.press("ArrowDown");
      const round = await suggestList(t.page);
      assert.deepEqual([round.chosen, round.scroll], [0, 0]);
      // The wheel scrolls the list, also past its end, and the map stays
      const { x, y, w, h } = round.box;
      await t.page.mouse.move(x + w / 2, y + h / 2);
      await t.page.mouse.wheel(0, 60);
      await t.wait(200);
      const wheeled = await suggestList(t.page);
      assert.ok(wheeled.scroll > 0, "scrolled: " + wheeled.scroll);
      assert.equal(wheeled.view, first.view);
      await t.page.mouse.wheel(0, 5000);
      await t.wait(200);
      await t.page.mouse.wheel(0, 500);
      await t.wait(200);
      const end = await suggestList(t.page);
      assert.ok(Math.abs(end.scroll - end.most) <= 1 && end.shown[7], JSON.stringify(end));
      assert.equal(end.view, first.view);
      // Over the map the wheel moves the map, and the list goes along with the text
      await t.page.mouse.move(...(await t.background()));
      await t.page.mouse.wheel(0, 40);
      await t.wait(200);
      const moved = await suggestList(t.page);
      assert.notEqual(moved.view, first.view);
      clear(moved, "the map moved");
      await t.page.mouse.wheel(0, -40);
      // Typing on starts at the top again. A name typed over several lines stays clear as a whole
      await t.page.keyboard.type(LONG.slice("2026年度".length));
      await t.wait(100);
      const typed = await suggestList(t.page);
      assert.deepEqual([typed.scroll, typed.chosen], [0, 0]);
      assert.ok(typed.lines > 1, "lines: " + typed.lines);
      // (typing past the right edge makes the browser scroll the map's element to the caret, so `still` is not asked for)
      clear({ ...typed, still: true }, "several lines");
      // The row clicked is the one chosen
      const row = typed.shown.indexOf(true, 1);
      await t.page.locator(".mind-sweeper-suggest-item").nth(row).click();
      assert.equal(await suggestList(t.page), null);
      assert.equal((await t.state()).editing, true);
    });
  });

  await step("Even after touching the sidebar, toggling the view targets the note used last", async () => {
    const toggle = () =>
      page.evaluate(() => {
        const command = window.h.plugin.commands.find((c) => c.id === "toggle-view");
        window.h.state.viewStates.length = 0;
        const ok = command.checkCallback(true);
        if (ok) command.checkCallback(false);
        return ok;
      });
    const asked = () => page.evaluate(() => window.h.state.viewStates);
    const markdown = [{ type: "markdown", state: { file: "検討メモ.md" }, active: true }];
    assert.equal(await toggle(), true);
    await settle();
    assert.deepEqual(await asked(), markdown);
    // Touching the file explorer and the like makes the active pane something other than a note
    await page.evaluate(() => void (window.h.state.sidebar = true));
    assert.equal(await toggle(), true);
    await settle();
    assert.deepEqual(await asked(), markdown);
    await page.evaluate(() => void (window.h.state.sidebar = false));
  });

  await step("A note in the Markdown view has one \"Open as mind map\" button in its header", async () => {
    // What the header of each note pane shows: the plugin's buttons (their names) and Obsidian's own ("mode", "more"), from the left
    const headers = () =>
      page.evaluate(() =>
        window.h.state.noteLeaves.map((leaf) =>
          [...leaf.view.containerEl.querySelectorAll(".view-actions > *")].map((b) => b.dataset.own ?? b.getAttribute("aria-label") + " (" + b.dataset.icon + ")"),
        ),
      );
    const before = await text();
    await page.evaluate(() => void window.h.openNote("関連ノート.md"));
    // To the left of Obsidian's own buttons, with the picture of the ribbon button
    assert.deepEqual(await headers(), [["マインドマップとして開く (network)", "mode", "more"]]);
    // A note opened later gets it too, and the first one still has exactly one (also when Obsidian tells about the layout again)
    await page.evaluate(() => {
      window.h.openNote("議事録/2026-12-01 定例.md");
      window.h.fire("layout-change");
      window.h.fire("active-leaf-change");
    });
    const one = ["マインドマップとして開く (network)", "mode", "more"];
    assert.deepEqual(await headers(), [one, one]);
    // Pressing it asks Obsidian to show that pane, and only that pane, as the map. The file is not touched
    const asked = await page.evaluate(() => {
      const [first, second] = window.h.state.noteLeaves;
      window.h.state.viewStates.length = 0;
      second.view.containerEl.querySelector(".view-action").click();
      return { first: first.asked, second: second.asked, map: window.h.state.viewStates };
    });
    assert.deepEqual(asked, {
      first: [],
      second: [{ type: "mind-sweeper", state: { file: "議事録/2026-12-01 定例.md" }, active: true }],
      map: [],
    });
    assert.equal(await text(), before);
    // Back from the map the pane has a new Markdown view; it gets exactly one button
    await page.evaluate(() => void window.h.showNote(window.h.state.noteLeaves[1], "議事録/2026-12-01 定例.md"));
    assert.deepEqual(await headers(), [one, one]);
    // The name follows the "Language" setting at once
    const setLanguage = (language) =>
      page.evaluate(async (value) => {
        window.h.plugin.data.language = value;
        await window.h.plugin.saveSettings();
      }, language);
    await setLanguage("en");
    const english = ["Open as mind map (network)", "mode", "more"];
    assert.deepEqual(await headers(), [english, english]);
    await setLanguage("auto");
    assert.deepEqual(await headers(), [one, one]);
    // Disabling the plugin takes the buttons away
    assert.equal(await page.evaluate(() => window.h.customIcons.has("mind-sweeper-help-icon")), true);
    await page.evaluate(() => window.h.plugin.unload());
    assert.deepEqual(await headers(), [["mode", "more"], ["mode", "more"]]);
    // and the picture of the help button the plugin registered
    assert.equal(await page.evaluate(() => window.h.customIcons.has("mind-sweeper-help-icon")), false);
    await page.evaluate(() => void (window.h.state.noteLeaves.length = 0));
  });

  await step("The root folds like any other node", async () => {
    const count = await page.locator(".mind-sweeper-node").count();
    await select("検討メモ");
    await key("Space");
    assert.ok((await need("検討メモ")).cls.includes("is-collapsed"));
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1);
    assert.equal(await page.locator(".mind-sweeper-edge").count(), 0);
    // While folded, a small dot shows at the right end. The dot is at the middle of the pill's right side
    await page.mouse.move(700, 10);
    await page.waitForTimeout(650);
    assert.equal(await foldSize("検討メモ"), 8);
    const at = await page.evaluate(() => {
      const el = document.querySelector(".mind-sweeper-root-node");
      const r = el.getBoundingClientRect();
      const f = el.querySelector(".mind-sweeper-fold").getBoundingClientRect();
      return { x: r.right + 4, y: r.top + r.height / 2, foldMid: f.top + f.height / 2 };
    });
    assert.ok(Math.abs(at.foldMid - at.y) < 0.6, "丸の高さ: " + at.foldMid + " / " + at.y);
    // Folds are saved, and the file does not change
    assert.equal(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"].length), 1);
    assert.equal(await text(), SAMPLE);
    // → unfolds. A click on the selected root and a click on the dot toggle it too
    await key("ArrowRight");
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    assert.equal(await selected(), "検討メモ");
    await click("検討メモ");
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1);
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    // Folding while a node inside the root is selected selects the root
    await select("目的");
    const root = await need("検討メモ");
    await page.mouse.click(root.x + root.w + 4, root.y + root.h / 2);
    await settle();
    assert.equal(await selected(), "検討メモ");
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1);
    // Adding a child to a folded root unfolds it
    await key("Tab");
    assert.equal(await editing(), 1);
    assert.ok(await box("目的"));
    await key("Escape");
    // 'Collapse all' leaves the root open
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await settle();
    assert.ok(!(await need("検討メモ")).cls.includes("is-collapsed"));
    assert.ok(await box("目的"));
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    // Nothing folded is remembered as an empty list (the note has been opened as a map)
    assert.deepEqual(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), []);
    assert.equal(await text(), SAMPLE);
    // 'Expand all' enlarges a small map like 'Fit to view'; the scenes after this one expect 100%
    await resetView();
  });

  // ---------- pointer-operations ----------
  await step("A click on an unselected node only selects. A click on a selected node toggles it if it has children, and edits otherwise", async () => {
    await click("目的");
    await click("操作");
    assert.equal(await selected(), "操作");
    assert.ok(!(await need("操作")).cls.includes("is-collapsed"));
    assert.ok(await box("キーボード"));
    await click("操作");
    assert.ok((await need("操作")).cls.includes("is-collapsed"));
    assert.equal(await box("キーボード"), null);
    // The fold mark shows only on folded nodes
    await page.mouse.move(700, 10);
    await page.waitForTimeout(650);
    assert.equal(await foldSize("操作"), 8);
    assert.equal(await foldSize("仕様"), 0);
    assert.deepEqual(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), ["操作"]);
    assert.equal(await text(), SAMPLE); // Folding does not change the file
    await click("操作");
    assert.ok(await box("キーボード"));
    await page.mouse.move(700, 10);
    await page.waitForTimeout(650);
    assert.equal(await foldSize("操作"), 0);
    // A node without children starts editing when clicked again while selected. The caret is at the end
    await click("F2: 編集");
    assert.equal(await editing(), 0);
    await click("F2: 編集");
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- F2: 編集");
    await page.keyboard.type("!");
    assert.equal(await fieldText(), "- F2: 編集!");
    await key("Escape");
    assert.equal(await selected(), "F2: 編集");
    assert.equal(await text(), SAMPLE);
    // The same for code, quotes and tables
    await click("種類単位見出し1 行");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    await click("種類単位見出し1 行");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("Hovering the right end of a node with children shows a large dot, which returns after about 0.5 seconds. A click toggles", async () => {
    await select("目的");
    // The dot is where the branch leaves: the middle of the right side for headings (boxed), the right end of the underline for others
    const b = await need("マウス");
    const at = { x: b.x + b.w + 4, y: b.y + b.h / 2 };
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(250);
    assert.equal(await foldSize("マウス"), 14);
    const item = await need("Enter: 兄弟ノード");
    await page.mouse.move(item.x + item.w + 4, item.y + item.h - 2);
    await page.waitForTimeout(250);
    assert.equal(await foldSize("Enter: 兄弟ノード"), 14);
    assert.equal(await foldSize("マウス") < 14, true);
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(700);
    assert.equal(await foldSize("マウス"), 14);
    await page.screenshot({ path: path.join(shots, "07-fold-hover.png") });
    // On leaving, it does not vanish at once; it goes after about 0.5 seconds
    await page.mouse.move(700, 10);
    await page.waitForTimeout(200);
    const mid = await foldSize("マウス");
    assert.ok(mid > 2 && mid < 13, "小さくなる途中: " + mid);
    await page.waitForTimeout(500);
    assert.equal(await foldSize("マウス"), 0);
    // A click on the dot selects and toggles even when the node is not selected
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.equal(await selected(), "マウス");
    assert.ok((await need("マウス")).cls.includes("is-collapsed"));
    assert.equal(await box("ドラッグで移動"), null);
    // When folded, it goes back to the small dot on leaving
    await page.mouse.move(700, 10);
    await page.waitForTimeout(700);
    assert.equal(await foldSize("マウス"), 8);
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.ok(!(await need("マウス")).cls.includes("is-collapsed"));
    assert.ok(await box("ドラッグで移動"));
    // Not shown on nodes without children
    assert.equal(await page.locator(".mind-sweeper-node:not(.has-children) .mind-sweeper-fold:visible").count(), 0);
    await page.mouse.move(700, 10);
    assert.equal(await text(), SAMPLE);
  });

  await step("A click that moved slightly is not a drag", async () => {
    await select("F2: 編集");
    const b = await need("マウス");
    await page.mouse.move(b.x + 30, b.y + b.h / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 33, b.y + b.h / 2 + 2);
    await page.mouse.up();
    await settle();
    assert.equal(await selected(), "マウス");
    assert.equal(await text(), SAMPLE);
    assert.ok(await box("ドラッグで移動"));
  });

  await step("Dropping on the right half makes it the last child, and the right half changes color during the drag", async () => {
    await drag("書き戻し", "目的", "right", async () => {
      assert.ok((await need("目的")).cls.includes("mind-sweeper-drop-child"));
      // The color boundary is blurred
      const image = await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-drop-child")).backgroundImage);
      assert.ok(/linear-gradient\(to right, .* 35%, .* 65%\)/.test(image), image);
      await page.screenshot({ path: path.join(shots, "02-drag-child.png") });
    });
    const t = await text();
    assert.ok(t.includes("- Git の差分を小さく保つ\n\n## 書き戻し\n\n変更のない部分は **元のまま** 出力する。\n\n# 仕様\n"), t);
    assert.equal(await selected(), "書き戻し");
    assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Dropping on the left half makes it the sibling just above, and the top half changes color during the drag", async () => {
    await drag("ホイールでスクロール", "Tab: 子ノード", "left", async () => {
      assert.ok((await need("Tab: 子ノード")).cls.includes("mind-sweeper-drop-before"));
      await page.screenshot({ path: path.join(shots, "03-drag-before.png") });
    });
    assert.ok((await text()).includes("## キーボード\n- ホイールでスクロール\n- Tab: 子ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Dropping on the right half of a folded node unfolds the target", async () => {
    await select("マウス");
    await key("Space");
    await drag("F2: 編集", "マウス", "right");
    assert.ok((await text()).includes("- ホイールでスクロール\n- F2: 編集\n"), await text());
    assert.ok(!(await need("マウス")).cls.includes("is-collapsed"));
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Undo restores the fold state from before the move too
    assert.ok((await need("マウス")).cls.includes("is-collapsed"));
    await select("マウス");
    await key("Space");
  });

  await step("Nothing can be dropped on its own descendants, the background, the left half of the root, or a node that cannot have children, and no color changes", async () => {
    const none = async () => assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
    await drag("キーボード", "Enter: 兄弟ノード", "right", none);
    await drag("キーボード", "Shift+Enter: 上に足す", "left", none);
    await drag("キーボード", "検討メモ", "left", none);
    await drag("キーボード", "種類単位見出し1 行", "right", none);
    const b = await need("キーボード");
    await page.mouse.move(b.x + 30, b.y + b.h / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 60, b.y + 40, { steps: 3 });
    await page.mouse.move(1300, 780, { steps: 5 });
    await none();
    await page.mouse.up();
    await settle();
    assert.equal(await text(), SAMPLE);
  });

  await step("A target where a drop changes nothing still changes color, and dropping changes nothing", async () => {
    const n = await saves();
    await drag("キーボード", "マウス", "left", async () => assert.ok((await need("マウス")).cls.includes("mind-sweeper-drop-before")));
    await drag("F2: 編集", "キーボード", "right", async () => assert.ok((await need("キーボード")).cls.includes("mind-sweeper-drop-child")));
    // The only child, onto the right half of its parent
    await drag("Shift+Enter: 上に足す", "Enter: 兄弟ノード", "right", async () =>
      assert.ok((await need("Enter: 兄弟ノード")).cls.includes("mind-sweeper-drop-child")),
    );
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
    assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
  });

  await step("Code, quotes and tables cannot be moved after a heading, and a message shows at the bottom right. The same text is not stacked", async () => {
    const n = await messages();
    await drag("種類単位見出し1 行", "書き戻し", "right");
    assert.ok((await text()).includes("## 書き戻し\n\n変更のない部分は **元のまま** 出力する。\n\n| 種類 | 単位 |\n"), await text());
    await key("Control+z");
    await select("種類単位見出し1 行");
    await key("Control+ArrowLeft");
    assert.equal(await text(), SAMPLE);
    assert.equal(await messages(), n + 1);
    const CANNOT = "コード・引用・表は、見出しより後ろには置けません。";
    assert.deepEqual(await shownMessages(), [CANNOT]);
    // Repeating it keeps a single box with the same text. Obsidian's notices are not used
    await key("Control+ArrowLeft");
    await key("Control+ArrowLeft");
    assert.deepEqual(await shownMessages(), [CANNOT]);
    assert.equal(await messages(), n + 1);
    assert.equal(await notices(), 0);
    // A click dismisses it. After it is gone, it can be shown again
    await page.locator(".mind-sweeper-toast").click();
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-toast"));
    await key("Control+ArrowLeft");
    assert.deepEqual(await shownMessages(), [CANNOT]);
    assert.equal(await messages(), n + 2);
    await page.locator(".mind-sweeper-toast").click();
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-toast"));
    assert.equal(await text(), SAMPLE);
  });
  const lastMenu = () => page.evaluate(() => ({ items: window.h.log.menus.at(-1).items.map((i) => i.title), at: window.h.log.menus.at(-1).at }));
  const FULL_MENU = ["子ノードを追加", "兄弟ノードを追加", "編集", "折りたたむ", "切り取り", "コピー", "貼り付け", "太字", "斜体", "ハイライト", "枝をエクスポート（PNG）", "枝をエクスポート（PDF）", "削除"];

  await step("Right-click menu: add, edit, fold, cut, copy, paste, delete. There is no item to change the kind", async () => {
    const b = await need("キーボード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    assert.deepEqual((await lastMenu()).items, FULL_MENU);
    assert.equal((await lastMenu()).at.x, b.x + 30);
    const c = await need("ドラッグで移動");
    await page.mouse.click(c.x + 30, c.y + c.h / 2, { button: "right" });
    assert.deepEqual((await lastMenu()).items, FULL_MENU.filter((t) => t !== "折りたたむ"));
    assert.equal(await selected(), "ドラッグで移動");
    // The root can be neither cut nor deleted. Nothing can be pasted into code, quotes or tables
    const root = await need("検討メモ");
    await page.mouse.click(root.x + 30, root.y + root.h / 2, { button: "right" });
    assert.deepEqual((await lastMenu()).items, ["子ノードを追加", "編集", "折りたたむ", "コピー", "貼り付け", "全体をエクスポート（PNG）", "全体をエクスポート（PDF）"]);
    const table = await need("種類単位見出し1 行");
    await page.mouse.click(table.x + 30, table.y + table.h / 2, { button: "right" });
    assert.deepEqual((await lastMenu()).items, ["兄弟ノードを追加", "編集", "切り取り", "コピー", "枝をエクスポート（PNG）", "枝をエクスポート（PDF）", "削除"]);
  });

  await step("Language setting: the menu switches at once, and an unknown or missing value follows Obsidian", async () => {
    const setLanguage = (language) =>
      page.evaluate(async (value) => {
        window.h.plugin.data.language = value;
        await window.h.plugin.saveSettings();
      }, language);
    const firstItem = async () => {
      const b = await need("キーボード");
      await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
      return (await lastMenu()).items[0];
    };
    // The test's Obsidian is Japanese, and data.json has no language yet
    assert.equal(await page.evaluate(() => window.h.plugin.data.language), "auto");
    assert.equal(await firstItem(), "子ノードを追加");
    await setLanguage("en");
    assert.equal(await firstItem(), "Add child node");
    await setLanguage("ja");
    assert.equal(await firstItem(), "子ノードを追加");
    await setLanguage("auto");
    assert.equal(await firstItem(), "子ノードを追加");
  });

  await step("The menu's copy, cut and paste give the same result as Ctrl+C, Ctrl+X and Ctrl+V", async () => {
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    const b = await need("Enter: 兄弟ノード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("コピー");
    assert.equal(await clipboard(), "- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.equal(await text(), SAMPLE);
    // Paste goes to the end of the children of the right-clicked node
    const m = await need("マウス");
    await page.mouse.click(m.x + 30, m.y + m.h / 2, { button: "right" });
    await pick("貼り付け");
    assert.ok((await text()).includes("- ホイールでスクロール\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n\n# 今後"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Cut copies and deletes. One Ctrl+Z restores it
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await pick("切り取り");
    assert.equal(await clipboard(), "- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.ok((await text()).includes("- Tab: 子ノード\n- F2: 編集\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Text copied in another app can be pasted too
    await page.evaluate(() => navigator.clipboard.writeText("- 外から\n  - その子"));
    await page.mouse.click(m.x + 30, m.y + m.h / 2, { button: "right" });
    await pick("貼り付け");
    assert.ok((await text()).includes("- ホイールでスクロール\n- 外から\n  - その子\n\n# 今後"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-clicking one of several selected nodes keeps the selection and shows only what can be done to all of them", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    const b = await need("Enter: 兄弟ノード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 2);
    assert.deepEqual((await lastMenu()).items, ["切り取り", "コピー", "太字", "斜体", "ハイライト", "削除"]);
    await pick("コピー");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("削除");
    assert.ok((await text()).includes("## キーボード\n\n- F2: 編集\n\n## マウス"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Right-clicking an unselected node selects just that node
    const c = await need("F2: 編集");
    await page.mouse.click(c.x + 30, c.y + c.h / 2, { button: "right" });
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 1);
    assert.equal(await selected(), "F2: 編集");
    assert.equal((await lastMenu()).items.length, 12);
  });

  await step("The menu's bold, italic and highlight toggle the node's whole text", async () => {
    const menu = async (title, item) => {
      const b = await need(title);
      await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
      await pick(item);
    };
    await menu("F2: 編集", "太字");
    assert.ok((await text()).includes("- **F2: 編集**\n"), await text());
    await menu("F2: 編集", "斜体");
    assert.ok((await text()).includes("- ***F2: 編集***\n"), await text());
    await menu("F2: 編集", "ハイライト");
    assert.ok((await text()).includes("- ==***F2: 編集***==\n"), await text());
    await page.screenshot({ path: path.join(shots, "12-format.png") });
    // An existing mark is removed. Only that mark is removed
    await menu("F2: 編集", "太字");
    assert.ok((await text()).includes("- ==*F2: 編集*==\n"), await text());
    for (let i = 0; i < 4; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // They can be put on headings too
    await menu("マウス", "ハイライト");
    assert.ok((await text()).includes("## ==マウス==\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // With several selected, if any node lacks the mark all get it, and if all have it it is removed. One Ctrl+Z restores it
    await menu("Tab: 子ノード", "太字");
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    await menu("Enter: 兄弟ノード", "太字");
    assert.ok((await text()).includes("- **Tab: 子ノード**\n- **Enter: 兄弟ノード**\n"), await text());
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 2);
    await menu("Enter: 兄弟ノード", "太字");
    assert.ok((await text()).includes("- Tab: 子ノード\n- Enter: 兄弟ノード\n"), await text());
    await key("Control+z");
    assert.ok((await text()).includes("- **Tab: 子ノード**\n- **Enter: 兄弟ノード**\n"), await text());
    await undoAll();
  });

  await step("Tall code, quotes and tables are cut at the maximum height; → or the mark below shows everything, and Backspace shrinks them", async () => {
    const long = "```\n" + Array.from({ length: 24 }, (_, i) => "line " + (i + 1)).join("\n") + "\n```";
    await page.evaluate((t) => navigator.clipboard.writeText(t), long);
    await select("マウス");
    await key("Control+v");
    await select("line 1");
    const shut = await need("line 1");
    assert.ok(shut.cls.includes("is-long") && !shut.cls.includes("is-expanded"), shut.cls);
    // The mark shows only on things that exceed the maximum height
    assert.equal(await page.locator(".mind-sweeper-node.is-long").count(), 1);
    const more = () =>
      page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-node.is-long > .mind-sweeper-more");
        const r = el.getBoundingClientRect();
        const node = el.parentElement.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, shown: getComputedStyle(el).display !== "none", mid: node.x + node.width / 2, bottom: node.bottom };
      });
    const m = await more();
    assert.ok(m.shown);
    assert.ok(Math.abs(m.x - m.mid) < 1 && Math.abs(m.y - m.bottom) < 8, JSON.stringify(m));
    await page.screenshot({ path: path.join(shots, "13-long-block.png") });
    const saved = await saves();
    // → is the same as unfolding a folded node. On an expanded one, → changes neither selection nor size
    await key("ArrowRight");
    const wide = await need("line 1");
    assert.ok(wide.cls.includes("is-expanded"), wide.cls);
    assert.ok(wide.h > shut.h + 100, wide.h + " " + shut.h);
    await page.screenshot({ path: path.join(shots, "14-long-block-open.png") });
    await key("ArrowRight");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    assert.equal(await selected(), "line 1");
    await key("Backspace");
    assert.equal(Math.round((await need("line 1")).h), Math.round(shut.h));
    // Space toggles, the same as folding a node with children
    await key("Space");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    await key("Space");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    // A click on the mark below expands and shrinks too
    const m2 = await more();
    await page.mouse.click(m2.x, m2.y);
    await settle();
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    // A click on the selected code itself edits rather than expanding. The same when shrunk
    await click("line 1");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    // Backspace: shrinks if expanded, moves to the parent if shrunk
    await key("Backspace");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    assert.equal(await selected(), "line 1");
    await click("line 1");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    // While presenting nothing is edited, so a click on the selected code expands and shrinks it, like a node with children.
    // A click on it while another node is selected only selects it
    await action("play").click();
    await settle();
    assert.equal(await selected(), "line 1");
    await click("line 1");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    await click("line 1");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    await click("マウス");
    await click("line 1");
    assert.equal(await selected(), "line 1");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    await click("line 1");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    await action("pause").click();
    await settle();
    // Back in the normal view the click edits again
    await click("line 1");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    await key("Backspace");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    await key("Backspace");
    assert.equal(await selected(), "マウス");
    // Expanding and shrinking do not change the file
    assert.equal(await saves(), saved);
    await undoAll();
  });

  await step("Looks: the selection is a pale accent color. Inline code is a translucent pale box. Highlight is a subdued yellow. Heading borders have the same thickness", async () => {
    await page.evaluate(() => navigator.clipboard.writeText("### 小見出し\n\n- `abc` を使う\n- ==`def` を塗る=="));
    await select("マウス");
    await key("Control+v");
    // The heading border is the same for any number of #
    const frames = await page.evaluate(() =>
      [...document.querySelectorAll('.mind-sweeper-node[data-kind="heading"]')].map((n) => {
        const cs = getComputedStyle(n);
        return cs.borderTopWidth + " " + cs.boxShadow;
      }),
    );
    assert.ok(frames.length > 5);
    assert.deepEqual([...new Set(frames)], ["1px none"]);
    const code = (text) =>
      page.evaluate((t) => {
        const el = [...document.querySelectorAll(".mind-sweeper-title code")].find((c) => c.textContent === t);
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, radius: cs.borderRadius };
      }, text);
    const alpha = (color) => Number(/[,/]\s*([\d.]+)\)$/.exec(color)?.[1] ?? 1);
    // The box is translucent and lays the same color on top whether selected or not (the color below shows through and looks slightly darker)
    await select("マウス");
    const plain = await code("abc");
    assert.equal(plain.radius, "4px");
    assert.ok(Math.abs(alpha(plain.bg) - 0.06) < 0.001, plain.bg);
    await select("abc を使う");
    assert.deepEqual(await code("abc"), plain);
    assert.deepEqual(await code("def"), plain);
    // The selected node's color is the text selection color (0.2) thinned to 60%: a pale accent color
    const chosen = await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-selected")).backgroundColor);
    assert.ok(Math.abs(alpha(chosen) - 0.12) < 0.001, chosen);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-title mark")).backgroundColor), "rgba(255, 208, 0, 0.4)");
    await page.screenshot({ path: path.join(shots, "15-code-highlight.png") });
    // Lines stay visible when a table is selected
    await select("種類単位見出し1 行");
    await page.screenshot({ path: path.join(shots, "16-table-selected.png") });
    // The copy button at the top right of code is not shown
    assert.equal(
      await page.evaluate(() => {
        const b = document.createElement("button");
        b.className = "copy-code-button";
        document.querySelector(".mind-sweeper-block").appendChild(b);
        const shown = getComputedStyle(b).display;
        b.remove();
        return shown;
      }),
      "none",
    );
    await undoAll();
  });

  await step("Application key and Shift+F10: opens just one menu when the key is released. Nothing opens while it is held", async () => {
    await select("マウス");
    const m = await need("マウス");
    const fire = (type, init) =>
      page.evaluate(([t, i]) => {
        const Event = t === "contextmenu" ? MouseEvent : KeyboardEvent;
        document.querySelector(".mind-sweeper-root").dispatchEvent(new Event(t, { bubbles: true, cancelable: true, ...i }));
      }, [type, init]);
    // Nothing opens while the key is held (auto-repeat)
    let n = await menus();
    await fire("keydown", { key: "ContextMenu" });
    for (let i = 0; i < 5; i++) await fire("keydown", { key: "ContextMenu", repeat: true });
    await page.waitForTimeout(300);
    assert.equal(await menus(), n);
    // On release, just one opens next to the selected node (where no contextmenu is fired)
    await fire("keyup", { key: "ContextMenu" });
    await page.waitForTimeout(300);
    assert.equal(await menus(), n + 1);
    let menu = await lastMenu();
    assert.deepEqual(menu.items, FULL_MENU);
    assert.ok(menu.at.x > m.x && menu.at.x < m.x + m.w && menu.at.y >= m.y + m.h && menu.at.y < m.y + m.h + 10, JSON.stringify(menu.at));
    // On Windows the browser fires contextmenu on release. That one event opens it, and no second one opens later
    n = await menus();
    await fire("keydown", { key: "ContextMenu" });
    await fire("keydown", { key: "ContextMenu", repeat: true });
    await fire("keyup", { key: "ContextMenu" });
    assert.equal(await menus(), n);
    await fire("contextmenu", { button: 0 });
    assert.equal(await menus(), n + 1);
    menu = await lastMenu();
    assert.ok(menu.at.x > m.x && menu.at.x < m.x + m.w && menu.at.y >= m.y + m.h, JSON.stringify(menu.at));
    await page.waitForTimeout(400);
    assert.equal(await menus(), n + 1);
    // A late contextmenu does not open a second one either
    n = await menus();
    await key("ContextMenu");
    assert.equal(await menus(), n + 1);
    await fire("contextmenu", { button: 0 });
    assert.equal(await menus(), n + 1);
    // The same with Shift+F10
    await page.waitForTimeout(700);
    n = await menus();
    await key("Shift+F10");
    assert.equal(await menus(), n + 1);
    // A contextmenu that arrives without the key (keyboard-originated) also opens the menu of the selected node
    await page.waitForTimeout(700);
    n = await menus();
    await fire("contextmenu", { button: 0 });
    assert.equal(await menus(), n + 1);
    await pick("折りたたむ");
    assert.ok((await need("マウス")).cls.includes("is-collapsed"));
    await key("Space");
    assert.equal(await text(), SAMPLE);
  });

  await step("The wheel scrolls, Ctrl+wheel zooms, and the button fits everything", async () => {
    const before = await need("検討メモ");
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 120);
    const scrolled = await need("検討メモ");
    assert.ok(Math.abs(before.y - 120 - scrolled.y) < 1);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const zoomed = await need("検討メモ");
    assert.ok(zoomed.w > before.w * 1.3);
    await page.getByRole("button", { name: "全体を表示" }).click();
    // Uses the largest zoom at which everything fits (a map that fits at 100% does not go below 100%)
    const fitted = await need("検討メモ");
    assert.ok(fitted.w > before.w - 1, "倍率: " + JSON.stringify([before.w, fitted.w]));
    const whole = await fitInfo();
    assertFitted(whole, "全体を表示");
    assert.ok(whole.scale < 2.49, "このマップは、上限より手前で、ペーンいっぱいになる: " + whole.scale);
    const outside = await page.evaluate(() => {
      const view = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return [...document.querySelectorAll(".mind-sweeper-node")].filter((n) => {
        const r = n.getBoundingClientRect();
        return r.left < view.left || r.right > view.right || r.top < view.top || r.bottom > view.bottom;
      }).length;
    });
    assert.equal(outside, 0, "all nodes are on screen");
  });

  // ---------- Depth, root, outside changes ----------
  await step("Nodes can be added deeper than 6 levels. From the 7th level they are not headings", async () => {
    await select("モバイル対応"); // It is ##, so there are 4 more heading levels
    await key("ArrowDown");
    assert.equal(await selected(), "関連ノート へのリンク");
    for (const name of ["3", "4", "5", "6", "7", "8"]) {
      await key("Tab");
      // The first child under a heading is text. Adding a child to text (L7) makes both bullets
      assert.equal(await fieldText(), name === "8" ? "- " : "");
      if (Number(name) <= 6) {
        // Type # to add it as a heading
        await type("#".repeat(Number(name)) + " L" + name);
        assert.equal((await need("L" + name)).level, name);
      } else {
        await type("L" + name);
      }
    }
    const t = await text();
    assert.ok(t.endsWith("### L3\n\n#### L4\n\n##### L5\n\n###### L6\n\n- L7\n  - L8\n"), t.slice(-80));
    assert.equal((await need("L7")).kind, "bullet");
    await undoAll();
  });

  await step("Editing the root renames the file. Typing does not start editing", async () => {
    await select("検討メモ");
    await page.keyboard.type("x");
    assert.equal(await editing(), 0);
    await key("F2");
    assert.equal(await fieldText(), "検討メモ");
    await type(" v2");
    assert.equal(await page.evaluate(() => window.h.view.file.path), "検討メモ v2.md");
    assert.equal(await selected(), "検討メモ v2");
    assert.equal(await text(), SAMPLE);
  });

  await step("When the file changes outside, it is reflected with selection and folds kept", async () => {
    await select("操作");
    await key("Space");
    await select("書き戻し");
    const changed = SAMPLE.replace("## 書き戻し", "## 書き戻し（改）").replace("# 今後", "# 追加\n\n- 外から\n\n# 今後");
    await page.evaluate((t) => window.h.view.setViewData(t, false), changed);
    await settle();
    assert.equal(await text(), changed);
    assert.equal(await selected(), "書き戻し（改）");
    assert.ok(await box("外から"));
    assert.ok((await need("操作")).cls.includes("is-collapsed"));
    await page.evaluate((t) => window.h.view.setViewData(t, false), SAMPLE);
    await settle();
    await select("操作");
    await key("Space");
    assert.equal(await text(), SAMPLE);
  });

  await step("A rule that becomes the first node keeps every node on the map, and undo gives the original text", async () => {
    const NOTE = "最初\n\n---\n\n次\n\n---\n";
    const kinds = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node:not(.mind-sweeper-root-node)")].map((n) => n.dataset.kind).sort());
    await page.evaluate((t) => window.h.view.setViewData(t, false), NOTE);
    await settle();
    assert.deepEqual(await kinds(), ["rule", "rule", "text", "text"]);
    // Delete the node before the rule
    await select("最初");
    await key("Delete");
    assert.equal(await text(), "\n---\n\n次\n\n---\n");
    assert.deepEqual(await kinds(), ["rule", "rule", "text"]);
    assert.ok(await box("次"));
    await key("Control+z");
    assert.equal(await text(), NOTE);
    assert.deepEqual(await kinds(), ["rule", "rule", "text", "text"]);
    // Move the rule above the first node
    await select("最初");
    await key("ArrowDown");
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-node.is-selected").dataset.kind), "rule");
    await key("Control+ArrowUp");
    assert.equal(await text(), "\n---\n\n最初\n次\n\n---\n");
    assert.deepEqual(await kinds(), ["rule", "rule", "text", "text"]);
    await key("Control+z");
    assert.equal(await text(), NOTE);
    assert.deepEqual(await kinds(), ["rule", "rule", "text", "text"]);
    await page.evaluate((t) => window.h.view.setViewData(t, false), SAMPLE);
    await settle();
    assert.equal(await text(), SAMPLE);
  });

  await step("Clicking a link opens it and does not toggle the node", async () => {
    await select("今後");
    const link = page.locator(".mind-sweeper-node a.internal-link");
    await link.click();
    await settle();
    assert.deepEqual(await page.evaluate(() => window.h.log.opened), ["関連ノート"]);
  });

  await page.evaluate(() => document.body.classList.add("theme-dark"));
  await select("書き戻し");
  await page.getByRole("button", { name: "全体を表示" }).click();
  await settle();
  await page.screenshot({ path: path.join(shots, "04-dark.png") });
  await step("In a dark theme too, lines and text are visible in colors different from the background", async () => {
    const c = await page.evaluate(() => {
      const node = document.querySelector(".mind-sweeper-node.mind-sweeper-kind-bullet");
      const s = getComputedStyle(node);
      const line = getComputedStyle(document.querySelector(".mind-sweeper-edge")).stroke;
      return { text: s.color, line, bg: getComputedStyle(document.querySelector(".mind-sweeper-root")).backgroundColor };
    });
    assert.notEqual(c.text, c.bg);
    assert.notEqual(c.line, c.bg);
  });
};
