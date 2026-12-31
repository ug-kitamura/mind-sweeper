// The helpers that several areas of the interaction tests use. A helper that one area uses is in the file of that area.
// The runner (test/e2e.cjs) makes them once, for the page the areas share, and hands them to each area.
const assert = require("node:assert/strict");

module.exports = async ({ page, browser, errors, watchConsole, url }) => {
  const open = async (query = "") => {
    await page.goto(url + query);
    await page.waitForFunction(() => window.h && !document.querySelector(".mind-sweeper-root.is-loading"));
    await page.waitForTimeout(100);
  };
  const text = () => page.evaluate(() => window.h.text());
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
      const text = el.children[3].getBoundingClientRect();
      return {
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        textY: el.hasAttribute("data-media") ? text.y + text.height / 2 : null,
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
    // Thumbnails are below the text, and a click on one opens it
    await page.mouse.click(b.x + Math.min(30, b.w / 2), b.textY ?? b.y + b.h / 2);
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
  // The texts of the sample notes are read from the harness once
  await open();
  const SAMPLE = await page.evaluate(() => window.h.SAMPLE);

  const menus = () => page.evaluate(() => window.h.log.menus.length);
  /** Chooses an item of the menu opened last. */
  const pick = async (title) => {
    await page.evaluate((t) => window.h.log.menus.at(-1).items.find((i) => i.title === t).run(), title);
    await settle();
  };
  const paletteButton = (key) => page.locator(`.mind-sweeper-palette-button[data-key="${key}"]`);
  const press = async (key) => {
    await paletteButton(key).click();
    await settle();
  };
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
  const searchOpen = () => page.locator(".mind-sweeper-search").isVisible();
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
  const MEDIA_SAMPLE = await page.evaluate(() => window.h.MEDIA_SAMPLE);
  const thumbs = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll(".mind-sweeper-node")].find((n) => n.children[3].textContent.trim().split("\n")[0] === t);
      return [...el.querySelectorAll(":scope > .mind-sweeper-media .mind-sweeper-thumb")].map((th) => {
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
  const action = (icon) => page.locator(`.mock-action[data-icon="${icon}"]`);

  // ---- Fingers (touch). These use pages of their own with a touch screen; fingers are sent through the browser's debugging protocol.
  // `device` is what Obsidian's mobile app reports: "phone", "tablet", or "" for desktop (a PC with a touch screen)
  const withTouch = async (width, height, device, fn) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const tp = await context.newPage();
    tp.on("pageerror", (e) => errors.push(String(e)));
    watchConsole(tp);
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
      /** A pen (what an Apple Pencil is to the page): "mousePressed", "mouseMoved" or "mouseReleased" at a point. at: as for the fingers. */
      pen: (type, x, y, at) =>
        cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "pen", ...(at ? { timestamp: at } : {}) }),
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
  const asked = (t) => t.page.evaluate(() => ({ views: window.h.state.viewStates.map((v) => v.type), sides: window.h.state.expanded }));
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

  /** The edit buttons at the bottom left: where they are (from the map's edges), their size, which are dimmed and which is on. null when they do not exist. */
  const editButtons = (t) =>
    t.page.evaluate(() => {
      const box = document.querySelector(".mind-sweeper-root > .mind-sweeper-edit-buttons");
      if (!box) return null;
      const root = document.querySelector(".mind-sweeper-root").getBoundingClientRect();
      // The box is a frame around the button that cuts its shadow off; what is seen as the box is the button
      const r = box.querySelector("button").getBoundingClientRect();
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

  // ---- The "[[" suggestions
  /** The start of the long names of `longNames`. */
  const LONG = "2026年度 上期 社内システム更改プロジェクト 全体構成とデータの流れをまとめた資料 第2版 レビュー反映済み";
  /** A small note with one item in the middle of the pane, in a vault whose files have long names that differ only in the extension, the folder or the number. */
  const longNames = (page, item) =>
    page.evaluate(([LONG, item]) => {
      const file = (path) => {
        const name = path.replace(/^.*\//, "");
        const folder = path.includes("/") ? path.replace(/\/[^/]*$/, "") : "/";
        return { path, name, basename: name.replace(/\.[^.]+$/, ""), extension: name.replace(/^.*\./, ""), parent: { isRoot: () => folder === "/", path: folder } };
      };
      const files = [LONG + ".png", LONG + ".pdf", `資料/2026/構成/${LONG}.md`, `保管/2025/構成/${LONG}.md`, ...[1, 2, 3, 4].map((n) => LONG + ` ${n}.md`)].map(file);
      window.h.app.vault.getFiles = () => files;
      window.h.view.setViewData(`- ${item}\n`, true);
    }, [LONG, item]);
  /** Where the open list is, from the text between the "[[" and the caret and from the map; what its rows show; and where the map is. null when closed. */
  const suggestList = (page) =>
    page.evaluate(() => {
      const list = document.querySelector(".mind-sweeper-suggest");
      if (!list) return null;
      const field = document.querySelector(".mind-sweeper-title.mind-sweeper-field");
      const caret = getSelection();
      const typed = document.createRange();
      typed.setStart(field.firstChild, field.textContent.lastIndexOf("[["));
      typed.setEnd(caret.focusNode, caret.focusOffset);
      const [l, f, r] = [list, typed, document.querySelector(".mind-sweeper-root")].map((el) => el.getBoundingClientRect());
      const rows = [...list.children];
      const seen = (el) => {
        const b = el.getBoundingClientRect();
        return b.top >= l.top && b.bottom <= l.bottom && b.left >= l.left && b.right <= l.right;
      };
      return {
        titles: rows.map((el) => el.querySelector(".mind-sweeper-suggest-text > span").textContent),
        /** The names and the folders with [ ] around what is bold. */
        marked: rows.map((el) =>
          [...el.querySelectorAll(".mind-sweeper-suggest-text > span")].map((part) =>
            [...part.childNodes].map((n) => (n.nodeType === 1 && Number(getComputedStyle(n).fontWeight) >= 600 ? `[${n.textContent}]` : n.textContent)).join(""),
          ).join(" "),
        ),
        notes: rows.map((el) => el.querySelector(".mind-sweeper-suggest-note")?.textContent ?? ""),
        labels: rows.map((el) => el.querySelector(".mind-sweeper-suggest-label")?.textContent ?? ""),
        /** The number of rows with a label that is not at the right end, not on the first line, or closer than 12px to the name and the folder. */
        misplaced: rows.filter((el) => {
          const label = el.querySelector(".mind-sweeper-suggest-label")?.getBoundingClientRect();
          if (!label) return false;
          const row = el.getBoundingClientRect();
          const lines = [...el.querySelectorAll(".mind-sweeper-suggest-text > span")].flatMap((span) => [...span.getClientRects()]);
          const free = label.left - Math.max(...lines.map((line) => line.right));
          return Math.abs(row.right - 12 - label.right) > 1 || label.bottom > lines[0].bottom + 1 || label.top < lines[0].top - 1 || free < 12;
        }).length,
        /** Whether any text is wider than the list. */
        cut: list.scrollWidth > list.clientWidth || rows.some((el) => el.scrollWidth > el.clientWidth),
        wrapped: rows.some((el) => el.querySelector(".mind-sweeper-suggest-text > span").getClientRects().length > 1),
        shown: rows.map(seen),
        chosen: rows.findIndex((el) => el.classList.contains("is-selected")),
        below: l.top - f.bottom,
        above: f.top - l.bottom,
        lines: typed.getClientRects().length,
        inside: l.left >= r.left && l.right <= r.right && l.top >= r.top && l.bottom <= r.bottom,
        box: { x: l.x, y: l.y, w: l.width, h: l.height, bottom: l.bottom },
        scroll: list.scrollTop,
        most: list.scrollHeight - list.clientHeight,
        /** Nothing around the list was scrolled. */
        still: [document.scrollingElement, document.querySelector(".mind-sweeper-root")].every((el) => !el.scrollTop && !el.scrollLeft),
        view: document.querySelector(".mind-sweeper-world").style.transform,
      };
    });

  // ---- Large maps, where only what is near the pane is drawn (more than 400 nodes shown)
  /**
   * The largest number of elements whose style the browser worked out in one pass while fn ran (from a trace of the browser). It is a count
   * of the elements it visited, not a time, so it is the same on every run and every machine.
   * It fails when there was no pass at all, so that an action the trace has missed does not count as a cheap one. For an action that may
   * restyle nothing, `alsoOne` in fn makes a pass over one element.
   */
  const restyled = async (p, fn, wait = 300) => {
    await browser.startTracing(p, { categories: ["devtools.timeline"] });
    let trace;
    try {
      await fn();
      await p.waitForTimeout(wait);
    } finally {
      trace = await browser.stopTracing();
    }
    const passes = JSON.parse(trace.toString()).traceEvents.filter((e) => e.name === "UpdateLayoutTree" && e.ph === "X");
    const count = Math.max(0, ...passes.map((e) => e.args.elementCount));
    assert.ok(count > 0, "the trace has a style pass: " + passes.length);
    return count;
  };
  const alsoOne = (p) =>
    p.evaluate(() => {
      const { style } = document.body;
      style.outlineOffset = style.outlineOffset === "1px" ? "2px" : "1px";
    });
  /** A note of about `count` nodes: chapters with sections, items and sub-items (as `?big=` of the harness). `change` can replace a line by its text. */
  const bigNote = (count, change = {}) => {
    const lines = [];
    for (let i = 0, nodes = 1; nodes < count; i++, nodes += 53) {
      lines.push("# 章 " + i, "");
      for (let j = 0; j < 4; j++) {
        lines.push("## 節 " + i + "-" + j, "");
        for (let k = 0; k < 6; k++) lines.push(`- 文 ${i}-${j}-${k} の内容を少し長めに書いておく。`, `  - 補足 ${i}-${j}-${k}`);
        lines.push("");
      }
    }
    return lines.map((line) => change[line] ?? line).join("\n") + "\n";
  };
  /** What is drawn on the page `p`, held against the places the layout has decided (`stage.pos`), so that a node put at a wrong place is found too. */
  const drawnOn = async (p) => {
    await p.evaluate(() => {
      const { stage, parts } = window.h.view.canvas;
      const paths = () => new Map([...document.querySelectorAll(".mind-sweeper-edge")].map((el) => [Number(el.dataset.id), el]));
      const isDrawn = (el) => getComputedStyle(el).display !== "none";
      const titleOf = (id) => stage.editor.node(id).text.split("\n")[0] || "(root)";
      const byTitle = (title) => [...stage.views.keys()].find((id) => stage.editor.node(id).text.split("\n")[0] === title);
      window.drawn = {
        /** The nodes and branches that reach into the pane and are not drawn, or are drawn elsewhere. Empty when nothing is missing. */
        holes() {
          const pane = stage.root.getBoundingClientRect();
          const m = new DOMMatrix(getComputedStyle(stage.world).transform);
          const seen = (x, y, w, h) => {
            const [left, top] = [m.e + x * m.a, m.f + y * m.a];
            return left < pane.width && left + w * m.a > 0 && top < pane.height && top + h * m.a > 0;
          };
          const found = [];
          const lines = paths();
          for (const [id, at] of stage.pos) {
            const view = stage.views.get(id);
            if (!view) continue;
            if (seen(at.x, at.y, at.w, at.h)) {
              const r = view.el.getBoundingClientRect();
              if (!isDrawn(view.el)) found.push("node " + titleOf(id));
              else if (Math.abs(r.left - pane.left - m.e - at.x * m.a) > 1 || Math.abs(r.top - pane.top - m.f - at.y * m.a) > 1) found.push("place of " + titleOf(id));
            }
            const from = stage.pos.get(stage.editor.node(id)?.parent?.id);
            if (!from) continue;
            const [left, top] = [from.x + from.w, Math.min(from.y, at.y)];
            if (seen(left, top, at.x + at.w - left, Math.max(from.y + from.h, at.y + at.h) - top)) {
              const line = lines.get(id);
              if (!line || !isDrawn(line)) found.push("branch to " + titleOf(id));
              // The line ends where the node is
              else if (!line.getAttribute("d").includes(" " + Math.round(at.x * 100) / 100 + ",")) found.push("line to " + titleOf(id));
            }
          }
          return found;
        },
        count() {
          const [nodes, lines] = [[...document.querySelectorAll(".mind-sweeper-node")], [...document.querySelectorAll(".mind-sweeper-edge")]];
          return { shown: nodes.length, drawn: nodes.filter(isDrawn).length, lines: lines.length, drawnLines: lines.filter(isDrawn).length };
        },
        /** Whether the node with this title is drawn. */
        has: (title) => isDrawn(stage.views.get(byTitle(title)).el),
        hasLine: (title) => isDrawn(paths().get(byTitle(title))),
        /** Where the layout has put every node, by its title, and the view. */
        places: () => ({
          view: stage.world.style.transform,
          nodes: [...stage.pos].map(([id, at]) => [titleOf(id), at.x, at.y, at.w, at.h].join("|")),
          // How the ones that are drawn are written on the page
          written: Object.fromEntries([...stage.views].filter(([, view]) => isDrawn(view.el)).map(([id, view]) => [id, view.el.style.transform])),
          lines: Object.fromEntries([...paths()].filter(([, el]) => isDrawn(el)).map(([id, el]) => [id, el.getAttribute("d") + el.getAttribute("class")])),
        }),
        /** Moves the view so that this point of the map is in the middle of the pane. The place of a node: `at`. */
        lookAt: (x, y) => parts.viewport.moveTo(stage.root.clientWidth / 2 - x * parts.viewport.scale, stage.root.clientHeight / 2 - y * parts.viewport.scale),
        at: (title) => stage.pos.get(byTitle(title)),
        node: (title) => stage.editor.node(byTitle(title)),
        /** While true, everything is drawn (as for an export), and everything is measured and placed again. */
        all(on) {
          parts.drawn.showAll(on);
          parts.layout.schedule();
        },
      };
    });
    const ask = (name, ...args) => p.evaluate(([name, args]) => window.drawn[name](...args), [name, args]);
    const wait = () => p.waitForTimeout(260);
    const api = {
      holes: () => ask("holes"),
      count: () => ask("count"),
      has: (title) => ask("has", title),
      hasLine: (title) => ask("hasLine", title),
      places: () => ask("places"),
      /** Puts the node (or the point of the map) in the middle of the pane without selecting anything. */
      lookAt: (at) => p.evaluate((at) => {
        const box = typeof at === "string" ? window.drawn.at(at) : null;
        if (box) window.drawn.lookAt(box.x + box.w / 2, box.y + box.h / 2);
        else window.drawn.lookAt(at.x, at.y);
      }, at),
      /** Unfolds everything and zooms to 100% (`scale`) around the middle of the pane. */
      unfold: async (scale = 1) => {
        await p.evaluate(() => window.h.view.canvas.expandAll());
        // The time in which "Expand all" fits again
        await p.waitForTimeout(1700);
        await p.evaluate((scale) => {
          const { viewport } = window.h.view.canvas.parts;
          const r = window.h.view.canvas.root.getBoundingClientRect();
          viewport.pinch(r.x + r.width / 2, r.y + r.height / 2, scale / viewport.scale, 0, 0);
        }, scale);
        await wait();
      },
      /** Looks for holes on every frame while fn runs. */
      watch: async (fn) => {
        await p.evaluate(() => {
          const seen = (window.watched = { frames: 0, holes: [], going: true });
          const look = () => {
            seen.frames++;
            for (const hole of window.drawn.holes()) if (seen.holes.length < 20) seen.holes.push(hole);
            if (seen.going) requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
        });
        await fn();
        return p.evaluate(() => {
          window.watched.going = false;
          return window.watched;
        });
      },
      /** Compares the places, and what is written on the page for the nodes that are drawn, with a layout that draws and measures everything. */
      assertSameAsAllDrawn: async (label) => {
        const some = await ask("places");
        const { shown, drawn } = await ask("count");
        assert.ok(drawn < shown, label + ": some nodes are not drawn " + JSON.stringify([shown, drawn]));
        await ask("all", true);
        await wait();
        const all = await ask("places");
        const counted = await ask("count");
        assert.deepEqual([counted.drawn, counted.drawnLines], [shown, counted.lines], label + ": everything is drawn");
        await ask("all", false);
        await wait();
        assert.deepEqual(some.nodes, all.nodes, label + ": places");
        assert.equal(some.view, all.view, label + ": view");
        for (const id of Object.keys(some.written)) assert.equal(some.written[id], all.written[id], label + ": element");
        for (const id of Object.keys(some.lines)) assert.equal(some.lines[id], all.lines[id], label + ": line");
        assert.deepEqual(await ask("count"), { shown, drawn, lines: counted.lines, drawnLines: Object.keys(some.lines).length }, label + ": drawn as before");
      },
    };
    return api;
  };

  return {
    open,
    text,
    saves,
    notices,
    messages,
    shownMessages,
    settle,
    box,
    need,
    click,
    select,
    selected,
    key,
    type,
    editing,
    retype,
    foldSize,
    fieldText,
    pan,
    fitInfo,
    assertFitted,
    resetView,
    diff,
    drag,
    SAMPLE,
    menus,
    pick,
    paletteButton,
    press,
    field,
    rightClickField,
    menuState,
    hideMenu,
    searchOpen,
    centered,
    scale,
    searchFocused,
    MEDIA_SAMPLE,
    thumbs,
    viewer,
    action,
    withTouch,
    slide,
    asked,
    paneMenu,
    menuOf,
    choose,
    historyButtons,
    tapHistory,
    editButtons,
    tapEdit,
    openField,
    bringIn,
    LONG,
    longNames,
    suggestList,
    bigNote,
    drawnOn,
    restyled,
    alsoOne,
  };
};
