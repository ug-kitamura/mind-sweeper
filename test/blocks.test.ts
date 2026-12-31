// Unit tests for code, quotes, tables and comments written on the map: what a marker opens, how it is committed, and that nothing after it is taken in.
import { strict as assert } from "node:assert";
import { Editor } from "../src/editor/editor";
import { blockKind, completeTable, isBareBlock, linePrefix, openBlock } from "../src/domain/markdown";
import { ReadonlyNode, isMultiline, walk } from "../src/domain/tree";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error("FAIL: " + name);
    throw e;
  }
}

/** Every kind of node, with nodes after each of them. */
const NOTE = `intro

# A

one
two

- item
  - kid
- parent
  - kid2

1. n1

<!-- memo -->

%%
hidden
%%

> q1
> q2

\`\`\`js
code
\`\`\`

| a | b |
| --- | --- |
| c | d |

last

## B

tail
`;

function setup(text = NOTE) {
  const ed = new Editor(() => undefined);
  ed.setDefaultIndent("space2");
  ed.load(text, "Memo", { reset: true, folded: [] });
  const all = (): ReadonlyNode[] => {
    const list: ReadonlyNode[] = [];
    walk(ed.root, (n) => void (n.parent && list.push(n)));
    return list;
  };
  const find = (t: string): ReadonlyNode => {
    const hit = all().find((n) => n.text === t);
    if (!hit) throw new Error("no node: " + t);
    return hit;
  };
  /** The one-line input of a node, committed with Enter. */
  const line = (id: number, text: string) => {
    const node = ed.node(id)!;
    return ed.finishLine(id, { shown: linePrefix(node) + node.text, text, commit: true, explicit: true });
  };
  /** Adds a sibling and commits the multi-line input that a marker opened in it. */
  const addBlock = (after: string, text: string, explicit = true): number => {
    const id = ed.addSibling(find(after)).id as number;
    ed.finishBlock(id, { text, commit: true, explicit });
    return id;
  };
  return { ed, all, find, line, addBlock };
}

test("openBlock: which marker opens which block, and the end marker it gets", () => {
  const open = (line: string, item = "", caret?: number) => {
    const block = openBlock(line, item, caret);
    return block && [block.kind, block.text, block.caret];
  };
  assert.deepEqual(open("```"), ["code", "```\n```", 3]);
  assert.deepEqual(open("~~~~"), ["code", "~~~~\n~~~~", 4]);
  assert.deepEqual(open("```js"), ["code", "```js\n```", 5]);
  // Typed in front of a text: the text goes inside
  assert.deepEqual(open("```foo", "", 3), ["code", "```\nfoo\n```", 3]);
  assert.deepEqual(open(">"), ["quote", ">", 1]);
  assert.deepEqual(open("|"), ["table", "|", 1]);
  assert.deepEqual(open("<!--"), ["comment", "<!--  -->", 5]);
  assert.deepEqual(open("%%"), ["comment", "%%  %%", 3]);
  assert.deepEqual(open("%%memo", "", 2), ["comment", "%%memo %%", 2]);
  assert.deepEqual(open("<!-- a -->"), ["comment", "<!-- a -->", 10]);
  // After the marker of an item: code, quotes and tables, not comments (an item can hold only a comment)
  assert.deepEqual(open("- >", "- "), ["quote", ">", 1]);
  assert.deepEqual(open("3. ```", "3. "), ["code", "```\n```", 3]);
  assert.deepEqual(open("- [ ] |", "- [ ] "), ["table", "|", 1]);
  assert.equal(open("- <!--", "- "), null);
  // A marker the input did not show is what the user wrote
  assert.equal(open("- >"), null);
  for (const line of ["", "`", "``", "`a`", "```a```", "a > b", "a | b", "<!-", "%", "## >", "- ", "$$", "---"]) assert.equal(open(line), null, line);
});

test("blockKind, completeTable and isBareBlock", () => {
  const kinds: [string, string | null][] = [
    ["```", "code"], ["> a\nb", "quote"], ["<!-- a -->", "comment"], ["<!-- a", null], ["a | b\n--- | ---", "table"],
    ["| a |", "table"], ["|a| b", null], ["| --- | --- |", null], ["|", null], ["||", null], ["a", null],
  ];
  for (const [text, kind] of kinds) assert.equal(blockKind(text), kind, text);
  assert.equal(completeTable("| | |"), "| | |\n| --- | --- |");
  assert.equal(completeTable("| a | b |\n| 1 | 2 |"), "| a | b |\n| --- | --- |\n| 1 | 2 |");
  assert.equal(completeTable("| a \\| b |"), "| a \\| b |\n| --- |");
  for (const text of ["| a |\n|---|\n| 1 |", "|x| < 3", "| --- |", "a | b\nc | d"]) assert.equal(completeTable(text), text);
  for (const text of ["```", "```\n```", ">", "> ", "|", "<!--  -->", "%%  %%"]) assert.equal(isBareBlock(text), true, text);
  for (const text of ["```js\n```", "```\na\n```", "> a", "| |", "<!-- a -->"]) assert.equal(isBareBlock(text), false, text);
});

test("A block typed into a new node is written with blank lines around it", () => {
  let { ed, find, addBlock } = setup();
  let id = addBlock("one", "```js\nrun()\n```");
  assert.equal(ed.text(), NOTE.replace("one\n", "one\n\n```js\nrun()\n```\n\n"));
  assert.equal(ed.node(id)?.kind, "code");
  assert.equal(ed.selectedId, id);
  ed.undo();
  assert.equal(ed.text(), NOTE);
  // The marker of the item is dropped
  ({ ed, find, addBlock } = setup());
  id = addBlock("item", "> a\n> b");
  assert.equal(ed.node(id)?.kind, "quote");
  assert.equal(ed.node(id)?.parent, find("A"));
  // Under an item
  ({ ed, find, addBlock } = setup());
  id = addBlock("kid", "| 1 | 2 |");
  assert.deepEqual([ed.node(id)?.kind, ed.node(id)?.text, ed.node(id)?.parent], ["table", "| 1 | 2 |\n| --- | --- |", find("item")]);
  // Among headings (the # deleted first) it goes inside the heading above, like text
  ({ ed, find, addBlock } = setup());
  id = addBlock("B", "> a");
  assert.equal(ed.node(id)?.parent, find("B"));
});

test("What is no block after all is committed as a line, with the marker of the item", () => {
  let { ed, addBlock } = setup();
  let id = addBlock("item", "|x| < 3");
  assert.deepEqual([ed.node(id)?.kind, ed.node(id)?.text], ["bullet", "|x| < 3"]);
  ({ ed, addBlock } = setup());
  id = addBlock("one", "|x| < 3");
  assert.equal(ed.text(), NOTE.replace("one\n", "one\n|x| < 3\n"));
  // Left with only the marker typed: as if it was never created. Committed, it stays
  for (const text of ["```\n```", ">", "|", "%%  %%", ""]) {
    ({ ed, addBlock } = setup());
    addBlock("one", text, false);
    assert.equal(ed.text(), NOTE, text);
    assert.equal(ed.canUndo, false, text);
  }
  ({ ed, addBlock } = setup());
  id = addBlock("one", "```\n```");
  assert.equal(ed.node(id)?.kind, "code");
});

test("A fence or a comment left open is closed at the end of its own node", () => {
  let { ed, line, find } = setup();
  let id = find("two").id;
  line(id, "```");
  assert.deepEqual([ed.node(id)?.kind, ed.node(id)?.text], ["code", "```\n```"]);
  assert.equal(ed.text(), NOTE.replace("one\ntwo\n", "one\n\n```\n```\n"));
  // Only when an end marker further down would close it
  ({ ed, line, find } = setup());
  id = find("two").id;
  line(id, "<!-- later");
  assert.deepEqual([ed.node(id)?.kind, ed.node(id)?.text], ["comment", "<!-- later -->"]);
  ({ ed, line, find } = setup());
  line(find("last").id, "<!-- later");
  assert.equal(ed.text(), NOTE.replace("last", "<!-- later"));
  assert.equal(find("<!-- later").kind, "text");
  // The text that was open before is closed when a comment is added below it
  ({ ed, line, find } = setup("<!-- open\n\n- x\n\ny\n"));
  line(find("y").id, "<!-- new -->");
  assert.equal(ed.text(), "<!-- open -->\n\n- x\n\n<!-- new -->\n");
  // Inside an item the end marker has the indent of the node
  ({ ed, find } = setup());
  id = ed.addChild(find("item")).id as number;
  ed.finishBlock(id, { text: "```\nx", commit: true });
  assert.ok(ed.text().includes("  - kid\n\n  ```\n  x\n  ```\n"), ed.text());
});

test("Code that is not closed at the end of a note stays as it is until something follows it", () => {
  const open = "a\n\n```\ncode\n";
  let { ed, line, find, all } = setup(open);
  line(find("a").id, "b");
  assert.equal(ed.text(), open.replace("a", "b"));
  ({ ed, line, find, all } = setup(open));
  const id = ed.addSibling(all()[1]).id as number;
  line(id, "after");
  assert.equal(ed.text(), "a\n\n```\ncode\n```\n\nafter\n");
  assert.equal(all().length, 3);
  // Moved above another node
  ({ ed, all, find } = setup(open));
  assert.equal(ed.move(all()[1], find("a"), "before"), "moved");
  assert.equal(ed.text(), "```\ncode\n```\n\na\n");
});

test("Existing blocks: a deleted end marker comes back, a deleted delimiter row too, and one heading line does not take the siblings", () => {
  const code = "```js\ncode\n```";
  let { ed, find } = setup();
  ed.finishBlock(find(code).id, { text: "```js\ncode 2", commit: true });
  assert.equal(ed.text(), NOTE.replace("code", "code 2"));
  // One fence too many
  ({ ed, find } = setup());
  ed.finishBlock(find(code).id, { text: code + "\n```", commit: true });
  assert.equal(ed.text(), NOTE.replace("code\n```\n", "code\n```\n```\n```\n"));
  const table = "| a | b |\n| --- | --- |\n| c | d |";
  ({ ed, find } = setup());
  ed.finishBlock(find(table).id, { text: "| a | b |\n| c | d |", commit: true });
  assert.equal(ed.text(), NOTE);
  ({ ed, find } = setup());
  const quote = find("> q1\n> q2").id;
  ed.finishBlock(quote, { text: "## C", commit: true });
  assert.equal(find("last").parent, find("A"));
  assert.deepEqual([ed.node(quote)?.kind, ed.node(quote)?.parent], ["heading", find("A")]);
});

/** The nodes as an outline: kind and text, indented by depth. */
const shape = (text: string): string[] => {
  const list: string[] = [];
  const add = (n: ReadonlyNode, depth: number) => {
    list.push("  ".repeat(depth) + n.kind + ": " + n.text.replace(/\n/g, "/"));
    n.children.forEach((child) => add(child, depth + 1));
  };
  setup(text).ed.root.children.forEach((n) => add(n, 0));
  return list;
};

test("Code that starts on the line of an item is a child of the item, and nothing after it is taken in", () => {
  const cases: [string, string[]][] = [
    ["- ```js\n  a\n  ```\n- b\n", ["bullet: ", "  code: ```js/a/```", "bullet: b"]],
    ["1. ```\n   a\n\n   b\n   ```\n   - kid\n2. b\n", ["ordered: ", "  code: ```/a//b/```", "  bullet: kid", "ordered: b"]],
    ["- x\n\t-   ~~~\n\t    a\n\t    ~~~\n\n\t    t\n\t- y\n", ["bullet: x", "  bullet: ", "    code: ~~~/a/~~~", "    text: t", "  bullet: y"]],
    ["- ```js\n\ta\n\t```\n- b\n", ["bullet: ", "  code: ```js/a/```", "bullet: b"]],
    ["- [ ] ```js\n  a\n  ```\n- b\n", ["bullet: ", "  code: ```js/a/```", "bullet: b"]],
    // Lines indented too little, up to a closing fence
    ["- ```js\na\n```\n- b\n", ["bullet: ", "  code: ```js/a/```", "bullet: b"]],
    // Never closed: up to the end of the item
    ["- ```js\n  a\n\n- b\n\n# H\n\n```\nc\n```\n", ["bullet: ", "  code: ```js/a", "bullet: b", "heading: H", "  code: ```/c/```"]],
    ["- ``` is a fence\n- b\n\n```\nc\n```\n", ["bullet: ", "  code: ``` is a fence", "bullet: b", "code: ```/c/```"]],
    ["- x\n\n  ```js\n  a\n\n- b\n\nc\n", ["bullet: x", "  code: ```js/a", "bullet: b", "text: c"]],
    ["- ```a``` b\n- c\n", ["bullet: ```a``` b", "bullet: c"]],
  ];
  for (const [text, nodes] of cases) {
    assert.deepEqual(shape(text), nodes, text);
    assert.equal(setup(text).ed.text(), text);
    // Another node edited: the lines stay
    const { ed, line } = setup("z\n\n" + text);
    line(ed.root.children[0].id, "zz");
    assert.equal(ed.text(), "zz\n\n" + text);
  }
});

test("Changing an item that has code on its line, and its code", () => {
  const text = "- a\n- ```js\n  x\n  ```\n  - kid\n- b\n";
  let { ed, line, find } = setup(text);
  const code = () => find("```js\nx\n```");
  ed.finishBlock(code().id, { text: "```js\ny\n  z", commit: true });
  assert.equal(ed.text(), text.replace("x\n", "y\n    z\n"));
  ({ ed, line, find } = setup(text));
  line(code().parent!.id, "- text");
  assert.equal(ed.text(), text.replace("```js", "text\n  ```js"));
  ({ ed, line, find } = setup(text));
  line(code().parent!.id, "10. ");
  assert.equal(code().parent?.kind, "ordered");
  assert.equal(code().parent?.children.length, 2);
  ({ ed, line, find } = setup(text));
  assert.equal(ed.move(code(), find("b"), "child"), "moved");
  assert.equal(ed.text(), "- a\n-\n  - kid\n- b\n\n  ```js\n  x\n  ```\n");
  ({ ed, line, find } = setup(text));
  assert.equal(ed.move(code().parent!, find("a"), "child"), "moved");
  assert.equal(ed.text(), "- a\n  - ```js\n    x\n    ```\n    - kid\n- b\n");
  // A fence typed as the text of an item that has children
  ({ ed, line, find } = setup("- p\n  - kid\n- b\n"));
  line(find("p").id, "- ```js");
  assert.equal(ed.text(), "- ```js\n  ```\n\n  - kid\n- b\n");
  // Code that is not closed is closed when a child is added after it
  ({ ed, line, find } = setup("- ```js\n  a\n- b\n"));
  const id = ed.addSibling(find("```js\na")).id as number;
  line(id, "- c");
  assert.equal(ed.text(), "- ```js\n  a\n  ```\n\n  - c\n- b\n");
});

/** What may be typed or pasted, and could be read together with what follows it. */
const LINES = [
  "```", "```js", "~~~", ">", "> q", "|", "| a | b |", "| | |", "<!--", "<!-- x", "<!-- x --> <!--", "%%", "%% x", "%%x%%", "$$", "---", "***", "===", "-", "- x", "1. x",
  "# x", "###### x", "    x", "<div>", "[^1]: x", "a | b", "\\", "`", "- ```", "- <!--", "> ```", "...",
];
const BLOCKS = ["```\na", "```\na\n```\n```", "```\na\n```\nb", "x\n```\ny", "> a\nb", "<!--\nz", "%%\nz", "| a | b |\n| c | d |", "~~~\n```", "%% a\n```", "- ```js\n  a\n  ```", "- ```\n  a", "x\n- ```\ny", "- [ ] ~~~"];

/** Code on the line of an item, closed and not closed. */
const IN_ITEMS = `- a
- \`\`\`js
  x
  \`\`\`
  - kid
- c
  1. \`\`\`
     deep
- d

  \`\`\`
  open too

- e

tail
`;

for (const note of [NOTE, IN_ITEMS]) test("No node outside the operation changes, whatever is typed or pasted anywhere", () => {
  const nodes = setup(note).all().length;
  /** Kind, text and parent of every node, by number. */
  const others = (list: ReadonlyNode[]) => new Map(list.map((n) => [n.id, `${n.kind} ${n.parent?.id} ${n.text}`]));
  /** The kinds of the node itself and of what is under it may change with it. */
  const under = (node: ReadonlyNode | undefined, id: number): boolean => !!node && (node.id === id || under(node.parent ?? undefined, id));
  const check = (label: string, act: (s: ReturnType<typeof setup>) => number | null) => {
    const s = setup(note);
    const before = others(s.all());
    /** Items whose text is empty can change numbers among them, so where there are any, only the content is compared. Code left open may get its closing fence. */
    const look = (n: ReadonlyNode) => `${n.kind} ${n.text.replace(/(deep|open too)\n```/, "$1")} < ${n.parent?.parent ? n.parent.text : ""}`;
    const content = s.all().map((n) => [n, look(n)] as const);
    const id = act(s);
    if (id === null) return;
    const after = others(s.all());
    if (note === IN_ITEMS) {
      const left = s.all().map(look);
      for (const [n, was] of content) {
        if (under(n, id)) continue;
        const at = left.indexOf(was);
        assert.ok(at >= 0, `${label}: ${was}\n${s.ed.text()}`);
        left.splice(at, 1);
      }
    } else for (const [other, was] of before) if (other !== id && !under(s.ed.node(other), id)) assert.equal(after.get(other), was, label + "\n" + s.ed.text());
    const again = setup(s.ed.text());
    assert.deepEqual(again.all().map((n) => [n.kind, n.text]), s.all().map((n) => [n.kind, n.text]), label);
  };
  for (let i = 0; i < nodes; i++) {
    for (const text of LINES) {
      check(`edit ${i}: ${text}`, ({ all, line }) => {
        const node = all()[i];
        if (isMultiline(node)) return null;
        line(node.id, text);
        return node.id;
      });
      check(`add ${i}: ${text}`, ({ ed, all, line }) => {
        const id = ed.addSibling(all()[i]).id;
        if (id !== null) line(id, text);
        return id;
      });
    }
    for (const text of [...LINES, ...BLOCKS]) {
      check(`block ${i}: ${text}`, ({ ed, all }) => {
        const node = all()[i];
        // Children cannot go under a block, and the screen does not open the multi-line input for such a node
        if (node.children.length) return null;
        ed.finishBlock(node.id, { text, commit: true });
        return node.id;
      });
      check(`paste ${i}: ${text}`, ({ ed, all }) => {
        const node = all()[i];
        ed.paste(text, node);
        return node.id;
      });
    }
  }
});

console.log(`blocks: ${passed} tests passed`);
