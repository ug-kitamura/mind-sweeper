// Checks the plugin's operations end to end in a browser (Playwright + Chromium).
// Run: node test/e2e.cjs [screenshot output folder]
// The checks follow the Scenarios in openspec/specs/.
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { chromium } = require("playwright");

const shots = process.argv[2] || path.join(__dirname, ".out");
const url = "file://" + path.join(__dirname, "harness.html");

let checks = 0;
let dump = null;
/** With E2E_KEEP_GOING=1 it continues after a failure and fails at the end (to find everything to fix in one run). */
const keepGoing = process.env.E2E_KEEP_GOING === "1";
const failures = [];
let recover = null;
const step = async (name, fn) => {
  try {
    await fn();
    checks++;
  } catch (e) {
    console.error("FAIL: " + name);
    if (!keepGoing) {
      if (dump) console.error(await dump());
      throw e;
    }
    failures.push(name);
    console.error(String(e && e.stack ? e.stack : e).slice(0, 3500));
    if (recover) await recover().catch(() => {});
  }
};

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(__dirname, "harness.ts")],
    bundle: true,
    format: "iife",
    outfile: path.join(__dirname, ".out/harness.js"),
    alias: { obsidian: path.join(__dirname, "obsidian-mock.ts") },
    // The picture fixtures are bundled as bytes, for `Vault.readBinary`
    loader: { ".png": "binary", ".jpg": "binary", ".gif": "binary" },
    logLevel: "warning",
  });

  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1400, height: 820 },
    // Allow the clipboard that the menu's Copy and Paste use
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  const open = async (query = "") => {
    await page.goto(url + query);
    await page.waitForFunction(() => window.h && !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(100);
  };
  const text = () => page.evaluate(() => window.h.text());
  dump = async () => "---- 今のテキスト ----\n" + (await text()).slice(0, 4000) + "---- 選択: " + (await selected());
  const saves = () => page.evaluate(() => window.h.log.saves);
  /** The number of Obsidian notices. The plugin does not use them, so it should always be 0. */
  const notices = () => page.evaluate(() => window.h.log.notices.length);
  /** The number of messages shown at the bottom right of the map (including ones that disappeared). */
  const messages = () => page.evaluate(() => window.h.log.toasts.length);
  /** The messages showing at the bottom right now (not counting ones fading out). */
  const shownMessages = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-root > .mind-sweeper-toasts > .mind-sweeper-toast:not(.is-leaving)")].map((t) => t.textContent));
  const settle = () => page.waitForTimeout(260);
  // Nodes are looked up by the first line of their text
  const box = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find(
        (n) => n.children[3].textContent.trim().split("\n")[0] === t,
      );
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        cls: el.className,
        kind: el.dataset.kind,
        label: el.children[0].dataset.label,
        labelText: el.children[0].textContent,
        level: el.dataset.level ?? null,
        // The checkbox. null if there is none
        check: el.children[1].querySelector("svg") ? (el.children[1].classList.contains("is-on") ? "on" : "off") : null,
        fontSize: parseFloat(getComputedStyle(el).fontSize),
      };
    }, title);
  const need = async (title) => {
    const b = await box(title);
    assert.ok(b, "ノードが見つからない: " + title);
    return b;
  };
  const click = async (title) => {
    const b = await need(title);
    await page.mouse.click(b.x + Math.min(30, b.w / 2), b.y + b.h / 2);
    await settle();
  };
  /** Selects that node. Clicking an already selected node toggles it, so click only if it is not selected. */
  const select = async (title) => {
    if ((await selected()) !== title) await click(title);
    assert.equal(await selected(), title);
  };
  const selected = () =>
    page.evaluate(() => document.querySelector(".mind-sweeper-node.is-selected")?.children[3].textContent.trim().split("\n")[0] ?? null);
  const key = async (k) => {
    await page.keyboard.press(k);
    await settle();
  };
  const type = async (s, commit = "Enter") => {
    await page.keyboard.type(s);
    if (commit) await key(commit);
  };
  const editing = () => page.locator(".mind-sweeper-title.mind-sweeper-field").count();
  /** Retypes the leading marker in the input field: deletes remove characters and types add. */
  const retype = async (remove, add) => {
    await page.keyboard.press("Home");
    for (let i = 0; i < remove; i++) await page.keyboard.press("Delete");
    await page.keyboard.type(add);
  };
  /** The size of the dot at the right end (px). 0 if it is gone. */
  const foldSize = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      const style = getComputedStyle(el.querySelector(".mind-sweeper-fold"), "::before");
      // Treated as 0 when gone (opacity 0)
      return Number(style.opacity) === 0 ? 0 : parseFloat(style.width);
    }, title);
  const fieldText = () => page.evaluate(() => document.querySelector(".mind-sweeper-title.mind-sweeper-field")?.textContent ?? null);
  const pan = () =>
    page.evaluate(() => {
      const m = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform);
      return { x: m.e, y: m.f };
    });
  /** The bounding box of all visible nodes (from the pane's top left), the pane's size, and the zoom. */
  const fitInfo = () =>
    page.evaluate(() => {
      const view = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const rects = [...document.querySelectorAll(".mind-sweeper-node")].map((n) => n.getBoundingClientRect());
      const left = Math.min(...rects.map((r) => r.left)) - view.left;
      const right = Math.max(...rects.map((r) => r.right)) - view.left;
      const top = Math.min(...rects.map((r) => r.top)) - view.top;
      const bottom = Math.max(...rects.map((r) => r.bottom)) - view.top;
      const scale = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a;
      return { left, right, top, bottom, vw: view.width, vh: view.height, scale };
    });
  /** The shape after "Fit": everything fits with a 32px margin and is centered. Either full height or width, or the zoom limit (250%). */
  const assertFitted = (f, label) => {
    const slackX = f.vw - 64 - (f.right - f.left);
    const slackY = f.vh - 64 - (f.bottom - f.top);
    assert.ok(slackX > -2 && slackY > -2, label + " 収まっている: " + JSON.stringify(f));
    assert.ok(Math.abs(f.scale - 2.5) < 0.001 || Math.min(slackX, slackY) < 3, label + " いっぱいまで: " + JSON.stringify(f));
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2 && Math.abs((f.top + f.bottom) / 2 - f.vh / 2) < 2, label + " 中央: " + JSON.stringify(f));
  };
  /**
   * Puts the view back to the shape of a note opened for the first time (everything fits; never above 100%).
   * The "Fit" button enlarges to fill the pane, so it is not used before scenes that add nodes. The selection goes back to the root.
   */
  const resetView = async () => {
    await page.evaluate(() => {
      delete window.h.plugin.data.views["検討メモ.md"];
      window.h.view.setViewData(window.h.text(), true);
    });
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(300);
  };
  const diff = (before, after) => {
    const a = before.split("\n");
    const b = after.split("\n");
    assert.equal(b.length, a.length, "the number of lines changed");
    return b.map((l, i) => (l === a[i] ? null : [a[i], l])).filter(Boolean);
  };
  const drag = async (from, to, where, check) => {
    const a = await need(from);
    const b = await need(to);
    const tx = where === "right" ? b.x + b.w * 0.75 : where === "left" ? b.x + b.w * 0.25 : b.x + b.w / 2;
    await page.mouse.move(a.x + Math.min(30, a.w / 2), a.y + a.h / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + 40, a.y + a.h / 2 + 12, { steps: 3 });
    await page.mouse.move(tx, b.y + b.h / 2, { steps: 8 });
    if (check) await check();
    await page.mouse.up();
    await settle();
  };

  // =====================================================================
  await open();
  const SAMPLE = await page.evaluate(() => window.h.SAMPLE);
  const undoAll = async () => {
    for (let i = 0; i < 40 && (await text()) !== SAMPLE; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  };
  // When continuing after a failure (E2E_KEEP_GOING=1), clean up input and selection and go back to the original text
  recover = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    for (let i = 0; i < 60 && (await text()) !== SAMPLE; i++) await page.keyboard.press("Control+z");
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

  await step("Typing '[[' shows note suggestions, and choosing one inserts a link", async () => {
    const items = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-suggest-item")].map((el) => ({
          title: el.children[0].textContent,
          note: el.children[1]?.textContent ?? "",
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
    // With nothing typed, most recently opened first. The open note is not listed. The folder is shown dimmed
    assert.deepEqual(await titles(), ["2026-12-08 定例", "関連ノート", "2026-12-01 定例", "関連する調査", "README"]);
    assert.deepEqual((await items()).map((i) => i.note), ["議事録", "", "議事録", "設計", ""]);
    assert.equal(await chosen(), "2026-12-08 定例");
    // The suggestions appear right below the '[[', kept inside the map
    const place = await page.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const [list, field, root] = [".mind-sweeper-suggest", ".mind-sweeper-title.mind-sweeper-field", ".mind-sweeper-root"].map((q) => r(document.querySelector(q)));
      return { below: list.top - field.bottom, inside: list.left >= root.left && list.right <= root.right && list.bottom <= root.bottom, left: list.left - field.left };
    });
    assert.ok(place.below >= 0 && place.below < 12, "位置: " + place.below);
    assert.ok(place.inside && place.left > 20);
    // Typed text narrows them down. Up and down choose, wrapping at the ends
    await page.keyboard.type("関連");
    assert.deepEqual(await titles(), ["関連ノート", "関連する調査"]);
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
    await page.locator(".mind-sweeper-suggest-item", { hasText: "2026-12-08" }).click();
    assert.equal(await fieldText(), "- F2: 編集[[README]][[2026-12-08 定例]]");
    assert.equal(await editing(), 1);
    // Esc closes only the suggestions. Another Esc ends editing
    await page.keyboard.type("[[");
    assert.equal((await titles()).length, 5);
    await page.keyboard.press("Escape");
    assert.deepEqual(await titles(), []);
    assert.equal(await editing(), 1);
    // Nothing is shown when no note matches, or when a heading (#) or alias (|) is typed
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
    assert.equal((await titles()).length, 5);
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
    assert.equal(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), undefined);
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

  const menus = () => page.evaluate(() => window.h.log.menus.length);
  const lastMenu = () => page.evaluate(() => ({ items: window.h.log.menus.at(-1).items.map((i) => i.title), at: window.h.log.menus.at(-1).at }));
  /** Chooses an item of the menu opened last. */
  const pick = async (title) => {
    await page.evaluate((t) => window.h.log.menus.at(-1).items.find((i) => i.title === t).run(), title);
    await settle();
  };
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

  // ---------- Earlier settings ----------
  await open("?legacy");
  await step("Even if the earlier 'both sides' setting remains, nodes go to the right only", async () => {
    assert.equal(await page.evaluate(() => "layout" in window.h.plugin.data), false);
    // The earlier 'maximum width (px)' is not used; it goes back to the default number of characters
    assert.equal(await page.evaluate(() => "nodeMaxWidth" in window.h.plugin.data), false);
    assert.equal(await page.evaluate(() => window.h.plugin.data.nodeMaxChars), 50);
    const rootBox = await need("検討メモ");
    for (const t of ["目的", "仕様", "操作", "今後"]) assert.ok((await need(t)).x > rootBox.x + rootBox.w, t);
  });

  await step("Default indentation: tab for data without the field. Changing the setting takes effect from the next line added. A note with indentation is followed", async () => {
    const setIndent = (unit) =>
      page.evaluate(async (u) => {
        window.h.plugin.data.defaultIndent = u;
        await window.h.plugin.saveSettings();
      }, unit);
    const put = (t) =>
      page.evaluate(async (v) => {
        window.h.view.setViewData(v, true);
        await new Promise((r) => setTimeout(r, 300));
      }, t);
    const addChild = async (parent, title) => {
      await select(parent);
      await key("Tab");
      await type(title);
    };
    // Data from an earlier version lacks the field. It becomes tab
    assert.equal(await page.evaluate(() => window.h.plugin.data.defaultIndent), "tab");
    await put("- a\n- b\n");
    await addChild("a", "子");
    assert.equal(await text(), "- a\n\t- 子\n- b\n");
    // Change the setting with the map open. In a note with indentation, the note's indent (tab) stays
    await setIndent("space4");
    assert.equal(await page.evaluate(() => window.h.plugin.stored.defaultIndent), "space4");
    await addChild("b", "孫");
    assert.equal(await text(), "- a\n\t- 子\n- b\n\t- 孫\n");
    // In a note without indentation, the setting's value is used
    await put("- p\n- q\n");
    await addChild("p", "子");
    assert.equal(await text(), "- p\n    - 子\n- q\n");
    // Undo, change the setting and add again: the new value is used
    await key("Control+z");
    assert.equal(await text(), "- p\n- q\n");
    await setIndent("space2");
    await addChild("p", "子");
    assert.equal(await text(), "- p\n  - 子\n- q\n");
    // A 4-space note stays 4 spaces even with the setting at tab. Deeper down it is 8
    await setIndent("tab");
    await put("- 親\n    - 子\n- 別\n");
    await addChild("別", "新");
    await addChild("子", "孫");
    assert.equal(await text(), "- 親\n    - 子\n        - 孫\n- 別\n    - 新\n");
    // Data with an unknown value goes back to tab
    await open("?indent=wide");
    assert.equal(await page.evaluate(() => window.h.plugin.data.defaultIndent), "tab");
  });

  // ---------- From an empty file ----------
  await open("?empty");
  await step("Work can start from an empty file", async () => {
    assert.equal(await text(), "");
    await key("Tab");
    // The first node is text. Typing # makes it a heading
    assert.equal(await fieldText(), "");
    await type("# はじめに");
    await key("Tab");
    await type("背景");
    await key("Enter");
    await type("ねらい");
    await key("Tab");
    await type("理由");
    assert.equal(await text(), "# はじめに\n\n背景\n\n- ねらい\n  - 理由\n");
  });

  await step("Closing the view in the middle of input still saves the content", async () => {
    await key("Enter");
    await page.keyboard.type("閉じる直前");
    const saved = await page.evaluate(async () => {
      await window.h.view.onClose();
      return window.h.view.getViewData();
    });
    assert.ok(saved.endsWith("- ねらい\n  - 理由\n  - 閉じる直前\n"), saved);
  });

  // ---------- Multiple selection and copy, cut, paste ----------
  await open();
  /** The texts of the selected nodes (all of them when several), in order from the top of the screen. */
  const picked = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")]
        .sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y)
        .map((n) => n.children[3].textContent.trim().split("\n")[0]),
    );
  /** The text put on the clipboard by the last copy or cut. */
  const clip = () => page.evaluate(() => window.clip);
  const watchClip = () =>
    page.evaluate(() => {
      window.clip = null;
      for (const type of ["copy", "cut"]) {
        document.addEventListener(type, (e) => {
          window.clip = e.clipboardData.getData("text/plain");
          // Whether the map handled it as a copy of nodes (if not, the browser copies the selected text)
          window.clipByMap = e.defaultPrevented;
        });
      }
    });
  /** Pastes text copied in another app. */
  const pasteText = async (value) => {
    await page.evaluate((v) => {
      const data = new DataTransfer();
      data.setData("text/plain", v);
      const el = document.activeElement;
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, value);
    await settle();
  };
  const modClick = async (title, modifier) => {
    const b = await need(title);
    await page.keyboard.down(modifier);
    await page.mouse.click(b.x + Math.min(30, b.w / 2), b.y + b.h / 2);
    await page.keyboard.up(modifier);
    await settle();
  };
  await watchClip();

  await step("Shift+↑↓ extends the selection. Going back removes, and Shift+←→ does nothing", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    await key("Shift+ArrowDown");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "F2: 編集"]);
    assert.equal(await selected(), "F2: 編集");
    await key("Shift+ArrowUp");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード"]);
    await key("Shift+ArrowRight");
    await key("Shift+ArrowLeft");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード"]);
    // All selected nodes get the same background color
    const colors = await page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")].map((n) => getComputedStyle(n).backgroundColor),
    );
    assert.equal(colors.length, 2);
    assert.equal(colors[0], colors[1]);
    assert.notEqual(colors[0], "rgba(0, 0, 0, 0)");
    assert.equal(await text(), SAMPLE);
  });

  await step("Pressing another key with several selected goes back to the one selected last", async () => {
    await key("ArrowDown");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Shift+ArrowUp");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード", "F2: 編集"]);
    await key("Escape");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード"]);
    // After extending upward, nothing happens at the top end
    await select("Tab: 子ノード");
    const before = await pan();
    await key("Shift+ArrowUp");
    await key("Shift+ArrowUp");
    assert.ok((await picked()).includes("Tab: 子ノード"));
    await key("Escape");
    assert.equal(await text(), SAMPLE);
    assert.ok(before);
  });

  await step("Ctrl+click adds and removes one at a time", async () => {
    await select("Tab: 子ノード");
    await modClick("ドラッグで移動", "Control");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "ドラッグで移動"]);
    assert.equal(await selected(), "ドラッグで移動");
    await modClick("Tab: 子ノード", "Control");
    assert.deepEqual(await picked(), ["ドラッグで移動"]);
    await modClick("ドラッグで移動", "Control");
    assert.deepEqual(await picked(), ["ドラッグで移動"], "The last one is not removed");
    // Ctrl+clicking a node with children does not toggle it
    await modClick("キーボード", "Control");
    await modClick("キーボード", "Control");
    assert.ok(await box("Tab: 子ノード"), "not folded");
  });

  await step("Shift+click selects everything in between, and clicking one of them goes back to one", async () => {
    await select("Tab: 子ノード");
    await modClick("F2: 編集", "Shift");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集"]);
    assert.equal(await selected(), "F2: 編集");
    await page.screenshot({ path: path.join(shots, "08-multi-select.png") });
    // It can select from bottom to top too (after clicking one of the selected nodes to go back to one)
    await click("F2: 編集");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await modClick("Enter: 兄弟ノード", "Shift");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集"]);
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await click("Enter: 兄弟ノード");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード"]);
    assert.ok(await box("Shift+Enter: 上に足す"), "folds do not change");
  });

  await step("Ctrl+C copies nodes with their children as Markdown, and Ctrl+V pastes at the end of the selected node's children", async () => {
    await select("キーボード");
    await key("Control+c");
    assert.equal(await clip(), "## キーボード\n- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n- F2: 編集");
    assert.equal(await text(), SAMPLE, "Copying does not change the file");
    await select("マウス");
    await key("Control+v");
    // A heading pasted under a heading goes one level below the target
    assert.ok(
      (await text()).includes(
        "## マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n### キーボード\n\n- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n- F2: 編集\n\n# 今後",
      ),
      await text(),
    );
    assert.equal(await selected(), "マウス", "the target stays selected after pasting");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("An indented item is copied with only the indent on the left removed", async () => {
    await select("Shift+Enter: 上に足す");
    await key("Control+c");
    assert.equal(await clip(), "- Shift+Enter: 上に足す");
    // Pasting under a bullet makes it a child. If folded, it unfolds
    await select("Enter: 兄弟ノード");
    await key("Space");
    assert.equal(await box("Shift+Enter: 上に足す"), null);
    await key("Control+v");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n  - Shift+Enter: 上に足す\n- F2: 編集"), await text());
    assert.ok(await box("Shift+Enter: 上に足す"), "the paste target unfolds");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Undo restores the fold from before pasting too, so unfold it again
    await select("Enter: 兄弟ノード");
    await key("Space");
    assert.ok(await box("Shift+Enter: 上に足す"));
  });

  await step("Ctrl+X copies and deletes, and Ctrl+Z restores. Pasting makes it a move", async () => {
    await select("Git の差分を小さく保つ");
    await key("Control+x");
    assert.equal(await clip(), "- Git の差分を小さく保つ");
    assert.equal(await box("Git の差分を小さく保つ"), null);
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await select("Git の差分を小さく保つ");
    await key("Control+x");
    await select("ドラッグで移動");
    await key("Control+v");
    assert.ok((await text()).includes("- ドラッグで移動\n  - Git の差分を小さく保つ\n- ホイールでスクロール"), await text());
    assert.ok(!(await text()).includes("編集する\n- Git"));
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Copying several selected nodes includes children once, within their parent, in document order", async () => {
    await select("Tab: 子ノード");
    await modClick("Shift+Enter: 上に足す", "Shift");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す"]);
    await key("Control+c");
    assert.equal(await clip(), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.equal((await picked()).length, 3, "copying does not change the selection");
    // In document order, not the order selected
    await select("ホイールでスクロール");
    await modClick("Markdown をそのままマップで編集する", "Control");
    await key("Control+c");
    assert.equal(await clip(), "- Markdown をそのままマップで編集する\n- ホイールでスクロール");
    await select("モバイル対応");
    await key("Control+v");
    assert.ok(
      (await text()).includes("## モバイル対応\n\n- Markdown をそのままマップで編集する\n- ホイールでスクロール\n\n## [[関連ノート]]"),
      await text(),
    );
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("A heading and a bullet selected from separate places are pasted as siblings", async () => {
    // Even when the text would read as 'a bullet under a heading', pasting in this map keeps the selected shape.
    // Kinds are kept too, except that a heading that cannot sit under an item becomes a bullet
    await select("書き戻し");
    await modClick("F2: 編集", "Control");
    await key("Control+c");
    assert.equal(await clip(), "## 書き戻し\n\n変更のない部分は **元のまま** 出力する。\n\n- F2: 編集");
    await select("ホイールでスクロール");
    await key("Control+v");
    assert.ok(
      (await text()).includes("- ホイールでスクロール\n  - 書き戻し\n    変更のない部分は **元のまま** 出力する。\n  - F2: 編集\n"),
      await text(),
    );
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Delete removes several nodes, and one Ctrl+Z restores them. The selection comes back too", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    await key("Delete");
    assert.equal(await box("Tab: 子ノード"), null);
    assert.equal(await box("Enter: 兄弟ノード"), null);
    assert.equal(await box("Shift+Enter: 上に足す"), null);
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード"]);
    // The same for cut
    await key("Control+x");
    assert.equal(await clip(), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
  });

  await step("Nothing can be pasted on a table (no notice is shown). The root cannot be cut", async () => {
    await select("F2: 編集");
    await key("Control+c");
    await select("種類単位見出し1 行");
    const n = await messages();
    await key("Control+v");
    assert.equal(await messages(), n);
    assert.equal(await text(), SAMPLE);
    await select("検討メモ");
    await key("Control+x");
    assert.equal(await text(), SAMPLE);
    // Copying the root copies all nodes
    await key("Control+c");
    assert.equal(await clip(), SAMPLE.replace(/^---\n[\s\S]*?\n---\n\n/, "").trimEnd());
  });

  await step("Markdown from other apps, and indent-only text, can be pasted", async () => {
    await select("モバイル対応");
    await pasteText("- A\n  - B\n- C\n");
    assert.ok((await text()).includes("## モバイル対応\n\n- A\n  - B\n- C\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    await pasteText("企画\r\n    背景\r\n        理由\r\n    方針\r\n");
    assert.ok((await text()).includes("## モバイル対応\n\n- 企画\n  - 背景\n    - 理由\n  - 方針\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    // A line with neither marker nor indent becomes a text node
    await pasteText("一行目\n二行目");
    assert.ok((await text()).includes("## モバイル対応\n\n一行目\n二行目\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    // A bullet pasted into a heading that has child headings goes to the bottom of the children and becomes a heading
    await select("今後");
    const before = await text();
    await pasteText("- 末尾");
    assert.ok((await text()).endsWith("\n## 末尾\n"), await text());
    await key("Control+z");
    assert.equal(await text(), before);
    // Code cannot become a heading, so it is not pasted. Nothing is reported either
    await select("今後");
    const n = await messages();
    await pasteText("```\ncode\n```");
    assert.equal(await messages(), n);
    assert.equal(await text(), before);
    await pasteText("   \n");
    assert.equal(await text(), SAMPLE);
  });

  await step("Ctrl+C and Ctrl+V while editing stay operations on the input field's text", async () => {
    await select("F2: 編集");
    await key("Control+c");
    const count = await page.locator(".mind-sweeper-node").count();
    await select("ドラッグで移動");
    await key("F2");
    await key("Control+v");
    assert.equal(await fieldText(), "- ドラッグで移動- F2: 編集");
    // Selecting and copying text in the input field is not a copy of nodes
    await page.keyboard.press("Control+a");
    await key("Control+c");
    assert.equal(await page.evaluate(() => window.clipByMap), false);
    assert.equal(await page.evaluate(() => window.getSelection().toString()), "- ドラッグで移動- F2: 編集");
    await key("Escape");
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    assert.equal(await text(), SAMPLE);
  });

  await step("Dragging moves several nodes together. The order is kept, and one Ctrl+Z restores it", async () => {
    await select("ドラッグで移動");
    await key("Shift+ArrowDown");
    await drag("ドラッグで移動", "F2: 編集", "right", async () => {
      const state = await page.evaluate(() => ({
        dragging: document.querySelectorAll(".mind-sweeper-node.is-dragging").length,
        ghost: document.querySelector(".mind-sweeper-ghost").textContent,
      }));
      assert.equal(state.dragging, 2);
      assert.ok(state.ghost.endsWith("+1"), state.ghost);
    });
    assert.ok((await text()).includes("- F2: 編集\n  - ドラッグで移動\n  - ホイールでスクロール\n\n## マウス\n"), await text());
    assert.deepEqual(await picked(), ["ドラッグで移動", "ホイールでスクロール"], "All the moved nodes stay selected");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Dropped on the left half, they line up just above the target in their original order
    await select("ドラッグで移動");
    await key("Shift+ArrowDown");
    await drag("ホイールでスクロール", "Tab: 子ノード", "left");
    assert.ok((await text()).includes("## キーボード\n- ドラッグで移動\n- ホイールでスクロール\n- Tab: 子ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
  });

  await step("Nothing can be dropped on the selected nodes or their descendants. A move that leaves the same order is not a change", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    const n = await saves();
    await drag("Tab: 子ノード", "Shift+Enter: 上に足す", "right", async () => {
      assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
    });
    assert.equal(await text(), SAMPLE);
    // Dropping 2 on the left half of the sibling just below leaves the same order
    await drag("Tab: 子ノード", "F2: 編集", "left");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
    await key("Escape");
  });

  await step("A node dropped on the right half always goes to the bottom of the children. Code that cannot be placed is not moved, and nothing is reported", async () => {
    await key("Escape");
    assert.equal(await text(), SAMPLE);
    // A bullet dropped on a heading that has child headings goes below the child headings and becomes a heading
    await drag("F2: 編集", "操作", "right");
    const moved = await text();
    assert.ok(!moved.includes("- F2: 編集"), moved);
    assert.ok(moved.indexOf("## マウス") < moved.indexOf("## F2: 編集"), moved);
    assert.ok(moved.indexOf("## F2: 編集") < moved.indexOf("# 今後"), moved);
    assert.equal(await selected(), "F2: 編集");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // Code cannot become a heading. It is not moved, and nothing is reported
    const n = await messages();
    await drag("# これはコメント", "仕様", "right");
    assert.equal(await text(), SAMPLE);
    assert.equal(await messages(), n);
    await key("Escape");
  });

  await step("Zoom, position and selection are remembered per file and restored on reopening. Merely opening saves nothing", async () => {
    const path = "検討メモ.md";
    const reopen = async () => {
      await page.evaluate(() => window.h.view.setViewData(window.h.text(), true));
      await page.waitForTimeout(900);
    };
    const scale = () =>
      page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const stored = () => page.evaluate((p) => window.h.plugin.data.views[p] ?? null, path);
    // With nothing saved, everything is fitted and the root is selected. Merely opening saves nothing
    await page.evaluate((p) => delete window.h.plugin.data.views[p], path);
    await reopen();
    assert.equal(await selected(), "検討メモ");
    const fitted = { ...(await pan()), scale: await scale() };
    // A note opened for the first time is fitted. Never above 100% (unlike the 'Fit' button)
    const first = await fitInfo();
    assert.ok(first.left > 0 && first.top > 0 && first.right < first.vw && first.bottom < first.vh, "保存が無いときは全体が見える: " + JSON.stringify(first));
    assert.ok(first.scale <= 1.0001, "初めて開くノートは 100% まで: " + first.scale);
    await page.waitForTimeout(500);
    assert.equal(await stored(), null);
    // Zoom in, pan, and select a node
    await select("マウス");
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await page.mouse.wheel(0, 90);
    await page.waitForTimeout(600);
    const before = { ...(await pan()), scale: await scale() };
    assert.ok(before.scale > fitted.scale * 1.2, "zoomed in");
    const saved = await stored();
    assert.ok(saved && Math.abs(saved.scale - before.scale) < 0.001, JSON.stringify(saved));
    // The selection is the list of child indexes from the root. No note text is stored
    assert.ok(Array.isArray(saved.selected) && saved.selected.every((i) => Number.isInteger(i)), JSON.stringify(saved));
    const source = await text();
    await reopen();
    const after = { ...(await pan()), scale: await scale() };
    assert.ok(Math.abs(after.scale - before.scale) < 0.001, "倍率: " + JSON.stringify([before, after]));
    assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, "位置: " + JSON.stringify([before, after]));
    assert.equal(await selected(), "マウス");
    assert.equal(await text(), source);
    // If a node inside a fold was selected, the folded ancestor is selected
    await page.evaluate((p) => {
      const data = window.h.plugin.data;
      data.views[p] = { ...data.views[p], selected: [3, 0, 1] };
      data.folds[p] = ["操作"];
    }, path);
    await reopen();
    assert.equal(await selected(), "操作");
    await page.evaluate((p) => delete window.h.plugin.data.folds[p], path);
    // Renaming the file carries the state over, and deleting it drops the state
    const renamed = await page.evaluate((p) => {
      const { plugin, state } = window.h;
      state.vaultHandlers.rename({ path: "新しい名前.md" }, p);
      const moved = !plugin.data.views[p] && !!plugin.data.views["新しい名前.md"];
      state.vaultHandlers.delete({ path: "新しい名前.md" });
      return moved && !plugin.data.views["新しい名前.md"];
    }, path);
    assert.ok(renamed);
    await reopen();
    await page.evaluate(() => window.h.view.canvas.focus());
  });

  await step("Undo and redo continue after leaving the note and coming back, unless the note changed meanwhile", async () => {
    const source = await text();
    /** Opens another note in the same tab (the same view object), as Obsidian does. */
    const leave = () =>
      page.evaluate(async () => {
        const { view } = window.h;
        window.h.home = view.file;
        window.h.homeText = view.getViewData();
        await view.onUnloadFile(view.file);
        view.file = { ...view.file, path: "別のノート.md", basename: "別のノート" };
        view.setViewData("# ほかの話\n\n- あれこれ\n", true);
      });
    /** Comes back to the first note. extra is what another editor appended while away. */
    const back = async (extra = "") => {
      await page.evaluate(async (more) => {
        const { view, home, homeText } = window.h;
        if (view.file !== home) await view.onUnloadFile(view.file);
        view.file = home;
        view.setViewData(homeText + more, true);
        view.canvas.focus();
      }, extra);
      await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
      // Mark the elements built by this load, to see afterwards whether undo kept them or built the map again
      await page.evaluate(() => document.querySelectorAll(".mind-sweeper-node").forEach((el) => (el.dataset.sinceLoad = "1")));
    };
    /** After an undo or redo that follows back(): the elements of the nodes it does not touch are the same ones (no rebuild, so no blink, and they can animate). */
    const assertNotRebuilt = async (label) => {
      const count = await page.evaluate(() => {
        const all = [...document.querySelectorAll(".mind-sweeper-node")];
        return { all: all.length, same: all.filter((el) => el.dataset.sinceLoad === "1").length };
      });
      assert.ok(count.same >= count.all - 6 && count.same > 10, label + ": " + JSON.stringify(count));
    };
    /** Closes the view (switching to the Markdown view, closing the tab). The next load builds a new map. */
    const close = () =>
      page.evaluate(async () => {
        const { view } = window.h;
        window.h.home = view.file;
        window.h.homeText = view.getViewData();
        await view.onClose();
      });

    // Another note in the same tab and back: undo restores the deleted node, then redo deletes it again
    await select("キーボード");
    await key("Delete");
    const deleted = await text();
    assert.notEqual(deleted, source);
    await leave();
    assert.equal(await selected(), "別のノート");
    // The history of the first note does not act on the other note
    const otherText = await text();
    await page.evaluate(() => window.h.view.canvas.focus());
    await key("Control+z");
    assert.equal(await text(), otherText);
    await back();
    assert.equal(await text(), deleted);
    await key("Control+z");
    assert.equal(await text(), source);
    assert.ok(await box("キーボード"));
    await assertNotRebuilt("undo after another note");
    await leave();
    await back();
    await key("Control+Shift+z");
    assert.equal(await text(), deleted);
    await assertNotRebuilt("redo after another note");
    // Closing the view and opening the note as a map again (the Markdown view and back, without editing)
    await close();
    await back();
    await key("Control+z");
    assert.equal(await text(), source);
    await assertNotRebuilt("undo after closing the view");
    // A rename while away: the history follows the new name
    await key("Control+Shift+z");
    await leave();
    await page.evaluate(() => {
      const { state, home } = window.h;
      state.vaultHandlers.rename({ path: "新しい名前.md" }, home.path);
      home.path = "新しい名前.md";
    });
    await back();
    await key("Control+z");
    assert.equal(await text(), source);
    await page.evaluate(() => (window.h.home.path = "検討メモ.md"));
    // The note was changed while away: the kept history is dropped and undo does nothing
    await select("キーボード");
    await key("Delete");
    await close();
    await back("\n別の場所で足した行\n");
    const changed = await text();
    assert.ok(changed.includes("別の場所で足した行") && !changed.includes("Tab: 子ノード"));
    await key("Control+z");
    assert.equal(await text(), changed);
    // Put the note back as it was
    await page.evaluate((original) => {
      window.h.view.setViewData(original, true);
      window.h.view.canvas.focus();
    }, source);
    assert.equal(await text(), source);
  });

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
  await step("Even in a note with more than 1000 nodes, keys respond at once", async () => {
    const count = await page.locator(".mind-sweeper-node").count();
    assert.ok(count > 1000, "ノード数: " + count);
    const big = await text();
    await click("章 0");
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
    assert.ok(move < 300, "移動が遅い: " + move);
    assert.ok(add < 1500, "追加が遅い: " + add);
    assert.ok(shift < 1000, "並べ替えが遅い: " + shift);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await settle();
    assert.equal(await text(), big);
  });

  // ---------------------------------------------------------------- Panel, icons, range marks
  await open();
  const paletteButton = (key) => page.locator(`.mind-sweeper-palette-button[data-key="${key}"]`);
  const press = async (key) => {
    await paletteButton(key).click();
    await settle();
  };
  const active = () =>
    page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-palette-button.is-active")].map((b) => b.dataset.key));
  const nodeIcon = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      const icon = el && el.querySelector(":scope > .mind-sweeper-icon");
      return icon && icon.querySelector("svg") && getComputedStyle(icon).display !== "none" ? icon.dataset.icon : null;
    }, title);
  /** Selects text inside the input field. */
  const selectIn = (part) =>
    page.evaluate((part) => {
      const f = document.querySelector(".mind-sweeper-field");
      if (f.tagName === "TEXTAREA") {
        const i = f.value.indexOf(part);
        f.setSelectionRange(i, i + part.length);
        return;
      }
      const at = f.textContent.indexOf(part);
      const walker = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let seen = 0;
      let started = false;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const len = n.nodeValue.length;
        if (!started && at <= seen + len) {
          range.setStart(n, at - seen);
          started = true;
        }
        if (at + part.length <= seen + len) {
          range.setEnd(n, at + part.length - seen);
          break;
        }
        seen += len;
      }
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }, part);
  const field = () =>
    page.evaluate(() => {
      const f = document.querySelector(".mind-sweeper-field");
      if (!f) return null;
      if (f.tagName === "TEXTAREA") return { text: f.value, picked: f.value.slice(f.selectionStart, f.selectionEnd), focused: document.activeElement === f };
      return { text: f.textContent, picked: getSelection().toString(), focused: document.activeElement === f };
    });
  const rightClickField = async () => {
    const r = await page.evaluate(() => {
      const b = document.querySelector(".mind-sweeper-field").getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
    await page.mouse.click(r.x, r.y, { button: "right" });
    await settle();
  };
  const menuState = () =>
    page.evaluate(() => window.h.log.menus.at(-1).items.map((i) => (i.disabled ? "(" + i.title + ")" : i.title)));
  const hideMenu = async () => {
    await page.evaluate(() => window.h.log.menus.at(-1).hide());
    await settle();
  };

  await step("There is a panel at the top right: 3 tools in one row, and below them 21 icons in 3 columns and 7 rows, one category per row. Line drawings; no emoji is shown", async () => {
    const info = await page.evaluate(() => {
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const panel = document.querySelector(".mind-sweeper-palette").getBoundingClientRect();
      const rects = (sel) => [...document.querySelectorAll(sel)].map((b) => b.getBoundingClientRect());
      const tools = rects(".mind-sweeper-palette-tools .mind-sweeper-palette-button");
      const icons = rects(".mind-sweeper-palette-icons .mind-sweeper-palette-button");
      return {
        right: root.right - panel.right,
        top: panel.top - root.top,
        tools: tools.length,
        toolRows: new Set(tools.map((r) => r.top)).size,
        icons: icons.length,
        columns: new Set(icons.map((r) => r.left)).size,
        rows: new Set(icons.map((r) => r.top)).size,
        text: document.querySelector(".mind-sweeper-palette").textContent,
        svgs: document.querySelectorAll(".mind-sweeper-palette-button svg").length,
        labels: [...document.querySelectorAll(".mind-sweeper-palette-tools .mind-sweeper-palette-button")].map((b) => b.getAttribute("aria-label")),
        color: getComputedStyle(document.querySelector('.mind-sweeper-palette-button[data-key="idea"]')).color,
        order: [...document.querySelectorAll(".mind-sweeper-palette-icons .mind-sweeper-palette-button")].map((b) => b.dataset.icon),
        names: ["person", "magnifier", "pencil"].map((id) => document.querySelector(`.mind-sweeper-palette-button[data-icon="${id}"]`).getAttribute("aria-label")),
        circles: ["important", "question"].map((id) => document.querySelectorAll(`.mind-sweeper-palette-button[data-icon="${id}"] circle`).length),
      };
    });
    assert.ok(info.right >= 0 && info.right < 20 && info.top >= 0 && info.top < 20, JSON.stringify(info));
    assert.deepEqual([info.tools, info.toolRows, info.icons, info.columns, info.rows], [3, 1, 21, 3, 7]);
    assert.deepEqual(info.order, [
      "idea", "star", "heart",
      "question", "important", "warning",
      "check", "no", "pencil",
      "flag", "pin", "magnifier",
      "good", "thanks", "hot",
      "smile", "laugh", "meh",
      "frown", "robot", "person",
    ]);
    assert.deepEqual(info.names, ["人", "虫めがね", "えんぴつ"]);
    // The drawings of ❗ and ❓ have no circle around the mark
    assert.deepEqual(info.circles, [0, 0]);
    assert.equal(info.text, "");
    assert.equal(info.svgs, 25);
    assert.equal(await page.locator('.mind-sweeper-palette-button[data-key="search"]').count(), 0);
    assert.deepEqual(info.labels, ["太字", "斜体", "ハイライト"]);
    assert.equal(info.color, "rgb(92, 92, 92)");
    // Dragging on the panel or turning the wheel there does not move the map
    const before = await pan();
    const b = await paletteButton("idea").boundingBox();
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x - 200, b.y + 150, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.wheel(0, 120);
    await settle();
    assert.deepEqual(await pan(), before);
    assert.equal(await text(), SAMPLE);
  });

  await step("Icon buttons: add, replace, remove. The selection does not move, and the map shows a line drawing", async () => {
    await select("F2: 編集");
    assert.deepEqual(await active(), []);
    await press("idea");
    assert.ok((await text()).includes("- 💡 F2: 編集\n"), await text());
    assert.equal(diff(SAMPLE, await text()).length, 1);
    assert.equal(await selected(), "F2: 編集");
    assert.equal(await nodeIcon("F2: 編集"), "idea");
    assert.deepEqual(await active(), ["idea"]);
    assert.ok(await page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-root")));
    await page.screenshot({ path: path.join(shots, "17-palette-icon.png") });
    await press("star");
    assert.ok((await text()).includes("- ⭐ F2: 編集\n"), await text());
    assert.deepEqual(await active(), ["star"]);
    // While editing, the line drawing is hidden and the emoji character is shown
    await key("F2");
    assert.equal(await fieldText(), "- ⭐ F2: 編集");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-editing > .mind-sweeper-icon")).display), "none");
    await key("Escape");
    await press("star");
    assert.equal(await text(), SAMPLE);
    assert.equal(await nodeIcon("F2: 編集"), null);
    for (let i = 0; i < 3; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // They go on headings and numbered items too
    await select("マウス");
    await press("warning");
    await select("箇条書き");
    await press("check");
    assert.ok((await text()).includes("## \u26A0\uFE0F マウス\n"), await text());
    assert.ok((await text()).includes("2. \u2714\uFE0F 箇条書き\n"), await text());
    assert.equal(await nodeIcon("マウス"), "warning");
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // The person, the magnifying glass and the pencil: written as the emoji, shown as a line drawing
    await select("F2: 編集");
    for (const [id, emoji] of [["person", "👤"], ["magnifier", "🔍"], ["pencil", "\u270F\uFE0F"]]) {
      await press(id);
      assert.ok((await text()).includes("- " + emoji + " F2: 編集\n"), await text());
      assert.equal(await nodeIcon("F2: 編集"), id);
      assert.deepEqual(await active(), [id]);
    }
    // The magnifying glass is a node icon; it does not open the search
    assert.equal(await page.locator(".mind-sweeper-search").isVisible(), false);
    for (let i = 0; i < 3; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Icon buttons: applied to several nodes at once. Tables and the root are not changed", async () => {
    await select("Tab: 子ノード");
    await press("idea");
    await key("Shift+ArrowDown");
    assert.deepEqual(await active(), []);
    await press("idea");
    assert.ok((await text()).includes("- 💡 Tab: 子ノード\n- 💡 Enter: 兄弟ノード\n"), await text());
    assert.deepEqual(await active(), ["idea"]);
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 2);
    // If all have it, it is removed from all
    await press("idea");
    assert.equal(await text(), SAMPLE);
    await key("Control+z");
    await key("Control+z");
    assert.ok((await text()).includes("- 💡 Tab: 子ノード\n- Enter: 兄弟ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
    const n = await saves();
    await select("種類単位見出し1 行");
    await press("idea");
    await select("検討メモ");
    await press("idea");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("Pressing an icon button while editing commits the edit and then applies it", async () => {
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type(" 2");
    await press("idea");
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("- 💡 F2: 編集 2\n"), await text());
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // When a new node was committed empty and disappeared, nothing happens
    await key("Enter");
    await retype(2, "");
    await press("idea");
    assert.equal(await text(), SAMPLE);
  });

  await step("The panel's mark buttons: on the whole text when not editing. Ctrl+B and Ctrl+I do the same", async () => {
    await select("F2: 編集");
    await press("bold");
    assert.ok((await text()).includes("- **F2: 編集**\n"), await text());
    assert.deepEqual(await active(), ["bold"]);
    await key("Control+i");
    assert.ok((await text()).includes("- ***F2: 編集***\n"), await text());
    assert.deepEqual((await active()).sort(), ["bold", "italic"]);
    // The icon goes outside the mark, and the mark skips the icon
    await press("idea");
    assert.ok((await text()).includes("- 💡 ***F2: 編集***\n"), await text());
    await key("Control+b");
    assert.ok((await text()).includes("- 💡 *F2: 編集*\n"), await text());
    await press("highlight");
    assert.ok((await text()).includes("- 💡 ==*F2: 編集*==\n"), await text());
    assert.deepEqual((await active()).sort(), ["highlight", "idea", "italic"]);
    for (let i = 0; i < 5; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("While editing, the panel's marks and Ctrl+B / Ctrl+I apply to the selected range. Editing continues", async () => {
    await select("ドラッグで移動");
    await key("F2");
    await selectIn("移動");
    await press("bold");
    assert.deepEqual(await field(), { text: "- ドラッグで**移動**", picked: "移動", focused: true });
    await page.keyboard.press("Control+i");
    assert.deepEqual(await field(), { text: "- ドラッグで***移動***", picked: "移動", focused: true });
    await page.keyboard.press("Control+b");
    assert.deepEqual(await field(), { text: "- ドラッグで*移動*", picked: "移動", focused: true });
    await press("highlight");
    assert.equal((await field()).text, "- ドラッグで*==移動==*");
    // The input field's undo reverts it
    await page.keyboard.press("Control+z");
    assert.equal((await field()).text, "- ドラッグで*移動*");
    // Nothing happens with no range selected. The leading marker is not wrapped
    await page.keyboard.press("End");
    await press("bold");
    assert.equal((await field()).text, "- ドラッグで*移動*");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+b");
    assert.equal((await field()).text, "- **ドラッグで*移動***");
    await key("Enter");
    assert.ok((await text()).includes("- **ドラッグで*移動***\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-click while editing: cut, copy, paste, marks, delete, select all. Editing continues", async () => {
    const EDIT_MENU = ["切り取り", "コピー", "(貼り付け)", "太字", "斜体", "ハイライト", "インラインコード", "削除", "すべて選択"];
    await select("ドラッグで移動");
    await key("F2");
    // With nothing selected, only 'Paste' and 'Select all'. With a range selected, 'Paste' is disabled
    const n = await menus();
    await rightClickField();
    assert.equal(await menus(), n + 1);
    assert.deepEqual(await menuState(), ["(切り取り)", "(コピー)", "貼り付け", "(太字)", "(斜体)", "(ハイライト)", "(インラインコード)", "(削除)", "すべて選択"]);
    assert.equal(await editing(), 1);
    await pick("すべて選択");
    assert.deepEqual(await field(), { text: "- ドラッグで移動", picked: "- ドラッグで移動", focused: true });
    await hideMenu();
    // Right-clicking with a range selected does not change the range
    await selectIn("移動");
    await rightClickField();
    assert.deepEqual(await menuState(), EDIT_MENU);
    assert.equal((await field()).picked, "移動");
    // Focus moving to the menu does not commit. Items act on the range from before it opened
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    assert.equal(await editing(), 1);
    await pick("太字");
    await hideMenu();
    assert.deepEqual(await field(), { text: "- ドラッグで**移動**", picked: "移動", focused: true });
    await rightClickField();
    await pick("インラインコード");
    await hideMenu();
    assert.equal((await field()).text, "- ドラッグで**`移動`**");
    // Copy and cut
    await rightClickField();
    await pick("コピー");
    await hideMenu();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "移動");
    assert.equal((await field()).text, "- ドラッグで**`移動`**");
    await selectIn("ドラッグ");
    await rightClickField();
    await pick("切り取り");
    await hideMenu();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "ドラッグ");
    assert.deepEqual(await field(), { text: "- で**`移動`**", picked: "", focused: true });
    // Delete does not change the clipboard
    await selectIn("で");
    await rightClickField();
    await pick("削除");
    await hideMenu();
    assert.equal((await field()).text, "- **`移動`**");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "ドラッグ");
    // Closing without choosing keeps editing going and the range as it was
    await selectIn("移動");
    await rightClickField();
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    await hideMenu();
    assert.deepEqual(await field(), { text: "- **`移動`**", picked: "移動", focused: true });
    assert.equal(await text(), SAMPLE);
    await key("Enter");
    assert.ok((await text()).includes("- **`移動`**\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // After the menu closes, losing focus commits (the usual behavior)
    await key("F2");
    await page.keyboard.type("!");
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    await settle();
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("- ドラッグで移動!\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-click while editing: paste inserts the clipboard text at the caret. In a one-line field, newlines become spaces", async () => {
    await select("ドラッグで移動");
    await key("F2");
    await key("End");
    await page.evaluate(() => navigator.clipboard.writeText("目的"));
    await rightClickField();
    await pick("貼り付け");
    await hideMenu();
    assert.deepEqual(await field(), { text: "- ドラッグで移動目的", picked: "", focused: true });
    assert.equal(await editing(), 1);
    await page.evaluate(() => navigator.clipboard.writeText("a\n  b"));
    await rightClickField();
    await pick("貼り付け");
    await hideMenu();
    assert.equal((await field()).text, "- ドラッグで移動目的a b");
    await key("Enter");
    assert.ok((await text()).includes("- ドラッグで移動目的a b\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // In a table's input field, newlines go in as they are
    await select("種類単位見出し1 行");
    await key("F2");
    await page.evaluate(() => {
      const f = document.querySelector(".mind-sweeper-field");
      f.setSelectionRange(f.value.length, f.value.length);
    });
    await page.evaluate(() => navigator.clipboard.writeText("| 文 | 1 行 |\n| 表 | まとめて |"));
    await rightClickField();
    await pick("貼り付け");
    await hideMenu();
    assert.ok((await field()).text.endsWith("| 文 | 1 行 |\n| 表 | まとめて |"), (await field()).text);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("Right-click while editing: no marks in code blocks or on the root. They are offered in tables", async () => {
    const PLAIN = ["切り取り", "コピー", "(貼り付け)", "削除", "すべて選択"];
    await select("# これはコメント");
    await key("F2");
    await selectIn("npm");
    await rightClickField();
    assert.deepEqual(await menuState(), PLAIN);
    await hideMenu();
    // In a code block, neither Ctrl+B nor the panel's bold works
    await page.keyboard.press("Control+b");
    await press("bold");
    assert.equal((await field()).picked, "npm");
    assert.ok((await field()).text.includes("npm run build") && !(await field()).text.includes("**"));
    await key("Escape");
    await select("種類単位見出し1 行");
    await key("F2");
    await selectIn("単位");
    await rightClickField();
    assert.equal((await menuState()).length, 9);
    await pick("太字");
    await hideMenu();
    assert.ok((await field()).text.includes("| 種類 | **単位** |"), (await field()).text);
    await key("Escape");
    await select("検討メモ");
    await key("F2");
    await page.keyboard.press("Control+a");
    await rightClickField();
    assert.deepEqual(await menuState(), PLAIN);
    await hideMenu();
    await page.keyboard.press("Control+b");
    assert.equal((await field()).text, "検討メモ");
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("The panel can be collapsed, and that is remembered", async () => {
    const visible = () => page.locator(".mind-sweeper-palette-icons").isVisible();
    assert.equal(await visible(), true);
    await press("toggle");
    assert.equal(await visible(), false);
    assert.equal(await page.locator(".mind-sweeper-palette-button:visible").count(), 1);
    assert.equal(await page.evaluate(() => window.h.plugin.data.paletteOpen), false);
    // It stays collapsed after reopening
    await page.evaluate(() => {
      const { view, SAMPLE } = window.h;
      view.canvas.destroy();
      view.setViewData(SAMPLE, true);
    });
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    assert.equal(await visible(), false);
    await page.screenshot({ path: path.join(shots, "18-palette-closed.png") });
    await press("toggle");
    assert.equal(await visible(), true);
    assert.equal(await page.evaluate(() => window.h.plugin.data.paletteOpen), true);
  });

  // ---------------------------------------------------------------- Search
  await open();
  const searchOpen = () => page.locator(".mind-sweeper-search").isVisible();
  const count = () => page.evaluate(() => document.querySelector(".mind-sweeper-search-count").textContent);
  const painted = () =>
    page.evaluate(() => {
      const h = CSS.highlights.get("mind-sweeper-search");
      return h ? [...h].map((r) => r.toString()) : [];
    });
  const centered = async (title) => {
    const b = await need(title);
    const root = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    assert.ok(Math.abs(b.x + b.w / 2 - root.x) < 2 && Math.abs(b.y + b.h / 2 - root.y) < 2, title + " が中央に無い: " + JSON.stringify([b, root]));
  };
  const scale = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
  const searchFocused = () => page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-search-input"));

  await step("Search: Ctrl+F shows the bar at the top center. It searches on every keystroke, and selects and centers where it jumps. The zoom does not change", async () => {
    assert.equal(await searchOpen(), false);
    await select("マウス");
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
    await settle();
    const zoom = await scale();
    await key("Control+f");
    assert.equal(await searchOpen(), true);
    assert.equal(await searchFocused(), true);
    const place = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const b = document.querySelector(".mind-sweeper-search").getBoundingClientRect();
      return { dx: b.x + b.width / 2 - (r.x + r.width / 2), top: b.y - r.y };
    });
    assert.ok(Math.abs(place.dx) < 2 && place.top >= 0 && place.top < 20, JSON.stringify(place));
    assert.equal(await count(), "");
    // Case-insensitive. If nothing follows the selected node, it goes to the first match
    await page.keyboard.type("markdown");
    await settle();
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    assert.equal(await count(), "1 / 1");
    assert.deepEqual(await painted(), ["Markdown"]);
    await centered("Markdown をそのままマップで編集する");
    assert.equal(await scale(), zoom);
    assert.equal(await searchFocused(), true);
    // No match. The selection does not move
    await page.keyboard.type("zzz");
    await settle();
    assert.equal(await count(), "一致なし");
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    assert.deepEqual(await painted(), []);
    assert.equal(await text(), SAMPLE);
  });

  await step("Search: Enter and F3 go next, with Shift previous. It wraps around at the ends", async () => {
    await page.keyboard.press("Control+a");
    await page.keyboard.type("ノード");
    await settle();
    // The first match after the node that was selected (Markdown…)
    assert.equal(await selected(), "ノードになるもの");
    assert.equal(await count(), "1 / 3");
    await page.screenshot({ path: path.join(shots, "19-search.png") });
    await key("Enter");
    assert.equal(await selected(), "Tab: 子ノード");
    assert.equal(await count(), "2 / 3");
    await centered("Tab: 子ノード");
    await key("F3");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    assert.equal(await count(), "3 / 3");
    await key("Enter");
    assert.equal(await selected(), "ノードになるもの");
    assert.equal(await count(), "1 / 3");
    await key("Shift+Enter");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await key("Shift+F3");
    assert.equal(await selected(), "Tab: 子ノード");
    // The previous and next buttons. Pressing them does not move focus from the input
    await page.locator('.mind-sweeper-search-button[data-key="next"]').click();
    await settle();
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await page.locator('.mind-sweeper-search-button[data-key="prev"]').click();
    await settle();
    assert.equal(await selected(), "Tab: 子ノード");
    assert.equal(await searchFocused(), true);
    assert.deepEqual(await painted(), ["ノード", "ノード", "ノード"]);
    // The found node gets the selection color, and the keyword is orange (a different color from the highlight yellow)
    const colors = await page.evaluate(() => {
      const title = document.querySelector(".mind-sweeper-node.is-selected").children[3];
      return {
        hit: getComputedStyle(title, "::highlight(mind-sweeper-search)").backgroundColor,
        mark: getComputedStyle(document.body).getPropertyValue("--text-highlight-bg").trim(),
      };
    });
    assert.equal(colors.hit, "rgba(255, 138, 0, 0.5)");
    assert.notEqual(colors.hit, colors.mark);
    assert.ok((await need("Tab: 子ノード")).cls.includes("is-selected"));
  });

  await step("Search: F3 works with focus on the map too. Editing with the bar open recounts. Esc closes", async () => {
    await click("マウス");
    assert.equal(await selected(), "マウス");
    assert.equal(await searchFocused(), false);
    assert.equal(await count(), "- / 3");
    await key("F3");
    assert.equal(await selected(), "ノードになるもの");
    await key("Shift+F3");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    // Adding a node adds a match
    await key("Enter");
    await type("別のノード");
    assert.equal(await count(), "4 / 4");
    await key("Control+z");
    assert.equal(await count(), "3 / 3");
    assert.equal(await text(), SAMPLE);
    // Esc on the map closes it. The color goes, the selection stays, and the map can be moved
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.deepEqual(await painted(), []);
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "Tab: 子ノード");
    // F3 does nothing while it is closed
    await key("F3");
    assert.equal(await selected(), "Tab: 子ノード");
  });

  await step("Search: the magnifier in the header opens it too. It unfolds folds to jump. Code, tables and the root are searched. Esc inside the bar and × close it", async () => {
    await select("操作");
    await key("Space");
    await key("ArrowUp");
    assert.equal(await selected(), "仕様");
    await page.locator('.mock-action[data-icon="search"]').click();
    await settle();
    assert.equal(await searchOpen(), true);
    assert.equal(await searchFocused(), true);
    // The earlier text remains, all selected. Typing replaces it
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-search-input").value), "ノード");
    await page.keyboard.type("ドラッグ");
    await settle();
    assert.equal(await selected(), "ドラッグで移動");
    await centered("ドラッグで移動");
    assert.ok(!(await need("操作")).cls.includes("is-collapsed"));
    await page.keyboard.press("Control+a");
    await page.keyboard.type("npm run");
    await settle();
    assert.equal(await selected(), "# これはコメント");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("単位");
    await settle();
    assert.equal(await selected(), "種類単位見出し1 行");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("検討");
    await settle();
    assert.equal(await count(), "1 / 2");
    await key("Enter");
    assert.equal(await selected(), "社内向けマインドマップツールの検討メモ。");
    await key("Enter");
    assert.equal(await selected(), "検討メモ");
    // Dragging on the bar does not move the map
    const before = await pan();
    const b = await page.locator(".mind-sweeper-search-count").boundingBox();
    await page.mouse.move(b.x + 3, b.y + 3);
    await page.mouse.down();
    await page.mouse.move(b.x + 150, b.y + 200, { steps: 3 });
    await page.mouse.up();
    await settle();
    assert.deepEqual(await pan(), before);
    await page.locator(".mind-sweeper-search-input").click();
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.ok(await page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-root")));
    await page.locator('.mock-action[data-icon="search"]').click();
    await settle();
    await page.locator('.mind-sweeper-search-button[data-key="close"]').click();
    await settle();
    assert.equal(await searchOpen(), false);
    assert.equal(await text(), SAMPLE);
  });

  await step("Search: Ctrl+F while editing commits the edit and then shows the bar", async () => {
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("!");
    await key("Control+f");
    assert.equal(await editing(), 0);
    assert.equal(await searchOpen(), true);
    assert.ok((await text()).includes("- F2: 編集!\n"), await text());
    await key("Escape");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  // ---------------------------------------------------------------- Images and videos
  await open();
  const MEDIA_SAMPLE = await page.evaluate(() => window.h.MEDIA_SAMPLE);
  const loadMedia = async () => {
    await page.evaluate(() => window.h.view.setViewData(window.h.MEDIA_SAMPLE, true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    // Wait for thumbnails to load and for the re-layout
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete) && !document.querySelector('.mind-sweeper-thumb[data-kind="motion"] img'));
    await page.waitForTimeout(300);
  };
  const thumbs = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      return [...el.querySelectorAll(":scope > .mind-sweeper-media > .mind-sweeper-thumb")].map((th) => {
        const r = th.getBoundingClientRect();
        return {
          kind: th.dataset.kind,
          tag: th.firstElementChild.tagName,
          play: !!th.querySelector(".mind-sweeper-thumb-play"),
          x: r.x + r.width / 2,
          y: r.y + r.height / 2,
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      });
    }, title);
  const viewer = () =>
    page.evaluate(() => {
      const el = document.querySelector(".mind-sweeper-viewer");
      if (!el) return null;
      const media = el.querySelector(".mind-sweeper-viewer-media");
      return {
        tag: media.tagName,
        src: media.getAttribute("src").replace(/^.*\//, "").replace(/#.*$/, ""),
        controls: media.tagName === "VIDEO" ? media.controls : null,
        name: el.querySelector(".mind-sweeper-viewer-name").textContent,
        count: el.querySelector(".mind-sweeper-viewer-count").textContent,
        buttons: [...el.querySelectorAll(".mind-sweeper-viewer-button")].map((b) => b.dataset.key),
        focused: document.activeElement === el,
      };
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
    await page.waitForFunction(() => window.h.view.canvas.parts.thumbs.copies.size === 4);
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


  // ------------------------------------------------------------------ Round 7: header, viewer size, input field width, presentation, export
  await open();
  const action = (icon) => page.locator(`.mock-action[data-icon="${icon}"]`);
  const load = async (t) => {
    await page.evaluate((v) => window.h.view.setViewData(v, true), t);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(250);
  };

  await step("Header buttons: from the left, search, present, expand all, collapse all, fit, Markdown, help", async () => {
    const icons = await page.evaluate(() => [...document.querySelectorAll(".view-actions .mock-action")].map((b) => b.dataset.icon));
    // The help icon is the plugin's own drawing, not one of Obsidian's names
    assert.deepEqual(icons, ["search", "play", "chevrons-up-down", "chevrons-down-up", "maximize", "file-text", "mind-sweeper-help-icon"]);
    // It is a bare "?": the drawing of the ❓ of the nodes, with no circle around it, scaled to the 100 x 100 box of custom icons
    const drawing = await page.evaluate(() => window.h.customIcons.get("mind-sweeper-help-icon"));
    assert.ok(drawing.includes('<path d="M12 15c0-2.48 5-2.99 5-6.5a5 4.5 0 0 0-10 0"/><path d="M12 20h.01"/>'), drawing);
    assert.ok(!drawing.includes("<circle"), drawing);
    assert.ok(drawing.startsWith(`<g transform="scale(${100 / 24})"`), drawing);
    // The name of the icon becomes a class of the drawn <svg>; no rule of styles.css may catch it (the name was once
    // the class of the backdrop of the table, which moved the mark out of the button). It is drawn inside its button
    const placed = await page.evaluate(() => {
      const button = document.querySelector('.mock-action[data-icon="mind-sweeper-help-icon"]');
      const svg = button.querySelector("svg.svg-icon");
      const style = getComputedStyle(svg);
      const b = button.getBoundingClientRect();
      const r = svg.getBoundingClientRect();
      return {
        position: style.position,
        background: style.backgroundColor,
        inside: r.width > 0 && r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom,
      };
    });
    assert.deepEqual(placed, { position: "static", background: "rgba(0, 0, 0, 0)", inside: true });
    // The current zoom shows to the left of the buttons. When the zoom changes, the number changes
    const zoomText = () =>
      page.evaluate(() => {
        const el = document.querySelector(".view-actions").firstElementChild;
        return el.classList.contains("mind-sweeper-zoom") ? el.textContent : null;
      });
    assert.equal(await zoomText(), Math.round((await scale()) * 100) + "%");
    const zoomBefore = await zoomText();
    await page.mouse.move(400, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await settle();
    assert.notEqual(await zoomText(), zoomBefore);
    assert.equal(await zoomText(), Math.round((await scale()) * 100) + "%");
    await action("maximize").click();
    await settle();
    assert.equal(await zoomText(), Math.round((await scale()) * 100) + "%");
    await action("search").click();
    await settle();
    assert.equal(await searchOpen(), true);
    assert.equal(await searchFocused(), true);
    await key("Escape");
    assert.equal(await searchOpen(), false);
  });

  await step("Help: the button shows the keyboard shortcut table in the middle of the window, and Esc, a click outside and × close it. While open, the map's keys do not work", async () => {
    await load("# ヘルプ\n\n- 一\n- 二\n");
    await select("一");
    const help = () =>
      page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-help");
        if (!el) return null;
        const panel = el.querySelector(".mind-sweeper-help-panel").getBoundingClientRect();
        const rows = [...el.querySelectorAll("tr")].map((r) => [r.children[0].textContent, r.children[1].textContent]);
        return {
          parent: el.parentElement === document.body,
          dx: Math.round(panel.left + panel.width / 2 - window.innerWidth / 2),
          dy: Math.round(panel.top + panel.height / 2 - window.innerHeight / 2),
          fits: panel.top >= 0 && panel.bottom <= window.innerHeight && panel.width <= 720,
          veil: getComputedStyle(el).backgroundColor,
          viewerVeil: (() => {
            const probe = document.body.appendChild(document.createElement("div"));
            probe.className = "mind-sweeper-viewer";
            const color = getComputedStyle(probe).backgroundColor;
            probe.remove();
            return color;
          })(),
          title: el.querySelector(".mind-sweeper-help-title").textContent,
          rows,
          keys: el.querySelectorAll("kbd").length,
          focused: document.activeElement === el,
        };
      });
    assert.equal(await help(), null);
    await action("mind-sweeper-help-icon").click();
    await settle();
    const open = await help();
    assert.equal(open.parent, true);
    assert.ok(Math.abs(open.dx) <= 1 && Math.abs(open.dy) <= 1 && open.fits, JSON.stringify(open));
    assert.equal(open.veil, open.viewerVeil);
    assert.equal(open.title, "ショートカットキー");
    assert.equal(open.focused, true);
    assert.equal(open.keys, 37);
    assert.deepEqual(open.rows[1], ["→ / ←", "子へ / 親へ"]);
    assert.ok(open.rows.some((r) => r[0] === "Ctrl+→ / Ctrl+←" && r[1] === "1 段深く / 1 段浅く"));
    assert.ok(open.rows.some((r) => r[0] === "文字を打つ" && r[1] === "中身を置き換えて編集"));
    await page.screenshot({ path: path.join(shots, "24-help.png") });
    // While open, the map's keys do not work (no node is added or removed, and the selection does not move)
    const before = await page.evaluate(() => window.h.view.getViewData());
    for (const k of ["Enter", "Tab", "Delete", "ArrowDown", "x"]) await key(k);
    await settle();
    assert.equal(await page.evaluate(() => window.h.view.getViewData()), before);
    assert.equal(await editing(), 0);
    assert.equal(await selected(), "一");
    assert.notEqual(await help(), null);
    // Esc closes it and focus returns to the map (keys keep working)
    await key("Escape");
    assert.equal(await help(), null);
    await key("ArrowDown");
    await settle();
    assert.equal(await selected(), "二");
    // Pressing the button again closes it. So do a click outside (on the backdrop) and ×. A click inside the table does not
    await action("mind-sweeper-help-icon").click();
    assert.notEqual(await help(), null);
    await page.locator(".mind-sweeper-help-title").click();
    assert.notEqual(await help(), null);
    await page.mouse.click(6, 300);
    assert.equal(await help(), null);
    await action("mind-sweeper-help-icon").click();
    await page.locator(".mind-sweeper-help-close").click();
    assert.equal(await help(), null);
    // Pressed while editing, it commits the input and then shows
    await key("F2");
    await page.keyboard.type("x");
    await page.evaluate(() => window.h.view.canvas.toggleHelp());
    await settle();
    assert.notEqual(await help(), null);
    assert.ok((await page.evaluate(() => window.h.view.getViewData())).includes("- 二x"));
    // Reloading the note closes it. Not shown while presenting (the button is hidden too; that is checked in the presentation scene)
    await load("# ヘルプ\n\n- 一\n");
    assert.equal(await help(), null);
    await page.evaluate(() => window.h.view.canvas.toggleHelp());
    assert.notEqual(await help(), null);
    await page.evaluate(() => window.h.view.setPresenting(true));
    await settle();
    assert.equal(await help(), null);
    await page.evaluate(() => window.h.view.canvas.toggleHelp());
    assert.equal(await help(), null);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await settle();
  });

  await step("Viewer: Ctrl+wheel resizes. The minimum is twice the thumbnail frame, the maximum is what fits the screen. Switching resets it", async () => {
    await load(MEDIA_SAMPLE);
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-thumb img")].every((i) => i.complete));
    await page.waitForTimeout(200);
    const zoom = await scale();
    const [t] = await thumbs("構成の図");
    await page.mouse.click(t.x, t.y);
    await settle();
    const size = () =>
      page.evaluate(() => {
        const m = document.querySelector(".mind-sweeper-viewer-media");
        const r = m.getBoundingClientRect();
        return { w: r.width, h: r.height, ratio: r.width / r.height, set: m.style.width };
      });
    const first = await size();
    assert.equal(first.set, "");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-viewer-media").getBoundingClientRect().width > 0);
    const start = await size();
    await page.mouse.move(700, 410);
    // The wheel without Ctrl does nothing
    await page.mouse.wheel(0, 300);
    assert.deepEqual(await size(), start);
    // Turning down shrinks it, stopping at the size that fits a frame 320 wide and 144 high
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 100);
    const smaller = await size();
    assert.ok(smaller.w < start.w && Math.abs(smaller.ratio - start.ratio) < 0.02, JSON.stringify([start, smaller]));
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 300);
    const min = await size();
    assert.ok(min.w <= 320.5 && min.h <= 144.5, JSON.stringify(min));
    assert.ok(Math.abs(min.w - 320) < 1 || Math.abs(min.h - 144) < 1, JSON.stringify(min));
    assert.ok(Math.abs(min.ratio - start.ratio) < 0.02);
    // Turning up enlarges it, stopping at the largest size that fits the screen (larger than the original pixels)
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const max = await size();
    assert.ok(max.w <= 1400 - 144 + 0.5 && max.h <= 820 - 112 + 0.5, JSON.stringify(max));
    assert.ok(Math.abs(max.w - (1400 - 144)) < 1 || Math.abs(max.h - (820 - 112)) < 1, JSON.stringify(max));
    assert.ok(max.w > start.w);
    // The zoom of the map behind does not change
    assert.equal(await scale(), zoom);
    // Switching away and back gives the initial size
    await key("ArrowRight");
    await key("ArrowLeft");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-viewer-media").getBoundingClientRect().width > 0);
    assert.deepEqual(await size(), start);
    await key("Escape");
    assert.equal(await text(), MEDIA_SAMPLE);
  });

  await step("The input field for code, quotes and tables is as wide as the longest line. Typing widens it, and it wraps at the limit", async () => {
    const BLOCKS = "# 見出し\n\n> 短い引用\n\n```\n" + "x".repeat(200) + "\n```\n";
    await load(BLOCKS);
    await select("短い引用");
    const shown = (await need("短い引用")).w;
    await key("F2");
    const field = () =>
      page.evaluate(() => {
        const a = document.querySelector("textarea.mind-sweeper-block-field");
        const n = a.closest(".mind-sweeper-node");
        const s = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a;
        return { w: a.getBoundingClientRect().width / s, node: n.getBoundingClientRect().width / s, em: parseFloat(getComputedStyle(n).fontSize), scroll: a.scrollWidth > a.clientWidth + 1 };
      });
    const a = await field();
    // About enough for the one line '> 短い引用': far narrower than the limit (40em) and at least the lower limit (8em)
    assert.ok(a.w >= a.em * 8 - 1 && a.w < a.em * 12, JSON.stringify(a));
    assert.ok(a.node < shown + a.em * 8, JSON.stringify([a, shown]));
    await page.keyboard.type("あ".repeat(10));
    const b = await field();
    assert.ok(Math.abs(b.w - a.w - a.em * 10) < a.em * 3 && b.w > a.w + a.em * 5, JSON.stringify([a, b]));
    // Adding lines does not change the width if they are short
    await key("Alt+Enter");
    await page.keyboard.type("> 2");
    assert.ok(Math.abs((await field()).w - b.w) < 1);
    await key("Escape");
    assert.equal(await text(), BLOCKS);
    // A line longer than the limit stops at the limit and wraps
    await select("x".repeat(200));
    await key("F2");
    const c = await field();
    assert.ok(c.node <= c.em * 40 + 1 && c.node > c.em * 30, JSON.stringify(c));
    assert.ok(c.w <= c.node && !c.scroll, JSON.stringify(c));
    const lines = await page.evaluate(() => {
      const el = document.querySelector("textarea.mind-sweeper-block-field");
      return el.getBoundingClientRect().height / new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a / parseFloat(getComputedStyle(el).lineHeight);
    });
    assert.ok(lines > 4, String(lines));
    await key("Escape");
    assert.equal(await text(), BLOCKS);
  });

  /** The theme's faint text color (--text-faint). */
  const faintColor = () =>
    page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-faint)";
      document.querySelector(".mind-sweeper-root").append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
  /** The comment parts in a node's text (the text shown dimmed). */
  const commentSpans = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      if (!el) throw new Error("ノードが見つからない: " + t + " / " + [...document.querySelectorAll(".mind-sweeper-node")].map((n) => JSON.stringify(n.children[3].textContent.trim().split("\n")[0])).join(" "));
      return [...el.children[3].querySelectorAll(".mind-sweeper-comment")].map((c) => ({ text: c.textContent, color: getComputedStyle(c).color, shown: c.getClientRects().length > 0 }));
    }, title);

  await step("Comments: <!-- --> and %% %% show as dimmed plain text. One node as a whole, editable in the multi-line input field. The caret and long press follow the content without the markers", async () => {
    const COMMENTS =
      "# 章\n\n- <!-- 項目のメモ -->\n- ふつうの項目\n\n<!-- あとで直す -->\n\n%% 非公開 %%\n\n<!--\n# 下書き\n  **太字** ![[構成図.png]]\n-->\n";
    await load(COMMENTS);
    const look = (title) =>
      page.evaluate((t) => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
        const body = el.children[3];
        const cs = getComputedStyle(body);
        return { kind: el.dataset.kind, text: body.textContent, color: cs.color, space: cs.whiteSpace, tags: body.children.length, thumbs: el.querySelectorAll(".mind-sweeper-thumb").length };
      }, title);
    const faint = await faintColor();
    assert.notEqual((await look("ふつうの項目")).color, faint);
    // A one-line comment and an Obsidian comment: not an empty node; shown with their markers
    assert.deepEqual(await look("<!-- あとで直す -->"), { kind: "comment", text: "<!-- あとで直す -->", color: faint, space: "pre-wrap", tags: 0, thumbs: 0 });
    assert.deepEqual(await look("%% 非公開 %%"), { kind: "comment", text: "%% 非公開 %%", color: faint, space: "pre-wrap", tags: 0, thumbs: 0 });
    // A multi-line comment: one node. Headings, bold and embeds inside are not rendered and stay text
    assert.deepEqual(await look("<!--"), { kind: "comment", text: "<!--\n# 下書き\n  **太字** ![[構成図.png]]\n-->", color: faint, space: "pre-wrap", tags: 0, thumbs: 0 });
    assert.equal(await box("下書き"), null);
    // When an item's text is only a comment: it stays an item, with the text dimmed
    const item = await look("<!-- 項目のメモ -->");
    assert.deepEqual([item.kind, item.text], ["bullet", "<!-- 項目のメモ -->"]);
    assert.deepEqual(await commentSpans("<!-- 項目のメモ -->"), [{ text: "<!-- 項目のメモ -->", color: faint, shown: true }]);

    // On a comment, typing does not start editing and no child can be added (the same as code, quotes and tables)
    await select("<!--");
    await page.keyboard.type("a");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    await key("Tab");
    assert.equal(await text(), COMMENTS);
    // F2 gives the multi-line input field. No marks menu. Editing changes only those lines
    await key("F2");
    const area = page.locator("textarea.mind-sweeper-block-field");
    assert.equal(await area.inputValue(), "<!--\n# 下書き\n  **太字** ![[構成図.png]]\n-->");
    await area.evaluate((a) => a.setSelectionRange(5, 10));
    await rightClickField();
    assert.deepEqual(await menuState(), ["切り取り", "コピー", "(貼り付け)", "削除", "すべて選択"]);
    await hideMenu();
    await page.keyboard.press("Control+b");
    assert.ok(!(await area.inputValue()).includes("****"));
    await area.evaluate((a) => a.setSelectionRange(a.value.length - 4, a.value.length - 4));
    await key("Alt+Enter");
    await page.keyboard.type("続き");
    await key("Enter");
    assert.equal(await text(), COMMENTS.replace("![[構成図.png]]\n", "![[構成図.png]]\n続き\n"));
    assert.equal((await look("<!--")).kind, "comment");
    // Deleting the closing marker turns it back into ordinary text (a heading inside becomes a heading; if a closing marker follows later, the comment runs up to there)
    await key("F2");
    await area.evaluate((a) => a.setSelectionRange(a.value.length - 4, a.value.length));
    await page.keyboard.press("Delete");
    await key("Enter");
    assert.equal((await need("下書き")).kind, "heading");
    for (let i = 0; i < 5 && (await text()) !== COMMENTS; i++) await key("Control+z");
    assert.equal(await text(), COMMENTS);
    assert.equal((await look("<!--")).kind, "comment");

    // The caret on entering edit is at the end of the inner text (before the closing marker). Typing continues inside
    await select("<!-- あとで直す -->");
    await key("F2");
    assert.deepEqual(await area.evaluate((a) => [a.selectionStart, a.selectionEnd]), ["<!-- あとで直す".length, "<!-- あとで直す".length]);
    await type("こと");
    assert.equal(await text(), COMMENTS.replace("あとで直す", "あとで直すこと"));
    await key("Control+z");
    await select("<!--");
    await key("F2");
    assert.equal(await area.evaluate((a) => a.value.slice(0, a.selectionStart)), "<!--\n# 下書き\n  **太字** ![[構成図.png]]");
    await key("Escape");
    // The same when an item's text is only a comment
    await select("<!-- 項目のメモ -->");
    await key("F2");
    await type("!");
    assert.equal(await text(), COMMENTS.replace("項目のメモ", "項目のメモ!"));
    await key("Control+z");
    assert.equal(await text(), COMMENTS);

    // Marks and icons do not go on comments or on items whose text is only a comment (neither when selected nor on a range while editing)
    for (const title of ["<!-- あとで直す -->", "<!-- 項目のメモ -->"]) {
      await select(title);
      await key("Control+b");
      await press("bold");
      await press("star");
      assert.equal(await text(), COMMENTS, title);
    }
    await key("F2");
    await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.press("Shift+ArrowLeft");
    await rightClickField();
    assert.deepEqual(await menuState(), ["切り取り", "コピー", "(貼り付け)", "削除", "すべて選択"]);
    await hideMenu();
    await key("Escape");
    assert.equal(await text(), COMMENTS);

    // Entering by long press selects only the inner text without the markers. Typing replaces the content
    const hold = async (title) => {
      const b = await need(title);
      await page.mouse.move(b.x + 24, b.y + b.h / 2);
      await page.mouse.down();
      await page.waitForTimeout(700);
      await page.mouse.up();
      await settle();
    };
    await hold("%% 非公開 %%");
    assert.deepEqual(await field(), { text: "%% 非公開 %%", picked: "非公開", focused: true });
    await type("公開");
    assert.equal(await text(), COMMENTS.replace("非公開", "公開"));
    await key("Control+z");
    await hold("<!--");
    assert.equal((await field()).picked, "# 下書き\n  **太字** ![[構成図.png]]");
    await key("Escape");
    await hold("<!-- 項目のメモ -->");
    assert.deepEqual(await field(), { text: "- <!-- 項目のメモ -->", picked: "項目のメモ", focused: true });
    await key("Escape");
    assert.equal(await text(), COMMENTS);
  });

  await step("Comments: a comment inside a line shows dimmed just there. While presenting, neither comment nodes nor comments inside lines are shown", async () => {
    const NOTE =
      "# 章\n\n<!-- メモのノード -->\n\n- 項目 <!-- 途中 --> 続き\n- **太字** %% 非公開 %%\n- `<!-- コード -->` の話\n- <!-- 項目のメモ -->\n  - 残る子\n- <!-- 子の無いメモ -->\n- 最後\n\n| 表 | 値 <!-- 表のメモ --> |\n| --- | --- |\n| a | b |\n";
    await load(NOTE);
    const faint = await faintColor();
    const bodyColor = (title) =>
      page.evaluate((t) => getComputedStyle([...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t).children[3]).color, title);
    // Inside a line, after a line, inside a table: all the text shows, and only the comment part is dimmed. Inside inline code it is not a comment
    assert.deepEqual(await commentSpans("項目 <!-- 途中 --> 続き"), [{ text: "<!-- 途中 -->", color: faint, shown: true }]);
    assert.notEqual(await bodyColor("項目 <!-- 途中 --> 続き"), faint);
    assert.deepEqual(await commentSpans("太字 %% 非公開 %%"), [{ text: "%% 非公開 %%", color: faint, shown: true }]);
    assert.deepEqual(await commentSpans("<!-- コード --> の話"), []);
    assert.deepEqual(await commentSpans("表値 <!-- 表のメモ -->ab"), [{ text: "<!-- 表のメモ -->", color: faint, shown: true }]);
    // In editing everything is ordinary text. The kind stays an item, and bold can be applied
    await select("項目 <!-- 途中 --> 続き");
    assert.equal((await need("項目 <!-- 途中 --> 続き")).kind, "bullet");
    await key("F2");
    assert.deepEqual(await field(), { text: "- 項目 <!-- 途中 --> 続き", picked: "", focused: true });
    await key("Escape");
    await key("Control+b");
    assert.equal(await text(), NOTE.replace("- 項目 <!-- 途中 --> 続き", "- **項目 <!-- 途中 --> 続き**"));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // On entering the presentation, comment nodes and childless items whose text is only a comment are removed, and comments inside lines vanish
    await select("<!-- 子の無いメモ -->");
    const scaleNow = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const wide = (await need("項目 <!-- 途中 --> 続き")).w / (await scaleNow());
    await page.evaluate(() => window.h.view.setPresenting(true));
    await page.waitForTimeout(700);
    for (const title of ["<!-- メモのノード -->", "<!-- 子の無いメモ -->"]) assert.equal(await box(title), null, title);
    // An item with children stays even when its text is only a comment. It becomes a node with just the dot and no text, and the children show under it
    assert.deepEqual(await commentSpans("<!-- 項目のメモ -->"), [{ text: "<!-- 項目のメモ -->", color: faint, shown: false }]);
    assert.ok((await need("<!-- 項目のメモ -->")).w / (await scaleNow()) < 40);
    assert.ok((await need("残る子")).x > (await need("<!-- 項目のメモ -->")).x);
    assert.deepEqual(await commentSpans("項目 <!-- 途中 --> 続き"), [{ text: "<!-- 途中 -->", color: faint, shown: false }]);
    assert.deepEqual(await commentSpans("表値 <!-- 表のメモ -->ab"), [{ text: "<!-- 表のメモ -->", color: faint, shown: false }]);
    assert.ok((await need("項目 <!-- 途中 --> 続き")).w / (await scaleNow()) < wide - 20);
    // If a hidden node was selected, the selection moves to a visible ancestor. Arrows skip hidden nodes
    assert.equal(await selected(), "章");
    await click("最後");
    await key("ArrowUp");
    assert.equal(await selected(), "<!-- 項目のメモ -->");
    await key("ArrowRight");
    assert.equal(await selected(), "残る子");
    // All the remaining nodes fit on screen
    assertFitted(await fitInfo(), "コメントを隠したあと");
    assert.equal(await text(), NOTE);
    // On leaving, everything shows as before
    await page.evaluate(() => window.h.view.setPresenting(false));
    await page.waitForTimeout(500);
    for (const title of ["<!-- メモのノード -->", "<!-- 項目のメモ -->", "残る子", "<!-- 子の無いメモ -->"]) assert.ok(await box(title), title);
    assert.deepEqual(await commentSpans("項目 <!-- 途中 --> 続き"), [{ text: "<!-- 途中 -->", color: faint, shown: true }]);
    assert.equal(await text(), NOTE);
  });

  await step("Rules: shown as the same dotted line as branches, placed where written (inside the previous heading). Moving a rule does not drag other nodes along", async () => {
    const NOTE = "### 要約\n\n要約の文\n\n---\n\n### 仕組み\n\n#### 層\n\n- 項目\n\n---\n\n締めの文\n";
    await load(NOTE);
    const rules = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.mind-sweeper-node[data-kind="rule"]')].map((n) => {
          const bar = n.children[3].getBoundingClientRect();
          const r = n.getBoundingClientRect();
          const m = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform);
          // The rule is drawn as the same SVG line as the branch (one dotted line continuing from the branch)
          const edge = document.querySelector(`.mind-sweeper-edges path[data-id="${n.dataset.id}"]`);
          const css = getComputedStyle(edge);
          return {
            text: n.children[3].textContent,
            w: bar.width / m.a,
            line: `${css.strokeWidth} ${css.strokeDasharray} ${css.stroke}`,
            dotted: edge.classList.contains("is-rule"),
            bar: n.children[3].getBoundingClientRect().height,
            x: Math.round(r.x),
            y: Math.round(r.y),
          };
        }),
      );
    // The same color as the branch lines
    const faint = await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-edges path:not(.is-rule)")).stroke);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-edges path:not(.is-rule)")).strokeDasharray), "none");
    const shown = await rules();
    assert.equal(shown.length, 2);
    // No text is shown; a dotted line in the same color and thickness as branches (the branch leading to the rule is dotted too). The length matches the widest node in the same column
    const zoomNow = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const widths = [];
    for (const title of ["要約の文", "項目", "締めの文"]) widths.push((await need(title)).w / zoomNow);
    for (const r of shown) {
      assert.deepEqual({ text: r.text, line: r.line, dotted: r.dotted, bar: r.bar }, { text: "", line: `1px 2px, 3px ${faint}`, dotted: true, bar: 0 });
      // In this note's column even the widest node is narrower than 96px, so it gets the minimum length
      assert.ok(Math.max(...widths) < 96, JSON.stringify(widths));
      assert.ok(Math.abs(r.w - 96) < 1, JSON.stringify([r, widths]));
    }
    // Between 96px and 480px, the same length as the widest node. Even with a wider node (a table), it stops at 480px
    await load("## 要約\n\nこの文は、同じ並びでいちばん長い文のノードです。\n\n---\n\n締め\n");
    const fitTo = await page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.textContent.startsWith("この文は")).offsetWidth);
    assert.ok(fitTo > 96 && fitTo < 480, String(fitTo));
    assert.ok(Math.abs((await rules())[0].w - fitTo) < 1, JSON.stringify([await rules(), fitTo]));
    await load("## 要約\n\n| 一つ目の列の見出し | 二つ目の列の見出し | 三つ目の列の見出し | 四つ目の列の見出し | 五つ目の列の見出し |\n| --- | --- | --- | --- | --- |\n| あいうえおかきくけこ | あいうえおかきくけこ | あいうえおかきくけこ | あいうえおかきくけこ | あいうえおかきくけこ |\n\n---\n\n締め\n");
    const wide = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.mind-sweeper-node[data-kind="table"]')].map((n) => n.offsetWidth)));
    assert.ok(wide > 480, String(wide));
    assert.ok(Math.abs((await rules())[0].w - 480) < 1, JSON.stringify([await rules(), wide]));
    await load(NOTE);
    // A rule between headings stays where it was written (inside the previous heading; left edges aligned, the summary text then the rule from the top, right of the heading)
    const first = [await need("要約の文"), shown[0]];
    assert.ok(Math.abs(first[1].x - first[0].x) < 1.5 && first[1].y > first[0].y, JSON.stringify(first));
    assert.ok(first[0].x > (await need("要約")).x + 20);
    // The same for a rule followed by text. The text after the rule does not move either (item → rule → closing text from the top)
    const inside = [await need("項目"), shown[1], await need("締めの文")];
    for (const b of inside) assert.ok(Math.abs(b.x - inside[0].x) < 1.5, JSON.stringify(inside.map((t) => t.x)));
    for (let i = 1; i < inside.length; i++) assert.ok(inside[i].y > inside[i - 1].y, JSON.stringify(inside.map((t) => t.y)));
    assert.ok(inside[0].x > (await need("層")).x + 20);
    await page.screenshot({ path: path.join(shots, "23-rule.png") });

    // It can be selected. F2 shows the marker written in a one-line input field. Bold and icons do not apply
    await click("");
    assert.ok((await need("")).cls.includes("is-selected"));
    await key("F2");
    assert.deepEqual(await field(), { text: "---", picked: "", focused: true });
    await key("Escape");
    await key("Control+b");
    assert.equal(await text(), NOTE);
    assert.equal((await rules()).length, 2);
    // No child can be added (Tab). The file does not change
    await key("Tab");
    await settle();
    assert.equal(await editing(), 0);
    assert.equal(await text(), NOTE);

    // Enter on a rule adds text inside the same heading
    await key("Enter");
    await type("追加");
    assert.equal(await text(), NOTE.replace("### 仕組み", "追加\n\n### 仕組み"));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // Pressing Enter after text and writing --- makes a rule at that place. No message shows
    await select("要約の文");
    await key("Enter");
    await type("***");
    assert.equal(await text(), NOTE.replace("要約の文\n\n---", "要約の文\n\n***\n\n---"));
    assert.equal((await rules()).length, 3);
    assert.deepEqual(await shownMessages(), []);
    for (const r of await rules()) if (r.y < (await need("仕組み")).y) assert.ok(Math.abs(r.x - first[0].x) < 1.5, JSON.stringify(r));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // Dropping a rule on the right half of an item makes it a rule that is the item's child (not the text '- ---'). It can be undone
    await drag("", "項目", "right");
    await settle();
    assert.equal(await text(), "### 要約\n\n要約の文\n\n### 仕組み\n\n#### 層\n\n- 項目\n\n  ---\n\n---\n\n締めの文\n");
    const itemX = (await need("項目")).x;
    const under = (await rules()).find((r) => r.x > itemX);
    assert.ok(under, "the rule that is a child of the item is missing");
    // A rule with no other node in the same column gets the default length
    assert.ok(Math.abs(under.w - 144) < 1, JSON.stringify(under));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // Removing a rule changes neither the place nor the kind of the text after it
    await page.mouse.click(shown[1].x + 60, shown[1].y + 8);
    await key("Delete");
    assert.equal(await text(), NOTE.replace("- 項目\n\n---\n\n締めの文", "- 項目\n\n締めの文"));
    assert.equal((await need("締めの文")).kind, "text");
    assert.ok((await need("締めの文")).x > (await need("層")).x + 20);
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // Moving a rule to before a heading (between headings) puts it into the heading just before, and that is reported at the bottom right.
    // Other nodes (a distant rule and the items after it) are not dragged along
    const DRAG = "# 見た目\n\n## 並べる物\n\n1. 一番目\n\n## ドラッグ\n\n---\n\n- 動かすノード\n\n---\n\n- 落とす先のノード\n  - aaaa\n";
    await load(DRAG);
    const before = { head: await need("ドラッグ"), a: await need("動かすノード"), b: await need("落とす先のノード"), lines: await rules() };
    assert.ok(before.lines.every((r) => r.x > before.head.x + 20), JSON.stringify(before));
    await page.waitForTimeout(5200);
    await page.mouse.move(before.lines[0].x + 30, before.lines[0].y + 7);
    await page.mouse.down();
    await page.mouse.move(before.lines[0].x + 40, before.lines[0].y + 19, { steps: 3 });
    await page.mouse.move(before.head.x + before.head.w * 0.25, before.head.y + 3, { steps: 8 });
    await page.mouse.up();
    await settle();
    assert.equal(await text(), DRAG.replace("## ドラッグ\n\n---\n\n", "---\n\n## ドラッグ\n\n"));
    const after = { head: await need("ドラッグ"), a: await need("動かすノード"), b: await need("落とす先のノード"), lines: (await rules()).sort((p, q) => p.y - q.y) };
    // The moved rule is inside '並べる物' (below, in the same column as '一番目'), and the remaining rules and items stay children of 'ドラッグ'
    const item = await need("一番目");
    assert.ok(Math.abs(after.lines[0].x - item.x) < 1.5 && after.lines[0].y > item.y && after.lines[0].y < after.head.y, JSON.stringify([after, item]));
    for (const kept of [after.a, after.lines[1], after.b]) assert.ok(kept.x > after.head.x + 20 && kept.y > after.lines[0].y, JSON.stringify(after));
    assert.ok((await need("aaaa")).x > after.b.x + 20);
    assert.deepEqual(await shownMessages(), ["区切り線を、すぐ前の見出しの中に置きました。"]);
    await key("Control+z");
    assert.equal(await text(), DRAG);
    await load(NOTE);

    // While presenting, rules look the same
    await page.evaluate(() => window.h.view.setPresenting(true));
    await page.waitForTimeout(700);
    assert.deepEqual((await rules()).map((r) => r.line), [`1px 2px, 3px ${faint}`, `1px 2px, 3px ${faint}`]);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await page.waitForTimeout(500);
    assert.equal(await text(), NOTE);
  });

  await step("Kind messages: when a kind changes to fit the place, it shows at the bottom right. If nothing changes, nothing shows", async () => {
    const NOTE = "# 章\n\n## 節\n\n- 親\n- 兄弟\n\n# 終わり\n\n文\n";
    await load(NOTE);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    // Dropping text as a child of an item makes it a bullet
    await drag("文", "親", "right");
    await settle();
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n  - 文\n- 兄弟\n\n# 終わり\n");
    assert.deepEqual(await shownMessages(), ["置いた場所に合わせて、文をバレットに変えました。"]);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    // Nothing shows on undo
    await key("Control+z");
    assert.equal(await text(), NOTE);
    assert.deepEqual(await shownMessages(), []);
    // Dropping a heading as a child of an item makes it a bullet
    await drag("終わり", "兄弟", "right");
    await settle();
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n- 兄弟\n  - 終わり\n    文\n");
    assert.deepEqual(await shownMessages(), ["置いた場所に合わせて、見出しをバレットに変えました。"]);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    // A move that does not change the kind shows nothing
    await load(NOTE);
    await drag("兄弟", "親", "right");
    await settle();
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n  - 兄弟\n\n# 終わり\n\n文\n");
    assert.deepEqual(await shownMessages(), []);
    // Cutting a heading and pasting it on an item makes it a bullet, and shows the same message as a move
    const clearToasts = () => page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    await load(NOTE);
    await select("終わり");
    await key("Control+x");
    assert.deepEqual(await shownMessages(), []);
    await select("親");
    await key("Control+v");
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n  - 終わり\n    文\n- 兄弟\n");
    assert.deepEqual(await shownMessages(), ["置いた場所に合わせて、見出しをバレットに変えました。"]);
    await clearToasts();
    // Copy and paste is the same
    await load(NOTE);
    await select("終わり");
    await key("Control+c");
    await select("兄弟");
    await key("Control+v");
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n- 兄弟\n  - 終わり\n    文\n\n# 終わり\n\n文\n");
    assert.deepEqual(await shownMessages(), ["置いた場所に合わせて、見出しをバレットに変えました。"]);
    await clearToasts();
    // A paste that keeps the kind shows nothing
    await load(NOTE);
    await select("兄弟");
    await key("Control+x");
    await select("親");
    await key("Control+v");
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n  - 兄弟\n\n# 終わり\n\n文\n");
    assert.deepEqual(await shownMessages(), []);
  });

  /** The zoom before entering the presentation, and the point on the map seen at the pane's center. */
  let entered = null;
  const centerPoint = () =>
    page.evaluate(() => {
      const view = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const m = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform);
      return { scale: m.a, x: (view.width / 2 - m.e) / m.a, y: (view.height / 2 - m.f) / m.a };
    });
  const PRESENT = "# 章\n\n- [ ] やること\n- [[関連ノート]] を見る\n- https://example.com/p を開く\n- 親\n  - 子\n- 図 ![[構成図.png]]\n- 図 2 ![[wide.jpg]]\n";
  const presenting = () =>
    page.evaluate(() => ({
      view: window.h.view.isPresenting,
      root: document.querySelector(".mind-sweeper-root").classList.contains("is-presenting"),
      icon: document.querySelector('.mock-action[data-action="present"]').dataset.icon,
      label: document.querySelector('.mock-action[data-action="present"]').getAttribute("aria-label"),
    }));

  await step("Fit: a very small map stops at 250%. When the pane's size changes, what was at the center stays at the center", async () => {
    await load(PRESENT);
    await action("maximize").click();
    await settle();
    const small = await fitInfo();
    assertFitted(small, "小さなマップ");
    assert.ok(Math.abs(small.scale - 2.5) < 0.001, "倍率の上限で止まる: " + small.scale);
    // Shrink a little, pan, then make the pane smaller. Neither the center point nor the zoom changes
    await page.mouse.move(700, 500);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 300);
    await page.keyboard.up("Control");
    await page.mouse.wheel(60, -40);
    await settle();
    const before = await centerPoint();
    const same = (a, b) => Math.abs(a.scale - b.scale) < 0.001 && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
    const size = page.viewportSize();
    await page.setViewportSize({ width: size.width - 360, height: size.height - 140 });
    await settle();
    const narrow = await centerPoint();
    assert.ok(same(before, narrow), "縮めたあと: " + JSON.stringify([before, narrow]));
    await page.setViewportSize({ width: size.width + 120, height: size.height });
    await settle();
    const wide = await centerPoint();
    assert.ok(same(before, wide), "広げたあと: " + JSON.stringify([before, wide]));
    await page.setViewportSize(size);
    await settle();
    assert.ok(same(before, await centerPoint()));
  });

  await step("The header while presenting: the note name and buttons get larger. They return on leaving", async () => {
    const header = () =>
      page.evaluate(() => {
        const head = document.querySelector(".view-header");
        const button = document.querySelector(".view-actions .clickable-icon");
        return {
          // The stand-in header adds padding outside its height. Check the height that was set (the CSS value)
          height: getComputedStyle(head).height,
          title: getComputedStyle(head.querySelector(".view-header-title")).fontSize,
          icon: getComputedStyle(button).getPropertyValue("--icon-size").trim(),
          pad: getComputedStyle(button).paddingTop,
        };
      });
    await load(PRESENT);
    const before = await header();
    assert.equal(before.title, "13px");
    assert.notEqual(before.height, "56px");
    await action("play").click();
    await settle();
    assert.deepEqual(await header(), { height: "56px", title: "20px", icon: "28px", pad: "8px" });
    await page.screenshot({ path: path.join(shots, "24b-presentation-header.png") });
    await key("Escape");
    await settle();
    assert.deepEqual(await header(), before);
  });

  await step("The mouse back and forward buttons: they change neither view, selection nor editing, and the default is not blocked. While presenting they are blocked", async () => {
    /** Presses a mouse button on the background (3 is back, 4 is forward), moves and releases. */
    const press = (button) =>
      page.evaluate((b) => {
        const root = document.querySelector(".mind-sweeper-root");
        const r = root.getBoundingClientRect();
        const init = { bubbles: true, cancelable: true, button: b, buttons: b === 3 ? 8 : 16, pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: r.right - 60, clientY: r.bottom - 60 };
        const down = new PointerEvent("pointerdown", init);
        root.dispatchEvent(down);
        const panning = root.classList.contains("is-panning");
        root.dispatchEvent(new PointerEvent("pointermove", { ...init, button: -1, clientX: init.clientX - 120, clientY: init.clientY - 80 }));
        root.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0, clientX: init.clientX - 120, clientY: init.clientY - 80 }));
        return { prevented: down.defaultPrevented, panning };
      }, button);
    await select("親");
    const view = await pan();
    for (const button of [3, 4]) {
      assert.deepEqual(await press(button), { prevented: false, panning: false }, "ボタン " + button);
      assert.deepEqual(await pan(), view);
      assert.equal(await selected(), "親");
    }
    // The middle button pans the view as before
    const root = await page.evaluate(() => {
      const r = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return { x: r.right - 60, y: r.bottom - 60 };
    });
    await page.mouse.move(root.x, root.y);
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(root.x - 120, root.y - 80, { steps: 4 });
    await page.mouse.up({ button: "middle" });
    await settle();
    const moved = await pan();
    assert.ok(Math.abs(moved.x - (view.x - 120)) < 2 && Math.abs(moved.y - (view.y - 80)) < 2, JSON.stringify({ view, moved }));
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(root.x, root.y, { steps: 4 });
    await page.mouse.up({ button: "middle" });
    await settle();
    // Pressed while editing, the input stays as it is (neither committed nor cancelled)
    await key("F2");
    await page.keyboard.type("?");
    assert.deepEqual(await press(3), { prevented: false, panning: false });
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- 親?");
    await key("Escape");
    assert.equal(await editing(), 0);
    // While presenting they are blocked. The view does not move either
    await action("play").click();
    await settle();
    const shown = await pan();
    for (const button of [3, 4]) {
      assert.deepEqual(await press(button), { prevented: true, panning: false }, "プレゼン中のボタン " + button);
      assert.deepEqual(await pan(), shown);
    }
    assert.equal((await presenting()).view, true);
    await key("Escape");
    await settle();
    assert.equal((await presenting()).view, false);
    // Select another node so that the next scene can select '親' by clicking, and wait until the view state is remembered
    await click("子");
    await page.waitForTimeout(800);
  });

  await step("Presentation: ▶ enters and the icon changes to pause. The surroundings are hidden and the pane grows, with 5 header buttons. The panel is not shown", async () => {
    await load(PRESENT);
    // Set up a sidebar and a second, split pane
    await page.evaluate(() => {
      const leaf = document.querySelector(".workspace-leaf-content");
      const app = document.createElement("div");
      app.className = "mock-app";
      app.style.cssText = "flex:1;display:flex;min-height:0";
      const side = document.createElement("div");
      side.className = "mock-side";
      side.style.cssText = "width:240px;flex:none";
      const split = document.createElement("div");
      split.className = "mock-split";
      split.style.cssText = "flex:1;display:flex;min-width:0";
      const other = document.createElement("div");
      other.className = "mock-other";
      other.style.cssText = "flex:1";
      document.body.insertBefore(app, leaf);
      app.append(side, split);
      split.append(leaf, other);
    });
    await page.waitForTimeout(200);
    await action("maximize").click();
    await settle();
    const width = () => page.evaluate(() => document.querySelector(".mind-sweeper-root").getBoundingClientRect().width);
    const before = await width();
    assert.ok(before < 700, String(before));
    assert.equal((await presenting()).icon, "play");
    // The view before entering: shrink a little and pan
    await page.mouse.move(300, 500);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 200);
    await page.keyboard.up("Control");
    await page.mouse.wheel(30, 40);
    await page.waitForTimeout(600);
    // Entering while editing commits first
    await select("親");
    await key("F2");
    await page.keyboard.type("!");
    await settle();
    entered = await centerPoint();
    await action("play").click();
    await settle();
    assert.equal(await editing(), 0);
    assert.equal(await text(), PRESENT.replace("- 親\n", "- 親!\n"));
    assert.deepEqual(await presenting(), { view: true, root: true, icon: "pause", label: "プレゼンモードを終了" });
    assert.equal(await width(), 1400);
    // On entering, everything is fitted to the enlarged pane
    const shown = await fitInfo();
    assertFitted(shown, "プレゼンに入る");
    // The zoom display stays while presenting and shows the fitted zoom
    assert.deepEqual(
      await page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-zoom");
        return [getComputedStyle(el).display !== "none", el.textContent];
      }),
      [true, Math.round(shown.scale * 100) + "%"],
    );
    assert.ok(shown.scale > entered.scale * 1.2, JSON.stringify([entered, shown.scale]));
    const look = await page.evaluate(() => ({
      side: getComputedStyle(document.querySelector(".mock-side")).display,
      other: getComputedStyle(document.querySelector(".mock-other")).display,
      actions: [...document.querySelectorAll(".view-actions .mock-action")].filter((b) => getComputedStyle(b).display !== "none").map((b) => b.dataset.icon),
      palette: getComputedStyle(document.querySelector(".mind-sweeper-palette")).display,
    }));
    assert.deepEqual(look, { side: "none", other: "none", actions: ["search", "pause", "chevrons-up-down", "chevrons-down-up", "maximize"], palette: "none" });
    await page.screenshot({ path: path.join(shots, "24-presentation.png") });
  });

  await step("Presentation: editing cannot start. Add, remove, move, marks, checkbox, copy, paste and the menu do not work", async () => {
    const NOW = await text();
    const saved = await saves();
    const noticed = await messages();
    const menus = await page.evaluate(() => window.h.log.menus.length);
    await select("親!");
    for (const k of ["F2", "Enter", "Shift+Enter", "Alt+Enter", "Tab", "Insert", "Delete", "Control+b", "Control+i", "Control+l", "Control+z", "Control+y", "Control+ArrowUp", "Control+ArrowLeft", "Shift+ArrowDown", "ContextMenu", "Shift+F10"]) {
      await key(k);
    }
    await page.keyboard.type("a");
    await page.waitForTimeout(250);
    assert.equal(await editing(), 0);
    assert.equal(await page.locator(".mind-sweeper-field").count(), 0);
    assert.equal(await selected(), "親!");
    assert.equal(await page.locator(".mind-sweeper-node.is-picked").count(), 0);
    // A click on a selected node without children does not start editing either
    await select("子");
    const child = await need("子");
    await page.mouse.click(child.x + child.w / 2, child.y + child.h / 2);
    await settle();
    assert.equal(await editing(), 0);
    // A click with Shift or Ctrl is an ordinary click (no multiple selection)
    const parent = await need("親!");
    await page.mouse.click(parent.x + parent.w / 2, parent.y + parent.h / 2, { modifiers: ["Control"] });
    await settle();
    assert.equal(await selected(), "親!");
    assert.equal(await page.locator(".mind-sweeper-node.is-picked").count(), 0);
    // The checkbox
    await page.locator('.mind-sweeper-node:has-text("やること") .mind-sweeper-check').click();
    await settle();
    // Right-click
    await page.mouse.click(parent.x + 20, parent.y + parent.h / 2, { button: "right" });
    await settle();
    assert.equal(await page.evaluate(() => window.h.log.menus.length), menus);
    // Copy, cut, paste
    await page.evaluate(() => navigator.clipboard.writeText("- 貼る物"));
    await select("親!");
    await key("Control+c");
    await key("Control+x");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "- 貼る物");
    await key("Control+v");
    await settle();
    // Dragging a node pans the map
    const from = await need("子");
    const to = await need("やること");
    const moved = await pan();
    await page.mouse.move(from.x + from.w / 2, from.y + from.h / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.w / 2 + 20, from.y - 10, { steps: 3 });
    assert.equal(await page.locator(".mind-sweeper-ghost").count(), 0);
    await page.mouse.move(to.x + to.w - 4, to.y + to.h / 2, { steps: 5 });
    await page.mouse.up();
    await settle();
    const after = await pan();
    assert.ok(Math.abs(after.x - moved.x - (to.x + to.w - 4 - from.x - from.w / 2)) < 2, JSON.stringify([moved, after]));
    assert.equal(await text(), NOW);
    assert.equal(await saves(), saved);
    assert.equal(await messages(), noticed);
  });

  await step("Presentation: links do not open. Folding, moving, zoom, search and the viewer work. Esc closes search and the viewer first, and ends last", async () => {
    const NOW = await text();
    const saved = await saves();
    const opened = await page.evaluate(() => window.h.log.opened.length);
    await action("maximize").click();
    await settle();
    // Clicks on internal links and outside addresses count as clicks on the node
    let popups = 0;
    page.on("popup", () => popups++);
    for (const [href, title] of [["関連ノート", "関連ノート を見る"], ["https://example.com/p", "https://example.com/p を開く"]]) {
      const r = await page.evaluate((h) => {
        const a = [...document.querySelectorAll(".mind-sweeper-node a")].find((x) => (x.getAttribute("data-href") ?? x.getAttribute("href")) === h);
        const b = a.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }, href);
      await page.mouse.click(r.x, r.y);
      await page.mouse.click(r.x, r.y, { modifiers: ["Control"] });
      await page.mouse.click(r.x, r.y, { button: "middle" });
      await settle();
      assert.equal(await selected(), title);
    }
    assert.equal(await page.evaluate(() => window.h.log.opened.length), opened);
    assert.equal(popups, 0);
    assert.equal(page.url().startsWith("file:"), true);
    // Folding: Space, Backspace, →, a click on the selected node, the dot at the right end
    await select("親!");
    await key("Space");
    assert.equal(await box("子"), null);
    await key("ArrowRight");
    assert.ok(await box("子"));
    await key("ArrowRight");
    assert.equal(await selected(), "子");
    await key("Backspace");
    assert.equal(await selected(), "親!");
    await key("Backspace");
    assert.equal(await box("子"), null);
    const parent = await need("親!");
    await page.mouse.click(parent.x + parent.w / 2, parent.y + parent.h / 2);
    await settle();
    assert.ok(await box("子"));
    // Collapse all and expand all
    await action("chevrons-down-up").click();
    await settle();
    assert.equal(await box("やること"), null);
    await action("chevrons-up-down").click();
    await settle();
    assert.ok(await box("子"));
    // Arrows, Home, End
    await select("やること");
    await key("ArrowDown");
    assert.equal(await selected(), "関連ノート を見る");
    await key("End");
    assert.equal(await selected(), "図 2");
    await key("Control+Home");
    assert.equal(await selected(), "検討メモ");
    // Zoom
    // 'Expand all' has just fitted the map, which may be at the upper limit, so zoom out first
    const zoom = await scale();
    await page.mouse.move(700, 600);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 400);
    const smaller = await scale();
    assert.ok(smaller < zoom, "縮小: " + JSON.stringify([zoom, smaller]));
    await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
    assert.ok((await scale()) > smaller);
    // Search. Esc closes only the search bar
    await key("Control+f");
    assert.equal(await searchOpen(), true);
    await page.keyboard.type("子");
    await settle();
    assert.equal(await selected(), "子");
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.equal((await presenting()).view, true);
    // The viewer. Previous and next work too. Esc closes only the viewer
    const [t] = await thumbs("図");
    await page.mouse.click(t.x, t.y);
    await settle();
    assert.equal((await viewer()).count, "1 / 2");
    await key("ArrowRight");
    assert.equal((await viewer()).count, "2 / 2");
    await key("Escape");
    assert.equal(await viewer(), null);
    assert.equal((await presenting()).view, true);
    // The file has not changed
    assert.equal(await text(), NOW);
    assert.equal(await saves(), saved);
    // Esc ends it. The surroundings and the panel come back
    const zoomed = await scale();
    const chosen = await selected();
    assert.ok(Math.abs(zoomed - entered.scale) > 0.05, "プレゼン中の倍率は、入る前と違う: " + JSON.stringify([entered, zoomed]));
    const mid = await centerPoint();
    await key("Escape");
    await settle();
    assert.deepEqual(await presenting(), { view: false, root: false, icon: "play", label: "プレゼンモードを開始" });
    const look = await page.evaluate(() => ({
      side: getComputedStyle(document.querySelector(".mock-side")).display,
      other: getComputedStyle(document.querySelector(".mock-other")).display,
      actions: [...document.querySelectorAll(".view-actions .mock-action")].filter((b) => getComputedStyle(b).display !== "none").length,
      palette: getComputedStyle(document.querySelector(".mind-sweeper-palette")).display,
      path: document.querySelectorAll(".mind-sweeper-present-path, .mind-sweeper-present-target").length,
    }));
    assert.deepEqual(look, { side: "block", other: "block", actions: 7, palette: "block", path: 0 });
    // On leaving, everything is fitted to the shrunken pane (the zoom and position from the presentation are not kept). The selection does not change
    await page.waitForTimeout(400);
    const back = await fitInfo();
    assertFitted(back, "プレゼンを終える");
    assert.ok(Math.abs(back.scale - zoomed) > 0.01, JSON.stringify([zoomed, back.scale, mid]));
    assert.equal(await selected(), chosen);
    // After it ends, editing works
    await select("子");
    await key("F2");
    assert.equal(await editing(), 1);
    await key("Escape");
    // The command toggles it too. The pause button ends it too
    await page.evaluate(() => window.h.plugin.commands.find((c) => c.id === "toggle-presentation").checkCallback(false));
    await settle();
    assert.equal((await presenting()).view, true);
    await action("pause").click();
    await settle();
    assert.equal((await presenting()).view, false);
    // Where the window cannot be controlled (up to here), it does not go fullscreen and does not throw.
    // Where it can, it goes fullscreen on entering and restores on leaving. The window buttons are hidden
    await page.evaluate(() => {
      const bar = document.createElement("div");
      bar.className = "titlebar";
      bar.innerHTML = '<div class="titlebar-button-container mod-right" style="position:fixed;top:0;right:0;width:120px;height:20px"></div>';
      document.body.prepend(bar);
      window.electronWindow = {
        full: false,
        calls: [],
        isFullScreen() { return this.full; },
        setFullScreen(on) { this.calls.push(on); this.full = on; },
      };
    });
    const win = () =>
      page.evaluate(() => ({
        calls: window.electronWindow.calls.slice(),
        full: window.electronWindow.full,
        body: document.body.classList.contains("mind-sweeper-presenting"),
        buttons: getComputedStyle(document.querySelector(".titlebar-button-container")).display,
      }));
    assert.deepEqual(await win(), { calls: [], full: false, body: false, buttons: "block" });
    await action("play").click();
    await settle();
    assert.deepEqual(await win(), { calls: [true], full: true, body: true, buttons: "none" });
    await key("Escape");
    assert.equal((await presenting()).view, false);
    assert.deepEqual(await win(), { calls: [true, false], full: false, body: false, buttons: "block" });
    // If it was fullscreen before entering, it is left alone and stays fullscreen after
    await page.evaluate(() => { window.electronWindow.full = true; window.electronWindow.calls = []; });
    await action("play").click();
    await settle();
    assert.deepEqual(await win(), { calls: [], full: true, body: true, buttons: "none" });
    await action("pause").click();
    await settle();
    assert.deepEqual(await win(), { calls: [], full: true, body: false, buttons: "block" });
    // Leaving fullscreen some other way during the presentation does not end the presentation
    await page.evaluate(() => { window.electronWindow.full = false; window.electronWindow.calls = []; });
    await action("play").click();
    await settle();
    await page.evaluate(() => (window.electronWindow.full = false));
    await settle();
    assert.equal((await presenting()).view, true);
    await action("pause").click();
    await settle();
    // Closing the view ends it. Fullscreen is restored too
    await page.evaluate(() => { window.electronWindow.full = false; window.electronWindow.calls = []; });
    await action("play").click();
    await settle();
    await page.evaluate(() => window.h.view.onClose());
    assert.equal(await page.evaluate(() => document.querySelectorAll(".mind-sweeper-present-path, .mind-sweeper-present-target").length), 0);
    assert.deepEqual(await win(), { calls: [true, false], full: false, body: false, buttons: "block" });
  });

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

  await open("?lang=en");
  await step("Switches to the English strings", async () => {
    const b = await need("キーボード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    const items = await page.evaluate(() => window.h.log.menus.at(-1).items.map((i) => i.title));
    assert.deepEqual(items, ["Add child node", "Add sibling node", "Edit", "Fold", "Cut", "Copy", "Paste", "Bold", "Italic", "Highlight", "Export branch (PNG)", "Export branch (PDF)", "Delete"]);
  });

  // ---- Fingers (touch). These use pages of their own with a touch screen; fingers are sent through the browser's debugging protocol.
  // `device` is what Obsidian's mobile app reports: "phone", "tablet", or "" for desktop (a PC with a touch screen)
  const withTouch = async (width, height, device, fn) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const tp = await context.newPage();
    tp.on("pageerror", (e) => errors.push(String(e)));
    tp.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const cdp = await context.newCDPSession(tp);
    await tp.goto(url + (device ? "?device=" + device : ""));
    await tp.waitForFunction(() => window.h && !document.querySelector(".mind-sweeper-root.is-loading"));
    await tp.waitForTimeout(300);
    const t = {
      page: tp,
      /** Puts the fingers at these points (the first point is the first finger). An empty list lifts them all. */
      /** at: when it happened (seconds, like Date.now() / 1000), where the speed of the fingers matters. Without it, now. */
      fingers: (type, points, at) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })), ...(at ? { timestamp: at } : {}) }),
      /** A pen (what an Apple Pencil is to the page): "mousePressed", "mouseMoved" or "mouseReleased" at a point. */
      pen: (type, x, y) =>
        cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "pen" }),
      wait: (ms = 300) => tp.waitForTimeout(ms),
      state: () =>
        tp.evaluate(() => {
          const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/.exec(document.querySelector(".mind-sweeper-world").style.transform);
          const rect = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
          return {
            tx: Number(m[1]), ty: Number(m[2]), scale: Number(m[3]), left: rect.left, top: rect.top, width: rect.width, height: rect.height,
            selected: [...document.querySelectorAll(".mind-sweeper-node.is-selected")].map((n) => n.children[3].textContent.trim().split("\n")[0]),
            editing: !!document.querySelector(".mind-sweeper-node.is-editing"),
            nodes: document.querySelectorAll(".mind-sweeper-node").length,
            ghost: !!document.querySelector(".mind-sweeper-ghost"),
            panelClosed: document.querySelector(".mind-sweeper-palette").classList.contains("is-closed"),
            text: window.h.text(),
          };
        }),
      box: (title) =>
        tp.evaluate((title) => {
          const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === title);
          const r = el.getBoundingClientRect();
          const fold = el.querySelector(".mind-sweeper-fold").getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height, fold: { x: fold.x, y: fold.y, w: fold.width, h: fold.height } };
        }, title),
      /**
       * A point on the background (not on a node, the panel or the search bar) near the bottom left. Nothing that is pressed is
       * within 48px to its left either: Chromium moves a finger that lands near a button onto it (the undo and redo buttons are there).
       */
      background: async () => {
        const at = await tp.evaluate(() => {
          const root = document.querySelector(".mind-sweeper-root");
          const rect = root.getBoundingClientRect();
          const free = (x, y) => document.elementFromPoint(x, y) === root;
          for (let y = rect.bottom - 30; y > rect.top; y -= 20) {
            for (let x = rect.left + 40; x < rect.right - 40; x += 20) {
              if (free(x, y) && free(x + 100, y) && free(x - 48, y)) return [x, y];
            }
          }
          return null;
        });
        assert.ok(at, "no free place on the background");
        return at;
      },
    };
    t.tap = async (x, y) => {
      await t.fingers("touchStart", [[x, y]]);
      await t.fingers("touchEnd", []);
      await t.wait();
    };
    t.tapNode = async (title) => {
      const b = await t.box(title);
      await t.tap(b.x + Math.min(20, b.w / 2), b.y + b.h / 2);
    };
    try {
      await fn(t);
    } finally {
      await context.close();
    }
  };
  /** Moves two fingers in steps from one pair of points to another. */
  const slide = async (t, from, to, steps = 8) => {
    for (let i = 1; i <= steps; i++) {
      await t.fingers("touchMove", from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / steps, y + ((to[n][1] - y) * i) / steps]));
      await t.wait(16);
    }
    // The fingers stop before they are lifted, so nothing is carried on (momentum has its own steps below)
    await t.wait(120);
  };

  await step("Fingers: a tap selects and a drag on the background pans. Two fingers zoom around the point between them, stop at the limit, and pan together", async () => {
    await withTouch(1000, 700, "", async (t) => {
      await t.tapNode("目的");
      assert.deepEqual((await t.state()).selected, ["目的"]);
      const [x, y] = await t.background();
      let before = await t.state();
      await t.fingers("touchStart", [[x, y]]);
      await slide(t, [[x, y]], [[x + 60, y - 40]]);
      await t.fingers("touchEnd", []);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 60) < 1 && Math.abs(after.ty - before.ty + 40) < 1, "one finger pans");
      assert.equal(after.scale, before.scale);

      // Pinch out to twice the distance: twice the zoom, and the point of the map between the fingers stays there
      const [bx, by] = await t.background();
      before = await t.state();
      assert.ok(before.scale <= 1);
      const mid = { x: bx + 50, y: by };
      const mapPoint = (s) => [(mid.x - s.left - s.tx) / s.scale, (mid.y - s.top - s.ty) / s.scale];
      await t.fingers("touchStart", [[bx + 25, by], [bx + 75, by]]);
      await slide(t, [[bx + 25, by], [bx + 75, by]], [[bx, by], [bx + 100, by]]);
      after = await t.state();
      assert.ok(Math.abs(after.scale - before.scale * 2) < 0.01, `zoom ${before.scale} → ${after.scale}`);
      const [p0, p1] = [mapPoint(before), mapPoint(after)];
      assert.ok(Math.abs(p0[0] - p1[0]) < 1 && Math.abs(p0[1] - p1[1]) < 1, "the point between the fingers stays");
      assert.deepEqual(after.selected, ["目的"]);
      // Moving both fingers together pans and does not zoom
      await slide(t, [[bx, by], [bx + 100, by]], [[bx + 80, by - 30], [bx + 180, by - 30]]);
      const moved = await t.state();
      assert.ok(Math.abs(moved.tx - after.tx - 80) < 1 && Math.abs(moved.ty - after.ty + 30) < 1, "two fingers pan");
      assert.ok(Math.abs(moved.scale - after.scale) < 0.001);
      // Further apart: the zoom stops at 250%
      await slide(t, [[bx + 80, by - 30], [bx + 180, by - 30]], [[bx - 20, by - 30], [bx + 380, by - 30]]);
      assert.equal((await t.state()).scale, 2.5);
      await t.fingers("touchEnd", []);
      assert.equal(await t.page.evaluate(() => window.h.text()), before.text);
    });
  });

  await step("Fingers: the second finger undoes what the first one started (selection, long press, drag). The finger that stays after a pinch does nothing", async () => {
    await withTouch(1000, 700, "", async (t) => {
      const start = await t.state();
      assert.deepEqual(start.selected, ["検討メモ"]);
      const node = await t.box("目的");
      const first = [node.x + 15, node.y + node.h / 2];
      const [bx, by] = await t.background();
      // The first finger is on a node (which selects it), the second lands on the background
      await t.fingers("touchStart", [first]);
      await t.wait(100);
      assert.deepEqual((await t.state()).selected, ["目的"]);
      await t.fingers("touchStart", [first, [bx, by]]);
      await slide(t, [first, [bx, by]], [first, [bx + 120, by]]);
      let now = await t.state();
      assert.notEqual(now.scale, start.scale);
      assert.deepEqual(now.selected, ["検討メモ"], "the selection is back");
      // Past the long-press time: editing does not start
      await t.wait(700);
      now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.nodes, start.nodes, "nothing folded");
      // One finger is lifted; the one that stays neither pans nor selects
      await t.fingers("touchEnd", [first]);
      await slide(t, [first], [[first[0] + 50, first[1] + 20]]);
      const stayed = await t.state();
      assert.equal(stayed.tx, now.tx);
      assert.equal(stayed.ty, now.ty);
      assert.deepEqual(stayed.selected, ["検討メモ"]);
      await t.fingers("touchEnd", []);
      await t.wait();
      assert.equal((await t.state()).text, start.text);
      // Once all fingers are lifted, a tap works again
      await t.tapNode("今後");
      assert.deepEqual((await t.state()).selected, ["今後"]);

      // A node being dragged: the second finger drops the drag, and the node does not move
      const drag = await t.box("自動で開く設定");
      const from = [drag.x + 15, drag.y + drag.h / 2];
      await t.fingers("touchStart", [from]);
      await slide(t, [from], [[from[0] + 10, from[1] - 60]]);
      assert.equal((await t.state()).ghost, true);
      const [cx, cy] = await t.background();
      await t.fingers("touchStart", [[from[0] + 10, from[1] - 60], [cx, cy]]);
      await t.wait(50);
      assert.equal((await t.state()).ghost, false);
      await t.fingers("touchEnd", []);
      await t.wait();
      const end = await t.state();
      assert.equal(end.text, start.text);
      assert.deepEqual(end.selected, ["今後"]);
    });
  });

  await step("Fingers: a pinch works during a presentation", async () => {
    await withTouch(1000, 700, "", async (t) => {
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      await t.wait(1800);
      const before = await t.state();
      const [bx, by] = await t.background();
      await t.fingers("touchStart", [[bx + 30, by], [bx + 70, by]]);
      await slide(t, [[bx + 30, by], [bx + 70, by]], [[bx + 20, by], [bx + 80, by]]);
      await t.fingers("touchEnd", []);
      const after = await t.state();
      assert.ok(Math.abs(after.scale - Math.min(2.5, before.scale * 1.5)) < 0.01, `zoom ${before.scale} → ${after.scale}`);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
  });

  await step("Phone: a note opened for the first time is not shrunk below 100% (the root is at the middle of the left edge). Fit to view still fits everything", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const s = await t.state();
      assert.equal(s.scale, 1);
      const root = await t.box("検討メモ");
      assert.ok(Math.abs(root.x - s.left - 32) < 2, `root at the left edge: ${root.x - s.left}`);
      assert.ok(Math.abs(root.y + root.h / 2 - s.top - s.height / 2) < 2, "root at the middle");
      await t.page.evaluate(() => window.h.view.canvas.fit());
      await t.wait();
      const fitted = await t.state();
      assert.ok(fitted.scale < 1);
      const far = await t.box("Shift+Enter: 上に足す");
      assert.ok(far.x + far.w <= fitted.left + fitted.width, "the whole map is inside");
    });
    // On desktop a narrow pane still shrinks to 50%
    await withTouch(390, 844, "", async (t) => assert.equal((await t.state()).scale, 0.5));
  });

  await step("Phone: the panel starts collapsed, collapses after one choice and after a press outside, and leaves the remembered state alone. On a tablet it stays open", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const remembered = () => t.page.evaluate(() => window.h.plugin.data.paletteOpen);
      const toggle = async () => {
        const r = await t.page.evaluate(() => {
          const b = document.querySelector(".mind-sweeper-palette-toggle").getBoundingClientRect();
          return [b.x + b.width / 2, b.y + b.height / 2];
        });
        await t.tap(r[0], r[1]);
      };
      assert.equal(await remembered(), true);
      assert.equal((await t.state()).panelClosed, true);
      await t.tapNode("目的");
      await toggle();
      assert.equal((await t.state()).panelClosed, false);
      // The buttons are large enough for a finger
      const sizes = await t.page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-palette-button")].map((b) => b.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
      assert.ok(sizes.length > 18 && sizes.every((size) => size >= 44), "44px buttons: " + sizes.join(","));
      const bulb = await t.page.evaluate(() => {
        const b = document.querySelector('.mind-sweeper-palette-button[data-icon="idea"]').getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      });
      await t.tap(bulb[0], bulb[1]);
      let s = await t.state();
      assert.ok(s.text.includes("# 💡 目的"), "the icon is set");
      assert.equal(s.panelClosed, true, "collapsed after the choice");
      // Open again and tap another node: it is selected and the panel collapses
      await toggle();
      assert.equal((await t.state()).panelClosed, false);
      await t.tapNode("仕様");
      s = await t.state();
      assert.deepEqual(s.selected, ["仕様"]);
      assert.equal(s.panelClosed, true);
      // Opening and collapsing with the button does not change what is remembered
      await toggle();
      await toggle();
      assert.equal((await t.state()).panelClosed, true);
      assert.equal(await remembered(), true);
    });
    await withTouch(820, 1180, "tablet", async (t) => {
      assert.equal((await t.state()).panelClosed, false);
      await t.tapNode("目的");
      const bulb = await t.page.evaluate(() => {
        const b = document.querySelector('.mind-sweeper-palette-button[data-icon="idea"]').getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2, b.width];
      });
      assert.ok(bulb[2] >= 44);
      await t.tap(bulb[0], bulb[1]);
      const s = await t.state();
      assert.ok(s.text.includes("# 💡 目的"));
      assert.equal(s.panelClosed, false);
    });
  });

  await step("Phone: a press near the fold dot folds. On desktop the same place is outside the dot and the sizes are as before", async () => {
    // 12px to the right of the dot's center (the dot's own area ends 9px from the center).
    // Pressed with the mouse: the browser moves a finger that lands near something pressable onto it, which would hide the size of the area
    const beside = (b) => [b.fold.x + 7 + 12, b.fold.y + b.fold.h / 2];
    const press = async (t, x, y) => {
      await t.page.mouse.click(x, y);
      await t.wait();
    };
    await withTouch(390, 844, "phone", async (t) => {
      const before = await t.state();
      const [x, y] = beside(await t.box("目的"));
      await press(t, x, y);
      const after = await t.state();
      assert.deepEqual(after.selected, ["目的"]);
      assert.ok(after.nodes < before.nodes, "folded");
      // The dot itself looks the same: its area grew through a transparent box around it
      const area = await t.page.evaluate(() => {
        const fold = [...document.querySelectorAll(".mind-sweeper-node.has-children .mind-sweeper-fold")][0];
        const box = fold.getBoundingClientRect();
        const extra = getComputedStyle(fold, "::after");
        return [box.width, box.height, parseFloat(extra.width), parseFloat(extra.height)];
      });
      assert.deepEqual(area.slice(0, 2), [16, 15]);
      assert.ok(area[2] >= 32 && area[3] >= 32, "area: " + area.join(","));
    });
    await withTouch(1000, 700, "", async (t) => {
      const before = await t.state();
      const [x, y] = beside(await t.box("目的"));
      await press(t, x, y);
      const after = await t.state();
      assert.equal(after.nodes, before.nodes, "not folded");
      const size = await t.page.evaluate(() => document.querySelector('.mind-sweeper-palette-button[data-icon="idea"]').getBoundingClientRect().width);
      assert.equal(size, 28);
    });
  });

  /** Puts two fingers on the map 40px apart, moves both sideways by dx in about `ms`, and lifts them. */
  const twoFingerMove = async (t, dx, ms) => {
    // Moving right, they start at the free point (clear of the undo and redo buttons at the bottom left)
    const [bx, by] = await t.background();
    const { left, width } = await t.state();
    const x = dx > 0 ? bx : left + width - 100;
    const from = [[x, by], [x + 40, by]];
    const steps = Math.max(4, Math.round(ms / 100));
    await t.fingers("touchStart", from);
    for (let i = 1; i <= steps; i++) {
      await t.fingers("touchMove", from.map(([fx, fy]) => [fx + (dx * i) / steps, fy]));
      await t.wait(ms / steps);
    }
    await t.fingers("touchEnd", []);
    await t.wait();
  };
  const asked = (t) => t.page.evaluate(() => ({ views: window.h.state.viewStates.map((v) => v.type), sides: window.h.state.expanded }));

  await step("Phone: two fingers moved sideways pan the map, quickly or slowly, and neither switch the view nor open a sidebar (during a presentation too)", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      for (const [dx, ms] of [[120, 60], [-120, 60], [120, 900]]) {
        const before = await t.state();
        await twoFingerMove(t, dx, ms);
        const after = await t.state();
        assert.ok(Math.abs(after.tx - before.tx - dx) < 1, `moved ${after.tx - before.tx} for ${dx} in ${ms}ms`);
        assert.equal(after.scale, before.scale);
      }
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      await t.wait(1800);
      const shown = await t.state();
      await twoFingerMove(t, 120, 60);
      const after = await t.state();
      assert.ok(Math.abs(after.tx - shown.tx - 120) < 1, `moved ${after.tx - shown.tx} while presenting`);
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), true);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
      assert.deepEqual(await asked(t), { views: [], sides: [] });
    });
  });

  await step("Phone: Obsidian's own swipes are kept off the map (and off the whole pane during a presentation). On desktop nothing is marked", async () => {
    const marks = (t) =>
      t.page.evaluate(() => {
        const off = (el) => !!el.closest("[data-ignore-swipe]");
        return [off(document.querySelector(".mind-sweeper-root")), off(document.querySelector(".view-header"))];
      });
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        assert.deepEqual(await marks(t), [true, false], device);
        await t.page.evaluate(() => window.h.view.setPresenting(true));
        assert.deepEqual(await marks(t), [true, true], device + " presenting");
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        assert.deepEqual(await marks(t), [true, false], device + " after");
      });
    }
    await withTouch(1000, 700, "", async (t) => {
      assert.deepEqual(await marks(t), [false, false]);
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      assert.deepEqual(await marks(t), [false, false]);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
  });

  await step("Presentation: when the pane is taken out of its tab before the view is closed, nothing stays hidden", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const left = await t.page.evaluate(async () => {
        const pane = window.h.view.containerEl;
        // The test page has no tab around the pane, so one is put there (in Obsidian it is the `.workspace-leaf`)
        const tab = document.createElement("div");
        tab.style.cssText = "flex: 1; display: flex; flex-direction: column; min-height: 0";
        pane.replaceWith(tab);
        tab.appendChild(pane);
        window.h.view.setPresenting(true);
        const during = document.querySelectorAll(".mind-sweeper-present-path").length;
        // What Obsidian does when it goes back in the history: the pane leaves the tab, then the view is closed
        pane.remove();
        await window.h.view.onClose();
        const next = document.createElement("div");
        next.className = "workspace-leaf-content";
        next.textContent = "note";
        tab.appendChild(next);
        return {
          during,
          path: document.querySelectorAll(".mind-sweeper-present-path").length,
          body: document.body.classList.contains("mind-sweeper-presenting"),
          swipeOff: pane.hasAttribute("data-ignore-swipe"),
          nextShown: getComputedStyle(next).display !== "none" && next.getBoundingClientRect().height > 0,
        };
      });
      assert.ok(left.during > 0, "the ancestors were marked");
      assert.deepEqual({ ...left, during: 0 }, { during: 0, path: 0, body: false, swipeOff: false, nextShown: true });
    });
  });

  /** What shows in the header, from the left: the zoom as "zoom", buttons by their icon. */
  const headerOf = (t) =>
    t.page.evaluate(() =>
      [...document.querySelector(".view-actions").children]
        .filter((el) => getComputedStyle(el).display !== "none")
        .map((el) => (el.classList.contains("mind-sweeper-zoom") ? "zoom" : el.dataset.icon)),
    );
  /** The titles of the pane's menu (the three dots Obsidian draws), and a way to choose one. */
  const paneMenu = (t, choose) =>
    t.page.evaluate((choose) => {
      const items = [];
      const menu = {
        addItem(cb) {
          const item = { title: "", off: false, run: () => {}, setTitle(v) { this.title = v; return this; }, setIcon() { return this; }, setSection() { return this; }, setDisabled(v) { this.off = v; return this; }, onClick(v) { this.run = v; return this; } };
          cb(item);
          items.push(item);
          return this;
        },
        addSeparator() { return this; },
      };
      window.h.view.onPaneMenu(menu, "more-options");
      if (choose) items.find((item) => item.title === choose).run();
      return items.map((item) => item.title);
    }, choose);
  /** The items of the pane's menu that cannot be chosen now. */
  const paneMenuOff = (t) =>
    t.page.evaluate(() => {
      const items = [];
      const menu = {
        addItem(cb) {
          const item = { title: "", off: false, setTitle(v) { this.title = v; return this; }, setIcon() { return this; }, setSection() { return this; }, setDisabled(v) { this.off = v; return this; }, onClick() { return this; } };
          cb(item);
          items.push(item);
          return this;
        },
        addSeparator() { return this; },
      };
      window.h.view.onPaneMenu(menu, "more-options");
      return items.filter((item) => item.off).map((item) => item.title);
    });

  await step("Phone: the header shows only search, fit to view and Open as Markdown; a tablet and desktop keep the zoom and the seven buttons", async () => {
    const all = ["zoom", "search", "play", "chevrons-up-down", "chevrons-down-up", "maximize", "file-text", "mind-sweeper-help-icon"];
    await withTouch(390, 844, "phone", async (t) => assert.deepEqual(await headerOf(t), ["search", "maximize", "file-text"]));
    await withTouch(820, 1180, "tablet", async (t) => assert.deepEqual(await headerOf(t), all));
    await withTouch(1000, 700, "", async (t) => assert.deepEqual(await headerOf(t), all));
  });

  await step("Phone: the pane's menu has what left the header and Open right sidebar, and each item works. On a tablet and on desktop the menu does not gain them", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      // The order of the header buttons, after undo and redo; the right sidebar, which is not an operation of the map, is last
      assert.deepEqual(await paneMenu(t), ["元に戻す", "やり直す", "プレゼンモードを開始", "すべて展開", "すべて折りたたむ", "Markdown として開く", "操作の一覧", "右サイドバーを開く"]);
      const before = await t.state();
      await paneMenu(t, "すべて折りたたむ");
      await t.wait(400);
      const folded = await t.state();
      assert.ok(folded.nodes < before.nodes, `collapse all: ${before.nodes} → ${folded.nodes}`);
      await paneMenu(t, "すべて展開");
      await t.wait(400);
      assert.ok((await t.state()).nodes >= before.nodes, "expand all");
      await paneMenu(t, "右サイドバーを開く");
      assert.deepEqual((await asked(t)).sides, ["right"]);
      await paneMenu(t, "操作の一覧");
      await t.wait();
      assert.equal(await t.page.evaluate(() => !!document.querySelector(".mind-sweeper-help")), true, "the help is shown");
      await t.page.keyboard.press("Escape");
      await paneMenu(t, "プレゼンモードを開始");
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), true);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
    // Undo and redo are in the menu on every device; the five items of the phone are not
    await withTouch(1000, 700, "", async (t) => assert.deepEqual(await paneMenu(t), ["元に戻す", "やり直す", "Markdown として開く"]));
    await withTouch(820, 1180, "tablet", async (t) => assert.deepEqual(await paneMenu(t), ["元に戻す", "やり直す", "Markdown として開く"]));
  });

  await step("Phone and tablet: the help shows the finger operations (a tablet the keys below them), fits the screen, and a tap on the backdrop or on × closes it; desktop with a touch screen shows only the keys", async () => {
    const help = (t) =>
      t.page.evaluate(() => {
        const el = document.querySelector(".mind-sweeper-help");
        if (!el) return null;
        const rect = (q) => el.querySelector(q).getBoundingClientRect();
        const [panel, close, body] = [rect(".mind-sweeper-help-panel"), rect(".mind-sweeper-help-close"), el.querySelector(".mind-sweeper-help-body")];
        return {
          title: el.querySelector(".mind-sweeper-help-title").textContent,
          rows: [...el.querySelectorAll("tr")].map((r) => [r.children[0].textContent, r.children[1].textContent]),
          keys: el.querySelectorAll("kbd").length,
          fits: panel.left >= 0 && panel.top >= 0 && panel.right <= window.innerWidth && panel.bottom <= window.innerHeight && body.scrollWidth <= body.clientWidth,
          scrolls: body.scrollHeight > body.clientHeight,
          close: { x: close.x + close.width / 2, y: close.y + close.height / 2, w: close.width, h: close.height },
          swipe: el.hasAttribute("data-ignore-swipe"),
        };
      });
    for (const [device, w, h] of [["phone", 375, 667], ["tablet", 820, 1180]]) {
      await withTouch(w, h, device, async (t) => {
        const open = () => t.page.evaluate(() => window.h.view.canvas.toggleHelp());
        await t.tapNode("目的");
        const before = await t.state();
        if (device === "phone") await open();
        else await t.page.locator('.mock-action[data-icon="mind-sweeper-help-icon"]').tap();
        await t.wait();
        const shown = await help(t);
        assert.equal(shown.title, "操作の一覧", device);
        assert.deepEqual(shown.rows[0], ["タップ", "ノードを選ぶ"], device);
        assert.ok(shown.rows.some((r) => r[0] === "長押しして離す" && r[1].startsWith("メニュー")), device);
        assert.deepEqual(shown.rows.slice(8, 10), [["ノードの右半分に重ねる", "子にする"], ["ノードの左半分に重ねる", "すぐ上に入れる"]], device);
        assert.deepEqual([shown.keys > 0, shown.rows.length > 10], device === "phone" ? [false, false] : [true, true], device + ": the keys");
        assert.ok(shown.fits && shown.swipe, device + ": " + JSON.stringify(shown));
        if (device === "phone") assert.equal(shown.scrolls, false, "the whole table is on the screen of a small phone");
        assert.ok(shown.close.w >= 44 && shown.close.h >= 44, device + ": the size of ×");
        // A tap on a row does not close it; the backdrop and × do. The map behind stays as it was
        await t.tap(w / 2, h / 2);
        assert.ok(await help(t), device);
        await t.tap(w / 2, 6);
        assert.equal(await help(t), null, device + ": the backdrop");
        await open();
        await t.tap(shown.close.x, shown.close.y);
        assert.equal(await help(t), null, device + ": ×");
        const after = await t.state();
        assert.deepEqual([after.selected, after.tx, after.ty, after.scale, after.text], [before.selected, before.tx, before.ty, before.scale, before.text], device);
      });
    }
    await withTouch(1000, 700, "", async (t) => {
      await t.page.evaluate(() => window.h.view.canvas.toggleHelp());
      const shown = await help(t);
      assert.deepEqual([shown.title, shown.rows[0][0], shown.close.w, shown.swipe], ["ショートカットキー", "↑ / ↓", 28, false]);
    });
  });

  await step("Phone: during a presentation the header shows search, the button that ends it and fit to view; ending brings the three buttons back", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate(() => window.h.view.setPresenting(true));
      await t.wait();
      assert.deepEqual(await headerOf(t), ["search", "pause", "maximize"]);
      await t.page.evaluate(() => document.querySelector('.view-actions [data-action="present"]').click());
      await t.wait();
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), false);
      assert.deepEqual(await headerOf(t), ["search", "maximize", "file-text"]);
    });
  });

  await step("Search bar: on a phone it fits with 10px free on each side (the input gives way, the buttons keep their size) and the panel sits below it; a wide pane keeps the usual bar", async () => {
    const measure = (t) =>
      t.page.evaluate(() => {
        const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
        const bar = document.querySelector(".mind-sweeper-search").getBoundingClientRect();
        const panel = document.querySelector(".mind-sweeper-palette").getBoundingClientRect();
        return {
          left: Math.round(bar.left - root.left), right: Math.round(root.right - bar.right), bottom: bar.bottom - root.top,
          input: Math.round(document.querySelector(".mind-sweeper-search-input").getBoundingClientRect().width),
          buttons: [...document.querySelectorAll(".mind-sweeper-search-button")].map((b) => b.getBoundingClientRect().width),
          panelTop: panel.top - root.top,
        };
      });
    await withTouch(390, 844, "phone", async (t) => {
      await t.page.evaluate(() => window.h.view.canvas.openSearch());
      await t.wait();
      const shown = await measure(t);
      assert.deepEqual([shown.left, shown.right], [10, 10]);
      assert.deepEqual(shown.buttons, [26, 26, 26]);
      assert.ok(shown.input > 150 && shown.input < 220, "input " + shown.input);
      assert.ok(shown.panelTop >= shown.bottom, `panel at ${shown.panelTop}, bar ends at ${shown.bottom}`);
      await t.page.keyboard.press("Escape");
      await t.wait();
      assert.equal((await measure(t)).panelTop, 10);
    });
    await withTouch(1000, 700, "", async (t) => {
      await t.page.evaluate(() => window.h.view.canvas.openSearch());
      await t.wait();
      const shown = await measure(t);
      assert.equal(shown.input, 220);
      assert.equal(shown.left, shown.right);
      assert.ok(shown.left > 300, "centered: " + shown.left);
      assert.equal(shown.panelTop, 10);
    });
  });

  await step("Phone: a finger does not edit or move a node. A second tap on a node without children and a long press only select, and a drag from a node pans the view", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const text = (await t.state()).text;
      // A node without children that is on screen
      const leaf = "Markdown をそのままマップで編集する";
      const b = await t.box(leaf);
      const [x, y] = [b.x + 20, b.y + b.h / 2];
      await t.tap(x, y);
      await t.tap(x, y);
      let now = await t.state();
      assert.deepEqual([now.selected, now.editing], [[leaf], false], "tapped twice");
      await t.fingers("touchStart", [[x, y]]);
      await t.wait(1000);
      now = await t.state();
      assert.equal(now.editing, false, "held for a second");
      await t.fingers("touchEnd", []);
      await t.wait();
      now = await t.state();
      assert.deepEqual([now.selected, now.editing, now.text === text], [[leaf], false, true], "after the long press");

      // A drag that starts on another node pans, and that node is not selected or moved
      const from = await t.box("目的");
      const start = [from.x + 15, from.y + from.h / 2];
      await t.fingers("touchStart", [start]);
      for (let i = 1; i <= 10; i++) {
        await t.fingers("touchMove", [[start[0] - i * 10, start[1]]]);
        await t.wait(16);
      }
      // The finger stops before it is lifted, so the view is not carried on
      await t.wait(120);
      const during = await t.state();
      assert.equal(during.ghost, false, "no node is being dragged");
      await t.fingers("touchEnd", []);
      await t.wait();
      const after = await t.state();
      assert.ok(Math.abs(after.tx - now.tx + 100) < 1, `moved ${after.tx - now.tx}`);
      assert.deepEqual([after.selected, after.editing, after.text === text], [[leaf], false, true], "after the drag");

      // Folding still works: a tap selects, a second tap on a node with children folds it
      await t.tapNode("目的");
      assert.deepEqual((await t.state()).selected, ["目的"]);
      const open = (await t.state()).nodes;
      await t.tapNode("目的");
      assert.ok((await t.state()).nodes < open, "folded");
      assert.equal((await t.state()).text, text);
    });
    // On desktop a finger still edits on a long press
    await withTouch(1000, 700, "", async (t) => {
      const b = await t.box("Markdown をそのままマップで編集する");
      await t.fingers("touchStart", [[b.x + 20, b.y + b.h / 2]]);
      await t.wait(700);
      assert.equal((await t.state()).editing, true);
      await t.fingers("touchEnd", []);
      await t.page.keyboard.press("Escape");
    });
  });

  await step("Phone: nothing in the map can be lifted by the system's drag and drop, and what is dropped is not taken. On desktop both work", async () => {
    const lifted = (t) =>
      t.page.evaluate(() => {
        const event = new DragEvent("dragstart", { bubbles: true, cancelable: true });
        document.querySelector(".mind-sweeper-node").dispatchEvent(event);
        return !event.defaultPrevented;
      });
    const dropped = (t) =>
      t.page.evaluate(async () => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(4)], "Web Archive.webarchive"));
        const target = document.querySelector(".mind-sweeper-node");
        const r = target.getBoundingClientRect();
        for (const type of ["dragover", "drop"]) {
          target.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }));
        }
        await new Promise((done) => setTimeout(done, 500));
        return window.h.log.created.slice();
      });
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const text = (await t.state()).text;
        assert.equal(await lifted(t), false, device);
        assert.deepEqual(await dropped(t), [], device);
        assert.equal((await t.state()).text, text, device);
      });
    }
    await withTouch(1000, 700, "", async (t) => {
      assert.equal(await lifted(t), true);
      assert.deepEqual(await dropped(t), ["Web Archive.webarchive"]);
    });
  });

  /**
   * Moves the fingers from one set of points to another in ms milliseconds and lifts them hold milliseconds later.
   * The times are given to the browser (in the past, ending now), so the speed the map sees does not depend on how fast the test runs.
   */
  const flick = async (t, from, to, ms, hold = 5, steps = 5) => {
    const start = Date.now() / 1000 - (ms + hold) / 1000;
    await t.fingers("touchStart", from, start);
    for (let i = 1; i <= steps; i++) {
      const at = from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / steps, y + ((to[n][1] - y) * i) / steps]);
      await t.fingers("touchMove", at, start + (ms * i) / steps / 1000);
    }
    await t.fingers("touchEnd", [], start + (ms + hold) / 1000);
  };

  await step("Phone: a fast swipe carries the view on and it slows down to a stop; a slow one and one that stopped before lifting do not; a touch stops it. No momentum for the mouse or a finger on desktop, or with animation off", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      // Up and to the left, from a node: 1.2 and 1.6px per ms, carried on by 120 times that. The node is not selected
      const b = await t.box("目的");
      let before = await t.state();
      await flick(t, [[b.x + 20, b.y + b.h / 2]], [[b.x - 100, b.y + b.h / 2 - 160]], 100);
      await t.wait(2000);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx + 120 + 144) < 6 && Math.abs(after.ty - before.ty + 160 + 192) < 6, `${after.tx - before.tx}, ${after.ty - before.ty}`);
      assert.deepEqual(after.selected, before.selected);

      const [x, y] = await t.background();
      // 200px in 0.1 seconds is 2px per ms: carried on by 2 × 120 = 240px (less the last crawl that is cut off)
      before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      const lifted = await t.state();
      assert.ok(lifted.tx >= before.tx + 199 && lifted.tx < before.tx + 400, `at the lift ${lifted.tx - before.tx}`);
      await t.wait(2000);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 440) < 6, `carried on to ${after.tx - before.tx}`);
      assert.ok(Math.abs(after.ty - before.ty) < 1 && after.scale === before.scale);
      await t.wait(300);
      assert.equal((await t.state()).tx, after.tx, "it has stopped");

      // Slowly: where the finger was lifted
      before = await t.state();
      await flick(t, [[x, y]], [[x - 200, y]], 2000, 5, 20);
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx + 200) < 1, `slow: ${after.tx - before.tx}`);

      // Fast, but the finger stopped for 0.2 seconds before it was lifted
      before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100, 200);
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `stopped first: ${after.tx - before.tx}`);

      // A finger put on the map stops it there
      await flick(t, [[x, y]], [[x - 200, y]], 100);
      await t.fingers("touchStart", [[x, y]]);
      const held = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, held.tx, "a touch stops it");
      assert.ok(held.tx > before.tx + 200 - 200 - 240 + 20, "it was stopped on the way");
      await t.fingers("touchEnd", []);
      await t.wait(300);
      assert.equal((await t.state()).tx, held.tx);

      // With animation off nothing is carried on
      await t.page.evaluate(async () => {
        window.h.plugin.data.animate = false;
        await window.h.plugin.saveSettings();
      });
      before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `animation off: ${after.tx - before.tx}`);
      await t.page.evaluate(async () => {
        window.h.plugin.data.animate = true;
        await window.h.plugin.saveSettings();
      });
    });
    // A tablet has it too
    await withTouch(1024, 768, "tablet", async (t) => {
      const [x, y] = await t.background();
      const before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      await t.wait(2000);
      const after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 440) < 6, `tablet: ${after.tx - before.tx}`);
    });
    // On desktop neither a finger nor the mouse has it
    await withTouch(1000, 700, "", async (t) => {
      const [x, y] = await t.background();
      let before = await t.state();
      await flick(t, [[x, y]], [[x + 200, y]], 100);
      await t.wait(400);
      let after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `finger on desktop: ${after.tx - before.tx}`);
      before = after;
      await t.page.mouse.move(x, y);
      await t.page.mouse.down();
      await t.page.mouse.move(x + 100, y);
      await t.page.mouse.move(x + 200, y);
      await t.page.mouse.up();
      await t.wait(400);
      after = await t.state();
      assert.ok(Math.abs(after.tx - before.tx - 200) < 1, `mouse: ${after.tx - before.tx}`);
    });
  });

  await step("Phone: a fast pinch carries the zoom on a little around the point between the fingers and stops at the limit; a slow pinch does not", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const { left, top, width, height } = await t.state();
      const [cx, cy] = [left + width / 2, top + height / 2];
      const pair = (span) => [[cx - span / 2, cy], [cx + span / 2, cy]];
      /** The point of the map under the middle of the two fingers. */
      const under = (s) => [(cx - s.left - s.tx) / s.scale, (cy - s.top - s.ty) / s.scale];
      const settled = async () => {
        await t.wait(1200);
        return t.state();
      };

      // Slowly from 200px apart to 100px: half the zoom, and it stays there
      let before = await t.state();
      await flick(t, pair(200), pair(100), 2000, 5, 20);
      let after = await settled();
      assert.ok(Math.abs(after.scale / before.scale - 0.5) < 0.005, `slow pinch: ${after.scale / before.scale}`);

      // Fast from 100px to 200px: twice the zoom at the lift, then about a sixth more (the most a pinch adds)
      before = after;
      await flick(t, pair(100), pair(200), 100);
      after = await settled();
      const ratio = after.scale / before.scale;
      assert.ok(ratio > 2 * 1.1 && ratio < 2 * 1.17, `fast pinch out: ${ratio}`);
      const [px, py] = under(before);
      const [qx, qy] = under(after);
      assert.ok(Math.abs(px - qx) < 1 && Math.abs(py - qy) < 1, `the point between the fingers moved: ${px - qx}, ${py - qy}`);
      await t.wait(300);
      assert.equal((await t.state()).scale, after.scale, "it has stopped");

      // Fast again: it stops at 250%
      await flick(t, pair(100), pair(200), 100);
      after = await settled();
      assert.equal(after.scale, 2.5);

      // Fast from 200px to 100px: half, then smaller still
      before = after;
      await flick(t, pair(200), pair(100), 100);
      after = await settled();
      assert.ok(after.scale / before.scale < 0.5 / 1.1 && after.scale / before.scale > 0.5 / 1.17, `fast pinch in: ${after.scale / before.scale}`);
    });
  });

  // ---- Undo and redo from menus and buttons (add-undo-redo-menus)
  const MAP_MENU = ["元に戻す", "やり直す", "検索", "プレゼンモードを開始", "すべて展開", "すべて折りたたむ", "全体を表示", "Markdown として開く"];
  /** The menu opened last on that page: titles, the titles that cannot be chosen, where it opened, and how many menus opened so far. */
  const menuOf = (t) =>
    t.page.evaluate(() => {
      const menu = window.h.log.menus.at(-1);
      return {
        count: window.h.log.menus.length,
        items: menu ? menu.items.map((i) => i.title) : [],
        off: menu ? menu.items.filter((i) => i.disabled).map((i) => i.title) : [],
        at: menu ? menu.at : null,
      };
    });
  const choose = async (t, title) => {
    await t.page.evaluate((title) => window.h.log.menus.at(-1).items.find((i) => i.title === title).run(), title);
    await t.wait();
  };
  const rightClickBackground = async (t) => {
    const [x, y] = await t.background();
    await t.page.mouse.click(x, y, { button: "right" });
    await t.wait(100);
    return [x, y];
  };
  const clickNode = async (t, title) => {
    const b = await t.box(title);
    await t.page.mouse.click(b.x + Math.min(20, b.w / 2), b.y + b.h / 2);
    await t.wait();
  };

  await step("Background right-click: the menu of the whole map opens there with undo and redo first, the selection stays, and the items do what the header buttons do", async () => {
    await withTouch(1000, 700, "", async (t) => {
      await clickNode(t, "マウス");
      const [x, y] = await rightClickBackground(t);
      let menu = await menuOf(t);
      assert.deepEqual(menu.items, MAP_MENU);
      assert.deepEqual(menu.at, { x, y });
      // Nothing has been changed yet
      assert.deepEqual(menu.off, ["元に戻す", "やり直す"]);
      assert.deepEqual((await t.state()).selected, ["マウス"]);

      const before = await t.state();
      await choose(t, "すべて折りたたむ");
      await t.wait(400);
      assert.ok((await t.state()).nodes < before.nodes, "collapse all");
      await rightClickBackground(t);
      await choose(t, "すべて展開");
      await t.wait(400);
      assert.ok((await t.state()).nodes >= before.nodes, "expand all");
      await rightClickBackground(t);
      await choose(t, "検索");
      assert.equal(await t.page.evaluate(() => !document.querySelector(".mind-sweeper-search").hidden), true, "the search bar is shown");
      await t.page.keyboard.press("Escape");
      await t.page.evaluate(() => window.h.view.canvas.focus());
      const zoomed = await t.state();
      await t.page.mouse.move(500, 350);
      await t.page.keyboard.down("Control");
      await t.page.mouse.wheel(0, -300);
      await t.page.keyboard.up("Control");
      await t.wait();
      assert.notEqual((await t.state()).scale, zoomed.scale);
      await rightClickBackground(t);
      await choose(t, "全体を表示");
      await t.wait(400);
      const fitted = await t.state();
      await t.page.evaluate(() => window.h.view.canvas.fit());
      await t.wait(400);
      assert.equal((await t.state()).scale, fitted.scale, "fit to view");
      await rightClickBackground(t);
      await choose(t, "Markdown として開く");
      assert.deepEqual((await asked(t)).views, ["markdown"]);

      // During a presentation no menu opens
      await rightClickBackground(t);
      await choose(t, "プレゼンモードを開始");
      assert.equal(await t.page.evaluate(() => window.h.view.isPresenting), true);
      menu = await menuOf(t);
      await rightClickBackground(t);
      assert.equal((await menuOf(t)).count, menu.count);
      await t.page.evaluate(() => window.h.view.setPresenting(false));
    });
  });

  await step("Background right-click: undo and redo do what the keys do and are disabled when there is nothing; an input in progress is committed first; the node menu has neither", async () => {
    await withTouch(1000, 700, "", async (t) => {
      const original = (await t.state()).text;
      await clickNode(t, "マウス");
      await t.page.keyboard.press("Delete");
      await t.wait();
      const removed = (await t.state()).text;
      assert.notEqual(removed, original);
      await rightClickBackground(t);
      assert.deepEqual((await menuOf(t)).off, ["やり直す"]);
      await choose(t, "元に戻す");
      assert.equal((await t.state()).text, original);
      await rightClickBackground(t);
      assert.deepEqual((await menuOf(t)).off, ["元に戻す"]);
      await choose(t, "やり直す");
      assert.equal((await t.state()).text, removed);
      await rightClickBackground(t);
      await choose(t, "元に戻す");
      assert.equal((await t.state()).text, original);

      // While the text of a node is being changed
      await clickNode(t, "マウス");
      await t.page.keyboard.press("F2");
      await t.wait();
      await t.page.keyboard.type("XYZ");
      assert.equal((await t.state()).editing, true);
      await rightClickBackground(t);
      const typed = await t.state();
      assert.equal(typed.editing, false);
      assert.ok(typed.text.includes("XYZ"), "the input was committed");
      assert.deepEqual((await menuOf(t)).off, ["やり直す"]);
      await choose(t, "元に戻す");
      assert.equal((await t.state()).text, original);

      // The menu of a node holds what is done to a node
      const b = await t.box("マウス");
      await t.page.mouse.click(b.x + 20, b.y + b.h / 2, { button: "right" });
      await t.wait(100);
      const items = (await menuOf(t)).items;
      assert.ok(items.includes("編集") && !items.includes("元に戻す") && !items.includes("やり直す"), items.join());
    });
  });

  /** The two buttons at the bottom left: where they are (from the map's edges), their size, and which are dimmed. null when they do not exist. */
  const historyButtons = (t) =>
    t.page.evaluate(() => {
      const box = document.querySelector(".mind-sweeper-root > .mind-sweeper-history");
      if (!box) return null;
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const r = box.getBoundingClientRect();
      const buttons = [...box.querySelectorAll("button")].map((b) => {
        const rect = b.getBoundingClientRect();
        return { key: b.dataset.key, label: b.getAttribute("aria-label"), off: b.classList.contains("is-off"), aria: b.getAttribute("aria-disabled"), w: rect.width, h: rect.height, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      });
      return { shown: getComputedStyle(box).display !== "none", left: r.left - root.left, below: root.bottom - r.bottom, buttons };
    });
  const tapHistory = async (t, key) => {
    const b = (await historyButtons(t)).buttons.find((b) => b.key === key);
    await t.tap(b.x, b.y);
  };
  const dimmed = async (t) => (await historyButtons(t)).buttons.filter((b) => b.off).map((b) => b.key);

  await step("Phone and tablet: Undo and Redo sit at the bottom left, 44px each, dimmed until there is something; desktop has no such buttons", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const h = await historyButtons(t);
        assert.ok(h && h.shown, device);
        assert.ok(h.left >= 0 && h.left <= 20 && h.below >= 0 && h.below <= 20, device + JSON.stringify(h));
        assert.deepEqual(h.buttons.map((b) => [b.key, b.label, b.off, b.aria]), [["undo", "元に戻す", true, "true"], ["redo", "やり直す", true, "true"]], device);
        for (const b of h.buttons) assert.ok(b.w >= 44 && b.h >= 44, device + JSON.stringify(b));
        // A press with nothing to undo changes nothing
        const before = await t.state();
        await tapHistory(t, "undo");
        await tapHistory(t, "redo");
        assert.deepEqual(await t.state(), before, device);
      });
    }
    await withTouch(1000, 700, "", async (t) => assert.equal(await historyButtons(t), null));
  });

  await step("Phone and tablet: a change lights Undo; the buttons undo and redo without moving the view; they are hidden during a presentation", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = (await t.state()).text;
        await t.tapNode("目的");
        // Set an icon from the panel
        await t.page.evaluate(() => document.querySelector('.mind-sweeper-palette-button[data-icon]').click());
        await t.wait();
        const changed = await t.state();
        assert.notEqual(changed.text, original, device);
        assert.deepEqual(await dimmed(t), ["redo"], device);

        await tapHistory(t, "undo");
        let now = await t.state();
        assert.equal(now.text, original, device);
        assert.deepEqual([now.tx, now.ty, now.scale], [changed.tx, changed.ty, changed.scale], device + ": the view did not move");
        assert.deepEqual(await dimmed(t), ["undo"], device);

        await tapHistory(t, "redo");
        now = await t.state();
        assert.equal(now.text, changed.text, device);
        assert.deepEqual([now.tx, now.ty, now.scale], [changed.tx, changed.ty, changed.scale], device + ": the view did not move");
        assert.deepEqual(await dimmed(t), ["redo"], device);

        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait();
        assert.equal((await historyButtons(t)).shown, false, device);
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait();
        const back = await historyButtons(t);
        assert.equal(back.shown, true, device);
        assert.deepEqual(back.buttons.filter((b) => b.off).map((b) => b.key), ["redo"], device);
      });
    }
  });

  await step("Tablet: Undo pressed while a new node is being named removes only that node, empty or typed", async () => {
    await withTouch(820, 1180, "tablet", async (t) => {
      const original = (await t.state()).text;
      await t.tapNode("目的");
      await t.page.keyboard.press("Delete");
      await t.wait();
      const removed = await t.state();
      assert.notEqual(removed.text, original);
      // An empty new child: the press throws it away, and the deletion before it stays
      // (the deletion left the next sibling selected)
      assert.deepEqual(removed.selected, ["仕様"]);
      await t.page.keyboard.press("Tab");
      await t.wait();
      assert.equal((await t.state()).editing, true);
      assert.deepEqual(await dimmed(t), ["redo"]);
      await tapHistory(t, "undo");
      let now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, removed.text);
      assert.equal(now.nodes, removed.nodes);
      // A typed new child: the same
      await t.page.keyboard.press("Tab");
      await t.wait();
      await t.page.keyboard.type("Memo");
      await tapHistory(t, "undo");
      now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, removed.text);
      // One more press takes the deletion back
      await tapHistory(t, "undo");
      assert.equal((await t.state()).text, original);
    });
  });

  await step("Pane menu: Undo and Redo work from it and are disabled when there is nothing, on desktop, a tablet and a phone", async () => {
    for (const [width, height, device] of [[1000, 700, ""], [820, 1180, "tablet"], [390, 844, "phone"]]) {
      await withTouch(width, height, device, async (t) => {
        const original = (await t.state()).text;
        assert.deepEqual(await paneMenuOff(t), ["元に戻す", "やり直す"], device);
        await clickNode(t, "目的");
        await t.page.keyboard.press("Delete");
        await t.wait();
        const removed = (await t.state()).text;
        assert.notEqual(removed, original, device);
        assert.deepEqual(await paneMenuOff(t), ["やり直す"], device);
        await paneMenu(t, "元に戻す");
        await t.wait();
        assert.equal((await t.state()).text, original, device);
        assert.deepEqual(await paneMenuOff(t), ["元に戻す"], device);
        await paneMenu(t, "やり直す");
        await t.wait();
        assert.equal((await t.state()).text, removed, device);
      });
    }
  });

  /** The edit buttons at the bottom left: where they are (from the map's edges), their size, which are dimmed and which is on. null when they do not exist. */
  const editButtons = (t) =>
    t.page.evaluate(() => {
      const box = document.querySelector(".mind-sweeper-root > .mind-sweeper-edit-buttons");
      if (!box) return null;
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      const r = box.getBoundingClientRect();
      const history = document.querySelector(".mind-sweeper-root > .mind-sweeper-history").getBoundingClientRect();
      const buttons = [...box.querySelectorAll("button")].map((b) => {
        const rect = b.getBoundingClientRect();
        return { key: b.dataset.key, label: b.getAttribute("aria-label"), off: b.classList.contains("is-off"), on: b.classList.contains("is-on"), w: rect.width, h: rect.height, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      });
      return { shown: getComputedStyle(box).display !== "none", gap: r.left - history.right, right: root.right - r.right, below: root.bottom - r.bottom, level: r.top - history.top, buttons };
    });
  const tapEdit = async (t, key) => {
    const b = (await editButtons(t)).buttons.find((b) => b.key === key);
    await t.tap(b.x, b.y);
  };
  /** What the open input field holds. null when none is open. */
  const openField = (t) =>
    t.page.evaluate(() => {
      const el = document.activeElement;
      if (!el || !el.classList.contains("mind-sweeper-field")) return null;
      return el.tagName === "TEXTAREA" ? el.value : el.textContent;
    });
  /** Pans with one finger until the node is well inside the screen (the finger stops before it is lifted). */
  const bringIn = async (t, title) => {
    for (let i = 0; i < 6; i++) {
      const b = await t.box(title);
      const s = await t.state();
      const dx = b.x < s.left + 20 ? s.left + 60 - b.x : b.x + Math.min(b.w, 120) > s.left + s.width - 20 ? s.left + s.width - 160 - b.x : 0;
      const dy = b.y < s.top + 90 ? s.top + 200 - b.y : b.y + b.h > s.top + s.height - 120 ? s.top + s.height - 300 - b.y : 0;
      if (!dx && !dy) return;
      const [x, y] = await t.background();
      const to = [x + Math.max(-220, Math.min(220, dx)), y + Math.max(-300, Math.min(300, dy))];
      await t.fingers("touchStart", [[x, y]]);
      await slide(t, [[x, y]], [to]);
      await t.fingers("touchEnd", []);
      await t.wait(200);
    }
    assert.fail("could not bring " + title + " into the screen");
  };

  await step("Phone and tablet: Edit sits right of Undo and Redo with no gap, as one block of three 44px buttons; hidden during a presentation; desktop has none", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const e = await editButtons(t);
        assert.ok(e && e.shown, device);
        // The two boxes share one border, the corners where they meet are square, and they stand on one line
        assert.deepEqual([e.gap, e.level, e.below], [-1, 0, 12], device + JSON.stringify(e));
        assert.deepEqual(e.buttons.map((b) => [b.key, b.label, b.off, b.on]), [["edit", "編集", false, false]], device);
        for (const b of e.buttons) assert.ok(b.w >= 44 && b.h >= 44, device + JSON.stringify(b));
        const corners = await t.page.evaluate(() => {
          const of = (sel) => getComputedStyle(document.querySelector(".mind-sweeper-root > " + sel));
          const [h, b] = [of(".mind-sweeper-history"), of(".mind-sweeper-edit-buttons")];
          return [h.borderTopRightRadius, h.borderBottomRightRadius, h.borderTopLeftRadius, b.borderTopLeftRadius, b.borderBottomLeftRadius, b.borderTopRightRadius];
        });
        assert.deepEqual(corners, ["0px", "0px", "8px", "0px", "0px", "8px"], device);
        // The root can be edited too
        await tapEdit(t, "edit");
        await t.wait();
        assert.equal((await t.state()).editing, true, device + ": the root");
        await tapEdit(t, "edit");
        await t.wait();

        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait();
        assert.equal((await editButtons(t)).shown, false, device);
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait();
        assert.equal((await editButtons(t)).shown, true, device);
      });
    }
    await withTouch(1000, 700, "", async (t) => assert.equal(await editButtons(t), null));
  });

  await step("Phone: Edit opens the input field of the selected node and commits it when pressed again; a tap on the node alone still does not edit", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = (await t.state()).text;
      const leaf = "Markdown をそのままマップで編集する";
      await t.tapNode(leaf);
      await t.tapNode(leaf);
      assert.equal((await t.state()).editing, false);
      const view = await t.state();
      await tapEdit(t, "edit");
      await t.wait();
      let now = await t.state();
      assert.equal(now.editing, true);
      assert.equal(await openField(t), "- " + leaf);
      let e = await editButtons(t);
      assert.deepEqual([e.buttons[0].on, e.buttons[0].off], [true, false]);
      await t.page.keyboard.type("（追記）");
      await tapEdit(t, "edit");
      await t.wait();
      now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, original.replace("- " + leaf, "- " + leaf + "（追記）"));
      assert.deepEqual(now.selected, [leaf + "（追記）"]);
      e = await editButtons(t);
      assert.deepEqual([e.buttons[0].on, e.buttons[0].off], [false, false]);
      assert.deepEqual([now.scale], [view.scale]);
      await tapHistory(t, "undo");
      assert.equal((await t.state()).text, original);
    });
  });

  await step("Tablet and phone: during a presentation the header keeps the sizes of the normal view (text, buttons, height)", async () => {
    for (const device of ["tablet", "phone"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const header = () =>
          t.page.evaluate(() => {
            const head = document.querySelector(".view-header");
            const icon = document.querySelector(".view-actions .clickable-icon.mind-sweeper-present-keep") ?? document.querySelector(".view-actions .clickable-icon");
            return {
              height: getComputedStyle(head).height,
              title: getComputedStyle(document.querySelector(".view-header-title")).fontSize,
              pad: getComputedStyle(icon).padding,
              iconSize: getComputedStyle(icon).getPropertyValue("--icon-size"),
            };
          });
        const before = await header();
        await t.page.evaluate(() => window.h.view.setPresenting(true));
        await t.wait();
        assert.equal(await t.page.evaluate(() => !!document.querySelector(".mind-sweeper-present-target.mind-sweeper-mobile")), true, device + ": presenting");
        // The stand-in header has no height of its own (it follows its buttons, and fewer are shown now): what must not
        // happen is the 56px, the 20px text and the 28px drawings of desktop
        const during = await header();
        assert.deepEqual([during.title, during.pad, during.iconSize], [before.title, before.pad, before.iconSize], device);
        assert.ok(during.height !== "56px" && before.title !== "20px", device + JSON.stringify(during));
        await t.page.evaluate(() => window.h.view.setPresenting(false));
        await t.wait();
        assert.deepEqual(await header(), before, device);
      });
    }
  });

  await step("Tablet: Obsidian's padding for every button on a tablet does not shrink the drawings of the map's own buttons (panel, undo, redo, edit, search bar)", async () => {
    const drawings = (t) =>
      t.page.evaluate(() => {
        const out = {};
        for (const [name, sel] of [["panel", ".mind-sweeper-palette-button"], ["history", ".mind-sweeper-history-button"], ["edit", ".mind-sweeper-edit-button"], ["search", ".mind-sweeper-search-button"]]) {
          const sizes = [...document.querySelectorAll(".mind-sweeper-root " + sel)].map((b) => {
            const svg = b.querySelector("svg");
            const [r, box] = [svg ? svg.getBoundingClientRect() : { width: 0, height: 0 }, b.getBoundingClientRect()];
            return [Math.round(r.width), Math.round(r.height), Math.round(box.width), getComputedStyle(b).paddingLeft];
          });
          out[name] = { count: sizes.length, drawing: Math.min(...sizes.map((s) => Math.min(s[0], s[1]))), button: Math.min(...sizes.map((s) => s[2])), padding: [...new Set(sizes.map((s) => s[3]))] };
        }
        return out;
      });
    const sizes = {};
    for (const device of ["tablet", "phone", ""]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        if (device === "tablet") {
          // The harness carries Obsidian's rule: a button without the map's classes gets its padding there
          const padded = await t.page.evaluate(() => {
            const b = document.body.appendChild(document.createElement("button"));
            const p = getComputedStyle(b).paddingLeft;
            b.remove();
            return p;
          });
          assert.equal(padded, "20px", "Obsidian's rule is in force");
        }
        if (device === "phone") {
          // The panel is collapsed on a phone: open it to measure its buttons
          await t.page.evaluate(() => document.querySelector(".mind-sweeper-palette-toggle")?.click());
          await t.wait();
        }
        await t.page.evaluate(() => window.h.view.canvas.openSearch());
        await t.wait();
        sizes[device] = await drawings(t);
      });
    }
    const tablet = sizes.tablet;
    assert.ok(tablet.panel.count > 10 && tablet.history.count === 2 && tablet.edit.count === 1 && tablet.search.count >= 2, JSON.stringify(tablet));
    for (const name of ["panel", "history", "edit", "search"]) {
      assert.deepEqual(tablet[name].padding, ["0px"], name);
      assert.ok(tablet[name].drawing >= 14, `${name}: the drawing is ${tablet[name].drawing}px in a ${tablet[name].button}px button`);
    }
    // The same drawings as on a phone (both are sized for fingers), and the panel and the search bar no smaller than on desktop
    assert.deepEqual([tablet.history.drawing, tablet.edit.drawing], [sizes.phone.history.drawing, sizes.phone.edit.drawing]);
    assert.ok(tablet.panel.drawing >= sizes[""].panel.drawing && tablet.search.drawing >= sizes[""].search.drawing, JSON.stringify(sizes));
  });

  /** What Obsidian's mobile app does after a finger has been held still for 0.8 seconds: a contextmenu with no button, at the finger. true when it was refused. */
  const obsidianAsksMenu = (t, x, y) =>
    t.page.evaluate(
      ([x, y]) => {
        const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 0 });
        document.elementFromPoint(x, y).dispatchEvent(e);
        return e.defaultPrevented;
      },
      [x, y],
    );
  /** The label of the node being carried: its text, where it is, and whether it is on its way back. null when there is none. */
  const carried = (t) =>
    t.page.evaluate(() => {
      const g = document.querySelector(".mind-sweeper-root > .mind-sweeper-ghost");
      if (!g) return null;
      const r = g.getBoundingClientRect();
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      return {
        text: g.textContent, children: g.childElementCount, x: r.left + r.width / 2, w: r.width, h: r.height, bottom: r.bottom,
        left: r.left - root.left, right: root.right - r.right, returning: g.classList.contains("is-returning"),
      };
    });
  // Where the finger must be for the left edge of the carried label to be at `part` of the width of a node, and its middle at the node's height
  const fingerFor = async (t, title, part) => {
    const [b, label] = [await t.box(title), await carried(t)];
    return [Math.round(b.x + b.w * part + 24 + label.w / 2), Math.round(b.y + b.h / 2 + 12 + label.h / 2)];
  };
  // The nodes marked as the place of a drop, and whether the marks are the tints of desktop (no frame, no bar)
  const marks = (t) =>
    t.page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-drop-before, .mind-sweeper-drop-child")].map((el) => {
        const c = getComputedStyle(el);
        const plain = c.outlineStyle === "none" && c.boxShadow === "none" && c.backgroundImage.includes("gradient");
        return [el.children[3].textContent.trim().split("\n")[0], el.classList.contains("mind-sweeper-drop-child") ? "child" : "before", plain];
      }),
    );
  const lifted = (t) => t.page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node.is-lifted")].length);
  const center = async (t, title, part = 0.5) => {
    const b = await t.box(title);
    return [Math.round(b.x + b.w * part), Math.round(b.y + b.h / 2)];
  };

  await step("Phone and tablet: a finger held on a node lifts it, and lifted without moving it opens that node's menu (not the selected node's) at the finger; held on the background, the menu of the whole map; a mouse on a tablet is unchanged", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = await t.state();
        await t.tapNode("目的");
        const start = (await menuOf(t)).count;
        // Another node than the selected one
        const leaf = "Markdown をそのままマップで編集する";
        const [x, y] = await center(t, leaf, 0.1);
        await t.fingers("touchStart", [[x, y]]);
        await t.wait(300);
        assert.equal(await lifted(t), 0, device + ": not yet lifted after 0.3 seconds");
        await t.wait(300);
        assert.equal(await lifted(t), 1, device + ": lifted after 0.6 seconds");
        // Obsidian asks for a menu at 0.8 seconds: refused, the menu waits for the finger
        await t.wait(250);
        assert.equal(await obsidianAsksMenu(t, x, y), true, device + ": the system's own menu is refused");
        assert.equal((await menuOf(t)).count, start, device + ": no menu while the finger is down");
        await t.fingers("touchEnd", []);
        await t.wait();
        let menu = await menuOf(t);
        assert.equal(menu.count, start + 1, device + ": one menu");
        assert.ok(menu.items.includes("子ノードを追加") && menu.items.includes("削除"), device + ": the node menu " + menu.items);
        // Saving a file is built for desktop only: no export on a phone or a tablet
        assert.deepEqual(menu.items.filter((i) => i.includes("エクスポート")), [], device);
        assert.deepEqual([menu.at.x, menu.at.y], [x, y], device + ": at the finger");
        let now = await t.state();
        assert.deepEqual([now.selected, now.editing, now.text === original.text, await lifted(t)], [[leaf], false, true, 0], device + ": after the lift");
        // Delete from the menu, and take it back with the button
        await choose(t, "削除");
        now = await t.state();
        assert.ok(!now.text.includes(leaf), device + ": deleted from the menu");
        await tapHistory(t, "undo");
        assert.equal((await t.state()).text, original.text, device);
        // Add a child from the menu: its input field opens
        await t.fingers("touchStart", [[x, y]]);
        await t.wait(600);
        await t.fingers("touchEnd", []);
        await t.wait();
        await choose(t, "子ノードを追加");
        now = await t.state();
        assert.deepEqual([now.editing, now.nodes], [true, original.nodes + 1], device + ": a child from the menu");
        await t.page.keyboard.press("Escape");
        await t.wait();
        assert.equal((await t.state()).text, original.text, device);

        // The root is lifted too (it cannot be moved): its menu has no Delete. Moved after the hold, the view pans and no menu opens
        const rootTitle = "検討メモ";
        await bringIn(t, rootTitle);
        const [rx, ry] = await center(t, rootTitle, 0.3);
        let count = (await menuOf(t)).count;
        await t.fingers("touchStart", [[rx, ry]]);
        await t.wait(600);
        await t.fingers("touchEnd", []);
        await t.wait();
        menu = await menuOf(t);
        assert.deepEqual([menu.count, menu.items.includes("子ノードを追加"), menu.items.includes("削除")], [count + 1, true, false], device + ": the root's menu " + rootTitle);
        let before = await t.state();
        await t.fingers("touchStart", [[rx, ry]]);
        await t.wait(600);
        await slide(t, [[rx, ry]], [[rx, ry + 80]]);
        await t.fingers("touchEnd", []);
        await t.wait();
        now = await t.state();
        assert.deepEqual([(await menuOf(t)).count, Math.round(now.ty - before.ty), now.text === original.text], [count + 1, 80, true], device + ": the root moved after the hold");

        // The background: the menu of the whole map opens while the finger is held, and the selection stays
        before = await t.state();
        count = (await menuOf(t)).count;
        const [gx, gy] = await t.background();
        await t.fingers("touchStart", [[gx, gy]]);
        await t.wait(850);
        await obsidianAsksMenu(t, gx, gy);
        await t.fingers("touchEnd", []);
        await t.wait();
        menu = await menuOf(t);
        assert.equal(menu.count, count + 1, device + ": one menu on the background");
        assert.ok(menu.items.includes("元に戻す") && !menu.items.includes("削除"), device + ": the map menu " + menu.items);
        assert.deepEqual((await t.state()).selected, before.selected, device);

        if (device === "tablet") {
          // A mouse: the right button opens the node menu, as on desktop
          await t.wait(800);
          const p = await t.box("目的");
          await t.page.mouse.click(p.x + 20, p.y + p.h / 2, { button: "right" });
          await t.wait();
          menu = await menuOf(t);
          assert.equal(menu.count, count + 2, "tablet: the mouse");
          assert.deepEqual((await t.state()).selected, ["目的"]);
        }
      });
    }
  });

  await step("Phone and tablet: a node held and then moved is carried with its label above the finger and a little to its left; the label, not the finger, chooses the place, marked as on desktop; no menu opens after a move; dropped on nothing, the label goes back and nothing changes; a second finger cancels", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = await t.state();
        const [first, second] = ["Markdown をそのままマップで編集する", "Git の差分を小さく保つ"];
        const menus = (await menuOf(t)).count;
        const from = await center(t, second, 0.1);
        await t.fingers("touchStart", [from]);
        await t.wait(600);
        // A finger that only slipped: the label is already over the sibling above, and chooses nothing yet
        const slipped = [from[0] + 8, from[1] + 6];
        await slide(t, [from], [slipped]);
        let label = await carried(t);
        assert.ok(label && label.text === second && label.children === 0 && !label.returning, device + ": the label " + JSON.stringify(label));
        assert.deepEqual(await marks(t), [], device + ": nothing is chosen within 24px of the start");
        // The label onto the left half of the node above: it goes just above that node. The finger is not on that node
        const above = await fingerFor(t, first, 0.1);
        await slide(t, [slipped], [above]);
        label = await carried(t);
        // 12px above the finger and 24px to its left where there is room; never out of the map (6px inside its edges)
        const room = await t.state();
        const middle = Math.max(room.left + 6 + label.w / 2, Math.min(above[0] - 24, room.left + room.width - 6 - label.w / 2));
        assert.ok(Math.abs(label.x - middle) <= 1 && label.left >= 5 && label.right >= 5 && Math.abs(label.bottom - (above[1] - 12)) <= 1, device + ": above and left of the finger " + JSON.stringify([label, above, middle]));
        assert.deepEqual(await marks(t), [[first, "before", true]], device + ": the place is marked as on desktop");
        const under = await t.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".mind-sweeper-node")?.children[3].textContent.trim().split("\n")[0] ?? null, above);
        assert.notEqual(under, first, device + ": the finger itself is not on the node that takes the drop");
        // Obsidian would not ask for a menu after a move; even if it did, none opens
        await obsidianAsksMenu(t, above[0], above[1]);
        await t.fingers("touchEnd", []);
        await t.wait(500);
        let now = await t.state();
        assert.equal(now.text, original.text.replace(`- ${first}\n- ${second}`, `- ${second}\n- ${first}`), device + ": moved above");
        assert.deepEqual([now.selected, (await menuOf(t)).count, await carried(t), now.editing], [[second], menus, null, false], device + ": after the drop");
        await tapHistory(t, "undo");
        await t.wait(400);
        assert.equal((await t.state()).text, original.text, device);

        // The left edge of the label in the right half of a node: it becomes its last child. The rest of the label lies on the
        // children of that node, and the node at the left end of the label is the one chosen
        const start = await center(t, first, 0.1);
        await t.fingers("touchStart", [start]);
        await t.wait(600);
        const aside = [start[0] + 30, start[1] + 30];
        await slide(t, [start], [aside]);
        const onto = await fingerFor(t, "目的", 0.8);
        await slide(t, [aside], [onto]);
        assert.deepEqual(await marks(t), [["目的", "child", true]], device);
        // Having gone far enough once, the label goes on choosing when the finger comes back to where it began
        await slide(t, [onto], [start]);
        await slide(t, [start], [onto]);
        assert.deepEqual(await marks(t), [["目的", "child", true]], device + ": back and forth");
        await t.fingers("touchEnd", []);
        await t.wait(500);
        now = await t.state();
        assert.equal(now.text, original.text.replace(`- ${first}\n- ${second}`, `- ${second}\n- ${first}`), device + ": moved to the end of the children");
        await tapHistory(t, "undo");
        await t.wait(400);

        // The label on no node: the label goes back to the node, nothing changes and no menu opens
        const again = await center(t, second, 0.1);
        const [gx, gy] = await t.background();
        await t.fingers("touchStart", [again]);
        await t.wait(600);
        await slide(t, [again], [[gx, gy]]);
        assert.deepEqual(await marks(t), [], device + ": over the background no place is marked");
        await t.fingers("touchEnd", []);
        await t.wait(60);
        label = await carried(t);
        assert.ok(label && label.returning, device + ": the label is on its way back");
        await t.wait(400);
        now = await t.state();
        assert.deepEqual([await carried(t), now.text === original.text, (await menuOf(t)).count, await lifted(t)], [null, true, menus, 0], device + ": dropped on nothing");

        // Lifted after a slip: nothing moves, and the label goes back
        await bringIn(t, second);
        const slip = await center(t, second, 0.1);
        await t.fingers("touchStart", [slip]);
        await t.wait(600);
        await slide(t, [slip], [[slip[0] + 8, slip[1] + 6]]);
        assert.ok(await carried(t), device + ": carried after a slip");
        await t.fingers("touchEnd", []);
        await t.wait(500);
        now = await t.state();
        assert.deepEqual([await carried(t), now.text === original.text, (await menuOf(t)).count], [null, true, menus], device + ": a slip moves nothing");

        // Moved before half a second has passed: the view pans, as before
        await bringIn(t, second);
        const still = await t.state();
        const quick = await center(t, second, 0.1);
        await t.fingers("touchStart", [quick]);
        await t.wait(200);
        await slide(t, [quick], [[quick[0], quick[1] + 60]]);
        assert.equal(await carried(t), null, device + ": not carried");
        await t.fingers("touchEnd", []);
        await t.wait();
        now = await t.state();
        assert.deepEqual([Math.round(now.ty - still.ty), now.text === original.text], [60, true], device + ": panned");

        // A second finger while a node is carried: the node is put down where it was, and the selection is as before
        const selected = now.selected;
        await bringIn(t, first);
        const hold = await center(t, first, 0.1);
        const to = await center(t, "目的", 0.8);
        await t.fingers("touchStart", [hold]);
        await t.wait(600);
        await slide(t, [hold], [to]);
        assert.ok(await carried(t), device);
        await t.fingers("touchStart", [to, [gx, gy]]);
        await t.wait(100);
        assert.deepEqual([await carried(t), await lifted(t)], [null, 0], device + ": cancelled");
        await t.fingers("touchEnd", []);
        await t.wait();
        now = await t.state();
        assert.deepEqual([now.text === original.text, now.selected, (await menuOf(t)).count], [true, selected, menus], device + ": after the second finger");
      });
    }
  });

  await step("Phone: the label of a node carried by a finger is drawn at the zoom of the map, at most 180px wide on screen, and stays 12px above the finger; the label of the mouse on desktop keeps its size", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = await t.state();
      const title = "Markdown をそのままマップで編集する";
      // Lifts the node, lets the finger slip (so that nothing is chosen), measures the label and puts the node down
      const measure = async () => {
        await bringIn(t, title);
        const from = await center(t, title, 0.1);
        const to = [from[0] + 8, from[1] + 6];
        await t.fingers("touchStart", [from]);
        await t.wait(600);
        await slide(t, [from], [to]);
        const label = await carried(t);
        await t.fingers("touchEnd", []);
        await t.wait(400);
        return { h: label.h, w: label.w, gap: to[1] - label.bottom, scale: (await t.state()).scale };
      };
      const pinch = async (from, to) => {
        const [x, y] = await t.background();
        await t.fingers("touchStart", [[x, y], [x + from, y]]);
        await slide(t, [[x, y], [x + from, y]], [[x, y], [x + to, y]]);
        await t.fingers("touchEnd", []);
        await t.wait(300);
      };
      const one = await measure();
      await pinch(50, 100);
      const two = await measure();
      await pinch(100, 25);
      const half = await measure();
      assert.ok(Math.abs(two.scale / one.scale - 2) < 0.05 && Math.abs(half.scale / one.scale - 0.5) < 0.05, "zoomed " + JSON.stringify([one, two, half]));
      assert.ok(Math.abs(two.h / one.h - two.scale / one.scale) < 0.05, "twice as high at twice the zoom " + JSON.stringify([one, two]));
      assert.ok(Math.abs(half.h / one.h - half.scale / one.scale) < 0.05, "half as high at half the zoom " + JSON.stringify([one, half]));
      // The long name is cut at 180px on screen at any zoom, and the distance from the finger does not follow the zoom
      for (const m of [one, two, half]) assert.ok(m.w <= 180.5 && Math.abs(m.gap - 12) <= 1, "width and distance " + JSON.stringify(m));
      assert.ok(Math.abs(one.w - 180) <= 0.5 && Math.abs(two.w - 180) <= 0.5, "cut at 180px " + JSON.stringify([one, two]));
      assert.equal((await t.state()).text, original.text);
    });
    // The mouse on desktop: the same height at two zooms
    const heights = [];
    for (const wheel of [0, -300]) {
      await resetView();
      if (wheel) {
        await page.mouse.move(700, 400);
        await page.keyboard.down("Control");
        await page.mouse.wheel(0, wheel);
        await page.keyboard.up("Control");
        await settle();
      }
      const c = await need("Git の差分を小さく保つ");
      await page.mouse.move(c.x + 10, c.y + c.h / 2);
      await page.mouse.down();
      await page.mouse.move(c.x + 60, c.y + c.h / 2 + 40, { steps: 4 });
      heights.push(await page.evaluate(() => [document.querySelector(".mind-sweeper-ghost").getBoundingClientRect().height, document.querySelector(".mind-sweeper-world").style.transform.replace(/.*scale/, "")]));
      // Back on itself: nothing moves
      await page.mouse.move(c.x + 10, c.y + c.h / 2, { steps: 4 });
      await page.mouse.up();
    }
    await resetView();
    assert.ok(heights[0][0] === heights[1][0] && heights[0][1] !== heights[1][1], "the mouse's label " + JSON.stringify(heights));
  });

  await step("Phone: while a finger carries a node at an edge of the map the view scrolls slowly at a constant speed, and stops when the finger leaves the edge or is lifted; a finger that only pans does not scroll it", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = await t.state();
      const from = await center(t, "Git の差分を小さく保つ", 0.1);
      const edge = [original.left + original.width - 20, from[1]];
      await t.fingers("touchStart", [from]);
      await t.wait(600);
      await slide(t, [from], [edge]);
      const a = await t.state();
      await t.wait(500);
      const b = await t.state();
      await t.wait(500);
      const c = await t.state();
      // About 260px a second, to the left, and no faster in the second half than in the first
      const [d1, d2] = [a.tx - b.tx, b.tx - c.tx];
      assert.ok(d1 > 80 && d1 < 200 && d2 > 80 && d2 < 200 && Math.abs(d1 - d2) < 50, `scrolled ${d1} and then ${d2}`);
      assert.equal(c.ty, a.ty);
      // Back from the edge: it stops
      const inside = [original.left + original.width / 2, from[1] + 200];
      await slide(t, [edge], [inside]);
      const d = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, d.tx, "stopped away from the edge");
      // To the bottom edge, and lifted there: it stops, and nothing moved in the note
      const low = [inside[0], original.top + original.height - 20];
      await slide(t, [inside], [low]);
      await t.wait(300);
      const e = await t.state();
      assert.ok(e.ty < d.ty - 30, "scrolled up at the bottom edge: " + (d.ty - e.ty));
      await t.fingers("touchEnd", []);
      await t.wait(400);
      const f = await t.state();
      await t.wait(300);
      const g = await t.state();
      assert.deepEqual([g.tx, g.ty, g.text === original.text], [f.tx, f.ty, true], "stopped when lifted");

      // A pan that ends at the edge carries no node, so nothing scrolls
      const [x, y] = await t.background();
      await t.fingers("touchStart", [[x, y]]);
      await slide(t, [[x, y]], [[original.left + original.width - 10, y]]);
      const h = await t.state();
      await t.wait(400);
      assert.equal((await t.state()).tx, h.tx);
      await t.fingers("touchEnd", []);
    });
  });

  await step("Tablet and phone: a pen follows the rules of a finger (no edit by a second tap or a long press, a drag from a node pans, a held pen opens the node's menu); a mouse on a tablet keeps the rules of desktop", async () => {
    for (const device of ["tablet", "phone"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        const original = await t.state();
        const leaf = "Markdown をそのままマップで編集する";
        const b = await t.box(leaf);
        const [x, y] = [Math.round(b.x + 20), Math.round(b.y + b.h / 2)];
        const penTap = async () => {
          await t.pen("mousePressed", x, y);
          await t.pen("mouseReleased", x, y);
          await t.wait(150);
        };
        await penTap();
        await penTap();
        let now = await t.state();
        assert.deepEqual([now.selected, now.editing], [[leaf], false], device + ": tapped twice with the pen");
        // Held: no input field; Obsidian then asks for a menu, and it is the menu of the node under the pen
        const other = await t.box("目的");
        const [ox, oy] = [Math.round(other.x + 20), Math.round(other.y + other.h / 2)];
        const count = (await menuOf(t)).count;
        await t.pen("mousePressed", ox, oy);
        await t.wait(850);
        assert.equal((await t.state()).editing, false, device + ": held with the pen");
        await t.page.evaluate(
          ([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })),
          [ox, oy],
        );
        await t.pen("mouseReleased", ox, oy);
        await t.wait();
        const menu = await menuOf(t);
        now = await t.state();
        assert.deepEqual([menu.count, menu.items.includes("子ノードを追加"), now.selected, now.editing], [count + 1, true, ["目的"], false], device + ": the pen's menu");
        // A drag from a node pans and moves no node
        await t.pen("mousePressed", x, y);
        for (let i = 1; i <= 5; i++) await t.pen("mouseMoved", x, y - i * 20);
        await t.wait(150);
        await t.pen("mouseReleased", x, y - 100);
        await t.wait(600);
        now = await t.state();
        assert.deepEqual([now.text === original.text, now.selected, now.tx], [true, ["目的"], original.tx], device + ": dragged with the pen");
        assert.ok(now.ty <= original.ty - 100, device + ": the view panned " + (now.ty - original.ty));
      });
    }
    // A mouse on a tablet: a second click on a selected node without children edits, as on desktop
    await withTouch(820, 1180, "tablet", async (t) => {
      const b = await t.box("Markdown をそのままマップで編集する");
      await t.page.mouse.click(b.x + 20, b.y + b.h / 2);
      await t.wait();
      await t.page.mouse.click(b.x + 20, b.y + b.h / 2);
      await t.wait();
      assert.equal((await t.state()).editing, true);
    });
  });

  await step("Phone: on a quote Enter in the multi-line field adds a line and Edit commits", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const original = await t.state();
      const quote = "引用はまとめて 1 つ";
      await bringIn(t, quote);
      await t.tapNode(quote);
      assert.deepEqual((await t.state()).selected, [quote]);
      await tapEdit(t, "edit");
      await t.wait();
      assert.equal(await openField(t), "> " + quote);
      await t.page.keyboard.press("Enter");
      await t.page.keyboard.type("> 二行目");
      assert.equal((await t.state()).editing, true, "Enter did not commit");
      await tapEdit(t, "edit");
      await t.wait();
      const now = await t.state();
      assert.equal(now.editing, false);
      assert.equal(now.text, original.text.replace("> " + quote, "> " + quote + "\n> 二行目"));
    });
  });

  await step("Phone: when the on-screen keyboard covers the node being edited, the view moves it above the keyboard, and does not jump back when the keyboard goes", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const low = "モバイル対応";
      await t.tapNode(low);
      const b = await t.box(low);
      assert.ok(b.y > 500, "the node is in the lower half: " + b.y);
      await tapEdit(t, "edit");
      await t.wait();
      const before = await t.state();
      assert.equal(before.editing, true);
      // The keyboard comes up: the page keeps its size, only what can be seen shrinks to the upper 420px
      const keyboard = (height) =>
        t.page.evaluate((height) => {
          if (height) Object.defineProperty(window.visualViewport, "height", { get: () => height, configurable: true });
          else delete window.visualViewport.height;
          window.visualViewport.dispatchEvent(new Event("resize"));
        }, height);
      await keyboard(420);
      await t.wait(600);
      const up = await t.state();
      const bottom = b.y + b.h + (up.ty - before.ty);
      assert.ok(bottom <= 420 - 20 && bottom > 200, `the node ends at ${bottom}`);
      assert.equal(up.editing, true);
      await keyboard(0);
      await t.wait(600);
      const down = await t.state();
      assert.deepEqual([down.tx, down.ty], [up.tx, up.ty], "no jump back");
    });
    // Without an input field the view is left alone
    await withTouch(390, 844, "phone", async (t) => {
      const before = await t.state();
      await t.page.evaluate(() => {
        Object.defineProperty(window.visualViewport, "height", { get: () => 420, configurable: true });
        window.visualViewport.dispatchEvent(new Event("resize"));
      });
      await t.wait(400);
      const after = await t.state();
      assert.deepEqual([after.tx, after.ty], [before.tx, before.ty]);
    });
  });

  await step("Phone: the buttons at the bottom left and the messages sit above Obsidian's navigation bar when it floats over the pane, and come down when it is hidden or absent", async () => {
    await withTouch(390, 844, "phone", async (t) => {
      const bottoms = () =>
        t.page.evaluate(() => {
          const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
          // The box of the messages is made with the first message: an empty one stands in for it
          const host = document.querySelector(".mind-sweeper-root");
          if (!host.querySelector(":scope > .mind-sweeper-toasts")) host.appendChild(Object.assign(document.createElement("div"), { className: "mind-sweeper-toasts" }));
          const of = (sel) => Math.round(root.bottom - host.querySelector(":scope > " + sel).getBoundingClientRect().bottom);
          return { history: of(".mind-sweeper-history"), edit: of(".mind-sweeper-edit-buttons"), toasts: of(".mind-sweeper-toasts"), root: Math.round(root.bottom) };
        });
      const plain = await bottoms();
      assert.deepEqual([plain.history, plain.edit, plain.toasts], [12, 12, 44], "no bar");
      // Obsidian's bar: 52px high, floating 33px above the bottom of the screen, over the pane
      await t.page.evaluate(() => {
        const bar = document.createElement("div");
        bar.className = "mobile-navbar";
        bar.style.cssText = "position:fixed;left:16px;right:16px;bottom:33px;height:52px;transition:translate .1s";
        document.body.appendChild(bar);
        document.body.classList.add("is-floating-nav");
      });
      await t.wait(100);
      const lifted = await bottoms();
      const covered = lifted.root - (844 - 33 - 52);
      assert.ok(covered >= 52, "the pane runs behind the bar: " + covered);
      assert.deepEqual([lifted.history, lifted.edit, lifted.toasts], [12 + covered, 12 + covered, 44 + covered], "above the bar");
      // The buttons still work up there
      await t.tapNode("モバイル対応");
      await tapEdit(t, "edit");
      await t.wait();
      assert.equal((await t.state()).editing, true, "Edit pressed above the bar");
      await tapEdit(t, "edit");
      await t.wait();
      // Obsidian slides the bar out (as it does while the keyboard is open): measured again once it has gone
      await t.page.evaluate(() => {
        document.querySelector(".mobile-navbar").style.translate = "0 85px";
        document.body.classList.add("is-hidden-nav");
      });
      await t.wait(700);
      const hidden = await bottoms();
      assert.deepEqual([hidden.history, hidden.edit, hidden.toasts], [12, 12, 44], "the bar is hidden");
      await t.page.evaluate(() => {
        document.querySelector(".mobile-navbar").style.translate = "";
        document.body.classList.remove("is-hidden-nav");
      });
      await t.wait(700);
      assert.equal((await bottoms()).history, 12 + covered, "the bar is back");
      // A bar that is not displayed (a tablet) covers nothing
      await t.page.evaluate(() => {
        document.querySelector(".mobile-navbar").style.display = "none";
        document.body.classList.add("is-tablet");
      });
      await t.wait(100);
      assert.equal((await bottoms()).history, 12, "the bar is not displayed");
    });
  });

  await browser.close();
  assert.deepEqual(failures, [], "some checks failed");
  assert.deepEqual(errors, [], "errors in the console");
  console.log(`e2e: ${checks} checks passed`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
