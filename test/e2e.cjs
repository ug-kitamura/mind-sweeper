// ブラウザ（Playwright + Chromium）でプラグインの操作を一通り確認する。
// 実行: NODE_PATH=<playwright のある node_modules> node test/e2e.cjs [スクリーンショットの出力先]
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const shots = process.argv[2] || path.join(__dirname, ".out");
const url = "file://" + path.join(__dirname, "harness.html");

// コードブロックの中を除いた見出し行
const headings = (text) => {
  let inCode = false;
  return text.split("\n").filter((l) => {
    if (l.startsWith("```")) inCode = !inCode;
    return !inCode && /^#{1,6}( |$)/.test(l);
  });
};
let checks = 0;
const step = async (name, fn) => {
  try {
    await fn();
    checks++;
  } catch (e) {
    console.error("FAIL: " + name);
    throw e;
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
  const page = await browser.newPage({ viewport: { width: 1400, height: 820 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  const open = async (query = "") => {
    await page.goto(url + query);
    await page.waitForFunction(() => window.h && !document.querySelector(".hmm-root.is-loading"));
    await page.waitForTimeout(100);
  };
  const text = () => page.evaluate(() => window.h.text());
  const settle = () => page.waitForTimeout(260);
  const box = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".hmm-node")].find(
        (n) => n.querySelector(".hmm-title").textContent === t,
      );
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, cls: el.className };
    }, title);
  const click = async (title) => {
    const b = await box(title);
    assert.ok(b, "ノードが見つからない: " + title);
    await page.mouse.click(b.x + Math.min(20, b.w / 2), b.y + 12);
    await settle();
  };
  const selectedTitle = () =>
    page.evaluate(() => document.querySelector(".hmm-node.is-selected .hmm-title")?.textContent ?? null);
  const key = async (k) => {
    await page.keyboard.press(k);
    await settle();
  };
  const type = async (s, commit = "Enter") => {
    await page.keyboard.type(s);
    if (commit) await key(commit);
  };

  // ---------- 読み込み ----------
  await open();
  const SAMPLE = await page.evaluate(() => window.h.SAMPLE);

  await step("読み込んだ直後は元のテキストと完全に同じ", async () => {
    assert.equal(await text(), SAMPLE);
    assert.equal(await page.evaluate(() => window.h.log.saves), 0);
    assert.equal(await page.locator(".hmm-node").count(), 1 + headings(SAMPLE).length);
    assert.equal(await selectedTitle(), "検討メモ");
  });
  await page.screenshot({ path: path.join(shots, "01-light.png") });

  await step("すべてのノードが重ならずに配置されている", async () => {
    const rects = await page.evaluate(() =>
      [...document.querySelectorAll(".hmm-node")].map((n) => {
        const r = n.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom, n.querySelector(".hmm-title").textContent];
      }),
    );
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [a, b] = [rects[i], rects[j]];
        const overlap = a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
        assert.ok(!overlap, `重なり: ${a[4]} / ${b[4]}`);
      }
    assert.ok(rects.some((r) => r[2] < 700) && rects.some((r) => r[0] > 700), "左右に振り分けられている");
  });

  // ---------- キーボードでの追加 ----------
  await step("Tab で子、Enter で兄弟を追加できる", async () => {
    await click("今後");
    await key("Tab");
    await type("新しい子");
    assert.equal(await selectedTitle(), "新しい子");
    await key("Enter");
    await type("その兄弟");
    await key("Shift+Enter");
    await type("前に入る");
    const t = await text();
    assert.ok(t.endsWith("## [[関連ノート]] へのリンク\n\n## 新しい子\n\n## 前に入る\n\n## その兄弟\n"), t.slice(-120));
    // 追加した行以外は変わっていない
    assert.ok(t.startsWith(SAMPLE));
  });

  await step("入力中に Tab を押すと確定して子の入力に移る", async () => {
    await key("Enter");
    await type("親になる", "Tab");
    await type("孫");
    const t = await text();
    assert.ok(t.endsWith("## 前に入る\n\n## 親になる\n\n### 孫\n\n## その兄弟\n"), t.slice(-120));
  });

  await step("Esc で新規ノードを取り消すと何も残らない", async () => {
    const before = await text();
    const saves = await page.evaluate(() => window.h.log.saves);
    await key("Enter");
    await type("やめる", "Escape");
    assert.equal(await text(), before);
    assert.equal(await page.evaluate(() => window.h.log.saves), saves);
    assert.equal(await selectedTitle(), "孫");
  });

  await step("入力中のノードはファイルに書き出されない", async () => {
    const before = await text();
    await key("Enter");
    await page.keyboard.type("途中");
    assert.equal(await text(), before);
    await key("Escape");
  });

  await step("日本語入力の変換確定の Enter では確定しない", async () => {
    await key("F2");
    await page.keyboard.type("へんかん");
    await page.evaluate(() => {
      const field = document.querySelector(".hmm-title.hmm-field");
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
    });
    assert.equal(await page.locator(".hmm-title.hmm-field").count(), 1);
    await key("Escape");
    assert.equal(await selectedTitle(), "孫");
  });

  // ---------- 編集と Undo ----------
  await step("F2 でタイトルを変えると、その 1 行だけが変わる", async () => {
    await click("書き戻し");
    await key("F2");
    await type("保存");
    const before = SAMPLE.split("\n");
    const after = (await text()).split("\n").slice(0, before.length);
    const diff = after.map((l, i) => (l === before[i] ? null : [before[i], l])).filter(Boolean);
    assert.deepEqual(diff, [["## 書き戻し", "## 保存"]]);
  });

  await step("Undo を繰り返すと元のテキストに完全に戻り、Redo でやり直せる", async () => {
    const edited = await text();
    for (let i = 0; i < 6; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
    for (let i = 0; i < 6; i++) await key("Control+Shift+z");
    assert.equal(await text(), edited);
    for (let i = 0; i < 6; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  // ---------- 移動 ----------
  await step("矢印キーで移動できる", async () => {
    await click("検討メモ");
    await key("ArrowRight");
    assert.equal(await selectedTitle(), "目的");
    await key("ArrowDown");
    assert.equal(await selectedTitle(), "仕様");
    await key("ArrowRight");
    assert.equal(await selectedTitle(), "ツリー構造");
    await key("ArrowDown");
    await key("ArrowDown");
    assert.equal(await selectedTitle(), "書き戻し");
    await key("ArrowUp");
    assert.equal(await selectedTitle(), "本文");
    await key("ArrowLeft");
    await key("ArrowLeft");
    assert.equal(await selectedTitle(), "検討メモ");
    await key("ArrowLeft");
    const left = await selectedTitle();
    assert.ok(["操作", "今後"].includes(left), left);
    await key("ArrowLeft"); // 左側では左が子の方向
    assert.ok(["キーボード", "自動で開く設定"].includes(await selectedTitle()));
  });

  await step("Space で折りたたむと子が隠れ、状態が保存される", async () => {
    await click("仕様");
    await key("Space");
    assert.equal(await box("ツリー構造"), null);
    assert.ok((await box("仕様")).cls.includes("is-collapsed"));
    assert.deepEqual(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), ["仕様"]);
    assert.equal(await text(), SAMPLE); // 折りたたみはファイルを変えない
    await key("ArrowRight"); // 子の方向へ進むと展開する
    assert.equal(await selectedTitle(), "ツリー構造");
    assert.equal(await page.evaluate(() => window.h.plugin.data.folds["検討メモ.md"]), undefined);
  });

  await step("Ctrl+上下で並べ替え、Ctrl+左右で階層を変えられる", async () => {
    await click("本文");
    await key("Control+ArrowUp");
    assert.deepEqual(headings(await text()).slice(1, 5), ["# 仕様", "## 本文", "## ツリー構造", "## 書き戻し"]);
    await click("書き戻し");
    await key("Control+ArrowRight"); // 直前の兄弟（ツリー構造）の子になる
    assert.deepEqual(headings(await text()).slice(1, 5), ["# 仕様", "## 本文", "## ツリー構造", "### 書き戻し"]);
    await key("Control+ArrowLeft"); // 親の次の兄弟に戻る
    assert.deepEqual(headings(await text()).slice(1, 5), ["# 仕様", "## 本文", "## ツリー構造", "## 書き戻し"]);
    for (let i = 0; i < 3; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  // ---------- 本文 ----------
  await step("Alt+Enter で本文を編集でき、箇条書きが続けて入力できる", async () => {
    await click("モバイル対応");
    await key("Alt+Enter");
    await page.keyboard.type("- 一つ目");
    await page.keyboard.press("Enter");
    await page.keyboard.type("二つ目");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.type("入れ子");
    await key("Control+Enter");
    assert.ok((await text()).includes("## モバイル対応\n\n- 一つ目\n- 二つ目\n  - 入れ子\n\n## [[関連ノート]]"), await text());
    assert.equal(await page.locator(".hmm-node.is-selected .hmm-body li").count(), 3);
  });

  await step("本文に見出しを書くと、読み直したときと同じ構造になる", async () => {
    await key("Alt+Enter");
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\n\n### 本文から作った子");
    await key("Control+Enter");
    assert.ok(await box("本文から作った子"));
    // 空の箇条書きで Enter を押すと記号が消えるので、見出しは行頭から始まる
    assert.ok((await text()).includes("  - 入れ子\n### 本文から作った子\n"), await text());
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("Esc で本文の編集を取り消せる", async () => {
    await click("目的");
    await key("Alt+Enter");
    await page.keyboard.type("消える");
    await key("Escape");
    assert.equal(await text(), SAMPLE);
  });

  // ---------- マウス ----------
  await step("ドラッグで別のノードの子にできる", async () => {
    const from = await box("マウス");
    const to = await box("目的");
    await page.mouse.move(from.x + 20, from.y + 12);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 30, { steps: 3 });
    await page.mouse.move(to.x + to.w / 2, to.y + to.h / 2, { steps: 8 });
    assert.ok((await box("目的")).cls.includes("hmm-drop-child"));
    await page.screenshot({ path: path.join(shots, "02-drag.png") });
    await page.mouse.up();
    await settle();
    const h = headings(await text());
    assert.deepEqual(h.slice(0, 2), ["# 目的", "## マウス"]);
    assert.ok((await text()).includes("## マウス\n- ドラッグで移動\n- ホイールでスクロール\n"));
  });

  await step("ドラッグで兄弟の前に入れられ、自分の子孫には入れられない", async () => {
    const from = await box("マウス");
    const to = await box("仕様");
    await page.mouse.move(from.x + 20, from.y + 12);
    await page.mouse.down();
    await page.mouse.move(to.x + to.w / 2, to.y + 2, { steps: 8 });
    assert.ok((await box("仕様")).cls.includes("hmm-drop-before"));
    await page.mouse.up();
    await settle();
    assert.deepEqual(headings(await text()).slice(0, 3), ["# 目的", "# マウス", "# 仕様"]);

    const before = await text();
    const parent = await box("仕様");
    const child = await box("本文");
    await page.mouse.move(parent.x + 20, parent.y + 12);
    await page.mouse.down();
    await page.mouse.move(child.x + child.w / 2, child.y + child.h / 2, { steps: 8 });
    await page.mouse.up();
    await settle();
    assert.equal(await text(), before);
    await key("Control+z");
    await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("ダブルクリックで編集、右クリックでメニュー、折りたたみボタンが使える", async () => {
    const b = await box("キーボード");
    await page.mouse.dblclick(b.x + 20, b.y + 12);
    assert.equal(await page.locator(".hmm-title.hmm-field").count(), 1);
    await key("Escape");
    await page.mouse.click(b.x + 20, b.y + 12, { button: "right" });
    const items = await page.evaluate(() => window.h.log.menus.at(-1).items.map((i) => i.title));
    assert.deepEqual(items, ["子ノードを追加", "兄弟ノードを追加", "タイトルを編集", "本文を編集", "削除"]);
    await page.evaluate(() => window.h.log.menus.at(-1).items.at(-1).run());
    await settle();
    assert.ok(!(await text()).includes("## キーボード"));
    await key("Control+z");
    assert.equal(await text(), SAMPLE);

    await click("操作");
    await page.locator(".hmm-node.is-selected .hmm-fold").click();
    await settle();
    assert.equal(await box("キーボード"), null);
    await page.locator(".hmm-node.is-selected .hmm-fold").click();
    await settle();
    assert.ok(await box("キーボード"));
  });

  await step("ホイールでスクロール、Ctrl+ホイールで拡大縮小、ボタンで全体表示", async () => {
    const before = await box("検討メモ");
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 120);
    const scrolled = await box("検討メモ");
    assert.ok(Math.abs(before.y - 120 - scrolled.y) < 1);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    const zoomed = await box("検討メモ");
    assert.ok(zoomed.w > before.w * 1.3);
    await page.getByRole("button", { name: "全体を表示" }).click();
    const fitted = await box("検討メモ");
    assert.ok(Math.abs(fitted.w - before.w) < 1, "倍率が戻る");
    const outside = await page.evaluate(() => {
      const view = document.querySelector(".hmm-root").getBoundingClientRect();
      return [...document.querySelectorAll(".hmm-node")].filter((n) => {
        const r = n.getBoundingClientRect();
        return r.left < view.left || r.right > view.right || r.top < view.top || r.bottom > view.bottom;
      }).length;
    });
    assert.equal(outside, 0, "すべてのノードが画面内にある");
  });

  // ---------- 制限と外部変更 ----------
  await step("7 段階目は作れず、通知が出る", async () => {
    await click("キーボード"); // ## なので、あと 4 段階
    for (const name of ["3", "4", "5", "6"]) {
      await key("Tab");
      await type("L" + name);
    }
    assert.ok((await text()).includes("###### L6"));
    await key("Tab");
    assert.equal(await page.locator(".hmm-title.hmm-field").count(), 0);
    assert.ok((await page.evaluate(() => window.h.log.notices.at(-1))).includes("6 段階"));
    for (let i = 0; i < 4; i++) await key("Control+z");
    assert.equal(await text(), SAMPLE);
  });

  await step("ルートのタイトルを変えるとファイル名が変わる", async () => {
    await click("検討メモ");
    await key("F2");
    await type("検討メモ v2");
    assert.equal(await page.evaluate(() => window.h.view.file.path), "検討メモ v2.md");
    assert.equal(await selectedTitle(), "検討メモ v2");
    assert.equal(await text(), SAMPLE);
  });

  await step("外部でファイルが変わると、選択と折りたたみを保ったまま反映される", async () => {
    await click("操作");
    await key("Space");
    await click("本文");
    const changed = SAMPLE.replace("## 本文", "## 本文（改）").replace("# 今後", "# 追加\n\n- 外から\n\n# 今後");
    await page.evaluate((t) => window.h.view.setViewData(t, false), changed);
    await settle();
    assert.equal(await text(), changed);
    assert.equal(await selectedTitle(), "本文（改）");
    assert.ok(await box("追加"));
    assert.ok((await box("操作")).cls.includes("is-collapsed"));
    await page.evaluate((t) => window.h.view.setViewData(t, false), SAMPLE);
    await settle();
    await click("操作");
    await key("Space");
  });

  await step("折りたたんでも、ほかの枝が反対側へ移らない", async () => {
    const side = async (t) => ((await box(t)).x > (await box("検討メモ v2")).x ? "right" : "left");
    const before = [await side("目的"), await side("仕様"), await side("操作"), await side("今後")];
    assert.deepEqual(before, ["right", "right", "left", "left"]);
    await click("仕様");
    await key("Space");
    assert.deepEqual([await side("目的"), await side("仕様"), await side("操作"), await side("今後")], before);
    await key("Space");
  });

  await step("設定で右側のみの配置に切り替えられる", async () => {
    await page.evaluate(async () => {
      window.h.plugin.data.layout = "right";
      await window.h.plugin.saveSettings();
    });
    await settle();
    const rootBox = await box("検討メモ v2");
    for (const t of ["目的", "仕様", "操作", "今後", "キーボード"]) assert.ok((await box(t)).x > rootBox.x + rootBox.w, t);
    await page.screenshot({ path: path.join(shots, "06-right-only.png") });
    await page.evaluate(async () => {
      window.h.plugin.data.layout = "both";
      await window.h.plugin.saveSettings();
    });
    await settle();
  });

  await page.evaluate(() => document.body.classList.add("theme-dark"));
  await click("本文");
  await page.getByRole("button", { name: "全体を表示" }).click();
  await settle();
  await page.screenshot({ path: path.join(shots, "03-dark.png") });

  // ---------- 空のファイルから ----------
  await open("?empty");
  await step("空のファイルから作り始められる", async () => {
    assert.equal(await text(), "");
    await key("Tab");
    await type("はじめに");
    await key("Tab");
    await type("背景");
    await key("Enter");
    await type("ねらい");
    await key("Alt+Enter");
    await page.keyboard.type("- 箇条書き");
    await key("Control+Enter");
    assert.equal(await text(), "# はじめに\n\n## 背景\n\n## ねらい\n\n- 箇条書き\n");
  });

  await step("入力の途中でビューを閉じても、内容は保存される", async () => {
    await key("Enter");
    await page.keyboard.type("閉じる直前");
    const saved = await page.evaluate(async () => {
      await window.h.view.onClose();
      return window.h.view.getViewData();
    });
    assert.ok(saved.endsWith("## ねらい\n\n- 箇条書き\n\n## 閉じる直前\n"), saved);
  });

  await open("?empty");
  await step("600 ノードの文書でも操作できる", async () => {
    const big = Array.from({ length: 600 }, (_, i) => {
      const level = i % 30 === 0 ? 1 : i % 6 === 0 ? 2 : 3;
      return "#".repeat(level) + " ノード " + i + (i % 4 === 0 ? "\n\n- 本文 " + i + "\n" : "");
    }).join("\n") + "\n";
    const t0 = Date.now();
    await page.evaluate((t) => window.h.view.setViewData(t, true), big);
    await page.waitForFunction(() => !document.querySelector(".hmm-root.is-loading"));
    const loadMs = Date.now() - t0;
    assert.equal(await page.locator(".hmm-node").count(), 601);
    assert.equal(await text(), big);
    const t1 = Date.now();
    await key("ArrowRight");
    await key("Tab");
    await type("追加");
    const editMs = Date.now() - t1 - 260 * 3;
    assert.ok((await text()).includes("## 追加"));
    console.log(`  600 nodes: load ${loadMs} ms, add-node round trip ${editMs} ms`);
    assert.ok(loadMs < 3000 && editMs < 1500);
    await page.getByRole("button", { name: "すべて折りたたむ" }).click();
    await settle();
    assert.equal(await page.locator(".hmm-node").count(), 21);
    await page.screenshot({ path: path.join(shots, "07-large-collapsed.png") });
  });

  await open("?lang=en");
  await step("英語表示", async () => {
    assert.ok(await page.getByRole("button", { name: "Fit to view" }).count());
  });

  await browser.close();
  assert.deepEqual(errors, [], "ページでエラーが出ていない");
  console.log(`e2e: ${checks} checks passed, screenshots in ${shots}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
