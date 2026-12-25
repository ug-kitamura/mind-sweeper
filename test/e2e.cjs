// ブラウザ（Playwright + Chromium）でプラグインの操作を一通り確認する。
// 実行: node test/e2e.cjs [スクリーンショットの出力先]
// 確認の項目は openspec/specs/ の Scenario に沿っている。
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { chromium } = require("playwright");

const shots = process.argv[2] || path.join(__dirname, ".out");
const url = "file://" + path.join(__dirname, "harness.html");

let checks = 0;
let dump = null;
/** E2E_KEEP_GOING=1 のときは、失敗しても先へ進み、最後にまとめて失敗にする（直す所を一度に洗い出すため）。 */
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
    logLevel: "warning",
  });

  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1400, height: 820 },
    // メニューの「コピー」「貼り付け」が使うクリップボードを許可する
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
  /** Obsidian の通知の数。プラグインは使わないので、いつも 0 のはず。 */
  const notices = () => page.evaluate(() => window.h.log.notices.length);
  /** マップの右下に出たメッセージの数（消えた物も数える）。 */
  const messages = () => page.evaluate(() => window.h.log.toasts.length);
  /** 今、右下に出ているメッセージ（消えかけは除く）。 */
  const shownMessages = () => page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-root > .mind-sweeper-toasts > .mind-sweeper-toast:not(.is-leaving)")].map((t) => t.textContent));
  const settle = () => page.waitForTimeout(260);
  // ノードは、文字の 1 行目で探す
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
        // チェックの四角。無ければ null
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
  /** そのノードを選ぶ。すでに選んでいるノードをクリックすると開閉になるので、選んでいなければクリックする。 */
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
  /** 入力欄の行頭の記号を打ち替える。remove 文字ぶん消して、add を打つ。 */
  const retype = async (remove, add) => {
    await page.keyboard.press("Home");
    for (let i = 0; i < remove; i++) await page.keyboard.press("Delete");
    await page.keyboard.type(add);
  };
  /** 右端の丸の大きさ（px）。消えていれば 0。 */
  const foldSize = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      const style = getComputedStyle(el.querySelector(".mind-sweeper-fold"), "::before");
      // 消えているとき（不透明度 0）は 0 とする
      return Number(style.opacity) === 0 ? 0 : parseFloat(style.width);
    }, title);
  const fieldText = () => page.evaluate(() => document.querySelector(".mind-sweeper-title.mind-sweeper-field")?.textContent ?? null);
  const pan = () =>
    page.evaluate(() => {
      const m = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform);
      return { x: m.e, y: m.f };
    });
  /** 見えているノード全体の枠（ペーンの左上から）と、ペーンの大きさ、倍率。 */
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
  /** 「全体を表示」のあとの形: 余白 32px を残して全部が収まり、中央にある。縦か横がいっぱいか、倍率の上限（250%）。 */
  const assertFitted = (f, label) => {
    const slackX = f.vw - 64 - (f.right - f.left);
    const slackY = f.vh - 64 - (f.bottom - f.top);
    assert.ok(slackX > -2 && slackY > -2, label + " 収まっている: " + JSON.stringify(f));
    assert.ok(Math.abs(f.scale - 2.5) < 0.001 || Math.min(slackX, slackY) < 3, label + " いっぱいまで: " + JSON.stringify(f));
    assert.ok(Math.abs((f.left + f.right) / 2 - f.vw / 2) < 2 && Math.abs((f.top + f.bottom) / 2 - f.vh / 2) < 2, label + " 中央: " + JSON.stringify(f));
  };
  /**
   * 表示を、ノートを初めて開いたときの形（全体が収まる。100% より大きくはしない）に戻す。
   * 「全体を表示」のボタンは、ペーンいっぱいまで拡大するので、このあとノードを足す場面の前には使わない。選択はルートに戻る。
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
    assert.equal(b.length, a.length, "行数が変わっている");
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
  // 失敗のあとに続けるとき（E2E_KEEP_GOING=1）は、入力や選択を片付けて、元のテキストまで戻す
  recover = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    for (let i = 0; i < 60 && (await text()) !== SAMPLE; i++) await page.keyboard.press("Control+z");
  };

  // ---------- markdown-node-mapping / map-appearance ----------
  await step("読み込んだ直後は元のテキストと完全に同じで、保存も要求しない", async () => {
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), 0);
    assert.equal(await page.locator(".mind-sweeper-node").count(), 30);
    assert.equal(await selected(), "検討メモ");
  });
  await page.screenshot({ path: path.join(shots, "01-light.png") });

  await step("種類ごとにノードになる。ラベルはバレットの丸と番号だけ", async () => {
    assert.equal((await need("目的")).level, "1");
    assert.equal((await need("ノードになるもの")).level, "2");
    assert.equal((await need("Git の差分を小さく保つ")).label, "bullet");
    // 見出し・文・コード・引用・表にはラベルを付けない
    for (const t of ["目的", "ノードになるもの", "見出しと箇条書きと文。", "# これはコメント", "種類単位見出し1 行", "引用はまとめて 1 つ"]) {
      const b = await need(t);
      assert.equal(b.label, "", t);
      assert.equal(b.labelText, "", t);
      assert.equal(await page.locator(".mind-sweeper-node", { hasText: t }).first().locator(".mind-sweeper-label:visible").count(), 0, t);
    }
    assert.equal((await need("コードと表はまとめて 1 つ。")).kind, "text");
    // 番号だけは実際の数字を出す
    assert.equal((await need("箇条書き")).labelText, "2.");
    assert.equal((await need("# これはコメント")).kind, "code");
    assert.equal((await need("種類単位見出し1 行")).kind, "table");
    assert.equal((await need("引用はまとめて 1 つ")).kind, "quote");
    assert.equal((await need("Shift+Enter: 上に足す")).kind, "bullet");
    // ルートにはラベルを付けない
    assert.equal((await need("検討メモ")).labelText, "");
    // 表は表の形で見せる
    assert.equal(await page.locator(".mind-sweeper-kind-table table tr").count(), 2);
  });

  await step("バレットの丸と番号は、文字より少し小さく、少し薄いグレーで、文字との間を詰める", async () => {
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
      // 丸の右の文字の、1 行目の並ぶ線（ベースライン）の高さ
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
        // 丸の中心が、ベースラインからどれだけ上にあるか
        dotRise: baseline - (dotBox.top + dotBox.height / 2),
        numberSize: parseFloat(getComputedStyle(number).fontSize),
        numberColor: getComputedStyle(number).color,
        // 番号と、その右の文字の 1 行目の、上下の中央のずれ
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
        // 丸の右端から文字の左端まで
        gap: node.children[3].getBoundingClientRect().left - bullet.getBoundingClientRect().right,
      };
    });
    assert.ok(Math.abs(look.dot - look.base * 0.3) < 0.01, "丸の大きさ: " + look.dot);
    // 丸は SVG の円で、縦と横が同じ長さ（CSS の角丸の四角は、端数の大きさで楕円になる）
    assert.ok(look.dotShape && Math.abs(look.dotShape[0] - look.dotShape[1]) < 0.01, "丸の形: " + look.dotShape);
    assert.ok(Math.abs(look.dotHeight - look.dot) < 0.01);
    // 丸の中心は、文字の並ぶ線から 0.38em ほど上（行の箱の中央ではなく、文字に合わせる）
    assert.ok(Math.abs(look.dotRise - look.base * 0.38) < 0.6, "丸の高さ: " + look.dotRise + " / " + look.base);
    assert.equal(look.dotColor, look.muted);
    assert.ok(Math.abs(look.numberSize - look.base * 0.92) < 0.01, "番号の大きさ: " + look.numberSize);
    assert.equal(look.numberColor, look.muted);
    assert.notEqual(look.numberColor, look.text);
    assert.ok(Math.abs(look.numberOffset) < 1.5, "番号と文字の高さのずれ: " + look.numberOffset);
    assert.ok(look.gap <= 4.01, "文字との間: " + look.gap);
  });

  await step("すべてのノードが重ならず、ルートの右側に並ぶ", async () => {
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
    // 第 1 階層は、ファイルの順に上から並ぶ
    const ys = [];
    for (const t of ["社内向けマインドマップツールの検討メモ。", "目的", "仕様", "操作", "今後"]) ys.push((await need(t)).y);
    assert.deepEqual([...ys].sort((a, b) => a - b), ys);
  });

  await step("枝は色分けせず、選んでいるノードだけ色が付く", async () => {
    const strokes = await page.evaluate(() => [...new Set([...document.querySelectorAll(".mind-sweeper-edge")].map((p) => getComputedStyle(p).stroke))]);
    assert.equal(strokes.length, 1);
    await click("仕様");
    await click("見出しと箇条書きと文。");
    const bg = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".mind-sweeper-node")].map((n) => [n.dataset.kind, getComputedStyle(n).backgroundColor, n.children[3].textContent]),
      );
    const white = "rgb(255, 255, 255)";
    // 見出しは背景の色（白）で塗る。ほかは、選んでいるノードだけ色が付く
    for (const [kind, color, title] of await bg()) {
      if (kind === "root") continue;
      if (kind === "heading") assert.equal(color, white, title);
      else assert.equal(color !== "rgba(0, 0, 0, 0)", title === "見出しと箇条書きと文。", title);
    }
    // 選んでいる見出しは、ほかのノードと同じ選択の色になる
    await click("仕様");
    const chosen = (await bg()).filter(([kind, color]) => kind === "heading" && color !== white);
    assert.deepEqual(chosen.map((c) => c[2]), ["仕様"]);
  });

  await step("文字の大きさはルートも見出しも文も表も同じ。見出しは角の丸い枠で囲み、ルートは楕円に白抜きの太字", async () => {
    const base = (await need("Git の差分を小さく保つ")).fontSize;
    for (const t of ["見出しと箇条書きと文。", "書き戻し", "仕様", "検討メモ", "種類単位見出し1 行", "# これはコメント", "引用はまとめて 1 つ"]) {
      assert.equal((await need(t)).fontSize, base, t);
    }
    // コード・引用・表の中の文字も、同じ大きさ・同じ書体・同じ行の高さ（Obsidian やテーマが付ける指定は使わない）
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
    // コードだけは等幅で、少し小さい（等幅の文字は同じ大きさでも大きく見えるため）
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
    // 見出しは # の数によらず同じ見た目: アクセント色の 1px の枠、角は丸く、中は背景の色、太字にしない
    assert.deepEqual(style.h1, style.h2);
    assert.equal(style.h1.border, "1px 1px 1px 1px");
    assert.equal(style.h1.borderColor, style.accent);
    assert.ok(style.h1.radius >= 4 && style.h1.radius < 12);
    assert.equal(style.h1.bg, "rgb(255, 255, 255)");
    assert.equal(style.h1.weight, 400);
    // 編集中も同じ大きさ
    await select("仕様");
    await key("F2");
    assert.equal(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".mind-sweeper-title.mind-sweeper-field")).fontSize)), base);
    await key("Escape");
  });

  await step("文字の中のリンクは太字にしない", async () => {
    const weights = await page.evaluate(() => {
      const link = document.querySelector(".mind-sweeper-title a.internal-link");
      return [getComputedStyle(link).fontWeight, getComputedStyle(link.closest(".mind-sweeper-node")).fontWeight];
    });
    assert.deepEqual(weights, ["400", "400"]);
  });

  await step("1 行に全角 50 文字まで収め、それより長い文字は折り返す。設定で変えられる", async () => {
    const width = () => page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-kind-bullet .mind-sweeper-title")).maxWidth);
    const base = (await need("Git の差分を小さく保つ")).fontSize;
    assert.equal(await width(), base * 50 + "px");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-block")).maxWidth), base * 50 + "px");
    await page.evaluate(async () => {
      window.h.plugin.data.nodeMaxChars = 20;
      await window.h.plugin.saveSettings();
    });
    assert.equal(await width(), base * 20 + "px");
    // 長い文字はノードの中で折り返す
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

  /** 下線と枝が 1 本の線としてつながっているか。ずれの最大値（px）を返す。 */
  const joints = () =>
    page.evaluate(() => {
      const world = document.querySelector(".mind-sweeper-world");
      const scale = new DOMMatrix(getComputedStyle(world).transform).a;
      const geo = new Map();
      for (const el of document.querySelectorAll(".mind-sweeper-node")) {
        const m = new DOMMatrix(el.style.transform);
        const r = el.getBoundingClientRect();
        // 枠で囲むノード（ルートと見出し）は下線が無く、枝は枠の左右の中央につながる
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
        // M x1,y1 C a,b c,d x2,y2 H x3（枠で囲むノードには、下線の H が無い）
        const [x1, y1, c1x, c1y, c2x, c2y, x2, y2, x3] = n;
        const g = geo.get(path.dataset.id);
        // 枝は両端で水平になる（下線となめらかにつながる）。制御点は、端から幅の 5〜9 割の所で、上下に離れた相手ほど遠い
        const k = (c1x - x1) / (x2 - x1);
        if (Math.abs(c1y - y1) > 0.001 || Math.abs(c2y - y2) > 0.001 || Math.abs(x2 - c2x - (c1x - x1)) > 0.02) bend = false;
        if (k < 0.49 || k > 0.79) bend = false;
        curves.push([Math.abs(y2 - y1) / (x2 - x1), k]);
        const len = path.getTotalLength();
        const from = path.getPointAtLength(0);
        const anchor = (p) => (p.boxed ? p.y + p.h / 2 : p.y + p.h - 0.5);
        // 始点に、同じ高さで終わる線（親の下線）か、親の枠の右端の中央があること
        const starts = [...geo.values()].some((p) => Math.abs(p.x + p.w - x1) < 0.02 && Math.abs(anchor(p) - y1) < 0.02);
        if (!starts) worst = Math.max(worst, 1);
        const tail = g.boxed ? (x3 === undefined ? 0 : 1) : Math.abs(g.x + g.w - x3);
        worst = Math.max(worst, Math.abs(g.x - x2), Math.abs(anchor(g) - y2), tail, Math.abs(from.x - x1), len > 0 ? 0 : 1);
        // 100% のとき、下線は画面のピクセルの境目に乗る
        grid = Math.max(grid, Math.abs(g.y + g.h - Math.round(g.y + g.h)), Math.abs(g.x - Math.round(g.x)));
      }
      const m = new DOMMatrix(getComputedStyle(world).transform);
      // 上下に離れた相手ほど、制御点が遠い（角が丸い）
      curves.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < curves.length; i++) if (curves[i][1] < curves[i - 1][1] - 0.01) bend = false;
      const ks = curves.map((c) => c[1]);
      return { count: paths.length, nodes: geo.size, worst, grid, bend, minK: Math.min(...ks), maxK: Math.max(...ks), scale, tx: m.e, ty: m.f };
    });

  await step("ノードの下線と枝は 1 本の線で、つなぎ目がずれない", async () => {
    const j = await joints();
    assert.equal(j.count, j.nodes - 1, "ルート以外のノードに 1 本ずつ");
    assert.ok(j.worst < 0.02, "つなぎ目のずれ: " + j.worst);
    // 枝は下線と水平につながり、近い相手にはゆるい S 字、上下に離れた相手には角の丸い線になる
    assert.ok(j.bend, "枝の曲げ方");
    assert.ok(j.minK < 0.55 && j.maxK > 0.74 && j.maxK < 0.79, `制御点の位置: ${j.minK} 〜 ${j.maxK}`);
    assert.equal(j.scale, 1);
    assert.ok(j.grid < 0.01, "ピクセルの境目からのずれ: " + j.grid);
    assert.equal(j.tx, Math.round(j.tx));
    assert.equal(j.ty, Math.round(j.ty));
    // 下線は HTML の枠線では描かない
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-kind-bullet")).borderBottomColor), "rgba(0, 0, 0, 0)");
  });

  // ---------- keyboard-operations: 矢印 ----------
  await step("→: 開いたノードでは縦にいちばん近い子へ、末端では表示を送る", async () => {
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

  await step("→: 折りたたまれたノードでは開くだけ", async () => {
    await select("キーボード");
    await key("Space");
    assert.ok((await need("キーボード")).cls.includes("is-collapsed"));
    assert.equal(await box("F2: 編集"), null);
    await key("ArrowRight");
    assert.equal(await selected(), "キーボード");
    assert.ok(await box("F2: 編集"));
  });

  await step("←: 親へ。ルートでは表示を送る", async () => {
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

  await step("↑↓: 兄弟へ。親をまたいで同じ階層へ", async () => {
    await select("Enter: 兄弟ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "Tab: 子ノード");
    // 親（キーボード）の 1 つ上の兄弟は無いので、その上の枝（仕様）の同じ階層まで行く
    await key("ArrowUp");
    assert.equal(await selected(), "変更のない部分は 元のまま 出力する。");
    await key("ArrowDown");
    assert.equal(await selected(), "Tab: 子ノード");
    await select("F2: 編集");
    await key("ArrowDown");
    assert.equal(await selected(), "ドラッグで移動");
  });

  await step("↑↓: 同じ階層が見えていない枝では、見えている中のいちばん深いノードへ", async () => {
    await select("Shift+Enter: 上に足す");
    await key("ArrowDown");
    assert.equal(await selected(), "F2: 編集"); // 下の兄弟の枝に 4 段目が無い
    // 上の枝が折りたたまれている: 閉じているそのノードへ
    await select("書き戻し");
    await key("Space");
    await select("Tab: 子ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "書き戻し");
    await key("Space");
    // 上の枝に同じ階層が無い: 浅い階層のノードへ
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
    assert.equal(await selected(), "自動で開く設定"); // 下の枝（今後）に 3 段目が無い
  });

  await step("↑↓: 端では表示を送る", async () => {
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

  await step("選択が画面の外へ出たら、見える所まで表示を送る", async () => {
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, -600);
    await settle();
    await select("目的");
    for (let i = 0; i < 3; i++) await key("ArrowDown");
    const b = await need("今後");
    assert.equal(await selected(), "今後");
    assert.ok(b.y > 0 && b.y + b.h < 820, "選んだノードが見えている");
    await resetView();
  });

  // ---------- keyboard-operations: 足す ----------
  await step("Enter で同じ種類の兄弟、Tab で子を足せる。見出しの下の最初の子は文になる", async () => {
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
    // 文に子を足すと、その文はバレットになり、子もバレットになる
    await key("Insert");
    assert.equal(await fieldText(), "- ");
    await type("孫");
    assert.equal((await need("前に入る")).kind, "bullet");
    const added = "\n## 新しい見出し\n\n子の文\n\n- 前に入る\n  - 孫\n\nその兄弟\n\n";
    const t = await text();
    assert.ok(t.includes("## 自動で開く設定\n" + added + "## モバイル対応\n"), t.slice(-220));
    assert.deepEqual(diff(SAMPLE, t.replace(added, "")), []);
  });

  await step("文の並びでは文が、番号の並びでは番号が足され、番号は振り直される", async () => {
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

  await step("入力中に Tab を押すと確定して子の入力に移る", async () => {
    await select("モバイル対応");
    await key("Enter");
    await type("親になる", "Tab");
    await type("その子");
    assert.ok((await text()).includes("## モバイル対応\n\n## 親になる\n\nその子\n\n## [[関連ノート]]"), (await text()).slice(-160));
  });

  await step("Esc や、ほかの場所のクリックでは、空のノードは作られない", async () => {
    const before = await text();
    const n = await saves();
    await key("Enter");
    await type("やめる", "Escape");
    assert.equal(await text(), before);
    assert.equal(await selected(), "その子");
    // 空の入力欄でも、記号だけの入力欄でも、Esc と、ほかの場所のクリックでは作らない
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

  await step("空の文を Enter で確定すると、「...」という文になる", async () => {
    const before = await text();
    await select("その子");
    await key("Enter");
    assert.equal(await fieldText(), "");
    await key("Enter");
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("## 親になる\n\nその子\n...\n\n## [[関連ノート]]"), (await text()).slice(-120));
    assert.equal(await selected(), "...");
    assert.equal((await need("...")).kind, "text");
    // 続けて足しても同じ
    await key("Enter");
    await key("Enter");
    assert.ok((await text()).includes("その子\n...\n...\n\n## [[関連ノート]]"), JSON.stringify((await text()).slice(-120)));
    // ふつうの文なので、打ち始めれば中身が置き換わる
    assert.equal(await selected(), "...");
    await page.keyboard.type("a");
    assert.equal(await fieldText(), "a");
    await key("Escape");
    for (let i = 0; i < 2; i++) await key("Control+z");
    assert.equal(await text(), before);
    // 既にある文も、中身を消して Enter で確定すると「...」になる。Esc では元のまま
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

  await step("記号だけの入力欄を Enter で確定すると、空のノードになる", async () => {
    const before = await text();
    await select("Tab: 子ノード");
    await key("Enter");
    assert.equal(await fieldText(), "- ");
    await key("Enter");
    assert.equal(await editing(), 0);
    assert.deepEqual(diff(before.replace("- Tab: 子ノード\n", "- Tab: 子ノード\n-\n"), await text()), []);
    // 空のノードが選ばれていて、そのまま打ち始められる
    assert.equal(await selected(), "");
    assert.equal((await need("")).label, "bullet");
    await page.keyboard.type("a");
    assert.equal(await fieldText(), "- a");
    await key("Escape");
    // 空のノードの下にも足せる
    await key("Tab");
    await type("子");
    assert.ok((await text()).includes("- Tab: 子ノード\n-\n  - 子\n- Enter: 兄弟ノード\n"), await text());
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), before);
    // 見出しと番号も、中身を消して空にできる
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
    // 文に「-」だけを書くと、空のバレットになる
    await select("見出しと箇条書きと文。");
    await key("F2");
    await page.keyboard.press("Control+a");
    await type("-");
    assert.ok((await text()).includes("## ノードになるもの\n\n-\n\n足した文\nコードと表はまとめて 1 つ。\n"), await text());
    await key("Control+z");
    assert.equal(await text(), before);
    // 記号だけにしても、ほかの場所のクリックでは空にしない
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

  await step("入力中のノードはファイルに書き出されない", async () => {
    const before = await text();
    await select("見出しと箇条書きと文。");
    await key("Tab");
    await page.keyboard.type("途中");
    assert.equal(await text(), before);
    await key("Escape");
    assert.equal(await text(), before);
    assert.equal((await need("見出しと箇条書きと文。")).kind, "text");
  });

  await step("折りたたまれたノードに子を足すと開く", async () => {
    await select("マウス");
    await key("Space");
    assert.equal(await box("ドラッグで移動"), null);
    await key("Tab");
    assert.equal(await editing(), 1);
    assert.ok(await box("ドラッグで移動"));
    await key("Escape");
  });

  await step("Undo を繰り返すと元のテキストに完全に戻り、Redo でやり直せる", async () => {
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

  // ---------- keyboard-operations: 編集への入り方 ----------
  await step("選んだまま打ち始めると、記号は残り、中身が打った文字に置き換わる", async () => {
    await select("Tab: 子ノード");
    await page.keyboard.type("k");
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- k");
    // 編集中は、ラベルを隠す（入力欄に記号が出ているため）
    assert.equal(await page.locator(".mind-sweeper-node.is-editing > .mind-sweeper-label:visible").count(), 0);
    await type("ey", "Escape");
    assert.equal(await text(), SAMPLE);
    assert.equal(await selected(), "Tab: 子ノード");
    await page.keyboard.type("N");
    await type("ew 中身");
    assert.deepEqual(diff(SAMPLE, await text()), [["- Tab: 子ノード", "- New 中身"]]);
    await undoAll();
  });

  await step("日本語入力で打ち始めると、記号だけの欄で編集に入る", async () => {
    await select("Tab: 子ノード");
    await page.evaluate(() => {
      const e = new KeyboardEvent("keydown", { key: "Process", isComposing: true, bubbles: true, cancelable: true });
      document.querySelector(".mind-sweeper-root").dispatchEvent(e);
      window.__prevented = e.defaultPrevented;
    });
    await settle();
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- ");
    assert.equal(await page.evaluate(() => window.__prevented), false, "変換中の文字を欄が受け取れるよう、既定の動作は止めない");
    await page.keyboard.insertText("かな");
    assert.equal(await fieldText(), "- かな");
    // 変換の確定の Enter では確定しない
    await page.evaluate(() => {
      const field = document.querySelector(".mind-sweeper-title.mind-sweeper-field");
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
    });
    assert.equal(await editing(), 1);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("F2 は記号も中身もそのままにして、カーソルを末尾に置く", async () => {
    await select("書き戻し");
    await key("F2");
    assert.equal(await fieldText(), "## 書き戻し");
    await type("の方針");
    assert.deepEqual(diff(SAMPLE, await text()), [["## 書き戻し", "## 書き戻しの方針"]]);
    await undoAll();
    // 何も変えずに確定しても、ファイルは変わらず保存も要求しない
    const n = await saves();
    await key("F2");
    await key("Enter");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("Backspace: 開いているノードは閉じ、閉じているノードと子のいないノードでは親へ移る", async () => {
    const n = await saves();
    await select("キーボード");
    await key("Backspace");
    assert.equal(await editing(), 0);
    assert.equal(await box("Tab: 子ノード"), null, "開いていたので閉じる");
    assert.equal(await selected(), "キーボード");
    await key("Backspace");
    assert.equal(await selected(), "操作", "閉じているので親へ");
    await select("キーボード");
    await key("Space");
    assert.ok(await box("Tab: 子ノード"));
    await select("Tab: 子ノード");
    await key("Backspace");
    assert.equal(await selected(), "キーボード", "子のいないノードでは親へ");
    // ルートは、開いていれば閉じ、閉じていれば何もしない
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

  await step("ダブルクリックは、クリック 2 回と同じ。選んでから、子のいないノードは編集に入り、子のあるノードは折りたたむ", async () => {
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

  // ---------- keyboard-operations: コード・引用・表 ----------
  await step("表は F2 か Alt+Enter で開き、Enter で確定、Alt+Enter で改行", async () => {
    await select("種類単位見出し1 行");
    await key("Alt+Enter");
    const area = page.locator("textarea.mind-sweeper-block-field");
    assert.equal(await area.count(), 1);
    assert.equal(await area.inputValue(), "| 種類 | 単位 |\n| --- | --- |\n| 見出し | 1 行 |");
    await area.fill("| 種類 | 単位 |\n| --- | --- |\n| 見出し | 一行 |");
    // 編集中の枠は 1 本だけ（入力欄には枠を重ねない）
    const frame = await page.evaluate(() => {
      const a = getComputedStyle(document.querySelector("textarea.mind-sweeper-block-field"));
      const n = getComputedStyle(document.querySelector(".mind-sweeper-node.is-editing-block"));
      return { area: a.borderTopWidth + " " + a.boxShadow + " " + a.outlineStyle, node: n.boxShadow };
    });
    assert.equal(frame.area, "0px none none");
    assert.notEqual(frame.node, "none");
    // 入力欄の文字は、周りのノードと同じ大きさ・同じ書体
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
    // Alt+Enter と Shift+Enter はノードの中での改行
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
    // コードの入力欄は、表示と同じ等幅の少し小さい文字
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

  await step("表の上では、打ち始めても編集に入らず、子も足せない", async () => {
    await select("種類単位見出し1 行");
    await page.keyboard.type("a");
    assert.equal(await editing(), 0);
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    const n = await messages();
    await key("Tab");
    assert.equal(await editing(), 0);
    // 何も起きないだけで、通知は出さない
    assert.equal(await messages(), n);
    assert.equal(await text(), SAMPLE);
  });

  // ---------- keyboard-operations: 削除、並べ替え、階層、種類 ----------
  await step("Delete で子ごと削除し、Ctrl+Z で完全に戻る", async () => {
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

  await step("Ctrl+上下で並べ替え、番号は振り直される", async () => {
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

  await step("Ctrl+→ でチャンクダウン、Ctrl+← でチャンクアップ", async () => {
    await select("F2: 編集");
    await key("Control+ArrowRight");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n  - F2: 編集\n"));
    assert.equal(await selected(), "F2: 編集");
    await key("Control+ArrowLeft");
    assert.equal(await text(), SAMPLE);
    // 上に兄弟がいなければ何も変わらない
    await select("Tab: 子ノード");
    const n = await saves();
    await key("Control+ArrowRight");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("動かしたノードの種類は保つ。書けない形になるときだけ変わり、Ctrl+Z で戻る", async () => {
    // バレットを見出しの並びへ上げると見出しになる
    await select("Enter: 兄弟ノード");
    await key("Control+ArrowLeft");
    assert.equal((await need("Enter: 兄弟ノード")).level, "2");
    assert.ok((await text()).includes("- Tab: 子ノード\n- F2: 編集\n\n## Enter: 兄弟ノード\n\n- Shift+Enter: 上に足す\n\n## マウス\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 見出しを箇条書きの下へ入れると、見出しのままではいられないのでバレットになる
    await select("マウス");
    await key("Control+ArrowRight");
    assert.equal((await need("マウス")).kind, "heading");
    await key("Control+z");
    await drag("マウス", "F2: 編集", "right");
    assert.equal((await need("マウス")).kind, "bullet");
    assert.ok((await text()).includes("- F2: 編集\n  - マウス\n    - ドラッグで移動\n    - ホイールでスクロール\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 見出しの下では、文をバレットの並びへ動かしても文のまま、バレットを文の並びへ動かしてもバレットのまま
    await drag("見出しと箇条書きと文。", "F2: 編集", "left");
    assert.equal((await need("見出しと箇条書きと文。")).kind, "text");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n\n見出しと箇条書きと文。\n\n- F2: 編集\n"), await text());
    await key("Control+z");
    await drag("Tab: 子ノード", "コードと表はまとめて 1 つ。", "left");
    assert.equal((await need("Tab: 子ノード")).kind, "bullet");
    assert.ok((await text()).includes("見出しと箇条書きと文。\n\n- Tab: 子ノード\n\nコードと表はまとめて 1 つ。\n"), await text());
    await key("Control+z");
    // 文の下にバレットを入れると、親の文がバレットになる。バレットの下に文を入れると、文がバレットになる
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

  await step("記号を打ち替えると種類が変わる。番号だけの書き換えは並びの順のまま", async () => {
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
    // 子は付いてくる
    await select("Enter: 兄弟ノード");
    await key("F2");
    await retype(1, "1.");
    await key("Enter");
    assert.ok((await text()).includes("1. Enter: 兄弟ノード\n   - Shift+Enter: 上に足す\n"), await text());
    await undoAll();
    // 番号つきは実際の番号を見せる。番号だけを書き換えても変わらない
    await select("箇条書き");
    const n = await saves();
    await key("F2");
    assert.equal(await fieldText(), "2. 箇条書き");
    await retype(1, "7");
    await key("Enter");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
  });

  await step("新しいノードの入力欄には、種類の記号が最初から入っている", async () => {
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
    // 新しいノードでも、記号を打ち替えれば種類が変わる
    await retype(1, "1.");
    await page.keyboard.press("End");
    await type("番号で足す");
    assert.ok((await text()).includes("- ホイールでスクロール\n\n1. 番号で足す\n"), await text());
    await undoAll();
  });

  await step("見出しの # を増やす・減らす・消すと、置き場所が変わる", async () => {
    // 1 つ増やす: すぐ上の兄弟の子の末尾へ（チャンクダウンと同じ）
    await select("マウス");
    await key("F2");
    await retype(0, "#");
    await key("Enter");
    assert.equal(await selected(), "マウス");
    assert.equal((await need("マウス")).level, "3");
    let t = await text();
    assert.ok(t.includes("- F2: 編集\n\n### マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n# 今後"), t);
    assert.ok((await need("マウス")).x > (await need("キーボード")).x + 50);
    // 1 つ減らす: 親のすぐ下の兄弟へ（チャンクアップと同じ）
    await key("F2");
    await retype(1, "");
    await key("Enter");
    t = await text();
    assert.ok(t.includes("- F2: 編集\n\n## マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n# 今後"), t);
    assert.ok(Math.abs((await need("マウス")).x - (await need("キーボード")).x) < 1);
    await undoAll();
    // - に変える: すぐ上の兄弟の枝の末尾のバレットになり、子も付いてくる
    await select("マウス");
    await key("F2");
    await retype(2, "-");
    await key("Enter");
    assert.equal((await need("マウス")).kind, "bullet");
    assert.ok((await text()).includes("- F2: 編集\n- マウス\n  - ドラッグで移動\n  - ホイールでスクロール\n\n# 今後"), await text());
    await undoAll();
    // バレットを見出しにする: 動くのはそのノードと子だけで、見出し以外の並びの後ろに置かれる
    await select("Enter: 兄弟ノード");
    await key("F2");
    await retype(1, "###");
    await key("Enter");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    assert.ok((await text()).includes("- Tab: 子ノード\n- F2: 編集\n\n### Enter: 兄弟ノード\n\n- Shift+Enter: 上に足す\n\n## マウス"), await text());
    await undoAll();
  });

  await step("チェックつきの項目: 四角、薄い文字と取り消し線、クリックと Ctrl+L と記号の書き換えで切り替え", async () => {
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
    assert.equal(b.label, "", "チェックつきのバレットには丸のラベルを付けない");
    assert.ok(!b.cls.includes("is-checked"));
    // 四角をクリックするとチェックが付く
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
    // チェック済みは、アクセント色で塗った四角に白抜きのチェック。文字はやや薄くして取り消し線
    let d = await deco();
    assert.equal(d.line, "line-through");
    assert.equal(d.color, d.muted);
    assert.equal(d.fill, d.accent);
    assert.equal(d.stroke, d.accent);
    assert.equal(d.mark, "rgb(255, 255, 255)");
    // 編集中は、取り消し線を引かず、文字も薄くしない
    await key("F2");
    d = await deco();
    assert.equal(d.line, "none");
    assert.notEqual(d.color, d.muted);
    await key("Escape");
    // 選んでいるノードの四角をクリックしても、チェックが変わるだけ
    await icon("F2: 編集");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- [ ] F2: 編集"]]);
    // Ctrl+L でも切り替わる
    await key("Control+l");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- [x] F2: 編集"]]);
    // 編集中は [x] を文字のまま見せ、書き換えると変わる
    await key("F2");
    assert.equal(await fieldText(), "- [x] F2: 編集");
    assert.equal(await page.locator(".mind-sweeper-node.is-editing > .mind-sweeper-check:visible").count(), 0);
    await key("Escape");
    // チェックつきのノードで Enter を押すと、新しいノードも未チェックのチェックつき
    await key("Enter");
    assert.equal(await fieldText(), "- [ ] ");
    await type("次にやること");
    assert.ok((await text()).includes("- [x] F2: 編集\n- [ ] 次にやること\n"), await text());
    // 取り消し線は子には付かない
    await select("F2: 編集");
    await key("Tab");
    await type("子");
    assert.ok((await text()).includes("- [x] F2: 編集\n  - 子\n- [ ] 次にやること\n"), await text());
    assert.equal(await page.evaluate(() => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent === "子");
      return getComputedStyle(el.children[3]).textDecorationLine;
    }), "none");
    await page.screenshot({ path: path.join(shots, "06-check.png") });
    // チェックの無いバレットで Ctrl+L を押すと、未チェックのチェックつきになる。見出しでは何もしない
    await select("Tab: 子ノード");
    await key("Control+l");
    assert.ok((await text()).includes("- [ ] Tab: 子ノード\n"));
    await select("マウス");
    const n = await saves();
    await key("Control+l");
    assert.equal(await saves(), n);
    // 番号つきのチェックは、番号のあとに四角
    await select("文");
    await key("Control+l");
    b = await need("文");
    assert.equal(b.labelText, "3.");
    assert.equal(b.check, "off");
    // 未チェックの四角には、チェックの印を描かない
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-check:not(.is-on) .mind-sweeper-check-mark")).display), "none");
    assert.ok((await text()).includes("3. [ ] 文\n"));
    await undoAll();
  });

  await step("Ctrl+Home でルートへ、Ctrl+End で見えている中のいちばん下のノードへ", async () => {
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

  await step("Home で同じ親のいちばん上の兄弟へ、End でいちばん下の兄弟へ", async () => {
    await select("Enter: 兄弟ノード");
    await key("End");
    assert.equal(await selected(), "F2: 編集");
    await key("End");
    assert.equal(await selected(), "F2: 編集");
    await key("Home");
    assert.equal(await selected(), "Tab: 子ノード");
    // 親が違うノードへは移らない
    await select("書き戻し");
    await key("Home");
    assert.equal(await selected(), "ノードになるもの");
    await key("End");
    assert.equal(await selected(), "書き戻し");
    // 子が 1 つだけのときと、ルートでは動かない
    await select("Shift+Enter: 上に足す");
    await key("Home");
    await key("End");
    assert.equal(await selected(), "Shift+Enter: 上に足す");
    await select("検討メモ");
    await key("End");
    assert.equal(await selected(), "検討メモ");
    // 編集中は、入力欄の中でカーソルが動くだけ
    await select("F2: 編集");
    await key("F2");
    await key("Home");
    await page.keyboard.type("x");
    assert.equal(await fieldText(), "x- F2: 編集");
    await key("Escape");
    assert.equal(await selected(), "F2: 編集");
    assert.equal(await text(), SAMPLE);
  });

  await step("「[[」を打つとノートの候補が出て、選ぶとリンクが入る", async () => {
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
    // 何も打っていなければ、最近開いた順。いま開いているノートは出さない。フォルダを薄く添える
    assert.deepEqual(await titles(), ["2026-12-08 定例", "関連ノート", "2026-12-01 定例", "関連する調査", "README"]);
    assert.deepEqual((await items()).map((i) => i.note), ["議事録", "", "議事録", "設計", ""]);
    assert.equal(await chosen(), "2026-12-08 定例");
    // 候補は「[[」のすぐ下に、マップの中に収まるように出る
    const place = await page.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const [list, field, root] = [".mind-sweeper-suggest", ".mind-sweeper-title.mind-sweeper-field", ".mind-sweeper-root"].map((q) => r(document.querySelector(q)));
      return { below: list.top - field.bottom, inside: list.left >= root.left && list.right <= root.right && list.bottom <= root.bottom, left: list.left - field.left };
    });
    assert.ok(place.below >= 0 && place.below < 12, "位置: " + place.below);
    assert.ok(place.inside && place.left > 20);
    // 打った文字で絞り込む。上下で選び、端では反対側へ回る
    await page.keyboard.type("関連");
    assert.deepEqual(await titles(), ["関連ノート", "関連する調査"]);
    assert.equal(await chosen(), "関連ノート");
    await page.keyboard.press("ArrowDown");
    assert.equal(await chosen(), "関連する調査");
    await page.keyboard.press("ArrowDown");
    assert.equal(await chosen(), "関連ノート");
    await page.keyboard.press("ArrowUp");
    assert.equal(await chosen(), "関連する調査");
    // Enter は候補を入れるだけで、編集は続く
    await page.keyboard.press("Enter");
    assert.equal(await fieldText(), "- F2: 編集 [[関連する調査]]");
    assert.deepEqual(await titles(), []);
    assert.equal(await editing(), 1);
    await page.keyboard.type(" を見る");
    await key("Enter");
    assert.deepEqual(diff(SAMPLE, await text()), [["- F2: 編集", "- F2: 編集 [[関連する調査]] を見る"]]);
    await undoAll();
    // Tab でも入る。クリックでも入り、入力欄からフォーカスは外れない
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
    // Esc は候補だけを閉じる。もう 1 回の Esc で編集をやめる
    await page.keyboard.type("[[");
    assert.equal((await titles()).length, 5);
    await page.keyboard.press("Escape");
    assert.deepEqual(await titles(), []);
    assert.equal(await editing(), 1);
    // 合うノートが無いとき、見出し（#）や別名（|）を打ったときは出さない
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
    // 候補が出たまま編集が終わったら、候補も消える
    await key("F2");
    await page.keyboard.type("[[");
    assert.equal((await titles()).length, 5);
    await page.mouse.click(300, 12);
    await settle();
    assert.equal(await page.locator(".mind-sweeper-suggest").count(), 0);
    await undoAll();
    // ルート（ファイル名）では出さない
    await select("検討メモ");
    await key("F2");
    await page.keyboard.type("[[");
    assert.equal(await page.locator(".mind-sweeper-suggest").count(), 0);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("サイドバーを触ったあとでも、表示の切り替えは最後に使っていたノートを相手にする", async () => {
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
    // ファイルの一覧などを触ると、操作中のペーンはノートでなくなる
    await page.evaluate(() => void (window.h.state.sidebar = true));
    assert.equal(await toggle(), true);
    await settle();
    assert.deepEqual(await asked(), markdown);
    await page.evaluate(() => void (window.h.state.sidebar = false));
  });

  await step("ルートも、ほかのノードと同じようにたためる", async () => {
    const count = await page.locator(".mind-sweeper-node").count();
    await select("検討メモ");
    await key("Space");
    assert.ok((await need("検討メモ")).cls.includes("is-collapsed"));
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1);
    assert.equal(await page.locator(".mind-sweeper-edge").count(), 0);
    // 折りたたんでいる間は、右端に小さな丸が出る。丸は楕円の右の中央にある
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
    // 折りたたみは保存され、ファイルは変えない
    assert.equal(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"].length), 1);
    assert.equal(await text(), SAMPLE);
    // → で開く。選んでいるルートのクリックと、丸のクリックでも開閉する
    await key("ArrowRight");
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    assert.equal(await selected(), "検討メモ");
    await click("検討メモ");
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1);
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    // ルートの中のノードを選んでいるときにたたむと、ルートが選ばれる
    await select("目的");
    const root = await need("検討メモ");
    await page.mouse.click(root.x + root.w + 4, root.y + root.h / 2);
    await settle();
    assert.equal(await selected(), "検討メモ");
    assert.equal(await page.locator(".mind-sweeper-node").count(), 1);
    // たたんだルートに子を足すと開く
    await key("Tab");
    assert.equal(await editing(), 1);
    assert.ok(await box("目的"));
    await key("Escape");
    // 「すべて折りたたむ」では、ルートは開いたままにする
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await settle();
    assert.ok(!(await need("検討メモ")).cls.includes("is-collapsed"));
    assert.ok(await box("目的"));
    await page.getByRole("button", { name: "すべて展開" }).click();
    await settle();
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    assert.equal(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), undefined);
    assert.equal(await text(), SAMPLE);
  });

  // ---------- pointer-operations ----------
  await step("選んでいないノードのクリックは選ぶだけ。選んでいるノードのクリックは、子がいれば開閉、いなければ編集", async () => {
    await click("目的");
    await click("操作");
    assert.equal(await selected(), "操作");
    assert.ok(!(await need("操作")).cls.includes("is-collapsed"));
    assert.ok(await box("キーボード"));
    await click("操作");
    assert.ok((await need("操作")).cls.includes("is-collapsed"));
    assert.equal(await box("キーボード"), null);
    // 折りたたみの印は、折りたたんでいるノードにだけ出る
    await page.mouse.move(700, 10);
    await page.waitForTimeout(650);
    assert.equal(await foldSize("操作"), 8);
    assert.equal(await foldSize("仕様"), 0);
    assert.deepEqual(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), ["操作"]);
    assert.equal(await text(), SAMPLE); // 折りたたみはファイルを変えない
    await click("操作");
    assert.ok(await box("キーボード"));
    await page.mouse.move(700, 10);
    await page.waitForTimeout(650);
    assert.equal(await foldSize("操作"), 0);
    // 子のいないノードは、選んでいるときにもう一度クリックすると編集に入る。カーソルは末尾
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
    // コード・引用・表も同じ
    await click("種類単位見出し1 行");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    await click("種類単位見出し1 行");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  await step("子のあるノードの右端にポインタを乗せると丸が大きく出て、外すと 0.5 秒ほどで戻る。クリックで開閉", async () => {
    await select("目的");
    // 丸は枝が出る所にある。見出し（枠）は右の中央、ほかのノードは下線の右端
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
    // 外すと、すぐには消えず、0.5 秒ほどで消える
    await page.mouse.move(700, 10);
    await page.waitForTimeout(200);
    const mid = await foldSize("マウス");
    assert.ok(mid > 2 && mid < 13, "小さくなる途中: " + mid);
    await page.waitForTimeout(500);
    assert.equal(await foldSize("マウス"), 0);
    // 丸のクリックは、選んでいなくても、選んで開閉する
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.equal(await selected(), "マウス");
    assert.ok((await need("マウス")).cls.includes("is-collapsed"));
    assert.equal(await box("ドラッグで移動"), null);
    // 折りたたんでいるときは、外すと小さな丸に戻る
    await page.mouse.move(700, 10);
    await page.waitForTimeout(700);
    assert.equal(await foldSize("マウス"), 8);
    await page.mouse.click(at.x, at.y);
    await settle();
    assert.ok(!(await need("マウス")).cls.includes("is-collapsed"));
    assert.ok(await box("ドラッグで移動"));
    // 子のいないノードには出ない
    assert.equal(await page.locator(".mind-sweeper-node:not(.has-children) .mind-sweeper-fold:visible").count(), 0);
    await page.mouse.move(700, 10);
    assert.equal(await text(), SAMPLE);
  });

  await step("わずかに動いたクリックはドラッグにならない", async () => {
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

  await step("右半分に落とすと子の末尾になり、ドラッグ中は右半分の色が変わる", async () => {
    await drag("書き戻し", "目的", "right", async () => {
      assert.ok((await need("目的")).cls.includes("mind-sweeper-drop-child"));
      // 色の境目はぼかす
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

  await step("左半分に落とすと 1 つ上の兄弟になり、ドラッグ中は上半分の色が変わる", async () => {
    await drag("ホイールでスクロール", "Tab: 子ノード", "left", async () => {
      assert.ok((await need("Tab: 子ノード")).cls.includes("mind-sweeper-drop-before"));
      await page.screenshot({ path: path.join(shots, "03-drag-before.png") });
    });
    assert.ok((await text()).includes("## キーボード\n- ホイールでスクロール\n- Tab: 子ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("折りたたまれたノードの右半分に落とすと、相手が開く", async () => {
    await select("マウス");
    await key("Space");
    await drag("F2: 編集", "マウス", "right");
    assert.ok((await text()).includes("- ホイールでスクロール\n- F2: 編集\n"), await text());
    assert.ok(!(await need("マウス")).cls.includes("is-collapsed"));
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 元に戻すと、開閉も動かす前に戻る
    assert.ok((await need("マウス")).cls.includes("is-collapsed"));
    await select("マウス");
    await key("Space");
  });

  await step("自分の子孫・背景・ルートの左半分・子を持てないノードには落とせず、色も変わらない", async () => {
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

  await step("落としても場所が変わらない相手でも色は変わり、落としても何も変わらない", async () => {
    const n = await saves();
    await drag("キーボード", "マウス", "left", async () => assert.ok((await need("マウス")).cls.includes("mind-sweeper-drop-before")));
    await drag("F2: 編集", "キーボード", "right", async () => assert.ok((await need("キーボード")).cls.includes("mind-sweeper-drop-child")));
    // ただ 1 つの子を、親の右半分へ
    await drag("Shift+Enter: 上に足す", "Enter: 兄弟ノード", "right", async () =>
      assert.ok((await need("Enter: 兄弟ノード")).cls.includes("mind-sweeper-drop-child")),
    );
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
    assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
  });

  await step("コード・引用・表は、見出しより後ろへは動かせず、右下にメッセージが出る。同じ文は重ねない", async () => {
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
    // 繰り返しても、同じ文の箱は 1 つのまま。Obsidian の通知は使わない
    await key("Control+ArrowLeft");
    await key("Control+ArrowLeft");
    assert.deepEqual(await shownMessages(), [CANNOT]);
    assert.equal(await messages(), n + 1);
    assert.equal(await notices(), 0);
    // クリックで消える。消えたあとは、また出せる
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
  /** 最後に開いたメニューの項目を選ぶ。 */
  const pick = async (title) => {
    await page.evaluate((t) => window.h.log.menus.at(-1).items.find((i) => i.title === t).run(), title);
    await settle();
  };
  const FULL_MENU = ["子ノードを追加", "兄弟ノードを追加", "編集", "折りたたむ", "切り取り", "コピー", "貼り付け", "太字", "斜体", "ハイライト", "枝をエクスポート（PNG）", "枝をエクスポート（PDF）", "削除"];

  await step("右クリックのメニュー: 追加・編集・開閉・切り取り・コピー・貼り付け・削除。種類を変える項目は無い", async () => {
    const b = await need("キーボード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    assert.deepEqual((await lastMenu()).items, FULL_MENU);
    assert.equal((await lastMenu()).at.x, b.x + 30);
    const c = await need("ドラッグで移動");
    await page.mouse.click(c.x + 30, c.y + c.h / 2, { button: "right" });
    assert.deepEqual((await lastMenu()).items, FULL_MENU.filter((t) => t !== "折りたたむ"));
    assert.equal(await selected(), "ドラッグで移動");
    // ルートは切り取りも削除もできない。コード・引用・表には貼り付けられない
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

  await step("メニューのコピー・切り取り・貼り付けは、Ctrl+C・Ctrl+X・Ctrl+V と同じ結果になる", async () => {
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    const b = await need("Enter: 兄弟ノード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("コピー");
    assert.equal(await clipboard(), "- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.equal(await text(), SAMPLE);
    // 貼り付けは、右クリックしたノードの子の末尾
    const m = await need("マウス");
    await page.mouse.click(m.x + 30, m.y + m.h / 2, { button: "right" });
    await pick("貼り付け");
    assert.ok((await text()).includes("- ホイールでスクロール\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n\n# 今後"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 切り取りは、コピーして削除する。1 回の Ctrl+Z で戻る
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await pick("切り取り");
    assert.equal(await clipboard(), "- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.ok((await text()).includes("- Tab: 子ノード\n- F2: 編集\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // ほかのアプリでコピーした文字も貼れる
    await page.evaluate(() => navigator.clipboard.writeText("- 外から\n  - その子"));
    await page.mouse.click(m.x + 30, m.y + m.h / 2, { button: "right" });
    await pick("貼り付け");
    assert.ok((await text()).includes("- ホイールでスクロール\n- 外から\n  - その子\n\n# 今後"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("複数選んでいる中の 1 つを右クリックすると、選択はそのままで、まとめてできることだけが出る", async () => {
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
    // 選んでいないノードを右クリックすると、そのノードだけを選ぶ
    const c = await need("F2: 編集");
    await page.mouse.click(c.x + 30, c.y + c.h / 2, { button: "right" });
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 1);
    assert.equal(await selected(), "F2: 編集");
    assert.equal((await lastMenu()).items.length, 12);
  });

  await step("メニューの太字・斜体・ハイライトは、ノードの文字全体を切り替える", async () => {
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
    // 付いている書式は外れる。外れるのは、その書式だけ
    await menu("F2: 編集", "太字");
    assert.ok((await text()).includes("- ==*F2: 編集*==\n"), await text());
    for (let i = 0; i < 4; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 見出しにも付けられる
    await menu("マウス", "ハイライト");
    assert.ok((await text()).includes("## ==マウス==\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 複数選んでいるときは、付いていないノードがあれば全部に付け、全部に付いていれば外す。1 回の Ctrl+Z で戻る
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

  await step("縦に長いコード・引用・表は最大の高さで切り、→ か下の印で全体を見せ、Backspace で縮める", async () => {
    const long = "```\n" + Array.from({ length: 24 }, (_, i) => "line " + (i + 1)).join("\n") + "\n```";
    await page.evaluate((t) => navigator.clipboard.writeText(t), long);
    await select("マウス");
    await key("Control+v");
    await select("line 1");
    const shut = await need("line 1");
    assert.ok(shut.cls.includes("is-long") && !shut.cls.includes("is-expanded"), shut.cls);
    // 印が出るのは、最大の高さを超える物だけ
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
    // → は、閉じているノードを開くのと同じ。伸びているときの → は、選択も大きさも変えない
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
    // Space は、子のあるノードの開閉と同じく切り替え
    await key("Space");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    await key("Space");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    // 下の印のクリックでも伸び縮みする
    const m2 = await more();
    await page.mouse.click(m2.x, m2.y);
    await settle();
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    // 選んでいるコードそのもののクリックは、伸び縮みではなく編集。縮んでいても同じ
    await click("line 1");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.ok((await need("line 1")).cls.includes("is-expanded"));
    // Backspace: 伸ばしていれば縮め、縮んでいれば親へ移る
    await key("Backspace");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    assert.equal(await selected(), "line 1");
    await click("line 1");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.ok(!(await need("line 1")).cls.includes("is-expanded"));
    await key("Backspace");
    assert.equal(await selected(), "マウス");
    // 伸び縮みはファイルを変えない
    assert.equal(await saves(), saved);
    await undoAll();
  });

  await step("見た目: 選択は薄いアクセント色。行内のコードは半透明の薄い四角。ハイライトは控えめな黄色。見出しの枠は同じ太さ", async () => {
    await page.evaluate(() => navigator.clipboard.writeText("### 小見出し\n\n- `abc` を使う\n- ==`def` を塗る=="));
    await select("マウス");
    await key("Control+v");
    // 見出しの枠は、# の数によらず同じ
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
    // 四角は半透明で、選んでいてもいなくても同じ色を重ねる（下の色が透けて、少し濃く見える）
    await select("マウス");
    const plain = await code("abc");
    assert.equal(plain.radius, "4px");
    assert.ok(Math.abs(alpha(plain.bg) - 0.06) < 0.001, plain.bg);
    await select("abc を使う");
    assert.deepEqual(await code("abc"), plain);
    assert.deepEqual(await code("def"), plain);
    // 選んでいるノードの色は、文字の選択の色（0.2）を 6 割に薄めた、薄いアクセント色
    const chosen = await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-selected")).backgroundColor);
    assert.ok(Math.abs(alpha(chosen) - 0.12) < 0.001, chosen);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-title mark")).backgroundColor), "rgba(255, 208, 0, 0.4)");
    await page.screenshot({ path: path.join(shots, "15-code-highlight.png") });
    // 表を選んでも、線が見える
    await select("種類単位見出し1 行");
    await page.screenshot({ path: path.join(shots, "16-table-selected.png") });
    // コードの右上のコピーのボタンは出さない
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

  await step("アプリケーションキーと Shift+F10: キーを離したときに 1 つだけ開く。押している間は開かない", async () => {
    await select("マウス");
    const m = await need("マウス");
    const fire = (type, init) =>
      page.evaluate(([t, i]) => {
        const Event = t === "contextmenu" ? MouseEvent : KeyboardEvent;
        document.querySelector(".mind-sweeper-root").dispatchEvent(new Event(t, { bubbles: true, cancelable: true, ...i }));
      }, [type, init]);
    // 押しっぱなし（キーの繰り返し）の間は、何も開かない
    let n = await menus();
    await fire("keydown", { key: "ContextMenu" });
    for (let i = 0; i < 5; i++) await fire("keydown", { key: "ContextMenu", repeat: true });
    await page.waitForTimeout(300);
    assert.equal(await menus(), n);
    // 離すと、選んでいるノードのそばに 1 つだけ開く（contextmenu を出さない環境）
    await fire("keyup", { key: "ContextMenu" });
    await page.waitForTimeout(300);
    assert.equal(await menus(), n + 1);
    let menu = await lastMenu();
    assert.deepEqual(menu.items, FULL_MENU);
    assert.ok(menu.at.x > m.x && menu.at.x < m.x + m.w && menu.at.y >= m.y + m.h && menu.at.y < m.y + m.h + 10, JSON.stringify(menu.at));
    // Windows では、離したときにブラウザが contextmenu を出す。その 1 回で開き、あとからもう 1 つは開かない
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
    // contextmenu が遅れて来ても、もう 1 つは開かない
    n = await menus();
    await key("ContextMenu");
    assert.equal(await menus(), n + 1);
    await fire("contextmenu", { button: 0 });
    assert.equal(await menus(), n + 1);
    // Shift+F10 でも同じ
    await page.waitForTimeout(700);
    n = await menus();
    await key("Shift+F10");
    assert.equal(await menus(), n + 1);
    // キーを使わずに届いた contextmenu（キーボード由来）でも、選んでいるノードのメニューを開く
    await page.waitForTimeout(700);
    n = await menus();
    await fire("contextmenu", { button: 0 });
    assert.equal(await menus(), n + 1);
    await pick("折りたたむ");
    assert.ok((await need("マウス")).cls.includes("is-collapsed"));
    await key("Space");
    assert.equal(await text(), SAMPLE);
  });

  await step("ホイールでスクロール、Ctrl+ホイールで拡大縮小、ボタンで全体表示", async () => {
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
    // 全体が収まる、いちばん大きな倍率にする（100% で収まるマップは、100% より小さくならない）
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
    assert.equal(outside, 0, "すべてのノードが画面内にある");
  });

  // ---------- 深さ、ルート、外部変更 ----------
  await step("6 段を超える深さでも足せる。7 段目からは見出しにならない", async () => {
    await select("モバイル対応"); // ## なので、見出しはあと 4 段
    await key("ArrowDown");
    assert.equal(await selected(), "関連ノート へのリンク");
    for (const name of ["3", "4", "5", "6", "7", "8"]) {
      await key("Tab");
      // 見出しの下の最初の子は文。文（L7）に子を足すと、どちらもバレットになる
      assert.equal(await fieldText(), name === "8" ? "- " : "");
      if (Number(name) <= 6) {
        // # を打って、見出しとして足す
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

  await step("ルートの編集はファイル名の変更になる。打ち始めても編集に入らない", async () => {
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

  await step("外部でファイルが変わると、選択と折りたたみを保ったまま反映される", async () => {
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

  await step("リンクをクリックすると開き、ノードの開閉にはならない", async () => {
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
  await step("暗いテーマでも、線と文字が背景と違う色で見える", async () => {
    const c = await page.evaluate(() => {
      const node = document.querySelector(".mind-sweeper-node.mind-sweeper-kind-bullet");
      const s = getComputedStyle(node);
      const line = getComputedStyle(document.querySelector(".mind-sweeper-edge")).stroke;
      return { text: s.color, line, bg: getComputedStyle(document.querySelector(".mind-sweeper-root")).backgroundColor };
    });
    assert.notEqual(c.text, c.bg);
    assert.notEqual(c.line, c.bg);
  });

  // ---------- 以前の設定 ----------
  await open("?legacy");
  await step("以前の「左右に振り分ける」の設定が残っていても、右側だけに並ぶ", async () => {
    assert.equal(await page.evaluate(() => "layout" in window.h.plugin.data), false);
    // 以前の「最大幅（px）」は使わず、文字数の既定に戻す
    assert.equal(await page.evaluate(() => "nodeMaxWidth" in window.h.plugin.data), false);
    assert.equal(await page.evaluate(() => window.h.plugin.data.nodeMaxChars), 50);
    const rootBox = await need("検討メモ");
    for (const t of ["目的", "仕様", "操作", "今後"]) assert.ok((await need(t)).x > rootBox.x + rootBox.w, t);
  });

  await step("既定の字下げ: 項目の無いデータではタブ。設定を変えると、次に足す行から効く。字下げのあるノートでは、ノートに合わせる", async () => {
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
    // 以前の版のデータには項目が無い。タブになる
    assert.equal(await page.evaluate(() => window.h.plugin.data.defaultIndent), "tab");
    await put("- a\n- b\n");
    await addChild("a", "子");
    assert.equal(await text(), "- a\n\t- 子\n- b\n");
    // マップを開いたまま設定を変える。字下げのあるノートでは、ノートの字下げ（タブ）のまま
    await setIndent("space4");
    assert.equal(await page.evaluate(() => window.h.plugin.stored.defaultIndent), "space4");
    await addChild("b", "孫");
    assert.equal(await text(), "- a\n\t- 子\n- b\n\t- 孫\n");
    // 字下げの無いノートでは、設定の値で書く
    await put("- p\n- q\n");
    await addChild("p", "子");
    assert.equal(await text(), "- p\n    - 子\n- q\n");
    // 元に戻して、設定を変えてから足し直すと、新しい値で書く
    await key("Control+z");
    assert.equal(await text(), "- p\n- q\n");
    await setIndent("space2");
    await addChild("p", "子");
    assert.equal(await text(), "- p\n  - 子\n- q\n");
    // 空白 4 つのノートは、設定がタブでも空白 4 つ。深い所は 8 つ
    await setIndent("tab");
    await put("- 親\n    - 子\n- 別\n");
    await addChild("別", "新");
    await addChild("子", "孫");
    assert.equal(await text(), "- 親\n    - 子\n        - 孫\n- 別\n    - 新\n");
    // 知らない値のデータは、タブに戻す
    await open("?indent=wide");
    assert.equal(await page.evaluate(() => window.h.plugin.data.defaultIndent), "tab");
  });

  // ---------- 空のファイルから ----------
  await open("?empty");
  await step("空のファイルから作り始められる", async () => {
    assert.equal(await text(), "");
    await key("Tab");
    // 最初のノードは文。# を打てば見出しになる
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

  await step("入力の途中でビューを閉じても、内容は保存される", async () => {
    await key("Enter");
    await page.keyboard.type("閉じる直前");
    const saved = await page.evaluate(async () => {
      await window.h.view.onClose();
      return window.h.view.getViewData();
    });
    assert.ok(saved.endsWith("- ねらい\n  - 理由\n  - 閉じる直前\n"), saved);
  });

  // ---------- 複数選択とコピー・カット・貼り付け ----------
  await open();
  /** 選んでいるノード（複数のときは全部）の文字。画面の上からの順。 */
  const picked = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")]
        .sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y)
        .map((n) => n.children[3].textContent.trim().split("\n")[0]),
    );
  /** 直前のコピー・カットでクリップボードに入った文字。 */
  const clip = () => page.evaluate(() => window.clip);
  const watchClip = () =>
    page.evaluate(() => {
      window.clip = null;
      for (const type of ["copy", "cut"]) {
        document.addEventListener(type, (e) => {
          window.clip = e.clipboardData.getData("text/plain");
          // マップがノードのコピーとして処理したか（していなければ、ブラウザが選んだ文字をコピーする）
          window.clipByMap = e.defaultPrevented;
        });
      }
    });
  /** ほかのアプリでコピーした文字を貼り付ける。 */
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

  await step("Shift+↑↓ で選択を広げる。戻ると外れ、Shift+←→ は何もしない", async () => {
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
    // 選んだ全部に同じ背景色が付く
    const colors = await page.evaluate(() =>
      [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")].map((n) => getComputedStyle(n).backgroundColor),
    );
    assert.equal(colors.length, 2);
    assert.equal(colors[0], colors[1]);
    assert.notEqual(colors[0], "rgba(0, 0, 0, 0)");
    assert.equal(await text(), SAMPLE);
  });

  await step("複数選んでいるときにほかのキーを押すと、最後に選んだ 1 つに戻る", async () => {
    await key("ArrowDown");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Shift+ArrowUp");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード", "F2: 編集"]);
    await key("Escape");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード"]);
    // 上に広げてから、上の端では何も起きない
    await select("Tab: 子ノード");
    const before = await pan();
    await key("Shift+ArrowUp");
    await key("Shift+ArrowUp");
    assert.ok((await picked()).includes("Tab: 子ノード"));
    await key("Escape");
    assert.equal(await text(), SAMPLE);
    assert.ok(before);
  });

  await step("Ctrl+クリックで 1 つずつ足す・外す", async () => {
    await select("Tab: 子ノード");
    await modClick("ドラッグで移動", "Control");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "ドラッグで移動"]);
    assert.equal(await selected(), "ドラッグで移動");
    await modClick("Tab: 子ノード", "Control");
    assert.deepEqual(await picked(), ["ドラッグで移動"]);
    await modClick("ドラッグで移動", "Control");
    assert.deepEqual(await picked(), ["ドラッグで移動"], "最後の 1 つは外れない");
    // 子のあるノードを Ctrl+クリックしても、開閉はしない
    await modClick("キーボード", "Control");
    await modClick("キーボード", "Control");
    assert.ok(await box("Tab: 子ノード"), "折りたたまれていない");
  });

  await step("Shift+クリックで間をまとめて選び、その中の 1 つをクリックすると 1 つに戻る", async () => {
    await select("Tab: 子ノード");
    await modClick("F2: 編集", "Shift");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集"]);
    assert.equal(await selected(), "F2: 編集");
    await page.screenshot({ path: path.join(shots, "08-multi-select.png") });
    // 下から上へも選べる（選んでいる中の 1 つをクリックして、1 つに戻してから）
    await click("F2: 編集");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await modClick("Enter: 兄弟ノード", "Shift");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード", "Shift+Enter: 上に足す", "F2: 編集"]);
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await click("Enter: 兄弟ノード");
    assert.deepEqual(await picked(), ["Enter: 兄弟ノード"]);
    assert.ok(await box("Shift+Enter: 上に足す"), "折りたたみは変わらない");
  });

  await step("Ctrl+C は子ごと Markdown でコピーし、Ctrl+V は選んでいるノードの子の末尾に貼る", async () => {
    await select("キーボード");
    await key("Control+c");
    assert.equal(await clip(), "## キーボード\n- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n- F2: 編集");
    assert.equal(await text(), SAMPLE, "コピーではファイルは変わらない");
    await select("マウス");
    await key("Control+v");
    // 見出しの下に貼った見出しは、相手の 1 段下になる
    assert.ok(
      (await text()).includes(
        "## マウス\n- ドラッグで移動\n- ホイールでスクロール\n\n### キーボード\n\n- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n- F2: 編集\n\n# 今後",
      ),
      await text(),
    );
    assert.equal(await selected(), "マウス", "貼ったあとも相手を選んだまま");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("字下げされた項目は、左の字下げだけ詰めてコピーする", async () => {
    await select("Shift+Enter: 上に足す");
    await key("Control+c");
    assert.equal(await clip(), "- Shift+Enter: 上に足す");
    // バレットの下に貼ると、その子になる。折りたたまれていれば開く
    await select("Enter: 兄弟ノード");
    await key("Space");
    assert.equal(await box("Shift+Enter: 上に足す"), null);
    await key("Control+v");
    assert.ok((await text()).includes("- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す\n  - Shift+Enter: 上に足す\n- F2: 編集"), await text());
    assert.ok(await box("Shift+Enter: 上に足す"), "貼った相手が開く");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 元に戻すと折りたたみも貼る前に戻るので、開き直しておく
    await select("Enter: 兄弟ノード");
    await key("Space");
    assert.ok(await box("Shift+Enter: 上に足す"));
  });

  await step("Ctrl+X はコピーして削除し、Ctrl+Z で戻せる。貼れば移動になる", async () => {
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

  await step("複数選んでコピーすると、子は親に含めて 1 回だけ。文書の順に並ぶ", async () => {
    await select("Tab: 子ノード");
    await modClick("Shift+Enter: 上に足す", "Shift");
    assert.deepEqual(await picked(), ["Tab: 子ノード", "Enter: 兄弟ノード", "Shift+Enter: 上に足す"]);
    await key("Control+c");
    assert.equal(await clip(), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.equal((await picked()).length, 3, "コピーでは選択は変わらない");
    // 後から選んだ順ではなく、文書の順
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

  await step("離れた場所から選んだ見出しとバレットは、貼ると兄弟として並ぶ", async () => {
    // 文字にすると「見出しの下のバレット」に読める並びでも、このマップで貼るときは選んだ形のまま。
    // 種類も保つが、項目の下に置けない見出しだけはバレットになる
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

  await step("複数のノードを Delete で削除し、1 回の Ctrl+Z で戻す。選択も戻る", async () => {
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
    // カットも同じ
    await key("Control+x");
    assert.equal(await clip(), "- Tab: 子ノード\n- Enter: 兄弟ノード\n  - Shift+Enter: 上に足す");
    assert.deepEqual(await picked(), ["F2: 編集"]);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
  });

  await step("表の上では貼れない（通知は出さない）。ルートはカットできない", async () => {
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
    // ルートのコピーは、全部のノード
    await key("Control+c");
    assert.equal(await clip(), SAMPLE.replace(/^---\n[\s\S]*?\n---\n\n/, "").trimEnd());
  });

  await step("ほかのアプリの Markdown と、字下げだけの文字を貼れる", async () => {
    await select("モバイル対応");
    await pasteText("- A\n  - B\n- C\n");
    assert.ok((await text()).includes("## モバイル対応\n\n- A\n  - B\n- C\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    await pasteText("企画\r\n    背景\r\n        理由\r\n    方針\r\n");
    assert.ok((await text()).includes("## モバイル対応\n\n- 企画\n  - 背景\n    - 理由\n  - 方針\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    // 記号も字下げも無い行は、文のノードになる
    await pasteText("一行目\n二行目");
    assert.ok((await text()).includes("## モバイル対応\n\n一行目\n二行目\n\n## [[関連ノート]]"), await text());
    await key("Control+z");
    // 子の見出しがある見出しに貼ったバレットは、子のいちばん下に入り、見出しになる
    await select("今後");
    const before = await text();
    await pasteText("- 末尾");
    assert.ok((await text()).endsWith("\n## 末尾\n"), await text());
    await key("Control+z");
    assert.equal(await text(), before);
    // コードは見出しにできないので、貼り付けない。知らせもしない
    await select("今後");
    const n = await messages();
    await pasteText("```\ncode\n```");
    assert.equal(await messages(), n);
    assert.equal(await text(), before);
    await pasteText("   \n");
    assert.equal(await text(), SAMPLE);
  });

  await step("編集中の Ctrl+C と Ctrl+V は、入力欄の文字の操作のまま", async () => {
    await select("F2: 編集");
    await key("Control+c");
    const count = await page.locator(".mind-sweeper-node").count();
    await select("ドラッグで移動");
    await key("F2");
    await key("Control+v");
    assert.equal(await fieldText(), "- ドラッグで移動- F2: 編集");
    // 入力欄の文字を選んでコピーしても、ノードのコピーにはならない
    await page.keyboard.press("Control+a");
    await key("Control+c");
    assert.equal(await page.evaluate(() => window.clipByMap), false);
    assert.equal(await page.evaluate(() => window.getSelection().toString()), "- ドラッグで移動- F2: 編集");
    await key("Escape");
    assert.equal(await page.locator(".mind-sweeper-node").count(), count);
    assert.equal(await text(), SAMPLE);
  });

  await step("複数のノードをドラッグでまとめて動かす。並びは保たれ、1 回の Ctrl+Z で戻る", async () => {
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
    assert.deepEqual(await picked(), ["ドラッグで移動", "ホイールでスクロール"], "動かした全部を選んだまま");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 左半分に落とすと、相手の 1 つ上に、元の順で並ぶ
    await select("ドラッグで移動");
    await key("Shift+ArrowDown");
    await drag("ホイールでスクロール", "Tab: 子ノード", "left");
    assert.ok((await text()).includes("## キーボード\n- ドラッグで移動\n- ホイールでスクロール\n- Tab: 子ノード\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    await key("Escape");
  });

  await step("選んでいるノードやその子孫の上には落とせない。同じ並びになる移動は変更にしない", async () => {
    await select("Tab: 子ノード");
    await key("Shift+ArrowDown");
    const n = await saves();
    await drag("Tab: 子ノード", "Shift+Enter: 上に足す", "right", async () => {
      assert.equal(await page.locator(".mind-sweeper-drop-child, .mind-sweeper-drop-before").count(), 0);
    });
    assert.equal(await text(), SAMPLE);
    // すぐ下の兄弟の左半分へ 2 つを落としても、並びは同じ
    await drag("Tab: 子ノード", "F2: 編集", "left");
    assert.equal(await text(), SAMPLE);
    assert.equal(await saves(), n);
    await key("Escape");
  });

  await step("右半分に落としたノードは、必ず子のいちばん下に入る。置けないコードは動かさず、知らせもしない", async () => {
    await key("Escape");
    assert.equal(await text(), SAMPLE);
    // 子の見出しを持つ見出しに落としたバレットは、子の見出しの下に入り、見出しになる
    await drag("F2: 編集", "操作", "right");
    const moved = await text();
    assert.ok(!moved.includes("- F2: 編集"), moved);
    assert.ok(moved.indexOf("## マウス") < moved.indexOf("## F2: 編集"), moved);
    assert.ok(moved.indexOf("## F2: 編集") < moved.indexOf("# 今後"), moved);
    assert.equal(await selected(), "F2: 編集");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // コードは見出しにできない。動かさず、知らせもしない
    const n = await messages();
    await drag("# これはコメント", "仕様", "right");
    assert.equal(await text(), SAMPLE);
    assert.equal(await messages(), n);
    await key("Escape");
  });

  await step("倍率・位置・選択をファイルごとに覚え、開き直すと元に戻す。開いただけでは保存しない", async () => {
    const path = "検討メモ.md";
    const reopen = async () => {
      await page.evaluate(() => window.h.view.setViewData(window.h.text(), true));
      await page.waitForTimeout(900);
    };
    const scale = () =>
      page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const stored = () => page.evaluate((p) => window.h.plugin.data.views[p] ?? null, path);
    // 保存が無ければ、全体が収まるように表示し、ルートを選ぶ。開いただけでは保存しない
    await page.evaluate((p) => delete window.h.plugin.data.views[p], path);
    await reopen();
    assert.equal(await selected(), "検討メモ");
    const fitted = { ...(await pan()), scale: await scale() };
    // 初めて開くノートは、全体が収まるように表示する。100% より大きくはしない（「全体を表示」のボタンとは違う）
    const first = await fitInfo();
    assert.ok(first.left > 0 && first.top > 0 && first.right < first.vw && first.bottom < first.vh, "保存が無いときは全体が見える: " + JSON.stringify(first));
    assert.ok(first.scale <= 1.0001, "初めて開くノートは 100% まで: " + first.scale);
    await page.waitForTimeout(500);
    assert.equal(await stored(), null);
    // 拡大し、ずらし、ノードを選ぶ
    await select("マウス");
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await page.mouse.wheel(0, 90);
    await page.waitForTimeout(600);
    const before = { ...(await pan()), scale: await scale() };
    assert.ok(before.scale > fitted.scale * 1.2, "拡大されている");
    const saved = await stored();
    assert.ok(saved && Math.abs(saved.scale - before.scale) < 0.001, JSON.stringify(saved));
    // 選択は、ルートからの子の番号の並び。ノートの文字は入れない
    assert.ok(Array.isArray(saved.selected) && saved.selected.every((i) => Number.isInteger(i)), JSON.stringify(saved));
    const source = await text();
    await reopen();
    const after = { ...(await pan()), scale: await scale() };
    assert.ok(Math.abs(after.scale - before.scale) < 0.001, "倍率: " + JSON.stringify([before, after]));
    assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, "位置: " + JSON.stringify([before, after]));
    assert.equal(await selected(), "マウス");
    assert.equal(await text(), source);
    // 折りたたみの中のノードを選んでいた場合は、折りたたんだ先祖を選ぶ
    await page.evaluate((p) => {
      const data = window.h.plugin.data;
      data.views[p] = { ...data.views[p], selected: [3, 0, 1] };
      data.folds[p] = ["操作"];
    }, path);
    await reopen();
    assert.equal(await selected(), "操作");
    await page.evaluate((p) => delete window.h.plugin.data.folds[p], path);
    // ファイルの名前を変えると引き継ぎ、消すと捨てる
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

  // ---------- 大きなノート ----------
  await open("?big=1300");
  await step("1000 ノードを超えるノートでも、キー操作にすぐ反応する", async () => {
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

  // ---------------------------------------------------------------- パネル、アイコン、範囲の書式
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
  /** 入力欄の中の文字を選ぶ。 */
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

  await step("右上にパネルがある。道具 3 つが 1 段、その下にアイコン 18 個が 3 列。線画で、絵文字は見せない", async () => {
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
      };
    });
    assert.ok(info.right >= 0 && info.right < 20 && info.top >= 0 && info.top < 20, JSON.stringify(info));
    assert.deepEqual([info.tools, info.toolRows, info.icons, info.columns, info.rows], [3, 1, 18, 3, 6]);
    assert.equal(info.text, "");
    assert.equal(info.svgs, 22);
    assert.equal(await page.locator('.mind-sweeper-palette-button[data-key="search"]').count(), 0);
    assert.deepEqual(info.labels, ["太字", "斜体", "ハイライト"]);
    assert.equal(info.color, "rgb(92, 92, 92)");
    // パネルの上でドラッグしても、ホイールを回しても、マップは動かない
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

  await step("アイコンのボタン: 付ける、入れ替える、外す。選択は動かず、マップでは線画で見える", async () => {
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
    // 編集中は線画を隠し、絵文字の文字を見せる
    await key("F2");
    assert.equal(await fieldText(), "- ⭐ F2: 編集");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-node.is-editing > .mind-sweeper-icon")).display), "none");
    await key("Escape");
    await press("star");
    assert.equal(await text(), SAMPLE);
    assert.equal(await nodeIcon("F2: 編集"), null);
    for (let i = 0; i < 3; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 見出し、番号にも付く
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
  });

  await step("アイコンのボタン: 複数のノードにまとめて付く。表とルートは変えない", async () => {
    await select("Tab: 子ノード");
    await press("idea");
    await key("Shift+ArrowDown");
    assert.deepEqual(await active(), []);
    await press("idea");
    assert.ok((await text()).includes("- 💡 Tab: 子ノード\n- 💡 Enter: 兄弟ノード\n"), await text());
    assert.deepEqual(await active(), ["idea"]);
    assert.equal(await page.locator(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked").count(), 2);
    // 全部に付いていれば、全部から外す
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

  await step("編集中にアイコンのボタンを押すと、編集を確定してから付く", async () => {
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type(" 2");
    await press("idea");
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("- 💡 F2: 編集 2\n"), await text());
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
    // 新しいノードを空のまま確定して消えたときは、何もしない
    await key("Enter");
    await retype(2, "");
    await press("idea");
    assert.equal(await text(), SAMPLE);
  });

  await step("パネルの書式のボタン: 編集中でなければ文字全体。Ctrl+B と Ctrl+I も同じ", async () => {
    await select("F2: 編集");
    await press("bold");
    assert.ok((await text()).includes("- **F2: 編集**\n"), await text());
    assert.deepEqual(await active(), ["bold"]);
    await key("Control+i");
    assert.ok((await text()).includes("- ***F2: 編集***\n"), await text());
    assert.deepEqual((await active()).sort(), ["bold", "italic"]);
    // アイコンは書式の外側に付き、書式はアイコンをよける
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

  await step("編集中は、パネルの書式と Ctrl+B / Ctrl+I が、選んだ範囲に効く。編集は続く", async () => {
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
    // 入力欄の「元に戻す」で戻る
    await page.keyboard.press("Control+z");
    assert.equal((await field()).text, "- ドラッグで*移動*");
    // 範囲を選んでいないときは何もしない。行頭の記号は囲まない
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

  await step("編集中の右クリック: 切り取り・コピー・貼り付け・書式・削除・すべて選択。編集は続く", async () => {
    const EDIT_MENU = ["切り取り", "コピー", "(貼り付け)", "太字", "斜体", "ハイライト", "インラインコード", "削除", "すべて選択"];
    await select("ドラッグで移動");
    await key("F2");
    // 何も選んでいないときは、「貼り付け」と「すべて選択」だけ。範囲を選んでいるときは、「貼り付け」を押せない
    const n = await menus();
    await rightClickField();
    assert.equal(await menus(), n + 1);
    assert.deepEqual(await menuState(), ["(切り取り)", "(コピー)", "貼り付け", "(太字)", "(斜体)", "(ハイライト)", "(インラインコード)", "(削除)", "すべて選択"]);
    assert.equal(await editing(), 1);
    await pick("すべて選択");
    assert.deepEqual(await field(), { text: "- ドラッグで移動", picked: "- ドラッグで移動", focused: true });
    await hideMenu();
    // 範囲を選んで右クリックしても、範囲は変わらない
    await selectIn("移動");
    await rightClickField();
    assert.deepEqual(await menuState(), EDIT_MENU);
    assert.equal((await field()).picked, "移動");
    // メニューにフォーカスが移っても確定しない。項目は、開く前の範囲に効く
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    assert.equal(await editing(), 1);
    await pick("太字");
    await hideMenu();
    assert.deepEqual(await field(), { text: "- ドラッグで**移動**", picked: "移動", focused: true });
    await rightClickField();
    await pick("インラインコード");
    await hideMenu();
    assert.equal((await field()).text, "- ドラッグで**`移動`**");
    // コピーと切り取り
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
    // 削除は、クリップボードを変えない
    await selectIn("で");
    await rightClickField();
    await pick("削除");
    await hideMenu();
    assert.equal((await field()).text, "- **`移動`**");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "ドラッグ");
    // 選ばずに閉じても、編集は続き、範囲はそのまま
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
    // メニューを閉じたあとは、フォーカスが外れると確定する（元の動き）
    await key("F2");
    await page.keyboard.type("!");
    await page.evaluate(() => document.querySelector(".mind-sweeper-field").blur());
    await settle();
    assert.equal(await editing(), 0);
    assert.ok((await text()).includes("- ドラッグで移動!\n"), await text());
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("編集中の右クリック: 貼り付けは、カーソルの位置にクリップボードの文字を入れる。1 行の入力欄では改行を空白にする", async () => {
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
    // 表の入力欄では、改行のまま入る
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

  await step("編集中の右クリック: コードブロックとルートでは書式を出さない。表では出す", async () => {
    const PLAIN = ["切り取り", "コピー", "(貼り付け)", "削除", "すべて選択"];
    await select("# これはコメント");
    await key("F2");
    await selectIn("npm");
    await rightClickField();
    assert.deepEqual(await menuState(), PLAIN);
    await hideMenu();
    // コードブロックでは、Ctrl+B もパネルの太字も効かない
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

  await step("パネルはたためて、開閉を覚える", async () => {
    const visible = () => page.locator(".mind-sweeper-palette-icons").isVisible();
    assert.equal(await visible(), true);
    await press("toggle");
    assert.equal(await visible(), false);
    assert.equal(await page.locator(".mind-sweeper-palette-button:visible").count(), 1);
    assert.equal(await page.evaluate(() => window.h.plugin.data.paletteOpen), false);
    // 開き直しても、たたんだまま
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

  // ---------------------------------------------------------------- 検索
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

  await step("検索: Ctrl+F で上部の中央に欄が出る。打つたびに探し、飛んだ先を選んで中央に置く。倍率は変えない", async () => {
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
    // 大文字と小文字は区別しない。選んでいるノードより後ろに無ければ、先頭の一致へ
    await page.keyboard.type("markdown");
    await settle();
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    assert.equal(await count(), "1 / 1");
    assert.deepEqual(await painted(), ["Markdown"]);
    await centered("Markdown をそのままマップで編集する");
    assert.equal(await scale(), zoom);
    assert.equal(await searchFocused(), true);
    // 一致なし。選択は動かない
    await page.keyboard.type("zzz");
    await settle();
    assert.equal(await count(), "一致なし");
    assert.equal(await selected(), "Markdown をそのままマップで編集する");
    assert.deepEqual(await painted(), []);
    assert.equal(await text(), SAMPLE);
  });

  await step("検索: Enter と F3 で次、Shift で前。端まで行ったら循環する", async () => {
    await page.keyboard.press("Control+a");
    await page.keyboard.type("ノード");
    await settle();
    // 選んでいたノード（Markdown…）より後ろの、最初の一致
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
    // 前へ・次へのボタン。押しても入力欄のフォーカスは動かない
    await page.locator('.mind-sweeper-search-button[data-key="next"]').click();
    await settle();
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await page.locator('.mind-sweeper-search-button[data-key="prev"]').click();
    await settle();
    assert.equal(await selected(), "Tab: 子ノード");
    assert.equal(await searchFocused(), true);
    assert.deepEqual(await painted(), ["ノード", "ノード", "ノード"]);
    // 見つけたノードは選択の色、キーワードはオレンジ（ハイライトの黄色とは別の色）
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

  await step("検索: マップにフォーカスがあっても F3 が効く。欄を開いたまま編集すると数え直す。Esc で閉じる", async () => {
    await click("マウス");
    assert.equal(await selected(), "マウス");
    assert.equal(await searchFocused(), false);
    assert.equal(await count(), "- / 3");
    await key("F3");
    assert.equal(await selected(), "ノードになるもの");
    await key("Shift+F3");
    assert.equal(await selected(), "Enter: 兄弟ノード");
    // ノードを足すと、一致が増える
    await key("Enter");
    await type("別のノード");
    assert.equal(await count(), "4 / 4");
    await key("Control+z");
    assert.equal(await count(), "3 / 3");
    assert.equal(await text(), SAMPLE);
    // マップの上の Esc で閉じる。色は消え、選択は残り、マップを動かせる
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.deepEqual(await painted(), []);
    assert.equal(await selected(), "Enter: 兄弟ノード");
    await key("ArrowUp");
    assert.equal(await selected(), "Tab: 子ノード");
    // 閉じているときの F3 は何もしない
    await key("F3");
    assert.equal(await selected(), "Tab: 子ノード");
  });

  await step("検索: ヘッダーの虫眼鏡でも開く。折りたたみの中を開いて飛ぶ。コードと表とルートも探す。欄の中の Esc と × で閉じる", async () => {
    await select("操作");
    await key("Space");
    await key("ArrowUp");
    assert.equal(await selected(), "仕様");
    await page.locator('.mock-action[data-icon="search"]').click();
    await settle();
    assert.equal(await searchOpen(), true);
    assert.equal(await searchFocused(), true);
    // 前の文字が残っていて、全部選ばれている。そのまま打つと置き換わる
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
    // 欄の上でドラッグしても、マップは動かない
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

  await step("検索: 編集中の Ctrl+F は、編集を確定してから欄を出す", async () => {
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

  // ---------------------------------------------------------------- 画像と動画
  await open();
  const MEDIA_SAMPLE = await page.evaluate(() => window.h.MEDIA_SAMPLE);
  const loadMedia = async () => {
    await page.evaluate(() => window.h.view.setViewData(window.h.MEDIA_SAMPLE, true));
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    // サムネイルの読み込みと、並べ直しを待つ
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

  await step("画像と動画: 埋め込みをサムネイルで見せ、文字からは記法を除く。動画と gif には ▶。ファイルは変えない", async () => {
    await loadMedia();
    assert.equal(await text(), MEDIA_SAMPLE);
    const one = await thumbs("構成の図");
    assert.deepEqual(one.map((t) => [t.kind, t.tag, t.play, t.h]), [["image", "IMG", false, 72]]);
    assert.equal(one[0].w, 96);
    const two = await thumbs("写真 と");
    assert.deepEqual(two.map((t) => [t.kind, t.play]), [["image", false], ["image", false]]);
    assert.ok(two[0].w <= 160 && two[0].x < two[1].x, JSON.stringify(two));
    assert.deepEqual((await thumbs("デモ")).map((t) => [t.kind, t.tag, t.play]), [["video", "VIDEO", true]]);
    // gif は、1 コマ目を写した動かない絵
    assert.deepEqual((await thumbs("操作")).map((t) => [t.kind, t.tag, t.play]), [["motion", "CANVAS", true]]);
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-thumb video").paused), true);
    // 見つからないファイルと、コードの中は、サムネイルにしない
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 5);
    assert.equal(
      await page.evaluate(() => {
        const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.includes("と書く"));
        return el.children[3].textContent.includes("構成図.png") + "|" + el.querySelectorAll(".mind-sweeper-thumb").length;
      }),
      "true|0",
    );
    // サムネイルの下で、ノード同士が重ならない
    const a = await need("構成の図");
    const b = await need("写真 と");
    assert.ok(b.y >= a.y + a.h - 1, JSON.stringify([a, b]));
    await page.screenshot({ path: path.join(shots, "20-media.png") });
    // 編集中はサムネイルを隠し、元の文字を見せる
    await select("構成の図");
    await key("F2");
    assert.equal(await fieldText(), "- 構成の図 ![[構成図.png]]");
    assert.equal(await page.locator(".mind-sweeper-node.is-editing .mind-sweeper-thumb:visible").count(), 0);
    await key("Escape");
    assert.equal(await text(), MEDIA_SAMPLE);
    assert.equal(await saves(), 0);
  });

  await step("画像と動画: サムネイルのクリックでモーダルが開く。閉じるボタン、外側のクリック、Esc で閉じる", async () => {
    await select("構成の図");
    const [t] = await thumbs("構成の図");
    const before = await pan();
    // 選んでいるノードのサムネイルでも、編集には入らない
    await page.mouse.click(t.x, t.y);
    await settle();
    assert.equal(await editing(), 0);
    assert.deepEqual(await viewer(), {
      tag: "IMG", src: "diagram.png", controls: null, name: "構成図.png", count: "1 / 5", buttons: ["close", "prev", "next"], focused: true,
    });
    assert.deepEqual(await pan(), before);
    // 幕はごく薄く、裏のマップが見える。画像には下地がある
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-viewer")).backgroundColor), "rgba(0, 0, 0, 0.1)");
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-viewer-media")).backgroundColor), "rgba(0, 0, 0, 0)");
    await page.screenshot({ path: path.join(shots, "21-viewer.png") });
    // モーダルの間、マップのキー操作は働かない
    await key("Delete");
    await key("ArrowDown");
    assert.equal(await text(), MEDIA_SAMPLE);
    // 画像の上のクリックでは閉じない
    await page.mouse.click(700, 410);
    assert.ok(await viewer());
    await page.locator(".mind-sweeper-viewer-close").click();
    await settle();
    assert.equal(await viewer(), null);
    assert.ok(await page.evaluate(() => document.activeElement === document.querySelector(".mind-sweeper-root")));
    assert.equal(await selected(), "構成の図");
    await key("ArrowDown");
    assert.equal(await selected(), "写真 と");
    // 2 つ目のサムネイルから開くと、その画像が出る。外側のクリックで閉じる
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

  await step("画像と動画: 前後の切り替えは文書の順で循環し、画像と動画を区別しない。裏のマップは、そのノードへ飛ぶ", async () => {
    // 次の動画のある見出しを折りたたみ、拡大しておく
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
    // 動画は、開いただけでは再生しない。中央に ▶ が出る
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
    // ▶ の丸は、動画の見えている短い辺の 16%（下限 24px）。Ctrl+ホイールで動画の大きさを変えると、一緒に変わる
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
    // いちばん大きくする（見本の動画は小さいので、最初は下限の 24px）
    await page.keyboard.down("Control");
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const play1 = await play();
    assert.ok(play1.side > 600 && play1.w > 96 && play1.w > play0.w && fits(play1), JSON.stringify([play0, play1]));
    assert.deepEqual([(await video()).dx, (await video()).dy], [0, 0]);
    await page.screenshot({ path: path.join(shots, "26-viewer-play-large.png") });
    // 少し小さくすると、▶ も小さくなる
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 400);
    await page.keyboard.up("Control");
    const play2 = await play();
    assert.ok(play2.side < play1.side && play2.w < play1.w && play2.w > 24 && fits(play2), JSON.stringify([play1, play2]));
    assert.deepEqual([(await video()).dx, (await video()).dy], [0, 0]);
    // いちばん小さくしても、24px より小さくはならない
    await page.keyboard.down("Control");
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 300);
    await page.keyboard.up("Control");
    const play3 = await play();
    assert.ok(play3.side <= 144.5 && Math.abs(play3.w - 24) < 0.1 && fits(play3), JSON.stringify(play3));
    assert.deepEqual([(await video()).dx, (await video()).dy], [0, 0]);
    await page.screenshot({ path: path.join(shots, "27-viewer-play-small.png") });
    assert.equal(await scale(), zoom);
    // ▶ を押すと、再生が始まり、操作の部品が出る。モーダルは閉じない
    await page.locator(".mind-sweeper-viewer-play").click();
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-viewer video").played.length > 0);
    const playing = await video();
    assert.deepEqual([playing.controls, playing.button, playing.started], [true, false, true]);
    assert.equal((await viewer()).focused, true);
    // Space で、再生と一時停止を切り替える
    await page.evaluate(() => {
      const v = document.querySelector(".mind-sweeper-viewer video");
      v.loop = true;
      return v.play();
    });
    await key("Space");
    assert.equal((await video()).paused, true);
    await key("Space");
    assert.equal((await video()).paused, false);
    // 切り替えて戻ると、また止まった状態から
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
    // 最後の次は最初、最初の前は最後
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

  await step("画像と動画: サムネイルからのドラッグはノードの移動。1 つだけのときは前後のボタンを出さない", async () => {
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
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading") && document.querySelector(".mind-sweeper-thumb img")?.complete);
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


  await step("画像と動画: 表と引用の中の埋め込みも、書いた場所にサムネイルで出る。コードブロックの中は文字のまま", async () => {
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
        // 「図」と「のとおり」の間にある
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
    // 表の中の 2 つ目（動画）から開くと、順番は文書の順（文、引用、表）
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
    // 編集に入ると、元の文字がそのまま出る
    await key("F2");
    assert.equal((await field()).text, "> 図 ![[構成図.png]] のとおり\n> 次の行");
    await key("Escape");
    assert.equal(await text(), BLOCKS);
    assert.equal(await saves(), saved);
  });

  await step("外のファイル: 落とすと、ノートと同じフォルダにコピーして、落とした所のノードの子の末尾に足す。画像と動画は埋め込み、ほかはリンク", async () => {
    const START = "- 資料\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.h.log.created.length = 0));
    /** ファイルを、タイトルが title のノード（無ければ背景）の上で動かす。 */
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
    // 運んでいる間は、落とす先のノードの色が変わる
    assert.equal(await drag("dragover", "資料", [["写真.png", "fixtures/diagram.png"]]), true);
    assert.ok((await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await drag("drop", "資料", [["写真.png", "fixtures/diagram.png"]]), true);
    await added("- 資料\n  - ![[写真.png]]\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.ok(!(await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.deepEqual(await created(), ["写真.png"]);
    // コピーしたことを、右下に知らせる。すぐ終わるコピーでは、経過は出さない
    const toasts = () => page.evaluate(() => window.h.log.toasts.slice());
    assert.equal((await toasts()).at(-1), "コピーしました: 写真.png");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-thumb img")?.complete);
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 1);
    // 同じ名前は、上書きせずに番号を付ける。ノードの無い所に落とすと、選んでいるノードの子の末尾
    await select("ほか");
    await drag("drop", null, [["写真.png", "fixtures/wide.jpg"]]);
    await added("- 資料\n  - ![[写真.png]]\n- ほか\n  - ![[写真 1.png]]\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.deepEqual(await created(), ["写真.png", "写真 1.png"]);
    // 知らせる名前は、番号が付いたあとの名前
    assert.equal((await toasts()).at(-1), "コピーしました: 写真 1.png");
    // 複数のファイルは、運んだ順に 1 つずつのノードになり、1 回の「元に戻す」で消える。画像でも動画でもない物は、リンクになる
    await drag("drop", "ほか", [["絵.png", "fixtures/diagram.png"], ["資料.pdf", null], ["動き.webm", "fixtures/clip.webm"]]);
    await added("- 資料\n  - ![[写真.png]]\n- ほか\n  - ![[写真 1.png]]\n  - ![[絵.png]]\n  - [[資料.pdf]]\n  - ![[動き.webm]]\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.deepEqual((await created()).slice(2), ["絵.png", "資料.pdf", "動き.webm"]);
    // まとめて持ち込んでも、知らせは 1 つ
    assert.deepEqual((await toasts()).slice(-2), ["コピーしました: 写真 1.png", "コピーしました: 絵.png、ほか 2 個"]);
    assert.equal(await page.locator('.mind-sweeper-thumb[data-kind="video"]').count(), 1);
    // リンクのノードには、サムネイルは出ない
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 4);
    await key("Control+z");
    assert.equal(await text(), "- 資料\n  - ![[写真.png]]\n- ほか\n  - ![[写真 1.png]]\n\n| 表 |\n| --- |\n| 中 |\n");
    // ふつうのファイルだけでも、コピーして、リンクのノードを足す。元に戻してもファイルは残るので、同じ名前には番号が付く
    assert.equal(await drag("dragover", "資料", [["資料.pdf", null]]), true);
    assert.ok((await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await drag("drop", "資料", [["資料.pdf", null]]), true);
    await added("- 資料\n  - ![[写真.png]]\n  - [[資料 1.pdf]]\n- ほか\n  - ![[写真 1.png]]\n\n| 表 |\n| --- |\n| 中 |\n");
    assert.deepEqual((await created()).slice(5), ["資料 1.pdf"]);
    // フォルダと、表の上は、何も起きない（ファイルもコピーしない）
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
    // 何も起きないときは、メッセージも出ない。すぐ終わるコピーでは「コピーしています…」は出ていない
    assert.equal(await messages(), shown);
    assert.ok(!(await toasts()).some((t) => t.startsWith("コピーしています")));
    assert.equal(await notices(), 0);
  });

  await step("外のファイル: 貼り付けでも足せる。クリップボードの画像は Pasted image の名前。編集中はカーソルの位置に入る", async () => {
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
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-thumb img")?.complete);
    await page.waitForTimeout(400);
    // 編集中は、ノードを足さず、カーソルの位置に埋め込みの文字を入れる
    await select("ほか");
    await key("F2");
    await paste(".mind-sweeper-field", "図.png");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-field")?.textContent.includes("![["));
    assert.deepEqual(await field(), { text: "- ほか![[図.png]]", picked: "", focused: true });
    assert.equal(await editing(), 1);
    await key("Enter");
    assert.equal(await text(), `- 資料\n  - ![[${name}]]\n- ほか![[図.png]]\n`);
    await page.waitForFunction(() => document.querySelectorAll(".mind-sweeper-thumb").length === 2);
    // ふつうのファイルの貼り付けは、コピーして、リンクのノードを足す。編集中は、カーソルの位置にリンクを入れる
    await select("資料");
    await paste(".mind-sweeper-root", "見積.xlsx");
    await page.waitForFunction(() => window.h.text().includes("[[見積.xlsx]]"));
    assert.equal(await text(), `- 資料\n  - ![[${name}]]\n  - [[見積.xlsx]]\n- ほか![[図.png]]\n`);
    // 足したノードの文字が描かれるのを待つ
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

  await step("保管庫のファイル: Obsidian の中から運んだファイルは、コピーせずに足す。画像と動画は埋め込み、ほかはリンク", async () => {
    const START = "- 資料\n- ほか\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.h.log.created.length = 0));
    const shown = await messages();
    /**
     * Obsidian の中のドラッグのつもりで、運んでいる物（draggable）を app.dragManager に置いてから、
     * タイトルが title のノード（無ければ背景、"field" なら入力欄）の上でイベントを起こす。ブラウザのファイルは運ばない。
     * 名前が / で終わる物はフォルダ。how が getter なら、getDraggable で渡す（Obsidian 1.16.1 から）。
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
    // 画像: 運んでいる間は色が変わり、落とすと埋め込みのノードになる
    const image = { type: "file", file: "図/構成図.png" };
    assert.equal(await carry("dragover", "資料", image), true);
    assert.ok((await need("資料")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await carry("drop", "資料", image), true);
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n" + TABLE);
    assert.ok(!(await need("資料")).cls.includes("mind-sweeper-drop-child"));
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-thumb img")?.complete);
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".mind-sweeper-thumb").count(), 1);
    // ノート: リンクのノードになる。ノードの無い所に落とすと、選んでいるノードの子の末尾
    await select("ほか");
    assert.equal(await carry("drop", null, { type: "file", file: "企画/企画メモ.md" }), true);
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n  - [[企画メモ]]\n" + TABLE);
    // 複数: フォルダは除いて、運んだ順に 1 つずつ。1 回の「元に戻す」で消える
    const many = { type: "files", files: ["wide.jpg", "フォルダ/", "資料.pdf"] };
    assert.equal(await carry("dragover", "ほか", many, "getter"), true);
    assert.equal(await carry("drop", "ほか", many, "getter"), true);
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n  - [[企画メモ]]\n  - ![[wide.jpg]]\n  - [[資料.pdf]]\n" + TABLE);
    await key("Control+z");
    await added("- 資料\n  - ![[構成図.png]]\n- ほか\n  - [[企画メモ]]\n" + TABLE);
    // リンクを運んだときは、リンク先のファイル（見出しの指定は除いて探す）
    assert.equal(await carry("drop", "資料", { type: "link", linktext: "操作.gif#見出し", sourcePath: "ほかのノート.md" }), true);
    await added("- 資料\n  - ![[構成図.png]]\n  - ![[操作.gif]]\n- ほか\n  - [[企画メモ]]\n" + TABLE);
    const before = await text();
    // 受け取る物が無いとき（フォルダ、見つからないリンク、何も運んでいない文字のドラッグ）は、受け取らない
    for (const nothing of [{ type: "folder", file: "フォルダ/" }, { type: "files", files: ["フォルダ/"] }, { type: "link", linktext: "無い" }, { type: "heading" }, null]) {
      assert.equal(await carry("dragover", "資料", nothing), false);
      assert.ok(!(await need("資料")).cls.includes("mind-sweeper-drop-child"));
      assert.equal(await carry("drop", "資料", nothing), false);
    }
    // 表の上は、色も変わらず、何も足さない
    await carry("dragover", "表中", image);
    assert.ok(!(await need("表中")).cls.includes("mind-sweeper-drop-child"));
    assert.equal(await carry("drop", "表中", image), true);
    // プレゼン中は、何もしない
    await page.evaluate(() => window.h.view.setPresenting(true));
    assert.equal(await carry("drop", "資料", image), true);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await page.waitForTimeout(300);
    assert.equal(await text(), before);
    // 編集中は、ノードを足さず、カーソルの位置に入れる。編集は続く
    await page.waitForFunction(() => [...document.querySelectorAll(".mind-sweeper-node")].some((n) => n.children[3].textContent.trim() === "企画メモ"));
    await select("企画メモ");
    await key("F2");
    assert.equal(await carry("drop", "field", { type: "files", files: ["資料.pdf", "wide.jpg"] }), true);
    assert.deepEqual(await field(), { text: "- [[企画メモ]][[資料.pdf]] ![[wide.jpg]]", picked: "", focused: true });
    assert.equal(await editing(), 1);
    await key("Escape");
    assert.equal(await text(), before);
    // どれもコピーはしていない。コピーしていないので、メッセージも出ない
    assert.deepEqual(await page.evaluate(() => window.h.log.created.slice()), []);
    assert.equal(await messages(), shown);
    assert.equal(await notices(), 0);
    await page.evaluate(() => delete window.h.app.dragManager);
  });

  await step("保管庫のファイル: PC から運んだファイルが保管庫の中にあれば、ふつうのファイルでもコピーしない", async () => {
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
      // 元の場所つきのファイル（Electron が教える場所の代わり）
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
    // 保管庫の中の 2 つはコピーせず、外の 1 つだけコピーする
    assert.equal(await text(), "- 資料\n  - [[仕様.pdf]]\n  - ![[構成図.png]]\n  - [[見積.xlsx]]\n");
    assert.deepEqual(await page.evaluate(() => window.h.log.created.slice()), ["見積.xlsx"]);
    // 知らせに数えるのは、コピーした物だけ（少し前の同じ文の箱が残っていれば、重ねずにその箱を使う）
    assert.ok((await shownMessages()).includes("コピーしました: 見積.xlsx"), JSON.stringify(await shownMessages()));
    assert.ok(!(await shownMessages()).some((t) => t.includes("ほか")));
    await page.evaluate(() => window.restoreVault());
  });

  await step("メッセージ: 時間のかかるコピーは経過を出して結果に変える。失敗の知らせも右下に出て、Obsidian の通知は使わない", async () => {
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
    /** 名前だけのファイルを、「資料」のノードに落とす。 */
    const drop = (names) =>
      page.evaluate((names) => {
        const data = new DataTransfer();
        for (const name of names) data.items.add(new File([new Uint8Array(4)], name));
        const target = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim() === "資料").children[3];
        const r = target.getBoundingClientRect();
        target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }));
      }, names);
    // 時間がかかるコピー: はじめは何も出ず、0.5 秒を超えると「コピーしています…」が出る
    await drop(["大きい.pdf"]);
    await page.waitForTimeout(250);
    assert.deepEqual(await shownMessages(), []);
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-toast")?.textContent === "コピーしています…");
    assert.equal(await text(), "- 資料\n");
    // 終わると、同じ箱が、そのまま結果に変わる
    await page.evaluate(() => (document.querySelector(".mind-sweeper-toast").dataset.mark = "同じ箱"));
    await page.waitForFunction(() => window.h.text().includes("[[大きい.pdf]]"));
    await settle();
    assert.deepEqual(await shownMessages(), ["コピーしました: 大きい.pdf"]);
    assert.equal(await page.evaluate(() => document.querySelector(".mind-sweeper-toast").dataset.mark), "同じ箱");
    await page.locator(".mind-sweeper-toast").click();
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-toast"));
    // 取り込めないファイル: ノードは足さず、右下に知らせる（コンソールのエラーは、ここでは出てよい）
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
    // クリップボードを使えないとき
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, "readText", { value: () => Promise.reject(new Error("読めない")), configurable: true }));
    const b = await need("資料");
    await page.mouse.click(b.x + 10, b.y + b.h / 2, { button: "right" });
    await pick("貼り付け");
    assert.deepEqual(await shownMessages(), ["クリップボードを使えませんでした。"]);
    await page.evaluate(() => delete navigator.clipboard.readText);
    // ルートの名前に使えない文字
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

  await step("長押し: 子のあるなしによらず編集に入り、記号を除いた文字の全体を選ぶ。動かせばドラッグ、すぐ離せばクリック", async () => {
    const START = "# 計画\n\n## 目的\n\n- 背景\n  - 理由\n- [ ] 資料を読む\n- [[企画メモ]]\n\n| 表 |\n| --- |\n| 中 |\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), START);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(300);
    /** ノードの中の場所（part は、文字 title、右端の丸 fold、四角 check）の真ん中。 */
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
    /** 押したまま ms 待つ。離す前の様子を返してから、離す。 */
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
    // 子のあるノード（選んでいない）: 編集に入り、記号の後ろが全部選ばれる。離しても、範囲はそのままで、たたまれない
    let held = await hold("背景");
    assert.deepEqual(held.field, { text: "- 背景", picked: "背景", focused: true });
    assert.deepEqual(await field(), { text: "- 背景", picked: "背景", focused: true });
    assert.equal(await editing(), 1);
    assert.ok(await box("理由"));
    // そのまま打つと置き換わる
    await type("経緯");
    assert.equal(await text(), START.replace("- 背景", "- 経緯"));
    assert.ok(await box("理由"));
    await key("Control+z");
    assert.equal(await text(), START);
    // 0.5 秒より短いうちは、まだ入らない。離せば、ふつうのクリック（選んでいないノードは、選ぶだけ）
    await select("目的");
    held = await hold("背景", "title", 250);
    assert.equal(held.editing, 0);
    assert.equal(await editing(), 0);
    await page.waitForTimeout(400);
    assert.equal(await editing(), 0);
    assert.equal(await selected(), "背景");
    assert.ok(await box("理由"));
    // 見出し、チェックつき、リンクだけのノード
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
    // 表は、複数行の入力欄で、全体を選ぶ
    held = await hold("表中");
    assert.equal(held.field.text, "| 表 |\n| --- |\n| 中 |");
    assert.equal(held.field.picked, held.field.text);
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 1);
    await key("Escape");
    assert.equal(await text(), START);
    // ルート、右端の丸、四角、プレゼン中は、長押ししても編集に入らない
    await select("目的");
    const root = await page.evaluate(() => window.h.view.file.basename);
    assert.equal((await hold(root)).editing, 0);
    assert.equal(await editing(), 0);
    assert.equal((await hold("背景", "fold")).editing, 0);
    assert.equal(await editing(), 0);
    // 丸は、離したときに、ふつうのクリックとして開閉する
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
    // 動かしたらドラッグ。止めて待っても、編集には入らない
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
    // すぐ離すクリックは、今までどおり（選んでいる子のあるノードは、たたむ）
    await select("背景");
    await click("背景");
    assert.equal(await editing(), 0);
    assert.equal(await box("理由"), null);
    await click("背景");
    assert.ok(await box("理由"));
  });

  await step("リンク: http と mailto で始まる文字は、表示だけリンクになる。ファイルは書き換えない", async () => {
    const LINKS =
      "- 詳しくは https://example.com/a を見る\n- 連絡は mailto:taro@example.com まで\n- https://example.com/bを見る。\n- (https://example.com/c_(d)) です, http://example.com/e.\n- `https://example.com/f` と書く\n- [公式](https://example.com/g) と <https://example.com/h>\n- ただの文\n\n> 引用の https://example.com/i です\n\n```\nhttps://example.com/j\n```\n";
    await page.evaluate((t) => window.h.view.setViewData(t, true), LINKS);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(200);
    const saved = await saves();
    // テストでは、外のページを開かせない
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
    // 見える文字は元のまま（< > は出ない）
    assert.ok(await box("詳しくは https://example.com/a を見る"));
    assert.ok(await box("https://example.com/bを見る。"));
    assert.ok(await box("(https://example.com/c_(d)) です, http://example.com/e."));
    assert.equal(await text(), LINKS);
    assert.equal(await saves(), saved);
    // リンクのクリックでは、編集にも開閉にもならない。編集中の入力欄は元の文字
    await select("詳しくは https://example.com/a を見る");
    await page.locator('.mind-sweeper-node a[href="https://example.com/a"]').click();
    await settle();
    assert.equal(await editing(), 0);
    await key("F2");
    assert.equal(await fieldText(), "- 詳しくは https://example.com/a を見る");
    await key("Escape");
    assert.equal(await text(), LINKS);
  });


  // ------------------------------------------------------------------ 7 回目: ヘッダー、モーダルの大きさ、入力欄の幅、プレゼン、エクスポート
  await open();
  const action = (icon) => page.locator(`.mock-action[data-icon="${icon}"]`);
  const load = async (t) => {
    await page.evaluate((v) => window.h.view.setViewData(v, true), t);
    await page.waitForFunction(() => !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(250);
  };

  await step("ヘッダーのボタン: 左から、検索、プレゼン、すべて展開、すべて折りたたむ、全体を表示、Markdown、ヘルプ", async () => {
    const icons = await page.evaluate(() => [...document.querySelectorAll(".view-actions .mock-action")].map((b) => b.dataset.icon));
    // ヘルプの絵は、新しい名前（circle-question-mark）が無い Obsidian では、前の名前を使う
    assert.deepEqual(icons, ["search", "play", "chevrons-up-down", "chevrons-down-up", "maximize", "file-text", "circle-help"]);
    // ボタンの列の左に、今の倍率が出る。倍率が変わると、数字も変わる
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

  await step("ヘルプ: ボタンでショートカットキーの表がウィンドウの中央に出て、Esc・外側・× で閉じる。開いている間、マップのキーは働かない", async () => {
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
    await action("circle-help").click();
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
    // 開いている間は、マップのキーが働かない（ノードが足されない、消えない、選択が動かない）
    const before = await page.evaluate(() => window.h.view.getViewData());
    for (const k of ["Enter", "Tab", "Delete", "ArrowDown", "x"]) await key(k);
    await settle();
    assert.equal(await page.evaluate(() => window.h.view.getViewData()), before);
    assert.equal(await editing(), 0);
    assert.equal(await selected(), "一");
    assert.notEqual(await help(), null);
    // Esc で閉じ、フォーカスはマップに戻る（続けてキーで動かせる）
    await key("Escape");
    assert.equal(await help(), null);
    await key("ArrowDown");
    await settle();
    assert.equal(await selected(), "二");
    // ボタンをもう一度押すと閉じる。外側（幕）のクリックと × でも閉じる。表の中のクリックでは閉じない
    await action("circle-help").click();
    assert.notEqual(await help(), null);
    await page.locator(".mind-sweeper-help-title").click();
    assert.notEqual(await help(), null);
    await page.mouse.click(6, 300);
    assert.equal(await help(), null);
    await action("circle-help").click();
    await page.locator(".mind-sweeper-help-close").click();
    assert.equal(await help(), null);
    // 編集中に押すと、入力を確定してから出す
    await key("F2");
    await page.keyboard.type("x");
    await page.evaluate(() => window.h.view.canvas.toggleHelp());
    await settle();
    assert.notEqual(await help(), null);
    assert.ok((await page.evaluate(() => window.h.view.getViewData())).includes("- 二x"));
    // ノートを読み込み直すと閉じる。プレゼン中は出さない（ボタンも隠れる。そちらはプレゼンの場面で見る）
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

  await step("モーダル: Ctrl+ホイールで大きさを変える。最小はサムネイルの枠の 2 倍、最大は画面に収まるまで。切り替えると戻る", async () => {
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
    // Ctrl なしのホイールは何もしない
    await page.mouse.wheel(0, 300);
    assert.deepEqual(await size(), start);
    // 下へ回すと小さくなり、幅 320・高さ 144 の枠に収まる大きさで止まる
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 100);
    const smaller = await size();
    assert.ok(smaller.w < start.w && Math.abs(smaller.ratio - start.ratio) < 0.02, JSON.stringify([start, smaller]));
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 300);
    const min = await size();
    assert.ok(min.w <= 320.5 && min.h <= 144.5, JSON.stringify(min));
    assert.ok(Math.abs(min.w - 320) < 1 || Math.abs(min.h - 144) < 1, JSON.stringify(min));
    assert.ok(Math.abs(min.ratio - start.ratio) < 0.02);
    // 上へ回すと大きくなり、画面に収まるいちばん大きな大きさで止まる（元の画素より大きくなる）
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const max = await size();
    assert.ok(max.w <= 1400 - 144 + 0.5 && max.h <= 820 - 112 + 0.5, JSON.stringify(max));
    assert.ok(Math.abs(max.w - (1400 - 144)) < 1 || Math.abs(max.h - (820 - 112)) < 1, JSON.stringify(max));
    assert.ok(max.w > start.w);
    // 裏のマップの倍率は変わらない
    assert.equal(await scale(), zoom);
    // 切り替えて戻ると、最初の大きさ
    await key("ArrowRight");
    await key("ArrowLeft");
    await page.waitForFunction(() => document.querySelector(".mind-sweeper-viewer-media").getBoundingClientRect().width > 0);
    assert.deepEqual(await size(), start);
    await key("Escape");
    assert.equal(await text(), MEDIA_SAMPLE);
  });

  await step("コード・引用・表の入力欄の幅は、いちばん長い行に合わせる。打つと広がり、上限で折り返す", async () => {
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
    // 「> 短い引用」の 1 行が収まるくらい。上限（40em）よりずっと狭く、下限（8em）以上
    assert.ok(a.w >= a.em * 8 - 1 && a.w < a.em * 12, JSON.stringify(a));
    assert.ok(a.node < shown + a.em * 8, JSON.stringify([a, shown]));
    await page.keyboard.type("あ".repeat(10));
    const b = await field();
    assert.ok(Math.abs(b.w - a.w - a.em * 10) < a.em * 3 && b.w > a.w + a.em * 5, JSON.stringify([a, b]));
    // 行を足しても、短い行なら幅は変わらない
    await key("Alt+Enter");
    await page.keyboard.type("> 2");
    assert.ok(Math.abs((await field()).w - b.w) < 1);
    await key("Escape");
    assert.equal(await text(), BLOCKS);
    // 上限より長い行は、上限で止まって折り返す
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

  /** テーマの薄い文字の色（--text-faint）。 */
  const faintColor = () =>
    page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-faint)";
      document.querySelector(".mind-sweeper-root").append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
  /** ノードの文字の中の、コメントの所（薄い色で見せる文字）。 */
  const commentSpans = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      if (!el) throw new Error("ノードが見つからない: " + t + " / " + [...document.querySelectorAll(".mind-sweeper-node")].map((n) => JSON.stringify(n.children[3].textContent.trim().split("\n")[0])).join(" "));
      return [...el.children[3].querySelectorAll(".mind-sweeper-comment")].map((c) => ({ text: c.textContent, color: getComputedStyle(c).color, shown: c.getClientRects().length > 0 }));
    }, title);

  await step("コメント: <!-- --> と %% %% は、文字のまま薄い色で見える。まとめて 1 つのノードで、複数行の入力欄で直せる。カーソルと長押しは、記号を除いた中身に合わせる", async () => {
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
    // 1 行のコメントと Obsidian のコメント: 空のノードにならず、記号ごと見える
    assert.deepEqual(await look("<!-- あとで直す -->"), { kind: "comment", text: "<!-- あとで直す -->", color: faint, space: "pre-wrap", tags: 0, thumbs: 0 });
    assert.deepEqual(await look("%% 非公開 %%"), { kind: "comment", text: "%% 非公開 %%", color: faint, space: "pre-wrap", tags: 0, thumbs: 0 });
    // 複数行のコメント: 1 つのノード。中の見出し・太字・埋め込みは、描かずに文字のまま
    assert.deepEqual(await look("<!--"), { kind: "comment", text: "<!--\n# 下書き\n  **太字** ![[構成図.png]]\n-->", color: faint, space: "pre-wrap", tags: 0, thumbs: 0 });
    assert.equal(await box("下書き"), null);
    // 項目の文字がコメントだけのとき: 項目のまま、文字を薄く見せる
    const item = await look("<!-- 項目のメモ -->");
    assert.deepEqual([item.kind, item.text], ["bullet", "<!-- 項目のメモ -->"]);
    assert.deepEqual(await commentSpans("<!-- 項目のメモ -->"), [{ text: "<!-- 項目のメモ -->", color: faint, shown: true }]);

    // コメントの上では、打ち始めても編集に入らず、子も足せない（コード・引用・表と同じ）
    await select("<!--");
    await page.keyboard.type("a");
    assert.equal(await page.locator("textarea.mind-sweeper-block-field").count(), 0);
    await key("Tab");
    assert.equal(await text(), COMMENTS);
    // F2 で複数行の入力欄。書式のメニューは出さない。直すと、その行だけが変わる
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
    // 閉じる記号を消すと、ふつうの文に戻る（中の見出しは見出しになる。後ろに閉じる記号があれば、そこまでがコメント）
    await key("F2");
    await area.evaluate((a) => a.setSelectionRange(a.value.length - 4, a.value.length));
    await page.keyboard.press("Delete");
    await key("Enter");
    assert.equal((await need("下書き")).kind, "heading");
    for (let i = 0; i < 5 && (await text()) !== COMMENTS; i++) await key("Control+z");
    assert.equal(await text(), COMMENTS);
    assert.equal((await look("<!--")).kind, "comment");

    // 編集に入ったときのカーソルは、中の文字の末尾（閉じる記号の手前）。そのまま打つと、中に続けて書ける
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
    // 項目の文字がコメントだけのときも同じ
    await select("<!-- 項目のメモ -->");
    await key("F2");
    await type("!");
    assert.equal(await text(), COMMENTS.replace("項目のメモ", "項目のメモ!"));
    await key("Control+z");
    assert.equal(await text(), COMMENTS);

    // 書式とアイコンは、コメントにも、文字がコメントだけの項目にも付かない（選んでいるときも、編集中の範囲にも）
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

    // 長押しで入ると、記号を除いた中の文字だけを選ぶ。そのまま打つと、中身が置き換わる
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

  await step("コメント: 文の途中のコメントは、そこだけ薄い色で見える。プレゼン中は、コメントのノードも、文の途中のコメントも見せない", async () => {
    const NOTE =
      "# 章\n\n<!-- メモのノード -->\n\n- 項目 <!-- 途中 --> 続き\n- **太字** %% 非公開 %%\n- `<!-- コード -->` の話\n- <!-- 項目のメモ -->\n  - 残る子\n- <!-- 子の無いメモ -->\n- 最後\n\n| 表 | 値 <!-- 表のメモ --> |\n| --- | --- |\n| a | b |\n";
    await load(NOTE);
    const faint = await faintColor();
    const bodyColor = (title) =>
      page.evaluate((t) => getComputedStyle([...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t).children[3]).color, title);
    // 文の途中、文の後ろ、表の中: 文字は全部見えて、コメントの所だけ薄い。行内のコードの中は、コメントにしない
    assert.deepEqual(await commentSpans("項目 <!-- 途中 --> 続き"), [{ text: "<!-- 途中 -->", color: faint, shown: true }]);
    assert.notEqual(await bodyColor("項目 <!-- 途中 --> 続き"), faint);
    assert.deepEqual(await commentSpans("太字 %% 非公開 %%"), [{ text: "%% 非公開 %%", color: faint, shown: true }]);
    assert.deepEqual(await commentSpans("<!-- コード --> の話"), []);
    assert.deepEqual(await commentSpans("表値 <!-- 表のメモ -->ab"), [{ text: "<!-- 表のメモ -->", color: faint, shown: true }]);
    // 編集では、全部がふつうの文字。種類は項目のままで、太字も付けられる
    await select("項目 <!-- 途中 --> 続き");
    assert.equal((await need("項目 <!-- 途中 --> 続き")).kind, "bullet");
    await key("F2");
    assert.deepEqual(await field(), { text: "- 項目 <!-- 途中 --> 続き", picked: "", focused: true });
    await key("Escape");
    await key("Control+b");
    assert.equal(await text(), NOTE.replace("- 項目 <!-- 途中 --> 続き", "- **項目 <!-- 途中 --> 続き**"));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // プレゼンに入ると、コメントのノードと、文字がコメントだけで子の無い項目は外れ、文の途中のコメントは消える
    await select("<!-- 子の無いメモ -->");
    const scaleNow = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const wide = (await need("項目 <!-- 途中 --> 続き")).w / (await scaleNow());
    await page.evaluate(() => window.h.view.setPresenting(true));
    await page.waitForTimeout(700);
    for (const title of ["<!-- メモのノード -->", "<!-- 子の無いメモ -->"]) assert.equal(await box(title), null, title);
    // 文字がコメントだけでも、子のある項目は残す。文字の無い「・」だけのノードになり、子はその下に見える
    assert.deepEqual(await commentSpans("<!-- 項目のメモ -->"), [{ text: "<!-- 項目のメモ -->", color: faint, shown: false }]);
    assert.ok((await need("<!-- 項目のメモ -->")).w / (await scaleNow()) < 40);
    assert.ok((await need("残る子")).x > (await need("<!-- 項目のメモ -->")).x);
    assert.deepEqual(await commentSpans("項目 <!-- 途中 --> 続き"), [{ text: "<!-- 途中 -->", color: faint, shown: false }]);
    assert.deepEqual(await commentSpans("表値 <!-- 表のメモ -->ab"), [{ text: "<!-- 表のメモ -->", color: faint, shown: false }]);
    assert.ok((await need("項目 <!-- 途中 --> 続き")).w / (await scaleNow()) < wide - 20);
    // 隠れたノードを選んでいたら、見えている先祖に移る。矢印は、隠れたノードを飛ばす
    assert.equal(await selected(), "章");
    await click("最後");
    await key("ArrowUp");
    assert.equal(await selected(), "<!-- 項目のメモ -->");
    await key("ArrowRight");
    assert.equal(await selected(), "残る子");
    // 残ったノードの全体が、画面に収まっている
    assertFitted(await fitInfo(), "コメントを隠したあと");
    assert.equal(await text(), NOTE);
    // 終えると、元どおり見える
    await page.evaluate(() => window.h.view.setPresenting(false));
    await page.waitForTimeout(500);
    for (const title of ["<!-- メモのノード -->", "<!-- 項目のメモ -->", "残る子", "<!-- 子の無いメモ -->"]) assert.ok(await box(title), title);
    assert.deepEqual(await commentSpans("項目 <!-- 途中 --> 続き"), [{ text: "<!-- 途中 -->", color: faint, shown: true }]);
    assert.equal(await text(), NOTE);
  });

  await step("区切り線: 枝と同じ点線で見せ、書いた場所（前の見出しの中）に置く。線を動かしても、ほかのノードはつられて動かない", async () => {
    const NOTE = "### 要約\n\n要約の文\n\n---\n\n### 仕組み\n\n#### 層\n\n- 項目\n\n---\n\n締めの文\n";
    await load(NOTE);
    const rules = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.mind-sweeper-node[data-kind="rule"]')].map((n) => {
          const bar = n.children[3].getBoundingClientRect();
          const r = n.getBoundingClientRect();
          const m = new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform);
          // 線は、枝と同じ SVG の線として描く（枝から続く 1 本の点線）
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
    // 枝の線と同じ色
    const faint = await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-edges path:not(.is-rule)")).stroke);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".mind-sweeper-edges path:not(.is-rule)")).strokeDasharray), "none");
    const shown = await rules();
    assert.equal(shown.length, 2);
    // 文字は出さず、枝と同じ色・同じ太さの点線（枝も、線へつながる分は点線）。長さは、同じ並びでいちばん幅の広いノードに合わせる
    const zoomNow = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".mind-sweeper-world")).transform).a);
    const widths = [];
    for (const title of ["要約の文", "項目", "締めの文"]) widths.push((await need(title)).w / zoomNow);
    for (const r of shown) {
      assert.deepEqual({ text: r.text, line: r.line, dotted: r.dotted, bar: r.bar }, { text: "", line: `1px 2px, 3px ${faint}`, dotted: true, bar: 0 });
      // このノートの並びは、いちばん広いノードでも 96px より狭いので、最小の長さになる
      assert.ok(Math.max(...widths) < 96, JSON.stringify(widths));
      assert.ok(Math.abs(r.w - 96) < 1, JSON.stringify([r, widths]));
    }
    // 96px〜480px のあいだなら、いちばん幅の広いノードと同じ長さ。それより広いノード（表）があっても、480px で止まる
    await load("## 要約\n\nこの文は、同じ並びでいちばん長い文のノードです。\n\n---\n\n締め\n");
    const fitTo = await page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.textContent.startsWith("この文は")).offsetWidth);
    assert.ok(fitTo > 96 && fitTo < 480, String(fitTo));
    assert.ok(Math.abs((await rules())[0].w - fitTo) < 1, JSON.stringify([await rules(), fitTo]));
    await load("## 要約\n\n| 一つ目の列の見出し | 二つ目の列の見出し | 三つ目の列の見出し | 四つ目の列の見出し | 五つ目の列の見出し |\n| --- | --- | --- | --- | --- |\n| あいうえおかきくけこ | あいうえおかきくけこ | あいうえおかきくけこ | あいうえおかきくけこ | あいうえおかきくけこ |\n\n---\n\n締め\n");
    const wide = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.mind-sweeper-node[data-kind="table"]')].map((n) => n.offsetWidth)));
    assert.ok(wide > 480, String(wide));
    assert.ok(Math.abs((await rules())[0].w - 480) < 1, JSON.stringify([await rules(), wide]));
    await load(NOTE);
    // 見出しの間の線は、書かれた場所（前の見出しの中）のまま（左端がそろい、上から 要約の文 → 線。見出しより右）
    const first = [await need("要約の文"), shown[0]];
    assert.ok(Math.abs(first[1].x - first[0].x) < 1.5 && first[1].y > first[0].y, JSON.stringify(first));
    assert.ok(first[0].x > (await need("要約")).x + 20);
    // 後ろに文が続く線も同じ。線の後ろの文も動かない（上から 項目 → 線 → 締めの文）
    const inside = [await need("項目"), shown[1], await need("締めの文")];
    for (const b of inside) assert.ok(Math.abs(b.x - inside[0].x) < 1.5, JSON.stringify(inside.map((t) => t.x)));
    for (let i = 1; i < inside.length; i++) assert.ok(inside[i].y > inside[i - 1].y, JSON.stringify(inside.map((t) => t.y)));
    assert.ok(inside[0].x > (await need("層")).x + 20);
    await page.screenshot({ path: path.join(shots, "23-rule.png") });

    // 選べる。F2 では、書いた記号が 1 行の入力欄に出る。太字やアイコンは付かない
    await click("");
    assert.ok((await need("")).cls.includes("is-selected"));
    await key("F2");
    assert.deepEqual(await field(), { text: "---", picked: "", focused: true });
    await key("Escape");
    await key("Control+b");
    assert.equal(await text(), NOTE);
    assert.equal((await rules()).length, 2);
    // 子は足せない（Tab）。ファイルは変わらない
    await key("Tab");
    await settle();
    assert.equal(await editing(), 0);
    assert.equal(await text(), NOTE);

    // 線で Enter を押すと、同じ見出しの中に、文が足される
    await key("Enter");
    await type("追加");
    assert.equal(await text(), NOTE.replace("### 仕組み", "追加\n\n### 仕組み"));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // 文の後ろで Enter を押して --- と書くと、その場所で、線になる。知らせは出ない
    await select("要約の文");
    await key("Enter");
    await type("***");
    assert.equal(await text(), NOTE.replace("要約の文\n\n---", "要約の文\n\n***\n\n---"));
    assert.equal((await rules()).length, 3);
    assert.deepEqual(await shownMessages(), []);
    for (const r of await rules()) if (r.y < (await need("仕組み")).y) assert.ok(Math.abs(r.x - first[0].x) < 1.5, JSON.stringify(r));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // 線を項目の右半分へ落とすと、項目の子の線になる（「- ---」という文にはならない）。元に戻せる
    await drag("", "項目", "right");
    await settle();
    assert.equal(await text(), "### 要約\n\n要約の文\n\n### 仕組み\n\n#### 層\n\n- 項目\n\n  ---\n\n---\n\n締めの文\n");
    const itemX = (await need("項目")).x;
    const under = (await rules()).find((r) => r.x > itemX);
    assert.ok(under, "項目の子の線が無い");
    // 同じ並びにほかのノードが無い線は、既定の長さ
    assert.ok(Math.abs(under.w - 144) < 1, JSON.stringify(under));
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // 線を消しても、後ろの文の場所と種類は変わらない
    await page.mouse.click(shown[1].x + 60, shown[1].y + 8);
    await key("Delete");
    assert.equal(await text(), NOTE.replace("- 項目\n\n---\n\n締めの文", "- 項目\n\n締めの文"));
    assert.equal((await need("締めの文")).kind, "text");
    assert.ok((await need("締めの文")).x > (await need("層")).x + 20);
    await key("Control+z");
    assert.equal(await text(), NOTE);

    // 線を、見出しの手前（見出しどうしの間）へ動かすと、すぐ前の見出しの中に入り、右下に知らせる。
    // ほかのノード（離れた線と、その後ろの項目）は、つられて動かない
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
    // 動かした線は「並べる物」の中（「一番目」と同じ並びの下）に、残りの線と項目は「ドラッグ」の子のまま
    const item = await need("一番目");
    assert.ok(Math.abs(after.lines[0].x - item.x) < 1.5 && after.lines[0].y > item.y && after.lines[0].y < after.head.y, JSON.stringify([after, item]));
    for (const kept of [after.a, after.lines[1], after.b]) assert.ok(kept.x > after.head.x + 20 && kept.y > after.lines[0].y, JSON.stringify(after));
    assert.ok((await need("aaaa")).x > after.b.x + 20);
    assert.deepEqual(await shownMessages(), ["区切り線を、すぐ前の見出しの中に置きました。"]);
    await key("Control+z");
    assert.equal(await text(), DRAG);
    await load(NOTE);

    // プレゼン中も、線は同じに見える
    await page.evaluate(() => window.h.view.setPresenting(true));
    await page.waitForTimeout(700);
    assert.deepEqual((await rules()).map((r) => r.line), [`1px 2px, 3px ${faint}`, `1px 2px, 3px ${faint}`]);
    await page.evaluate(() => window.h.view.setPresenting(false));
    await page.waitForTimeout(500);
    assert.equal(await text(), NOTE);
  });

  await step("種類の知らせ: 置いた場所に合わせて種類が変わると、右下に出す。変わらなければ出さない", async () => {
    const NOTE = "# 章\n\n## 節\n\n- 親\n- 兄弟\n\n# 終わり\n\n文\n";
    await load(NOTE);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    // 文を項目の子に落とすと、バレットになる
    await drag("文", "親", "right");
    await settle();
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n  - 文\n- 兄弟\n\n# 終わり\n");
    assert.deepEqual(await shownMessages(), ["置いた場所に合わせて、文をバレットに変えました。"]);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    // 元に戻すときは、出さない
    await key("Control+z");
    assert.equal(await text(), NOTE);
    assert.deepEqual(await shownMessages(), []);
    // 見出しを項目の子に落とすと、バレットになる
    await drag("終わり", "兄弟", "right");
    await settle();
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n- 兄弟\n  - 終わり\n    文\n");
    assert.deepEqual(await shownMessages(), ["置いた場所に合わせて、見出しをバレットに変えました。"]);
    await page.evaluate(() => document.querySelectorAll(".mind-sweeper-toast").forEach((t) => t.remove()));
    // 種類が変わらない移動は、出さない
    await load(NOTE);
    await drag("兄弟", "親", "right");
    await settle();
    assert.equal(await text(), "# 章\n\n## 節\n\n- 親\n  - 兄弟\n\n# 終わり\n\n文\n");
    assert.deepEqual(await shownMessages(), []);
  });

  /** プレゼンに入る前の倍率と、ペーンの中央に見えていたマップ上の点。 */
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

  await step("全体を表示: とても小さなマップは 250% で止まる。ペーンの大きさが変わっても、中央に見えていた所は中央のまま", async () => {
    await load(PRESENT);
    await action("maximize").click();
    await settle();
    const small = await fitInfo();
    assertFitted(small, "小さなマップ");
    assert.ok(Math.abs(small.scale - 2.5) < 0.001, "倍率の上限で止まる: " + small.scale);
    // 少し縮めて、ずらしてから、ペーンを小さくする。中央の点も倍率も変わらない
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

  await step("プレゼン中のヘッダー: ノートの名前とボタンが大きくなる。終わると戻る", async () => {
    const header = () =>
      page.evaluate(() => {
        const head = document.querySelector(".view-header");
        const button = document.querySelector(".view-actions .clickable-icon");
        return {
          // 代用のヘッダーは、余白を高さの外に足す。決めた高さ（CSS の値）で見る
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

  await step("マウスの戻る・進むのボタン: 表示も選択も編集も変えず、ふつうの動きを止めない。プレゼン中は止める", async () => {
    /** 背景で、マウスのボタン（3 は戻る、4 は進む）を押し、動かして、離す。 */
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
    // 中央のボタンは、今までどおり表示を送る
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
    // 編集中に押しても、入力はそのまま（確定も取り消しもしない）
    await key("F2");
    await page.keyboard.type("?");
    assert.deepEqual(await press(3), { prevented: false, panning: false });
    assert.equal(await editing(), 1);
    assert.equal(await fieldText(), "- 親?");
    await key("Escape");
    assert.equal(await editing(), 0);
    // プレゼン中は、止める。表示も動かない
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
    // 次の場面が「親」をクリックで選べるように、別のノードを選び、表示の状態が覚えられるまで待つ
    await click("子");
    await page.waitForTimeout(800);
  });

  await step("プレゼン: ▶ で入り、一時停止のアイコンに変わる。まわりを隠してペーンを広げ、ヘッダーのボタンは 5 つ。パネルは出さない", async () => {
    await load(PRESENT);
    // サイドバーと、分けたもう 1 つのペーンがある形にする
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
    // 入る前の表示: 少し縮めて、ずらしておく
    await page.mouse.move(300, 500);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 200);
    await page.keyboard.up("Control");
    await page.mouse.wheel(30, 40);
    await page.waitForTimeout(600);
    // 編集中に入ると、確定してから入る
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
    // 入ると、広がったペーンに合わせて、全体を表示する
    const shown = await fitInfo();
    assertFitted(shown, "プレゼンに入る");
    // 倍率の表示は、プレゼン中も残り、合わせた倍率を出す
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

  await step("プレゼン: 編集に入れない。足す・消す・動かす・書式・チェック・コピー・貼り付け・メニューは働かない", async () => {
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
    // 選んでいる、子のいないノードのクリックでも、編集に入らない
    await select("子");
    const child = await need("子");
    await page.mouse.click(child.x + child.w / 2, child.y + child.h / 2);
    await settle();
    assert.equal(await editing(), 0);
    // Shift・Ctrl を押しながらのクリックは、ふつうのクリック（複数は選ばない）
    const parent = await need("親!");
    await page.mouse.click(parent.x + parent.w / 2, parent.y + parent.h / 2, { modifiers: ["Control"] });
    await settle();
    assert.equal(await selected(), "親!");
    assert.equal(await page.locator(".mind-sweeper-node.is-picked").count(), 0);
    // チェックの四角
    await page.locator('.mind-sweeper-node:has-text("やること") .mind-sweeper-check').click();
    await settle();
    // 右クリック
    await page.mouse.click(parent.x + 20, parent.y + parent.h / 2, { button: "right" });
    await settle();
    assert.equal(await page.evaluate(() => window.h.log.menus.length), menus);
    // コピー・カット・貼り付け
    await page.evaluate(() => navigator.clipboard.writeText("- 貼る物"));
    await select("親!");
    await key("Control+c");
    await key("Control+x");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "- 貼る物");
    await key("Control+v");
    await settle();
    // ノードのドラッグは、マップの表示位置の移動になる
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

  await step("プレゼン: リンクは開かない。開閉・移動・ズーム・検索・モーダルは働く。Esc は検索とモーダルを先に閉じ、最後に終える", async () => {
    const NOW = await text();
    const saved = await saves();
    const opened = await page.evaluate(() => window.h.log.opened.length);
    await action("maximize").click();
    await settle();
    // 内部リンクと外のアドレスのクリックは、ノードのクリックとして扱う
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
    // 開閉: Space、Backspace、→、選んでいるノードのクリック、右端の丸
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
    // すべて折りたたむ・すべて展開
    await action("chevrons-down-up").click();
    await settle();
    assert.equal(await box("やること"), null);
    await action("chevrons-up-down").click();
    await settle();
    assert.ok(await box("子"));
    // 矢印、Home、End
    await select("やること");
    await key("ArrowDown");
    assert.equal(await selected(), "関連ノート を見る");
    await key("End");
    assert.equal(await selected(), "図 2");
    await key("Control+Home");
    assert.equal(await selected(), "検討メモ");
    // ズーム
    const zoom = await scale();
    await page.mouse.move(700, 600);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
    assert.ok((await scale()) > zoom);
    // 検索。Esc は、検索の欄だけを閉じる
    await key("Control+f");
    assert.equal(await searchOpen(), true);
    await page.keyboard.type("子");
    await settle();
    assert.equal(await selected(), "子");
    await key("Escape");
    assert.equal(await searchOpen(), false);
    assert.equal((await presenting()).view, true);
    // モーダル。前後の切り替えも働く。Esc は、モーダルだけを閉じる
    const [t] = await thumbs("図");
    await page.mouse.click(t.x, t.y);
    await settle();
    assert.equal((await viewer()).count, "1 / 2");
    await key("ArrowRight");
    assert.equal((await viewer()).count, "2 / 2");
    await key("Escape");
    assert.equal(await viewer(), null);
    assert.equal((await presenting()).view, true);
    // ファイルは変わっていない
    assert.equal(await text(), NOW);
    assert.equal(await saves(), saved);
    // Esc で終わる。まわりとパネルが戻る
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
    // 終えると、縮んだペーンに合わせて、全体を表示する（プレゼン中の倍率と位置は引き継がない）。選択は変えない
    await page.waitForTimeout(400);
    const back = await fitInfo();
    assertFitted(back, "プレゼンを終える");
    assert.ok(Math.abs(back.scale - zoomed) > 0.01, JSON.stringify([zoomed, back.scale, mid]));
    assert.equal(await selected(), chosen);
    // 終わったあとは、編集できる
    await select("子");
    await key("F2");
    assert.equal(await editing(), 1);
    await key("Escape");
    // コマンドでも切り替わる。一時停止のボタンでも終わる
    await page.evaluate(() => window.h.plugin.commands.find((c) => c.id === "toggle-presentation").checkCallback(false));
    await settle();
    assert.equal((await presenting()).view, true);
    await action("pause").click();
    await settle();
    assert.equal((await presenting()).view, false);
    // ウィンドウを操作できない環境（ここまで）では、全画面にせず、エラーにもならない。
    // 操作できる環境では、入るときに全画面にし、終わると戻す。ウィンドウのボタンは隠す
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
    // 入る前から全画面なら、触らない。終えても全画面のまま
    await page.evaluate(() => { window.electronWindow.full = true; window.electronWindow.calls = []; });
    await action("play").click();
    await settle();
    assert.deepEqual(await win(), { calls: [], full: true, body: true, buttons: "none" });
    await action("pause").click();
    await settle();
    assert.deepEqual(await win(), { calls: [], full: true, body: false, buttons: "block" });
    // プレゼン中にほかの方法で全画面をやめても、プレゼンは続く
    await page.evaluate(() => { window.electronWindow.full = false; window.electronWindow.calls = []; });
    await action("play").click();
    await settle();
    await page.evaluate(() => (window.electronWindow.full = false));
    await settle();
    assert.equal((await presenting()).view, true);
    await action("pause").click();
    await settle();
    // ビューを閉じると終わる。全画面も戻す
    await page.evaluate(() => { window.electronWindow.full = false; window.electronWindow.calls = []; });
    await action("play").click();
    await settle();
    await page.evaluate(() => window.h.view.onClose());
    assert.equal(await page.evaluate(() => document.querySelectorAll(".mind-sweeper-present-path, .mind-sweeper-present-target").length), 0);
    assert.deepEqual(await win(), { calls: [true, false], full: false, body: false, buttons: "block" });
  });

  // ---- エクスポート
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
  /** 100% の大きさでの、ノードの集まりを囲む四角。 */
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
  /** 絵の中の、背景でない画素を囲む四角（画素）。 */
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

  await step("エクスポート: 枝を PNG に。枝のノードだけが、100% の大きさの 2 倍の解像度で写る。選択の色と、親からの線は写らない", async () => {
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
    // 余白は 24px ずつ
    assert.ok(Math.abs(png.width - Math.ceil(size.w + 48) * 2) <= 2 && Math.abs(png.height - Math.ceil(size.h + 48) * 2) <= 2, JSON.stringify([png, size]));
    // 絵が写っている（余白の内側いっぱいに）。左の余白に、親からの線は出ていない
    const ink = await inked();
    assert.ok(ink.x1 >= 46 && ink.x1 <= 52 && ink.y1 >= 46 && ink.y1 <= 64, JSON.stringify(ink));
    assert.ok(ink.x2 >= ink.w - 52 && ink.x2 <= ink.w - 46 && ink.y2 >= ink.h - 52 && ink.y2 <= ink.h - 44, JSON.stringify(ink));
    // 角の画素は背景の色
    assert.deepEqual(await pixel(2, 2), [255, 255, 255, 255]);
    // 選択・倍率・位置・ノートは変わらない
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

  await step("エクスポート: 選んでいるバレットの枝。選択の色は付かず、下線だけが写る。同じ名前は番号を付ける", async () => {
    const b = await need("Tab: 子ノード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    const png = await exported("検討メモ - Tab_ 子ノード.png");
    const size = await union(["Tab: 子ノード"]);
    assert.ok(Math.abs(png.width - Math.ceil(size.w + 48) * 2) <= 2 && Math.abs(png.height - Math.ceil(size.h + 48) * 2) <= 2, JSON.stringify([png, size]));
    // ノードの右上の内側は、選択の色ではなく背景の色
    assert.deepEqual(await pixel(png.width - 54, 51), [255, 255, 255, 255]);
    // 下線は、ノードの幅だけ。左の余白へは伸びない
    const ink = await inked();
    assert.ok(ink.x1 >= 46, JSON.stringify(ink));
    assert.ok(ink.y2 >= png.height - 52, JSON.stringify(ink));
    // もう一度出すと、番号が付く
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - Tab_ 子ノード 1.png");
  });

  await step("エクスポート: メッセージは、Obsidian の通知ではなく、マップの右下に出る。クリックと 5 秒で消える", async () => {
    const noticed = await notices();
    // 前の確認で出たメッセージは、片付けておく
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
    // 下のステータスバーと重ならないよう、下の端から 44px 上に出る
    assert.deepEqual([shown.text, shown.right, shown.bottom], ["エクスポートしました: 検討メモ - キーボード.png", 16, 44]);
    // 「エクスポートしています…」の箱が、その場で結果に変わる（箱は 1 つ）。絵にする範囲（.mind-sweeper-world）の外にある
    assert.equal(shown.all, 1);
    assert.ok(await page.evaluate(() => window.h.log.toasts.some((t) => t.startsWith("エクスポートしています"))));
    // フェードインして、不透明になる
    await page.waitForTimeout(350);
    assert.equal((await toast()).opacity, 1);
    assert.equal(await page.locator(".mind-sweeper-world .mind-sweeper-toast").count(), 0);
    // クリックで消える。フェードアウトしてから、無くなる。マップの選択は変わらない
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
    // 5 秒ほどで消える
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - キーボード 1.png");
    // 出た直後は、まだ透けている（フェードイン）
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
    // フェードするかどうかは、設定「アニメーション」で決める。OS の「動きを減らす」設定は見ない
    // 出てから消えるまで、画面の更新ごとに濃さを控える（0 と 1 のほかの値が出たら、フェードしている）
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
    // 設定がオフ: 途中の濃さを通らずに、すぐ出て、すぐ消える
    assert.deepEqual(await watchMessage(false), { first: 1, faded: false, shown: 1, left: false, gone: true, reduce: false });
    // 設定がオン: フェードインで出て、フェードアウトで消える
    assert.deepEqual(await watchMessage(true), { first: 0, faded: true, shown: 1, left: true, gone: true, reduce: false });
    // OS の「動きを減らす」設定が有効でも、設定がオンなら、フェードする
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.deepEqual(await watchMessage(true), { first: 0, faded: true, shown: 1, left: true, gone: true, reduce: true });
    await page.emulateMedia({ reducedMotion: null });
    await page.waitForTimeout(5000);
    assert.equal(await toast(), null);
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".mind-sweeper-toast").count(), 0);
  });

  await step("見出しの折りたたみの丸: 枠の右の線をまたぎ（中心は線のすぐ外）、線より手前。押すと開閉する", async () => {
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
      // 丸の中心は、当たり範囲の左端から 7px、上下の中央
      const x = f.left + 7 * k;
      const y = f.top + f.height / 2;
      // 枠の外側の端から 3px 外。8px の丸の左の端は、線（端から内へ 1px）の内側の端にそろう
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

  await step("エクスポート: 折りたたんだ先は写らない。全体は、ルートのメニューから。PDF は 1 ページ", async () => {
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
    // 編集中に選ぶと、確定してから出す
    await select("F2: 編集");
    await key("F2");
    await page.keyboard.type("!");
    await page.evaluate(() => window.h.view.exportNode(window.h.view.canvas.selected, "png"));
    await exported("検討メモ - F2_ 編集!.png");
    assert.equal(await editing(), 0);
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("エクスポート: 既定は、ダイアログを出せる環境でもノートと同じフォルダ。設定「毎回選ぶ」では、選んだ場所に保存する。取り消したら何もしない", async () => {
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
    // 既定（ノートと同じフォルダ）: ダイアログは出さない
    assert.equal(await page.evaluate(() => window.h.plugin.data.exportTo), "note");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - マウス.png");
    assert.deepEqual(await page.evaluate(() => [window.dialogLog.asked.length, window.dialogLog.written.length]), [0, 0]);
    // 毎回選ぶ
    await page.evaluate(() => (window.h.plugin.data.exportTo = "ask"));
    const created = await page.evaluate(() => window.h.log.created.length);
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await page.waitForFunction(() => window.h.log.toasts.includes("エクスポートしました: C:/out/枝.png"));
    const log = await page.evaluate(() => window.dialogLog);
    // 保管庫の場所が分からない環境では、名前だけを入れる
    assert.deepEqual(log.asked, [{ defaultPath: "検討メモ - マウス.png", filters: [{ name: "PNG", extensions: ["png"] }] }]);
    assert.equal(log.written[0][0], "C:/out/枝.png");
    assert.ok(log.written[0][1] > 1000);
    // 取り消し
    const noticed = await page.evaluate(() => window.h.log.toasts.filter((n) => !n.startsWith("エクスポートしています")).length);
    await page.evaluate(() => (window.dialogLog.answer = { canceled: true }));
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PDF）");
    await page.waitForFunction(() => window.dialogLog.asked.length === 2);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.dialogLog.written.length), 1);
    assert.equal(await page.evaluate(() => window.h.log.toasts.filter((n) => !n.startsWith("エクスポートしています")).length), noticed);
    assert.equal(await page.evaluate(() => window.h.log.created.length), created);
    // 「エクスポートしています…」は、取り消しでも消える
    assert.equal(await page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-toast:not(.is-leaving)")].filter((t) => t.textContent.startsWith("エクスポートしています")).length), 0);
    // 保管庫の場所が分かる環境では、ダイアログは、ノートのあるフォルダを開いて出る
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
    // 毎回選ぶでも、ダイアログを出せない環境では、ノートと同じフォルダ
    await page.evaluate(() => delete window.require);
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    await pick("枝をエクスポート（PNG）");
    await exported("検討メモ - マウス 1.png");
    await page.evaluate(() => (window.h.plugin.data.exportTo = "note"));
  });

  await open("?lang=en");
  await step("英語の文言に切り替わる", async () => {
    const b = await need("キーボード");
    await page.mouse.click(b.x + 30, b.y + b.h / 2, { button: "right" });
    const items = await page.evaluate(() => window.h.log.menus.at(-1).items.map((i) => i.title));
    assert.deepEqual(items, ["Add child node", "Add sibling node", "Edit", "Fold", "Cut", "Copy", "Paste", "Bold", "Italic", "Highlight", "Export branch (PNG)", "Export branch (PDF)", "Delete"]);
  });

  await browser.close();
  assert.deepEqual(failures, [], "失敗した確認がある");
  assert.deepEqual(errors, [], "コンソールにエラーが出ている");
  console.log(`e2e: ${checks} checks passed`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
