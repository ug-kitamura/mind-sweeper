// Code, quotes, tables and comments written on the map: typing their marker opens the multi-line input.
const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async ({ step, shots, page, open, text, settle, select, selected, key, type, fieldText, messages, withTouch, tapEdit }) => {
  const NOTE = "# A\n\none\ntwo\n\n- item\n- parent\n  - kid\n\n| x | y |\n\n<!-- memo -->\n\n## B\n\ntail\n";
  const load = async (note = NOTE) => {
    await open();
    await page.evaluate((t) => window.h.view.setViewData(t, true), note);
    await settle();
  };
  /** The multi-line input: what it holds and where the caret is. null when it is not open. */
  const area = () =>
    page.evaluate(() => {
      const el = document.querySelector("textarea.mind-sweeper-block-field");
      if (!el) return null;
      return { value: el.value, caret: el.selectionStart, focused: el.ownerDocument.activeElement === el, code: el.classList.contains("is-code") };
    });
  const kindOf = (id) => page.evaluate((i) => document.querySelector(`.mind-sweeper-node[data-id="${i}"]`)?.dataset.kind, id);
  const selectedId = () => page.evaluate(() => document.querySelector(".mind-sweeper-node.is-selected")?.dataset.id);

  await step("Typing ``` opens the input of code with its closing fence, and the nodes after it stay as they are", async () => {
    await load();
    await select("one");
    await key("Enter");
    await page.keyboard.type("``");
    assert.equal(await area(), null);
    await page.keyboard.type("`");
    assert.deepEqual(await area(), { value: "```\n```", caret: 3, focused: true, code: true });
    assert.equal(await fieldText(), null);
    assert.equal(await text(), NOTE);
    await page.keyboard.type("js");
    await key("Alt+Enter");
    await page.keyboard.type("run()");
    await page.screenshot({ path: path.join(shots, "blocks-code.png") });
    await key("Enter");
    assert.equal(await area(), null);
    assert.equal(await text(), NOTE.replace("one\n", "one\n\n```js\nrun()\n```\n\n"));
    assert.equal(await kindOf(await selectedId()), "code");
    await key("Control+z");
    assert.equal(await text(), NOTE);
  });

  await step("Typing | opens the input of a table, and the delimiter row is added at the commit", async () => {
    await load();
    await select("two");
    await key("Enter");
    await page.keyboard.type("| a | b |");
    assert.deepEqual(await area(), { value: "| a | b |", caret: 9, focused: true, code: false });
    await key("Alt+Enter");
    await page.keyboard.type("| 1 | 2 |");
    await page.screenshot({ path: path.join(shots, "blocks-table.png") });
    await key("Enter");
    assert.equal(await text(), NOTE.replace("two\n", "two\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n"));
    assert.equal(await kindOf(await selectedId()), "table");
    // What only starts with | stays text
    await load();
    await select("two");
    await key("Enter");
    await type("|x| < 3");
    assert.equal(await text(), NOTE.replace("two\n", "two\n|x| < 3\n"));
  });

  await step("Typing > opens the input of a quote. Under an item it works right after the marker, and the quote is a child of the item", async () => {
    await load();
    await select("one");
    await key("Enter");
    await page.keyboard.type("> 1");
    await key("Alt+Enter");
    await page.keyboard.type("> 2");
    await key("Enter");
    assert.equal(await text(), NOTE.replace("one\n", "one\n\n> 1\n> 2\n\n"));
    await load();
    await select("item");
    await key("Tab");
    assert.equal(await fieldText(), "- ");
    await page.keyboard.type(">");
    assert.deepEqual(await area(), { value: ">", caret: 1, focused: true, code: false });
    await type(" note");
    assert.equal(await text(), NOTE.replace("- item\n", "- item\n\n  > note\n\n"));
    // A selected node that is typed over
    await load();
    await select("two");
    await page.keyboard.type("> new");
    assert.equal((await area()).value, "> new");
    await key("Enter");
    assert.equal(await text(), NOTE.replace("one\ntwo\n", "one\n\n> new\n"));
  });

  await step("Typing <!-- or %% opens the input of a comment with its end mark", async () => {
    await load();
    await select("one");
    await key("Enter");
    await page.keyboard.type("<!--");
    assert.deepEqual(await area(), { value: "<!--  -->", caret: 5, focused: true, code: false });
    await type("later");
    assert.equal(await text(), NOTE.replace("one\n", "one\n\n<!-- later -->\n\n"));
    await load();
    await select("one");
    await key("Enter");
    await page.keyboard.type("%%");
    assert.equal((await area()).value, "%%  %%");
    await key("Escape");
    assert.equal(await text(), NOTE);
    assert.equal(await selected(), "one");
  });

  await step("Deleting the marker goes back to the one-line input, with the marker of the item", async () => {
    await load();
    await select("item");
    await key("Enter");
    await page.keyboard.type("|");
    assert.equal((await area()).value, "|");
    await page.keyboard.press("Backspace");
    assert.equal(await area(), null);
    assert.equal(await fieldText(), "- ");
    await type("next");
    assert.equal(await text(), NOTE.replace("- item\n", "- item\n- next\n"));
  });

  await step("Leaving with only the marker typed leaves no node, and Esc restores a node that was there", async () => {
    await load();
    for (const marker of ["```", ">", "|", "%%"]) {
      await select("one");
      await key("Enter");
      await page.keyboard.type(marker);
      assert.ok(await area(), marker);
      await page.mouse.click(1380, 800);
      await settle();
      assert.equal(await area(), null, marker);
      assert.equal(await text(), NOTE, marker);
    }
    await select("item");
    await key("F2");
    await key("Home");
    await key("ArrowRight");
    await key("ArrowRight");
    await page.keyboard.type(">");
    assert.deepEqual(await area(), { value: ">item", caret: 1, focused: true, code: false });
    await key("Escape");
    assert.equal(await text(), NOTE);
    assert.equal(await selected(), "item");
  });

  await step("A table row that was in the note stays text when it is edited, and Alt+Enter goes on to a table", async () => {
    await load();
    await select("| x | y |");
    await key("F2");
    await key("ArrowLeft");
    await page.keyboard.type("z ");
    assert.equal(await area(), null);
    await key("Enter");
    assert.equal(await text(), NOTE.replace("| x | y |", "| x | y z |"));
    await key("Control+z");
    await select("| x | y |");
    await key("F2");
    await key("Alt+Enter");
    assert.deepEqual(await area(), { value: "| x | y |\n", caret: 10, focused: true, code: false });
    await type("| 1 | 2 |");
    assert.equal(await text(), NOTE.replace("| x | y |", "| x | y |\n| --- | --- |\n| 1 | 2 |"));
  });

  await step("A node with children, a heading and the file name keep the one-line input", async () => {
    await load();
    await select("parent");
    await page.keyboard.type("> p");
    assert.equal(await area(), null);
    assert.equal(await fieldText(), "- > p");
    await key("Escape");
    await select("B");
    await page.keyboard.type("> p");
    assert.equal(await area(), null);
    await key("Escape");
    assert.equal(await text(), NOTE);
  });

  await step("During an IME composition the input stays, and it changes when the composition ends", async () => {
    await load();
    await select("one");
    await key("Enter");
    await page.evaluate(() => {
      const field = document.querySelector(".mind-sweeper-title.mind-sweeper-field");
      field.textContent = ">";
      field.dispatchEvent(new InputEvent("input", { isComposing: true, bubbles: true }));
    });
    assert.equal(await area(), null);
    await page.evaluate(() => {
      document.querySelector(".mind-sweeper-title.mind-sweeper-field").dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
    });
    assert.equal((await area()).value, ">");
    await key("Escape");
    assert.equal(await text(), NOTE);
  });

  await step("The input that a marker opened goes on after the file was changed outside", async () => {
    await load();
    await select("two");
    await key("F2");
    await key("Home");
    await page.keyboard.type("> ");
    await page.evaluate((t) => window.h.view.setViewData(t, false), NOTE.replace("tail", "tail 2"));
    await settle();
    assert.equal((await area()).value, "> two");
    await key("Enter");
    assert.equal(await text(), NOTE.replace("tail", "tail 2").replace("one\ntwo\n", "one\n\n> two\n"));
  });

  await step("Code that starts on the line of an item is shown as code, and what follows stays as it is", async () => {
    const note = "# A\n\n- first\n- ```js\n  x()\n  ```\n- last\n\n## B\n";
    await load(note);
    const nodes = await page.locator(".mind-sweeper-node").count();
    assert.equal(nodes, 7);
    await select("last");
    await key("F2");
    await page.keyboard.type(" one");
    await key("Enter");
    assert.equal(await text(), note.replace("last", "last one"));
    await select("x()");
    await key("F2");
    await page.locator("textarea.mind-sweeper-block-field").fill("```js\nx()\ny()\n```");
    await key("Enter");
    assert.equal(await text(), note.replace("last", "last one").replace("  x()\n", "  x()\n  y()\n"));
  });

  await step("Deleting the closing fence of code does not take in what follows, and no message appears", async () => {
    const note = "# A\n\n```\nx\n```\n\nafter\n\n## B\n";
    await load(note);
    const n = await messages();
    await select("x");
    await key("F2");
    await page.locator("textarea.mind-sweeper-block-field").fill("```\nxy");
    await key("Enter");
    assert.equal(await text(), note.replace("x\n", "xy\n"));
    assert.equal(await messages(), n);
  });

  await step("Phone and tablet: the marker opens the multi-line input, Enter breaks the line and Edit commits", async () => {
    for (const device of ["phone", "tablet"]) {
      await withTouch(device === "phone" ? 390 : 820, device === "phone" ? 844 : 1180, device, async (t) => {
        await t.page.evaluate((note) => window.h.view.setViewData(note, true), NOTE);
        await t.wait();
        await t.tapNode("two");
        await tapEdit(t, "edit");
        await t.wait();
        await t.page.keyboard.press("Home");
        await t.page.keyboard.type("> ");
        await t.page.keyboard.press("End");
        await t.page.keyboard.press("Enter");
        await t.page.keyboard.type("> three");
        await tapEdit(t, "edit");
        await t.wait();
        assert.equal((await t.state()).text, NOTE.replace("one\ntwo\n", "one\n\n> two\n> three\n"), device);
      });
    }
  });
};
