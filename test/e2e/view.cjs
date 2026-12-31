// The header, the help, the viewer, the input fields, comments, rules, and the presentation.
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({
  step, shots, page, open, text, saves, messages, shownMessages, settle, box, need, click, select, selected, key, type, editing,
  fieldText, pan, fitInfo, assertFitted, drag, press, field, rightClickField, menuState, hideMenu, searchOpen, scale,
  searchFocused, MEDIA_SAMPLE, thumbs, viewer, action,
}) => {
  // ------------------------------------------------------------------ Round 7: header, viewer size, input field width, presentation, export
  await open();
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
    assert.equal(open.keys, 38);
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
    // Without thumbnails, which stand below the text and make the map too tall for the limit
    await load(PRESENT.replace(/^- 図.*\n/gm, ""));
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

  await step("Fit: F5 does the same as the button, in the normal view and while presenting, and keeps the selection. While editing and in the search bar it does nothing", async () => {
    await load(PRESENT);
    const view = async () => [await pan(), await scale()];
    /** Moves the view away from the fitted one, and returns it. */
    const away = async () => {
      await page.mouse.move(700, 500);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, 300);
      await page.keyboard.up("Control");
      await page.mouse.wheel(90, -60);
      await settle();
      return view();
    };
    const picked = () =>
      page.evaluate(() => [...document.querySelectorAll(".mind-sweeper-node.is-selected, .mind-sweeper-node.is-picked")].map((n) => n.textContent));
    const NOW = await text();
    for (const present of [false, true]) {
      const label = present ? "プレゼン中の F5" : "F5";
      if (present) {
        await action("play").click();
        await page.waitForTimeout(1700); // The map is fitted again for a while after a presentation starts
      }
      await select("子");
      if (!present) await key("Shift+ArrowDown");
      const selection = await picked();
      assert.equal(selection.length, present ? 1 : 2);
      await action("maximize").click();
      await settle();
      const fitted = await view();
      // A button of the test page keeps the focus after a click
      await page.evaluate(() => window.h.view.canvas.focus());
      assert.notDeepEqual(await away(), fitted);
      await key("F5");
      await settle();
      assert.deepEqual(await view(), fitted, label);
      assertFitted(await fitInfo(), label);
      assert.deepEqual(await picked(), selection, label);
      assert.equal((await presenting()).view, present);
      // With another key held it is not taken
      const moved = await away();
      for (const k of ["Shift+F5", "Alt+F5"]) await key(k);
      await settle();
      assert.deepEqual(await view(), moved, label);
      // In the search bar. The map takes it again once it has the focus
      await key("Control+f");
      assert.equal(await searchFocused(), true);
      await key("F5");
      await settle();
      assert.deepEqual(await view(), moved, label);
      await key("Escape");
      await key("F5");
      await settle();
      assert.deepEqual(await view(), fitted, label);
    }
    await key("Escape");
    await page.waitForTimeout(1700);
    // While editing, the view stays and editing goes on
    await select("子");
    await away();
    await key("F2");
    const editingView = await view();
    await key("F5");
    await settle();
    assert.equal(await editing(), 1);
    assert.deepEqual(await view(), editingView);
    await key("Escape");
    assert.equal(await text(), NOW);
    await load(PRESENT);
    await action("maximize").click();
    await settle();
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
};
