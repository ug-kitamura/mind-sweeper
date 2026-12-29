// The helpers that several areas of the interaction tests use. A helper that one area uses is in the file of that area.
// The runner (test/e2e.cjs) makes them once, for the page the areas share, and hands them to each area.
const assert = require("node:assert/strict");

module.exports = async ({ page, browser, errors, url }) => {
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
  const action = (icon) => page.locator(`.mock-action[data-icon="${icon}"]`);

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
  };
};
